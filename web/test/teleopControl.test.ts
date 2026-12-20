import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACK_TIMEOUT_MS,
  ANGULAR_FALLBACK_MAX,
  ANGULAR_MAX,
  DEFAULT_LINEAR_SPEED,
  SPEED_FALLBACK_MAX,
  SPEED_HARD_CEILING,
  SPEED_MIN,
  TeleopCommandQueue,
  TeleopSend,
  TeleopSource,
  calculateTeleopVelocity,
  clampToMax,
  effectiveAngularMax,
  effectiveLinearMax,
  readTeleopSession,
  teleopDisabledByLimit,
  teleopState,
} from '../src/features/camera/teleopControl';

const speed = { linear: 0.15, angular: 0.35 };

function velocity(sources: TeleopSource[], linear = speed.linear, angular = speed.angular) {
  return calculateTeleopVelocity(new Set(sources), linear, angular);
}

test('W drives forward and W plus the left pad adds a left turn', () => {
  assert.deepEqual(velocity(['key:forward']), { linearX: 0.15, angularZ: 0 });
  assert.deepEqual(velocity(['key:forward', 'pad:left']), { linearX: 0.15, angularZ: 0.35 });
});

test('opposite directions on one axis cancel, and releasing the pad keeps W', () => {
  assert.deepEqual(velocity(['key:forward', 'key:back']), { linearX: 0, angularZ: 0 });
  assert.deepEqual(velocity(['key:forward', 'pad:back']), { linearX: 0, angularZ: 0 });
  const held = new Set<TeleopSource>(['key:forward', 'pad:left']);
  assert.deepEqual(calculateTeleopVelocity(held, 0.15, 0.35), { linearX: 0.15, angularZ: 0.35 });
  held.delete('pad:left');
  assert.deepEqual(calculateTeleopVelocity(held, 0.15, 0.35), { linearX: 0.15, angularZ: 0 });
});

test('a slider change recalculates the held vector without adding the two sources', () => {
  const held = new Set<TeleopSource>(['key:forward', 'pad:forward']);
  assert.deepEqual(calculateTeleopVelocity(held, 0.2, 0.5), { linearX: 0.2, angularZ: 0 });
  assert.deepEqual(calculateTeleopVelocity(held, 0.05, 0.5), { linearX: 0.05, angularZ: 0 });
});

function memoryStorage(initial?: string) {
  const values = new Map<string, string>();
  if (initial) values.set('hsmibot.teleop.session', initial);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    dump: () => values.get('hsmibot.teleop.session'),
  };
}

function deferred() {
  let resolve: () => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function harness(now = () => 1_000) {
  const sent: Array<{ sequence: number; linearX: number; angularZ: number }> = [];
  const gates: Array<ReturnType<typeof deferred>> = [];
  const send: TeleopSend = command => {
    sent.push({ sequence: command.sequence, linearX: command.linearX, angularZ: command.angularZ });
    const gate = deferred();
    gates.push(gate);
    return gate.promise;
  };
  const storage = memoryStorage();
  const queue = new TeleopCommandQueue({ sessionId: 'web-session', sequence: 0 }, send, now, storage);
  return { queue, sent, gates, storage };
}

async function flush() {
  await new Promise(resolve => setTimeout(resolve, 0));
}

test('mission takeover clears held motion and late acknowledgements without cancelling the task', async () => {
  const { queue, sent, gates } = harness();
  queue.hold(velocity(['key:forward']));
  queue.noteAck({ sequence: 1, accepted: true, status: 'ACTIVE' });
  queue.hold(velocity(['pad:right']));
  queue.yieldToMission();
  gates[0].resolve();
  await flush();
  queue.noteAck({ sequence: 1, accepted: true, status: 'ACTIVE' });
  queue.tick();
  queue.release();
  assert.equal(queue.phase, 'IDLE');
  assert.equal(queue.accepted, false);
  assert.equal(sent.length, 1);
  queue.hold(velocity(['key:back']));
  assert.equal(sent[1].linearX, -speed.linear);
});

test('only one POST runs, and an older sample is replaced by the latest', async () => {
  const { queue, sent, gates } = harness();
  queue.hold({ linearX: 0.1, angularZ: 0 });
  queue.hold({ linearX: 0.1, angularZ: 0.2 });
  queue.hold({ linearX: 0.2, angularZ: 0 });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0], { sequence: 1, linearX: 0.1, angularZ: 0 });
  gates[0].resolve();
  await flush();
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1], { sequence: 2, linearX: 0.2, angularZ: 0 });
  assert.equal(queue.phase, 'SENDING');
});

