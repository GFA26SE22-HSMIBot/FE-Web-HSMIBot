import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { authApi } from '../src/services/authApi';
import { missionApi, MissionReadError } from '../src/services/missionApi';
import type { MissionExecutionView, MissionPage, MissionView } from '../src/services/missionApi';
import {
  IncompleteMeasurementSearch, MAX_MISSIONS, MeasurementSession, MeasurementView,
  measurementFreshness, measurementFromStep, readLatestMeasurement, utcTimestamp,
} from '../src/features/dashboard/environmentMeasurements';
import { EnvironmentMeasurementStatus, EnvironmentSensorCards } from '../src/features/dashboard/components/EnvironmentSensors';

const measuredAt = '2026-11-03T05:00:00';
const output = (fields: Record<string, unknown> = {}) => JSON.stringify({
  action: 'READ_ENVIRONMENT', sensors: ['TEMPERATURE', 'HUMIDITY', 'SMOKE', 'AIR_QUALITY'], sample_count: 7,
  temperature: 29.2, humidity: 65, smoke: 123, air_quality_raw: 234, ...fields,
});
const step = (fields: Partial<MissionExecutionView['steps'][number]> = {}): MissionExecutionView['steps'][number] => ({
  id: 11, taskId: 1, sequenceNo: 1, type: 'SENSE_AND_DETECT', action: 'READ_ENVIRONMENT', status: 'COMPLETED',
  completedAt: measuredAt, outputData: output(), ...fields,
});
const mission = (id = 1, fields: Partial<MissionView> = {}): MissionView => ({
  id, houseId: 3, robotId: 9, name: 'Example inspection', type: 'INSPECTION', priority: 0,
  status: 'COMPLETED', triggerType: 'MANUAL', createdAt: '2026-11-03T04:00:00', completedAt: measuredAt, ...fields,
});
const execution = (id = 1, steps = [step()], status: MissionExecutionView['status'] = 'COMPLETED'): MissionExecutionView => ({
  missionId: id, status, tasks: [], steps, dispatches: [],
});
const page = (content: MissionView[], fields: Partial<MissionPage<MissionView>> = {}): MissionPage<MissionView> => ({
  content, number: 0, size: 50, totalElements: content.length, totalPages: content.length ? 1 : 0, ...fields,
});
const signal = () => new AbortController().signal;
const latest = (api: Pick<typeof missionApi, 'list' | 'execution'>) => readLatestMeasurement(3, 9, api, signal());

test('newest completed sensor step wins across pages, regardless of Mission creation or final status', async () => {
  const calls: string[] = [];
  const api = {
    list: async (house: number, options: any) => {
      assert.equal(house, 3); assert.equal(options.robotId, 9); assert.ok(options.signal);
      calls.push(`page:${options.page}`);
      return page([mission(options.page + 1, { status: options.page ? 'FAILED' : 'COMPLETED',
        createdAt: options.page ? '2026-11-02T00:00:00' : '2026-11-03T04:00:00' })],
      { number: options.page, totalPages: 2, totalElements: 2, size: 1 });
    },
    execution: async (id: number) => {
      calls.push(`execution:${id}`);
      return execution(id, id === 1 ? [step()] : [
        step({ id: 21, completedAt: '2026-11-03T05:01:00' }),
        step({ id: 22, completedAt: '2026-11-03T05:02:00', outputData: output({ temperature: 32 }) }),
        step({ id: 23, action: 'PLAY_AUDIO', type: 'EXECUTE_ACTION', status: 'FAILED', completedAt: '2026-11-03T05:03:00' }),
      ], id === 1 ? 'COMPLETED' : 'FAILED');
    },
  };
  const found = await latest(api);
  assert.equal(found?.stepId, 22); assert.equal(found?.missionId, 2); assert.equal(found?.temperature, 32);
  assert.deepEqual(calls.slice(0, 2), ['page:0', 'page:1']);
});

