import assert from 'node:assert/strict';
import test from 'node:test';
import { selectUnknownEvidenceEvents } from '../src/features/camera/components/RecognitionEvidencePanel';
import type { LiveRecognitionEventView } from '../src/services/liveRecognitionApi';

function event(
  partial: Partial<LiveRecognitionEventView> & Pick<LiveRecognitionEventView, 'eventId' | 'status'>,
): LiveRecognitionEventView {
  return {
    houseId: 10,
    robotId: 9,
    capturedAt: '2026-11-21T07:00:00Z',
    createdAt: '2026-11-21T07:00:01Z',
    hasEvidence: true,
    ...partial,
  };
}

test('selectUnknownEvidenceEvents keeps UNKNOWN only and respects the cap', () => {
  const recent = [
    event({ eventId: 3, status: 'UNKNOWN' }),
    event({ eventId: 2, status: 'KNOWN', displayName: 'Anna', hasEvidence: false }),
    event({ eventId: 1, status: 'UNKNOWN', hasEvidence: false }),
    event({ eventId: 0, status: 'VISITOR' }),
  ];
  const selected = selectUnknownEvidenceEvents(recent, 1);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].eventId, 3);
  assert.deepEqual(
    selectUnknownEvidenceEvents(recent).map(e => e.eventId),
    [3, 1],
  );
});
