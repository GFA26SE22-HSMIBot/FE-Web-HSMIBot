import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** The Camera page and the Mapping Studio panel both render this one pad. */
const pad = read('../src/features/camera/components/TeleopPad.tsx');
const page = read('../src/features/camera/pages/LiveTeleopVoicePage.tsx');
const studio = read('../src/features/mapping/pages/MappingStudioPage.tsx');
const client = read('../src/services/realtimeClient.ts');
const control = read('../src/features/camera/teleopControl.ts');

test('Camera Live and Mapping Studio drive the robot through one shared pad', () => {
  for (const consumer of [page, studio]) {
    assert.match(consumer, /<TeleopPad\b/);
    // No consumer may own a second copy of the transport, session or hold/release logic.
    assert.equal(consumer.includes('sharedTeleopQueue'), false, 'teleop logic belongs to the pad only');
    assert.equal(consumer.includes('sendTeleopCommand'), false);
    assert.equal(consumer.includes('calculateTeleopVelocity'), false);
    assert.equal(consumer.includes('axisFromKey'), false);
  }
  assert.match(pad, /sharedTeleopQueue\(/);
  assert.match(pad, /sendTeleopCommand\(current\.houseId/);
});

/** A zero Teleop command is an unconditional STOP that also cancels a running Mission. */
test('only an explicit emergency STOP sends a zero command unconditionally', () => {
  assert.match(pad, /onClick=\{emergencyStop\}/);
  assert.match(pad, /if \(key === ' '\) \{ event\.preventDefault\(\); emergencyStop\(\); return; \}/);
  assert.match(control, /emergencyStop\(\) \{\s*\n\s*this\.desired = ZERO;\s*\n\s*this\.armStop\(\);/);
  const emergency = control.slice(control.indexOf('emergencyStop()'));
  assert.equal(emergency.slice(0, emergency.indexOf('\n  }')).includes('this.accepted'), false,
    'an emergency STOP is never conditional');
});

test('releasing a control or losing focus does not stop a session the Gateway has not accepted', () => {
  assert.match(pad, /window\.addEventListener\('blur', releaseTeleop\)/);
  assert.match(pad, /document\.addEventListener\('visibilitychange', hidden\)/);
  assert.match(control, /if \(!this\.accepted\) \{\s*\n\s*if \(this\.pending && !this\.pending\.stop\) this\.pending = null;/);
  assert.equal(pad.includes('onMouseDown'), false);
  assert.equal(pad.includes('onTouchStart'), false);
  assert.match(pad, /onPointerDown:/);
  assert.match(pad, /onPointerCancel:/);
  assert.match(pad, /onLostPointerCapture:/);
});

test('the pad is four directions and a centre stop, with no diagonal or camera buttons', () => {
  const dpad = pad.slice(pad.indexOf('Bảng điều khiển hướng di chuyển'), pad.indexOf('Tốc độ di chuyển'));
  assert.match(dpad, /aria-label=\{vi \? 'Dừng' : 'Stop'\}/);
  assert.match(dpad, /onClick=\{emergencyStop\}/);
  for (const axis of ['forward', 'left', 'right', 'back']) {
    assert.match(dpad, new RegExp(`\\.\\.\\.pad\\('pad:${axis}'\\)`));
  }
  // Exactly four hold-to-move controls: the grid's other cells are spacers, not extra actions.
  assert.equal((dpad.match(/\.\.\.pad\('pad:/g) ?? []).length, 4);
  assert.equal(/Pan camera|pan camera|Tilt camera|T−|T\+|RotateCcw|RotateCw/.test(dpad), false,
    'the D-Pad carries no camera pan/tilt buttons');
  // And the Camera page no longer renders them anywhere either.
  assert.equal(/RotateCcw|RotateCw|Quay camera|camera trái/.test(page), false);
});

test('the stop control is labelled as the software stop it actually is', () => {
  assert.equal(/EMERGENCY STOP|DỪNG KHẨN CẤP/.test(pad), false,
    'a network zero-velocity request must not be presented as a hardware E-stop');
  assert.equal(/EMERGENCY STOP|DỪNG KHẨN CẤP/.test(page), false);
  assert.match(pad, /DỪNG \(SPACE\)/);
  assert.match(pad, /Dừng tạm thời từ ứng dụng.*nút dừng trực tiếp trên thân robot/);
  assert.match(page, /nút dừng trên thân robot/);
  assert.match(pad, /Thả tay để dừng/);
  assert.match(page, /<TeleopPad\b[^>]*\bmissionStop\b/);
  assert.match(pad, /!missionStop && showStopButton/);
});

test('POST queued is not treated as Gateway acceptance', () => {
  assert.match(client, /export async function getTeleopStatus/);
  assert.match(pad, /getTeleopStatus\(houseId, queue\.session\.sessionId\)/);
  assert.match(control, /POST queued does not set this/);
  assert.match(control, /noteAck\(ack: TeleopAck\)/);
  assert.match(client, /export class TeleopError extends Error/);
  assert.match(client, /sessionId: string; sequence: number/);
});

test('a superseded sample is ignored while any other failure fails safe', () => {
  assert.match(control, /code === 'TELEOP_SEQUENCE_REPLAY'/);
  const handler = control.slice(control.indexOf("code === 'TELEOP_SEQUENCE_REPLAY'"));
  const body = handler.slice(0, handler.indexOf('this.kick();'));
  assert.equal(body.includes('this.phase = \'ERROR\''), false);
  assert.match(control, /this\.phase = 'ERROR'/);
});

test('the sliders are bounded by the ceiling the Robot reports, never a hard-coded one', () => {
  const linear = pad.slice(pad.indexOf('id="teleop-linear-speed"'));
  const element = linear.slice(0, linear.indexOf('/>'));
  assert.match(element, /max=\{linearMax\}/);
  assert.match(element, /min=\{SPEED_MIN\}/);
  assert.equal(/max="0\.(20|30|50)"/.test(element), false, 'the linear ceiling is not a literal');
  assert.match(pad, /const linearMax = effectiveLinearMax\(limits\)/);
  assert.match(pad, /const angularMax = effectiveAngularMax\(limits\)/);
  // Both consumers must hand the Robot's reported limits to the pad, or the bound is a guess.
  assert.match(page, /limits=\{status\?\.teleop \?\? null\}/);
  assert.match(studio, /limits=\{robot\?\.teleop \?\? null\}/);
});
