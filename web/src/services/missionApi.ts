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
  type: string;
  priority: number;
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
  type: string;
  priority?: number;
  triggerType?: string;
  targetX?: number | null;
  targetY?: number | null;
  /** Active house workflow. Backend copies this definition into the mission snapshot. */
  workflowId: number;
}

export interface CreateMissionEventRequest {
  idempotencyKey: string; eventType: string; severity?: string; source?: string; title?: string; description?: string;
  positionX?: number | null; positionY?: number | null; zoneId?: number | null; occurredAt: string; eventData?: string;
}

const errorMessage = async (response: Response, fallback: string): Promise<string> => {
  const body = await response.json().catch(() => null);
  if (body?.fieldErrors) {
    const fieldErrors = Object.values(body.fieldErrors).flat().filter(Boolean).join(', ');
    if (fieldErrors) return fieldErrors;
  }
  return body?.message || fallback;
};

const pageQuery = (page: number, size: number, sort = 'createdAt,desc') => {
  const query = new URLSearchParams({ page: String(page), size: String(size), sort });
  return query.toString();
};

export const missionApi = {
  async list(houseId: number, options: { page?: number; size?: number; status?: string; search?: string; robotId?: number } = {}): Promise<MissionPage<MissionView>> {
    const page = options.page ?? 0;
    const size = options.size ?? 20;
    const query = new URLSearchParams(pageQuery(page, size));
    if (options.status) query.set('status', options.status);
    if (options.search?.trim()) query.set('search', options.search.trim());
    if (options.robotId !== undefined) query.set('robotId', String(options.robotId));
    const response = await authApi.authFetch(`/api/houses/${houseId}/missions?${query.toString()}`);
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải danh sách nhiệm vụ.'));
    return response.json() as Promise<MissionPage<MissionView>>;
  },

  async listRobots(houseId: number): Promise<HouseRobotSummary[]> {
    const response = await authApi.authFetch(`/api/houses/${houseId}/robots`);
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải danh sách robot của nhà.'));
    const body = await response.json();
    return (body?.data ?? []) as HouseRobotSummary[];
  },

  async get(missionId: number): Promise<MissionView> {
    const response = await authApi.authFetch(`/api/missions/${missionId}`);
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải nhiệm vụ.'));
    const body = await response.json();
    return body.data as MissionView;
  },

  async create(houseId: number, data: CreateMissionRequest): Promise<MissionView> {
    const response = await authApi.authFetch(`/api/houses/${houseId}/missions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': `web-${crypto.randomUUID()}` },
      body: JSON.stringify(data),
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

  async listEvents(houseId: number, page = 0, size = 30, eventType?: string, severity?: string, missionId?: number): Promise<MissionPage<MissionEventView>> {
    const query = new URLSearchParams(pageQuery(page, size, 'occurredAt,desc'));
    if (eventType?.trim()) query.set('eventType', eventType.trim());
    if (severity?.trim()) query.set('severity', severity.trim());
    if (missionId !== undefined) query.set('missionId', String(missionId));
    const response = await authApi.authFetch(`/api/houses/${houseId}/mission-events?${query.toString()}`);
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải sự kiện nhiệm vụ.'));
    return response.json() as Promise<MissionPage<MissionEventView>>;
  },

  async history(missionId: number, page = 0, size = 30): Promise<MissionPage<MissionStatusHistoryView>> {
    const response = await authApi.authFetch(`/api/missions/${missionId}/history?${pageQuery(page, size, 'occurredAt,desc')}`);
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải lịch sử trạng thái.'));
    return response.json() as Promise<MissionPage<MissionStatusHistoryView>>;
  },

  async execution(missionId: number): Promise<MissionExecutionView> {
    const response = await authApi.authFetch(`/api/missions/${missionId}/execution`);
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải tiến trình thực thi.'));
    const body = await response.json();
    return body.data as MissionExecutionView;
  },

  async executionHistory(missionId: number, page = 0, size = 30): Promise<MissionPage<MissionExecutionHistoryView>> {
    const response = await authApi.authFetch(`/api/missions/${missionId}/execution/history?${pageQuery(page, size, 'id,asc')}`);
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải nhật ký thực thi.'));
    return response.json() as Promise<MissionPage<MissionExecutionHistoryView>>;
  },

  async listBindings(houseId: number, page = 0, size = 100): Promise<MissionPage<MissionBindingView>> {
    const response = await authApi.authFetch(`/api/houses/${houseId}/workflow-bindings?page=${page}&size=${size}`);
    if (!response.ok) throw new Error(await errorMessage(response, 'Không thể tải các kịch bản được phép chạy.'));
    const body = await response.json();
    return body.data as MissionPage<MissionBindingView>;
  },
};
