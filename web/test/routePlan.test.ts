import test from 'node:test';
import assert from 'node:assert/strict';
import { stepWrite, validateStepWrite, waitDisplay, waitSeconds, EDITABLE_ACTIONS, maxTimeoutSeconds } from '../src/features/patrol/workflowContract';
import { dockDestinationLabel, routeActionLabel, routeFrame, ruleLabel, stepSummaries, svgPoints, targetStatuses, toSvg, uniqueIssues } from '../src/features/patrol/routePlanView';
import { routePlanApi, type MissionRouteView, type RoutePlan, type RouteTarget } from '../src/services/routePlanApi';
import { authApi } from '../src/services/authApi';

const target = (seq: number, workflowStepId: number, kind: RouteTarget['kind'], key: string, x: number, y: number, policyIds: string[] = []): RouteTarget => ({
  seq, missionStepId: workflowStepId * 10, workflowStepId, action: kind === 'DOCK' ? 'DOCK' : 'PATROL_ZONE', kind, indexInStep: seq,
  endpointId: seq, endpointKey: key, endpointName: key, endpointType: kind === 'DOCK' ? 'CHARGER' : 'PATROL', zoneId: null, x, y, yaw: 0, policyIds, conditional: false,
});

/** Shape copied from the Backend MissionRoutePlanIntegrationTest multi-zone scenario: PATROL(A) -> PATROL(B) -> DOCK. */
const plan: RoutePlan = {
  schemaVersion: 1, planId: 'p', planVersion: 1, missionId: 7, workflowId: 3, mapId: 5, mapName: 'home', createdAt: '2026-11-13T00:00:00Z',
  snapshotPolicy: 'FROZEN_AT_MISSION_START', navigationDefaults: { maxLinearVelocity: 0.2, maxAngularVelocity: 0.7 },
  geometry: { footprintRadius: 0.2, localizationTolerance: 0.1 },
  policies: [{ policyId: 'zone-9', zoneId: 9, zoneKey: 'SLOW', zoneName: 'Slow', ruleType: 'SPEED_LIMIT', maxLinearVelocity: 0.1, maxAngularVelocity: 0.6,
    polygon: [[0, 0], [0, 1], [1, 1], [1, 0]], enforcedPolygon: [[0, 0], [0, 1], [1, 1], [1, 0]], enforcement: 'ROBOT_SPEED_ZONE' }],
  steps: [
    { missionStepId: 10, workflowStepId: 1, name: 'Patrol A', action: 'PATROL_ZONE', zoneId: 1, zoneKey: 'A', returnToStart: false, targetSeqs: [1, 2], conditional: false },
    { missionStepId: 20, workflowStepId: 2, name: 'Patrol B', action: 'PATROL_ZONE', zoneId: 2, zoneKey: 'B', returnToStart: false, targetSeqs: [3], conditional: false },
    { missionStepId: 25, workflowStepId: 4, name: 'Wait', action: 'WAIT', zoneId: null, zoneKey: null, returnToStart: null, targetSeqs: [], conditional: false },
    { missionStepId: 30, workflowStepId: 3, name: 'Dock', action: 'DOCK', zoneId: null, zoneKey: null, returnToStart: null, targetSeqs: [4], conditional: false },
  ],
  targets: [target(1, 1, 'PATROL_ENDPOINT', 'A1', 0.5, 0.5, ['zone-9']), target(2, 1, 'PATROL_ENDPOINT', 'A2', 2, 0.5), target(3, 2, 'PATROL_ENDPOINT', 'B1', 3, 2), target(4, 3, 'DOCK', 'DOCK1', 4, 3)],
  segments: [{ fromSeq: null, toSeq: 1, crossesPolicyIds: ['zone-9'], approximation: 'STRAIGHT_LINE' }, { fromSeq: 1, toSeq: 2, crossesPolicyIds: ['zone-9'], approximation: 'STRAIGHT_LINE' }],
  warnings: [{ code: 'DUPLICATE_ENDPOINT_VISIT', message: 'x', workflowStepId: 2, targetSeq: 3 }],
};

test('the return action covers parking and charging while the picker identifies each stop', () => {
  for (const action of ['DOCK', 'RETURN_TO_DOCK']) {
    assert.equal(routeActionLabel(action, true), 'Về điểm dừng');
    assert.equal(routeActionLabel(action, false), 'Park or dock');
  }
  assert.equal(dockDestinationLabel('CHARGER', true), 'Trạm sạc');
  assert.equal(dockDestinationLabel('PARK', true), 'Điểm đỗ chờ');
  assert.equal(dockDestinationLabel('PARK', false), 'Parking spot');
});

