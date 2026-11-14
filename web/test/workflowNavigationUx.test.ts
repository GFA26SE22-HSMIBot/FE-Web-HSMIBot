import test from 'node:test';
import assert from 'node:assert/strict';
import { stepWrite, validateStepWrite, waitStepWrite, MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS } from '../src/features/patrol/workflowContract';
import { buildQuickNavigationComposite } from '../src/features/patrol/quickNavigationMission';
import { describeError, codeMessage, readApiError, MISSION_ERROR_MESSAGES } from '../src/services/apiErrors';
import { missionApi } from '../src/services/missionApi';
import { authApi } from '../src/services/authApi';
import { missionProgress, stepStatusLabel } from '../src/features/patrol/missionLabels';

test('MOVE_TO_POINT accepts the 1..600 s Nav2 deadline while PATROL_ZONE keeps 1..120 per leg', () => {
  const move = (t: number | null) => stepWrite('MOVE_TO_POINT', 'NAVIGATE', 'Move', { endpointKey: 'A', maxSpeed: 0.15 }, t as number);
  assert.equal(MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS, 600);
  for (const ok of [1, 120, 121, 600]) assert.deepEqual(validateStepWrite(move(ok)), [], String(ok));
  for (const bad of [0, 601, 1.5]) assert.ok(validateStepWrite(move(bad)).length, String(bad));
  assert.deepEqual(validateStepWrite(move(null)), []);
  const patrol = (t: number) => stepWrite('PATROL_ZONE', 'NAVIGATE', 'Patrol', { zoneKey: 'Z', maxSpeed: 0.15, sensors: ['SMOKE'] }, t);
  assert.deepEqual(validateStepWrite(patrol(120)), []);
  assert.ok(validateStepWrite(patrol(121)).length);
  assert.ok(validateStepWrite(patrol(600)).length);
});

test('WAIT defaults to five seconds and accepts whole seconds 1..3600 (Robot/Backend contract)', () => {
  const wait = waitStepWrite();
  assert.equal(wait.action, 'WAIT');
  assert.equal(wait.stepType, 'CONDITION');
  assert.deepEqual(wait.staticConfig, { schemaVersion: 1, durationSeconds: 5 });
  assert.deepEqual(validateStepWrite(wait), []);
  for (const ok of [1, 5, 60, 3600]) assert.deepEqual(validateStepWrite({ ...wait, staticConfig: { schemaVersion: 1, durationSeconds: ok } }), [], String(ok));
  for (const bad of [0, 3601, 1.5, '5']) assert.ok(validateStepWrite({ ...wait, staticConfig: { schemaVersion: 1, durationSeconds: bad } }).length, String(bad));
  assert.ok(validateStepWrite({ ...wait, staticConfig: { schemaVersion: 1, durationSeconds: 5, duration_seconds: 5 } }).length);
});

test('quick navigation composite keeps endpoint/WAIT order, activates on save and validates every step', () => {
  const body = buildQuickNavigationComposite('  Tuần tra nhanh ', [
    { kind: 'MOVE', endpointKey: 'KITCHEN', label: 'Bếp' },
    { kind: 'WAIT' },
    { kind: 'WAIT' },
    { kind: 'MOVE', endpointKey: 'DOOR' },
  ]);
  assert.equal(body.name, 'Tuần tra nhanh');
  assert.equal(body.activateNow, true);
  assert.equal(body.template, false);
  assert.ok(!('tasks' in body));
  const steps = body.steps!;
  assert.deepEqual(steps.map(s => s.action), ['MOVE_TO_POINT', 'WAIT', 'WAIT', 'MOVE_TO_POINT']);
  assert.deepEqual(steps[0].staticConfig, { schemaVersion: 1, endpointKey: 'KITCHEN', maxSpeed: 0.15 });
  assert.equal(steps[0].timeoutSeconds, 600);
  assert.equal(steps[0].name, 'Đi tới Bếp');
  assert.deepEqual(steps[1].staticConfig, { schemaVersion: 1, durationSeconds: 5 });
  assert.deepEqual(buildQuickNavigationComposite('x', [{ kind: 'MOVE', endpointKey: 'A' }, { kind: 'WAIT', seconds: 90 }]).steps![1].staticConfig, { schemaVersion: 1, durationSeconds: 90 });
  assert.equal(steps[3].staticConfig.endpointKey, 'DOOR');
  for (const step of steps) {
    assert.deepEqual(validateStepWrite(step), []);
    assert.deepEqual(step.inputContract, {});
    assert.deepEqual(step.outputMapping, {});
  }
  assert.throws(() => buildQuickNavigationComposite('x', [{ kind: 'WAIT' }]), /Endpoint/);
  assert.throws(() => buildQuickNavigationComposite(' ', [{ kind: 'MOVE', endpointKey: 'A' }]), /tên/);
  assert.throws(() => buildQuickNavigationComposite('x', [{ kind: 'MOVE', endpointKey: ' ' }]), /Bước 1/);
  assert.throws(() => buildQuickNavigationComposite('x', [{ kind: 'MOVE', endpointKey: 'A' }], { maxSpeed: 0.3 }), /maxSpeed/);
});