test('a stop replaces a waiting motion sample and a late completion cannot rewind it', async () => {
  const { queue, sent, gates } = harness();
  queue.hold({ linearX: 0.1, angularZ: 0 });
  queue.hold({ linearX: 0.2, angularZ: 0.1 });
  queue.emergencyStop();
  gates[0].resolve();
  await flush();
  assert.deepEqual(sent[1], { sequence: 2, linearX: 0, angularZ: 0 });
  assert.equal(queue.phase, 'STOPPING');
  gates[0].resolve();
  await flush();
  assert.equal(sent.length, 2, 'the first response cannot start another command');
  assert.equal(queue.phase, 'STOPPING');
});

test('sequence increases when the POST starts and survives in the tab session', async () => {
  let clock = 1_000;
  const { queue, sent, gates, storage } = harness(() => clock);
  queue.hold({ linearX: 0.1, angularZ: 0 });
  queue.tick();
  assert.deepEqual(sent.map(command => command.sequence), [1]);
  assert.equal(JSON.parse(storage.dump()!).sequence, 1);
  gates[0].resolve();
  await flush();
  clock = 1_200;
  queue.tick();
  assert.equal(sent[1].sequence, 2);
  assert.equal(JSON.parse(storage.dump()!).sessionId, 'web-session');
});

test('a release sends 0 only after the Gateway accepts, and blur before that stays local', async () => {
  const { queue, sent, gates } = harness();
  queue.hold({ linearX: 0.1, angularZ: 0 });
  queue.release();
  gates[0].resolve();
  await flush();
  assert.equal(sent.length, 1, 'POST queued is not acceptance');
  queue.noteAck({ sequence: 1, accepted: true });
  await flush();
  assert.equal(sent[1].linearX, 0);
  assert.equal(sent[1].angularZ, 0);
});

test('an older ACK cannot clear a newer accepted command', async () => {
  let clock = 1_000;
  const { queue, gates } = harness(() => clock);
  queue.hold({ linearX: 0.1, angularZ: 0 });
  gates[0].resolve();
  await flush();
  queue.noteAck({ sequence: 1, accepted: true });
  assert.equal(queue.phase, 'ACTIVE');
  clock = 1_200;
  queue.tick();
  gates[1].resolve();
  await flush();
  queue.noteAck({ sequence: 1, accepted: false });
  assert.equal(queue.accepted, true);
  assert.notEqual(queue.phase, 'ERROR');
});

test('the 100 ms tick renews one held vector and records a lease overrun without a second POST', async () => {
  let clock = 1_000;
  const { queue, sent, gates } = harness(() => clock);
  queue.hold({ linearX: 0.1, angularZ: 0 });
  queue.tick();
  assert.equal(sent.length, 1);
  clock = 1_900;
  queue.tick();
  gates[0].resolve();
  await flush();
  assert.equal(queue.leaseOverrun, true);
  assert.equal(sent.length, 2);
  assert.equal(sent.filter(command => command.linearX === 0.1).length, 2);
});

test('a held key with no Gateway ACK becomes an error after the timeout instead of sending forever', async () => {
  let clock = 1_000;
  const { queue, sent, gates } = harness(() => clock);
  queue.hold({ linearX: 0.1, angularZ: 0 });
  gates[0].resolve();
  await flush();
  assert.equal(queue.phase, 'WAITING_ACK');
  clock = 1_000 + ACK_TIMEOUT_MS;
  queue.tick();
  assert.notEqual(queue.phase, 'ERROR', 'the timeout is not reached yet');
  gates[1]?.resolve();
  await flush();
  clock = 1_001 + ACK_TIMEOUT_MS;
  queue.tick();
  assert.equal(queue.phase, 'ERROR');
  assert.match(queue.errorMessage, /không phản hồi lệnh điều khiển/);
  const sentBefore = sent.length;
  clock += 100;
  queue.tick();
  assert.equal(sent.length, sentBefore, 'the error stops the held vector');
});

