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

test('the speed slider stays at the operating ceiling, not the mechanical one', () => {
  assert.match(page, /id="teleop-linear-speed"[^>]*min="0\.05" max="0\.20"/);
  assert.equal(page.includes('max="0.50" step="0.01"'), false);
  assert.match(page, /useState\(0\.10\)/);
});
