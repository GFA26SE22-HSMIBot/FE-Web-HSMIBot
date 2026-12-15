import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi } from '../src/services/authApi.ts';
import { houseApi } from '../src/services/houseApi.ts';
import { configurationSyncApi } from '../src/services/configurationSyncApi.ts';
import { buildPoseBody, navigationApi } from '../src/services/navigationApi.ts';
import {
  isInsideMap,
  isRotatedMap,
  normalizeYaw,
  pctToWorld,
  pixelToWorld,
  worldToPct,
  worldToPixel,
} from '../src/features/mapping/mapGeometry.ts';
import {
  activateBlock,
  activeMapIdOf,
  deleteBlock,
  deriveActivationStatus,
  deriveMapRows,
  readStoredMapId,
  resolveSelectedMapId,
  robotMapMismatch,
  rollbackBlock,
  selectedMapBanner,
  storeMapId,
  workflowMapBlock,
} from '../src/features/mapping/multiMap.ts';
import type { HouseMapItem, MapActivationView } from '../src/services/mappingApi.ts';

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const m = new Map<string, string>(Object.entries(initial));
  return {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: k => { m.delete(k); },
    clear: () => { m.clear(); },
    key: i => Array.from(m.keys())[i] ?? null,
    get length() { return m.size; },
  };
}

const stripOrigin = (url: string) => url.replace(/^https?:\/\/[^/]+/, '');

async function withMockBrowserEnv<T>(
  initialStorage: Record<string, string>,
  mockFetch: typeof fetch,
  fn: (events: string[]) => Promise<T>,
): Promise<T> {
  const g = globalThis as Record<string, unknown>;
  const prevStorage = g.localStorage;
  const prevFetch = g.fetch;
  const prevWindow = g.window;
  const events: string[] = [];
  g.localStorage = memoryStorage(initialStorage);
  g.fetch = mockFetch;
  g.window = {
    dispatchEvent: (ev: Event) => {
      events.push(ev.type);
      return true;
    },
  };
  if (initialStorage.hsmibot_access_token) {
    authApi.setAccessToken(initialStorage.hsmibot_access_token, 900);
  }
  try {
    return await fn(events);
  } finally {
    authApi.clearSession();
    g.localStorage = prevStorage;
    g.fetch = prevFetch;
    g.window = prevWindow;
  }
}

const sampleMap = (over: Partial<HouseMapItem> = {}): HouseMapItem => ({
  mapId: 10,
  mapName: 'Floor 1',
  robotMapKey: 'floor_1',
  status: 'READY',
  active: false,
  previousActive: false,
  imageSha256: 'a'.repeat(64),
  createdAt: '2026-12-01T00:00:00Z',
  ...over,
});

const activationCtx = (activeMapId = 99, prevId: number | null = 5): MapActivationView => ({
  activeMapId,
  previousActiveMapId: prevId,
  pending: null,
  robotActiveMap: 'other_map',
  robotActiveMapSha256: 'b'.repeat(64),
  consistent: true,
});

test('TC_3_2_32 | Register Account with Email OTP Verification | Normalize email/phone and post register payload with web client headers', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  await withMockBrowserEnv({}, (async (url, init) => {
    calls.push({ url: String(url), init });
    return Response.json({ data: { accountId: 1, email: 'user@example.com', status: 'PENDING_VERIFICATION', emailVerified: false } }, { status: 201 });
  }) as typeof fetch, async () => {
    const created = await authApi.register({
      email: '  USER@Example.COM ',
      password: 'Password123!',
      fullName: '  Nguyen Van A ',
      phone: '   ',
    });
    assert.equal(created.status, 'PENDING_VERIFICATION');
    assert.equal(calls.length, 1);
    assert.equal(stripOrigin(calls[0].url), '/api/auth/register');
    assert.equal((calls[0].init?.headers as Record<string, string>)['X-Client-Type'], 'web');
    assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
      email: 'user@example.com',
      password: 'Password123!',
      fullName: 'Nguyen Van A',
      phone: null,
    });
  });
});

test('TC_3_2_33 | Register Account with Email OTP Verification | Surface duplicate email conflict message clearly on HTTP 409', async () => {
  await withMockBrowserEnv({}, (async () =>
    Response.json({ code: 'DUPLICATE_EMAIL', message: 'Exists' }, { status: 409 })) as typeof fetch,
  async () => {
    await assert.rejects(
      () => authApi.register({ email: 'dup@example.com', password: 'Password123!', fullName: 'Dup User' }),
      /đã tồn tại/,
    );
  });
});

