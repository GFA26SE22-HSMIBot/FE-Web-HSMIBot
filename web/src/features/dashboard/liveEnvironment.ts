import type { RobotStatus } from '../../services/robotApi';
import type { RealtimeEvent } from '../../services/realtimeClient';

/**
 * Live environment telemetry from the Backend ENV-02 contract
 * (`BE-HSMIBot/docs/integration/environment-telemetry-v1.md`).
 *
 * This module only reads and re-checks freshness. It never evaluates a threshold: WARNING and
 * CRITICAL are decided by the Backend and arrive as alerts, never as a number compared here.
 */

export const LIVE_SENSOR_KEYS = ['mq2RawAdc', 'mq135RawAdc', 'temperatureC', 'humidityPct'] as const;
export type LiveSensorKey = (typeof LIVE_SENSOR_KEYS)[number];
export type SensorStatus = 'LIVE' | 'STALE' | 'UNAVAILABLE';

/**
 * Must match the Backend's `app.environment.stale-seconds` (default 10). The Backend already
 * classifies every reading; this is only used to re-check on the browser clock so a dashboard that
 * stops receiving events, or loses the WebSocket, can never keep showing a stale sample as LIVE.
 */
export const STALE_THRESHOLD_MS = 10_000;

export interface LiveSensorReading {
  status: SensorStatus;
  /** Raw value as the Backend reported it. Null means UNAVAILABLE; it is never coerced to 0. */
  value: number | null;
  /** From the payload (`ADC_COUNT` | `CELSIUS` | `PERCENT`), never guessed from the sensor name. */
  unit: string;
  /** `sensor_threshold.metric`: SMOKE | AIR_QUALITY | TEMPERATURE | HUMIDITY. */
  metric: string;
  ageMs: number | null;
}

export interface LiveEnvironment {
  /** Backend receive time of the latest telemetry sample, UTC. */
  receivedAt: string | null;
  /** Sample age the Robot reported; null when the Robot had no usable sample. */
  sampleAgeMs: number | null;
  readings: Record<LiveSensorKey, LiveSensorReading>;
  /** Optional MQ ppm estimates from the Robot; absent on older backends. */
  mq2: LiveGasEstimate | null;
  mq135: LiveGasEstimate | null;
}

export type LiveEnvironmentPhase = 'idle' | 'loading' | 'ready' | 'absent' | 'unauthorized' | 'forbidden' | 'error';

export interface LiveEnvironmentView {
  environment: LiveEnvironment | null;
  phase: LiveEnvironmentPhase;
  /** Backend `source`: DATABASE never carries environment, per the contract. */
  source: RobotStatus['source'] | null;
  connected: boolean;
  /** Ordering fence: the `receivedAt` of the newest payload applied. */
  appliedAt: number;
  /** Tie-break fence when two payloads share a `receivedAt`. */
  appliedEventAt: number;
}

/** Display metadata only. Unit and metric always come from the payload. */
export const SENSOR_DESCRIPTORS: Record<LiveSensorKey, { metric: string; unit: string; vi: string; en: string }> = {
  mq2RawAdc: { metric: 'SMOKE', unit: 'ADC_COUNT', vi: 'Khói & Khí gas', en: 'Smoke (MQ-2)' },
  mq135RawAdc: { metric: 'AIR_QUALITY', unit: 'ADC_COUNT', vi: 'Chất lượng không khí', en: 'Air quality (MQ-135)' },
  temperatureC: { metric: 'TEMPERATURE', unit: 'CELSIUS', vi: 'Nhiệt độ', en: 'Temperature' },
  humidityPct: { metric: 'HUMIDITY', unit: 'PERCENT', vi: 'Độ ẩm', en: 'Humidity' },
};

/** Suffix shown next to the value. ADC counts stay raw; PPM only when Backend/Robot say READY. */
export const UNIT_LABELS: Record<string, string> = {
  ADC_COUNT: 'Chỉ số đo',
  CELSIUS: '°C',
  PERCENT: '%',
  PPM: 'ppm',
};

export const unitLabel = (unit: string, vi = true): string => {
  if (!vi && unit === 'ADC_COUNT') return 'ADC raw';
  return UNIT_LABELS[unit] ?? unit;
};

export type GasCalibrationStatus =
  | 'READY'
  | 'CALIBRATED'
  | 'UNCALIBRATED'
  | 'WARMING_UP'
  | 'INVALID'
  | 'MISSING_HARDWARE_CONFIG'
  | 'INVALID_ADC'
  | 'OUT_OF_RANGE'
  | 'BELOW_RANGE';

