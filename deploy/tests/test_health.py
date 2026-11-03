import importlib.util
import io
import json
import subprocess
import time
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('health', Path(__file__).resolve().parents[1] / 'verify-frontend.py')
health = importlib.util.module_from_spec(spec)
spec.loader.exec_module(health)


class FrontendHealthTest(unittest.TestCase):
    def setUp(self):
        self.responses = {
            health.FRONTEND + '/healthz': ('200', 'text/plain', b'ok\n'),
            health.FRONTEND + '/': ('200', 'text/html', b'''<!doctype html><html><head>
                <link rel="stylesheet" href="/assets/app.css"><link rel="modulepreload" href="/assets/vendor.js">
                <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
                <script src="https://accounts.google.com/gsi/client"></script></head>
                <body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>'''),
            health.FRONTEND + '/assets/app.js': ('200', 'text/javascript', b'console.log("app")'),
            health.FRONTEND + '/assets/vendor.js': ('200', 'application/javascript', b'export const x=1;'),
            health.FRONTEND + '/assets/app.css': ('200', 'text/css', b'body { color: black; }'),
            health.FRONTEND + '/deploy-health.json': ('200', 'application/json', json.dumps({
                'revision': 'new-sha', 'apiBaseUrl': 'https://backend.hsmibot.org'}).encode()),
            'https://backend.hsmibot.org/v3/api-docs': ('200', 'application/json', json.dumps({
                'openapi': '3.1.0', 'paths': {'/api/auth/login': {}}}).encode()),
        }
        self.requests = []

    def verify(self):
        def request(url, deadline):
            self.requests.append(url)
            return self.responses[url]
        with patch.object(health, 'container'), patch.object(health, 'request', side_effect=request):
            return health.verify('new-id', 'new-image', 'new-sha', time.monotonic() + 10)

    def test_healthy_html_assets_and_public_api_pass(self):
        self.assertEqual(self.verify(), (3, 2, 'PASS'))
        self.assertEqual(len(self.requests), 7)
        self.assertFalse(any('/api/accounts/me' in url for url in self.requests))

    def test_healthz_success_does_not_hide_missing_js_or_css(self):
        for asset in ('app.js', 'app.css', 'vendor.js'):
            with self.subTest(asset=asset):
                original = self.responses[health.FRONTEND + '/assets/' + asset]
                self.responses[health.FRONTEND + '/assets/' + asset] = ('404', 'text/html', b'not found')
                with self.assertRaisesRegex(health.HealthError, 'ASSET_HTTP_INVALID'):
                    self.verify()
                self.responses[health.FRONTEND + '/assets/' + asset] = original

    def test_html_fallback_is_not_an_asset_even_with_js_mime(self):
        for mime in ('text/html', 'application/javascript'):
            self.responses[health.FRONTEND + '/assets/app.js'] = ('200', mime, b'<!doctype html><html></html>')
            with self.assertRaisesRegex(health.HealthError, 'ASSET_CONTENT_INVALID'):
                self.verify()

    def test_root_requires_200_html(self):
        for response in [('302', 'text/html', b''), ('200', 'application/json', b'{}')]:
            self.responses[health.FRONTEND + '/'] = response
            with self.assertRaisesRegex(health.HealthError, 'HTML_INVALID'):
                self.verify()

    def test_root_requires_local_app_javascript(self):
        self.responses[health.FRONTEND + '/'] = ('200', 'text/html', b'<div id="root"></div><script src="https://cdn.hsmibot.org/app.js"></script>')
        with self.assertRaisesRegex(health.HealthError, 'HTML_ASSETS_MISSING'):
            self.verify()

    def test_healthz_requires_plain_ok(self):
        self.responses[health.FRONTEND + '/healthz'] = ('200', 'text/html', b'<html>ok</html>')
        with self.assertRaisesRegex(health.HealthError, 'HEALTHZ_INVALID'):
            self.verify()

    def test_old_build_cannot_pass(self):
        self.responses[health.FRONTEND + '/deploy-health.json'] = ('200', 'application/json', b'{"revision":"old-sha"}')
        with self.assertRaisesRegex(health.HealthError, 'BUILD_REVISION_MISMATCH'):
            self.verify()

    def test_loopback_and_unconfigured_proxy_api_fail_without_echoing_url(self):
        for url in ('http://localhost:8080', 'http://127.1:8080', 'http://127.0.0.1', 'http://[::1]',
                    'http://[::ffff:127.0.0.1]', 'http://0.0.0.0', '/api', 'https://user:SECRET@backend.hsmibot.org'):
            with self.subTest(url=url):
                with self.assertRaisesRegex(health.HealthError, '^API_CONFIG_INVALID$'):
                    health.api_origin(url)

    def test_public_api_route_must_be_openapi_not_spa_or_arbitrary_json(self):
        url = 'https://backend.hsmibot.org/v3/api-docs'
        for response in [('200', 'text/html', b'<html></html>'), ('200', 'application/json', b'{}'),
                         ('404', 'text/html', b'Not found'), ('500', 'application/json', b'{}'),
                         ('503', 'text/html', b'Unavailable')]:
            self.responses[url] = response
            with self.assertRaisesRegex(health.HealthError, 'BACKEND_API_INVALID'):
                self.verify()

    def test_protected_docs_do_not_fail_frontend_or_claim_api_contract_passed(self):
        url = 'https://backend.hsmibot.org/v3/api-docs'
        for status in ('401', '403'):
            with self.subTest(status=status):
                self.responses[url] = (status, 'text/html', b'Protected documentation')
                self.assertEqual(self.verify(), (3, 2, f'UNVERIFIED reason=DOCS_PROTECTED status={status}'))
        self.assertTrue(all('/api/accounts/' not in url for url in self.requests))

    def test_missing_and_unhealthy_and_wrong_container_fail(self):
        for stdout, code in [('new-id new-image true unhealthy', 'CONTAINER_UNHEALTHY'),
                             ('new-id new-image false healthy', 'CONTAINER_UNHEALTHY'),
                             ('old-id new-image true healthy', 'CONTAINER_IDENTITY_MISMATCH'),
                             ('new-id old-image true healthy', 'CONTAINER_IDENTITY_MISMATCH')]:
            with patch.object(health.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0, stdout, '')):
                with self.assertRaisesRegex(health.HealthError, code):
                    health.container('new-id', 'new-image')

    def test_http_timeout_is_a_specific_failure_and_does_not_dump_stderr(self):
        with patch.object(health.subprocess, 'run', side_effect=subprocess.TimeoutExpired('curl SECRET', 1)):
            with self.assertRaisesRegex(health.HealthError, '^HTTP_UNREACHABLE$'):
                health.request(health.FRONTEND, time.monotonic() + 1)

    def test_expired_budget_never_starts_another_request(self):
        with patch.object(health.subprocess, 'run') as run:
            with self.assertRaisesRegex(health.HealthError, '^TIMEOUT$'):
                health.request(health.FRONTEND, time.monotonic() - 1)
            run.assert_not_called()

    def test_cli_timeout_preserves_specific_failure_and_never_reports_pass(self):
        argv = ['verify-frontend.py', '--container-id', 'new-id', '--image-id', 'new-image', '--revision', 'new-sha', '--timeout', '1']
        output = io.StringIO()
        with patch.object(health.sys, 'argv', argv), patch.object(health.sys, 'stderr', output), \
             patch.object(health.time, 'monotonic', side_effect=[0, 0, 1, 2]), patch.object(health.time, 'sleep'), \
             patch.object(health, 'verify', side_effect=health.HealthError('ASSET_HTTP_INVALID')):
            self.assertEqual(health.main(), 1)
        self.assertEqual(output.getvalue().strip(), 'FE_HEALTH=FAIL ASSET_HTTP_INVALID')

    def test_cli_success_reports_all_checks_and_public_https_as_unverified(self):
        argv = ['verify-frontend.py', '--container-id', 'new-id', '--image-id', 'new-image', '--revision', 'new-sha']
        output = io.StringIO()
        with patch.object(health.sys, 'argv', argv), patch.object(health.sys, 'stdout', output), \
             patch.object(health, 'verify', return_value=(3, 2, 'PASS')):
            self.assertEqual(health.main(), 0)
        self.assertIn('FE_HEALTH=PASS revision=new-sha', output.getvalue())
        self.assertIn('public_https=UNVERIFIED', output.getvalue())
        self.assertIn('third_party_assets=UNVERIFIED count=2', output.getvalue())

    def test_cli_protected_docs_preserve_the_unverified_status(self):
        argv = ['verify-frontend.py', '--container-id', 'new-id', '--image-id', 'new-image', '--revision', 'new-sha']
        output = io.StringIO()
        with patch.object(health.sys, 'argv', argv), patch.object(health.sys, 'stdout', output), \
             patch.object(health, 'verify', return_value=(3, 2, 'UNVERIFIED reason=DOCS_PROTECTED status=401')):
            self.assertEqual(health.main(), 0)
        self.assertIn('FE_HEALTH backend_api=UNVERIFIED reason=DOCS_PROTECTED status=401', output.getvalue())
        self.assertNotIn('backend_api=PASS', output.getvalue())
        self.assertIn('FE_HEALTH=PASS revision=new-sha', output.getvalue())


if __name__ == '__main__':
    unittest.main()