test('error helper turns Robot/Backend codes into Vietnamese messages while keeping the raw code', () => {
  for (const code of ['NAVIGATION_EXECUTION_TIMEOUT', 'NAV2_EXECUTION_FAILED', 'CANCELED_BY_BACKEND', 'FULL_EXECUTION_BUSY_OR_FAULTED',
    'FULL_ADMISSION_FAILED', 'COMMAND_ACK_DELIVERY_UNCERTAIN', 'GATEWAY_RESTART_EXECUTION_UNCERTAIN', 'PREVIOUS_STEP_FAILED', 'EXECUTION_TIMEOUT',
    'ROBOT_BUSY', 'MISSION_QUEUE_BLOCKED', 'ROBOT_EXECUTION_UNAVAILABLE', 'WORKFLOW_STATIC_CONFIG_INVALID', 'WORKFLOW_ENDPOINT_NOT_FOUND',
    'ROBOT_MAP_UNAVAILABLE', 'NAVIGATION_TIMEOUT_UNSUPPORTED', 'MAP_MISMATCH', 'MAP_ROTATION_UNSUPPORTED', 'GOAL_OUT_OF_MAP',
    'GOAL_IN_KEEP_OUT_ZONE', 'TELEOP_ACTIVE', 'DIRECT_GOAL_NOT_FOUND', 'ROBOT_OPERATION_UNAVAILABLE', 'CONFIG_SYNC_IN_PROGRESS',
    'REQUEST_EXPIRED', 'INVALID_OPERATION', 'GOAL_UNRESOLVED', 'POSE_NOT_FREE', 'START_POSE_SAVE_UNAVAILABLE',
    'LOCALIZATION_EVIDENCE_MISSING', 'LOCALIZATION_UNCERTAIN', 'NOT_READY', 'INITIAL_POSE_PUBLISHED', 'LOCALIZATION_CONFIRMED']) {
    assert.ok(codeMessage(code), code);
  }
  assert.deepEqual(describeError('NAVIGATION_EXECUTION_TIMEOUT'), { code: 'NAVIGATION_EXECUTION_TIMEOUT', message: MISSION_ERROR_MESSAGES.NAVIGATION_EXECUTION_TIMEOUT });
  assert.deepEqual(describeError('SOME_NEW_CODE: Chi tiết'), { code: 'SOME_NEW_CODE', message: 'Chi tiết' });
  assert.deepEqual(describeError('SOME_NEW_CODE'), { code: 'SOME_NEW_CODE', message: 'SOME_NEW_CODE' });
  assert.deepEqual(describeError('Command hết hạn; chưa có bằng chứng Robot kết thúc.'), { code: null, message: 'Command hết hạn; chưa có bằng chứng Robot kết thúc.' });
  assert.equal(describeError(null), null);
  assert.equal(describeError('  '), null);
});

test('readApiError keeps code and status; mission API surfaces the shared messages', async () => {
  const err = await readApiError(Response.json({ code: 'TELEOP_ACTIVE', message: 'x' }, { status: 409 }), 'fallback');
  assert.equal(err.code, 'TELEOP_ACTIVE');
  assert.equal(err.status, 409);
  assert.equal(err.message, MISSION_ERROR_MESSAGES.TELEOP_ACTIVE);
  assert.equal((await readApiError(Response.json({ message: 'Raw' }, { status: 400 }), 'f')).message, 'Raw');
  assert.equal((await readApiError(Response.json({ fieldErrors: { x: ['x: out of map'] } }, { status: 400 }), 'f')).message, 'x: out of map');
  assert.match((await readApiError(new Response('', { status: 403 }), 'f')).message, /quyền/);
  const original = authApi.authFetch;
  authApi.authFetch = async () => Response.json({ code: 'NAVIGATION_TIMEOUT_UNSUPPORTED', message: 'raw' }, { status: 409 });
  try { await assert.rejects(missionApi.start(1), (e: Error) => e.message === MISSION_ERROR_MESSAGES.NAVIGATION_TIMEOUT_UNSUPPORTED); }
  finally { authApi.authFetch = original; }
});

test('step status labels and n/m progress', () => {
  for (const s of ['PENDING', 'QUEUED', 'DISPATCHING', 'DISPATCHED', 'RUNNING', 'CANCEL_REQUESTED', 'RECONCILING', 'COMPLETED', 'FAILED', 'SKIPPED', 'CANCELLED']) {
    assert.notEqual(stepStatusLabel(s, true), s, s);
  }
  assert.equal(stepStatusLabel('WEIRD', true), 'WEIRD');
  assert.deepEqual(missionProgress([{ status: 'COMPLETED' }, { status: 'SKIPPED' }, { status: 'RUNNING' }, { status: 'PENDING' }]), { done: 2, total: 4, percent: 50 });
  assert.deepEqual(missionProgress(null), { done: 0, total: 0, percent: 0 });
});

test('PATROL_ZONE dwellSeconds (stop and scan at each endpoint) is a whole number of seconds 1..30', () => {
  const patrol = stepWrite('PATROL_ZONE', 'NAVIGATE', 'Tuần tra', { zoneKey: 'LIV', maxSpeed: 0.15, dwellSeconds: 5 }, 90);
  assert.deepEqual(validateStepWrite(patrol), []);
  for (const bad of [0, 31, 2.5, '5']) assert.ok(validateStepWrite({ ...patrol, staticConfig: { ...patrol.staticConfig, dwellSeconds: bad } }).length, String(bad));
});