export type GasMeasurementStatus = 'READY' | 'BELOW_RANGE' | 'OUT_OF_RANGE' | 'UNAVAILABLE';

export interface LiveGasEstimate {
  gas: string;
  calibrationStatus: GasCalibrationStatus | string;
  measurementStatus: GasMeasurementStatus | string | null;
  ppm: number | null;
  rsOhm: number | null;
  rsOverR0: number | null;
}

const GAS_STATUSES = new Set([
  'READY', 'CALIBRATED', 'UNCALIBRATED', 'WARMING_UP', 'INVALID',
  'MISSING_HARDWARE_CONFIG', 'INVALID_ADC', 'OUT_OF_RANGE', 'BELOW_RANGE',
]);
const MEASUREMENT_STATUSES = new Set(['READY', 'BELOW_RANGE', 'OUT_OF_RANGE', 'UNAVAILABLE']);

export function gasTargetLabel(gas: string | null | undefined, vi: boolean): string | null {
  if (!gas) return null;
  if (gas === 'CO2_EQ') {
    return vi
      ? 'Chất lượng không khí (ước tính tương đối, không phải CO₂ chuyên dụng)'
      : 'CO2_EQ (MQ-135 proxy, not NDIR CO₂ / AQI)';
  }
  if (gas === 'SMOKE') {
    return vi ? 'Khói & Khí gas (ước tính)' : 'SMOKE (MQ-2 datasheet estimate)';
  }
  return gas;
}

const EXTRAPOLATED = new Set(['BELOW_RANGE', 'OUT_OF_RANGE']);

/** True when FE should show the calculated ppm (in-band or extrapolated). */
export function hasDisplayablePpm(estimate: LiveGasEstimate | null): boolean {
  if (!estimate || estimate.ppm === null) return false;
  if (estimate.calibrationStatus === 'READY') return true;
  if (estimate.calibrationStatus !== 'CALIBRATED') return false;
  const m = estimate.measurementStatus;
  return m === null || m === 'READY' || EXTRAPOLATED.has(m);
}

/** @deprecated alias — display uses hasDisplayablePpm; alerts stay in-band on Backend. */
export function hasUsablePpm(estimate: LiveGasEstimate | null): boolean {
  return hasDisplayablePpm(estimate);
}

export function parseGasEstimate(raw: unknown): LiveGasEstimate | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const node = raw as Record<string, unknown>;
  const gas = text(node.gas);
  const status = text(node.calibrationStatus);
  if (!gas || !status || !GAS_STATUSES.has(status)) return null;
  const measurementRaw = text(node.measurementStatus);
  if (measurementRaw && !MEASUREMENT_STATUSES.has(measurementRaw)) return null;
  const ppm = finite(node.ppm);
  const inBand = status === 'READY'
    || (status === 'CALIBRATED' && (measurementRaw === 'READY' || measurementRaw === null));
  const extrapolated = status === 'CALIBRATED' && !!measurementRaw && EXTRAPOLATED.has(measurementRaw);
  if (inBand) {
    if (ppm === null) return null;
  } else if (extrapolated) {
    if (ppm === null) return null;
  } else if (ppm !== null) {
    return null;
  }
  return {
    gas,
    calibrationStatus: status,
    measurementStatus: measurementRaw,
    ppm: inBand || extrapolated ? ppm : null,
    rsOhm: finite(node.rsOhm),
    rsOverR0: finite(node.rsOverR0),
  };
}

/**
 * ppm is the primary display unit continuously when calculable (including extrapolated).
 * ADC raw stays in secondary for debug only.
 */
export function displayGasReading(
  adc: LiveSensorReading,
  estimate: LiveGasEstimate | null,
): { value: number | null; unit: string; secondary: string | null; gas: string | null; estimated: boolean } {
  const adcNote = adc.value !== null ? `ADC ${adc.value}` : null;
  if (hasDisplayablePpm(estimate)) {
    const extrapolated = !!estimate!.measurementStatus && EXTRAPOLATED.has(estimate!.measurementStatus);
    const noteParts = [
      extrapolated
        ? (estimate!.measurementStatus === 'BELOW_RANGE'
          ? 'extrapolated · below datasheet band'
          : 'extrapolated · above datasheet band')
        : null,
      adcNote,
    ].filter(Boolean);
    return {
      value: estimate!.ppm,
      unit: 'PPM',
      secondary: noteParts.length ? noteParts.join(' · ') : null,
      gas: estimate!.gas,
      estimated: true,
    };
  }
  const statusParts = estimate
    ? [estimate.calibrationStatus, estimate.measurementStatus].filter(Boolean)
    : ['UNAVAILABLE'];
  const secondary = [...statusParts, adcNote].filter(Boolean).join(' · ') || null;
  return {
    value: null,
    unit: 'PPM',
    secondary,
    gas: estimate?.gas ?? null,
    estimated: false,
  };
}

