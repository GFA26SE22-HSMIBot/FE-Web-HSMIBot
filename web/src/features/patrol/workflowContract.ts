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
    if (!Number.isFinite(draft.minConfidence) || draft.minConfidence < 0 || draft.minConfidence > 1) throw new Error('Độ tin cậy nhận diện phải nằm trong khoảng từ 0 đến 1.');
    config.minConfidence = draft.minConfidence;
  }
  if (!integerInRange(draft.maxAgeSeconds, 1, 10)) throw new Error('Thời gian giữ kết quả nhận diện phải là số nguyên từ 1 đến 10 giây.');
  if (draft.visionMode === 'PERSON_DETECTION' && draft.evidenceEnabled) {
    if (!integerInRange(draft.evidenceDurationSeconds, 1, 10)) throw new Error('Thời gian ghi hình khi phát hiện người phải từ 1 đến 10 giây.');
    if (!integerInRange(draft.evidenceMaxImages, 1, 3)) throw new Error('Số ảnh chụp tối đa khi phát hiện người phải từ 1 đến 3 ảnh.');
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
  const fieldNames: Record<string, string> = {
    endpointKey: 'Điểm đến',
    dockEndpointKey: 'Điểm đỗ hoặc trạm sạc',
    zoneKey: 'Khu vực tuần tra',
    durationSeconds: 'Thời gian thực hiện',
    sampleIntervalMs: 'Chu kỳ đo cảm biến',
    maxAgeSeconds: 'Thời gian giữ kết quả nhận diện',
    content: 'Lời nói phát qua loa',
    description: 'Mô tả sự kiện',
    message: 'Nội dung cảnh báo',
  };
  const fieldLabel = (key: string) => fieldNames[key] || key;
  const integer = (key: string, min: number, max: number) => {
    if (!integerInRange(Number(c[key]), min, max)) errors.push(`${fieldLabel(key)} phải là số nguyên từ ${min} đến ${max}.`);
  };
  const text = (key: string, max: number) => {
    if (typeof c[key] !== 'string' || !c[key].trim() || c[key].length > max) errors.push(`${fieldLabel(key)} không được để trống và tối đa ${max} ký tự.`);
  };
  if (!EDITABLE_ACTIONS.has(step.action)) errors.push('Thao tác này hiện chưa được hỗ trợ chỉnh sửa.');
  if (!integerInRange(step.timeoutSeconds ?? maxTimeoutSeconds(step.action), 1, maxTimeoutSeconds(step.action))) errors.push('Thời gian tối đa thực hiện bước không hợp lệ.');
  if (step.retryCount !== 0 || step.retryDelaySeconds !== 0) errors.push('Chế độ tự động thử lại bước hiện chưa được hỗ trợ.');
  if (Object.keys(step.inputContract).length || Object.keys(step.outputMapping).length) errors.push('Cấu hình liên kết dữ liệu giữa các bước hiện chưa được hỗ trợ.');
  if (step.action === 'MOVE_TO_POINT' || step.action === 'PATROL_ZONE' || step.action === 'DOCK') {
    text(step.action === 'PATROL_ZONE' ? 'zoneKey' : step.action === 'DOCK' ? 'dockEndpointKey' : 'endpointKey', 255);
    if (typeof c.maxSpeed !== 'number' || !Number.isFinite(c.maxSpeed) || c.maxSpeed <= 0 || c.maxSpeed > 0.2) errors.push('Tốc độ di chuyển tối đa phải lớn hơn 0 và không vượt quá 0,2 m/s.');
  }
  if (step.action === 'PATROL_ZONE' && 'returnToStart' in c && typeof c.returnToStart !== 'boolean') errors.push('Tùy chọn quay về điểm xuất phát không hợp lệ.');
  if (step.action === 'PATROL_ZONE' && 'dwellSeconds' in c && !(Number.isInteger(c.dwellSeconds) && (c.dwellSeconds as number) >= PATROL_DWELL_MIN_SECONDS && (c.dwellSeconds as number) <= PATROL_DWELL_MAX_SECONDS)) errors.push(`Thời gian dừng quan sát tại mỗi điểm phải là số nguyên từ ${PATROL_DWELL_MIN_SECONDS} đến ${PATROL_DWELL_MAX_SECONDS} giây.`);
  if (step.action === 'WAIT') {
    if ('duration_seconds' in c) errors.push('Cấu hình bước chờ không hợp lệ.');
    if (typeof c.durationSeconds !== 'number') errors.push(`Thời gian chờ phải là số nguyên từ ${WAIT_MIN_SECONDS} đến ${WAIT_MAX_SECONDS} giây.`);
    else integer('durationSeconds', WAIT_MIN_SECONDS, WAIT_MAX_SECONDS);
  }
  if (step.action === 'READ_ENVIRONMENT' || step.action === 'PATROL_ZONE') {
    const sensors = c.sensors;
    // PATROL_ZONE may omit sensors: the Backend then logs all four at every stop.
    if (!(step.action === 'PATROL_ZONE' && sensors === undefined) && (!Array.isArray(sensors) || !sensors.length || new Set(sensors).size !== sensors.length || sensors.some(s => !['SMOKE','TEMPERATURE','HUMIDITY','AIR_QUALITY'].includes(s)))) errors.push('Danh sách cảm biến được chọn chưa hợp lệ.');
    if (step.action === 'READ_ENVIRONMENT') { integer('durationSeconds', 1, 60); integer('sampleIntervalMs', 100, 10000); }
    if (step.action === 'PATROL_ZONE' && ('pathPattern' in c || 'coverageRequired' in c)) errors.push('Tuần tra khu vực chạy theo thứ tự các điểm đã đặt trong khu vực.');
  }
  if (step.action === 'ANALYZE_VISION') {
    if (!['PERSON_DETECTION','FACE_DETECTION','FACE_RECOGNITION','MOTION'].includes(String(c.mode))) errors.push('Chế độ quan sát camera chưa hợp lệ.');
    if ('minConfidence' in c && (!detectionMode(String(c.mode)) || typeof c.minConfidence !== 'number' || !Number.isFinite(c.minConfidence) || c.minConfidence < 0 || c.minConfidence > 1)) errors.push('Độ tin cậy chỉ áp dụng cho chế độ phát hiện người hoặc khuôn mặt (từ 0 đến 1).');
    integer('maxAgeSeconds', 1, 10);
  }
  if (step.action === 'CAPTURE_MEDIA') {
    if (!['SNAPSHOT','VIDEO'].includes(String(c.mode))) errors.push('Chế độ ghi hình chỉ hỗ trợ chụp ảnh hoặc quay video.');
    if (c.mode === 'VIDEO') integer('durationSeconds', 1, 15);
  }
  if (step.action === 'PLAY_AUDIO') { if (c.mode !== 'TTS') errors.push('Chế độ phát âm thanh chỉ hỗ trợ đọc văn bản thành giọng nói.'); text('content', 200); }
  if (step.action === 'LOG_EVENT' || step.action === 'PUSH_ALERT') {
    const code = step.action === 'LOG_EVENT' ? 'eventType' : 'alertType';
    const codeLabel = step.action === 'LOG_EVENT' ? 'Mã loại sự kiện' : 'Mã loại cảnh báo';
    if (typeof c[code] !== 'string' || !/^[A-Z][A-Z0-9_]{0,79}$/.test(c[code])) errors.push(`${codeLabel} phải bắt đầu bằng chữ in hoa, chỉ gồm chữ cái không dấu (A–Z), số (0–9) và dấu gạch dưới (_), dài 1–80 ký tự.`);
    if (!['INFO','LOW','MEDIUM','HIGH','WARNING','CRITICAL'].includes(String(c.severity))) errors.push('Mức độ sự kiện hoặc cảnh báo không hợp lệ.');
    text(step.action === 'LOG_EVENT' ? 'description' : 'message', step.action === 'LOG_EVENT' ? 2000 : 1000);
    if (c.title !== undefined && (typeof c.title !== 'string' || !c.title.trim() || c.title.length > 255)) errors.push('Tiêu đề không được để trống và tối đa 255 ký tự.');
  }
  return errors;
}
