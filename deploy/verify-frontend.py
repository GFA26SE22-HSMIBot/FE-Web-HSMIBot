#!/usr/bin/env python3
"""Bounded, unauthenticated post-deploy checks. Never read frontend.env or print bodies."""
import argparse
import ipaddress
import json
import subprocess
import sys
import tempfile
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

FRONTEND = 'http://127.0.0.1:3000'
INSPECT = '{{.Id}} {{.Image}} {{.State.Running}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}'


class HealthError(Exception):
    pass


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.assets = {}
        self.has_root = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.has_root |= attrs.get('id') == 'root'
        if tag == 'base':
            raise HealthError('HTML_BASE_UNSUPPORTED')
        if tag == 'script' and attrs.get('src'):
            self.assets[attrs['src']] = 'js'
        if tag == 'link' and attrs.get('href'):
            rel = (attrs.get('rel') or '').split()
            if 'stylesheet' in rel:
                self.assets[attrs['href']] = 'css'
            elif 'modulepreload' in rel:
                self.assets[attrs['href']] = 'js'


def request(url, deadline):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise HealthError('TIMEOUT')
    timeout = min(5, remaining)
    with tempfile.TemporaryDirectory(prefix='fe-health-') as work:
        body = Path(work) / 'body'
        try:
            result = subprocess.run(
                ['curl', '--silent', '--show-error', '--connect-timeout', '3', '--max-time', str(timeout),
                 '--max-filesize', '20971520', '--output', str(body),
                 '--write-out', '%{http_code}\n%{content_type}', url],
                capture_output=True, timeout=timeout + 1, check=False)
        except (OSError, subprocess.TimeoutExpired):
            raise HealthError('HTTP_UNREACHABLE') from None
        if result.returncode:
            raise HealthError('HTTP_UNREACHABLE')
        status, _, mime = result.stdout.decode('utf-8', errors='replace').partition('\n')
        return status, mime.split(';')[0].strip().lower(), body.read_bytes()


def container(expected_id, expected_image):
    try:
        result = subprocess.run(['docker', 'inspect', '--format', INSPECT, 'hsmibot-frontend'],
                                capture_output=True, text=True, timeout=5, check=False)
    except (OSError, subprocess.TimeoutExpired):
        raise HealthError('CONTAINER_INSPECT_FAILED') from None
    if result.returncode:
        raise HealthError('CONTAINER_MISSING')
    fields = result.stdout.split()
    if fields[:2] != [expected_id, expected_image]:
        raise HealthError('CONTAINER_IDENTITY_MISMATCH')
    if fields[2:] != ['true', 'healthy']:
        raise HealthError('CONTAINER_UNHEALTHY')


def api_origin(value):
    if not isinstance(value, str):
        raise HealthError('API_CONFIG_INVALID')
    try:
        url = urlsplit(value)
        host = (url.hostname or '').lower().rstrip('.')
        _ = url.port
        if url.scheme not in ('http', 'https') or not host or url.username or url.password or url.query or url.fragment:
            raise ValueError()
        if host == 'localhost' or host.endswith(('.localhost', '.test', '.invalid', '.example')):
            raise ValueError()
        try:
            address = ipaddress.ip_address(host)
        except ValueError:
            address = None
        if address is None and all(char in '0123456789.' for char in host):
            raise ValueError()
        if address is not None:
            address = getattr(address, 'ipv4_mapped', None) or address
            if address.is_loopback or address.is_unspecified:
                raise ValueError()
    except ValueError:
        raise HealthError('API_CONFIG_INVALID') from None
    return value.rstrip('/')


def json_body(response, code):
    status, mime, body = response
    if status != '200' or mime != 'application/json':
        raise HealthError(code)
    try:
        value = json.loads(body)
        if not isinstance(value, dict):
            raise ValueError()
        return value
    except (ValueError, UnicodeError):
        raise HealthError(code) from None


