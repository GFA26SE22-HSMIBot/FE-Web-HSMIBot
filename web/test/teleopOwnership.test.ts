import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(
  new URL('../src/features/camera/pages/LiveTeleopVoicePage.tsx', import.meta.url), 'utf8');
const client = readFileSync(new URL('../src/services/realtimeClient.ts', import.meta.url), 'utf8');
const control = readFileSync(
  new URL('../src/features/camera/teleopControl.ts', import.meta.url), 'utf8');

/** A zero Teleop command is an unconditional STOP that also cancels a running Mission. */
test('only an explicit emergency STOP sends a zero command unconditionally', () => {
  assert.match(page, /onClick=\{emergencyStop\}/);
  assert.match(page, /if \(key === ' '\) \{ event\.preventDefault\(\); emergencyStop\(\); return; \}/);
  assert.match(control, /emergencyStop\(\) \{\s*\n\s*this\.desired = ZERO;\s*\n\s*this\.armStop\(\);/);
  const emergency = control.slice(control.indexOf('emergencyStop()'));
  assert.equal(emergency.slice(0, emergency.indexOf('\n  }')).includes('this.accepted'), false,
    'an emergency STOP is never conditional');
});

test('releasing a control or losing focus does not stop a session the Gateway has not accepted', () => {
  assert.match(page, /window\.addEventListener\('blur', releaseTeleop\)/);
  assert.match(page, /document\.addEventListener\('visibilitychange', hidden\)/);
  assert.match(control, /if \(!this\.accepted\) \{\s*\n\s*if \(this\.pending && !this\.pending\.stop\) this\.pending = null;/);
  assert.equal(page.includes('onMouseDown'), false);
  assert.equal(page.includes('onTouchStart'), false);
  assert.match(page, /onPointerDown:/);
  assert.match(page, /onPointerCancel:/);
});

test('the center pad button is a stop and motion controls are hold-to-move', () => {
  const dpad = page.slice(page.indexOf('aria-label="Teleop D-Pad"'), page.indexOf('Sliders for Velocity'));
  assert.match(dpad, /aria-label=\{vi \? 'Dừng' : 'Stop'\}/);
  assert.match(dpad, /onClick=\{emergencyStop\}/);
  assert.equal(dpad.includes('360'), false);
  assert.match(dpad, /\.\.\.pad\('pad:forward'\)/);
  assert.match(dpad, /\.\.\.pad\('pad:left'\)/);
  assert.match(dpad, /\.\.\.pad\('pad:right'\)/);
  assert.match(dpad, /\.\.\.pad\('pad:back'\)/);
});

test('POST queued is not treated as Gateway acceptance', () => {
  assert.match(client, /export async function getTeleopStatus/);
  assert.match(page, /getTeleopStatus\(houseId, queue\.session\.sessionId\)/);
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

/** Reads one JSX attribute out of the <input> element carrying the given id, in any formatting. */
function sliderAttribute(id: string, attribute: string): string | null {
  const start = page.indexOf(`id="${id}"`);
  assert.notEqual(start, -1, `${id} slider is missing`);
  const element = page.slice(start, page.indexOf('/>', start));
  return new RegExp(`${attribute}="([^"]*)"`).exec(element)?.[1] ?? null;
}

test('the linear speed slider stays at the 0.20 operating ceiling, never the 0.50 mechanical one', () => {
  assert.equal(sliderAttribute('teleop-linear-speed', 'max'), '0.20');
  assert.equal(sliderAttribute('teleop-linear-speed', 'min'), '0.05');
  assert.equal(sliderAttribute('teleop-angular-speed', 'max'), '0.50');
  const initial = Number(/const \[linearSpeed, setLinearSpeed\] = useState\(([\d.]+)\)/.exec(page)?.[1]);
  assert.ok(initial >= 0.05 && initial <= 0.20, `linear default ${initial} is outside 0.05..0.20`);
});
