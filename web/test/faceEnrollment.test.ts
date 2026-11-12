import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENROLLMENT_SLOT_COUNT,
  enrollmentFileError,
  enrollmentSlotFromMessage,
  enrollmentSlotHints,
} from '../src/features/family/faceEnrollment';

const photo = (name: string, size: number, type = 'image/jpeg') => new File([new Uint8Array(size)], name, { type });

test('registration accepts five guided jpg and png slots under 5MB', () => {
  assert.equal(enrollmentSlotHints(true).length, ENROLLMENT_SLOT_COUNT);
  assert.match(enrollmentSlotHints(true)[0], /chính diện/);
  assert.match(enrollmentSlotHints(true)[3], /nghiêng/);
  assert.equal(enrollmentFileError(photo('front.jpg', 1024), true), null);
  assert.equal(enrollmentFileError(photo('turn.PNG', 1024, 'image/png'), true), null);
  assert.match(enrollmentFileError(photo('notes.pdf', 100, 'application/pdf'), true) ?? '', /JPG/);
  assert.match(enrollmentFileError(photo('huge.jpg', 5 * 1024 * 1024 + 1), true) ?? '', /5MB/);
});

test('a backend slot message points at the photo to retake', () => {
  assert.equal(enrollmentSlotFromMessage('Ảnh 1: ảnh gốc phải chính diện, nhìn thẳng.'), 1);
  assert.equal(enrollmentSlotFromMessage('Ảnh 4: không cùng khuôn mặt với ảnh 1.'), 4);
  assert.equal(enrollmentSlotFromMessage('Cần ít nhất một ảnh nghiêng trái hoặc nghiêng phải.'), null);
});