test('an accepted ACK clears the timeout, and releasing before any ACK goes idle instead of waiting', async () => {
  let clock = 1_000;
  const { queue, gates } = harness(() => clock);
  queue.hold({ linearX: 0.1, angularZ: 0 });
  gates[0].resolve();
  await flush();
  queue.noteAck({ sequence: 1, accepted: true });
  clock = 1_000 + ACK_TIMEOUT_MS * 3;
  queue.tick();
  assert.notEqual(queue.phase, 'ERROR');

  const second = harness(() => 5_000);
  second.queue.hold({ linearX: 0.1, angularZ: 0 });
  second.queue.release();
  second.gates[0].resolve();
  await flush();
  assert.equal(second.queue.phase, 'IDLE', 'nothing is held, so nothing waits for an ACK');
});

test('a STOPPED acknowledgement releases the session instead of arming another stop', async () => {
  const { queue, sent, gates } = harness();
  queue.hold({ linearX: 0.1, angularZ: 0 });
  gates[0].resolve();
  await flush();
  queue.noteAck({ sequence: 1, accepted: true, status: 'ACTIVE' });
  queue.release();
  assert.equal(sent[1].linearX, 0, 'the release sends one zero command');
  gates[1].resolve();
  await flush();
  queue.noteAck({ sequence: 2, accepted: true, status: 'STOPPED' });
  await flush();
  assert.equal(sent.length, 2, 'LIVE-02 sent about ten STOPs per release before this');
  assert.equal(queue.accepted, false);
  assert.equal(queue.phase, 'IDLE');
});

test('during a held key an ACK for an earlier sample of the same press is acceptance, so no timeout fires', async () => {
  let clock = 1_000;
  const { queue, sent, gates } = harness(() => clock);
  queue.hold({ linearX: 0.15, angularZ: 0 });          // sample 1 starts the press
  for (let index = 0; index < 4; index++) {             // four more 100 ms samples
    gates[index].resolve();
    await flush();
    clock += 100;
    queue.tick();
  }
  assert.equal(sent.at(-1)!.sequence, 5);
  queue.noteAck({ sequence: 2, accepted: true, status: 'ACTIVE' });   // the ACK in flight is older
  assert.equal(queue.accepted, true, 'LIVE physical test: every ACK was older than the newest sample');
  clock += ACK_TIMEOUT_MS * 2;
  queue.tick();
  assert.notEqual(queue.phase, 'ERROR');
});

test('an ACK from a previous press cannot accept the next one', async () => {
  let clock = 1_000;
  const { queue, gates } = harness(() => clock);
  queue.hold({ linearX: 0.15, angularZ: 0 });          // press 1: sample 1
  gates[0].resolve();
  await flush();
  queue.noteAck({ sequence: 1, accepted: true, status: 'ACTIVE' });
  queue.release();                                      // stop: sample 2
  gates[1].resolve();
  await flush();
  queue.noteAck({ sequence: 2, accepted: true, status: 'STOPPED' });
  clock += 1_000;
  queue.hold({ linearX: 0.15, angularZ: 0 });          // press 2: sample 3
  queue.noteAck({ sequence: 1, accepted: true, status: 'ACTIVE' });   // late duplicate of press 1
  assert.equal(queue.accepted, false);
  queue.noteAck({ sequence: 3, accepted: true, status: 'ACTIVE' });
  assert.equal(queue.accepted, true);
});

test('reopening the page reuses the session and does not rewind the sequence', () => {
  const storage = memoryStorage(JSON.stringify({ sessionId: 'web-kept', sequence: 4 }));
  assert.deepEqual(readTeleopSession(storage), { sessionId: 'web-kept', sequence: 4 });
  assert.deepEqual(readTeleopSession(storage), { sessionId: 'web-kept', sequence: 4 });
});

