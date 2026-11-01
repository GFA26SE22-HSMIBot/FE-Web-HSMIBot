import test from 'node:test';
import assert from 'node:assert/strict';
import { configuredBackendOrigin } from '../src/lib/backendOrigin';
import { deploymentHealth } from '../deploy/buildHealth';

test('Node tests without import.meta.env retain the existing API default', () => {
  assert.equal(configuredBackendOrigin(undefined), 'http://103.162.30.161:8080');
});

test('build metadata and browser share URL priority and normalization', () => {
  const env = { VITE_API_BASE_URL: 'https://backend.hsmibot.org/api/', VITE_API_URL: 'http://localhost:8080' };
  assert.equal(configuredBackendOrigin(env), 'https://backend.hsmibot.org');
  const plugin = deploymentHealth(env, 'a'.repeat(40));
  let emitted: any;
  (plugin.generateBundle as Function).call({ emitFile: (asset: any) => { emitted = asset; } });
  assert.deepEqual(JSON.parse(emitted.source), { revision: 'a'.repeat(40), apiBaseUrl: configuredBackendOrigin(env) });
});

for (const url of ['http://localhost:8080', 'http://127.0.0.1:8080', 'http://0.0.0.0:8080', 'http://[::1]:8080',
  'http://api.test:8080', '/api', 'not-a-url', 'https://user:private-password@backend.hsmibot.org']) {
  test(`deployment build rejects invalid/development URL case ${url.includes('private-password') ? 'credentials' : url}`, () => {
    assert.throws(() => deploymentHealth({ VITE_API_URL: url }, 'a'.repeat(40)),
      error => error instanceof Error && error.message === 'FE_BUILD=FAIL API_CONFIG_INVALID');
  });
}

test('manifest includes only explicitly selected public fields', () => {
  const plugin = deploymentHealth({ VITE_API_URL: 'https://backend.hsmibot.org', PRIVATE_TOKEN: 'DO_NOT_EMIT', VITE_GOOGLE_CLIENT_ID: 'UNRELATED' }, 'b'.repeat(40));
  let source = '';
  (plugin.generateBundle as Function).call({ emitFile: (asset: any) => { source = asset.source; } });
  assert.equal(source.includes('DO_NOT_EMIT'), false);
  assert.equal(source.includes('UNRELATED'), false);
  assert.deepEqual(Object.keys(JSON.parse(source)).sort(), ['apiBaseUrl', 'revision']);
});
