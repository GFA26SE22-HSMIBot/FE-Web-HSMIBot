import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { liveRobotText, liveRobotValue } from '../src/features/settings/robotSettingsDisplay';

test('live robot settings hide last samples while the robot is offline', () => {
  assert.equal(liveRobotValue(true, 16.8), 16.8);
  assert.equal(liveRobotValue(false, 16.8), null);
  assert.equal(liveRobotValue(true, null), null);
  assert.equal(liveRobotText(true, 47.2, ' °C'), '47.2 °C');
  assert.equal(liveRobotText(false, 47.2, ' °C'), '—');
  assert.equal(liveRobotText(true, null), '—');
});

test('settings robot panel reads host telemetry and does not hard-code identity', () => {
  const source = readFileSync(resolve('src/features/settings/pages/SettingsPage.tsx'), 'utf8');
  assert.match(source, /primaryStatus\?\.host/);
  assert.match(source, /liveRobotText/);
  assert.doesNotMatch(source, /primaryRobot\.robotName/);
  assert.doesNotMatch(source, /primaryRobot\.serialNumber/);
  assert.doesNotMatch(source, /Nguồn dữ liệu/);
  assert.doesNotMatch(source, /HSMIBot Pi 5/);
  assert.doesNotMatch(source, /HSMI-PI5-001/);
  assert.doesNotMatch(source, /Trạng Thái Vận Hành/);
  assert.doesNotMatch(source, /Hệ thống dẫn đường/);
  assert.doesNotMatch(source, /Trạng thái động cơ/);
  assert.doesNotMatch(source, /Cảnh báo lỗi động cơ/);
  assert.doesNotMatch(source, /Vị trí (hiện tại )?trên bản đồ|Current Map Location/i);
});