export const initialLiveEnvironmentView = (): LiveEnvironmentView => ({
  environment: null, phase: 'idle', source: null, connected: false, appliedAt: 0, appliedEventAt: 0,
});

const SENSOR_STATUSES = new Set<SensorStatus>(['LIVE', 'STALE', 'UNAVAILABLE']);

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const nonNegativeInt = (value: unknown): number | null => {
  const number = finite(value);
  return number !== null && Number.isInteger(number) && number >= 0 ? number : null;
};

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 && value.length <= 64 ? value : null;

/** Unknown or malformed readings are UNAVAILABLE, never a fabricated zero. */
function parseReading(raw: unknown, key: LiveSensorKey): LiveSensorReading {
  const descriptor = SENSOR_DESCRIPTORS[key];
  const fallback: LiveSensorReading = {
    status: 'UNAVAILABLE', value: null, unit: descriptor.unit, metric: descriptor.metric, ageMs: null,
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const node = raw as Record<string, unknown>;
  const declared = text(node.status) as SensorStatus | null;
  const status = declared && SENSOR_STATUSES.has(declared) ? declared : 'UNAVAILABLE';
  const value = finite(node.value);
  const unit = text(node.unit) ?? descriptor.unit;
  const metric = text(node.metric) ?? descriptor.metric;
  // The contract guarantees value === null exactly when UNAVAILABLE; enforce it so a malformed
  // payload cannot render a value under a LIVE badge or a number under UNAVAILABLE.
  if (value === null || status === 'UNAVAILABLE') return { status: 'UNAVAILABLE', value: null, unit, metric, ageMs: null };
  return { status, value, unit, metric, ageMs: nonNegativeInt(node.ageMs) };
}

/**
 * Reads the optional `environment` object out of a robot status or a realtime event's `data`.
 * Returns null when the Backend reported none at all, which the UI shows as "no data yet" rather
 * than as a set of zeroes.
 */
export function parseLiveEnvironment(raw: unknown): LiveEnvironment | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const node = raw as Record<string, unknown>;
  return {
    receivedAt: text(node.receivedAt),
    sampleAgeMs: nonNegativeInt(node.sampleAgeMs),
    readings: {
      mq2RawAdc: parseReading(node.mq2RawAdc, 'mq2RawAdc'),
      mq135RawAdc: parseReading(node.mq135RawAdc, 'mq135RawAdc'),
      temperatureC: parseReading(node.temperatureC, 'temperatureC'),
      humidityPct: parseReading(node.humidityPct, 'humidityPct'),
    },
    mq2: parseGasEstimate(node.mq2),
    mq135: parseGasEstimate(node.mq135),
  };
}

const instant = (value: string | null): number => {
  if (!value) return NaN;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : NaN;
};

/**
 * Re-checks freshness on the browser clock. A reading the Backend called LIVE becomes STALE once
 * the sample is older than the threshold here, so a dashboard with no incoming events — or a closed
 * WebSocket — never keeps a fake LIVE badge. It only ever escalates: the Backend's own STALE or
 * UNAVAILABLE verdict is never relaxed into LIVE.
 */
export function recheckFreshness(
  environment: LiveEnvironment | null,
  now: number,
  thresholdMs = STALE_THRESHOLD_MS,
): LiveEnvironment | null {
  if (!environment) return null;
  const received = instant(environment.receivedAt);
  const held = Number.isFinite(received) ? Math.max(0, now - received) : null;
  const entries = LIVE_SENSOR_KEYS.map(key => {
    const reading = environment.readings[key];
    if (reading.status !== 'LIVE') return [key, reading] as const;
    // Effective age = how long the Backend has held the sample + the age the Robot reported, the
    // same formula the Backend uses. Without a usable receivedAt, trust the Backend's own ageMs.
    const base = reading.ageMs ?? environment.sampleAgeMs ?? 0;
    const effective = held === null ? base : held + (environment.sampleAgeMs ?? 0);
    const ageMs = Math.max(base, Math.round(effective));
    return [key, { ...reading, ageMs, status: ageMs > thresholdMs ? 'STALE' as const : 'LIVE' as const }] as const;
  });
  return {
    ...environment,
    readings: Object.fromEntries(entries) as Record<LiveSensorKey, LiveSensorReading>,
  };
}

/** True when at least one sensor is still genuinely LIVE after the re-check. */
export const hasLiveReading = (environment: LiveEnvironment | null): boolean =>
  !!environment && LIVE_SENSOR_KEYS.some(key => environment.readings[key].status === 'LIVE');