def verify(expected_id, expected_image, revision, deadline):
    container(expected_id, expected_image)
    status, mime, body = request(FRONTEND + '/healthz', deadline)
    if status != '200' or mime != 'text/plain' or body.strip() != b'ok':
        raise HealthError('HEALTHZ_INVALID')
    status, mime, body = request(FRONTEND + '/', deadline)
    if status != '200' or mime != 'text/html':
        raise HealthError('HTML_INVALID')
    page = Page()
    try:
        page.feed(body.decode('utf-8'))
    except UnicodeError:
        raise HealthError('HTML_INVALID') from None
    local_assets = {}
    external_assets = 0
    for path, kind in page.assets.items():
        url = urljoin(FRONTEND + '/', path)
        if urlsplit(url).netloc != urlsplit(FRONTEND).netloc or urlsplit(url).scheme != 'http':
            external_assets += 1
        else:
            local_assets[url] = kind
    if not page.has_root or 'js' not in local_assets.values() or len(page.assets) > 64:
        raise HealthError('HTML_ASSETS_MISSING')
    for url, kind in local_assets.items():
        status, mime, body = request(url, deadline)
        allowed = ('text/css',) if kind == 'css' else ('application/javascript', 'text/javascript', 'application/x-javascript')
        if status != '200':
            raise HealthError('ASSET_HTTP_INVALID')
        if mime not in allowed or not body.strip() or body.lstrip().lower().startswith((b'<!doctype html', b'<html')):
            raise HealthError('ASSET_CONTENT_INVALID')
    metadata = json_body(request(FRONTEND + '/deploy-health.json', deadline), 'BUILD_METADATA_INVALID')
    if metadata.get('revision') != revision:
        raise HealthError('BUILD_REVISION_MISMATCH')
    origin = api_origin(metadata.get('apiBaseUrl'))
    # Read-only docs may be protected by an edge proxy despite the Backend's public route.
    # Authentication denial proves reachability, but cannot prove the API contract.
    try:
        response = request(origin + '/v3/api-docs', deadline)
    except HealthError as error:
        if str(error) == 'HTTP_UNREACHABLE':
            raise HealthError('BACKEND_API_UNREACHABLE') from None
        raise
    if response[0] in ('401', '403'):
        backend_status = f'UNVERIFIED reason=DOCS_PROTECTED status={response[0]}'
    else:
        document = json_body(response, 'BACKEND_API_INVALID')
        paths = document.get('paths')
        if not str(document.get('openapi', '')).startswith('3.') or not isinstance(paths, dict) or '/api/auth/login' not in paths:
            raise HealthError('BACKEND_API_INVALID')
        backend_status = 'PASS'
    container(expected_id, expected_image)
    return len(local_assets), external_assets, backend_status


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--container-id', required=True)
    parser.add_argument('--image-id', required=True)
    parser.add_argument('--revision', required=True)
    parser.add_argument('--timeout', type=int, default=120)
    args = parser.parse_args()
    if not 1 <= args.timeout <= 300:
        parser.error('--timeout must be 1..300 seconds')
    deadline = time.monotonic() + args.timeout
    last_error = 'TIMEOUT'
    while time.monotonic() < deadline:
        try:
            count, external, backend_status = verify(args.container_id, args.image_id, args.revision, deadline)
            break
        except HealthError as error:
            if str(error) != 'TIMEOUT':
                last_error = str(error)
            time.sleep(min(2, max(0, deadline - time.monotonic())))
    else:
        print(f'FE_HEALTH=FAIL {last_error}', file=sys.stderr)
        return 1
    for check in ('container', 'healthz', 'html', 'api_config'):
        print(f'FE_HEALTH {check}=PASS')
    print(f'FE_HEALTH backend_api={backend_status}')
    print(f'FE_HEALTH assets=PASS count={count}')
    print(f'FE_HEALTH third_party_assets=UNVERIFIED count={external}')
    print('FE_HEALTH public_https=UNVERIFIED reason=NO_REPOSITORY_DOMAIN_OR_EDGE_PROXY')
    print(f'FE_HEALTH=PASS revision={args.revision}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
