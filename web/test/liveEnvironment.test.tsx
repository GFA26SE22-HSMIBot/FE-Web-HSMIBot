import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RobotStatus } from '../src/services/robotApi';
import { TELEMETRY_EVENTS } from '../src/services/realtimeClient';
import { alertSeverityTone, incidentSeverity } from '../src/services/alertSeverity';
import type { RealtimeEvent } from '../src/services/realtimeClient';
import {
  applyEnvironment, applySnapshot, displayGasReading, environmentFromStatus, ENVIRONMENT_ALERT_METRICS,
  gasTargetLabel, hasLiveReading, hasUsablePpm, initialLiveEnvironmentView, isEnvironmentAlertType,
  isEnvironmentEvent, LiveEnvironment, parseGasEstimate, parseLiveEnvironment, recheckFreshness,
  STALE_THRESHOLD_MS, unitLabel,
} from '../src/features/dashboard/liveEnvironment';
import {
  EnvironmentAlertSummary, LiveEnvironmentCards, LiveEnvironmentStatus,
} from '../src/features/dashboard/components/EnvironmentSensors';

const receivedAt = '2026-11-08T03:00:01.000Z';
const at = Date.parse(receivedAt);

const reading = (status: string, value: number | null, unit: string, metric: string, ageMs: number | null) =>
  ({ status, value, unit, metric, ageMs });

/** Exactly the ENV-02 contract shape from BE-HSMIBot/docs/integration/environment-telemetry-v1.md. */
const payload = (overrides: Record<string, unknown> = {}) => ({
  receivedAt,
  sampleAgeMs: 420,
  mq2RawAdc: reading('LIVE', 213, 'ADC_COUNT', 'SMOKE', 1420),
  mq135RawAdc: reading('LIVE', 198, 'ADC_COUNT', 'AIR_QUALITY', 1420),
  temperatureC: reading('LIVE', 27.4, 'CELSIUS', 'TEMPERATURE', 1420),
  humidityPct: reading('LIVE', 61, 'PERCENT', 'HUMIDITY', 1420),
  ...overrides,
});

const status = (overrides: Partial<RobotStatus> = {}): RobotStatus => ({
  robotId: 5, online: true, source: 'MQTT', lastSeenAt: receivedAt, sentAt: receivedAt,
  pose: null, batteryMillivolts: 7500, batteryVoltage: 7.5, batteryLevel: null, navigation: null,
  environment: payload() as never, ...overrides,
});

const event = (overrides: Partial<RealtimeEvent> = {}): RealtimeEvent => ({
  eventId: 'e1', eventType: 'robot.environment.updated', timestamp: receivedAt,
  houseId: 3, robotId: 5, data: { source: 'MQTT', environment: payload() }, ...overrides,
});

const ready = (environment: LiveEnvironment | null) =>
  applyEnvironment({ ...initialLiveEnvironmentView(), connected: true }, environment, { source: 'MQTT' }).view;

// ---------- 1. Initial snapshot ----------

test('the initial REST snapshot is read straight from the ENV-02 contract without hard-coded values', () => {
  const environment = environmentFromStatus(status());
  assert.ok(environment);
  assert.equal(environment.receivedAt, receivedAt);
  assert.equal(environment.sampleAgeMs, 420);
  assert.equal(environment.readings.mq2RawAdc.value, 213);
  assert.equal(environment.readings.mq2RawAdc.metric, 'SMOKE');
  assert.equal(environment.readings.mq2RawAdc.unit, 'ADC_COUNT');
  assert.equal(environment.readings.mq135RawAdc.metric, 'AIR_QUALITY');
  assert.equal(environment.readings.temperatureC.unit, 'CELSIUS');
  assert.equal(environment.readings.humidityPct.unit, 'PERCENT');
  // Raw ADC counts stay raw: no ppm or AQI label is ever synthesised.
  assert.equal(unitLabel('ADC_COUNT'), 'Chỉ số đo');
  assert.equal(unitLabel('ADC_COUNT', false), 'ADC raw');
  assert.equal(unitLabel('CELSIUS'), '°C');
  assert.equal(unitLabel('PERCENT'), '%');
});

test('a status without environment, or a DATABASE status, yields no live data instead of zeroes', () => {
  assert.equal(environmentFromStatus(status({ environment: undefined })), null);
  assert.equal(environmentFromStatus(status({ environment: null })), null);
  // DATABASE snapshots never carry sensor readings, per the contract.
  assert.equal(environmentFromStatus(status({ source: 'DATABASE' })), null);
  assert.equal(environmentFromStatus(null), null);
  const markup = renderToStaticMarkup(<LiveEnvironmentCards view={ready(null)} vi={false} />);
  assert.equal(markup.match(/data-status="UNAVAILABLE"/g)?.length, 4);
  assert.equal(markup.match(/>--</g)?.length, 4);
  assert.ok(!markup.includes('>0<'), 'a missing reading must never render as 0');
});

// ---------- 2/3/4. LIVE, STALE, UNAVAILABLE ----------

test('LIVE readings render their value and a live badge', () => {
  const markup = renderToStaticMarkup(<LiveEnvironmentCards view={ready(parseLiveEnvironment(payload()))} vi={false} />);
  assert.equal(markup.match(/data-status="LIVE"/g)?.length, 4);
  // MQ cards are ppm-first: without estimate they show -- (no ADC/debug text on the card).
  assert.ok(!markup.includes('ADC 213') && !markup.includes('ADC 198'));
  assert.ok(markup.includes('>27.4<') && markup.includes('>61<'));
  assert.ok(markup.includes('°C') && markup.includes('%'));
});