test('zero is a reading; null, missing, strings and out-of-range fields stay unavailable without mixing measurements', () => {
  const zero = measurementFromStep(1, step({ outputData: output({ temperature: 0, humidity: 0, smoke: 0, air_quality_raw: 0 }) }));
  assert.deepEqual([zero?.temperature, zero?.humidity, zero?.smoke, zero?.air_quality_raw], [0, 0, 0, 0]);
  const missing = measurementFromStep(1, step({ outputData: output({ temperature: undefined, humidity: null, smoke: '0', air_quality_raw: -1 }) }));
  assert.deepEqual([missing?.temperature, missing?.humidity, missing?.smoke, missing?.air_quality_raw], [null, null, null, null]);
  assert.equal(measurementFromStep(1, step({ outputData: output({ humidity: 101 }) }))?.humidity, null);
});

test('wrong step type/action/status, malformed output and invalid timestamps cannot replace a real measurement', () => {
  for (const fields of [
    { type: 'CONDITION' }, { action: 'ANALYZE_VISION' }, { status: 'FAILED' }, { status: 'RUNNING' },
    { status: 'SKIPPED' }, { outputData: '{broken' }, { outputData: 'null' }, { outputData: '[]' },
    { outputData: output({ action: 'WAIT' }) }, { outputData: output({ sample_count: 0 }) },
    { outputData: output({ sensors: ['CO2'] }) }, { completedAt: null }, { completedAt: 'invalid' },
  ]) assert.equal(measurementFromStep(1, step(fields)), null);
});

test('UTC LocalDateTime, nanoseconds and explicit offsets normalize consistently; stale starts after 60 seconds', () => {
  assert.equal(utcTimestamp(measuredAt), '2026-11-03T05:00:00.000Z');
  assert.equal(utcTimestamp('2026-11-03T12:00:00+07:00'), utcTimestamp(measuredAt));
  assert.equal(utcTimestamp('2026-11-03T05:00:00.123456789Z'), '2026-11-03T05:00:00.123Z');
  assert.equal(utcTimestamp('2026-02-30T00:00:00'), null);
  assert.equal(utcTimestamp('2026-11-03'), null);
  const now = Date.parse('2026-11-03T05:01:00Z');
  assert.equal(measurementFreshness(measuredAt, now), 'fresh');
  assert.equal(measurementFreshness(measuredAt, now + 1), 'stale');
  assert.equal(measurementFreshness(null, now), 'unavailable');
  assert.equal(measurementFreshness(measuredAt, now - 61_000), 'unavailable');
});

test('no successful reading is empty; running Missions can already contain a successful sensor step', async () => {
  assert.equal(await latest({ list: async () => page([]), execution: async () => { throw new Error('Unexpected execution read'); } }), null);
  assert.equal(await latest({ list: async () => page([mission()]), execution: async () => execution(1, [step({ status: 'FAILED' })]) }), null);
  const found = await latest({ list: async () => page([mission(1, { status: 'RUNNING' })]), execution: async () => execution(1, [step()], 'RUNNING') });
  assert.equal(found?.stepId, 11);
});

test('partial pagination, changing history, duplicate records, failed execution reads and search limits never return a false latest', async () => {
  await assert.rejects(latest({ list: async () => page([mission()], { totalElements: 2 }), execution: async () => execution() }), IncompleteMeasurementSearch);
  await assert.rejects(latest({ list: async (_house, options) => page([mission()], { number: options?.page, totalElements: 2, totalPages: 2 }), execution: async () => execution() }), IncompleteMeasurementSearch);
  await assert.rejects(latest({ list: async (_house, options) => {
    if (options?.page === 1) throw new Error('Page unavailable');
    return page([mission()], { totalPages: 2, totalElements: 2 });
  }, execution: async () => execution() }), /Page unavailable/);
  let executions = 0;
  await assert.rejects(latest({ list: async () => page([], { totalElements: MAX_MISSIONS + 1, totalPages: 3 }),
    execution: async () => { executions++; return execution(); } }), IncompleteMeasurementSearch);
  assert.equal(executions, 0);
  await assert.rejects(latest({ list: async () => page([mission(), mission(2)]), execution: async id => {
    if (id === 2) throw new Error('Execution unavailable'); return execution();
  } }), /Execution unavailable/);
});

