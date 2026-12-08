import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi } from '../src/services/authApi';
import { buildPoseBody, navigationApi } from '../src/services/navigationApi';
import { ApiCodeError, MISSION_ERROR_MESSAGES } from '../src/services/apiErrors';
import { localizationConverged, poseForStart, summarizeLocalization } from '../src/features/mapping/localizationStatus';

type Call = { path: string; init?: RequestInit };
const withFetch = async (responder: (call: Call) => Response, run: (calls: Call[]) => Promise<void>) => {
  const original = authApi.authFetch;
  const calls: Call[] = [];
  authApi.authFetch = async (path, init) => { const call = { path: String(path), init }; calls.push(call); return responder(call); };
  try { await run(calls); } finally { authApi.authFetch = original; }
};
const body = (call: Call) => JSON.parse(String(call.init?.body));

const goal = { missionId: 900, houseId: 10, robotId: 3, mapId: 101, x: 1.25, y: -0.5, yaw: 1.5708, missionStatus: 'RUNNING', goalStatus: 'RUNNING',
  errorCode: null, errorMessage: null, createdAt: '2026-11-10T12:00:00Z', startedAt: null, completedAt: null };

test('Direct Goal requests use the contract paths, bodies and data envelope', async () => {
  await withFetch(() => Response.json({ data: goal }, { status: 201 }), async calls => {
    const created = await navigationApi.createGoal(10, 3, { mapId: 101, x: 1.25, y: -0.5, yaw: 1.5708, timeoutSeconds: 600 });
    assert.equal(created.missionId, 900);
    assert.equal(calls[0].path, '/api/houses/10/robots/3/navigation/goals');
    assert.equal(calls[0].init?.method, 'POST');
    assert.equal(new Headers(calls[0].init?.headers).get('Content-Type'), 'application/json');
    assert.deepEqual(body(calls[0]), { mapId: 101, x: 1.25, y: -0.5, yaw: 1.5708, timeoutSeconds: 600 });

    await navigationApi.currentGoal(10, 3);
    assert.equal(calls[1].path, '/api/houses/10/robots/3/navigation/goals/current');
    assert.equal(calls[1].init?.method, undefined);
    await navigationApi.getGoal(10, 3, 900);
    assert.equal(calls[2].path, '/api/houses/10/robots/3/navigation/goals/900');
    await navigationApi.cancelGoal(10, 3, 900);
    assert.equal(calls[3].path, '/api/houses/10/robots/3/navigation/goals/900/cancel');
    assert.equal(calls[3].init?.method, 'POST');
    assert.equal(calls[3].init?.body, undefined);
  });
});

test('current goal 404 DIRECT_GOAL_NOT_FOUND means no goal; busy/teleop errors keep their code', async () => {
  await withFetch(() => Response.json({ code: 'DIRECT_GOAL_NOT_FOUND', message: 'none' }, { status: 404 }), async () => {
    assert.equal(await navigationApi.currentGoal(10, 3), null);
  });
  for (const code of ['ROBOT_BUSY', 'TELEOP_ACTIVE', 'GOAL_IN_KEEP_OUT_ZONE', 'MAP_MISMATCH']) {
    await withFetch(() => Response.json({ code, message: 'raw' }, { status: 409 }), async () => {
      await assert.rejects(navigationApi.createGoal(10, 3, { mapId: 1, x: 0, y: 0, yaw: 0 }), (e: unknown) =>
        e instanceof ApiCodeError && e.code === code && e.status === 409 && e.message === MISSION_ERROR_MESSAGES[code]);
    });
  }
  await withFetch(() => Response.json({ code: 'ROBOT_EXECUTION_UNAVAILABLE', message: 'raw' }, { status: 503 }), async () => {
    await assert.rejects(navigationApi.cancelGoal(10, 3, 1), (e: unknown) => e instanceof ApiCodeError && e.status === 503);
  });
});