test('a Backend STALE verdict keeps the value visible but is never shown as live', () => {
  const stale = parseLiveEnvironment(payload({
    mq2RawAdc: reading('STALE', 213, 'ADC_COUNT', 'SMOKE', 24_000),
  }));
  const markup = renderToStaticMarkup(<LiveEnvironmentCards view={ready(stale)} vi={false} />);
  assert.ok(markup.includes('data-metric="SMOKE" data-status="STALE"'));
  assert.ok(markup.includes('Stale'));
});

test('UNAVAILABLE sensors show -- and never a fabricated number', () => {
  const unavailable = parseLiveEnvironment(payload({
    temperatureC: reading('UNAVAILABLE', null, 'CELSIUS', 'TEMPERATURE', null),
    humidityPct: reading('UNAVAILABLE', null, 'PERCENT', 'HUMIDITY', null),
  }));
  assert.equal(unavailable!.readings.temperatureC.value, null);
  assert.equal(unavailable!.readings.temperatureC.ageMs, null);
  const markup = renderToStaticMarkup(<LiveEnvironmentCards view={ready(unavailable)} vi={false} />);
  assert.equal(markup.match(/data-status="UNAVAILABLE"/g)?.length, 2);
  assert.equal(markup.match(/data-status="LIVE"/g)?.length, 2);
  // Temp/humidity UNAVAILABLE + MQ without usable ppm → four "--" primaries.
  assert.equal(markup.match(/>--</g)?.length, 4);
});

// ---------- 5. Per-sensor null ----------

test('one dead sensor never hides the others and null is never coerced to zero', () => {
  const mixed = parseLiveEnvironment(payload({
    humidityPct: reading('LIVE', null, 'PERCENT', 'HUMIDITY', 1420),
  }));
  assert.equal(mixed!.readings.humidityPct.status, 'UNAVAILABLE');
  assert.equal(mixed!.readings.humidityPct.value, null);
  assert.equal(mixed!.readings.mq2RawAdc.status, 'LIVE');
  assert.equal(mixed!.readings.mq2RawAdc.value, 213);
  // Zero is a real ADC reading and must survive in the reading model (debug secondary).
  const zero = parseLiveEnvironment(payload({ mq2RawAdc: reading('LIVE', 0, 'ADC_COUNT', 'SMOKE', 100) }));
  assert.equal(zero!.readings.mq2RawAdc.value, 0);
  assert.equal(zero!.readings.mq2RawAdc.status, 'LIVE');
  const zeroMarkup = renderToStaticMarkup(<LiveEnvironmentCards view={ready(zero)} vi={false} />);
  assert.ok(!zeroMarkup.includes('ADC 0'));
  assert.ok(zeroMarkup.includes('>--<') || zeroMarkup.includes('ppm'));
});

test('malformed payloads degrade to UNAVAILABLE rather than rendering a value under a live badge', () => {
  assert.equal(parseLiveEnvironment(null), null);
  assert.equal(parseLiveEnvironment([]), null);
  assert.equal(parseLiveEnvironment('x'), null);
  const broken = parseLiveEnvironment({ receivedAt: 5, sampleAgeMs: -3, mq2RawAdc: { status: 'FINE', value: 7 } });
  assert.equal(broken!.receivedAt, null);
  assert.equal(broken!.sampleAgeMs, null);
  assert.equal(broken!.readings.mq2RawAdc.status, 'UNAVAILABLE');
  assert.equal(broken!.readings.mq2RawAdc.value, null);
  // Unit and metric fall back to the sensor's documented values when the payload omits them.
  assert.equal(broken!.readings.mq2RawAdc.unit, 'ADC_COUNT');
  assert.equal(broken!.readings.humidityPct.metric, 'HUMIDITY');
  const nan = parseLiveEnvironment(payload({ temperatureC: reading('LIVE', Number.NaN, 'CELSIUS', 'TEMPERATURE', 1) }));
  assert.equal(nan!.readings.temperatureC.status, 'UNAVAILABLE');
});

// ---------- 6. Reconnect / resync and ordering ----------

test('out-of-order and duplicate events are dropped, so cards never jump backwards', () => {
  const first = applyEnvironment(initialLiveEnvironmentView(), parseLiveEnvironment(payload()), { eventAt: receivedAt });
  assert.equal(first.changed, true);
  const older = applyEnvironment(first.view,
    parseLiveEnvironment(payload({ receivedAt: '2026-11-08T03:00:00.000Z', mq2RawAdc: reading('LIVE', 999, 'ADC_COUNT', 'SMOKE', 10) })),
    { eventAt: '2026-11-08T03:00:00.000Z' });
  assert.equal(older.changed, false, 'an older sample must not be applied');
  assert.equal(older.view.environment!.readings.mq2RawAdc.value, 213);
  const duplicate = applyEnvironment(first.view, parseLiveEnvironment(payload()), { eventAt: receivedAt });
  assert.equal(duplicate.changed, false, 'a replayed identical event causes no re-render');
  const newer = applyEnvironment(first.view,
    parseLiveEnvironment(payload({ receivedAt: '2026-11-08T03:00:02.000Z', mq2RawAdc: reading('LIVE', 300, 'ADC_COUNT', 'SMOKE', 10) })),
    { eventAt: '2026-11-08T03:00:02.000Z' });
  assert.equal(newer.changed, true);
  assert.equal(newer.view.environment!.readings.mq2RawAdc.value, 300);
});

