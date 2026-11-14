import type { WorkflowDefinition, WorkflowStep, WorkflowStepWrite, StepTypeCatalogItem } from '../../services/workflowApi';

/** Frontend editors only expose the actions whose input forms they implement. Backend remains authoritative. */
export const EDITABLE_ACTIONS = new Set(['MOVE_TO_POINT', 'PATROL_ZONE', 'DOCK', 'WAIT', 'CHECK_IF', 'READ_ENVIRONMENT', 'ANALYZE_VISION', 'PLAY_AUDIO', 'CAPTURE_MEDIA', 'LOG_EVENT', 'PUSH_ALERT']);
export const TERMINAL_MISSIONS = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);
export const detectionMode = (mode: string) => mode === 'PERSON_DETECTION' || mode === 'FACE_DETECTION';
export const integerInRange = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;

export interface VisionDraft {
  visionMode: string; minConfidence: number; maxAgeSeconds: number;
  evidenceEnabled: boolean; evidenceDurationSeconds: number; evidenceMaxImages: number;
  originalStaticConfig?: Record<string, unknown>;
}

export function visionConfig(draft: VisionDraft): Record<string, unknown> {
  const config: Record<string, unknown> = { ...draft.originalStaticConfig, schemaVersion: 1, mode: draft.visionMode, maxAgeSeconds: draft.maxAgeSeconds };
  delete config.minConfidence;
  delete config.min_confidence;
  delete config.max_age_seconds;
  delete config.onDetect;
  if (detectionMode(draft.visionMode)) {
    if (!Number.isFinite(draft.minConfidence) || draft.minConfidence < 0 || draft.minConfidence > 1) throw new Error('minConfidence: 0..1');
    config.minConfidence = draft.minConfidence;
  }
  if (!integerInRange(draft.maxAgeSeconds, 1, 10)) throw new Error('maxAgeSeconds: 1..10');
  if (draft.visionMode === 'PERSON_DETECTION' && draft.evidenceEnabled) {
    if (!integerInRange(draft.evidenceDurationSeconds, 1, 10)) throw new Error('onDetect.durationSeconds: 1..10');
    if (!integerInRange(draft.evidenceMaxImages, 1, 3)) throw new Error('onDetect.maxImages: 1..3');
    config.onDetect = {
      ...(draft.originalStaticConfig?.onDetect as Record<string, unknown> | undefined),
      captureEvidence: true, captureMode: 'BEST_SHOT', upload: true,
      durationSeconds: draft.evidenceDurationSeconds, maxImages: draft.evidenceMaxImages,
    };
  }
  return config;
}

/** Reconcile legacy catalog field names with the current public Workflow staticConfig. Never widen runtime limits. */
export function normalizeStepCatalog(catalog: StepTypeCatalogItem[]): StepTypeCatalogItem[] {
  const aliases: Record<string, string> = { endpoint_id: 'endpointKey', dock_endpoint_id: 'dockEndpointKey', zone_id: 'zoneKey', max_speed: 'maxSpeed', path_pattern: 'pathPattern', coverage_required: 'coverageRequired', duration_seconds: 'durationSeconds' };
  return catalog.map(type => ({ ...type, actions: type.actions.map(action => ({ ...action,
    fields: action.fields.map(field => ({ ...field, name: aliases[field.name] || field.name,
      ...(field.name === 'max_speed' || field.name === 'maxSpeed' ? { maximum: Math.min(field.maximum ?? 0.2, 0.2) } : {}),
    })),
  })) }));
}

export function enabledSteps(workflow: WorkflowDefinition): WorkflowStep[] {
  return workflow.tasks.filter(task => task.status === 'ENABLED').sort((a,b) => a.sequenceNo-b.sequenceNo)
    .flatMap(task => task.steps.filter(step => step.status === 'ENABLED').sort((a,b) => a.sequenceNo-b.sequenceNo));
}

/** Camera quick capture can only run reviewed workflows containing exactly one capture, with no motion or other effects. */
export function captureOnlyMode(workflow: WorkflowDefinition): 'SNAPSHOT' | 'VIDEO' | null {
  if (workflow.status !== 'ACTIVE') return null;
  const steps = enabledSteps(workflow);
  if (steps.length !== 1 || steps[0].action !== 'CAPTURE_MEDIA' || steps[0].stepType !== 'EXECUTE_ACTION') return null;
  const mode = steps[0].staticConfig.mode;
  return mode === 'SNAPSHOT' || mode === 'VIDEO' ? mode : null;
}

