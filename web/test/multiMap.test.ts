import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi } from '../src/services/authApi';
import { HouseMapItem, MapActivationView, mappingApi } from '../src/services/mappingApi';
import { ApiCodeError, codeMessage, MISSION_ERROR_MESSAGES } from '../src/services/apiErrors';
import {
  activateBlock, activeMapIdOf, deleteBlock, deriveActivationStatus, deriveMapRows, filterByMap, houseMapByRobotKey,
  mapBadges, readStoredMapId, resolveSelectedMapId, robotMapMismatch, robotNeedsResync, rollbackBlock, selectedMapBanner,
  selectedMapStorageKey, storeMapId, trackedFromView, workflowMapBlock, workflowMapId, workflowMapName,
} from '../src/features/mapping/multiMap';
import type { RobotMode } from '../src/services/robotApi';
import { buildQuickNavigationComposite } from '../src/features/patrol/quickNavigationMission';

type Call = { path: string; init?: RequestInit };
const withFetch = async (responder: (call: Call) => Response, run: (calls: Call[]) => Promise<void>) => {
  const original = authApi.authFetch;
  const calls: Call[] = [];
  // mappingApi prefixes the configured Backend origin; compare paths only.
  authApi.authFetch = async (path, init) => { const call = { path: new URL(String(path), 'http://fe.test').pathname, init }; calls.push(call); return responder(call); };
  try { await run(calls); } finally { authApi.authFetch = original; }
};

const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);
const item = (mapId: number, overrides: Partial<HouseMapItem> = {}): HouseMapItem => ({
  mapId, houseId: 10, mapName: `Map ${mapId}`, robotMapKey: `map_${mapId}`, frameId: 'map', status: 'READY',
  resolution: 0.05, originX: 0, originY: 0, originYaw: 0, width: 100, height: 100, imageUrl: `/api/maps/${mapId}/image`,
  imageSha256: SHA_A, active: false, previousActive: false, zoneCount: 0, endpointCount: 0, groupCount: 0, ...overrides,
});
const activation = (overrides: Partial<MapActivationView> = {}): MapActivationView => ({
  activeMapId: 1, previousActiveMapId: null, pending: null, robotActiveMap: 'map_1', robotActiveMapSha256: SHA_A, consistent: true, ...overrides,
});
const mode = (overrides: Partial<RobotMode> = {}): RobotMode => ({
  mode: 'NAVIGATION', state: 'ACTIVE', activeMap: 'map_1', activeMapSha256: SHA_A, previousMap: null, maps: ['map_1', 'map_2'],
  lastRequestId: null, lastResult: null, ageMs: 500, live: true, ...overrides,
});
const REQ = '3f0c2a8e-6b1d-4c1e-9a55-0d7f1d7f6a01';

test('house map APIs use the multi-map contract paths', async () => {
  await withFetch(call => {
    if (call.path.endsWith('/maps')) return Response.json({ data: [item(1, { active: true }), item(2)] });
    if (call.path.endsWith('/maps/active')) return Response.json({ data: item(1) });
    if (call.path.endsWith('/maps/activation')) return Response.json({ data: activation() });
    // Backend activate/rollback return the activation view (202 with pending, 200 when the House has no Robot).
    return Response.json({ data: activation({ pending: { mapId: 2, requestId: REQ, status: 'PENDING', code: null, sentAt: 'x' } }) }, { status: 202 });
  }, async calls => {
    assert.equal((await mappingApi.listHouseMaps(10)).length, 2);
    assert.equal((await mappingApi.getActiveMap(10))?.mapId, 1);
    assert.equal((await mappingApi.getActivation(10)).activeMapId, 1);
    const sent = await mappingApi.activateMap(10, 2);
    assert.equal(sent.pending?.requestId, REQ);
    assert.deepEqual(trackedFromView(2, sent), { mapId: 2, requestId: REQ });
    assert.deepEqual(trackedFromView(2, activation({ activeMapId: 2, pending: null })), { mapId: 2, requestId: null }, '200 direct activation');
    assert.equal(deriveActivationStatus(activation({ activeMapId: 2, pending: null }), trackedFromView(2, activation({ activeMapId: 2 }))).phase, 'confirmed');
    await mappingApi.rollbackActiveMap(10);
    assert.deepEqual(calls.map(c => c.path), [
      '/api/houses/10/maps', '/api/houses/10/maps/active', '/api/houses/10/maps/activation',
      '/api/houses/10/maps/2/activate', '/api/houses/10/maps/rollback',
    ]);
    assert.equal(calls[3].init?.method, 'POST');
    assert.equal(calls[4].init?.method, 'POST');
  });
});

