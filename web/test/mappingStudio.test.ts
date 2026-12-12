import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi } from '../src/services/authApi';
import { mappingStudioApi } from '../src/services/mappingStudioApi';
import { ApiCodeError, codeMessage, MISSION_ERROR_MESSAGES, MODE_RESULT_MESSAGES, OPERATION_ACK_MESSAGES } from '../src/services/apiErrors';
import {
  actionBlock, defaultMapName, describeRequest, effectiveMode, MAP_NAME_PATTERN, mapNameProblem,
  navigationModeBlock, PREVIEW_STALE_SECONDS, PREVIEW_ZOOM_MAX, PREVIEW_ZOOM_MIN, previewState,
  projectPreviewPose, resultMessage, StudioContext, zoomIn, zoomOut,
} from '../src/features/mapping/mappingStudio';
import type { RobotMode } from '../src/services/robotApi';

type Call = { path: string; init?: RequestInit };
const withFetch = async (responder: (call: Call) => Response, run: (calls: Call[]) => Promise<void>) => {
  const original = authApi.authFetch;
  const calls: Call[] = [];
  authApi.authFetch = async (path, init) => { const call = { path: String(path), init }; calls.push(call); return responder(call); };
  try { await run(calls); } finally { authApi.authFetch = original; }
};

const view = { requestId: '3f0c2a8e-6b1d-4c1e-9a55-0d7f1d7f6a01', operation: 'START_MAPPING', status: 'SENT', code: null, sentAt: 'x', observedAt: null };
const mode = (overrides: Partial<RobotMode> = {}): RobotMode => ({
  mode: 'NAVIGATION', state: 'ACTIVE', activeMap: 'map_apartment_20261104', previousMap: null,
  maps: ['map_apartment_20261104', 'home_20261110'], lastRequestId: null, lastResult: null, ageMs: 800, live: true, ...overrides,
});

test('mapping operations POST to the contract paths and unwrap the request view', async () => {
  await withFetch(() => Response.json({ data: view }, { status: 202 }), async calls => {
    assert.equal((await mappingStudioApi.startMapping(10, 3)).requestId, view.requestId);
    await mappingStudioApi.stopMapping(10, 3);
    await mappingStudioApi.saveMap(10, 3, 'home_20261110_2118');
    await mappingStudioApi.applyMap(10, 3, 'home_20261110');
    await mappingStudioApi.rollbackMap(10, 3);
    await mappingStudioApi.registerSavedMap(10, 3, 'home_20261110');
    assert.deepEqual(calls.map(c => c.path), [
      '/api/houses/10/robots/3/mapping/start',
      '/api/houses/10/robots/3/mapping/stop',
      '/api/houses/10/robots/3/mapping/save',
      '/api/houses/10/robots/3/maps/apply',
      '/api/houses/10/robots/3/maps/rollback',
      '/api/houses/10/robots/3/mapping/saved-maps/home_20261110/register',
    ]);
    assert.ok(calls.every(c => c.init?.method === 'POST'));
    assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { driveMode: 'MANUAL' });
    assert.deepEqual(JSON.parse(String(calls[2].init?.body)), { name: 'home_20261110_2118' });
    assert.deepEqual(JSON.parse(String(calls[3].init?.body)), { name: 'home_20261110' });
    assert.equal(calls[4].init?.body, undefined);
  });
});