test('localization requests use the contract paths and bodies', async () => {
  const view = { requestId: '3f0c2a8e-6b1d-4c1e-9a55-0d7f1d7f6a01', operation: 'SET_INITIAL_POSE', status: 'SENT', code: null, sentAt: 'x', observedAt: null };
  await withFetch(() => Response.json({ data: view }, { status: 202 }), async calls => {
    const sent = await navigationApi.setInitialPose(10, 3, { mapId: 101, x: 1.2, y: -0.4, yaw: 0, saveAsStart: false });
    assert.equal(sent.status, 'SENT');
    assert.equal(calls[0].path, '/api/houses/10/robots/3/localization/initial-pose');
    assert.equal(calls[0].init?.method, 'POST');
    assert.deepEqual(body(calls[0]), { mapId: 101, x: 1.2, y: -0.4, yaw: 0, saveAsStart: false });
    await navigationApi.confirmLocalization(10, 3);
    assert.equal(calls[1].path, '/api/houses/10/robots/3/localization/confirm');
    assert.equal(calls[1].init?.method, 'POST');
    await navigationApi.getLocalizationRequest(10, 3, view.requestId);
    assert.equal(calls[2].path, `/api/houses/10/robots/3/localization/requests/${view.requestId}`);
    await navigationApi.autoLocalize(10, 3);
    assert.equal(calls[3].path, '/api/houses/10/robots/3/localization/auto');
    assert.equal(calls[3].init?.method, 'POST');
    assert.equal(calls[3].init?.body, undefined);
  });
  await withFetch(() => new Response('', { status: 403 }), async () => {
    await assert.rejects(navigationApi.setInitialPose(10, 3, { mapId: 1, x: 0, y: 0, yaw: 0, saveAsStart: true }), /quyền/);
  });
  await withFetch(() => Response.json({ code: 'ROBOT_OPERATION_UNAVAILABLE', message: 'raw' }, { status: 503 }), async () => {
    await assert.rejects(navigationApi.confirmLocalization(10, 3), (e: Error) => e.message === MISSION_ERROR_MESSAGES.ROBOT_OPERATION_UNAVAILABLE);
  });
});

test('pose body is rounded, yaw-normalized and re-validated against the map', () => {
  const map = { mapId: 101, resolution: 0.05, originX: -0.634, originY: -3.88, width: 120, height: 160, originYaw: 0 };
  assert.deepEqual(buildPoseBody(map, { x: 1.23456, y: -0.40004, yaw: 2 * Math.PI + 0.5 }), { mapId: 101, x: 1.235, y: -0.4, yaw: 0.5 });
  const maxX = map.originX + map.width * map.resolution;
  assert.throws(() => buildPoseBody(map, { x: maxX - 0.0001, y: 0, yaw: 0 }), /ngoài/);
  assert.throws(() => buildPoseBody({ ...map, originYaw: 0.3 }, { x: 0, y: 0, yaw: 0 }), /xoay góc gốc/);
  assert.throws(() => buildPoseBody(map, null), /Chưa chọn/);
});

test('localization summary never claims READY without a live READY report', () => {
  assert.equal(summarizeLocalization(undefined).state, 'NO_SOURCE');
  assert.equal(summarizeLocalization(null).state, 'NO_DATA');
  const base = { status: 'READY', startPose: 'CONFIGURED', amcl: 'ACTIVE', ageMs: 400, covariance: { x: 0.21, y: 0.31, yaw: 0.12 }, live: true };
  const ready = summarizeLocalization(base);
  assert.equal(ready.ready, true);
  assert.deepEqual(ready.covarianceOk, { x: true, y: false, yaw: true });
  assert.equal(summarizeLocalization({ ...base, live: false }).ready, false);
  assert.equal(summarizeLocalization({ ...base, status: 'UNVERIFIED' }).state, 'UNVERIFIED');
  assert.equal(summarizeLocalization({ ...base, covariance: null }).covarianceOk, null);
});

test('START can only be saved from a converged, map-frame pose', () => {
  const base = { status: 'UNVERIFIED', startPose: 'UNCONFIGURED', amcl: 'ACTIVE', ageMs: 400, covariance: { x: 0.12, y: 0.2, yaw: 0.1 }, live: true };
  assert.equal(localizationConverged(summarizeLocalization(base)), true, 'converged is not READY: confirmation is still required');
  assert.equal(localizationConverged(summarizeLocalization({ ...base, covariance: { x: 0.34, y: 0.47, yaw: 0.26 } })), false);
  assert.equal(localizationConverged(summarizeLocalization({ ...base, covariance: null })), false);
  assert.equal(localizationConverged(summarizeLocalization({ ...base, live: false })), false, 'a stale sample is not convergence');
  assert.deepEqual(poseForStart({ frameId: 'map', x: 0.07, y: 0.03, yaw: 0.026, ageMs: 100 }), { x: 0.07, y: 0.03, yaw: 0.026 });
  assert.equal(poseForStart({ frameId: 'odom', x: 0, y: 0, yaw: 0, ageMs: 100 }), null);
  assert.equal(poseForStart({ frameId: 'map', x: Number.NaN, y: 0, yaw: 0, ageMs: 100 }), null);
  assert.equal(poseForStart(null), null);
});

test('auto-localize outcomes have Vietnamese messages', () => {
  for (const code of ['AUTO_LOCALIZE_PUBLISHED', 'AUTO_LOCALIZE_NO_MATCH', 'AUTO_LOCALIZE_AMBIGUOUS', 'AUTO_LOCALIZE_TIMEOUT', 'SCAN_UNAVAILABLE']) {
    assert.ok(MISSION_ERROR_MESSAGES[code], code);
  }
});