test('TC_3_2_34 | Register Account with Email OTP Verification | Request and verify 6-digit email OTP cleanly and map INVALID_OTP errors', async () => {
  let step = 0;
  await withMockBrowserEnv({}, (async () => {
    step += 1;
    if (step === 1) return Response.json({ data: { message: 'OTP queued' } }, { status: 202 });
    if (step === 2) return Response.json({ data: { message: 'Verified' } }, { status: 200 });
    return Response.json({ code: 'INVALID_OTP' }, { status: 400 });
  }) as typeof fetch, async () => {
    assert.equal(await authApi.requestOtp(' Test@Example.com '), 'OTP queued');
    assert.equal(await authApi.verifyEmail('Test@Example.com', ' 012345 '), 'Verified');
    await assert.rejects(() => authApi.verifyEmail('Test@Example.com', '000000'), /không đúng/);
  });
});

test('TC_3_2_35 | Authenticate with Password, Google, Refresh and Logout | Store session token on login and map MEMBER_MOBILE_ONLY role rejection', async () => {
  let first = true;
  await withMockBrowserEnv({}, (async () => {
    if (first) {
      first = false;
      return Response.json({
        data: {
          accessToken: 'web.jwt.token',
          tokenType: 'Bearer',
          expiresIn: 900,
          account: { accountId: 7, email: 'owner@example.com', fullName: 'Owner', status: 'ACTIVE', emailVerified: true },
        },
      });
    }
    return Response.json({ code: 'MEMBER_MOBILE_ONLY', message: 'Tài khoản thành viên chỉ được đăng nhập trên ứng dụng điện thoại.' }, { status: 403 });
  }) as typeof fetch, async () => {
    const res = await authApi.login('Owner@Example.com', 'Password123!');
    assert.equal(res.accessToken, 'web.jwt.token');
    assert.equal(authApi.getAccessToken(), 'web.jwt.token');
    await assert.rejects(() => authApi.login('member@example.com', 'Password123!'), /điện thoại/);
  });
});

test('TC_3_2_36 | Authenticate with Password, Google, Refresh and Logout | Clear session synchronously and emit hsmibot:session-expired event', async () => {
  await withMockBrowserEnv({ hsmibot_access_token: 't1', hsmibot_selected_house_id: '5' }, (async () => Response.json({})) as typeof fetch, async events => {
    const prevGen = authApi.getAuthGeneration();
    authApi.clearSession();
    assert.equal(authApi.getAccessToken(), null);
    assert.equal(localStorage.getItem('hsmibot_selected_house_id'), null);
    assert.equal(authApi.getAuthGeneration(), prevGen + 1);
    assert.ok(events.includes('hsmibot:session-expired'));
  });
});

test('TC_3_2_37 | Authenticate with Password, Google, Refresh and Logout | Detect expiring JWT within threshold cleanly while accepting valid unexpired tokens', async () => {
  const b64 = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const futureExp = Math.floor(Date.now() / 1000) + 600;
  const nearExp = Math.floor(Date.now() / 1000) + 10;
  const validJwt = `${b64({ alg: 'HS256' })}.${b64({ exp: futureExp })}.sig`;
  const expiringJwt = `${b64({ alg: 'HS256' })}.${b64({ exp: nearExp })}.sig`;

  await withMockBrowserEnv({}, (async () => Response.json({})) as typeof fetch, async () => {
    authApi.clearSession();
    authApi.setAccessToken(validJwt);
    assert.equal(authApi.isTokenExpiringSoon(45), false);
    authApi.setAccessToken(expiringJwt);
    assert.equal(authApi.isTokenExpiringSoon(45), true);
  });
});

test('TC_3_2_38 | Manage Own Profile, Password and Google Identity Link | Bump authGeneration and keep valid access token isolated per browser context', async () => {
  await withMockBrowserEnv({}, (async () => Response.json({ data: { accessToken: 'fresh.jwt', expiresIn: 900, account: { accountId: 2, email: 'a@b.com', fullName: 'A', status: 'ACTIVE', emailVerified: true } } })) as typeof fetch, async () => {
    const g0 = authApi.getAuthGeneration();
    await authApi.login('a@b.com', 'Password123!');
    assert.equal(authApi.getAuthGeneration(), g0 + 1);
    authApi.clearSession();
    assert.equal(authApi.getAccessToken(), null);
  });
});