test('the linear slider ceiling comes from the Robot and defaults to the Gateway limit, not the mechanical one', () => {
  assert.equal(effectiveLinearMax(null), SPEED_FALLBACK_MAX);
  assert.equal(effectiveLinearMax(undefined), SPEED_FALLBACK_MAX);
  assert.equal(SPEED_FALLBACK_MAX, 0.20);
  // An opt-in profile the Robot actually reports is offered; nothing else raises the bound.
  assert.equal(effectiveLinearMax({ maxLinearSpeed: 0.30, maxAngularSpeed: 0.5 }), 0.30);
  assert.equal(effectiveLinearMax({ maxLinearSpeed: 0.20, maxAngularSpeed: 0.5 }), 0.20);
  // The mechanical ceiling bounds even a Robot that over-reports, and is never the default.
  assert.equal(effectiveLinearMax({ maxLinearSpeed: 0.9, maxAngularSpeed: 0.5 }), SPEED_HARD_CEILING);
  for (const bad of [NaN, Infinity, undefined as unknown as number, 'x' as unknown as number]) {
    assert.equal(effectiveLinearMax({ maxLinearSpeed: bad, maxAngularSpeed: 0.5 }), SPEED_FALLBACK_MAX);
  }
});

test('a Robot reporting a zero ceiling disables teleop instead of falling back to a default speed', () => {
  assert.equal(effectiveLinearMax({ maxLinearSpeed: 0, maxAngularSpeed: 0.5 }), 0);
  assert.equal(teleopDisabledByLimit({ maxLinearSpeed: 0, maxAngularSpeed: 0.5 }), true);
  assert.equal(teleopDisabledByLimit({ maxLinearSpeed: 0.2, maxAngularSpeed: 0.5 }), false);
  assert.equal(teleopDisabledByLimit(null), false, 'no report is not a refusal');
});

test('the angular ceiling is independent of whichever linear profile is in force', () => {
  assert.equal(effectiveAngularMax({ maxLinearSpeed: 0.30, maxAngularSpeed: 0.5 }), 0.5);
  assert.equal(effectiveAngularMax({ maxLinearSpeed: 0.30, maxAngularSpeed: 0.8 }), ANGULAR_MAX);
  assert.equal(effectiveAngularMax({ maxLinearSpeed: 0.30, maxAngularSpeed: 1.2 }), ANGULAR_MAX, 'never above the Backend ceiling');
  // A Robot that reports nothing may be an older Gateway, which still refuses anything above 0.50.
  assert.equal(effectiveAngularMax(null), ANGULAR_FALLBACK_MAX);
  assert.equal(effectiveAngularMax({ maxLinearSpeed: 0.2, maxAngularSpeed: 0.3 }), 0.3);
});

test('a lowered profile never leaves a higher speed selected behind it', () => {
  assert.equal(clampToMax(0.30, 0.20, SPEED_MIN), 0.20);
  assert.equal(clampToMax(0.15, 0.20, SPEED_MIN), 0.15);
  assert.equal(clampToMax(0.01, 0.20, SPEED_MIN), SPEED_MIN);
  assert.equal(clampToMax(0.15, 0, SPEED_MIN), 0, 'a refused robot selects no speed at all');
  assert.equal(DEFAULT_LINEAR_SPEED, 0.15, 'the requested UI default');
  assert.ok(DEFAULT_LINEAR_SPEED <= SPEED_FALLBACK_MAX);
});

test('the reported state blocks motion when the robot is offline, busy or has refused', () => {
  const base = { online: true, robotId: 1, houseId: 2, phase: 'IDLE' as const, blockedReason: null };
  assert.equal(teleopState(base), 'READY');
  assert.equal(teleopState({ ...base, online: false }), 'OFFLINE');
  assert.equal(teleopState({ ...base, robotId: null }), 'OFFLINE');
  assert.equal(teleopState({ ...base, houseId: null }), 'OFFLINE');
  assert.equal(teleopState({ ...base, blockedReason: 'Mission đang chạy' }), 'BUSY');
  assert.equal(teleopState({ ...base, phase: 'ERROR' }), 'REJECTED');
  assert.equal(teleopState({ ...base, phase: 'ACTIVE' }), 'MOVING');
  assert.equal(teleopState({ ...base, phase: 'WAITING_ACK' }), 'SENDING');
  // Offline and a rejection outrank a held-button phase: neither may read as ready to drive.
  assert.equal(teleopState({ ...base, online: false, phase: 'ACTIVE' }), 'OFFLINE');
  assert.equal(teleopState({ ...base, phase: 'ERROR', blockedReason: 'x' }), 'REJECTED');
});
