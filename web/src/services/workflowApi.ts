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
  get: (houseId: number, id: number) => request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}`),
  create: (houseId: number, body: WorkflowWrite) => request<WorkflowDefinition>(`/api/houses/${houseId}/workflows`, json('POST', body)),
  createComposite: async (houseId: number, body: WorkflowCompositeWrite): Promise<WorkflowDefinition> => {
    try {
      return await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/composite`, json('POST', body));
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

      return await workflowApi.get(houseId, wf.workflowId);
    }
  },
  updateComposite: async (houseId: number, id: number, body: WorkflowCompositeWrite): Promise<WorkflowDefinition> => {
    try {
      return await request<WorkflowDefinition>(`/api/houses/${houseId}/workflows/${id}/composite`, json('PUT', body));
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

      return await workflowApi.get(houseId, id);
    }
  },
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
