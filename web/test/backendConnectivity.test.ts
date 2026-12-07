import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKEND_RECOVERED_EVENT,
  classifyFetchException,
  formatCatchErrorMessage,
  formatHttpFailureMessage,
  getBackendConnectivity,
  isGatewayOutageResponse,
  reportBackendReachable,
  reportBackendUnavailable,
  resetBackendConnectivityForTest,
  subscribeBackendConnectivity,
  unavailableMessageForReason,
} from '../src/services/backendConnectivity';
import { authApi } from '../src/services/authApi';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeNonExpiringJwt(): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  return `${header}.${payload}.sig`;
}

async function withMockedBrowserAndFetch(
  fetchImpl: typeof fetch,
  run: (dispatchedEvents: string[]) => Promise<void>,
) {
  const prevStorage = (globalThis as Record<string, unknown>).localStorage;
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevFetch = globalThis.fetch;
  const dispatchedEvents: string[] = [];

  resetBackendConnectivityForTest();
  (globalThis as Record<string, unknown>).localStorage = createMemoryStorage();
  (globalThis as Record<string, unknown>).window = {
    dispatchEvent(evt: Event) {
      dispatchedEvents.push(evt.type);
      return true;
    },
  };
  globalThis.fetch = fetchImpl;

  try {
    await run(dispatchedEvents);
  } finally {
    resetBackendConnectivityForTest();
    if (prevStorage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      (globalThis as Record<string, unknown>).localStorage = prevStorage;
    }
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
    globalThis.fetch = prevFetch;
  }
}

