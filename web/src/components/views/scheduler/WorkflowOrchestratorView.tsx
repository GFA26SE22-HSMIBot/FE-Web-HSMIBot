import React, { useState, useEffect } from 'react';
import { 
  Layers, 
  Activity, 
  CheckCircle2, 
  Sliders, 
  Play, 
  FileText,
  Clock,
  Sparkles,
  ArrowLeft,
  CalendarClock
} from 'lucide-react';
import { Language, PatrolSchedule } from '../../../types';
import { 
  WorkflowDefinition, 
  WorkflowStepItem, 
  StepType, 
  STEP_TYPE_METAS,
  PRESET_ENDPOINTS,
  CreateWorkflowPayload,
  MissionInstance
} from './workflow/workflowTypes';
import { INITIAL_WORKFLOWS } from './workflow/initialData';
import { WorkflowService } from './workflow/workflowService';
import { WorkflowHeader } from './workflow/WorkflowHeader';
import { WorkflowTimeline } from './workflow/WorkflowTimeline';
import { WorkflowBuilder } from './workflow/WorkflowBuilder';
import { StepInspector } from './workflow/StepInspector';
import { RoutePreview } from './workflow/RoutePreview';
import { RunWorkflowModal } from './workflow/RunWorkflowModal';
import { WorkflowListView } from './workflow/WorkflowListView';
import { WorkflowDetailView } from './workflow/WorkflowDetailView';
import { SimulationWorkspaceView } from './workflow/SimulationWorkspaceView';

interface WorkflowOrchestratorViewProps {
  lang: Language;
  onDeployToSchedule: (sch: PatrolSchedule) => void;
  onToast: (msg: string) => void;
  schedules?: PatrolSchedule[];
  initialMode?: 'list' | 'detail' | 'builder' | 'simulation';
  initialBuilderMode?: 'create' | 'edit';
  initialWorkflowId?: string;
  onRunWorkflowNow?: (wf: WorkflowDefinition) => void;
  onSelectSchedule?: (scheduleId: string) => void;
  onNavigateToSchedules?: () => void;
  onCreateScheduleForWorkflow?: (wf: WorkflowDefinition) => void;
}