test('status, saved maps and preview use GET; preview 404 means no data yet', async () => {
  const status = { robotId: 3, mode: mode({ mode: 'MAPPING' }), preview: null,
    houseMap: { mapId: 101, robotMapKey: 'map_apartment_20261104', status: 'READY' }, mapMismatch: true };
  await withFetch(call => call.path.endsWith('/saved-maps')
    ? Response.json({ data: [{ name: 'home_20261110', resolution: 0.05, originX: -1, originY: -2, width: 10, height: 8, receivedAt: null }] })
    : Response.json({ data: status }), async calls => {
    const loaded = await mappingStudioApi.getStatus(10, 3);
    assert.equal(loaded.mapMismatch, true);
    assert.equal(loaded.houseMap?.robotMapKey, 'map_apartment_20261104');
    assert.equal(loaded.mode?.mode, 'MAPPING');
    assert.equal((await mappingStudioApi.listSavedMaps(10, 3))[0].name, 'home_20261110');
    assert.equal(calls[0].path, '/api/houses/10/robots/3/mapping/status');
    assert.equal(calls[1].path, '/api/houses/10/robots/3/mapping/saved-maps');
    assert.equal(calls[0].init?.method, undefined);
  });
  await withFetch(() => Response.json({ code: 'MAPPING_PREVIEW_NOT_FOUND', message: 'none' }, { status: 404 }), async calls => {
    assert.equal(await mappingStudioApi.getPreview(10, 3), null);
    assert.equal(calls[0].path, '/api/houses/10/robots/3/mapping/preview');
    assert.equal(calls[0].init?.cache, 'no-store');
  });
  await withFetch(() => new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'Content-Type': 'image/png' } }), async () => {
    const preview = await mappingStudioApi.getPreview(10, 3);
    assert.equal(preview?.blob.size, 4);
  });
});

test('mapping errors keep code/status and use the Vietnamese messages', async () => {
  for (const [code, status] of [['ROBOT_BUSY', 409], ['TELEOP_ACTIVE', 409], ['MAP_IN_USE', 409], ['ROBOT_MODE_NAVIGATION', 409], ['MAP_NAME_INVALID', 400]] as const) {
    await withFetch(() => Response.json({ code, message: 'raw' }, { status }), async () => {
      await assert.rejects(mappingStudioApi.startMapping(10, 3), (e: unknown) =>
        e instanceof ApiCodeError && e.code === code && e.status === status && e.message === MISSION_ERROR_MESSAGES[code]);
    });
  }
});

test('every contract code has a Vietnamese message', () => {
  const ack = ['MODE_CHANGE_REQUESTED', 'MAP_SAVE_REQUESTED', 'MAP_APPLY_REQUESTED', 'MAP_ROLLBACK_REQUESTED', 'INITIAL_POSE_PUBLISHED_START_SAVE_REQUESTED'];
  const rejections = ['ROBOT_BUSY', 'GOAL_UNRESOLVED', 'MODE_MISMATCH', 'MODE_SWITCH_IN_PROGRESS', 'MODE_MANAGER_UNAVAILABLE', 'MAP_NAME_INVALID',
    'MAP_EXISTS', 'MAP_NOT_FOUND', 'MAP_NOT_READY', 'NO_PREVIOUS_MAP', 'INVALID_OPERATION', 'REQUEST_EXPIRED', 'NOT_READY'];
  const finals = ['MODE_ACTIVE', 'MAP_SAVED', 'MAP_APPLIED', 'MAP_ROLLED_BACK', 'START_SAVED', 'SWITCH_FAILED', 'MAP_INVALID', 'START_INVALID'];
  const backend = ['ROBOT_MODE_MAPPING', 'ROBOT_MODE_NAVIGATION', 'MAPPING_PREVIEW_NOT_FOUND', 'MAP_IN_USE'];
  for (const code of [...ack, ...rejections, ...finals, ...backend]) assert.ok(codeMessage(code), `${code} has no message`);
  for (const code of ack) assert.ok(OPERATION_ACK_MESSAGES[code]);
  for (const code of ['MODE_ACTIVE', 'MAP_SAVED', 'MAP_APPLIED', 'MAP_ROLLED_BACK', 'START_SAVED']) assert.ok(MODE_RESULT_MESSAGES[code]);
});

