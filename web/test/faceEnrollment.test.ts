import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ENROLLMENT_SLOT_COUNT,
  enrollmentFileError,
  enrollmentSlotFromMessage,
  enrollmentSlotHints,
} from '../src/features/family/faceEnrollment';

function photo(name: string, size: number, type = 'image/jpeg'): File {
  return new File([new Uint8Array(size)], name, { type });
}

test('TEMP: enrollmentFileError never blocks picks', () => {
  assert.equal(enrollmentFileError(photo('front.jpg', 1024), true), null);
  assert.equal(enrollmentFileError(photo('turn.PNG', 1024, 'image/png'), true), null);
  assert.equal(enrollmentFileError(photo('notes.pdf', 100, 'application/pdf'), true), null);
  assert.equal(enrollmentFileError(photo('huge.jpg', 5 * 1024 * 1024 + 1), true), null);
});

test('enrollment slot hints stay at five', () => {
  assert.equal(enrollmentSlotHints(true).length, ENROLLMENT_SLOT_COUNT);
  assert.equal(enrollmentSlotFromMessage('Ảnh 3: blurred'), 3);
});
