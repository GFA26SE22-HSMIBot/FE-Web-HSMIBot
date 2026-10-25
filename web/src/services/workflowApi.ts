import { authApi } from './authApi';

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
export interface WorkflowLibraryVersion {
  definitionId: number; versionId: number; versionNo: number; status: string; createdAt: string;
  definitionDocument: { workflow?: { name?: string; workflowType?: string }; parameters?: Record<string, string>; tasks?: unknown[] };
}
export interface WorkflowBinding {
  bindingId: number; houseId: number; versionId: number; workflowId: number;
  workflowName?: string | null; workflowType?: string | null; versionNo?: number | null;
  parameters: Record<string, unknown>;
  enabled: boolean; memberExecutionEnabled: boolean; revision: number; [key: string]: unknown;
}
export interface WorkflowRun {
  runId: number; workflowId: number; robotId: number; status: string; createdAt?: string; startedAt?: string | null;
  completedAt?: string | null; errorMessage?: string | null; tasks: Array<{ taskRunId: number; workflowTaskId: number; sequenceNo: number; status: string; errorMessage?: string | null; steps: Array<{ stepRunId: number; taskStepId: number; attempt: number; stepType: string; action: string; status: string; startedAt?: string | null; completedAt?: string | null; errorMessage?: string | null }> }>;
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
  library: (houseId: number, page = 0, size = 20) => request<ApiPage<WorkflowLibraryVersion>>(`/api/workflow-library?${q({ houseId, page, size })}`),
  bindings: (houseId: number, page = 0, size = 100) => request<ApiPage<WorkflowBinding>>(`/api/houses/${houseId}/workflow-bindings?${q({ page, size })}`),
  createBinding: (houseId: number, body: { versionId: number; parameters: Record<string, unknown>; enabled: boolean; memberExecutionEnabled: boolean; revision: number }) => request<WorkflowBinding>(`/api/houses/${houseId}/workflow-bindings`, json('POST', body)),
  updateBinding: (houseId: number, id: number, body: { versionId: number; parameters: Record<string, unknown>; enabled: boolean; memberExecutionEnabled: boolean; revision: number }) => request<WorkflowBinding>(`/api/houses/${houseId}/workflow-bindings/${id}`, json('PUT', body)),
  disableBinding: (houseId: number, id: number) => request<{ disabled: boolean }>(`/api/houses/${houseId}/workflow-bindings/${id}/disable`, json('POST')),
  createRun: (workflowId: number, robotId: number) => request<WorkflowRun>(`/api/workflows/${workflowId}/runs`, json('POST', { robotId })),
  getRun: (runId: number) => request<WorkflowRun>(`/api/workflow-runs/${runId}`),
  runAction: (runId: number, action: 'start' | 'cancel' | 'reconcile') => request<WorkflowRun>(`/api/workflow-runs/${runId}/${action}`, json('POST')),
  runHistory: (runId: number, page = 0, size = 20) => request<ApiPage<Record<string, unknown>>>(`/api/workflow-runs/${runId}/history?${q({ page, size, sort: 'occurredAt,desc' })}`),
  robotCapabilities: (robotId: number) => request<{ robotId: number; catalogVersion: string; capabilities: Record<string, string[]>; owners: Record<string, string> }>(`/api/robots/${robotId}/capabilities`),
  async streamEvents(houseId: number, signal: AbortSignal, onEvent: (event: { id?: string; event?: string; data: string }) => void, lastEventId?: string, onOpen?: () => void) {
    const headers: Record<string, string> = { Accept: 'text/event-stream' };
    if (lastEventId) headers['Last-Event-ID'] = lastEventId;
    const response = await authApi.authFetch(`/api/houses/${houseId}/workflow-events`, { headers, signal });
    if (!response.ok || !response.body) throw new Error('Không thể kết nối luồng sự kiện Workflow.');
    onOpen?.();
    const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
    while (true) {
      const { value, done } = await reader.read(); if (done) break; buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let boundary; while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const chunk = buffer.slice(0, boundary); buffer = buffer.slice(boundary + 2); const event: { id?: string; event?: string; data: string } = { data: '' };
        chunk.split('\n').forEach(line => { if (line.startsWith('id:')) event.id = line.slice(3).trim(); else if (line.startsWith('event:')) event.event = line.slice(6).trim(); else if (line.startsWith('data:')) event.data += (event.data ? '\n' : '') + line.slice(5).trimStart(); });
        if (event.data) onEvent(event);
      }
    }
  },
};
