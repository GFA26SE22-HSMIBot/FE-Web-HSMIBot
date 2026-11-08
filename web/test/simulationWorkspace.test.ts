import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RobotStatus } from '../src/services/robotApi';
import {
  canvasPlan,
  canvasPose,
  formatBatteryPercent,
  gatewayReady,
  robotStateLabel,
} from '../src/features/patrol/simulationWorkspace';

const online: RobotStatus = {
  robotId: 9,
  online: true,
  source: 'MQTT',
  lastSeenAt: '2026-10-30T00:00:00Z',
  sentAt: '2026-10-30T00:00:00Z',
  pose: { frameId: 'map', x: 1.2, y: 0.4, yaw: 0.5, ageMs: 80 },
  batteryMillivolts: null,
  batteryVoltage: null,
  batteryLevel: null,
  navigation: { armed: false, faulted: false, graphReady: true },
  plan: { frameId: 'map', ageMs: 100, points: [{ x: 1.2, y: 0.4 }, { x: 2, y: 0.4 }] },
};

test('battery stays empty when telemetry has no millivolts', () => {
  assert.equal(formatBatteryPercent(null), '—');
  assert.equal(formatBatteryPercent(undefined), '—');
  assert.equal(formatBatteryPercent(87.4), '87%');
});

test('gateway ready requires MQTT online and no fault', () => {
  assert.equal(gatewayReady(online), true);
  assert.equal(gatewayReady({ ...online, online: false }), false);
  assert.equal(gatewayReady({ ...online, source: 'DATABASE' }), false);
  assert.equal(gatewayReady({ ...online, navigation: { armed: false, faulted: true, graphReady: true } }), false);
  assert.equal(gatewayReady({ ...online, navigation: { armed: false, faulted: false, graphReady: false } }), true);
  assert.equal(gatewayReady({ ...online, navigation: null }), true);
  assert.equal(gatewayReady(null), false);
});

test('canvas pose is map-frame only and never invented', () => {
  assert.deepEqual(canvasPose(online), { x: 1.2, y: 0.4, heading: 0.5, speed: 0 });
  assert.equal(canvasPose({ ...online, pose: null }), null);
  assert.equal(canvasPose({ ...online, pose: { ...online.pose!, frameId: 'odom' } }), null);
  assert.equal(canvasPlan({ ...online, plan: null }) , null);
  assert.equal(canvasPlan(online)?.length, 2);
});

test('robot state is not a fake PATROLLING animation', () => {
  assert.equal(robotStateLabel({ ...online, pose: null }), 'UNLOCALIZED');
  assert.equal(robotStateLabel(online, 'RUNNING'), 'BUSY');
  assert.equal(robotStateLabel({ ...online, navigation: { armed: true, faulted: false, graphReady: true } }, 'RUNNING'), 'NAVIGATING');
  assert.equal(robotStateLabel(online), 'IDLE');
});

test('wired mission UI does not publish rosbridge goals', () => {
  const panel = readFileSync(new URL('../src/features/patrol/pages/SimulationWorkspacePanel.tsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../src/features/patrol/pages/MissionCoordinationPage.tsx', import.meta.url), 'utf8');
  assert.equal(panel.includes('/goal_pose'), false);
  assert.equal(panel.includes('rosbridge'), false);
  assert.equal(page.includes('MissionGazeboTestPanel'), false);
  assert.equal(page.includes('/goal_pose'), false);
});
