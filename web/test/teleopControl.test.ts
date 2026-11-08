import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TeleopCommandQueue,
  TeleopSend,
  TeleopSource,
  calculateTeleopVelocity,
  readTeleopSession,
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

test('reopening the page reuses the session and does not rewind the sequence', () => {
  const storage = memoryStorage(JSON.stringify({ sessionId: 'web-kept', sequence: 4 }));
  assert.deepEqual(readTeleopSession(storage), { sessionId: 'web-kept', sequence: 4 });
  assert.deepEqual(readTeleopSession(storage), { sessionId: 'web-kept', sequence: 4 });
});