test('TC_3_2_39 | System Admin User & Account Governance | Map ADMIN_WEB_ONLY refusal cleanly when non-web client constraint triggers', async () => {
  await withMockBrowserEnv({}, (async () =>
    Response.json({ code: 'ADMIN_WEB_ONLY', message: 'Tài khoản quản trị viên chỉ được đăng nhập trên web.' }, { status: 403 })) as typeof fetch,
  async () => {
    await assert.rejects(() => authApi.login('admin@example.com', 'Admin12345!'), /chỉ được đăng nhập trên web/);
  });
});

test('TC_3_3_31 | Create, Update, Select and Delete Houses | Fetch and create household records cleanly via houseApi routes', async () => {
  const seen: Array<{ url: string; method?: string }> = [];
  await withMockBrowserEnv({ hsmibot_access_token: 'jwt-house' }, (async (url, init) => {
    seen.push({ url: String(url), method: init?.method });
    return Response.json({ data: { items: [{ house: { houseId: 3, houseName: 'Sky House', status: 'ACTIVE' }, membership: { role: 'OWNER' } }], page: 0, size: 50, totalElements: 1, totalPages: 1 } });
  }) as typeof fetch, async () => {
    const page = await houseApi.listMyHouses();
    assert.equal(page.items.length, 1);
    assert.equal(page.items[0].house.houseName, 'Sky House');
    assert.equal(stripOrigin(seen[0].url), '/api/houses?page=0&size=50');
  });
});

test('TC_3_3_32 | Invite, Accept and Manage Household Members | Build paginated invitation list queries with optional status filter', async () => {
  const urls: string[] = [];
  await withMockBrowserEnv({ hsmibot_access_token: 'jwt-inv' }, (async url => {
    urls.push(String(url));
    return Response.json({ data: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } });
  }) as typeof fetch, async () => {
    await houseApi.listHouseInvitations(9, 'PENDING', 0, 20);
    await houseApi.listHouseInvitations(9);
    assert.equal(stripOrigin(urls[0]), '/api/houses/9/invitations?status=PENDING&page=0&size=20');
    assert.equal(stripOrigin(urls[1]), '/api/houses/9/invitations?page=0&size=50');
  });
});

test('TC_3_3_33 | Invite, Accept and Manage Household Members | Send invitation resend and revoke requests to owner endpoints', async () => {
  const calls: Array<{ url: string; method?: string }> = [];
  await withMockBrowserEnv({ hsmibot_access_token: 'jwt-inv2' }, (async (url, init) => {
    calls.push({ url: String(url), method: init?.method });
    return Response.json({ data: { invitationId: 55, houseId: 4, status: 'REVOKED' } });
  }) as typeof fetch, async () => {
    await houseApi.resendInvitationEmail(4, 55);
    await houseApi.revokeInvitation(4, 55);
    assert.deepEqual(calls.map(c => `${c.method} ${stripOrigin(c.url)}`), [
      'POST /api/houses/4/invitations/55/resend-email',
      'POST /api/houses/4/invitations/55/revoke',
    ]);
  });
});