export const WorkflowOrchestratorView: React.FC<WorkflowOrchestratorViewProps> = ({
  lang,
  onDeployToSchedule,
  onToast,
  schedules = [],
  initialMode = 'list',
  initialBuilderMode = 'edit',
  initialWorkflowId,
  onRunWorkflowNow,
  onSelectSchedule,
  onNavigateToSchedules,
  onCreateScheduleForWorkflow
}) => {
  // Navigation mode: 'list' (Directory) | 'detail' (View Mode) | 'builder' (Edit/Create Mode) | 'simulation'
  const [viewMode, setViewMode] = useState<'list' | 'detail' | 'builder' | 'simulation'>(initialMode);
  
  // Builder Mode: 'create' for new workflow, 'edit' for existing workflow
  const [builderMode, setBuilderMode] = useState<'create' | 'edit'>(initialBuilderMode);

  // Workflows state
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);
  const [activeWorkflowId, setActiveWorkflowId] = useState<string>(
    initialWorkflowId || 'wf_fire_security'
  );

  // Separate working state for the builder (isolated from main list until saved)
  const [builderWorkflow, setBuilderWorkflow] = useState<WorkflowDefinition | null>(null);

  // Modals state
  const [isRunModalOpen, setIsRunModalOpen] = useState(false);
  const [targetWorkflowForRun, setTargetWorkflowForRun] = useState<WorkflowDefinition | null>(null);

  // Sync initial props if changed externally
  useEffect(() => {
    if (initialWorkflowId) {
      setActiveWorkflowId(initialWorkflowId);
    }
  }, [initialWorkflowId]);

  useEffect(() => {
    if (initialMode) {
      setViewMode(initialMode);
      if (initialMode === 'builder') {
        setBuilderMode(initialBuilderMode);
      }
    }
  }, [initialMode, initialBuilderMode]);

  // Load initial workflows from WorkflowService
  useEffect(() => {
    const loadWorkflows = async () => {
      try {
        const list = await WorkflowService.getWorkflows();
        setWorkflows(list);
        if (list.length > 0 && !list.some(w => w.id === activeWorkflowId)) {
          setActiveWorkflowId(initialWorkflowId || list[0].id);
        }
      } catch (err) {
        console.error('Failed to load workflows', err);
        setWorkflows(INITIAL_WORKFLOWS);
      }
    };
    loadWorkflows();
  }, []);

  const activeWorkflow = workflows.find(w => w.id === activeWorkflowId) || workflows[0] || INITIAL_WORKFLOWS[0];

  // The workflow being rendered in builder: either builderWorkflow or activeWorkflow
  const currentWorkingWf: WorkflowDefinition = builderWorkflow || activeWorkflow;

  // Selected step within the working workflow for StepInspector
  const [selectedStepId, setSelectedStepId] = useState<string>(() => {
    return currentWorkingWf?.steps[0]?.id || '';
  });

  // Test Simulation State (Simulates step-by-step ROS2 execution in builder)
  const [isTesting, setIsTesting] = useState(false);
  const [testActiveIndex, setTestActiveIndex] = useState<number | null>(null);
  const [simulatedRobotPos, setSimulatedRobotPos] = useState<{ x: number; y: number } | null>(null);

  // Ensure a valid selected step
  useEffect(() => {
    if (currentWorkingWf && !currentWorkingWf.steps.some(s => s.id === selectedStepId)) {
      if (currentWorkingWf.steps.length > 0) {
        setSelectedStepId(currentWorkingWf.steps[0].id);
      }
    }
  }, [currentWorkingWf, selectedStepId]);

  // =========================================================================
  // BUILDER NAVIGATION & INITIALIZATION
  // =========================================================================

  // Start creating a brand new workflow (FULL PAGE CREATE MODE)
  const handleStartCreateWorkflow = () => {
    const defaultStep: WorkflowStepItem = {
      id: `step_${Date.now()}_1`,
      order: 1,
      type: 'SECURITY_SCAN',
      name: lang === 'vi' ? 'Kiểm tra an ninh điểm chốt 1' : 'Security Checkpoint 1',
      endpointId: 'ep_entrance',
      endpointName: lang === 'vi' ? 'Cửa Chính Ra Vào' : 'Main Entrance',
      x: 50,
      y: 84,
      dwellSeconds: 20,
      speedLimit: 0.7,
      configSummary: '20s • FaceNet Scan • Log Unknown',
      securityConfig: {
        scanMode: '360',
        faceRecognition: true,
        logUnknownPerson: true
      }
    };

    const newWorkflowDraft: WorkflowDefinition = {
      id: `wf_custom_${Date.now()}`,
      name: lang === 'vi' ? 'Kịch Bản Tùy Chỉnh Mới' : 'New Custom Workflow',
      description: lang === 'vi' ? 'Quy trình kiểm tra an ninh và vận hành tự động' : 'Automated security patrol and operational procedure',
      type: 'CUSTOM', // User created is ALWAYS CUSTOM
      status: 'DRAFT',
      trigger: 'manual',
      schedule: lang === 'vi' ? 'Kích hoạt thủ công / Theo yêu cầu' : 'Manual Dispatch / On-demand',
      steps: [defaultStep],
      updatedAt: lang === 'vi' ? 'Vừa tạo' : 'Just created'
    };

    setBuilderWorkflow(newWorkflowDraft);
    setBuilderMode('create');
    setSelectedStepId(defaultStep.id);
    setViewMode('builder');
  };

  // Start editing an existing workflow (FULL PAGE EDIT MODE)
  const handleStartEditWorkflow = (workflowId: string) => {
    const target = workflows.find(w => w.id === workflowId) || activeWorkflow;
    // Deep clone to isolate changes until explicitly saved
    const clonedForEdit: WorkflowDefinition = JSON.parse(JSON.stringify(target));
    setBuilderWorkflow(clonedForEdit);
    setActiveWorkflowId(target.id);
    setBuilderMode('edit');
    setSelectedStepId(target.steps[0]?.id || '');
    setViewMode('builder');
  };

  // Update builder workflow state
  const handleUpdateBuilderWorkflow = (updater: (prev: WorkflowDefinition) => WorkflowDefinition) => {
    setBuilderWorkflow(prev => {
      const base = prev || activeWorkflow;
      return updater(base);
    });
  };

  // Update a single step inside the builder
  const handleUpdateStep = (stepId: string, partial: Partial<WorkflowStepItem>) => {
    handleUpdateBuilderWorkflow(wf => ({
      ...wf,
      steps: wf.steps.map(s => {
        if (s.id !== stepId) return s;
        const updated = { ...s, ...partial };
        // Generate automatic config summary if needed
        if (updated.type === 'SECURITY_SCAN' && updated.securityConfig) {
          updated.configSummary = `${updated.dwellSeconds}s • ${updated.securityConfig.scanMode}° Scan • ${updated.securityConfig.faceRecognition ? 'Face ID' : 'Basic'}`;
        } else if (updated.type === 'ENVIRONMENT_SENSE' && updated.environmentConfig) {
          updated.configSummary = `${updated.dwellSeconds}s • Gas > ${updated.environmentConfig.gasThresholdPpm}ppm • Temp > ${updated.environmentConfig.tempThresholdCelsius}°C`;
        } else if (updated.type === 'CONDITIONAL_BRANCH' && updated.conditionalConfig) {
          updated.configSummary = `IF ${updated.conditionalConfig.ifCondition}`;
        } else if (updated.type === 'DOCK_CHARGE') {
          updated.configSummary = 'Auto-Dock • Target 100% • ROS2 Diagnostics';
        } else if (updated.type === 'NAVIGATE') {
          updated.configSummary = `Max Speed ${updated.speedLimit}m/s • ${updated.navigateConfig?.obstacleStrategy || 'Dynamic Reroute'}`;
        }
        return updated;
      })
    }));
  };

  // Add a step inside the builder
  const handleAddStep = (type: StepType) => {
    const meta = STEP_TYPE_METAS[type];
    const defaultEndpoint = PRESET_ENDPOINTS[0];
    const newStep: WorkflowStepItem = {
      id: `step_${Date.now()}`,
      order: currentWorkingWf.steps.length + 1,
      type,
      name: `${meta.labelVI} (${meta.category})`,
      endpointId: defaultEndpoint.id,
      endpointName: defaultEndpoint.nameVI,
      x: defaultEndpoint.x,
      y: defaultEndpoint.y,
      dwellSeconds: type === 'DOCK_CHARGE' ? 60 : type === 'SECURITY_SCAN' ? 15 : 20,
      speedLimit: 0.7,
      configSummary: `${meta.category} step initialized`,
      securityConfig: type === 'SECURITY_SCAN' ? {
        scanMode: '360',
        faceRecognition: true,
        logUnknownPerson: true
      } : undefined,
      environmentConfig: type === 'ENVIRONMENT_SENSE' ? {
        sensors: { gas: true, temperature: true, thermalCamera: true },
        gasThresholdPpm: 400,
        tempThresholdCelsius: 60
      } : undefined,
      conditionalConfig: type === 'CONDITIONAL_BRANCH' ? {
        ifCondition: 'Gas > 400 ppm',
        secondCondition: 'Temperature > 60°C',
        thenAction: 'Trigger Fire Alert',
        elseAction: 'Continue Workflow'
      } : undefined,
      dockConfig: type === 'DOCK_CHARGE' ? {
        stationEndpoint: 'Trạm Sạc Tự Động',
        autoDock: true,
        batteryThreshold: 20,
        diagnostics: true
      } : undefined
    };

    handleUpdateBuilderWorkflow(wf => ({
      ...wf,
      steps: [...wf.steps, newStep]
    }));

    setSelectedStepId(newStep.id);
    onToast(`Đã thêm bước mới: ${meta.labelVI}`);
  };

  // Duplicate a step inside the builder
  const handleDuplicateStep = (stepId: string) => {
    const stepToCopy = currentWorkingWf.steps.find(s => s.id === stepId);
    if (!stepToCopy) return;

    const cloned: WorkflowStepItem = {
      ...stepToCopy,
      id: `step_${Date.now()}`,
      name: `${stepToCopy.name} (Bản sao)`,
      order: currentWorkingWf.steps.length + 1
    };

    handleUpdateBuilderWorkflow(wf => ({
      ...wf,
      steps: [...wf.steps, cloned]
    }));

    setSelectedStepId(cloned.id);
    onToast(`Đã nhân bản bước "${stepToCopy.name}"`);
  };

  // Delete a step inside the builder
  const handleDeleteStep = (stepId: string) => {
    handleUpdateBuilderWorkflow(wf => {
      const remaining = wf.steps.filter(s => s.id !== stepId);
      const renumbered = remaining.map((s, idx) => ({ ...s, order: idx + 1 }));
      return { ...wf, steps: renumbered };
    });

    onToast('Đã xóa bước khỏi workflow.');
  };

  // Reorder steps inside the builder
  const handleReorderStep = (index: number, direction: 'up' | 'down') => {
    const newSteps = [...currentWorkingWf.steps];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newSteps.length) return;

    const temp = newSteps[index];
    newSteps[index] = newSteps[targetIndex];
    newSteps[targetIndex] = temp;

    const renumbered = newSteps.map((s, idx) => ({ ...s, order: idx + 1 }));
    handleUpdateBuilderWorkflow(wf => ({ ...wf, steps: renumbered }));
  };

  // =========================================================================
  // SAVE & ACTIVATE HANDLERS
  // =========================================================================

  // Save Draft action
  const handleSaveDraft = async () => {
    try {
      if (builderMode === 'create') {
        const created = await WorkflowService.createWorkflow({
          name: currentWorkingWf.name,
          description: currentWorkingWf.description,
          trigger: currentWorkingWf.trigger,
          schedule: currentWorkingWf.schedule,
          steps: currentWorkingWf.steps
        });
        const updatedList = await WorkflowService.getWorkflows();
        setWorkflows(updatedList);
        setActiveWorkflowId(created.id);
        setBuilderWorkflow(null);
        onToast(lang === 'vi' 
          ? `Đã tạo và lưu bản nháp "${created.name}" (Trạng thái: BẢN NHÁP).` 
          : `Created and saved draft "${created.name}" (Status: DRAFT).`);
        setViewMode('detail');
      } else {
        await WorkflowService.updateWorkflow(currentWorkingWf.id, {
          name: currentWorkingWf.name,
          description: currentWorkingWf.description,
          trigger: currentWorkingWf.trigger,
          schedule: currentWorkingWf.schedule,
          steps: currentWorkingWf.steps,
          status: 'DRAFT'
        });
        const updatedList = await WorkflowService.getWorkflows();
        setWorkflows(updatedList);
        setBuilderWorkflow(null);
        onToast(lang === 'vi' 
          ? `Đã lưu bản nháp "${currentWorkingWf.name}" (Trạng thái: BẢN NHÁP).` 
          : `Saved draft "${currentWorkingWf.name}" (Status: DRAFT).`);
        setViewMode('detail');
      }
    } catch (e) {
      console.error(e);
      onToast(lang === 'vi' ? 'Lỗi khi lưu bản nháp.' : 'Error saving draft.');
    }
  };

  // Save & Activate action
  const handleSaveAndActivate = async () => {
    try {
      let savedWf: WorkflowDefinition;

      if (builderMode === 'create') {
        const created = await WorkflowService.createWorkflow({
          name: currentWorkingWf.name,
          description: currentWorkingWf.description,
          trigger: currentWorkingWf.trigger,
          schedule: currentWorkingWf.schedule,
          steps: currentWorkingWf.steps
        });
        // Activate it
        savedWf = await WorkflowService.updateWorkflow(created.id, { status: 'ACTIVE' });
      } else {
        savedWf = await WorkflowService.updateWorkflow(currentWorkingWf.id, {
          name: currentWorkingWf.name,
          description: currentWorkingWf.description,
          trigger: currentWorkingWf.trigger,
          schedule: currentWorkingWf.schedule,
          steps: currentWorkingWf.steps,
          status: 'ACTIVE'
        });
      }

      const updatedList = await WorkflowService.getWorkflows();
      setWorkflows(updatedList);
      setActiveWorkflowId(savedWf.id);
      setBuilderWorkflow(null);

      // Automatically deploy / update linked patrol schedule
      const newSchedule: PatrolSchedule = {
        id: `sch_${Date.now()}`,
        workflowId: savedWf.id,
        workflowName: savedWf.name,
        nameVI: savedWf.name,
        nameEN: savedWf.name,
        triggerType: savedWf.trigger === 'away_mode' ? 'away_mode' : savedWf.trigger === 'time' ? 'time' : 'recurring',
        triggerDisplayVI: savedWf.schedule || 'Thủ công',
        triggerDisplayEN: savedWf.schedule || 'Manual',
        time: '12:00',
        frequencyVI: 'Đã kích hoạt từ Workflow Builder',
        frequencyEN: 'Deployed from Workflow Builder',
        days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        zonesVI: Array.from(new Set(savedWf.steps.map(s => s.endpointName))),
        zonesEN: Array.from(new Set(savedWf.steps.map(s => s.endpointName))),
        routeNameVI: `Tuyến ${savedWf.name} • ${savedWf.steps.length} Bước`,
        routeNameEN: `${savedWf.name} Route • ${savedWf.steps.length} Steps`,
        waypointsCount: savedWf.steps.length,
        active: true,
        mode: 'quick',
        lastRun: 'Chưa chạy',
        nextRun: 'Sẵn sàng trong lịch',
        waypoints: savedWf.steps.map((st, idx) => ({
          id: `wp_${st.id}_${idx}`,
          nameVI: st.name,
          nameEN: st.name,
          roomVI: st.endpointName,
          roomEN: st.endpointName,
          actionVI: st.configSummary,
          actionEN: st.configSummary,
          dwellSeconds: st.dwellSeconds,
          x: st.x,
          y: st.y,
          sensors: ['camera', 'lidar'],
          speedLimit: st.speedLimit
        }))
      };

      onDeployToSchedule(newSchedule);
      onToast(lang === 'vi' 
        ? `Đã lưu & Kích hoạt kịch bản "${savedWf.name}"! Tự động liên kết vào Lịch tuần tra.` 
        : `Saved & Activated workflow "${savedWf.name}"! Automatically linked to Patrol Schedule.`);
      setViewMode('detail');
    } catch (e) {
      console.error(e);
      onToast(lang === 'vi' ? 'Lỗi khi lưu và kích hoạt kịch bản.' : 'Error saving and activating workflow.');
    }
  };

  // Cancel in builder
  const handleCancelBuilder = () => {
    setBuilderWorkflow(null);
    if (builderMode === 'create') {
      setViewMode('list');
    } else {
      setViewMode('detail');
    }
  };

  // Duplicate Workflow action
  const handleDuplicateWorkflow = async (id: string) => {
    try {
      const duplicated = await WorkflowService.duplicateWorkflow(id);
      const updatedList = await WorkflowService.getWorkflows();
      setWorkflows(updatedList);
      setActiveWorkflowId(duplicated.id);
      setSelectedStepId(duplicated.steps[0]?.id || '');
      setViewMode('detail');
      onToast(lang === 'vi' 
        ? `Đã nhân bản thành công: "${duplicated.name}" (Loại: TÙY CHỈNH, Trạng thái: BẢN NHÁP).` 
        : `Successfully duplicated: "${duplicated.name}" (Type: CUSTOM, Status: DRAFT).`);
    } catch (e) {
      console.error(e);
      onToast(lang === 'vi' ? 'Lỗi khi nhân bản kịch bản.' : 'Error duplicating workflow.');
    }
  };

  // Delete Workflow action (enforces CUSTOM only)
  const handleDeleteWorkflow = async (id: string) => {
    try {
      await WorkflowService.deleteWorkflow(id);
      const updatedList = await WorkflowService.getWorkflows();
      setWorkflows(updatedList);
      if (activeWorkflowId === id && updatedList.length > 0) {
        setActiveWorkflowId(updatedList[0].id);
      }
      setViewMode('list');
      onToast(lang === 'vi' ? 'Đã xóa kịch bản tùy chỉnh thành công.' : 'Custom workflow deleted successfully.');
    } catch (e: any) {
      onToast(e.message || (lang === 'vi' ? 'Không thể xóa kịch bản này.' : 'Cannot delete this workflow.'));
    }
  };

  // Toggle Status action
  const handleToggleWorkflowStatus = async (id: string) => {
    const target = workflows.find(w => w.id === id);
    if (!target) return;
    const nextStatus = target.status.toUpperCase() === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    
    try {
      await WorkflowService.updateWorkflow(id, { status: nextStatus });
      const updatedList = await WorkflowService.getWorkflows();
      setWorkflows(updatedList);
      onToast(
        lang === 'vi'
          ? `Kịch bản "${target.name}" đã được chuyển sang trạng thái ${nextStatus === 'ACTIVE' ? 'HOẠT ĐỘNG' : 'TẠM DỪNG'}.`
          : `Workflow "${target.name}" is now ${nextStatus}.`
      );
    } catch (e) {
      console.error(e);
    }
  };

  // Open Simulation Workspace when clicking Run
  const handleStartSimulation = (wf: WorkflowDefinition) => {
    setActiveWorkflowId(wf.id);
    setViewMode('simulation');
    try {
      window.history.replaceState(null, '', `#workflows/${wf.id}/simulation`);
    } catch (e) {
      window.location.hash = `workflows/${wf.id}/simulation`;
    }
  };

  // Run Workflow confirmation -> Dispatches to Active Schedules / Operator Control!
  const handleConfirmRunMission = async (params: { robotId: string; mode: 'test' | 'live'; workflow?: WorkflowDefinition }) => {
    const wf = params.workflow || targetWorkflowForRun || activeWorkflow;
    try {
      await WorkflowService.createMission({
        workflowId: wf.id,
        robotId: params.robotId,
        mode: params.mode
      });

      setIsRunModalOpen(false);
      onToast(lang === 'vi' 
        ? `Khởi tạo thành công nhiệm vụ từ kịch bản "${wf.nameVI || wf.name}"! Chuyển tới Giám sát vận hành...` 
        : `Successfully launched mission from workflow "${wf.nameEN || wf.name}"! Redirecting to Operator Control...`);
      
      // Dispatch to parent handler to update Active Schedules & Currently Patrolling
      if (onRunWorkflowNow) {
        onRunWorkflowNow(wf);
      } else if (onNavigateToSchedules) {
        onNavigateToSchedules();
      }
    } catch (e) {
      console.error(e);
      onToast(lang === 'vi' ? 'Lỗi khi khởi tạo nhiệm vụ.' : 'Error launching mission.');
    }
  };

  // Test simulation within Builder
  const handleRunTest = () => {
    if (isTesting) return;
    setIsTesting(true);
    let currentIdx = 0;

    onToast(lang === 'vi' ? `Bắt đầu mô phỏng kiểm tra ảo: "${currentWorkingWf.name}"...` : `Starting virtual test simulation: "${currentWorkingWf.name}"...`);

    const interval = setInterval(() => {
      if (currentIdx < currentWorkingWf.steps.length) {
        const step = currentWorkingWf.steps[currentIdx];
        setTestActiveIndex(currentIdx);
        setSelectedStepId(step.id);
        setSimulatedRobotPos({ x: step.x, y: step.y });
        currentIdx++;
      } else {
        clearInterval(interval);
        setIsTesting(false);
        setTestActiveIndex(null);
        setSimulatedRobotPos(null);
        onToast(lang === 'vi' ? 'Chạy thử nghiệm hoàn tất thành công! Mọi điều kiện hợp lệ.' : 'Simulation completed successfully! All conditions validated.');
      }
    }, 2000);
  };

  const selectedStep = currentWorkingWf.steps.find(s => s.id === selectedStepId) || currentWorkingWf.steps[0] || null;

  return (
    <div className="space-y-4">
      {/* =========================================================================
          VIEW CONTAINER
          ========================================================================= */}
      {viewMode === 'list' ? (
        /* 1. DIRECTORY LIST VIEW (Contains the primary "Create Workflow" button) */
        <WorkflowListView
          workflows={workflows}
          schedules={schedules}
          activeWorkflowId={activeWorkflowId}
          onSelectWorkflow={(id) => {
            setActiveWorkflowId(id);
            setViewMode('detail'); // View Mode: opens read-only detail view
          }}
          onCreateWorkflow={handleStartCreateWorkflow} // Opens full-page builder in CREATE mode
          onDuplicateWorkflow={handleDuplicateWorkflow}
          onDeleteWorkflow={handleDeleteWorkflow}
          onRunWorkflow={(wf) => handleStartSimulation(wf)}
          onOpenBuilder={(id) => handleStartEditWorkflow(id)} // Opens full-page builder in EDIT mode
          lang={lang}
        />
      ) : viewMode === 'detail' ? (
        /* 2. WORKFLOW DETAIL VIEW (READ-ONLY VIEW MODE) */
        <WorkflowDetailView
          workflow={activeWorkflow}
          schedules={schedules}
          onBack={() => setViewMode('list')}
          onEditWorkflow={(id) => handleStartEditWorkflow(id)} // Switches to full-page EDIT mode
          onDuplicateWorkflow={handleDuplicateWorkflow}
          onDeleteWorkflow={handleDeleteWorkflow}
          onToggleStatus={handleToggleWorkflowStatus}
          onRunNow={(wf) => handleStartSimulation(wf)}
          onSelectSchedule={onSelectSchedule}
          onCreateScheduleForWorkflow={onCreateScheduleForWorkflow}
          lang={lang}
        />
      ) : viewMode === 'simulation' ? (
        /* 3. SIMULATION WORKSPACE VIEW (Pre-execution validation) */
        <SimulationWorkspaceView
          workflow={activeWorkflow}
          onBack={() => {
            setViewMode('detail');
            try {
              window.history.replaceState(null, '', `#workflows/${activeWorkflow.id}`);
            } catch (e) {
              window.location.hash = `workflows/${activeWorkflow.id}`;
            }
          }}
          onEditWorkflow={(id) => handleStartEditWorkflow(id)}
          onConfirmRealRun={(wf, robotId) => {
            handleConfirmRunMission({ robotId: robotId || 'robot_alpha_01', mode: 'live', workflow: wf });
          }}
          lang={lang}
        />
      ) : (
        /* 4. UNIFIED FULL-PAGE WORKFLOW BUILDER (mode = 'create' | 'edit') */
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden animate-in fade-in duration-200">
          {/* Sub-bar with clean Back button */}
          <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <button
              type="button"
              id="btn-back-from-builder"
              onClick={handleCancelBuilder}
              className="text-xs text-slate-600 hover:text-[#0284C7] font-bold flex items-center space-x-1.5 cursor-pointer transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>
                {builderMode === 'create'
                  ? (lang === 'vi' ? 'Quay lại danh mục' : 'Back to Directory')
                  : (lang === 'vi' ? 'Quay lại chi tiết' : 'Back to Detail')}
              </span>
            </button>
          </div>

          {/* Unified Workflow Header with mode, metadata fields, Save Draft, Save & Activate, Cancel */}
          <WorkflowHeader
            workflow={currentWorkingWf}
            mode={builderMode}
            onUpdateWorkflow={handleUpdateBuilderWorkflow}
            onSaveDraft={handleSaveDraft}
            onSaveAndActivate={handleSaveAndActivate}
            onRunTest={handleRunTest}
            onRunWorkflow={() => handleStartSimulation(currentWorkingWf)}
            onDuplicate={() => handleDuplicateWorkflow(currentWorkingWf.id)}
            onCancel={handleCancelBuilder}
            isTesting={isTesting}
            lang={lang}
          />

          {/* Horizontal Pipeline Flow */}
          <WorkflowTimeline
            steps={currentWorkingWf.steps}
            selectedStepId={selectedStepId}
            onSelectStep={setSelectedStepId}
            testActiveIndex={testActiveIndex}
            lang={lang}
          />

          {/* Main Work Area: Step Cards Builder + Inspector + Route Preview Map */}
          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#F8FAFC]">
            {/* Left: Step Cards Builder (cols 7) */}
            <div className="lg:col-span-7">
              <WorkflowBuilder
                steps={currentWorkingWf.steps}
                selectedStepId={selectedStepId}
                onSelectStep={setSelectedStepId}
                onUpdateStep={handleUpdateStep}
                onAddStep={handleAddStep}
                onDuplicateStep={handleDuplicateStep}
                onDeleteStep={handleDeleteStep}
                onReorderStep={handleReorderStep}
                testActiveIndex={testActiveIndex}
                lang={lang}
              />
            </div>

            {/* Right: Step Inspector & Route Preview Map (cols 5) */}
            <div className="lg:col-span-5 space-y-4">
              {/* Step Inspector (Properties Panel) */}
              <StepInspector
                step={selectedStep}
                onUpdateStep={handleUpdateStep}
                onSaveStep={() => onToast(lang === 'vi' ? `Đã lưu cấu hình bước: "${selectedStep?.name}"` : `Saved step configuration: "${selectedStep?.name}"`)}
                lang={lang}
              />

              {/* Route Preview 2D Map (Dark Mode Map) */}
              <RoutePreview
                steps={currentWorkingWf.steps}
                selectedStepId={selectedStepId}
                onSelectStep={setSelectedStepId}
                robotPosition={simulatedRobotPos}
                lang={lang}
              />
            </div>
          </div>
        </div>
      )}

      {/* Run Workflow Confirmation Modal (Dispatches directly to Active Schedules) */}
      <RunWorkflowModal
        isOpen={isRunModalOpen}
        workflow={targetWorkflowForRun || activeWorkflow}
        onClose={() => setIsRunModalOpen(false)}
        onConfirmRun={handleConfirmRunMission}
        lang={lang}
      />
    </div>
  );
};
