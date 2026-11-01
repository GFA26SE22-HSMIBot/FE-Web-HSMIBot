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
  completedAt?: string | null; errorMessage?: string | null; tasks: Array<{ taskRunId: number; workflowTaskId: number; sequenceNo: number; status: string; errorMessage?: string | null; steps: Array<{ stepRunId: number; taskStepId: number; attempt: number; stepType: string; action: string; status: string; startedAt?: string | null; completedAt?: string | null; outputData?: string | null; errorMessage?: string | null }> }>;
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

function mapWorkflowToBinding(w: WorkflowDefinition): WorkflowBinding {
  return {
    bindingId: w.workflowId,
    houseId: w.houseId,
    versionId: w.workflowId,
    workflowId: w.workflowId,
    workflowName: w.name,
    workflowType: w.workflowType,
    versionNo: w.versionNo,
    parameters: w.variableContract || {},
    enabled: w.status === 'ACTIVE',
    memberExecutionEnabled: true,
    revision: w.versionNo || 1,
  };
}

async function mapMissionToRun(missionId: number): Promise<WorkflowRun> {
  const [mission, exec] = await Promise.all([
    missionApi.get(missionId),
    missionApi.execution(missionId).catch(() => null),
  ]);
  const snapshotWf = (exec?.snapshot as any)?.workflow;
  const workflowId = Number(snapshotWf?.workflowId || (exec?.snapshot as any)?.workflowId || 0);
  const stepsByTask = new Map<number, typeof exec extends null ? never : NonNullable<typeof exec>['steps']>();
  for (const s of exec?.steps || []) {
    const list = stepsByTask.get(s.taskId) || [];
    list.push(s);
    stepsByTask.set(s.taskId, list);
  }
  const tasks: WorkflowRun['tasks'] = (exec?.tasks || []).map(t => ({
    taskRunId: t.id,
    workflowTaskId: t.id,
    sequenceNo: t.sequenceNo,
    status: t.status,
    errorMessage: t.errorMessage,
    steps: (stepsByTask.get(t.id) || []).map(s => ({
      stepRunId: s.id,
      taskStepId: s.id,
      attempt: 1,
      stepType: s.type,
      action: s.action,
      status: s.status === 'SUCCESS' ? 'COMPLETED' : s.status,
      startedAt: s.startedAt,
      completedAt: s.completedAt,
      outputData: s.outputData,
      errorMessage: s.errorMessage,
    })),
  }));
  return {
    runId: mission.id,
    workflowId,
    robotId: mission.robotId,
    status: mission.status,
    createdAt: mission.createdAt,
    startedAt: mission.startedAt,
    completedAt: mission.completedAt,
    errorMessage: mission.errorMessage,
    tasks,
  };
}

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

  // Mission-only v2 adapters for Library, Bindings, Runs & Live Events
  async library(houseId: number, page = 0, size = 100): Promise<ApiPage<WorkflowLibraryVersion>> {
    const wfPage = await this.list(houseId, page, size);
    const rows = wfPage.items || wfPage.content || [];
    const items: WorkflowLibraryVersion[] = rows
      .filter(w => w.status === 'ACTIVE' || w.status === 'DRAFT' || w.status === 'INACTIVE')
      .map(w => ({
        definitionId: w.workflowId,
        versionId: w.workflowId,
        versionNo: w.versionNo,
        status: w.status,
        createdAt: w.createdAt,
        definitionDocument: {
          workflow: { name: w.name, workflowType: w.workflowType },
          parameters: {},
          tasks: w.tasks || [],
        },
      }));
    return { items, content: items, page, number: page, size, totalElements: items.length, totalPages: 1 };
  },

  async bindings(houseId: number, page = 0, size = 100): Promise<ApiPage<WorkflowBinding>> {
    const wfPage = await this.list(houseId, page, size);
    const rows = wfPage.items || wfPage.content || [];
    const items = rows
      .filter(w => w.status === 'ACTIVE' || w.status === 'INACTIVE')
      .map(mapWorkflowToBinding);
    return { items, content: items, page, number: page, size, totalElements: items.length, totalPages: 1 };
  },

  async createBinding(houseId: number, body: { versionId: number; parameters: Record<string, unknown>; enabled: boolean; memberExecutionEnabled: boolean; revision: number }): Promise<WorkflowBinding> {
    const wf = await this.get(houseId, body.versionId);
    const updated = wf.status === 'ACTIVE'
      ? wf
      : await this.lifecycle(houseId, body.versionId, 'activate');
    return mapWorkflowToBinding(updated);
  },

  async updateBinding(houseId: number, id: number, body: { versionId: number; parameters: Record<string, unknown>; enabled: boolean; memberExecutionEnabled: boolean; revision: number }): Promise<WorkflowBinding> {
    const updated = await this.lifecycle(houseId, id, body.enabled ? 'activate' : 'deactivate');
    return mapWorkflowToBinding(updated);
  },

  async disableBinding(houseId: number, id: number): Promise<{ disabled: boolean }> {
    await this.lifecycle(houseId, id, 'deactivate');
    return { disabled: true };
  },

  async createRun(workflowId: number, robotId: number, houseId?: number): Promise<WorkflowRun> {
    let resolvedHouseId = houseId;
    let wfName = `Workflow #${workflowId}`;
    let wfType = 'PATROL';
    if (resolvedHouseId) {
      try {
        const wf = await this.get(resolvedHouseId, workflowId);
        wfName = wf.name || wfName;
        wfType = wf.workflowType || wfType;
      } catch {
        /* ignore */
      }
    }
    if (!resolvedHouseId) {
      throw new Error('Vui lòng chọn ngôi nhà trước khi tạo phiên chạy.');
    }
    const created = await missionApi.create(resolvedHouseId, {
      robotId,
      workflowId,
      name: `${wfName} — Run`,
      type: wfType,
      priority: 50,
      triggerType: 'MANUAL',
    });
    return mapMissionToRun(created.id);
  },

  async getRun(runId: number): Promise<WorkflowRun> {
    return mapMissionToRun(runId);
  },

  async runAction(runId: number, action: 'start' | 'cancel' | 'reconcile'): Promise<WorkflowRun> {
    if (action === 'start') {
      await missionApi.start(runId);
    } else {
      await missionApi.cancel(runId, action === 'reconcile' ? 'Reconcile requested from Web' : undefined);
    }
    return mapMissionToRun(runId);
  },

  async runHistory(runId: number, page = 0, size = 20): Promise<ApiPage<Record<string, unknown>>> {
    const [statusHist, execHist] = await Promise.all([
      missionApi.history(runId, page, size),
      missionApi.executionHistory(runId, page, size),
    ]);
    const items: Record<string, unknown>[] = [
      ...statusHist.content.map(h => ({
        historyId: `status-${h.id}`,
        eventType: 'MISSION_STATUS',
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        reason: h.reason,
        occurredAt: h.occurredAt,
      })),
      ...execHist.content.map(e => ({
        historyId: `exec-${e.id}`,
        eventType: e.kind,
        toStatus: e.details,
        occurredAt: e.occurredAt,
      })),
    ];
    return { items, content: items, page, number: page, size, totalElements: items.length, totalPages: 1 };
  },

  robotCapabilities: (robotId: number) => request<{ robotId: number; catalogVersion: string; capabilities: Record<string, string[]>; owners: Record<string, string> }>(`/api/robots/${robotId}/capabilities`),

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
        const events = (evPage?.content || []).slice().reverse();
        for (const ev of events) {
          const key = `ev-${ev.id}`;
          if (!seenIds.has(key)) {
            seenIds.add(key);
            onEvent({
              id: String(ev.id),
              event: ev.eventType || 'MISSION_EVENT',
              data: JSON.stringify({
                eventId: ev.id,
                missionId: ev.missionId,
                stepId: ev.stepId,
                eventType: ev.eventType,
                severity: ev.severity,
                title: ev.title,
                description: ev.description,
                occurredAt: ev.occurredAt,
              }),
            });
          }
        }
        const missions = (mPage?.content || []).slice().reverse();
        for (const m of missions) {
          const key = `m-${m.id}-${m.status}-${m.completedAt || m.startedAt || m.createdAt}`;
          if (!seenIds.has(key)) {
            seenIds.add(key);
            onEvent({
              id: String(m.id),
              event: `MISSION_${m.status}`,
              data: JSON.stringify({
                runId: m.id,
                missionId: m.id,
                robotId: m.robotId,
                name: m.name,
                status: m.status,
                errorMessage: m.errorMessage,
                updatedAt: m.completedAt || m.startedAt || m.createdAt,
              }),
            });
          }
        }
      } catch {
        if (signal.aborted) break;
      }
      await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, 3000);
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
      });
    }
  },
};