test('map names follow ^[a-z][a-z0-9_]{2,47}$ and the default suggestion is valid', () => {
  for (const ok of ['abc', 'home_20261110_2118', 'a'.repeat(48), 'map_apartment_20261104']) assert.equal(mapNameProblem(ok), null, ok);
  for (const bad of ['', 'ab', 'a'.repeat(49), 'Home_1', '1home', '_home', 'home-1', 'home 1', 'nhà_1']) assert.ok(mapNameProblem(bad), bad);
  const name = defaultMapName(new Date(2026, 10, 10, 9, 5));
  assert.equal(name, 'home_20261110_0905');
  assert.match(name, MAP_NAME_PATTERN);
});

test('absent mode is NAVIGATION; MAPPING or SWITCHING blocks navigation actions', () => {
  assert.deepEqual(effectiveMode(null), { mode: 'NAVIGATION', state: 'ACTIVE', reported: false, live: true });
  assert.equal(effectiveMode(mode({ live: false })).live, false);
  assert.equal(navigationModeBlock(undefined), null);
  assert.equal(navigationModeBlock(mode()), null);
  assert.equal(navigationModeBlock(mode({ state: 'FAILED' })), null);
  assert.equal(navigationModeBlock(mode({ mode: 'MAPPING' })), MISSION_ERROR_MESSAGES.ROBOT_MODE_MAPPING);
  assert.match(navigationModeBlock(mode({ state: 'SWITCHING' }))!, /chuyển chế độ/);
  assert.equal(navigationModeBlock(mode({ mode: 'MAPPING', live: false })), null, 'a stale sample is treated as NAVIGATION, like the Backend guard');
  const unknown = mode({ mode: null, state: null, live: false });
  assert.deepEqual(effectiveMode(unknown), { mode: 'NAVIGATION', state: 'ACTIVE', reported: false, live: false });
  assert.equal(navigationModeBlock(mode({ mode: null, state: null })), null);
});

test('preview pose uses the PREVIEW geometry with a Y flip and rejects outside/invalid input', () => {
  const meta = { sequence: 1, resolution: 0.05, originX: -1, originY: -2, width: 200, height: 100, receivedAt: null };
  // 10 m x 5 m raster; (4, 0.5) is 5 m right of originX and 2.5 m above originY: the exact centre.
  const centre = projectPreviewPose(meta, { x: 4, y: 0.5, yaw: 0 });
  assert.ok(centre);
  assert.ok(Math.abs(centre.leftPct - 50) < 1e-9 && Math.abs(centre.topPct - 50) < 1e-9);
  assert.equal(centre.rotationDeg, 90);
  const nearTop = projectPreviewPose(meta, { x: -1, y: 2.75, yaw: Math.PI / 2 });
  assert.ok(nearTop && Math.abs(nearTop.topPct - 5) < 1e-9 && Math.abs(nearTop.leftPct) < 1e-9);
  assert.ok(Math.abs(nearTop.rotationDeg) < 1e-9);
  assert.equal(projectPreviewPose(meta, { x: 9.5, y: 0, yaw: 0 }), null);
  assert.equal(projectPreviewPose(meta, { x: 0, y: -2.1, yaw: 0 }), null);
  assert.equal(projectPreviewPose(null, { x: 0, y: 0, yaw: 0 }), null);
  assert.equal(projectPreviewPose(meta, null), null);
  assert.equal(projectPreviewPose({ ...meta, resolution: 0 }, { x: 0, y: 0, yaw: 0 }), null);
  assert.equal(projectPreviewPose(meta, { x: 0, y: 0, yaw: Number.NaN }), null);
});

const ctx = (overrides: Partial<StudioContext> = {}): StudioContext => ({
  hasRobot: true, online: true, isOwner: true, mode: mode(), busyReason: null, requestPending: false, ...overrides,
});

