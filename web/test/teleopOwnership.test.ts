import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(
  new URL('../src/features/camera/pages/LiveTeleopVoicePage.tsx', import.meta.url), 'utf8');
const client = readFileSync(new URL('../src/services/realtimeClient.ts', import.meta.url), 'utf8');

/** A zero Teleop command is an unconditional STOP that also cancels a running Mission. */
test('only an explicit emergency STOP sends a zero command unconditionally', () => {
  // The STOP button and the spacebar are the operator asking to stop: always sent.
  assert.match(page, /onClick=\{emergencyStop\}/);
  assert.match(page, /if \(key === ' '\) \{\s*\n\s*emergencyStop\(\);/);
  const emergency = page.slice(page.indexOf('const emergencyStop'));
  const body = emergency.slice(0, emergency.indexOf('\n  };'));
  assert.match(body, /dispatchTeleop\(0, 0\)/);
  assert.equal(body.includes('holdsTeleop'), false, 'an emergency STOP is never conditional');
});

test('releasing a control, leaving the page or losing focus never stops what it does not drive', () => {
  const release = page.slice(page.indexOf('const releaseTeleop'));
  const body = release.slice(0, release.indexOf('\n  };'));
  // The guard is what keeps an idle Teleop page from cancelling an active Mission.
  assert.match(body, /if \(!holdsTeleop\.current\)/);
  assert.match(body, /return;/);
  // Every implicit release path goes through it, none through a bare zero command.
  for (const handler of ['onMouseUp', 'onMouseLeave', 'onTouchEnd']) {
    assert.equal(page.includes(`${handler}={() => transmitTeleop(0, 0)}`), false,
      `${handler} must release, not force a STOP`);
    assert.match(page, new RegExp(`${handler}=\\{releaseTeleop\\}`));
  }
  // Key-up and the blur/visibility/unmount path.
  assert.match(page, /keysPressed\.current\.size === 0\) \{\s*\n\s*releaseTeleop\(\);/);
  assert.match(page, /const stop = \(\) => \{\s*\n\s*keysPressed\.current\.clear\(\);\s*\n\s*releaseTeleop\(\);/);
  assert.match(page, /window\.addEventListener\('blur', stop\)/);
  assert.match(page, /document\.addEventListener\('visibilitychange', hidden\)/);
});

test('ownership is claimed only when the Backend actually accepted a moving command', () => {
  // Pessimistic on purpose: a missed stop is covered by the Gateway deadman, while an
  // optimistic flag would let a rejected command cancel someone else's Mission.
  assert.match(page, /\.then\(\(\) => \{ holdsTeleop\.current = lx !== 0 \|\| az !== 0; \}\)/);
  assert.match(page, /holdsTeleop\.current = false;/);
});

test('a superseded sample is ignored while any other failure fails safe', () => {
  assert.match(page, /error\.code === 'TELEOP_SEQUENCE_REPLAY'\) return;/);
  const handler = page.slice(page.indexOf("error.code === 'TELEOP_SEQUENCE_REPLAY'"));
  const body = handler.slice(0, handler.indexOf('});'));
  assert.match(body, /desiredVelocity\.current = \{ linear: 0, angular: 0 \}/);
  assert.match(body, /setDriving\(false\)/);
});

test('the Teleop client surfaces the Backend error code, not just a message', () => {
  assert.match(client, /export class TeleopError extends Error/);
  assert.match(client, /new TeleopError\(body\.message \|\| `Teleop unavailable \(\$\{response\.status\}\)`, response\.status, body\.code\)/);
  // Every command carries the session and sequence the Robot needs to reject replays.
  assert.match(client, /sessionId: string; sequence: number/);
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
  // Whatever default main ships must sit inside the operating ceiling.
  const initial = Number(/const \[linearSpeed, setLinearSpeed\] = useState\(([\d.]+)\)/.exec(page)?.[1]);
  assert.ok(initial >= 0.05 && initial <= 0.20, `linear default ${initial} is outside 0.05..0.20`);
});

/** A single click must never latch a velocity the 10 Hz stream would then renew forever. */
test('every motion control is hold-to-move, so no click leaves the motors running', () => {
  const dpad = page.slice(page.indexOf('aria-label="Teleop D-Pad"'), page.indexOf('Sliders for Velocity'));
  const clicks = dpad.match(/onClick=\{[^}]*\}/g) ?? [];
  for (const handler of clicks) {
    assert.match(handler, /reportUnavailable/,
      `a D-Pad onClick may only report unavailable, found: ${handler}`);
  }
  // The rotate control moves the Robot, so it must be press-and-hold like W/A/S/D.
  const rotate = dpad.slice(dpad.indexOf("'Xoay"));
  const element = rotate.slice(0, rotate.indexOf('\n                >'));
  assert.match(element, /onMouseDown=\{\(\) => transmitTeleop\(0, angularSpeed\)\}/);
  assert.match(element, /onMouseUp=\{releaseTeleop\}/);
  assert.match(element, /onTouchEnd=\{releaseTeleop\}/);
  assert.equal(element.includes('onClick'), false, 'rotate must not be a one-shot click');
});