test('editor exposes DOCK, PATROL returnToStart and WAIT units consistent with the Backend', () => {
  assert.ok(EDITABLE_ACTIONS.has('DOCK'));
  assert.equal(maxTimeoutSeconds('DOCK'), 600);
  const dock = stepWrite('DOCK', 'NAVIGATE', 'Dock', { dockEndpointKey: 'CHG', maxSpeed: 0.15 }, 600);
  assert.deepEqual(validateStepWrite(dock), []);
  assert.ok(validateStepWrite({ ...dock, staticConfig: { schemaVersion: 1, maxSpeed: 0.15 } }).length);
  assert.ok(validateStepWrite({ ...dock, timeoutSeconds: 601 }).length);
  const patrol = (extra: Record<string, unknown>) => stepWrite('PATROL_ZONE', 'NAVIGATE', 'P', { zoneKey: 'Z', maxSpeed: 0.15, sensors: ['SMOKE'], ...extra }, 90);
  assert.deepEqual(validateStepWrite(patrol({ returnToStart: true })), []);
  assert.deepEqual(validateStepWrite(patrol({ returnToStart: false })), []);
  assert.ok(validateStepWrite(patrol({ returnToStart: 'yes' })).length);
  assert.equal(waitSeconds(2, 'MINUTES'), 120);
  assert.equal(waitSeconds(45, 'SECONDS'), 45);
  assert.deepEqual(waitDisplay(120), { value: 2, unit: 'MINUTES' });
  assert.deepEqual(waitDisplay(90), { value: 90, unit: 'SECONDS' });
  assert.deepEqual(waitDisplay(30), { value: 30, unit: 'SECONDS' });
});

test('route view keeps plan order, groups targets per zone step and never invents progress', () => {
  const preview = targetStatuses(null, plan);
  assert.deepEqual([...preview.values()].map(v => v.status), ['PLANNED', 'PLANNED', 'PLANNED', 'PLANNED']);
  const view: Pick<MissionRouteView, 'progress'> = { progress: { currentTargetSeq: 2,
    steps: [{ missionStepId: 10, workflowStepId: 1, action: 'PATROL_ZONE', status: 'RUNNING', startedAt: null, completedAt: null }],
    targets: [{ seq: 1, status: 'REACHED', source: 'ORDER_INFERRED' }, { seq: 2, status: 'ACTIVE', source: 'TELEMETRY_PLAN_GOAL' }] } };
  const summaries = stepSummaries(plan, view);
  assert.deepEqual(summaries.map(s => s.name), ['Patrol A', 'Patrol B', 'Dock'], 'steps without targets (WAIT) are omitted');
  assert.deepEqual(summaries[0].targets.map(t => t.endpointKey), ['A1', 'A2']);
  assert.equal(summaries[0].reached, 1);
  assert.equal(summaries[0].status, 'RUNNING');
  assert.equal(summaries[1].reached, 0);
  assert.equal(summaries[1].status, null);
  const statuses = targetStatuses(view, plan);
  assert.equal(statuses.get(3)?.status, 'PLANNED', 'targets without Backend evidence stay unclassified');
  assert.equal(ruleLabel(plan.policies[0], true), 'Giới hạn tốc độ ≤ 0.10 m/s');
  assert.equal(ruleLabel(plan.policies[0], false), 'Speed limit ≤ 0.10 m/s');
  assert.equal(uniqueIssues(plan.warnings, plan.warnings).length, 1);
});

test('route frame follows the map raster (y up) and falls back to plan bounds without map metadata', () => {
  const frame = routeFrame(plan, { resolution: 0.05, originX: -1, originY: -2, width: 200, height: 100 });
  assert.deepEqual(frame, { minX: -1, minY: -2, width: 10, height: 5, fromMap: true });
  assert.deepEqual(toSvg(frame, -1, 3), { x: 0, y: 0 });
  assert.deepEqual(toSvg(frame, 9, -2), { x: 10, y: 5 });
  assert.equal(svgPoints(frame, [[0, 0], [1, 1]]), '1.000,3.000 2.000,2.000');
  const bare = routeFrame(plan, null);
  assert.equal(bare.fromMap, false);
  assert.ok(Math.abs(bare.minX + 0.5) < 1e-9 && Math.abs(bare.minY + 0.5) < 1e-9);
  assert.ok(Math.abs(bare.width - 5) < 1e-9 && Math.abs(bare.height - 4) < 1e-9);
});

test('route plan API calls the Backend endpoints and surfaces Backend error messages', async () => {
  const original = authApi.authFetch;
  const urls: string[] = [];
  authApi.authFetch = async (input: RequestInfo | URL) => {
    urls.push(String(input));
    if (String(input).includes('route-preview')) return Response.json({ code: 'NO_STOP_TARGET', message: "Điểm 'EP' nằm trong Zone cấm dừng." }, { status: 409 });
    return Response.json({ data: { missionId: 7, missionStatus: 'RUNNING', plan, progress: null, live: null, observedTrajectory: { sampleIntervalSeconds: 60, points: [] } } });
  };
  try {
    const route = await routePlanApi.missionRoute(7);
    assert.equal(route.plan?.targets.length, 4);
    await assert.rejects(routePlanApi.workflowPreview(1, 3), (e: Error) => e.message.includes('cấm dừng'));
    assert.deepEqual(urls, ['/api/missions/7/route-plan', '/api/houses/1/workflows/3/route-preview']);
  } finally {
    authApi.authFetch = original;
  }
});