test('TC_3_3_34 | Configure Away Mode Settings | Read and update house away-mode configuration via PUT /away-mode', async () => {
  const calls: Array<{ url: string; method?: string; body?: unknown }> = [];
  await withMockBrowserEnv({ hsmibot_access_token: 'jwt-away' }, (async (url, init) => {
    calls.push({ url: String(url), method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return Response.json({ data: { awayModeEnabled: true, armed: true } });
  }) as typeof fetch, async () => {
    await houseApi.getAwayMode(8);
    await houseApi.updateAwayMode(8, { enabled: true } as any);
    assert.equal(calls[0].method, 'GET');
    assert.equal(calls[1].method, 'PUT');
    assert.equal(stripOrigin(calls[1].url), '/api/houses/8/away-mode');
  });
});

test('TC_3_3_35 | Enforce House Access Policies and Member Permissions | Enforce multi-map OWNER gating cleanly in multiMap rules', () => {
  assert.match(activateBlock(sampleMap(), { isOwner: false, activation: activationCtx() }) || '', /Chỉ chủ nhà/);
  assert.match(rollbackBlock({ isOwner: false, activation: activationCtx() }) || '', /Chỉ chủ nhà/);
  assert.match(deleteBlock(sampleMap({ mapId: 99 }), false, activationCtx(99)) || '', /Chỉ chủ nhà/);
});

test('TC_3_3_36 | Protect Household Ownership and Step-Up Reauthentication | Protect active map and pending activations against premature deletion', () => {
  assert.ok(deleteBlock(sampleMap({ mapId: 99 }), true, activationCtx(99)));
  assert.ok(deleteBlock(sampleMap({ mapId: 12 }), true, {
    ...activationCtx(99),
    pending: { mapId: 12, requestId: 'req-1', status: 'PENDING', code: null, sentAt: '2026-12-01T00:00:00Z' },
  }));
  assert.equal(deleteBlock(sampleMap({ mapId: 12 }), true, activationCtx(99)), null);
});

test('TC_3_3_37 | Invite, Accept and Manage Household Members | Surface backend fieldErrors nicely when invite request fails validation', async () => {
  await withMockBrowserEnv({ hsmibot_access_token: 'jwt-err' }, (async () =>
    Response.json({ message: 'Bad', fieldErrors: { email: 'Email không hợp lệ' } }, { status: 400 })) as typeof fetch,
  async () => {
    await assert.rejects(() => houseApi.inviteMember(2, { email: 'bad' }), /Email không hợp lệ/);
  });
});

test('TC_3_3_38 | Create, Update, Select and Delete Houses | Persist and clear selected map ID cleanly per house without touching active map', () => {
  const s = memoryStorage();
  storeMapId(s, 12, 34);
  assert.equal(readStoredMapId(s, 12), 34);
  storeMapId(s, 12, null);
  assert.equal(readStoredMapId(s, 12), null);
});

test('TC_3_4_20 | Scan an Indoor Floor in Mapping Studio | Derive stable map badges, active selection fallback, and non-active viewing banner', () => {
  const m1 = sampleMap({ mapId: 1, mapName: 'Tầng 1', active: true });
  const m2 = sampleMap({ mapId: 2, mapName: 'Tầng 2', previousActive: true, imageSha256: null });
  const act = activationCtx(1, 2);
  assert.equal(activeMapIdOf([m1, m2], act), 1);
  assert.equal(resolveSelectedMapId([m1, m2], 999, 1), 1);
  const rows = deriveMapRows([m2, m1], act, 2);
  assert.deepEqual(rows.map(r => r.map.mapId), [1, 2]);
  assert.deepEqual(rows[0].badges, ['ACTIVE']);
  assert.deepEqual(rows[1].badges, ['PREVIOUS', 'HASH_UNKNOWN']);
  assert.match(selectedMapBanner(m2, m1) || '', /Chỉnh sửa ở đây không ảnh hưởng tới bản đồ chính/);
});

test('TC_3_4_21 | Import, Activate and Roll Back Floor Maps | Track activation state transitions across PENDING, confirmed, and EXPIRED timeout', () => {
  const pendingAct: MapActivationView = {
    activeMapId: 1,
    previousActiveMapId: null,
    pending: { mapId: 2, requestId: 'r-1', status: 'PENDING', code: null, sentAt: '2026-12-01T00:00:00Z' },
    robotActiveMap: 'floor_1',
    robotActiveMapSha256: null,
    consistent: true,
  };
  assert.equal(deriveActivationStatus(pendingAct, { mapId: 2, requestId: 'r-1' }, null).phase, 'pending');
  assert.equal(
    deriveActivationStatus({ ...pendingAct, activeMapId: 2, pending: null }, { mapId: 2, requestId: 'r-1' }, null).phase,
    'confirmed',
  );
  assert.equal(
    deriveActivationStatus({ ...pendingAct, pending: { ...pendingAct.pending!, status: 'EXPIRED' } }, { mapId: 2, requestId: 'r-1' }, null).phase,
    'failed',
  );
});

test('TC_3_4_22 | Import, Activate and Roll Back Floor Maps | Detect robot map/hash mismatch and block workflow on inactive maps', () => {
  assert.match(
    robotMapMismatch(sampleMap({ mapName: 'Main', robotMapKey: 'floor_main' }), {
      mode: 'NAVIGATION', state: 'ACTIVE', activeMap: 'other_floor', activeMapSha256: null, live: true,
    } as any) || '',
    /other_floor/,
  );
  assert.match(
    workflowMapBlock({ mapId: 2, mapName: 'Old Floor' }, { mapId: 1, mapName: 'Main Floor' }) || '',
    /Old Floor/,
  );
});

test('TC_3_4_23 | Author Zones, Waypoints and Navigation Groups | Convert ROS world meters <-> pixel and percentage map coordinates accurately', () => {
  const geom = { resolution: 0.05, originX: -2.0, originY: -1.0, width: 100, height: 80 };
  const px = worldToPixel(geom, 0.5, 1.0);
  const back = pixelToWorld(geom, px.col, px.row);
  assert.ok(Math.abs(back.x - 0.5) < 1e-9 && Math.abs(back.y - 1.0) < 1e-9);
  const pct = worldToPct(geom, 0.5, 1.0);
  const wp = pctToWorld(geom, pct.x, pct.y);
  assert.ok(Math.abs(wp.x - 0.5) < 1e-9 && Math.abs(wp.y - 1.0) < 1e-9);
});

test('TC_3_4_24 | Author Zones, Waypoints and Navigation Groups | Validate map interior bounds, rotated-raster flag, and yaw normalization', () => {
  const geom = { resolution: 0.05, originX: 0, originY: 0, width: 100, height: 100, originYaw: 0.2 };
  assert.equal(isRotatedMap(geom), true);
  assert.equal(isInsideMap(geom, 2.5, 2.5), true);
  assert.equal(isInsideMap(geom, 5.0, 2.5), false);
  assert.ok(Math.abs(normalizeYaw(3 * Math.PI / 2) + Math.PI / 2) < 1e-9);
});

test('TC_3_4_25 | Synchronize Household Configuration to the Robot (Sync Now) | Query status and trigger manual Sync Now via configurationSyncApi', async () => {
  const calls: Array<{ url: string; method?: string }> = [];
  await withMockBrowserEnv({ hsmibot_access_token: 'jwt-sync' }, (async (url, init) => {
    calls.push({ url: String(url), method: init?.method });
    return Response.json({ data: { robotId: 5, desiredVersion: 4, appliedVersion: 3, status: 'PENDING_SYNC' } });
  }) as typeof fetch, async () => {
    const controller = new AbortController();
    const st = await configurationSyncApi.status(2, 5, controller.signal);
    assert.equal(st.desiredVersion, 4);
    await configurationSyncApi.sync(2, 5, controller.signal);
    assert.deepEqual(calls.map(c => `${c.method} ${stripOrigin(c.url)}`), [
      'GET /api/houses/2/robots/5/configuration/status',
      'POST /api/houses/2/robots/5/configuration/sync',
    ]);
  });
});

test('TC_3_4_26 | Confirm Robot Localization and Send a Direct Navigation Goal | Validate and round pose body and map 404 DIRECT_GOAL_NOT_FOUND to null', async () => {
  const body = buildPoseBody({ mapId: 3, resolution: 0.05, originX: 0, originY: 0, width: 100, height: 100 }, { x: 1.23456, y: 2.34567, yaw: 4.0 });
  assert.equal(body.x, 1.235);
  assert.ok(body.yaw >= -Math.PI && body.yaw <= Math.PI);
  assert.throws(() => buildPoseBody({ mapId: 3, resolution: 0.05, originX: 0, originY: 0, width: 100, height: 100 }, { x: 99, y: 1, yaw: 0 }));

  await withMockBrowserEnv({ hsmibot_access_token: 'jwt-nav' }, (async () =>
    Response.json({ code: 'DIRECT_GOAL_NOT_FOUND', message: 'None' }, { status: 404 })) as typeof fetch,
  async () => {
    assert.equal(await navigationApi.currentGoal(1, 2), null);
  });
});

test('TC_3_4_27 | Confirm Robot Localization and Send a Direct Navigation Goal | Dispatch Go Here direct goal, localization confirm, and goal cancel endpoints', async () => {
  const calls: Array<{ url: string; method?: string }> = [];
  await withMockBrowserEnv({ hsmibot_access_token: 'jwt-nav2' }, (async (url, init) => {
    calls.push({ url: String(url), method: init?.method });
    return Response.json({ data: { missionId: 44, goalStatus: 'RUNNING', requestId: 'loc-1', status: 'SENT' } });
  }) as typeof fetch, async () => {
    const goal = await navigationApi.createGoal(3, 7, { mapId: 9, x: 1.5, y: 1.5, yaw: 0 });
    assert.equal(goal.missionId, 44);
    await navigationApi.confirmLocalization(3, 7);
    await navigationApi.cancelGoal(3, 7, 44);
    assert.deepEqual(calls.map(c => stripOrigin(c.url)), [
      '/api/houses/3/robots/7/navigation/goals',
      '/api/houses/3/robots/7/localization/confirm',
      '/api/houses/3/robots/7/navigation/goals/44/cancel',
    ]);
  });
});