test('isGatewayOutageResponse distinguishes reverse-proxy outages from domain JSON 503', () => {
  const html502 = new Response('<html><title>502 Bad Gateway</title></html>', {
    status: 502,
    headers: { 'content-type': 'text/html' },
  });
  const html504 = new Response('<html><title>504 Gateway Time-out</title></html>', {
    status: 504,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
  const html503 = new Response('<html><title>503 Service Temporarily Unavailable</title></html>', {
    status: 503,
    headers: { 'content-type': 'text/html' },
  });
  const domainJson503 = Response.json(
    { code: 'ROBOT_OPERATION_UNAVAILABLE', message: 'Robot tạm thời ngoại tuyến.' },
    { status: 503 },
  );
  const json500 = Response.json({ message: 'Internal error' }, { status: 500 });
  const ok200 = Response.json({ data: {} }, { status: 200 });

  assert.equal(isGatewayOutageResponse(html502), true);
  assert.equal(isGatewayOutageResponse(html504), true);
  assert.equal(isGatewayOutageResponse(html503), true);
  assert.equal(isGatewayOutageResponse(domainJson503), false);
  assert.equal(isGatewayOutageResponse(json500), false);
  assert.equal(isGatewayOutageResponse(ok200), false);
});

test('classifyFetchException ignores AbortError and classifies network failures', () => {
  const abortErr = Object.assign(new Error('The user aborted a request.'), { name: 'AbortError' });
  const netErr = new TypeError('Failed to fetch');

  assert.equal(classifyFetchException(abortErr), null);
  assert.equal(classifyFetchException(netErr), 'network_error');
});

test('formatHttpFailureMessage and formatCatchErrorMessage translate proxy HTML and raw fetch errors', () => {
  const html502 = new Response('<html>502 Bad Gateway</html>', {
    status: 502,
    headers: { 'content-type': 'text/html' },
  });
  const domainJson503 = Response.json(
    { code: 'ROBOT_OPERATION_UNAVAILABLE', message: 'Robot đang mất kết nối MQTT.' },
    { status: 503 },
  );

  assert.equal(
    formatHttpFailureMessage(html502, null, 'Fallback'),
    unavailableMessageForReason('server_unavailable', true),
  );
  assert.equal(
    formatHttpFailureMessage(domainJson503, 'Robot đang mất kết nối MQTT.', 'Fallback'),
    'Robot đang mất kết nối MQTT.',
  );
  assert.equal(
    formatCatchErrorMessage(new TypeError('Failed to fetch'), 'Fallback', true),
    unavailableMessageForReason('network_error', true),
  );
  assert.equal(
    formatCatchErrorMessage(new TypeError('Failed to fetch'), 'Fallback', false),
    unavailableMessageForReason('network_error', false),
  );
});

test('connectivity store emits transitions and dispatches BACKEND_RECOVERED_EVENT on recovery', async () => {
  await withMockedBrowserAndFetch(async () => Response.json({}), async (events) => {
    const snapshots: boolean[] = [];
    const unsubscribe = subscribeBackendConnectivity((state) => {
      snapshots.push(state.unavailable);
    });

    reportBackendUnavailable('server_unavailable', 502);
    reportBackendUnavailable('server_unavailable', 502); // unchanged should not re-emit
    assert.deepEqual(getBackendConnectivity().unavailable, true);
    assert.equal(getBackendConnectivity().statusCode, 502);

    reportBackendReachable();
    assert.equal(getBackendConnectivity().unavailable, false);
    assert.deepEqual(snapshots, [true, false]);
    assert.deepEqual(events, [BACKEND_RECOVERED_EVENT]);

    unsubscribe();
  });
});

test('authApi.refresh keeps existing session on 502 HTML outage and clears session on 401 JSON', async () => {
  await withMockedBrowserAndFetch(
    async () =>
      new Response('<html>502 Bad Gateway</html>', {
        status: 502,
        headers: { 'content-type': 'text/html' },
      }),
    async (events) => {
      const token = makeNonExpiringJwt();
      authApi.setAccessToken(token);
      localStorage.setItem('hsmibot_user', JSON.stringify({ id: 'usr_1', email: 'owner@example.test', name: 'Owner' }));

      await assert.rejects(() => authApi.refresh(), (err: Error) => {
        assert.equal(err.message, unavailableMessageForReason('server_unavailable', true));
        return true;
      });

      assert.equal(authApi.getAccessToken(), token);
      assert.equal(localStorage.getItem('hsmibot_user') !== null, true);
      assert.equal(getBackendConnectivity().unavailable, true);
      assert.equal(getBackendConnectivity().statusCode, 502);
      assert.equal(events.includes('hsmibot:session-expired'), false);
    },
  );

  await withMockedBrowserAndFetch(
    async () =>
      Response.json(
        { code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token hết hạn' },
        { status: 401 },
      ),
    async (events) => {
      const token = makeNonExpiringJwt();
      authApi.setAccessToken(token);

      await assert.rejects(() => authApi.refresh(), (err: Error) => {
        assert.equal(err.message, 'Refresh token hết hạn');
        return true;
      });

      assert.equal(authApi.getAccessToken(), null);
      assert.equal(events.includes('hsmibot:session-expired'), true);
    },
  );
});

test('authApi.authFetch clears outage on JSON 503 robot error and flags 502 HTML outage', async () => {
  let mode: '502' | '503-json' = '502';
  await withMockedBrowserAndFetch(
    async () => {
      if (mode === '502') {
        return new Response('<html>502 Bad Gateway</html>', {
          status: 502,
          headers: { 'content-type': 'text/html' },
        });
      }
      return Response.json(
        { code: 'ROBOT_OPERATION_UNAVAILABLE', message: 'Robot offline' },
        { status: 503 },
      );
    },
    async (events) => {
      authApi.setAccessToken(makeNonExpiringJwt());

      const r1 = await authApi.authFetch('/api/accounts/me');
      assert.equal(r1.status, 502);
      assert.equal(getBackendConnectivity().unavailable, true);
      assert.equal(getBackendConnectivity().reason, 'server_unavailable');

      mode = '503-json';
      const r2 = await authApi.authFetch('/api/houses/10/robots/3/command');
      assert.equal(r2.status, 503);
      assert.equal(getBackendConnectivity().unavailable, false);
      assert.deepEqual(events, [BACKEND_RECOVERED_EVENT]);
    },
  );
});
