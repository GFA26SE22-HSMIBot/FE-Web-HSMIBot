import { missionApi, MissionReadError } from '../../services/missionApi';
import type { MissionExecutionView, MissionPage, MissionView } from '../../services/missionApi';

export interface EnvironmentMeasurement {
  temperature: number | null;
  humidity: number | null;
  smoke: number | null;
  air_quality_raw: number | null;
  /** Backend completion time in UTC, not a timestamp from the Arduino. */
  completedAt: string | null;
  missionId: number | null;
  stepId: number | null;
}

export type MeasurementPhase = 'idle' | 'loading' | 'ready' | 'empty' | 'unauthorized' | 'forbidden' | 'incomplete' | 'error';
export interface MeasurementView {
  measurement: EnvironmentMeasurement | null;
  phase: MeasurementPhase;
  refreshing: boolean;
}
export const initialMeasurementView = (): MeasurementView => ({ measurement: null, phase: 'idle', refreshing: false });
export const MAX_MISSIONS = 100;
const PAGE_SIZE = 50;
const MAX_PAGES = 5;
const TERMINAL = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);
const SENSORS = new Set(['SMOKE', 'TEMPERATURE', 'HUMIDITY', 'AIR_QUALITY']);
type Step = MissionExecutionView['steps'][number];
type ReadApi = Pick<typeof missionApi, 'list' | 'execution'>;
type CachedExecution = { fingerprint: string; execution: MissionExecutionView };

export class IncompleteMeasurementSearch extends Error {}