test('a REST snapshot after a reconnect replaces the fence even if its timestamp is older', () => {
  const live = applyEnvironment(initialLiveEnvironmentView(),
    parseLiveEnvironment(payload({ receivedAt: '2026-11-08T03:00:09.000Z' })), { eventAt: '2026-11-08T03:00:09.000Z' }).view;
  const resynced = applyEnvironment({ ...live, appliedAt: 0, appliedEventAt: 0 },
    parseLiveEnvironment(payload({ mq2RawAdc: reading('LIVE', 77, 'ADC_COUNT', 'SMOKE', 10) })), { eventAt: null });
  assert.equal(resynced.changed, true, 'the authoritative snapshot always wins');
  assert.equal(resynced.view.environment!.readings.mq2RawAdc.value, 77);
});

test('only robot events of this House and robot that actually carry environment are consumed', () => {
  assert.equal(isEnvironmentEvent(event(), 3, 5), true);
  assert.equal(isEnvironmentEvent(event({ eventType: 'robot.telemetry.updated' }), 3, 5), true);
  assert.equal(isEnvironmentEvent(event({ houseId: 4 }), 3, 5), false, 'another House must never leak in');
  assert.equal(isEnvironmentEvent(event({ robotId: 6 }), 3, 5), false);
  assert.equal(isEnvironmentEvent(event({ eventType: 'alert.created' }), 3, 5), false);
  assert.equal(isEnvironmentEvent(event({ eventType: 'mission.status.changed' }), 3, 5), false);
  assert.equal(isEnvironmentEvent(event({ data: { source: 'MQTT' } }), 3, 5), false, 'no environment key, no update');
  assert.equal(isEnvironmentEvent(undefined, 3, 5), false);
  // A Backend that reports environment: null still counts as an update to UNAVAILABLE.
  assert.equal(isEnvironmentEvent(event({ data: { environment: null } }), 3, 5), true);
  assert.equal(parseLiveEnvironment(null), null);
});

// ---------- 7. Stale timeout with no incoming event ----------

test('the browser clock ages a LIVE reading into STALE with no event and no new telemetry', () => {
  const environment = parseLiveEnvironment(payload())!;
  const fresh = recheckFreshness(environment, at + 500);
  assert.equal(fresh!.readings.mq2RawAdc.status, 'LIVE');
  assert.equal(hasLiveReading(fresh), true);
  // Effective age = time the Backend has held the sample + the age the Robot reported.
  const aged = recheckFreshness(environment, at + STALE_THRESHOLD_MS);
  assert.equal(aged!.readings.mq2RawAdc.status, 'STALE', 'held 10 s + 420 ms sample age is past the window');
  assert.ok(aged!.readings.mq2RawAdc.ageMs! >= STALE_THRESHOLD_MS);
  assert.equal(hasLiveReading(aged), false, 'a dashboard with no events must not keep a fake LIVE badge');
  const markup = renderToStaticMarkup(<LiveEnvironmentCards view={ready(aged)} vi={false} />);
  assert.equal(markup.match(/data-status="STALE"/g)?.length, 4);
  assert.ok(markup.includes('Stale'));
});

test('the re-check only escalates: it never promotes a Backend STALE or UNAVAILABLE back to LIVE', () => {
  const environment = parseLiveEnvironment(payload({
    mq2RawAdc: reading('STALE', 213, 'ADC_COUNT', 'SMOKE', 30_000),
    humidityPct: reading('UNAVAILABLE', null, 'PERCENT', 'HUMIDITY', null),
  }))!;
  const rechecked = recheckFreshness(environment, at)!;
  assert.equal(rechecked.readings.mq2RawAdc.status, 'STALE');
  assert.equal(rechecked.readings.mq2RawAdc.ageMs, 30_000);
  assert.equal(rechecked.readings.humidityPct.status, 'UNAVAILABLE');
  assert.equal(recheckFreshness(null, at), null);
  assert.equal(hasLiveReading(null), false);
});

test('a lost WebSocket is stated explicitly instead of being shown as healthy', () => {
  const disconnected = { ...ready(parseLiveEnvironment(payload())), connected: false };
  const markup = renderToStaticMarkup(<LiveEnvironmentStatus view={disconnected} vi={false} refresh={() => {}} />);
  assert.ok(markup.includes('data-connected="false"'));
  assert.ok(markup.includes('Realtime disconnected'));
  const connected = renderToStaticMarkup(
    <LiveEnvironmentStatus view={ready(parseLiveEnvironment(payload()))} vi={false} refresh={() => {}} />);
  assert.ok(connected.includes('data-connected="true"'));
  assert.ok(!connected.includes('Realtime disconnected'));
  // Sensor state is never presented as a safety verdict.
  assert.ok(connected.includes('not a safety verdict'));
  assert.ok(!/WARNING|CRITICAL/.test(connected), 'the live card area never computes a hazard level');
});