test('no Active Map is null, other errors keep their code and Vietnamese message', async () => {
  await withFetch(() => Response.json({ code: 'ACTIVE_MAP_NOT_SET', message: 'raw' }, { status: 404 }), async () => {
    assert.equal(await mappingApi.getActiveMap(10), null);
  });
  for (const [code, status, run] of [
    ['MAP_KEY_EXISTS', 409, () => mappingApi.importMap(10, new FormData())],
    ['MAP_ACTIVE', 409, () => mappingApi.deleteMap(1)],
    ['MAP_IN_USE', 409, () => mappingApi.deleteMap(2)],
    ['ROBOT_BUSY', 409, () => mappingApi.activateMap(10, 2)],
    ['ACTIVATION_PENDING', 409, () => mappingApi.rollbackActiveMap(10)],
  ] as const) {
    await withFetch(() => Response.json({ code, message: 'raw' }, { status }), async () => {
      await assert.rejects(run(), (e: unknown) => e instanceof ApiCodeError && e.code === code && e.message === MISSION_ERROR_MESSAGES[code]);
    });
  }
});

test('every multi-map code has a Vietnamese message', () => {
  for (const code of ['MAP_KEY_EXISTS', 'MAP_ACTIVE', 'MAP_IN_USE', 'ACTIVE_MAP_NOT_SET', 'ROBOT_MAP_MISMATCH', 'WORKFLOW_MAP_NOT_ACTIVE',
    'MAP_NOT_READY', 'MAP_HASH_UNKNOWN', 'MAP_HASH_MISMATCH', 'MAP_ALREADY_ACTIVE', 'ACTIVATION_PENDING', 'MODE_SWITCH_RATE_LIMITED',
    'MAP_APPLY_FAILED_ROLLED_BACK', 'SWITCH_FAILED', 'MAP_MISMATCH', 'ROBOT_MODE_MAPPING', 'TELEOP_ACTIVE', 'ROBOT_OPERATION_UNAVAILABLE']) {
    assert.ok(codeMessage(code), `${code} has no message`);
  }
  assert.doesNotMatch(codeMessage('MAP_IN_USE')!, /thay thế|đồng bộ/, 'no replace/promote wording any more');
});

test('selected map: stored per house, falls back to the Active Map, then the first map', () => {
  const maps = [item(1), item(2), item(3)];
  assert.equal(resolveSelectedMapId(maps, 3, 1), 3);
  assert.equal(resolveSelectedMapId(maps, 99, 2), 2, 'a deleted stored map falls back to the Active Map');
  assert.equal(resolveSelectedMapId(maps, null, null), 1);
  assert.equal(resolveSelectedMapId([], 3, 1), null);

  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
  storeMapId(storage, 10, 2);
  storeMapId(storage, 11, 3);
  assert.equal(store.get(selectedMapStorageKey(10)), '2');
  assert.equal(readStoredMapId(storage, 10), 2);
  assert.equal(readStoredMapId(storage, 11), 3, 'selection is per house');
  storeMapId(storage, 10, null);
  assert.equal(readStoredMapId(storage, 10), null);
  store.set(selectedMapStorageKey(12), 'abc');
  assert.equal(readStoredMapId(storage, 12), null);
  assert.equal(readStoredMapId(null, 10), null);
});