test('responses for another House, Robot or Mission are rejected before exposure', async () => {
  for (const other of [mission(1, { houseId: 4 }), mission(1, { robotId: 10 })]) {
    await assert.rejects(latest({ list: async () => page([other]), execution: async () => execution() }), IncompleteMeasurementSearch);
  }
  await assert.rejects(latest({ list: async () => page([mission()]), execution: async () => execution(99) }), IncompleteMeasurementSearch);
});

test('terminal execution cache avoids repeated history requests but refreshes active or changed Missions', async () => {
  let calls = 0;
  let status: MissionView['status'] = 'RUNNING';
  const cache = new Map();
  const api = { list: async () => page([mission(1, { status })]), execution: async () => { calls++; return execution(1, [step()], status); } };
  await readLatestMeasurement(3, 9, api, signal(), cache);
  await readLatestMeasurement(3, 9, api, signal(), cache);
  assert.equal(calls, 2);
  status = 'FAILED';
  await readLatestMeasurement(3, 9, api, signal(), cache);
  await readLatestMeasurement(3, 9, api, signal(), cache);
  assert.equal(calls, 3);
});

test('failed later measurement preserves the previous successful output and its original timestamp', async () => {
  const views: MeasurementView[] = [];
  let failed = false;
  const session = new MeasurementSession(3, 9, view => views.push(view), {
    list: async () => page(failed ? [mission(2, { status: 'FAILED' }), mission()] : [mission()]),
    execution: async id => execution(id, [step({ status: id === 2 ? 'FAILED' : 'COMPLETED' })], id === 2 ? 'FAILED' : 'COMPLETED'),
  });
  await session.refresh(); failed = true; await session.refresh();
  assert.equal(views.at(-1)?.measurement?.missionId, 1);
  assert.equal(views.at(-1)?.measurement?.completedAt, '2026-11-03T05:00:00.000Z');
  session.close();
});

test('401/403 clear prior measurements; unavailable and incomplete refreshes retain data with an explicit error', async () => {
  for (const failure of [new MissionReadError('Unauthorized', 401), new MissionReadError('History denied', 403), new Error('Offline'), new IncompleteMeasurementSearch()]) {
    const views: MeasurementView[] = []; let reject = false;
    const session = new MeasurementSession(3, 9, view => views.push(view), {
      list: async () => { if (reject) throw failure; return page([mission()]); }, execution: async () => execution(),
    });
    await session.refresh(); reject = true; await session.refresh();
    const state = views.at(-1)!;
    assert.equal(state.phase, failure instanceof MissionReadError ? failure.status === 401 ? 'unauthorized' : 'forbidden'
      : failure instanceof IncompleteMeasurementSearch ? 'incomplete' : 'error');
    assert.equal(Boolean(state.measurement), !(failure instanceof MissionReadError));
    session.close();
  }
});

test('House/Robot switch or unmount aborts old requests and ignores late responses even if transport ignores abort', async () => {
  const oldViews: MeasurementView[] = []; const newViews: MeasurementView[] = [];
  let finish!: (value: MissionPage<MissionView>) => void;
  let oldSignal!: AbortSignal;
  const old = new MeasurementSession(3, 9, view => oldViews.push(view), {
    list: async (_house, options) => { oldSignal = options!.signal!; return new Promise(resolve => { finish = resolve; }); },
    execution: async () => execution(),
  });
  const pending = old.refresh(); old.close(); const count = oldViews.length;
  assert.equal(oldSignal.aborted, true);
  const current = new MeasurementSession(4, 10, view => newViews.push(view), {
    list: async () => page([mission(2, { houseId: 4, robotId: 10 })]), execution: async () => execution(2),
  });
  await current.refresh(); finish(page([mission()])); await pending;
  assert.equal(oldViews.length, count); assert.equal(newViews.at(-1)?.measurement?.missionId, 2);
  current.close();
});

