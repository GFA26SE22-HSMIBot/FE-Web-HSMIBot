import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { authApi } from '../src/services/authApi.ts';
import { retryDynamicImport } from '../src/utils/lazyWithRetry.ts';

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

  it('surfaces backend MEMBER_MOBILE_ONLY errors directly on email and Google login without redundant house waterfall', async () => {
    const g = globalThis as Record<string, unknown>;
    const prevStorage = g.localStorage;
    const prevFetch = g.fetch;
    const prevWindow = g.window;

    g.localStorage = createMemoryStorage();
    g.window = { dispatchEvent: () => true };
    g.fetch = () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            code: 'MEMBER_MOBILE_ONLY',
            message: 'Tài khoản thành viên (Member) chỉ được đăng nhập trên ứng dụng Mobile.',
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        )
      );

    try {
      await assert.rejects(
        () => authApi.login('member@example.com', 'Password123!'),
        (err: Error) => {
          assert.match(err.message, /Member|Mobile/);
          assert.doesNotMatch(err.message, /chưa được kích hoạt hoặc chưa xác minh/);
          return true;
        }
      );

      await assert.rejects(
        () => authApi.loginWithGoogle('google-id-token'),
        (err: Error) => {
          assert.match(err.message, /Member|Mobile/);
          assert.doesNotMatch(err.message, /chưa được kích hoạt hoặc bị vô hiệu hóa/);
          return true;
        }
      );
    } finally {
      if (prevStorage === undefined) delete g.localStorage;
      else g.localStorage = prevStorage;
      if (prevFetch === undefined) delete g.fetch;
      else g.fetch = prevFetch;
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
    }

    const loginFormSrc = readFileSync(resolve('src/features/auth/components/LoginForm.tsx'), 'utf8');
    const appSrc = readFileSync(resolve('src/App.tsx'), 'utf8');
    const appLayoutSrc = readFileSync(resolve('src/layouts/MainLayout/AppLayout.tsx'), 'utf8');

    assert.doesNotMatch(loginFormSrc, /houseApi\.listMyHouses/);
    assert.doesNotMatch(appSrc, /houseApi\.listMyHouses/);
    assert.doesNotMatch(appLayoutSrc, /Promise\.allSettled\(\[\s*houseApi\.listMyHouses/);
    for (const tab of [
      'incidents',
      'navigation',
      'mission_list',
      'family_members',
      'fire_matrix',
      'camera',
      'robot_commands',
      'map_management',
      'map_2d_editor',
      'settings',
    ]) {
      assert.match(appLayoutSrc, new RegExp(`'${tab}'`));
    }
    assert.match(appLayoutSrc, /await handlePrefetchTab\(tab\)/);
    assert.match(appLayoutSrc, /\},\s*2000\);/);
  });

  it('prevents a stale pre-login 401 refresh from clearing a freshly logged-in session', async () => {
    const g = globalThis as Record<string, unknown>;
    const prevStorage = g.localStorage;
    const prevFetch = g.fetch;
    const prevWindow = g.window;

    let releaseRefresh401: (() => void) | null = null;
    const dispatchedEvents: string[] = [];

    g.localStorage = createMemoryStorage();
    g.window = {
      dispatchEvent: (event: Event) => {
        dispatchedEvents.push(event.type);
        return true;
      },
    };
    g.fetch = (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh')) {
        return new Promise<Response>((resolveFetch) => {
          releaseRefresh401 = () =>
            resolveFetch(
              new Response(JSON.stringify({ code: 'INVALID_REFRESH', message: 'Expired' }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' },
              })
            );
        });
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              accessToken: 'fresh_login_jwt',
              tokenType: 'Bearer',
              expiresIn: 900,
              account: {
                accountId: 7,
                email: 'owner@example.com',
                fullName: 'Owner',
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
      const staleRefresh = authApi.refresh().catch(() => undefined);
      await authApi.login('owner@example.com', 'Password123!');

      // Stale pre-login refresh finally resolves with 401
      releaseRefresh401?.();
      await staleRefresh;

      assert.equal(authApi.getAccessToken(), 'fresh_login_jwt');
      assert.ok(localStorage.getItem('hsmibot_user'));
      assert.equal(dispatchedEvents.includes('hsmibot:session-expired'), false);
    } finally {
      if (prevStorage === undefined) delete g.localStorage;
      else g.localStorage = prevStorage;
      if (prevFetch === undefined) delete g.fetch;
      else g.fetch = prevFetch;
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
    }
  });

  it('guards against client clock skew via expiresIn and decodes unpadded Base64URL JWT payloads cleanly', () => {
    const g = globalThis as Record<string, unknown>;
    const prevStorage = g.localStorage;
    g.localStorage = createMemoryStorage();

    try {
      const makeJwt = (payloadObj: Record<string, unknown>) => {
        const hdr = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
        const pay = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
        return `${hdr}.${pay}.sig`;
      };

      // Even if server exp looks past in client clock time, expiresIn=900 keeps token fresh
      const skewedJwt = makeJwt({ sub: '1', exp: Math.floor(Date.now() / 1000) - 120 });
      authApi.setAccessToken(skewedJwt, 900);
      assert.equal(authApi.isTokenExpiringSoon(30), false);

      // Unpadded base64url fallback when expiresIn is omitted (length % 4 !== 0)
      const unpaddedJwt = makeJwt({ sub: '1234', exp: Math.floor(Date.now() / 1000) + 600 });
      assert.notEqual(unpaddedJwt.split('.')[1].length % 4, 0);
      authApi.setAccessToken(unpaddedJwt);
      assert.equal(authApi.isTokenExpiringSoon(30), false);
    } finally {
      if (prevStorage === undefined) delete g.localStorage;
      else g.localStorage = prevStorage;
    }

    const mainSrc = readSrcSafe('src/main.tsx');
    const appSrc = readSrcSafe('src/App.tsx');
    const appLayoutSrc = readSrcSafe('src/layouts/MainLayout/AppLayout.tsx');
    const cameraFeedSrc = readSrcSafe('src/features/camera/components/RobotCameraFeed.tsx');

    assert.match(mainSrc, /vite:preloadError/);
    assert.match(appSrc, /React\.lazy\(loadAppLayout\)/);
    assert.match(appSrc, /loadAppLayout\(\)/);
    assert.doesNotMatch(appSrc, /getAuthGeneration\(\)\s*===\s*bootGen\)\s*setIsCheckingSession\(false\)/);
    assert.match(appLayoutSrc, /hsmibot_houses_cache_u_/);
    assert.match(appLayoutSrc, /hasMember && !hasOwner/);
    assert.match(appLayoutSrc, /hsmibot_login_notice/);
    assert.match(loginFormSrcSafe(), /hsmibot_login_notice/);
    assert.match(cameraFeedSrc, /useHouseCameraRobot\(houseId,\s*shouldLookupRobot\)/);
  });

  it('retries transient dynamic import failures before rethrowing', async () => {
    let attempts = 0;
    const resolved = await retryDynamicImport(async () => {
      attempts += 1;
      if (attempts < 2) throw new Error('Transient chunk error');
      return 'chunk-ok';
    }, 2, 1);
    assert.equal(resolved, 'chunk-ok');
    assert.equal(attempts, 2);

    let failAttempts = 0;
    await assert.rejects(
      () =>
        retryDynamicImport(async () => {
          failAttempts += 1;
          throw new Error('Permanent chunk error');
        }, 2, 1),
      /Permanent chunk error/
    );
    assert.equal(failAttempts, 3);
  });
});

function loginFormSrcSafe(): string {
  return readSrcSafe('src/features/auth/components/LoginForm.tsx');
}

function readSrcSafe(relPath: string): string {
  return readFileSync(resolve(relPath), 'utf8');
}