/** MOVE_TO_POINT timeout is the Nav2 execution deadline of one goal; PATROL_ZONE timeout bounds each leg. */
export const MOVE_TO_POINT_MAX_TIMEOUT_SECONDS = 600;
export const MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS = 600;
export const PATROL_ZONE_MAX_TIMEOUT_SECONDS = 120;
/** WAIT holds position for a whole number of seconds; Backend and Robot both refuse values outside 1..3600. */
export const WAIT_MIN_SECONDS = 1;
export const WAIT_MAX_SECONDS = 3600;
export const WAIT_DEFAULT_SECONDS = 5;
/** PATROL_ZONE dwellSeconds: how long the Robot stops at each Endpoint to watch for a person (1..30). */
export const PATROL_DWELL_MIN_SECONDS = 1;
export const PATROL_DWELL_MAX_SECONDS = 30;
export const PATROL_DWELL_DEFAULT_SECONDS = 5;
/** DOCK targets an Endpoint of one of these types; arrival is reported, charging is never claimed. */
export const DOCK_ENDPOINT_TYPES = new Set(['CHARGER', 'PARK']);
export type WaitUnit = 'SECONDS' | 'MINUTES';

export function waitSeconds(value: number, unit: WaitUnit): number {
  return unit === 'MINUTES' ? value * 60 : value;
}

/** Shows whole minutes when the duration is an exact multiple of 60 s, seconds otherwise. */
export function waitDisplay(seconds: number): { value: number; unit: WaitUnit } {
  return seconds >= 60 && seconds % 60 === 0 ? { value: seconds / 60, unit: 'MINUTES' } : { value: seconds, unit: 'SECONDS' };
}

export function maxTimeoutSeconds(action: string): number {
  if (action === 'MOVE_TO_POINT' || action === 'DOCK') return MOVE_TO_POINT_MAX_TIMEOUT_SECONDS;
  if (action === 'PATROL_ZONE') return PATROL_ZONE_MAX_TIMEOUT_SECONDS;
  return action === 'ANALYZE_VISION' ? 30 : 86400;
}

export function waitStepWrite(seconds = WAIT_DEFAULT_SECONDS, name = `Chờ ${seconds} giây`): WorkflowStepWrite {
  return stepWrite('WAIT', 'CONDITION', name, { durationSeconds: seconds }, 10);
}

export function stepWrite(action: string, stepType: string, name: string, config: Record<string, unknown>, timeoutSeconds = 30): WorkflowStepWrite {
  return { name, stepType, action, description: '', timeoutSeconds, retryCount: 0, retryDelaySeconds: 0, status: 'ENABLED',
    staticConfig: { schemaVersion: 1, ...config }, inputContract: {}, outputMapping: {} };
}

