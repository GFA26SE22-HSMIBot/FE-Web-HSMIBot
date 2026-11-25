import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ENROLLMENT_SLOT_COUNT,
  enrollmentErrorTip,
  enrollmentFileError,
  enrollmentSlotFromMessage,
  enrollmentSlotHints,
  VISITOR_PHOTO_COUNT,
  visitorPhotoHint,
  visitorSlotHints,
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

test('a visitor needs three photos while a member keeps the five-slot set', () => {
  assert.equal(VISITOR_PHOTO_COUNT, 3);
  assert.equal(ENROLLMENT_SLOT_COUNT, 5);
  assert.equal(visitorSlotHints(true).length, 3);
  assert.match(visitorSlotHints(true)[1], /TRÁI/);
  assert.match(visitorSlotHints(true)[2], /PHẢI/);
  assert.match(visitorPhotoHint(true), /chính diện/i);
  assert.match(visitorPhotoHint(false), /front-facing/i);
});

test('enrollment hints match the AI slot rules: 1 frontal, 4 left, 5 right', () => {
  for (const vi of [true, false]) {
    const hints = enrollmentSlotHints(vi);
    assert.match(hints[0], vi ? /chính diện/i : /front-facing/i);
    assert.match(hints[3], vi ? /TRÁI/ : /LEFT/i);
    assert.doesNotMatch(hints[3], vi ? /PHẢI/ : /RIGHT/i);
    assert.match(hints[4], vi ? /PHẢI/ : /RIGHT/i);
    assert.doesNotMatch(hints[4], vi ? /TRÁI/ : /LEFT/i);
    assert.match(hints[3], /20/);
    assert.match(hints[4], /2 mắt|both eyes/i);
  }
});

test('enrollmentErrorTip distinguishes yaw magnitude and side', () => {
  assert.match(enrollmentErrorTip('FACE_ANGLE_TOO_SMALL', true) || '', /20/);
  assert.match(enrollmentErrorTip('FACE_ANGLE_TOO_LARGE', true) || '', /hai mắt|nghiêng/i);
  assert.match(enrollmentErrorTip('FACE_ANGLE_WRONG_SIDE', true) || '', /vai|màn hình/i);
  assert.equal(enrollmentErrorTip('UNKNOWN_CODE', true), null);
});