test('badges: Active / Previous / Pending come from the activation view, not the selection', () => {
  const view = activation({ activeMapId: 1, previousActiveMapId: 2, pending: { mapId: 3, requestId: REQ, status: 'PENDING', code: null, sentAt: 'x' } });
  const rows = deriveMapRows([item(3), item(1), item(2, { status: 'INACTIVE', imageSha256: null })], view, 3);
  assert.deepEqual(rows.map(r => [r.index, r.map.mapId, r.badges, r.selected]), [
    [1, 1, ['ACTIVE'], false],
    [2, 2, ['PREVIOUS', 'INACTIVE', 'HASH_UNKNOWN'], false],
    [3, 3, ['PENDING'], true],
  ]);
  assert.deepEqual(mapBadges(item(4, { active: true, previousActive: false })), ['ACTIVE'], 'list flags are used without an activation view');
  assert.equal(activeMapIdOf([item(1), item(2, { active: true })], null), 2);
  assert.equal(activeMapIdOf([item(2, { active: true })], activation({ activeMapId: null })), 2);
  assert.equal(activeMapIdOf([item(2, { active: true })], activation({ activeMapId: 5 })), 5);
});

test('viewing a non-active map shows a banner naming both maps', () => {
  assert.equal(selectedMapBanner(item(1), item(1)), null);
  assert.equal(selectedMapBanner(item(2), item(1)), 'Đang xem Map 2; Robot đang dùng Map 1. Chỉnh sửa ở đây không ảnh hưởng tới bản đồ chính.');
  assert.match(selectedMapBanner(item(2), null)!, /chưa có bản đồ chính/);
  assert.equal(selectedMapBanner(null, item(1)), null);
});

test('activation status: pending until the Backend confirms; telemetry MAP_APPLIED is only progress', () => {
  const tracked = { mapId: 2, requestId: REQ };
  const pending = (status: string, code: string | null = null) => activation({ activeMapId: 1, pending: { mapId: 2, requestId: REQ, status, code, sentAt: 'x' } });
  assert.equal(deriveActivationStatus(activation(), null).phase, 'idle');
  assert.equal(deriveActivationStatus(pending('PENDING'), tracked).phase, 'pending');
  const applied = deriveActivationStatus(pending('PENDING', 'MAP_APPLY_REQUESTED'), tracked, mode({ lastRequestId: REQ, lastResult: 'MAP_APPLIED', activeMap: 'map_2' }));
  assert.equal(applied.phase, 'pending', 'Robot MAP_APPLIED never changes the Active Map by itself');
  assert.match(applied.message, /chờ hệ thống xác nhận/);
  assert.equal(deriveActivationStatus(pending('PENDING'), null).phase, 'pending', 'a Backend pending request is shown even after a reload');
  assert.equal(deriveActivationStatus(pending('FAILED', 'ROBOT_MAP_MISMATCH'), null).phase, 'idle', 'an old terminal request of someone else is not re-announced');

  const failed = deriveActivationStatus(pending('FAILED', 'MAP_HASH_MISMATCH'), tracked);
  assert.equal(failed.phase, 'failed');
  assert.ok(failed.message.includes(MISSION_ERROR_MESSAGES.MAP_HASH_MISMATCH));
  assert.match(failed.message, /Bản đồ chính không thay đổi/);
  assert.equal(deriveActivationStatus(pending('FAILED', 'MAP_APPLY_FAILED_ROLLED_BACK'), tracked).code, 'MAP_APPLY_FAILED_ROLLED_BACK');
  assert.match(deriveActivationStatus(pending('EXPIRED'), tracked).message, /180 giây/);
  assert.equal(deriveActivationStatus(pending('REJECTED', 'ROBOT_BUSY'), tracked).phase, 'failed');

  const confirmed = deriveActivationStatus(activation({ activeMapId: 2, previousActiveMapId: 1 }), tracked);
  assert.equal(confirmed.phase, 'confirmed');
  assert.match(confirmed.message, /đặt lại vị trí hiện tại.*Lưu làm điểm xuất phát.*Xác nhận định vị/);
  assert.equal(deriveActivationStatus(activation({ activeMapId: 2, pending: { mapId: 2, requestId: REQ, status: 'CONFIRMED', code: 'MAP_APPLIED', sentAt: 'x' } }), tracked).phase, 'confirmed');
  assert.equal(deriveActivationStatus(activation({ activeMapId: 1 }), tracked).phase, 'failed', 'request gone and Active Map unchanged');
  assert.equal(deriveActivationStatus(null, tracked).phase, 'pending');
});