test('overlapping refreshes share a request and timeout becomes unavailable, never empty', async () => {
  let calls = 0; const views: MeasurementView[] = [];
  const session = new MeasurementSession(3, 9, view => views.push(view), {
    list: async (_house, options) => { calls++; return new Promise((_, reject) => options!.signal!.addEventListener('abort', () => reject(new Error('Timeout')))); },
    execution: async () => execution(),
  }, 5);
  const first = session.refresh(); const second = session.refresh();
  assert.equal(first, second); await first;
  assert.equal(calls, 1); assert.equal(views.at(-1)?.phase, 'error'); session.close();
});

test('authenticated service calls are scoped GETs with abort support and preserve 401/403 without execution or alert side effects', async () => {
  const original = authApi.authFetch; const calls: { path: string; method: string; signal?: AbortSignal }[] = [];
  let status = 200;
  authApi.authFetch = async (path, init) => {
    calls.push({ path: String(path), method: init?.method ?? 'GET', signal: init?.signal as AbortSignal });
    return status === 200 ? Response.json(String(path).includes('/execution') ? { data: execution() } : page([mission()]))
      : Response.json({ message: 'History denied' }, { status });
  };
  try {
    const controller = new AbortController();
    await readLatestMeasurement(3, 9, missionApi, controller.signal);
    assert.equal(calls.length, 2); assert.ok(calls.every(call => call.method === 'GET' && call.signal === controller.signal));
    assert.match(calls[0].path, /^\/api\/houses\/3\/missions\?.*robotId=9/);
    assert.equal(calls[1].path, '/api/missions/1/execution');
    for (status of [401, 403]) {
      await assert.rejects(missionApi.list(3), error => error instanceof MissionReadError && error.status === status);
      await assert.rejects(missionApi.execution(1), error => error instanceof MissionReadError && error.status === status);
    }
    assert.ok(calls.every(call => !/start|mqtt|safety|alert/.test(call.path)));
  } finally { authApi.authFetch = original; }
});

test('sensor UI renders the same real values in both areas, raw units and no fake safe/PPM/AQI defaults', () => {
  const measurement = measurementFromStep(1, step({ outputData: output({ temperature: 0, humidity: null, smoke: 0 }) }));
  const markup = renderToStaticMarkup(<>
    <EnvironmentSensorCards measurement={measurement} vi />
    <EnvironmentSensorCards measurement={measurement} vi compact />
    <EnvironmentMeasurementStatus view={{ measurement, phase: 'ready', refreshing: false }} now={Date.parse('2026-11-03T05:01:01Z')} vi refresh={() => {}} />
  </>);
  assert.match(markup, /Khói &amp; Khí gas/); assert.match(markup, /Chất lượng không khí/); assert.match(markup, /Chỉ số đo/); assert.match(markup, /Độ ẩm/);
  assert.match(markup, /value-temperature">0</); assert.match(markup, /value-humidity">—</); assert.match(markup, /value-smoke">0</);
  assert.match(markup, /Lần đo môi trường gần nhất/); assert.match(markup, /2026-11-03T05:00:00.000Z/); assert.match(markup, /12:00:00/);
  assert.match(markup, /Chưa cập nhật mới/); assert.doesNotMatch(markup, /PPM|AQI|24\.8|250|optimal|safe|clean|an toàn/);
  const empty = renderToStaticMarkup(<><EnvironmentSensorCards measurement={null} vi />
    <EnvironmentMeasurementStatus view={{ measurement: null, phase: 'empty', refreshing: false }} now={0} vi refresh={() => {}} /></>);
  assert.match(empty, /Chưa có lần đo thành công/); assert.equal((empty.match(/data-testid="value-.*?">—</g) || []).length, 4);
  assert.doesNotMatch(empty, /24\.8|PPM|AQI/);
});
