import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi } from '../src/services/authApi';
import { robotApi } from '../src/services/robotApi';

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
