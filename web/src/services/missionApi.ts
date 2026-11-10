const robotsMemoryCache = new Map<number, { data: HouseRobotSummary[]; timestamp: number }>();

import { authApi } from './authApi';

export type MissionStatus =
  | 'QUEUED'
  | 'RUNNING'
  | 'PAUSED'
  | 'CANCEL_REQUESTED'
  | 'RECONCILING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface MissionView {
  id: number;
  houseId: number;
  robotId: number;
  name: string;
  type?: string | null;
  priority?: number | null;
  status: MissionStatus;
  triggerType: string;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  errorMessage?: string | null;
}

export interface MissionEventView {
  id: number;
  missionId: number;
  stepId?: number | null;
  eventType: string;
  severity?: string | null;
  source?: string | null;
  title?: string | null;
  description?: string | null;
  positionX?: number | null;
  positionY?: number | null;
  zoneId?: number | null;
  occurredAt: string;
  idempotencyKey: string;
}

export interface MissionStatusHistoryView {
  id: number;
  missionId: number;
  fromStatus?: string | null;
  toStatus: string;
  reason?: string | null;
  source?: string | null;
  changedByAccountId?: number | null;
  occurredAt: string;
  createdAt: string;
}

export interface MissionPage<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first?: boolean;
  last?: boolean;
  empty?: boolean;
}

export interface HouseRobotSummary {
  robotId: number;
  houseId: number;
  robotName?: string | null;
  serialNumber?: string | null;
  model?: string | null;
  status?: string | null;
  batteryLevel?: number | null;
  currentMapId?: number | null;
  currentZoneId?: number | null;
  lastSeenAt?: string | null;
}

export interface MissionBindingView {
  bindingId: number;
  houseId: number;
  versionId: number;
  workflowId: number;
  workflowName?: string | null;
  workflowType?: string | null;
  versionNo?: number | null;
  parameters: Record<string, unknown>;
  enabled: boolean;
  memberExecutionEnabled: boolean;
  revision: number;
}

export interface MissionExecutionView {
  missionId: number;
  runId?: string | null;
  status: MissionStatus;
  snapshot?: Record<string, unknown> | null;
  tasks: Array<{
    id: number;
    name: string;
    sequenceNo: number;
    status: string;
    inputData?: string | null;
    outputData?: string | null;
    errorMessage?: string | null;
  }>;
  steps: Array<{
    id: number;
    taskId: number;
    sequenceNo: number;
    type: string;
    action: string;
    status: string;
    inputData?: string | null;
    outputData?: string | null;
    errorMessage?: string | null;
    startedAt?: string | null;
    completedAt?: string | null;
  }>;
  dispatches: Array<{
    dispatchId: string;
    stepId: number;
    status: string;
    deadline?: string | null;
    completedAt?: string | null;
  }>;
}

export interface MissionExecutionHistoryView {
  id: number;
  missionId: number;
  missionStepId?: number | null;
  kind: string;
  details: string;
  occurredAt: string;
}

export interface CreateMissionRequest {
  robotId: number;
  name: string;
  type?: string;
  priority?: number;
  triggerType?: string;
  targetX?: number | null;
  targetY?: number | null;
  /** Active house workflow. Backend copies this definition into the mission snapshot. */
  workflowId: number;
  bindingId?: number;
}

export interface CreateMissionEventRequest {
  idempotencyKey: string; eventType: string; severity?: string; source?: string; title?: string; description?: string;
  positionX?: number | null; positionY?: number | null; zoneId?: number | null; occurredAt: string; eventData?: string;
}

