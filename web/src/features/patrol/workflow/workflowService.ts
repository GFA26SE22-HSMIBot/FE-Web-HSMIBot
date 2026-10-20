import { 
  WorkflowDefinition, 
  WorkflowStepItem, 
  CreateWorkflowPayload, 
  MissionInstance, 
  MissionStepProgress 
} from './workflowTypes';
import { INITIAL_WORKFLOWS, INITIAL_ACTIVE_MISSION, MISSION_HISTORY } from './initialData';

const WORKFLOWS_STORAGE_KEY = 'hsmibot_otto_fleet_workflows_v6_minivilla';
const MISSIONS_STORAGE_KEY = 'hsmibot_otto_fleet_missions_v6_minivilla';

export class WorkflowService {
  /**
   * Predefined default workflow IDs supplied by the system.
   * These are ALWAYS DEFAULT and cannot be deleted.
   */
  private static readonly DEFAULT_WORKFLOW_IDS = [
    'wf_mini_villa_patrol',
    'wf_fire_security',
    'wf_guest_welcome',
    'wf_night_patrol'
  ];

  /**
   * Simulates GET /api/workflows
   * Returns all workflows (DEFAULT + CUSTOM) dynamically.
   * Reconciles data to guarantee system default workflows always have latest landscape steps.
   */
  static async getWorkflows(): Promise<WorkflowDefinition[]> {
    // Purge outdated vertical local storage caches
    try {
      localStorage.removeItem('hsmibot_otto_fleet_workflows');
      localStorage.removeItem('hsmibot_otto_fleet_workflows_v2');
      localStorage.removeItem('hsmibot_otto_fleet_workflows_v3');
      localStorage.removeItem('hsmibot_otto_fleet_workflows_v5_landscape');
    } catch {
      // ignore
    }

    try {
      const stored = localStorage.getItem(WORKFLOWS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Reconcile types and steps: ensure system default workflows have the latest landscape coordinates
          const reconciled: WorkflowDefinition[] = parsed.map(w => {
            const systemDefault = INITIAL_WORKFLOWS.find(init => init.id === w.id);
            if (systemDefault && this.DEFAULT_WORKFLOW_IDS.includes(w.id)) {
              return { 
                ...systemDefault,
                type: 'DEFAULT' as const 
              };
            }
            // Workflows starting with wf_custom_ or user created are CUSTOM
            return {
              ...w,
              type: 'CUSTOM' as const
            };
          });

          // Ensure all default workflows exist in the list
          const missingDefaults = INITIAL_WORKFLOWS.filter(
            initWf => !reconciled.some(rw => rw.id === initWf.id)
          );
          const fullList = [...reconciled, ...missingDefaults];
          
          localStorage.setItem(WORKFLOWS_STORAGE_KEY, JSON.stringify(fullList));
          return fullList;
        }
      }
    } catch (e) {
      console.warn('Could not read workflows from localStorage, using initial dataset', e);
    }