test('activate / rollback / delete gating', () => {
  const ctx = { isOwner: true, activation: activation({ activeMapId: 1, previousActiveMapId: 2 }), busyReason: null, mode: mode() };
  assert.equal(activateBlock(item(2), ctx), null);
  assert.equal(activateBlock(item(1), ctx), codeMessage('MAP_ALREADY_ACTIVE'));
  assert.equal(robotNeedsResync(item(1), mode({ activeMap: 'map_2' })), true);
  assert.equal(activateBlock(item(1), { ...ctx, mode: mode({ activeMap: 'map_2' }) }), null, 're-Apply when Robot drifted');
  assert.equal(activateBlock(item(1), { ...ctx, mode: mode({ activeMapSha256: SHA_B }) }), null, 're-Apply when PGM hash differs');
  assert.equal(activateBlock(item(1), { ...ctx, mode: mode({ live: false, activeMap: 'map_2' }) }), codeMessage('MAP_ALREADY_ACTIVE'));
  // Status poll missing mode: still re-Apply from Backend activation.consistent / robotActiveMap.
  assert.equal(
    robotNeedsResync(item(1), null, activation({ consistent: false, robotActiveMap: 'map_2', robotActiveMapSha256: SHA_B })),
    true,
  );
  assert.equal(
    activateBlock(item(1), { ...ctx, mode: null, activation: activation({ activeMapId: 1, consistent: false, robotActiveMap: 'map_2' }) }),
    null,
    're-Apply when activation view reports drift without live mode',
  );
  assert.equal(
    activateBlock(item(1), { ...ctx, mode: null, activation: activation({ activeMapId: 1, consistent: false, robotActiveMap: null }) }),
    codeMessage('MAP_ALREADY_ACTIVE'),
    'no robot map name → cannot claim drift',
  );
  assert.ok(activateBlock(item(2), { ...ctx, isOwner: false }));
  assert.equal(activateBlock(item(2, { status: 'INACTIVE' }), ctx), codeMessage('MAP_NOT_READY'));
  assert.equal(activateBlock(item(2, { imageSha256: null }), ctx), codeMessage('MAP_HASH_UNKNOWN'));
  assert.equal(activateBlock(item(2, { imageSha256: undefined }), ctx), null, 'an older Backend without the field is not blocked');
  const pendingCtx = { ...ctx, activation: activation({ previousActiveMapId: 2, pending: { mapId: 3, requestId: REQ, status: 'PENDING', code: null, sentAt: 'x' } }) };
  assert.equal(activateBlock(item(2), pendingCtx), codeMessage('ACTIVATION_PENDING'));
  assert.equal(activateBlock(item(2), { ...ctx, mode: mode({ mode: 'MAPPING' }) }), codeMessage('ROBOT_MODE_MAPPING'));
  assert.equal(activateBlock(item(2), { ...ctx, mode: mode({ mode: 'MAPPING', live: false }) }), null);
  assert.equal(activateBlock(item(2), { ...ctx, busyReason: 'Mission #5' }), 'Mission #5');

  assert.equal(rollbackBlock(ctx), null);
  assert.equal(rollbackBlock({ ...ctx, activation: activation({ previousActiveMapId: null }) }), codeMessage('NO_PREVIOUS_MAP'));
  assert.equal(rollbackBlock(pendingCtx), codeMessage('ACTIVATION_PENDING'));

  assert.equal(deleteBlock(item(1), true, ctx.activation), codeMessage('MAP_ACTIVE'));
  assert.equal(deleteBlock(item(2), true, ctx.activation), null, 'deleting another map never touches the Active Map');
  assert.equal(deleteBlock(item(3), true, pendingCtx.activation), codeMessage('ACTIVATION_PENDING'));
  assert.ok(deleteBlock(item(2), false, ctx.activation));
  assert.equal(deleteBlock(item(4, { active: true }), true, null), codeMessage('MAP_ACTIVE'));
});