test('a forbidden or unauthorized snapshot is reported, not rendered as readings', () => {
  for (const [phase, text] of [['unauthorized', '(401)'], ['forbidden', '(403)'], ['error', 'Could not load']] as const) {
    const markup = renderToStaticMarkup(
      <LiveEnvironmentStatus view={{ ...initialLiveEnvironmentView(), phase }} vi={false} refresh={() => {}} />);
    assert.ok(markup.includes(`data-phase="${phase}"`));
    assert.ok(markup.includes(text));
    assert.ok(markup.includes('role="alert"'));
  }
  const absent = renderToStaticMarkup(
    <LiveEnvironmentStatus view={{ ...initialLiveEnvironmentView(), phase: 'absent' }} vi={false} refresh={() => {}} />);
  assert.ok(absent.includes('has not sent environment data yet'));
});

// ---------- 8/9. Alerts: refresh and dedup ----------

test('environment alert types are recognised from the Backend vocabulary only', () => {
  for (const type of ['SMOKE_DETECTED', 'AIR_QUALITY_POOR', 'TEMPERATURE_HIGH', 'HUMIDITY_HIGH', 'ENVIRONMENT_SENSOR_OFFLINE'])
    assert.equal(isEnvironmentAlertType(type), true, type);
  assert.equal(ENVIRONMENT_ALERT_METRICS.SMOKE_DETECTED, 'SMOKE');
  assert.equal(ENVIRONMENT_ALERT_METRICS.AIR_QUALITY_POOR, 'AIR_QUALITY');
  assert.equal(isEnvironmentAlertType('PERSON_DETECTED'), false);
  assert.equal(isEnvironmentAlertType(undefined), false);
  assert.equal(isEnvironmentAlertType(''), false);
});