test('button rules: role, offline, busy, switching and mode gate each action', () => {
  assert.equal(actionBlock('start', ctx()), null);
  assert.ok(actionBlock('stop', ctx()));
  assert.ok(actionBlock('save', ctx(), { name: 'home_1x' }));
  assert.equal(actionBlock('apply', ctx(), { name: 'home_20261110' }), null);
  assert.ok(actionBlock('apply', ctx(), { name: 'map_apartment_20261104' }), 'the active map is not re-applied');
  assert.ok(actionBlock('rollback', ctx()));
  assert.equal(actionBlock('rollback', ctx({ mode: mode({ previousMap: 'map_apartment_20261104' }) })), null);
  assert.ok(actionBlock('teleop', ctx()), 'teleop only in MAPPING');

  const mapping = ctx({ mode: mode({ mode: 'MAPPING' }) });
  assert.ok(actionBlock('start', mapping));
  assert.equal(actionBlock('stop', mapping), null);
  assert.equal(actionBlock('save', mapping, { name: 'home_20261110_2118' }), null);
  assert.equal(actionBlock('save', mapping, { name: 'Bad Name' }), mapNameProblem('Bad Name'));
  assert.equal(actionBlock('teleop', mapping), null);
  assert.ok(actionBlock('teleop', ctx({ mode: mode({ mode: 'MAPPING', driveMode: 'AUTO' }) })),
    'AUTO mapping locks teleop');
  assert.equal(actionBlock('save', ctx({ mode: mode({ mode: 'MAPPING' }), busyReason: 'Teleop' }), { name: 'home_20261110_2118' }), null,
    'SAVE_MAP does not need an idle Robot (Teleop may be driving)');
  assert.ok(actionBlock('apply', mapping, { name: 'home_20261110' }), 'apply needs NAVIGATION');
  assert.ok(actionBlock('rollback', ctx({ mode: mode({ mode: 'MAPPING', previousMap: 'x_map' }) })), 'rollback needs NAVIGATION');

  const absent = ctx({ mode: null });
  assert.equal(actionBlock('start', absent), null, 'an older Robot without mode counts as NAVIGATION');

  for (const action of ['start', 'stop', 'save', 'apply', 'rollback'] as const) {
    const allowedMode = action === 'stop' || action === 'save' ? 'MAPPING' : 'NAVIGATION';
    const ready = (overrides: Partial<StudioContext> = {}) => ctx({ mode: mode({ mode: allowedMode, previousMap: 'old_map' }), ...overrides });
    const name = { name: 'home_20261110' };
    assert.equal(actionBlock(action, ready(), name), null, `${action} allowed`);
    assert.ok(actionBlock(action, ready({ online: false }), name), `${action} offline`);
    assert.ok(actionBlock(action, ready({ isOwner: false }), name), `${action} member`);
    if (action !== 'save') assert.ok(actionBlock(action, ready({ busyReason: 'Mission #5' }), name), `${action} busy`);
    assert.ok(actionBlock(action, ready({ requestPending: true }), name), `${action} pending`);
    assert.ok(actionBlock(action, ctx({ mode: mode({ mode: allowedMode, state: 'SWITCHING', previousMap: 'old_map' }) }), name), `${action} switching`);
  }
  assert.equal(actionBlock('start', ctx({ busyReason: 'Mission #5' })), 'Mission #5');
  assert.ok(actionBlock('register', ctx({ isOwner: false })));
  assert.equal(actionBlock('register', ctx({ online: false })), null, 'register is Backend-only');
  assert.equal(actionBlock('teleop', ctx({ isOwner: false, mode: mode({ mode: 'MAPPING' }) })), null, 'teleop authority is decided by the Backend');
  assert.ok(actionBlock('teleop', ctx({ online: false, mode: mode({ mode: 'MAPPING' }) })));
  assert.ok(actionBlock('start', ctx({ hasRobot: false })));
});

