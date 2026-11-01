import { authApi } from './authApi';
import { missionApi } from './missionApi';

export type WorkflowStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED' | string;
export interface WorkflowStep {
  stepId: number; name: string; stepType: string; action: string; description?: string | null; sequenceNo: number;
  timeoutSeconds?: number | null; retryCount?: number | null; retryDelaySeconds?: number | null; status: string;
  staticConfig: Record<string, unknown>; inputContract: Record<string, unknown>; outputMapping: Record<string, unknown>;
}
export interface WorkflowTask {
  taskId: number; name: string; taskType?: string | null; description?: string | null; sequenceNo: number;
  required: boolean; status: string; steps: WorkflowStep[];
}
export interface WorkflowDefinition {
  workflowId: number; houseId: number; workflowKey: string; versionNo: number; previousWorkflowId?: number | null;
  name: string; description?: string | null; workflowType: string; status: WorkflowStatus; template: boolean;
  variableContract: Record<string, unknown>; createdAt: string; updatedAt: string; tasks: WorkflowTask[];
}
export interface ApiPage<T> { items?: T[]; content?: T[]; page?: number; number?: number; size: number; totalElements: number; totalPages: number; }
export interface WorkflowWrite { name: string; description: string; workflowType: string; template: boolean; variableContract: Record<string, unknown>; }
export interface WorkflowTaskWrite { name: string; taskType: string; description: string; required: boolean; status: 'ENABLED' | 'DISABLED'; }
export interface WorkflowStepWrite {
  name: string; stepType: string; action: string; description: string; timeoutSeconds: number | null;
  retryCount: number; retryDelaySeconds: number; status: 'ENABLED' | 'DISABLED';
  staticConfig: Record<string, unknown>; inputContract: Record<string, unknown>; outputMapping: Record<string, unknown>;
}
export interface StepTypeField {
  name: string; type: string; required: boolean; allowedValues: string[];
  minimum?: number | null; maximum?: number | null; maxLength?: number | null;
}
export interface StepTypeAction {
  action: string; owner: string; executable: boolean; description: string; fields: StepTypeField[];
}
export interface StepTypeCatalogItem {
  stepType: string; displayName: string; actions: StepTypeAction[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authApi.authFetch(path, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.message || (body?.fieldErrors ? Object.values(body.fieldErrors).flat().join(', ') : '') || `Yêu cầu thất bại (${response.status}).`;
    throw new Error(message);
  }
  return (body?.data ?? body) as T;
}
const json = (method: string, body?: unknown): RequestInit => ({ method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
const q = (values: Record<string, string | number | undefined>) => { const p = new URLSearchParams(); Object.entries(values).forEach(([k,v]) => { if (v !== undefined) p.set(k, String(v)); }); return p.toString(); };

export const workflowApi = {
  stepTypes: () => request<StepTypeCatalogItem[]>('/api/step-types'),
  stepType: (stepType: string) => request<StepTypeCatalogItem>(`/api/step-types/${encodeURIComponent(stepType)}`),
  list: (houseId: number, page = 0, size = 20, status?: string, workflowType?: string, search?: string) => request<ApiPage<WorkflowDefinition>>(`/api/houses/${houseId}/workflows?${q({ page, size, status, workflowType: workflowType || undefined, search: search?.trim() || undefined })}`),
  get: (houseId: number, id: number) => request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}`),
  create: (houseId: number, body: WorkflowWrite) => request<WorkflowDefinition>(`/api/houses/${houseId}/workflows`, json('POST', body)),
  update: (houseId: number, id: number, body: WorkflowWrite) => request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}`, json('PUT', body)),
  remove: (houseId: number, id: number) => request<{ id: number }>(`/api/houses/${houseId}/workflows/${id}`, json('DELETE')),
  version: (houseId: number, id: number) => request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}/versions`, json('POST')),
  validate: (houseId: number, id: number) => request<{ valid: boolean; issues: Array<{ path: string; code: string; message: string }> }>(`/api/houses/${houseId}/workflows/${id}/validate`, json('POST')),
  lifecycle: (houseId: number, id: number, action: 'activate' | 'deactivate' | 'archive') => request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}/${action}`, json('POST')),
  addTask: (houseId: number, workflowId: number, body: WorkflowTaskWrite) => request<WorkflowTask>(`/api/houses/${houseId}/workflows/${workflowId}/tasks`, json('POST', body)),
  updateTask: (houseId: number, workflowId: number, taskId: number, body: WorkflowTaskWrite) => request<WorkflowTask>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}`, json('PUT', body)),
  deleteTask: (houseId: number, workflowId: number, taskId: number) => request<{ id: number }>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}`, json('DELETE')),
  reorderTasks: (houseId: number, workflowId: number, ids: number[]) => request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/order`, json('PUT', { ids })),
  addStep: (houseId: number, workflowId: number, taskId: number, body: WorkflowStepWrite) => request<WorkflowStep>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}/steps`, json('POST', body)),
  updateStep: (houseId: number, workflowId: number, taskId: number, stepId: number, body: WorkflowStepWrite) => request<WorkflowStep>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}/steps/${stepId}`, json('PUT', body)),
  deleteStep: (houseId: number, workflowId: number, taskId: number, stepId: number) => request<{ id: number }>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}/steps/${stepId}`, json('DELETE')),
  reorderSteps: (houseId: number, workflowId: number, taskId: number, ids: number[]) => request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}/steps/order`, json('PUT', { ids })),
  capabilities: () => request<Record<string, unknown>>('/api/workflow-capabilities'),

  async streamEvents(
    houseId: number,
    signal: AbortSignal,
    onEvent: (event: { id?: string; event?: string; data: string }) => void,
    _lastEventId?: string,
    onOpen?: () => void
  ) {
    const seenIds = new Set<string>();
    onOpen?.();
    while (!signal.aborted) {
      try {
        const [evPage, mPage] = await Promise.all([
          missionApi.listEvents(houseId, 0, 15).catch(() => null),
          missionApi.list(houseId, { page: 0, size: 10 }).catch(() => null),
        ]);
        if (signal.aborted) break;

        const rawEvents = evPage?.content || [];
        for (const ev of rawEvents.slice().reverse()) {
          const eventId = String(ev.eventId || `${ev.occurredAt}-${ev.kind}`);
          if (!seenIds.has(eventId)) {
            seenIds.add(eventId);
            onEvent({
              id: eventId,
              event: ev.kind,
              data: JSON.stringify({
                eventId: ev.eventId,
                kind: ev.kind,
                severity: ev.severity,
                missionId: ev.missionId,
                stepId: ev.stepId,
                details: ev.details,
                occurredAt: ev.occurredAt,
              }),
            });
          }
        }

        const rawMissions = mPage?.content || [];
        for (const m of rawMissions) {
          const mKey = `mission-${m.id}-${m.status}`;
          if (!seenIds.has(mKey)) {
            seenIds.add(mKey);
            onEvent({
              id: mKey,
              event: 'MISSION_STATE_UPDATE',
              data: JSON.stringify({
                missionId: m.id,
                name: m.name,
                status: m.status,
                startedAt: m.startedAt,
                completedAt: m.completedAt,
              }),
            });
          }
        }
      } catch {
        /* poll interval handles failures */
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  },
};