const MISSION_ERROR_MESSAGES: Record<string, string> = {
  ROBOT_MAP_UNAVAILABLE: 'Robot chưa nạp bản đồ hoặc bản đồ chưa sẵn sàng.',
  ROBOT_CONFIGURATION_NOT_APPLIED: 'Robot chưa áp dụng cấu hình được yêu cầu. Vui lòng kiểm tra trạng thái cấu hình của Robot.',
  WORKFLOW_ACTION_NOT_EXECUTABLE: 'Quy trình chứa thao tác chưa được hỗ trợ thực thi trên Robot (chỉ hỗ trợ: MOVE_TO_POINT, WAIT, CHECK_IF, READ_ENVIRONMENT, ANALYZE_VISION, PLAY_AUDIO TTS, LOG_EVENT, PUSH_ALERT).',
  WORKFLOW_ACTION_RETIRED: 'Thao tác chụp ảnh/video (CAPTURE_MEDIA) trong quy trình đã ngưng hoạt động. Vui lòng chuyển sang dùng tính năng Chụp ảnh độc lập trên Robot.',
  WORKFLOW_NOT_ACTIVE: 'Quy trình chưa được kích hoạt (ACTIVE). Vui lòng kích hoạt quy trình trước khi tạo nhiệm vụ.',
  CONFIG_SYNC_IN_PROGRESS: 'Robot đang trong tiến trình áp dụng cấu hình (Syncing). Vui lòng đợi trong giây lát và thử lại.',
  NAVIGATION_DISABLED: 'Quyền điều khiển điều hướng của Robot đang bị tắt hoặc hết hạn cấp quyền.',
  ROBOT_EXECUTION_UNAVAILABLE: 'Không thể kết nối đến Robot qua kênh điều khiển MQTT.',
  WORKFLOW_ENDPOINT_NOT_FOUND: 'Không tìm thấy Endpoint ACTIVE trên bản đồ của nhà. Hãy kiểm tra endpointKey trong Workflow.',
  MAP_MISMATCH: 'Bản đồ trên Robot không khớp với bản đồ nhiệm vụ. Vui lòng kiểm tra lại cấu hình.',
  MISSION_PAUSE_UNSUPPORTED: 'Tính năng tạm dừng/tiếp tục nhiệm vụ hiện chưa được hỗ trợ trên Robot runtime v2.',
  MISSION_QUEUE_BLOCKED: 'Nhiệm vụ này đang trong hàng đợi và chưa tới lượt chạy. Vui lòng đợi nhiệm vụ trước hoàn thành.',
  ROBOT_BUSY: 'Robot đang thực thi một nhiệm vụ khác. Nhiệm vụ mới sẽ được xếp vào hàng đợi.'
};

const errorMessage = async (response: Response, fallback: string): Promise<string> => {
  const body = await response.json().catch(() => null);
  if (body?.fieldErrors) {
    const fieldErrors = Object.values(body.fieldErrors).flat().filter(Boolean).join(', ');
    if (fieldErrors) return fieldErrors;
  }
  const code = body?.code;
  if (code && MISSION_ERROR_MESSAGES[code]) {
    return MISSION_ERROR_MESSAGES[code];
  }
  return body?.message || fallback;
};

const pageQuery = (page: number, size: number, sort = 'createdAt,desc') => {
  const query = new URLSearchParams({ page: String(page), size: String(size), sort });
  return query.toString();
};

/** Read status is preserved so Dashboard can distinguish denied history from an empty history. */
export class MissionReadError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = 'MissionReadError';
  }
}

