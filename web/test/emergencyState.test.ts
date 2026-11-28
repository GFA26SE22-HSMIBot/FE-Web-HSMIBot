import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  emergencyPhaseLabel,
  parseMissionEmergencyContext,
} from '../src/features/emergency/emergencyState';

describe('emergencyState BE wire phases', () => {
  it('treats BE SELECTING_SAFE / AT_SAFE_WAITING / RESUMING as active', () => {
    for (const phase of ['SELECTING_SAFE', 'AT_SAFE_WAITING', 'RESUMING', 'PAUSED_EMERGENCY']) {
      const parsed = parseMissionEmergencyContext(
        JSON.stringify({ emergency: { phase, pauseReason: 'FIRE_DETECTED', sessionId: 's' } }),
      );
      assert.equal(parsed.active, true, phase);
      assert.equal(parsed.firePause, true, phase);
      assert.ok(emergencyPhaseLabel(phase, true).length > 0);
    }
  });

  it('keeps sibling context keys unused by parser', () => {
    const parsed = parseMissionEmergencyContext(
      JSON.stringify({
        steps: { '1': 'ok' },
        emergency: { phase: 'RETREATING', pauseReason: 'FIRE_DETECTED', checkpoint: { legIndex: 2, completedStops: 2, waypointCount: 5 } },
      }),
    );
    assert.equal(parsed.active, true);
    assert.equal(parsed.emergency?.checkpoint?.legIndex, 2);
  });
});