export function validateStepWrite(step: WorkflowStepWrite): string[] {
  const errors: string[] = [], c = step.staticConfig;
  const integer = (key: string, min: number, max: number) => { if (!integerInRange(Number(c[key]), min, max)) errors.push(`${key}: ${min}..${max} (integer)`); };
  const text = (key: string, max: number) => { if (typeof c[key] !== 'string' || !c[key].trim() || c[key].length > max) errors.push(`${key}: 1..${max}`); };
  if (!EDITABLE_ACTIONS.has(step.action)) errors.push('Action chưa được editor hỗ trợ / Unsupported action');
  if (!integerInRange(step.timeoutSeconds ?? maxTimeoutSeconds(step.action), 1, maxTimeoutSeconds(step.action))) errors.push('timeoutSeconds không hợp lệ / Invalid timeout');
  if (step.retryCount !== 0 || step.retryDelaySeconds !== 0) errors.push('Automatic step retry is unavailable');
  if (Object.keys(step.inputContract).length || Object.keys(step.outputMapping).length) errors.push('Input/output mapping is unavailable');
  if (step.action === 'MOVE_TO_POINT' || step.action === 'PATROL_ZONE' || step.action === 'DOCK') {
    text(step.action === 'PATROL_ZONE' ? 'zoneKey' : step.action === 'DOCK' ? 'dockEndpointKey' : 'endpointKey', 255);
    if (typeof c.maxSpeed !== 'number' || !Number.isFinite(c.maxSpeed) || c.maxSpeed <= 0 || c.maxSpeed > 0.2) errors.push('maxSpeed: >0..0.2 m/s');
  }
  if (step.action === 'PATROL_ZONE' && 'returnToStart' in c && typeof c.returnToStart !== 'boolean') errors.push('returnToStart: true / false');
  if (step.action === 'PATROL_ZONE' && 'dwellSeconds' in c && !(Number.isInteger(c.dwellSeconds) && (c.dwellSeconds as number) >= PATROL_DWELL_MIN_SECONDS && (c.dwellSeconds as number) <= PATROL_DWELL_MAX_SECONDS)) errors.push(`dwellSeconds: ${PATROL_DWELL_MIN_SECONDS}..${PATROL_DWELL_MAX_SECONDS}`);
  if (step.action === 'WAIT') {
    if ('duration_seconds' in c) errors.push('WAIT: durationSeconds only');
    if (typeof c.durationSeconds !== 'number') errors.push(`durationSeconds: ${WAIT_MIN_SECONDS}..${WAIT_MAX_SECONDS} (integer)`);
    else integer('durationSeconds', WAIT_MIN_SECONDS, WAIT_MAX_SECONDS);
  }
  if (step.action === 'READ_ENVIRONMENT' || step.action === 'PATROL_ZONE') {
    const sensors = c.sensors;
    // PATROL_ZONE may omit sensors: the Backend then logs all four at every stop.
    if (!(step.action === 'PATROL_ZONE' && sensors === undefined) && (!Array.isArray(sensors) || !sensors.length || new Set(sensors).size !== sensors.length || sensors.some(s => !['SMOKE','TEMPERATURE','HUMIDITY','AIR_QUALITY'].includes(s)))) errors.push('sensors không hợp lệ / Invalid sensors');
    if (step.action === 'READ_ENVIRONMENT') { integer('durationSeconds', 1, 60); integer('sampleIntervalMs', 100, 10000); }
    if (step.action === 'PATROL_ZONE' && ('pathPattern' in c || 'coverageRequired' in c)) errors.push('PATROL_ZONE uses ordered Zone endpoints, not path patterns');
  }
  if (step.action === 'ANALYZE_VISION') {
    if (!['PERSON_DETECTION','FACE_DETECTION','FACE_RECOGNITION','MOTION'].includes(String(c.mode))) errors.push('Invalid vision mode');
    if ('minConfidence' in c && (!detectionMode(String(c.mode)) || typeof c.minConfidence !== 'number' || !Number.isFinite(c.minConfidence) || c.minConfidence < 0 || c.minConfidence > 1)) errors.push('minConfidence chỉ dùng cho detection / Detection modes only');
    integer('maxAgeSeconds', 1, 10);
  }
  if (step.action === 'CAPTURE_MEDIA') {
    if (!['SNAPSHOT','VIDEO'].includes(String(c.mode))) errors.push('mode: SNAPSHOT / VIDEO');
    if (c.mode === 'VIDEO') integer('durationSeconds', 1, 15);
  }
  if (step.action === 'PLAY_AUDIO') { if (c.mode !== 'TTS') errors.push('mode: TTS'); text('content', 200); }
  if (step.action === 'LOG_EVENT' || step.action === 'PUSH_ALERT') {
    const code = step.action === 'LOG_EVENT' ? 'eventType' : 'alertType';
    if (typeof c[code] !== 'string' || !/^[A-Z][A-Z0-9_]{0,79}$/.test(c[code])) errors.push(`${code}: A-Z, 0-9, _; 1..80`);
    if (!['INFO','LOW','MEDIUM','HIGH','WARNING','CRITICAL'].includes(String(c.severity))) errors.push('Invalid severity');
    text(step.action === 'LOG_EVENT' ? 'description' : 'message', step.action === 'LOG_EVENT' ? 2000 : 1000);
    if (c.title !== undefined && (typeof c.title !== 'string' || !c.title.trim() || c.title.length > 255)) errors.push('title: 1..255');
  }
  return errors;
}
