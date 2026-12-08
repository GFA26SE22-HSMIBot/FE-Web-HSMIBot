import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { authApi } from '../src/services/authApi.ts';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
    get length() {
      return store.size;
    },
  };
}

describe('Instant optimistic logout & session safety', () => {
  it('clears local session synchronously before /api/auth/logout resolves and deduplicates concurrent calls', async () => {
    const g = globalThis as Record<string, unknown>;
    const prevStorage = g.localStorage;
    const prevFetch = g.fetch;
    const prevWindow = g.window;

    let releaseFetch: (() => void) | null = null;
    const fetchCalls: Array<{ url: string; init?: RequestInit }> = [];
    const dispatchedEvents: string[] = [];

    g.localStorage = createMemoryStorage({
      hsmibot_access_token: 'fake.jwt.token',
      hsmibot_user: JSON.stringify({ id: 'usr_1', name: 'Test User', email: 'test@example.com' }),
      hsmibot_selected_house_id: '42',
    });
    g.window = {
      dispatchEvent: (event: Event) => {
        dispatchedEvents.push(event.type);
        return true;
      },
    };
    g.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      fetchCalls.push({ url: String(input), init });
      return new Promise<Response>((resolveFetch) => {
        releaseFetch = () => resolveFetch(new Response(JSON.stringify({}), { status: 200 }));
      });
    };

    try {
      const p1 = authApi.logout();
      const p2 = authApi.logout();

      // Local session is wiped in 0ms while /api/auth/logout is still in flight
      assert.equal(localStorage.getItem('hsmibot_access_token'), null);
      assert.equal(localStorage.getItem('hsmibot_user'), null);
      assert.equal(localStorage.getItem('hsmibot_selected_house_id'), null);
      assert.equal(dispatchedEvents.includes('hsmibot:session-expired'), true);

      // Concurrent logout calls share the single network request with keepalive & credentials
      assert.equal(fetchCalls.length, 1);
      assert.match(fetchCalls[0].url, /\/api\/auth\/logout$/);
      assert.equal(fetchCalls[0].init?.keepalive, true);
      assert.equal(fetchCalls[0].init?.credentials, 'include');

      releaseFetch?.();
      await Promise.all([p1, p2]);
    } finally {
      if (prevStorage === undefined) delete g.localStorage;
      else g.localStorage = prevStorage;
      if (prevFetch === undefined) delete g.fetch;
      else g.fetch = prevFetch;
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
    }
  });

  it('aborts and resolves cleanly when /api/auth/logout hangs past timeoutMs', async () => {
    const g = globalThis as Record<string, unknown>;
    const prevStorage = g.localStorage;
    const prevFetch = g.fetch;
    const prevWindow = g.window;

    let sawAbort = false;
    g.localStorage = createMemoryStorage({ hsmibot_access_token: 'tok' });
    g.window = { dispatchEvent: () => true };
    g.fetch = (_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          sawAbort = true;
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });

    try {
      await authApi.logout({ timeoutMs: 25 });
      assert.equal(sawAbort, true);
      assert.equal(localStorage.getItem('hsmibot_access_token'), null);
    } finally {
      if (prevStorage === undefined) delete g.localStorage;
      else g.localStorage = prevStorage;
      if (prevFetch === undefined) delete g.fetch;
      else g.fetch = prevFetch;
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
    }
  });

  it('waits for an in-flight logout before dispatching /api/auth/login', async () => {
    const g = globalThis as Record<string, unknown>;
    const prevStorage = g.localStorage;
    const prevFetch = g.fetch;
    const prevWindow = g.window;

    const callOrder: string[] = [];
    let finishLogout: (() => void) | null = null;

    g.localStorage = createMemoryStorage({ hsmibot_access_token: 'old_tok' });
    g.window = { dispatchEvent: () => true };
    g.fetch = (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/logout')) {
        callOrder.push('logout:start');
        return new Promise<Response>((resolveFetch) => {
          finishLogout = () => {
            callOrder.push('logout:end');
            resolveFetch(new Response(JSON.stringify({}), { status: 200 }));
          };
        });
      }
      callOrder.push('login:start');
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              accessToken: 'new_tok',
              tokenType: 'Bearer',
              expiresIn: 900,
              account: {
                accountId: 1,
                email: 'user@example.com',
                fullName: 'User',
                status: 'ACTIVE',
                systemRole: 'USER',
                emailVerified: true,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
    };

    try {
      const logoutPromise = authApi.logout({ timeoutMs: 2000 });
      const loginPromise = authApi.login('user@example.com', 'Password123!');

      // Give microtasks a chance to run; /api/auth/login must not start before logout resolves
      await new Promise((r) => setTimeout(r, 20));
      assert.deepEqual(callOrder, ['logout:start']);

      finishLogout?.();
      await Promise.all([logoutPromise, loginPromise]);
      assert.deepEqual(callOrder, ['logout:start', 'logout:end', 'login:start']);
    } finally {
      if (prevStorage === undefined) delete g.localStorage;
      else g.localStorage = prevStorage;
      if (prevFetch === undefined) delete g.fetch;
      else g.fetch = prevFetch;
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
    }
  });

  it('does not attach navigation prefetch to logout buttons and switches UI without awaiting network logout', () => {
    const sidebar = readFileSync(resolve('src/layouts/MainLayout/Sidebar.tsx'), 'utf8');
    const app = readFileSync(resolve('src/App.tsx'), 'utf8');

    const logoutHandlers = sidebar.match(/title=\{t\.logout\}/g) ?? [];
    assert.equal(logoutHandlers.length, 2);

    // Ensure neither collapsed nor expanded logout button triggers navigation prefetch
    const logoutButtonChunks = sidebar.split(/title=\{t\.logout\}/);
    for (const prefix of logoutButtonChunks.slice(0, -1)) {
      const btnStart = prefix.lastIndexOf('<button');
      const btnSnippet = prefix.slice(btnStart);
      assert.doesNotMatch(btnSnippet, /onPrefetchTab\?\.\('navigation'\)/);
    }

    const handleLogoutStart = app.indexOf('const handleLogout');
    const handleLogoutSnippet = app.slice(handleLogoutStart, handleLogoutStart + 320);
    assert.doesNotMatch(handleLogoutSnippet, /await\s+authApi\.logout\(\)/);
    assert.match(handleLogoutSnippet, /setCurrentUser\(null\)/);
  });
});