/** Java LocalDateTime from this API is UTC even when serialized without an offset. */
export function utcTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second, fraction = '', offset = 'Z'] = match;
  const calendar = new Date(`${year}-${month}-${day}T00:00:00Z`);
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== `${year}-${month}-${day}` ||
      Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return null;
  const time = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}${fraction.slice(0, 4)}${offset}`);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

export function measurementFreshness(completedAt: string | null, now = Date.now()): 'fresh' | 'stale' | 'unavailable' {
  const normalized = utcTimestamp(completedAt);
  const age = normalized ? now - Date.parse(normalized) : NaN;
  if (!Number.isFinite(age) || age < 0) return 'unavailable';
  return age > 60_000 ? 'stale' : 'fresh';
}

const numeric = (value: unknown, min: number, max: number, integer = false): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value)) ? value : null;

export function measurementFromStep(missionId: number, step: Step): EnvironmentMeasurement | null {
  const completedAt = utcTimestamp(step.completedAt);
  if (step.type !== 'SENSE_AND_DETECT' || step.action !== 'READ_ENVIRONMENT' || step.status !== 'COMPLETED' ||
      !completedAt || !Number.isSafeInteger(step.id) || step.id <= 0 || typeof step.outputData !== 'string') return null;
  try {
    const output = JSON.parse(step.outputData);
    if (!output || typeof output !== 'object' || Array.isArray(output) || output.action !== 'READ_ENVIRONMENT' ||
        !Array.isArray(output.sensors) || !output.sensors.length || output.sensors.length > 4 ||
        output.sensors.some((sensor: unknown) => !SENSORS.has(sensor as string)) ||
        new Set(output.sensors).size !== output.sensors.length || numeric(output.sample_count, 1, 601, true) === null) return null;
    return {
      temperature: numeric(output.temperature, -50, 150), humidity: numeric(output.humidity, 0, 100),
      smoke: numeric(output.smoke, 0, 65535, true), air_quality_raw: numeric(output.air_quality_raw, 0, 65535, true),
      completedAt, missionId, stepId: step.id,
    };
  } catch { return null; }
}

export function newerMeasurement(a: EnvironmentMeasurement | null, b: EnvironmentMeasurement | null): EnvironmentMeasurement | null {
  if (!a) return b;
  if (!b) return a;
  const order = Date.parse(b.completedAt!) - Date.parse(a.completedAt!);
  return order > 0 || order === 0 && b.stepId! > a.stepId! ? b : a;
}

/** Bounded exhaustive search. A partial search never returns a candidate as the latest measurement. */
export async function readLatestMeasurement(houseId: number, robotId: number, api: ReadApi, signal: AbortSignal,
  cache = new Map<number, CachedExecution>()): Promise<EnvironmentMeasurement | null> {
  const missions: MissionView[] = [];
  const ids = new Set<number>();
  let total: number | undefined;
  let pages: number | undefined;
  for (let page = 0; ; page++) {
    signal.throwIfAborted();
    const result: MissionPage<MissionView> = await api.list(houseId, { page, size: PAGE_SIZE, robotId, signal });
    signal.throwIfAborted();
    if (!Array.isArray(result.content) || result.number !== page || !Number.isSafeInteger(result.totalPages) ||
        result.totalPages < 0 || result.totalPages > MAX_PAGES || !Number.isSafeInteger(result.totalElements) ||
        result.totalElements < 0 || result.totalElements > MAX_MISSIONS ||
        result.totalElements > 0 && (result.totalPages === 0 || result.content.length === 0) ||
        total !== undefined && total !== result.totalElements || pages !== undefined && pages !== result.totalPages)
      throw new IncompleteMeasurementSearch();
    total = result.totalElements;
    pages = result.totalPages;
    for (const mission of result.content) {
      if (mission.houseId !== houseId || mission.robotId !== robotId || !Number.isSafeInteger(mission.id) || mission.id <= 0)
        throw new IncompleteMeasurementSearch();
      if (ids.has(mission.id)) throw new IncompleteMeasurementSearch();
      ids.add(mission.id);
      missions.push(mission);
    }
    if (missions.length > MAX_MISSIONS) throw new IncompleteMeasurementSearch();
    if (page + 1 >= pages) break;
  }
  if (missions.length !== total) throw new IncompleteMeasurementSearch();
  for (const id of cache.keys()) if (!ids.has(id)) cache.delete(id);
  let latest: EnvironmentMeasurement | null = null;
  // Two reads at a time; completed terminal executions are reused on subsequent polls.
  for (let offset = 0; offset < missions.length; offset += 2) {
    const results = await Promise.all(missions.slice(offset, offset + 2).map(async mission => {
      signal.throwIfAborted();
      const fingerprint = JSON.stringify([mission.status, mission.completedAt, mission.cancelledAt]);
      const cached = cache.get(mission.id);
      const execution = cached?.fingerprint === fingerprint ? cached.execution : await api.execution(mission.id, signal);
      signal.throwIfAborted();
      if (execution.missionId !== mission.id || !Array.isArray(execution.steps)) throw new IncompleteMeasurementSearch();
      if (TERMINAL.has(mission.status) && execution.status === mission.status) cache.set(mission.id, { fingerprint, execution });
      else cache.delete(mission.id);
      return execution.steps.reduce<EnvironmentMeasurement | null>((best, step) =>
        newerMeasurement(best, measurementFromStep(mission.id, step)), null);
    }));
    for (const measurement of results) latest = newerMeasurement(latest, measurement);
  }
  return latest;
}

/** One House/Robot session: aborts and fences old responses; reads have no execution/alert side effects. */
export class MeasurementSession {
  private cache = new Map<number, CachedExecution>();
  private controller: AbortController | null = null;
  private closed = false;
  private pending: Promise<MeasurementPhase> | null = null;
  private view = initialMeasurementView();

  constructor(private houseId: number, private robotId: number, private onChange: (view: MeasurementView) => void,
    private api: ReadApi = missionApi, private timeoutMs = 20_000) {}

  refresh(): Promise<MeasurementPhase> {
    if (this.closed) return Promise.resolve(this.view.phase);
    if (this.pending) return this.pending;
    this.pending = this.load().finally(() => { this.pending = null; });
    return this.pending;
  }

  private async load(): Promise<MeasurementPhase> {
    const controller = this.controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    this.view = { ...this.view, phase: this.view.measurement ? this.view.phase : 'loading', refreshing: true };
    this.onChange(this.view);
    try {
      const measurement = await readLatestMeasurement(this.houseId, this.robotId, this.api, controller.signal, this.cache);
      if (!this.closed) this.view = { measurement, phase: measurement ? 'ready' : 'empty', refreshing: false };
    } catch (error) {
      if (!this.closed) {
        const phase: MeasurementPhase = error instanceof MissionReadError && error.status === 401 ? 'unauthorized'
          : error instanceof MissionReadError && error.status === 403 ? 'forbidden'
          : error instanceof IncompleteMeasurementSearch ? 'incomplete' : 'error';
        const denied = phase === 'unauthorized' || phase === 'forbidden';
        if (denied) this.cache.clear();
        this.view = { measurement: denied ? null : this.view.measurement, phase, refreshing: false };
      }
    } finally {
      clearTimeout(timer);
      controller.abort(); // Also stop the other read in a failed two-request batch.
      if (this.controller === controller) this.controller = null;
    }
    if (!this.closed) this.onChange(this.view);
    return this.view.phase;
  }

  close() {
    this.closed = true;
    this.controller?.abort();
    this.cache.clear();
  }
}
