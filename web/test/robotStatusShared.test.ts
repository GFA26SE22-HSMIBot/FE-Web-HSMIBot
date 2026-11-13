import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi } from '../src/services/authApi';
import { robotApi } from '../src/services/robotApi';
import { missionApi } from '../src/services/missionApi';

test('the House robot list is shared in flight, reused while fresh, and refetched after a robot is registered', async () => {
  const original = authApi.authFetch;
  const calls: string[] = [];
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  authApi.authFetch = async (path, init) => {
    calls.push(`${init?.method ?? 'GET'} ${String(path)}`);
    if (init?.method === 'POST') return new Response(JSON.stringify({ data: { robotId: 10 } }), { status: 201 });
    await gate;
    return new Response(JSON.stringify({ data: [{ robotId: 9 }] }), { status: 200 });
  };
  try {
    const leaving = new AbortController();
    const first = robotApi.listHouseRobots(11);
    const aborted = robotApi.listHouseRobots(11, leaving.signal);
    leaving.abort();
    await assert.rejects(aborted, { name: 'AbortError' });
    release();
    assert.deepEqual(await first, [{ robotId: 9 }]);
    assert.deepEqual(await robotApi.listHouseRobots(11), [{ robotId: 9 }]);
    assert.deepEqual(calls, ['GET /api/houses/11/robots']);
    await robotApi.createHouseRobot(11, { robotName: 'R', serialNumber: 'S' });
    await robotApi.listHouseRobots(11);
    assert.deepEqual(calls, ['GET /api/houses/11/robots', 'POST /api/houses/11/robots', 'GET /api/houses/11/robots']);
  } finally {
    authApi.authFetch = original;
  }
});

test('the mission dialog robot list shares one request in flight', async () => {
  const original = authApi.authFetch;
  const paths: string[] = [];
  authApi.authFetch = async path => {
    paths.push(String(path));
    return new Response(JSON.stringify({ data: [{ robotId: 9 }] }), { status: 200 });
  };
  try {
    const [a, b] = await Promise.all([missionApi.listRobots(12, true), missionApi.listRobots(12, true)]);
    assert.deepEqual(a, b);
    assert.deepEqual(paths, ['/api/houses/12/robots']);
  } finally {
    authApi.authFetch = original;
  }
});

test('concurrent House status polls share one request, and one caller aborting does not cancel the others', async () => {
  const original = authApi.authFetch;
  const paths: string[] = [];
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  authApi.authFetch = async path => {
    paths.push(String(path));
    await gate;
    return new Response(JSON.stringify({ data: [{ robotId: 9, online: true }] }), { status: 200 });
  };
  try {
    const leaving = new AbortController();
    const first = robotApi.listHouseRobotStatus(10);
    const second = robotApi.listHouseRobotStatus(10, new AbortController().signal);
    const aborted = robotApi.listHouseRobotStatus(10, leaving.signal);
    leaving.abort();
    await assert.rejects(aborted, { name: 'AbortError' });
    release();
    assert.deepEqual(await first, [{ robotId: 9, online: true }]);
    assert.deepEqual(await second, [{ robotId: 9, online: true }]);
    assert.deepEqual(paths, ['/api/houses/10/robots/status']);
    // Once settled, the next poll asks again.
    await robotApi.listHouseRobotStatus(10);
    assert.equal(paths.length, 2);
  } finally {
    authApi.authFetch = original;
  }
});
