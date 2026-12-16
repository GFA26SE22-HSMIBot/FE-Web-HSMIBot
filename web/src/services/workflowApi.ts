import { authApi } from './authApi';
import { missionApi } from './missionApi';
import { pollWorkflowEvents } from './missionEventStream';
import { normalizeStepCatalog } from '../features/patrol/workflowContract';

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
  name: string; description?: string | null; workflowType?: string | null; status: WorkflowStatus; template: boolean;
  variableContract: Record<string, unknown>; createdAt: string; updatedAt: string; tasks: WorkflowTask[];
  /** Map whose Endpoints/Zones the workflow uses; null for legacy/non-navigation workflows. */
  mapId?: number | null;
  mapName?: string | null;
}
export interface ApiPage<T> { items?: T[]; content?: T[]; page?: number; number?: number; size: number; totalElements: number; totalPages: number; }
export interface WorkflowWrite { name: string; description: string; workflowType?: string; template: boolean; variableContract: Record<string, unknown>; mapId?: number | null; }
export interface WorkflowTaskWrite { name: string; taskType: string; description: string; required: boolean; status: 'ENABLED' | 'DISABLED'; }
export interface WorkflowStepWrite {
  name: string; stepType: string; action: string; description: string; timeoutSeconds: number | null;
  retryCount: number; retryDelaySeconds: number; status: 'ENABLED' | 'DISABLED';
  staticConfig: Record<string, unknown>; inputContract: Record<string, unknown>; outputMapping: Record<string, unknown>;
}
export interface CompositeTaskWrite {
  name: string; taskType?: string; description?: string; required?: boolean; status?: 'ENABLED' | 'DISABLED';
  steps: WorkflowStepWrite[];
}
export interface WorkflowCompositeWrite {
  name: string; description?: string; workflowType?: string; template?: boolean; activateNow?: boolean;
  variableContract?: Record<string, unknown>; tasks?: CompositeTaskWrite[]; steps?: WorkflowStepWrite[];
  /** Map the NAVIGATE steps resolve on; the Backend defaults to the Active Map when omitted. */
  mapId?: number | null;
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

let cachedStepTypes: StepTypeCatalogItem[] | null = null;
let stepTypesPromise: Promise<StepTypeCatalogItem[]> | null = null;
let cachedCapabilities: Record<string, unknown> | null = null;
let capabilitiesPromise: Promise<Record<string, unknown>> | null = null;

const ACTIVE_WORKFLOWS_TTL_MS = 45_000;
const WORKFLOW_DETAIL_TTL_MS = 300_000;
const WORKFLOW_DETAIL_CACHE_MAX = 100;

const activeWorkflowsCache = new Map<number, { items: WorkflowDefinition[]; fetchedAt: number }>();
const activeWorkflowsInFlight = new Map<number, Promise<WorkflowDefinition[]>>();
const workflowDetailCache = new Map<string, { data: WorkflowDefinition; fetchedAt: number }>();
const workflowDetailInFlight = new Map<string, Promise<WorkflowDefinition | null>>();

function detailKey(houseId: number, workflowId: number): string {
  return `${houseId}:${workflowId}`;
}

export function clearAllWorkflowCaches(): void {
  activeWorkflowsCache.clear();
  activeWorkflowsInFlight.clear();
  workflowDetailCache.clear();
  workflowDetailInFlight.clear();
}

if (typeof window !== 'undefined') {
  window.addEventListener('hsmibot:session-expired', () => {
    clearAllWorkflowCaches();
  });
}

export function getCachedActiveWorkflows(houseId: number, allowStale = true): WorkflowDefinition[] | null {
  if (!houseId) return null;
  const cached = activeWorkflowsCache.get(houseId);
  if (!cached) return null;
  if (!allowStale && Date.now() - cached.fetchedAt >= ACTIVE_WORKFLOWS_TTL_MS) return null;
  return cached.items;
}

export function setCachedActiveWorkflows(houseId: number, items: WorkflowDefinition[]): void {
  if (!houseId) return;
  activeWorkflowsCache.set(houseId, { items, fetchedAt: Date.now() });
}

export function getCachedWorkflowDetail(houseId: number, workflowId: number): WorkflowDefinition | null {
  if (!houseId || !workflowId) return null;
  const key = detailKey(houseId, workflowId);
  const existing = workflowDetailCache.get(key);
  if (!existing) return null;
  if (Date.now() - existing.fetchedAt >= WORKFLOW_DETAIL_TTL_MS) {
    workflowDetailCache.delete(key);
    return null;
  }
  workflowDetailCache.delete(key);
  workflowDetailCache.set(key, existing);
  return existing.data;
}

export function setCachedWorkflowDetail(houseId: number, detail: WorkflowDefinition): void {
  if (!houseId || !detail?.workflowId) return;
  const key = detailKey(houseId, detail.workflowId);
  if (!workflowDetailCache.has(key) && workflowDetailCache.size >= WORKFLOW_DETAIL_CACHE_MAX) {
    const oldestKey = workflowDetailCache.keys().next().value;
    if (oldestKey !== undefined) {
      workflowDetailCache.delete(oldestKey);
    }
  } else if (workflowDetailCache.has(key)) {
    workflowDetailCache.delete(key);
  }
  workflowDetailCache.set(key, { data: detail, fetchedAt: Date.now() });
}

export function invalidateWorkflowCache(houseId?: number, workflowId?: number): void {
  if (typeof houseId !== 'number') {
    clearAllWorkflowCaches();
    return;
  }
  activeWorkflowsCache.delete(houseId);
  if (typeof workflowId === 'number') {
    workflowDetailCache.delete(detailKey(houseId, workflowId));
    return;
  }
  const prefix = `${houseId}:`;
  for (const key of workflowDetailCache.keys()) {
    if (key.startsWith(prefix)) workflowDetailCache.delete(key);
  }
}

export async function prefetchWorkflowDetail(
  houseId: number,
  workflowId: number
): Promise<WorkflowDefinition | null> {
  if (!houseId || !workflowId || typeof workflowApi.get !== 'function') return null;
  const cached = getCachedWorkflowDetail(houseId, workflowId);
  if (cached) return cached;

  const key = detailKey(houseId, workflowId);
  const inflight = workflowDetailInFlight.get(key);
  if (inflight) return inflight;

  const task = workflowApi
    .get(houseId, workflowId)
    .then((detail) => {
      if (detail) {
        setCachedWorkflowDetail(houseId, detail);
      }
      return detail ?? null;
    })
    .catch(() => null)
    .finally(() => {
      if (workflowDetailInFlight.get(key) === task) {
        workflowDetailInFlight.delete(key);
      }
    });

  workflowDetailInFlight.set(key, task);
  return task;
}

export async function prefetchTopWorkflowDetails(
  houseId: number,
  workflows: WorkflowDefinition[],
  limit = 6
): Promise<void> {
  if (!houseId || !Array.isArray(workflows) || workflows.length === 0 || limit <= 0) return;
  const targets = workflows.filter((w) => w?.workflowId).slice(0, limit);
  const batchSize = 2;
  for (let i = 0; i < targets.length; i += batchSize) {
    const batch = targets.slice(i, i + batchSize);
    await Promise.allSettled(
      batch.map((w) => prefetchWorkflowDetail(houseId, w.workflowId))
    );
  }
}

export async function prefetchActiveWorkflows(houseId: number, force = false): Promise<WorkflowDefinition[]> {
  if (!houseId || typeof workflowApi.list !== 'function') return [];
  if (!force) {
    const existing = activeWorkflowsCache.get(houseId);
    if (existing && Date.now() - existing.fetchedAt < ACTIVE_WORKFLOWS_TTL_MS) {
      void prefetchTopWorkflowDetails(houseId, existing.items, 6);
      return existing.items;
    }
  }
  const inflight = activeWorkflowsInFlight.get(houseId);
  if (inflight) return inflight;

  const task = workflowApi
    .list(houseId, 0, 100, 'ACTIVE')
    .then((page) => {
      const items = page?.items || page?.content || [];
      setCachedActiveWorkflows(houseId, items);
      void prefetchTopWorkflowDetails(houseId, items, 6);
      return items;
    })
    .catch(() => getCachedActiveWorkflows(houseId) ?? [])
    .finally(() => {
      if (activeWorkflowsInFlight.get(houseId) === task) {
        activeWorkflowsInFlight.delete(houseId);
      }
    });

  activeWorkflowsInFlight.set(houseId, task);
  return task;
}

export const workflowApi = {
  stepTypes: async () => {
    if (cachedStepTypes) return cachedStepTypes;
    if (!stepTypesPromise) {
      stepTypesPromise = request<StepTypeCatalogItem[]>('/api/step-types')
        .then(res => {
          cachedStepTypes = normalizeStepCatalog(res);
          return cachedStepTypes;
        })
        .finally(() => { stepTypesPromise = null; });
    }
    return stepTypesPromise;
  },
  stepType: async (stepType: string) => {
    if (cachedStepTypes) {
      const found = cachedStepTypes.find(s => s.stepType === stepType);
      if (found && found.actions && found.actions.length > 0) return found;
    }
    return normalizeStepCatalog([await request<StepTypeCatalogItem>(`/api/step-types/${encodeURIComponent(stepType)}`)])[0];
  },
  list: (houseId: number, page = 0, size = 20, status?: string, workflowType?: string, search?: string) => request<ApiPage<WorkflowDefinition>>(`/api/houses/${houseId}/workflows?${q({ page, size, status, search: search?.trim() || undefined })}`),
  get: async (houseId: number, id: number) => {
    const wf = await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}`);
    setCachedWorkflowDetail(houseId, wf);
    return wf;
  },
  create: async (houseId: number, body: WorkflowWrite) => {
    const res = await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows`, json('POST', body));
    invalidateWorkflowCache(houseId, res?.workflowId);
    if (res?.workflowId) setCachedWorkflowDetail(houseId, res);
    return res;
  },
  createComposite: async (houseId: number, body: WorkflowCompositeWrite): Promise<WorkflowDefinition> => {
    try {
      const wf = await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/composite`, json('POST', body));
      invalidateWorkflowCache(houseId, wf?.workflowId);
      if (wf?.workflowId) setCachedWorkflowDetail(houseId, wf);
      return wf;
    } catch (err: unknown) {
      console.warn('Backend composite endpoint not available (or 403/404), falling back to sequential API:', err);
      const wf = await workflowApi.create(houseId, {
        name: body.name,
        description: body.description || '',
        workflowType: body.workflowType,
        template: body.template ?? false,
        variableContract: body.variableContract ?? {},
        ...(body.mapId != null ? { mapId: body.mapId } : {}),
      });

      const taskList: CompositeTaskWrite[] = (body.tasks && body.tasks.length > 0)
        ? body.tasks
        : [{
            name: 'Lộ trình thực hiện',
            taskType: 'SEQUENCE',
            description: '',
            required: true,
            status: 'ENABLED',
            steps: body.steps || []
          }];

      for (let tIdx = 0; tIdx < taskList.length; tIdx++) {
        const tw = taskList[tIdx];
        const task = await workflowApi.addTask(houseId, wf.workflowId, {
          name: tw.name || `Công việc ${tIdx + 1}`,
          taskType: tw.taskType || 'SEQUENCE',
          description: tw.description || '',
          required: tw.required ?? true,
          status: tw.status || 'ENABLED',
        });

        if (tw.steps && tw.steps.length > 0) {
          for (let sIdx = 0; sIdx < tw.steps.length; sIdx++) {
            const sw = tw.steps[sIdx];
            await workflowApi.addStep(houseId, wf.workflowId, task.taskId, sw);
          }
        }
      }

      if (body.activateNow) {
        try {
          await workflowApi.lifecycle(houseId, wf.workflowId, 'activate');
        } catch (actErr) {
          console.warn('Could not auto-activate workflow:', actErr);
        }
      }

      const createdWf = await workflowApi.get(houseId, wf.workflowId);
      invalidateWorkflowCache(houseId);
      setCachedWorkflowDetail(houseId, createdWf);
      return createdWf;
    }
  },
  updateComposite: async (houseId: number, id: number, body: WorkflowCompositeWrite): Promise<WorkflowDefinition> => {
    try {
      const wf = await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}/composite`, json('PUT', body));
      invalidateWorkflowCache(houseId, id);
      if (wf?.workflowId) setCachedWorkflowDetail(houseId, wf);
      return wf;
    } catch (err: unknown) {
      console.warn('Backend composite update endpoint not available (or 403/404), falling back to sequential API:', err);
      await workflowApi.update(houseId, id, {
        name: body.name,
        description: body.description || '',
        workflowType: body.workflowType,
        template: body.template ?? false,
        variableContract: body.variableContract ?? {},
        ...(body.mapId != null ? { mapId: body.mapId } : {}),
      });

      try {
        const existing = await workflowApi.get(houseId, id);
        if (existing.tasks && existing.tasks.length > 0) {
          for (const t of existing.tasks) {
            await workflowApi.deleteTask(houseId, id, t.taskId);
          }
        }
      } catch (delErr) {
        console.warn('Could not reset existing tasks:', delErr);
      }

      const taskList: CompositeTaskWrite[] = (body.tasks && body.tasks.length > 0)
        ? body.tasks
        : [{
            name: 'Lộ trình thực hiện',
            taskType: 'SEQUENCE',
            description: '',
            required: true,
            status: 'ENABLED',
            steps: body.steps || []
          }];

      for (let tIdx = 0; tIdx < taskList.length; tIdx++) {
        const tw = taskList[tIdx];
        const task = await workflowApi.addTask(houseId, id, {
          name: tw.name || `Công việc ${tIdx + 1}`,
          taskType: tw.taskType || 'SEQUENCE',
          description: tw.description || '',
          required: tw.required ?? true,
          status: tw.status || 'ENABLED',
        });

        if (tw.steps && tw.steps.length > 0) {
          for (let sIdx = 0; sIdx < tw.steps.length; sIdx++) {
            const sw = tw.steps[sIdx];
            await workflowApi.addStep(houseId, id, task.taskId, sw);
          }
        }
      }

      if (body.activateNow) {
        try {
          await workflowApi.lifecycle(houseId, id, 'activate');
        } catch (actErr) {
          console.warn('Could not auto-activate workflow:', actErr);
        }
      }

      const updatedWf = await workflowApi.get(houseId, id);
      invalidateWorkflowCache(houseId);
      setCachedWorkflowDetail(houseId, updatedWf);
      return updatedWf;
    }
  },
  update: async (houseId: number, id: number, body: WorkflowWrite) => {
    const res = await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}`, json('PUT', body));
    invalidateWorkflowCache(houseId, id);
    if (res?.workflowId) setCachedWorkflowDetail(houseId, res);
    return res;
  },
  remove: async (houseId: number, id: number) => {
    const res = await request<{ id: number }>(`/api/houses/${houseId}/workflows/${id}`, json('DELETE'));
    invalidateWorkflowCache(houseId, id);
    return res;
  },
  version: async (houseId: number, id: number) => {
    const res = await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}/versions`, json('POST'));
    invalidateWorkflowCache(houseId);
    return res;
  },
  validate: (houseId: number, id: number) => request<{ valid: boolean; issues: Array<{ path: string; code: string; message: string }> }>(`/api/houses/${houseId}/workflows/${id}/validate`, json('POST')),
  lifecycle: async (houseId: number, id: number, action: 'activate' | 'deactivate' | 'archive') => {
    const res = await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}/${action}`, json('POST'));
    invalidateWorkflowCache(houseId, id);
    if (res?.workflowId) setCachedWorkflowDetail(houseId, res);
    return res;
  },
  addTask: async (houseId: number, workflowId: number, body: WorkflowTaskWrite) => {
    const res = await request<WorkflowTask>(`/api/houses/${houseId}/workflows/${workflowId}/tasks`, json('POST', body));
    invalidateWorkflowCache(houseId, workflowId);
    return res;
  },
  updateTask: async (houseId: number, workflowId: number, taskId: number, body: WorkflowTaskWrite) => {
    const res = await request<WorkflowTask>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}`, json('PUT', body));
    invalidateWorkflowCache(houseId, workflowId);
    return res;
  },
  deleteTask: async (houseId: number, workflowId: number, taskId: number) => {
    const res = await request<{ id: number }>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}`, json('DELETE'));
    invalidateWorkflowCache(houseId, workflowId);
    return res;
  },
  reorderTasks: async (houseId: number, workflowId: number, ids: number[]) => {
    const res = await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/order`, json('PUT', { ids }));
    invalidateWorkflowCache(houseId, workflowId);
    if (res?.workflowId) setCachedWorkflowDetail(houseId, res);
    return res;
  },
  addStep: async (houseId: number, workflowId: number, taskId: number, body: WorkflowStepWrite) => {
    const res = await request<WorkflowStep>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}/steps`, json('POST', body));
    invalidateWorkflowCache(houseId, workflowId);
    return res;
  },
  updateStep: async (houseId: number, workflowId: number, taskId: number, stepId: number, body: WorkflowStepWrite) => {
    const res = await request<WorkflowStep>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}/steps/${stepId}`, json('PUT', body));
    invalidateWorkflowCache(houseId, workflowId);
    return res;
  },
  deleteStep: async (houseId: number, workflowId: number, taskId: number, stepId: number) => {
    const res = await request<{ id: number }>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}/steps/${stepId}`, json('DELETE'));
    invalidateWorkflowCache(houseId, workflowId);
    return res;
  },
  reorderSteps: async (houseId: number, workflowId: number, taskId: number, ids: number[]) => {
    const res = await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${workflowId}/tasks/${taskId}/steps/order`, json('PUT', { ids }));
    invalidateWorkflowCache(houseId, workflowId);
    if (res?.workflowId) setCachedWorkflowDetail(houseId, res);
    return res;
  },
  capabilities: async () => {
    if (cachedCapabilities) return cachedCapabilities;
    if (!capabilitiesPromise) {
      capabilitiesPromise = request<Record<string, unknown>>('/api/workflow-capabilities')
        .then(res => {
          cachedCapabilities = res;
          return cachedCapabilities;
        })
        .finally(() => { capabilitiesPromise = null; });
    }
    return capabilitiesPromise;
  },

  async streamEvents(
    houseId: number,
    signal: AbortSignal,
    onEvent: (event: { id?: string; event?: string; data: string }) => void,
    lastEventId?: string,
    onOpen?: () => void
  ) {
    return pollWorkflowEvents({ signal, onEvent, lastEventId, onOpen,
      read: async () => {
        const [events, missions] = await Promise.all([
          missionApi.listEvents(houseId, 0, 30, undefined, undefined, undefined, signal),
          missionApi.list(houseId, { page: 0, size: 30, signal }),
        ]);
        return [events.content, missions.content];
      },
    });
  },
};