test('ROBOT_MAP_MISMATCH: live name or SHA-256 differs from the Active Map', () => {
  const active = item(1);
  assert.equal(robotMapMismatch(active, mode()), null);
  assert.match(robotMapMismatch(active, mode({ activeMap: 'map_2' }))!, /Bản đồ chính: Map 1 · Robot đang dùng: map_2/);
  assert.ok(robotMapMismatch(active, mode({ activeMapSha256: SHA_B })), 'same name with another hash is a mismatch');
  assert.equal(robotMapMismatch(active, mode({ activeMapSha256: SHA_A.toUpperCase() })), null);
  assert.equal(robotMapMismatch(active, mode({ activeMapSha256: undefined })), null, 'older Robot without a hash: name only');
  assert.equal(robotMapMismatch(active, mode({ activeMap: 'map_2', live: false })), null);
  assert.equal(robotMapMismatch(active, null), null);
  assert.equal(robotMapMismatch(null, mode()), null);
});

test('workflows use their own map; Start is blocked when it is not the Active Map', () => {
  const active = item(1);
  assert.equal(workflowMapId({ mapId: 2 }, 1), 2);
  assert.equal(workflowMapId({ mapId: null }, 1), 1, 'new/legacy workflows default to the Active Map');
  assert.equal(workflowMapId(null, null), null);
  assert.equal(workflowMapBlock({ mapId: 1 }, active), null);
  assert.equal(workflowMapBlock({ mapId: null }, active), null, 'non-navigation workflows keep a null map');
  const blocked = workflowMapBlock({ mapId: 2, mapName: 'Tầng 2' }, active)!;
  assert.ok(blocked.startsWith(MISSION_ERROR_MESSAGES.WORKFLOW_MAP_NOT_ACTIVE));
  assert.match(blocked, /"Tầng 2".*"Map 1"/);
  assert.equal(workflowMapBlock({ mapId: 2 }, null), codeMessage('ACTIVE_MAP_NOT_SET'));
  assert.equal(workflowMapBlock({ mapId: 2 }, null, false), null, 'not judged before the maps are loaded');
  assert.equal(workflowMapName({ mapId: 2 }, [item(2)]), 'Map 2');
  assert.equal(workflowMapName({ mapId: 2, mapName: 'Tầng 2' }, []), 'Tầng 2');
  assert.equal(workflowMapName({ mapId: 9 }, []), 'Bản đồ của quy trình');
  assert.equal(workflowMapName({ mapId: null }, [item(1)]), null);
});

test('quick navigation sends the Active Map id only when known', () => {
  const steps = [{ kind: 'MOVE' as const, endpointKey: 'A' }];
  assert.equal(buildQuickNavigationComposite('x', steps, { mapId: 7 }).mapId, 7);
  assert.equal('mapId' in buildQuickNavigationComposite('x', steps), false);
  assert.equal('mapId' in buildQuickNavigationComposite('x', steps, { mapId: null }), false);
});

test('endpoint filtering by map and robot catalog name -> House map', () => {
  const eps = [{ endpointKey: 'A', mapId: 1 }, { endpointKey: 'B', mapId: 2 }, { endpointKey: 'C' }];
  assert.deepEqual(filterByMap(eps, 1).map(e => e.endpointKey), ['A', 'C']);
  assert.deepEqual(filterByMap(eps, 2).map(e => e.endpointKey), ['B', 'C']);
  assert.deepEqual(filterByMap(eps, null), []);
  const maps = [item(1), item(2, { robotMapKey: 'home_20261110' })];
  assert.equal(houseMapByRobotKey(maps, 'home_20261110')?.mapId, 2);
  assert.equal(houseMapByRobotKey(maps, 'unregistered_map'), null);
  assert.equal(houseMapByRobotKey(maps, null), null);
});
