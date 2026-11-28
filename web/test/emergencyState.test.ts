import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emergencyBlocksOperatorMotion,
  isFireSafetyAlert,
  missionPausedByFire,
  parseMissionEmergencyContext,
  patrolCheckpointProgress,
} from '../src/features/emergency/emergencyState';

test('parseMissionEmergencyContext reads checkpoint and active phase', () => {
  const ctx = JSON.stringify({
    steps: { '1': '{}' },
    emergency: {
      phase: 'PAUSED_EMERGENCY',
      pauseReason: 'FIRE_DETECTED',
      checkpoint: { completedStops: 2, waypointCount: 5, legIndex: 2 },
      selectedSafeEndpointKey: 'SAFE_2',
    },
  });
  const parsed = parseMissionEmergencyContext(ctx);
  assert.equal(parsed.active, true);
  assert.equal(parsed.firePause, true);
  assert.equal(patrolCheckpointProgress(parsed.emergency?.checkpoint)?.label, '2/5');
});

test('manual PAUSED without emergency is not fire pause', () => {
  assert.equal(missionPausedByFire('PAUSED', { emergency: null, active: false, firePause: false }), false);
  assert.equal(
    missionPausedByFire('PAUSED', parseMissionEmergencyContext(JSON.stringify({ emergency: { phase: 'PAUSED_EMERGENCY', pauseReason: 'FIRE_DETECTED' } }))),
    true,
  );
});

test('operator motion blocked while emergency active', () => {
  const active = parseMissionEmergencyContext(JSON.stringify({ emergency: { phase: 'RETREATING' } }));
  assert.equal(emergencyBlocksOperatorMotion(active), true);
  const done = parseMissionEmergencyContext(JSON.stringify({ emergency: { phase: 'COMPLETED' } }));
  assert.equal(emergencyBlocksOperatorMotion(done), false);
});

test('isFireSafetyAlert matches category and type', () => {
  assert.equal(isFireSafetyAlert({ category: 'FIRE_SAFETY', type: 'X' }), true);
  assert.equal(isFireSafetyAlert({ type: 'FIRE_DETECTED' }), true);
  assert.equal(isFireSafetyAlert({ type: 'UNKNOWN_PERSON' }), false);
});