export const missionApi = {
  async list(houseId: number, options: { page?: number; size?: number; status?: string; search?: string; robotId?: number; signal?: AbortSignal } = {}): Promise<MissionPage<MissionView>> {
    const page = options.page ?? 0;
    const size = options.size ?? 20;
    const query = new URLSearchParams(pageQuery(page, size));
    if (options.status) query.set('status', options.status);
    if (options.search?.trim()) query.set('search', options.search.trim());
    if (options.robotId !== undefined) query.set('robotId', String(options.robotId));
    const response = await authApi.authFetch(`/api/houses/${houseId}/missions?${query.toString()}`, { signal: options.signal });
    if (!response.ok) throw new MissionReadError(await errorMessage(response, 'Không thể tải danh sách nhiệm vụ.'), response.status);
    return response.json() as Promise<MissionPage<MissionView>>;
  },

    async listRobots(houseId: number, bypassCache = false): Promise<HouseRobotSummary[]> {
    if (!bypassCache) {
      const cached = robotsMemoryCache.get(houseId);
      if (cached && Date.now() - cached.timestamp < 30_000) {
        return cached.data;
      }
    }
    const response = await authApi.authFetch(`/api/houses/${houseId}/robots`);
    if (response.status === 404 || response.status === 403) return [];
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải danh sách robot của nhà.'));
    const body = await response.json();
    const result = (body?.data ?? []) as HouseRobotSummary[];
    robotsMemoryCache.set(houseId, { data: result, timestamp: Date.now() });
    return result;
  },

  async get(missionId: number): Promise<MissionView> {
    const response = await authApi.authFetch(`/api/missions/${missionId}`);
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải nhiệm vụ.'));
    const body = await response.json();
    return body.data as MissionView;
  },

  async create(houseId: number, data: CreateMissionRequest, idempotencyKey = `web-${crypto.randomUUID()}`): Promise<MissionView> {
    const payload: Record<string, unknown> = {
      robotId: data.robotId,
      name: data.name,
      triggerType: data.triggerType,
      workflowId: data.workflowId ?? data.bindingId,
    };
    if (data.type !== undefined) payload.type = data.type;
    if (data.priority !== undefined) payload.priority = data.priority;
    const response = await authApi.authFetch(`/api/houses/${houseId}/missions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tạo nhiệm vụ.'));
    const body = await response.json();
    return body.data as MissionView;
  },

  async start(missionId: number): Promise<MissionView> {
    const response = await authApi.authFetch(`/api/missions/${missionId}/start`, { method: 'POST' });
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể bắt đầu nhiệm vụ.'));
    const body = await response.json();
    return body.data as MissionView;
  },

  async pause(missionId: number): Promise<MissionView> {
    const response = await authApi.authFetch(`/api/missions/${missionId}/pause`, { method: 'POST' });
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tạm dừng nhiệm vụ.'));
    const body = await response.json(); return body.data as MissionView;
  },

  async resume(missionId: number): Promise<MissionView> {
    const response = await authApi.authFetch(`/api/missions/${missionId}/resume`, { method: 'POST' });
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tiếp tục nhiệm vụ.'));
    const body = await response.json(); return body.data as MissionView;
  },

  async cancel(missionId: number, reason?: string): Promise<MissionView> {
    const query = reason?.trim() ? `?reason=${encodeURIComponent(reason.trim())}` : '';
    const response = await authApi.authFetch(`/api/missions/${missionId}/cancel${query}`, { method: 'POST' });
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể hủy nhiệm vụ.'));
    const body = await response.json();
    return body.data as MissionView;
  },

  async appendEvent(missionId: number, data: CreateMissionEventRequest): Promise<MissionEventView> {
    const response = await authApi.authFetch(`/api/missions/${missionId}/events`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể ghi sự kiện nhiệm vụ.'));
    const body = await response.json(); return body.data as MissionEventView;
  },

  async listEvents(houseId: number, page = 0, size = 30, eventType?: string, severity?: string, missionId?: number, signal?: AbortSignal): Promise<MissionPage<MissionEventView>> {
    const query = new URLSearchParams(pageQuery(page, size, 'occurredAt,desc'));
    if (eventType?.trim()) query.set('eventType', eventType.trim());
    if (severity?.trim()) query.set('severity', severity.trim());
    if (missionId !== undefined) query.set('missionId', String(missionId));
    const response = await authApi.authFetch(`/api/houses/${houseId}/mission-events?${query.toString()}`, { signal });
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải sự kiện nhiệm vụ.'));
    return response.json() as Promise<MissionPage<MissionEventView>>;
  },

  async history(missionId: number, page = 0, size = 30): Promise<MissionPage<MissionStatusHistoryView>> {
    try {
      const m = await this.get(missionId);
      const items: MissionStatusHistoryView[] = [];
      let seq = 1;
      if (m.createdAt) {
        items.push({
          id: seq++,
          missionId,
          fromStatus: null,
          toStatus: 'QUEUED',
          reason: `Khởi tạo nhiệm vụ (${m.triggerType || 'MANUAL'})`,
          source: 'SYSTEM',
          occurredAt: m.createdAt,
          createdAt: m.createdAt,
        });
      }
      if (m.startedAt) {
        items.push({
          id: seq++,
          missionId,
          fromStatus: 'QUEUED',
          toStatus: 'RUNNING',
          reason: 'Bắt đầu điều phối thực thi tuần tự',
          source: 'EXECUTOR',
          occurredAt: m.startedAt,
          createdAt: m.startedAt,
        });
      }
      if (m.completedAt && (m.status === 'COMPLETED' || m.status === 'FAILED')) {
        items.push({
          id: seq++,
          missionId,
          fromStatus: 'RUNNING',
          toStatus: m.status,
          reason: m.errorMessage || (m.status === 'COMPLETED' ? 'Hoàn thành toàn bộ bước' : 'Thực thi thất bại'),
          source: 'EXECUTOR',
          occurredAt: m.completedAt,
          createdAt: m.completedAt,
        });
      }
      if (m.cancelledAt || m.status === 'CANCELLED' || m.status === 'CANCEL_REQUESTED') {
        items.push({
          id: seq++,
          missionId,
          fromStatus: m.startedAt ? 'RUNNING' : 'QUEUED',
          toStatus: m.status,
          reason: m.errorMessage || 'Yêu cầu hủy nhiệm vụ',
          source: 'USER',
          occurredAt: m.cancelledAt || m.completedAt || m.createdAt,
          createdAt: m.cancelledAt || m.completedAt || m.createdAt,
        });
      }
      items.reverse();
      return { content: items, totalElements: items.length, totalPages: 1, size, number: page, empty: items.length === 0 };
    } catch {
      return { content: [], totalElements: 0, totalPages: 0, size, number: page, empty: true };
    }
  },

  async execution(missionId: number, signal?: AbortSignal): Promise<MissionExecutionView> {
    const response = await authApi.authFetch(`/api/missions/${missionId}/execution`, { signal });
    if (!response.ok) throw new MissionReadError(await errorMessage(response, 'Không thể tải tiến trình thực thi.'), response.status);
    const body = await response.json();
    return body.data as MissionExecutionView;
  },

  async executionHistory(missionId: number, page = 0, size = 30): Promise<MissionPage<MissionExecutionHistoryView>> {
    try {
      const exec = await this.execution(missionId);
      const items: MissionExecutionHistoryView[] = [];
      let seq = 1;
      for (const step of exec.steps || []) {
        if (step.startedAt) {
          items.push({
            id: seq++,
            missionId,
            missionStepId: step.id,
            kind: `STEP_${step.status}`,
            details: `${step.type}/${step.action}${step.errorMessage ? ` — ${step.errorMessage}` : step.outputData ? ` — ${step.outputData}` : ''}`,
            occurredAt: step.completedAt || step.startedAt,
          });
        }
      }
      for (const d of exec.dispatches || []) {
        items.push({
          id: seq++,
          missionId,
          missionStepId: d.stepId,
          kind: `MQTT_DISPATCH_${d.status}`,
          details: `commandId=${d.dispatchId}`,
          occurredAt: d.completedAt || d.deadline || new Date().toISOString(),
        });
      }
      return { content: items, totalElements: items.length, totalPages: 1, size, number: page, empty: items.length === 0 };
    } catch {
      return { content: [], totalElements: 0, totalPages: 0, size, number: page, empty: true };
    }
  },

  async listBindings(houseId: number, page = 0, size = 100): Promise<MissionPage<MissionBindingView>> {
    const wfRes = await authApi.authFetch(`/api/houses/${houseId}/workflows?page=${page}&size=${size}&status=ACTIVE`);
    if (!wfRes.ok) {
      throw new Error(await errorMessage(wfRes, 'Không thể tải danh sách quy trình đang hoạt động.'));
    }
    const wfBody = await wfRes.json().catch(() => null);
    const wfPage = wfBody?.data ?? wfBody;
    const wfItems: Array<any> = wfPage?.items || wfPage?.content || [];
    const mapped: MissionBindingView[] = wfItems.map((w) => ({
      bindingId: w.workflowId,
      houseId: w.houseId ?? houseId,
      versionId: w.workflowId,
      workflowId: w.workflowId,
      workflowName: w.name,
      workflowType: w.workflowType,
      versionNo: w.versionNo ?? 1,
      parameters: {},
      enabled: w.status === 'ACTIVE',
      memberExecutionEnabled: true,
      revision: w.versionNo ?? 1,
    }));
    return {
      content: mapped,
      totalElements: mapped.length,
      totalPages: mapped.length > 0 ? 1 : 0,
      size,
      number: page,
      empty: mapped.length === 0,
    };
  },
};
