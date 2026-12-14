import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { voiceControlStatus, teleopControlStatus } from '../src/services/controlStatus';
import { formatRobotPosition, robotPositionFreshness } from '../src/services/robotLocation';
import type { RobotStatus } from '../src/services/robotApi';

test('voice states normalize into the shared command/teleop status contract', () => {
  const result = (status: string, stage: string, executionState = 'NOT_DISPATCHED') =>
    voiceControlStatus({ status, stage, executionState } as never);
  assert.equal(result('NEEDS_CLARIFICATION', 'NEEDS_CLARIFICATION'), 'NEEDS_CLARIFICATION');
  assert.equal(result('NEEDS_CANCELLATION_CONFIRMATION', 'AWAITING_CANCELLATION_CONFIRMATION'), 'NEEDS_CANCELLATION_CONFIRMATION');
  assert.equal(result('CANCELLATION_PENDING', 'CANCELLING'), 'CANCELLATION_PENDING');
  assert.equal(result('CANCELLATION_DECLINED', 'CANCELLATION_DECLINED'), 'CANCELLATION_DECLINED');
  assert.equal(result('CANCELLATION_FAILED', 'CANCELLATION_FAILED'), 'CANCELLATION_FAILED');
  assert.equal(result('READY_FOR_LOCALIZATION', 'LOCALIZING'), 'LOCALIZING');
  assert.equal(result('REJECTED', 'LOCALIZATION_REJECTED'), 'LOCALIZATION_FAILED');
  assert.equal(result('ACCEPTED', 'EXECUTING', 'RUNNING'), 'EXECUTING');
  assert.equal(teleopControlStatus(false), 'READY_FOR_TELEOP');
  assert.equal(teleopControlStatus(true), 'TELEOP_ACTIVE');
});

test('Robot position presentation distinguishes current, stale, and unknown telemetry without raw coords', () => {
  const base = {
    robotId: 1, online: true, source: 'MQTT', lastSeenAt: '2026-01-01T00:00:00Z', sentAt: null,
    pose: { frameId: 'map', x: 1.2, y: -0.3, yaw: 0, ageMs: 20 },
    batteryMillivolts: null, batteryVoltage: null, batteryLevel: null, navigation: null,
  } as RobotStatus;
  assert.equal(robotPositionFreshness(base), 'CURRENT');
  const currentText = formatRobotPosition(base, true);
  assert.match(currentText, /Vị trí Robot hiện tại/);
  assert.doesNotMatch(currentText, /\(1\.20,\s*-0\.30\)/);
  assert.equal(robotPositionFreshness({ ...base, online: false, source: 'DATABASE' }), 'STALE');
  const staleText = formatRobotPosition({ ...base, online: false, source: 'DATABASE' }, true);
  assert.match(staleText, /dữ liệu cũ/);
  assert.doesNotMatch(staleText, /\(1\.20,\s*-0\.30\)/);
  assert.equal(robotPositionFreshness({ ...base, pose: null }), 'UNKNOWN');
  assert.match(formatRobotPosition({ ...base, pose: null }, true), /Chưa có dữ liệu/);

  const aiPage = readFileSync(resolve('src/features/ai/pages/AiAssistantPage.tsx'), 'utf8');
  const cameraPage = readFileSync(resolve('src/features/camera/pages/LiveTeleopVoicePage.tsx'), 'utf8');
  assert.doesNotMatch(aiPage, /msg\.controlStatus\.replaceAll\(/);
  assert.doesNotMatch(aiPage, /telemetry vị trí/i);
  assert.doesNotMatch(cameraPage, /'telemetry'/);
});
