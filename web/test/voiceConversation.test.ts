import test from 'node:test';
import assert from 'node:assert/strict';
import { matchSpokenOptions, normalizeSpokenText, parseVoiceIntent } from '../src/features/ai/utils/voiceConversation';

test('normalizes Vietnamese accents and matches only complete option labels', () => {
  assert.equal(normalizeSpokenText('Phòng Khách'), 'phong khach');
  const options = [
    { id: 'ZONE:1', label: 'Phòng Khách', type: 'ZONE' as const },
    { id: 'ZONE:2', label: 'Phòng Bếp', type: 'ZONE' as const },
  ];
  assert.deepEqual(matchSpokenOptions('chọn phòng khách', options).map(option => option.id), ['ZONE:1']);
  assert.deepEqual(matchSpokenOptions('khách', options), []);
});

test('recognizes affirmative and negative confirmation phrases conservatively', () => {
  assert.equal(parseVoiceIntent('Xác nhận'), 'yes');
  assert.equal(parseVoiceIntent('đồng ý'), 'yes');
  assert.equal(parseVoiceIntent('không'), 'no');
  assert.equal(parseVoiceIntent('nói lại giúp tôi'), 'unknown');
});