/** The dedupe rule AppLayout applies to `alert.created`, isolated so it can be asserted directly. */
function alertRefreshes(events: RealtimeEvent[], houseId: number): number {
  const seen = new Set<string>();
  let refreshes = 0;
  for (const detail of events) {
    if (detail.houseId !== houseId || detail.eventType !== 'alert.created') continue;
    const alertId = detail.data?.alertId;
    const key = alertId === undefined || alertId === null ? `event:${detail.eventId}` : `alert:${alertId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    refreshes++;
  }
  return refreshes;
}

test('alert.created refreshes once per alert and a replay after reconnect refreshes nothing', () => {
  const created = (alertId: number, eventId: string): RealtimeEvent => ({
    eventId, eventType: 'alert.created', timestamp: receivedAt, houseId: 3, robotId: null,
    data: { alertId, type: 'SMOKE_DETECTED', severity: 'HIGH', title: 'Phát hiện khói', status: 'OPEN' },
  });
  assert.equal(alertRefreshes([created(11, 'a')], 3), 1);
  // Same alert announced again, e.g. replayed on reconnect or re-sent by the Backend dedupe path.
  assert.equal(alertRefreshes([created(11, 'a'), created(11, 'b')], 3), 1);
  assert.equal(alertRefreshes([created(11, 'a'), created(12, 'b')], 3), 2);
  // Another House must not touch this House's notification state.
  assert.equal(alertRefreshes([{ ...created(11, 'a'), houseId: 4 }], 3), 0);
  // Telemetry updates must never refresh or notify, however many arrive.
  const telemetry = Array.from({ length: 50 }, (_, i) => event({ eventId: `t${i}` }));
  assert.equal(alertRefreshes(telemetry, 3), 0);
});

test('the Backend decides the verdict; a recovered episode is rendered as recovered', () => {
  const markup = renderToStaticMarkup(<EnvironmentAlertSummary vi={false} alerts={[
    { id: '11', metric: 'SMOKE', type: 'SMOKE_DETECTED', severity: 'CRITICAL', status: 'OPEN', title: 'Smoke detected' },
    { id: '12', metric: 'TEMPERATURE', type: 'TEMPERATURE_HIGH', severity: 'HIGH', status: 'RESOLVED', title: 'Temperature high' },
  ]} />);
  assert.ok(markup.includes('data-testid="environment-alert-11"'));
  assert.ok(markup.includes('CRITICAL'));
  assert.ok(markup.includes('Recovered'), 'a RESOLVED episode is shown as recovered, not as an open hazard');
  assert.equal(renderToStaticMarkup(<EnvironmentAlertSummary vi={false} alerts={[]} />), '');
});

// ---------- 10. Workflow independence ----------

test('live readings keep updating while a Mission is RUNNING and need no Mission or step id', () => {
  const running: RealtimeEvent[] = [
    { eventId: 'm1', eventType: 'mission.status.changed', timestamp: receivedAt, houseId: 3, robotId: 5,
      missionId: 77, data: { status: 'RUNNING' } },
    event({ eventId: 'env1', timestamp: '2026-11-08T03:00:02.000Z',
      data: { source: 'MQTT', environment: payload({ receivedAt: '2026-11-08T03:00:02.000Z',
        mq2RawAdc: reading('LIVE', 240, 'ADC_COUNT', 'SMOKE', 300) }) } }),
  ];
  let view = initialLiveEnvironmentView();
  for (const detail of running) {
    if (!isEnvironmentEvent(detail, 3, 5)) continue;
    view = applyEnvironment(view, parseLiveEnvironment(detail.data?.environment), { eventAt: detail.timestamp }).view;
  }
  assert.equal(view.environment!.readings.mq2RawAdc.value, 240, 'a running Mission does not block telemetry');
  assert.equal(view.phase, 'ready');
  // Nothing in the live path references a Mission or step id.
  assert.ok(!Object.keys(view.environment!).includes('missionId'));
  assert.ok(!Object.keys(view.environment!).includes('stepId'));
});

// ---------- 11. READ_ENVIRONMENT history compatibility ----------

test('the Workflow history path is untouched and stays a separate, differently shaped source', async () => {
  const history = await import('../src/features/dashboard/environmentMeasurements');
  const step = {
    id: 11, taskId: 1, sequenceNo: 1, type: 'SENSE_AND_DETECT', action: 'READ_ENVIRONMENT', status: 'COMPLETED',
    completedAt: '2026-11-03T05:00:00',
    outputData: JSON.stringify({ action: 'READ_ENVIRONMENT', sensors: ['SMOKE'], sample_count: 7,
      temperature: 29.2, humidity: 65, smoke: 123, air_quality_raw: 234 }),
  };
  const measurement = history.measurementFromStep(1, step as never);
  assert.equal(measurement?.smoke, 123);
  assert.equal(measurement?.missionId, 1);
  assert.equal(measurement?.stepId, 11);
  // Legacy keys are snake/sensor named and carry Mission provenance; live readings never do.
  assert.ok('air_quality_raw' in measurement!);
  assert.equal(history.measurementFreshness('2026-11-03T05:00:00', Date.parse('2026-11-03T05:00:10Z')), 'fresh');
  const live = parseLiveEnvironment(payload())!;
  assert.ok(!('air_quality_raw' in live.readings));
  assert.ok('mq135RawAdc' in live.readings);
});

// ---------- ENV-06C Fix 1: REST snapshot vs STOMP ordering ----------

test('a delayed REST snapshot never overwrites a newer realtime sample', () => {
  // The request was issued at t0 and resolves after an event for t+2s already landed.
  const live = applyEnvironment(initialLiveEnvironmentView(),
    parseLiveEnvironment(payload({ receivedAt: '2026-11-08T03:00:03.000Z',
      mq2RawAdc: reading('LIVE', 300, 'ADC_COUNT', 'SMOKE', 10) })),
    { eventAt: '2026-11-08T03:00:03.000Z' }).view;
  const stale = applySnapshot(live,
    parseLiveEnvironment(payload({ receivedAt: '2026-11-08T03:00:01.000Z',
      mq2RawAdc: reading('LIVE', 100, 'ADC_COUNT', 'SMOKE', 10) })), 'MQTT');
  assert.equal(stale.changed, false, 'the losing response is dropped, not forced');
  assert.equal(stale.view.environment!.readings.mq2RawAdc.value, 300);
  assert.equal(stale.view.appliedAt, Date.parse('2026-11-08T03:00:03.000Z'));
});

test('a snapshot with a genuinely newer timestamp is still applied', () => {
  const live = applyEnvironment(initialLiveEnvironmentView(), parseLiveEnvironment(payload()),
    { eventAt: receivedAt }).view;
  const fresh = applySnapshot(live,
    parseLiveEnvironment(payload({ receivedAt: '2026-11-08T03:00:05.000Z',
      mq2RawAdc: reading('LIVE', 450, 'ADC_COUNT', 'SMOKE', 10) })), 'MQTT');
  assert.equal(fresh.changed, true);
  assert.equal(fresh.view.environment!.readings.mq2RawAdc.value, 450);
  assert.equal(fresh.view.appliedAt, Date.parse('2026-11-08T03:00:05.000Z'));
});

test('a null snapshot is the initial fallback but never erases realtime data', () => {
  // Nothing applied yet: the null snapshot is the fallback and reports "no data".
  const first = applySnapshot(initialLiveEnvironmentView(), null, 'MQTT');
  assert.equal(first.changed, true);
  assert.equal(first.view.phase, 'absent');
  assert.equal(first.view.environment, null);
  assert.equal(first.view.source, 'MQTT');
  // With realtime data present, the same null snapshot must not wipe it.
  const live = applyEnvironment(initialLiveEnvironmentView(), parseLiveEnvironment(payload()),
    { eventAt: receivedAt }).view;
  const kept = applySnapshot(live, null, 'MQTT');
  assert.equal(kept.view.environment!.readings.mq2RawAdc.value, 213);
  assert.equal(kept.view.phase, 'ready');
  assert.notEqual(kept.view.phase, 'absent');
  // A DATABASE snapshot resolves to null and is equally harmless.
  assert.equal(applySnapshot(live, environmentFromStatus(status({ source: 'DATABASE' })), 'DATABASE')
    .view.environment!.readings.mq2RawAdc.value, 213);
});

test('a snapshot that failed then succeeded clears the error phase without losing readings', () => {
  const live = applyEnvironment(initialLiveEnvironmentView(), parseLiveEnvironment(payload()),
    { eventAt: receivedAt }).view;
  const failed = { ...live, phase: 'error' as const };
  const recovered = applySnapshot(failed, null, 'MQTT');
  assert.equal(recovered.changed, true);
  assert.equal(recovered.view.phase, 'ready');
  assert.equal(recovered.view.environment!.readings.mq2RawAdc.value, 213);
});

test('a snapshot without a usable receivedAt cannot displace fenced realtime data', () => {
  const live = applyEnvironment(initialLiveEnvironmentView(), parseLiveEnvironment(payload()),
    { eventAt: receivedAt }).view;
  const broken = applySnapshot(live, parseLiveEnvironment(payload({ receivedAt: 'not-a-date' })), 'MQTT');
  assert.equal(broken.changed, false);
  assert.equal(broken.view.environment!.readings.mq2RawAdc.value, 213);
  // With nothing fenced yet it is still accepted, so the first paint is never blocked.
  const firstPaint = applySnapshot(initialLiveEnvironmentView(),
    parseLiveEnvironment(payload({ receivedAt: 'not-a-date' })), 'MQTT');
  assert.equal(firstPaint.changed, true);
  assert.equal(firstPaint.view.environment!.readings.mq2RawAdc.value, 213);
});

test('the snapshot path preserves the server STALE and UNAVAILABLE verdicts', () => {
  const server = applySnapshot(initialLiveEnvironmentView(), parseLiveEnvironment(payload({
    mq2RawAdc: reading('STALE', 213, 'ADC_COUNT', 'SMOKE', 30_000),
    humidityPct: reading('UNAVAILABLE', null, 'PERCENT', 'HUMIDITY', null),
  })), 'MQTT').view;
  assert.equal(server.environment!.readings.mq2RawAdc.status, 'STALE');
  assert.equal(server.environment!.readings.humidityPct.status, 'UNAVAILABLE');
  // The browser re-check only escalates; it never promotes the server's verdict back to LIVE.
  const rechecked = recheckFreshness(server.environment, at)!;
  assert.equal(rechecked.readings.mq2RawAdc.status, 'STALE');
  assert.equal(rechecked.readings.humidityPct.status, 'UNAVAILABLE');
});

test('a reconnect resync and a duplicate event leave the fence consistent', () => {
  let view = initialLiveEnvironmentView();
  // Initial snapshot, then two events, then a resync snapshot for the same latest sample.
  view = applySnapshot(view, parseLiveEnvironment(payload()), 'MQTT').view;
  for (const second of ['02', '04']) {
    const stamp = `2026-11-08T03:00:${second}.000Z`;
    view = applyEnvironment(view, parseLiveEnvironment(payload({ receivedAt: stamp,
      mq2RawAdc: reading('LIVE', Number(second) * 10, 'ADC_COUNT', 'SMOKE', 10) })),
      { eventAt: stamp }).view;
  }
  assert.equal(view.environment!.readings.mq2RawAdc.value, 40);
  const resync = applySnapshot(view, parseLiveEnvironment(payload({ receivedAt: '2026-11-08T03:00:04.000Z',
    mq2RawAdc: reading('LIVE', 40, 'ADC_COUNT', 'SMOKE', 10) })), 'MQTT');
  assert.equal(resync.changed, false, 'the resync confirms the same sample and re-renders nothing');
  // A replayed older event after the resync is still rejected.
  const replay = applyEnvironment(resync.view, parseLiveEnvironment(payload({
    receivedAt: '2026-11-08T03:00:02.000Z',
    mq2RawAdc: reading('LIVE', 20, 'ADC_COUNT', 'SMOKE', 10) })), { eventAt: '2026-11-08T03:00:02.000Z' });
  assert.equal(replay.changed, false);
  assert.equal(replay.view.environment!.readings.mq2RawAdc.value, 40);
});

test('switching robot resets the scope instead of carrying the previous fence over', () => {
  // The hook keys its state by `${houseId}:${robotId}` and starts from the initial view, so a new
  // scope can never inherit the old appliedAt fence and reject its own first snapshot.
  const previous = applyEnvironment(initialLiveEnvironmentView(),
    parseLiveEnvironment(payload({ receivedAt: '2026-11-08T03:00:09.000Z' })),
    { eventAt: '2026-11-08T03:00:09.000Z' }).view;
  assert.ok(previous.appliedAt > 0);
  const switched = applySnapshot(initialLiveEnvironmentView(),
    parseLiveEnvironment(payload({ receivedAt: '2026-11-08T03:00:01.000Z',
      mq2RawAdc: reading('LIVE', 77, 'ADC_COUNT', 'SMOKE', 10) })), 'MQTT');
  assert.equal(switched.changed, true, 'the new robot is not fenced by the old robot timestamps');
  assert.equal(switched.view.environment!.readings.mq2RawAdc.value, 77);
  assert.equal(initialLiveEnvironmentView().appliedAt, 0);
  assert.equal(initialLiveEnvironmentView().environment, null);
  // An event for the other robot still cannot reach this scope at all.
  assert.equal(isEnvironmentEvent(event({ robotId: 6 }), 3, 5), false);
});

// ---------- ENV-06C Fix 2: the telemetry stream issues no REST requests ----------

/** The rule AppLayout applies before polling GET /robots/status, isolated for assertion. */
function statusPolls(events: { type: string; detail: RealtimeEvent | { houseId: number } }[], houseId: number): number {
  let polls = 0;
  for (const { type, detail } of events) {
    if ((detail as RealtimeEvent).houseId !== houseId) continue;
    if (type === 'realtime' && TELEMETRY_EVENTS.has((detail as RealtimeEvent).eventType)) continue;
    polls++;
  }
  return polls;
}

test('a telemetry burst of 100 events causes no robot status request', () => {
  const burst = ['robot.telemetry.updated', 'robot.position.updated', 'robot.environment.updated']
    .flatMap(eventType => Array.from({ length: 34 }, (_, i) =>
      ({ type: 'realtime', detail: event({ eventId: `${eventType}-${i}`, eventType }) })));
  assert.equal(burst.length, 102);
  assert.equal(statusPolls(burst, 3), 0, '100+ telemetry events, zero REST status reads');
});

test('state-change events and resyncs still refresh the robot status', () => {
  assert.equal(statusPolls([{ type: 'realtime', detail: event({ eventType: 'robot.status.changed' }) }], 3), 1);
  assert.equal(statusPolls([{ type: 'realtime', detail: event({ eventType: 'mission.status.changed' }) }], 3), 1);
  assert.equal(statusPolls([{ type: 'realtime', detail: event({ eventType: 'alert.created' }) }], 3), 1);
  assert.equal(statusPolls([{ type: 'resync', detail: { houseId: 3 } }], 3), 1);
  // Another House never triggers a read for this House.
  assert.equal(statusPolls([{ type: 'realtime', detail: event({ eventType: 'robot.status.changed', houseId: 4 }) }], 3), 0);
  // The set holds exactly the telemetry-rate events, and not the state-change one.
  assert.deepEqual([...TELEMETRY_EVENTS].sort(),
    ['robot.environment.updated', 'robot.position.updated', 'robot.telemetry.updated']);
  assert.equal(TELEMETRY_EVENTS.has('robot.status.changed'), false);
});

test('a telemetry burst still refreshes notifications exactly once per new alert', () => {
  const created = (alertId: number): RealtimeEvent => ({
    eventId: `a${alertId}`, eventType: 'alert.created', timestamp: receivedAt, houseId: 3, robotId: null,
    data: { alertId, type: 'SMOKE_DETECTED', severity: 'HIGH', title: 'Phát hiện khói', status: 'OPEN' },
  });
  const mixed: RealtimeEvent[] = [
    ...Array.from({ length: 50 }, (_, i) => event({ eventId: `t${i}` })),
    created(11), created(11), created(12),
  ];
  assert.equal(alertRefreshes(mixed, 3), 2, 'two distinct alerts, telemetry adds nothing');
});

// ---------- ENV-06C Fix 3: HIGH presents as a warning ----------

test('HIGH and MEDIUM present as warnings, CRITICAL as critical, unknown stays informational', () => {
  assert.equal(alertSeverityTone('CRITICAL'), 'critical');
  assert.equal(alertSeverityTone('DANGER'), 'critical');
  assert.equal(alertSeverityTone('HIGH'), 'warning');
  assert.equal(alertSeverityTone('WARNING'), 'warning');
  assert.equal(alertSeverityTone('MEDIUM'), 'warning');
  assert.equal(alertSeverityTone('INFO'), 'info');
  assert.equal(alertSeverityTone('high'), 'warning', 'case is not significant');
  assert.equal(alertSeverityTone(undefined), 'info');
  assert.equal(alertSeverityTone('SOMETHING_NEW'), 'info', 'never guessed upwards into an alarm');
  // The incident row mapping AppLayout uses follows the same tones.
  assert.equal(incidentSeverity('HIGH'), 'warning');
  assert.equal(incidentSeverity('CRITICAL'), 'danger');
  assert.equal(incidentSeverity('INFO'), 'info');
  assert.equal(incidentSeverity('MEDIUM'), 'warning');
});

test('every Backend environment severity maps to a non-informational presentation', () => {
  // EnvironmentMonitoringService emits HIGH/CRITICAL for thresholds and MEDIUM for sensor offline.
  for (const severity of ['HIGH', 'CRITICAL', 'MEDIUM'])
    assert.notEqual(alertSeverityTone(severity), 'info', severity);
});

test('a HIGH environment alert is rendered as a warning in the notification list', () => {
  const incident = {
    id: '11', severity: incidentSeverity('HIGH'), title: 'Phát hiện khói',
    titleVI: 'Phát hiện khói', titleEN: 'Smoke detected',
    desc: 'Khói 450 ADC vượt ngưỡng 300 ADC.', descVI: 'Khói 450 ADC', descEN: 'Smoke 450 ADC',
    timestamp: '03:00', date: '2026-11-08', zone: 'Robot', zoneVI: 'Robot', zoneEN: 'Robot',
    snapshotType: 'system' as const, alertType: 'SMOKE_DETECTED', alertStatus: 'OPEN', alertSeverity: 'HIGH',
  };
  assert.equal(incident.severity, 'warning', 'not info');
  const markup = renderToStaticMarkup(<EnvironmentAlertSummary vi={false} alerts={[{
    id: incident.id, metric: 'SMOKE', type: 'SMOKE_DETECTED', severity: incident.alertSeverity,
    status: incident.alertStatus, title: incident.titleEN,
  }]} />);
  assert.ok(markup.includes('data-severity="HIGH"'), 'the stored severity value is unchanged');
  assert.ok(markup.includes('amber'), 'HIGH is shown with the warning treatment');
  assert.ok(!markup.includes('bg-red-50'), 'HIGH is not escalated to the critical treatment');
  const critical = renderToStaticMarkup(<EnvironmentAlertSummary vi={false} alerts={[{
    id: '12', metric: 'SMOKE', type: 'SMOKE_DETECTED', severity: 'CRITICAL', status: 'OPEN', title: 'Smoke',
  }]} />);
  assert.ok(critical.includes('bg-red-50'));
  const viMarkup = renderToStaticMarkup(<EnvironmentAlertSummary vi alerts={[{
    id: '13', metric: 'AIR_QUALITY', type: 'AIR_QUALITY_POOR', severity: 'HIGH', status: 'OPEN', title: 'Chất lượng không khí xấu',
  }]} />);
  assert.ok(viMarkup.includes('Cảnh báo môi trường'));
  assert.ok(viMarkup.includes('Cảnh báo cao'));
  assert.ok(viMarkup.includes('Chất lượng không khí xấu'));
  assert.ok(!viMarkup.includes('từ Backend'));
  assert.ok(!viMarkup.includes('>AIR_QUALITY_POOR<'));
});

// ---------- MQ gas estimate display (production, no invented ppm) ----------

const gasEstimate = (overrides: Record<string, unknown> = {}) => ({
  gas: 'SMOKE',
  calibrationStatus: 'CALIBRATED',
  measurementStatus: 'READY',
  ppm: 420.5,
  rsOhm: 12000,
  rsOverR0: 1.2,
  ...overrides,
});

test('parseGasEstimate accepts calibrated READY ppm and rejects invented ppm on UNCALIBRATED', () => {
  const ready = parseGasEstimate(gasEstimate({ calibrationStatus: 'READY', measurementStatus: null }));
  assert.equal(ready?.ppm, 420.5);
  assert.equal(hasUsablePpm(ready), true);

  const calibrated = parseGasEstimate(gasEstimate());
  assert.equal(calibrated?.calibrationStatus, 'CALIBRATED');
  assert.equal(hasUsablePpm(calibrated), true);

  const uncal = parseGasEstimate(gasEstimate({
    calibrationStatus: 'UNCALIBRATED', measurementStatus: 'UNAVAILABLE', ppm: null,
  }));
  assert.equal(uncal?.ppm, null);
  assert.equal(hasUsablePpm(uncal), false);

  assert.equal(
    parseGasEstimate(gasEstimate({ calibrationStatus: 'UNCALIBRATED', ppm: 200 })),
    null,
    'ppm must not accompany UNCALIBRATED',
  );
});

test('displayGasReading uses ppm continuously including extrapolated out-of-band values', () => {
  const adc = reading('LIVE', 213, 'ADC_COUNT', 'SMOKE', 100);
  const ppmView = displayGasReading(adc, parseGasEstimate(gasEstimate()));
  assert.equal(ppmView.estimated, true);
  assert.equal(ppmView.value, 420.5);
  assert.equal(ppmView.unit, 'PPM');
  assert.ok(ppmView.secondary?.includes('ADC 213'));

  const rawView = displayGasReading(adc, parseGasEstimate(gasEstimate({
    calibrationStatus: 'UNCALIBRATED', measurementStatus: 'UNAVAILABLE', ppm: null,
  })));
  assert.equal(rawView.estimated, false);
  assert.equal(rawView.value, null, 'no invented ppm without calibration');
  assert.ok(rawView.secondary?.includes('UNCALIBRATED'));

  const below = displayGasReading(adc, parseGasEstimate(gasEstimate({
    calibrationStatus: 'CALIBRATED', measurementStatus: 'BELOW_RANGE', ppm: 18.4,
  })));
  assert.equal(below.estimated, true);
  assert.equal(below.value, 18.4);
  assert.ok(below.secondary?.includes('extrapolated'));
  assert.ok(below.secondary?.includes('ADC 213'));

  const above = displayGasReading(adc, parseGasEstimate(gasEstimate({
    calibrationStatus: 'CALIBRATED', measurementStatus: 'OUT_OF_RANGE', ppm: 15000,
  })));
  assert.equal(above.value, 15000);
  assert.ok(above.secondary?.includes('extrapolated'));
});
test('CO2_EQ is labelled as MQ-135 proxy, never as real CO₂ or AQI', () => {
  assert.ok(gasTargetLabel('CO2_EQ', false)?.includes('not NDIR CO₂ / AQI'));
  assert.ok(gasTargetLabel('CO2_EQ', true)?.includes('không phải CO₂'));
  assert.ok(!gasTargetLabel('CO2_EQ', false)?.toLowerCase().includes('aqi index'));
  assert.ok(gasTargetLabel('SMOKE', false)?.includes('estimate'));
});

test('live cards render estimated ppm with calibration attrs when gas estimate is READY', () => {
  const env = parseLiveEnvironment(payload({
    mq2: gasEstimate({ calibrationStatus: 'READY', measurementStatus: null, ppm: 350 }),
    mq135: {
      gas: 'CO2_EQ',
      calibrationStatus: 'UNCALIBRATED',
      measurementStatus: 'UNAVAILABLE',
      ppm: null,
    },
  }));
  assert.equal(env!.mq2?.ppm, 350);
  assert.equal(env!.mq135?.calibrationStatus, 'UNCALIBRATED');
  const markup = renderToStaticMarkup(<LiveEnvironmentCards view={ready(env)} vi={false} />);
  assert.ok(markup.includes('>350<'));
  assert.ok(markup.includes('ppm'));
  assert.ok(markup.includes('data-calibration="READY"'));
  assert.ok(markup.includes('data-calibration="UNCALIBRATED"'));
  assert.ok(!markup.includes('extrapolated'));
  assert.ok(!markup.includes('proxy'));
  assert.ok(!markup.includes('Estimate ·'));
  assert.ok(!markup.includes('ADC 213'));
});