export const EVENT_TYPES = new Set([
  'robot.environment.updated', 'robot.telemetry.updated', 'robot.status.changed', 'robot.position.updated',
]);

/** Realtime events that carry environment for this House/robot, in the envelope the Backend sends. */
export function isEnvironmentEvent(event: RealtimeEvent | undefined | null, houseId: number, robotId: number): boolean {
  return !!event && event.houseId === houseId && event.robotId === robotId && EVENT_TYPES.has(event.eventType)
    && !!event.data && Object.prototype.hasOwnProperty.call(event.data, 'environment');
}

/** Backend ENV-02 alert types. The Backend owns these verdicts; the UI only groups and renders them. */
export const ENVIRONMENT_ALERT_METRICS: Record<string, string> = {
  SMOKE_DETECTED: 'SMOKE',
  AIR_QUALITY_POOR: 'AIR_QUALITY',
  TEMPERATURE_HIGH: 'TEMPERATURE',
  HUMIDITY_HIGH: 'HUMIDITY',
  ENVIRONMENT_SENSOR_OFFLINE: 'SENSOR',
};

export const isEnvironmentAlertType = (type: string | undefined | null): boolean =>
  !!type && Object.prototype.hasOwnProperty.call(ENVIRONMENT_ALERT_METRICS, type);

export interface Applied { view: LiveEnvironmentView; changed: boolean }

/**
 * Applies one payload under an ordering fence. `receivedAt` is the Backend receive time and is
 * monotonic per robot, so an out-of-order or duplicated event is dropped instead of making the
 * cards jump backwards. The event timestamp only breaks ties.
 */
export function applyEnvironment(
  view: LiveEnvironmentView,
  environment: LiveEnvironment | null,
  options: { source?: RobotStatus['source'] | null; eventAt?: string | null; phase?: LiveEnvironmentPhase } = {},
): Applied {
  const receivedAt = instant(environment?.receivedAt ?? null);
  const eventAt = instant(options.eventAt ?? null);
  const at = Number.isFinite(receivedAt) ? receivedAt : 0;
  const tie = Number.isFinite(eventAt) ? eventAt : 0;
  if (view.environment && at > 0 && view.appliedAt > 0 &&
      (at < view.appliedAt || at === view.appliedAt && tie <= view.appliedEventAt)) {
    return { view, changed: false };
  }
  const phase = options.phase ?? (environment ? 'ready' : 'absent');
  return {
    view: {
      ...view,
      environment,
      phase,
      source: options.source ?? view.source,
      appliedAt: at > 0 ? at : view.appliedAt,
      appliedEventAt: at > 0 ? tie : view.appliedEventAt,
    },
    changed: true,
  };
}

/**
 * A REST snapshot passes through the same ordering fence as a realtime event, because both carry the
 * Backend's own `receivedAt`. The snapshot is authoritative about `source` and about clearing an
 * error phase, but never about a sample older than one realtime has already delivered: a slow
 * response that lands after a newer STOMP event must not drag the cards backwards.
 */
export function applySnapshot(
  view: LiveEnvironmentView,
  environment: LiveEnvironment | null,
  source: RobotStatus['source'] | null,
): Applied {
  const settled = { ...view, source: source ?? view.source };
  if (!environment) {
    // "The Backend has never seen environment for this robot." That must not erase newer realtime
    // readings, but it is still the initial fallback before any event has arrived.
    if (view.environment) {
      return view.source === settled.source && view.phase === 'ready'
        ? { view, changed: false }
        : { view: { ...settled, phase: 'ready' }, changed: true };
    }
    return { view: { ...settled, environment: null, phase: 'absent' }, changed: true };
  }
  // A snapshot without a usable receivedAt cannot be ordered, so it never displaces fenced data.
  const at = Date.parse(environment.receivedAt ?? '');
  if (!Number.isFinite(at) && view.appliedAt > 0) return { view, changed: false };
  return applyEnvironment(view, environment, { source, eventAt: null });
}

/**
 * The environment carried by a robot status snapshot. `source: 'DATABASE'` never carries sensor
 * readings, so it resolves to "no live data" rather than to stale numbers from the robot row.
 */
export function environmentFromStatus(status: RobotStatus | null | undefined): LiveEnvironment | null {
  if (!status || status.source === 'DATABASE') return null;
  const parsed = parseLiveEnvironment((status as { environment?: unknown }).environment);
  if (parsed) return parsed;
  // A telemetry-backed status without environment means the Backend has never seen the field.
  return null;
}