test('request wording: SENT/ACK is never final; only telemetry for the same requestId is', () => {
  assert.equal(describeRequest(null, mode()), null);
  const sent = describeRequest(view as never, mode());
  assert.equal(sent?.tone, 'pending');
  assert.equal(sent?.final, false);

  const accepted = { ...view, status: 'ACCEPTED', code: 'MODE_CHANGE_REQUESTED' } as never;
  const waiting = describeRequest(accepted, mode({ state: 'SWITCHING', lastRequestId: 'other', lastResult: 'MODE_ACTIVE' }));
  assert.equal(waiting?.tone, 'pending');
  assert.equal(waiting?.final, false);
  assert.match(waiting!.message, /chuyển chế độ/);

  const done = describeRequest(accepted, mode({ mode: 'MAPPING', lastRequestId: view.requestId, lastResult: 'MODE_ACTIVE' }));
  assert.deepEqual(done, { tone: 'success', message: MODE_RESULT_MESSAGES.MODE_ACTIVE, code: 'MODE_ACTIVE', final: true });
  const failed = describeRequest(accepted, mode({ lastRequestId: view.requestId, lastResult: 'SWITCH_FAILED' }));
  assert.equal(failed?.tone, 'error');
  assert.equal(failed?.message, MISSION_ERROR_MESSAGES.SWITCH_FAILED);

  const rejected = describeRequest({ ...view, status: 'REJECTED', code: 'ROBOT_BUSY' } as never, mode());
  assert.equal(rejected?.tone, 'error');
  assert.ok(rejected?.message.includes(MISSION_ERROR_MESSAGES.ROBOT_BUSY));
  assert.equal(describeRequest({ ...view, status: 'EXPIRED' } as never, mode())?.tone, 'error');

  assert.deepEqual(resultMessage('MAP_SAVED'), { tone: 'success', message: MODE_RESULT_MESSAGES.MAP_SAVED });
  assert.equal(resultMessage('MAP_EXISTS')?.tone, 'error');
  assert.equal(resultMessage(null), null);
});

test('an old OccupancyGrid frame is reported as stale, never as live scanning', () => {
  const live = { online: true, mapping: true, hasPreview: true, failed: false, ageSeconds: 1 };
  assert.equal(previewState(live), 'MAPPING');
  assert.equal(previewState({ ...live, ageSeconds: PREVIEW_STALE_SECONDS + 0.1 }), 'STALE');
  assert.equal(previewState({ ...live, ageSeconds: PREVIEW_STALE_SECONDS }), 'MAPPING');
  assert.equal(previewState({ ...live, ageSeconds: null }), 'MAPPING');
});

test('the grid frame distinguishes offline, not-mapping, waiting and error from a live scan', () => {
  const live = { online: true, mapping: true, hasPreview: true, failed: false, ageSeconds: 1 };
  assert.equal(previewState({ ...live, online: false }), 'OFFLINE');
  assert.equal(previewState({ ...live, mapping: false }), 'IDLE');
  assert.equal(previewState({ ...live, hasPreview: false }), 'WAITING');
  assert.equal(previewState({ ...live, failed: true }), 'ERROR');
  // A failure is reported even while the robot looks online and mapping: no false READY.
  assert.equal(previewState({ ...live, failed: true, online: false }), 'ERROR');
});

test('preview zoom stays inside its bounds and returns to fit', () => {
  assert.equal(zoomOut(PREVIEW_ZOOM_MIN), PREVIEW_ZOOM_MIN);
  let zoom = PREVIEW_ZOOM_MIN;
  for (let step = 0; step < 20; step++) zoom = zoomIn(zoom);
  assert.equal(zoom, PREVIEW_ZOOM_MAX, 'zooming in cannot exceed the maximum');
  for (let step = 0; step < 20; step++) zoom = zoomOut(zoom);
  assert.equal(zoom, PREVIEW_ZOOM_MIN, 'zooming out returns to the fitted view');
  assert.ok(zoomIn(PREVIEW_ZOOM_MIN) > PREVIEW_ZOOM_MIN);
});