    // Save initial dataset if not present
    localStorage.setItem(WORKFLOWS_STORAGE_KEY, JSON.stringify(INITIAL_WORKFLOWS));
    return INITIAL_WORKFLOWS;
  }

  /**
   * Simulates GET /api/workflows/:id
   */
  static async getWorkflowById(id: string): Promise<WorkflowDefinition | null> {
    const list = await this.getWorkflows();
    return list.find(w => w.id === id) || null;
  }

  /**
   * Simulates POST /api/workflows
   * Creates a brand new Custom Workflow.
   */
  static async createWorkflow(payload: CreateWorkflowPayload): Promise<WorkflowDefinition> {
    const list = await this.getWorkflows();
    const newId = `wf_custom_${Date.now()}`;

    const newWf: WorkflowDefinition = {
      id: newId,
      name: payload.name?.trim() || 'Kịch Bản Tùy Chỉnh Mới',
      description: payload.description?.trim() || 'Kịch bản tùy chỉnh do người vận hành tạo',
      type: 'CUSTOM',
      status: 'DRAFT',
      trigger: payload.trigger || 'manual',
      schedule: payload.schedule?.trim() || 'Manual / On-demand',
      steps: payload.steps || [],
      updatedAt: 'Vừa tạo'
    };

    const updatedList = [newWf, ...list];
    localStorage.setItem(WORKFLOWS_STORAGE_KEY, JSON.stringify(updatedList));
    return newWf;
  }

  /**
   * Simulates PUT /api/workflows/:id
   * Allows editing both DEFAULT and CUSTOM workflows.
   */
  static async updateWorkflow(
    id: string, 
    updates: Partial<WorkflowDefinition>
  ): Promise<WorkflowDefinition> {
    const list = await this.getWorkflows();
    const index = list.findIndex(w => w.id === id);
    if (index === -1) {
      throw new Error(`Workflow with ID ${id} not found.`);
    }

    const current = list[index];
    // Preserve DEFAULT type if it's a system default workflow
    const isSystemDefault = this.DEFAULT_WORKFLOW_IDS.includes(id);

    const updated: WorkflowDefinition = {
      ...current,
      ...updates,
      type: isSystemDefault ? 'DEFAULT' : (updates.type || current.type),
      updatedAt: 'Vừa cập nhật'
    };

    list[index] = updated;
    localStorage.setItem(WORKFLOWS_STORAGE_KEY, JSON.stringify(list));
    return updated;
  }

  /**
   * Simulates POST /api/workflows/:id/duplicate
   * Duplicates any workflow (Default or Custom) into a new CUSTOM workflow in DRAFT status.
   */
  static async duplicateWorkflow(id: string): Promise<WorkflowDefinition> {
    const list = await this.getWorkflows();
    const source = list.find(w => w.id === id);
    if (!source) {
      throw new Error(`Workflow with ID ${id} not found.`);
    }

    const newId = `wf_custom_${Date.now()}`;
    const duplicatedWf: WorkflowDefinition = {
      ...source,
      id: newId,
      name: `${source.name} (Custom)`,
      description: `Bản sao tùy biến từ kịch bản "${source.name}"`,
      type: 'CUSTOM', // Always CUSTOM when duplicated!
      status: 'DRAFT',
      steps: source.steps.map((st, idx) => ({
        ...st,
        id: `st_${newId}_${idx + 1}`
      })),
      updatedAt: 'Vừa nhân bản'
    };

    const updatedList = [duplicatedWf, ...list];
    localStorage.setItem(WORKFLOWS_STORAGE_KEY, JSON.stringify(updatedList));
    return duplicatedWf;
  }

  /**
   * Simulates DELETE /api/workflows/:id
   * Enforces that DEFAULT workflows CANNOT be deleted.
   */
  static async deleteWorkflow(id: string): Promise<void> {
    const list = await this.getWorkflows();
    const target = list.find(w => w.id === id);
    if (!target) {
      throw new Error(`Workflow ${id} not found.`);
    }

    if (target.type === 'DEFAULT' || this.DEFAULT_WORKFLOW_IDS.includes(id)) {
      throw new Error('Không thể xóa Workflow mặc định của hệ thống (System Default). Vui lòng nhân bản để tùy chỉnh.');
    }

    const filtered = list.filter(w => w.id !== id);
    localStorage.setItem(WORKFLOWS_STORAGE_KEY, JSON.stringify(filtered));
  }

  /**
   * Simulates POST /api/missions (Dispatch / Run Workflow)
   */
  static async createMission(payload: {
    workflowId: string;
    robotId: string;
    mode: 'test' | 'live';
  }): Promise<MissionInstance> {
    const wf = await this.getWorkflowById(payload.workflowId);
    if (!wf) {
      throw new Error(`Workflow ${payload.workflowId} not found.`);
    }

    const stepProgress: MissionStepProgress[] = wf.steps.map((s, idx) => ({
      order: s.order,
      type: s.type,
      name: s.name,
      endpoint: s.endpointName,
      status: idx === 0 ? 'running' : 'pending'
    }));

    const newMission: MissionInstance = {
      id: `msn_${Date.now()}`,
      workflowId: wf.id,
      workflowName: wf.name,
      robotId: payload.robotId,
      robotName: payload.robotId === 'robot_alpha_01' ? 'HSMIBot Alpha Sentry' : 'OTTO 100 Domestic AMR',
      status: 'RUNNING',
      progress: wf.steps.length > 0 ? Math.round(100 / wf.steps.length) : 10,
      currentStepIndex: 1,
      currentStepType: wf.steps[0]?.type || 'SECURITY_SCAN',
      currentEndpoint: wf.steps[0]?.endpointName || 'Cửa Chính',
      startedAt: 'Vừa khởi chạy',
      eta: `${Math.max(1, wf.steps.length * 2)} phút`,
      stepProgress
    };

    return newMission;
  }
}
