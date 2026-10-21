import { useAppTranslation } from '../../../i18n';
import React, { useState, useEffect, useCallback } from 'react';
import { Language, PatrolSchedule } from '../../../types';
import { translations } from '../../../i18n/translations';
import { 
  INITIAL_SCHEDULES, 
  ExecutionState, 
  INITIAL_EXECUTION_STATE,
  ExecutionHistoryItem,
  INITIAL_EXECUTION_HISTORY
} from '../types';
import { PatrolHubScreenA } from '../components/PatrolHubScreenA';
import { ScheduleDetailView } from '../components/ScheduleDetailView';
import { ScheduleBuilderView } from '../components/ScheduleBuilderView';
import { WorkflowOrchestratorView } from '../components/WorkflowOrchestratorView';
import { ExecutionHistoryView } from '../components/ExecutionHistoryView';
import { OperatorControlView } from '../components/OperatorControlView';
import { WorkflowDefinition } from '../workflow/workflowTypes';
import { WorkflowService } from '../workflow/workflowService';
import { INITIAL_WORKFLOWS } from '../workflow/initialData';
import { CheckCircle2, CalendarClock, Layers, History, Sliders } from 'lucide-react';

interface MissionCoordinationViewProps {
  lang: Language;
}

export const MissionCoordinationView: React.FC<MissionCoordinationViewProps> = ({ lang }) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();

  // Primary Navigation Sub-Tabs:
  // 1. 'schedules'    -> Active Schedules
  // 2. 'operator'     -> Operator Control (Dedicated Runtime Monitoring & Intervention)
  // 3. 'orchestrator' -> Canonical Workflow Orchestrator (WorkflowOrchestratorView)
  // 4. 'history'      -> Execution & Mission History (ExecutionHistoryView)
  const [subTab, setSubTab] = useState<'schedules' | 'operator' | 'orchestrator' | 'history'>('schedules');

  // Schedule Views: 'list' | 'detail' | 'builder'
  const [scheduleViewMode, setScheduleViewMode] = useState<'list' | 'detail' | 'builder'>('list');
  const [scheduleBuilderMode, setScheduleBuilderMode] = useState<'create' | 'edit'>('create');
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null);

  // Canonical Workflow Orchestrator Route & Mode
  const [workflowOrchestratorMode, setWorkflowOrchestratorMode] = useState<'list' | 'detail' | 'builder' | 'simulation'>('list');
  const [workflowBuilderMode, setWorkflowBuilderMode] = useState<'create' | 'edit'>('edit');
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | undefined>('wf_fire_security');

  // Loaded Workflow Templates for Schedule views
  const [workflowTemplates, setWorkflowTemplates] = useState<WorkflowDefinition[]>(INITIAL_WORKFLOWS);

  useEffect(() => {
    const loadWfs = async () => {
      try {
        const list = await WorkflowService.getWorkflows();
        if (list && list.length > 0) {
          setWorkflowTemplates(list);
        }
      } catch (e) {
        console.error('Failed to load workflow templates in MissionCoordinationView', e);
      }
    };
    loadWfs();
  }, []);

  // Helper to ensure all schedules are fully hydrated with steps and valid workflow metadata
  const hydrateSchedules = (loadedList: PatrolSchedule[]): PatrolSchedule[] => {
    return loadedList.map(sch => {
      const matchedWf =
        INITIAL_WORKFLOWS.find(w => w.id === sch.workflowId) ||
        INITIAL_WORKFLOWS.find(w => w.name.toLowerCase() === (sch.workflowName || '').toLowerCase()) ||
        INITIAL_WORKFLOWS.find(w => {
          const sName = ((sch.nameVI || '') + ' ' + (sch.nameEN || '')).toLowerCase();
          if (sName.includes('đêm') || sName.includes('night')) return w.id === 'wf_night_security';
          if (sName.includes('vắng') || sName.includes('away')) return w.id === 'wf_away_patrol';
          if (sName.includes('bếp') || sName.includes('cháy') || sName.includes('fire') || sName.includes('kitchen')) return w.id === 'wf_fire_security';
          if (sName.includes('thuốc') || sName.includes('giao') || sName.includes('delivery')) return w.id === 'wf_service_delivery';
          return false;
        }) ||
        INITIAL_WORKFLOWS[0];

      const steps = (sch.steps && sch.steps.length > 0) ? sch.steps : matchedWf.steps;
      const zones = (sch.zonesVI && sch.zonesVI.length > 0) ? sch.zonesVI : Array.from(new Set(steps.map(s => s.endpointName)));

      return {
        ...sch,
        workflowId: sch.workflowId || matchedWf.id,
        workflowName: sch.workflowName || matchedWf.name,
        steps: steps,
        waypointsCount: sch.waypointsCount && sch.waypointsCount > 0 ? sch.waypointsCount : steps.length,
        zonesVI: zones,
        zonesEN: (sch.zonesEN && sch.zonesEN.length > 0) ? sch.zonesEN : zones,
        routeNameVI: sch.routeNameVI || `${sch.nameVI || matchedWf.nameVI || matchedWf.name} • ${steps.length} Điểm`,
        routeNameEN: sch.routeNameEN || `${sch.nameEN || matchedWf.nameEN || matchedWf.name} • ${steps.length} Waypoints`
      };
    });
  };

  // Active Execution State for Currently Patrolling Banner
  const [activeExecution, setActiveExecution] = useState<ExecutionState>(INITIAL_EXECUTION_STATE);

  // Global Notification Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  }, []);

  // Execution & Mission History State with LocalStorage Persistence
  const [historyList, setHistoryList] = useState<ExecutionHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('hsmibot_execution_history');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('Failed to parse saved execution history', e);
    }
    return INITIAL_EXECUTION_HISTORY;
  });

  // Schedules State with LocalStorage Persistence
  const [schedules, setSchedules] = useState<PatrolSchedule[]>(() => {
    try {
      const saved = localStorage.getItem('hsmibot_schedules');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return hydrateSchedules(parsed);
        }
      }
    } catch (e) {
      console.error('Failed to parse saved schedules', e);
    }
    return hydrateSchedules(INITIAL_SCHEDULES);
  });

  // Persist Schedules
  useEffect(() => {
    try {
      localStorage.setItem('hsmibot_schedules', JSON.stringify(schedules));
    } catch (e) {
      console.error('Failed to store schedules', e);
    }
  }, [schedules]);

  // Persist Execution History
  useEffect(() => {
    try {
      localStorage.setItem('hsmibot_execution_history', JSON.stringify(historyList));
    } catch (e) {
      console.error('Failed to store execution history', e);
    }
  }, [historyList]);

  // =========================================================================
  // HASH-BASED CANONICAL ROUTING & DEEP LINKING
  // =========================================================================
  const syncFromHash = useCallback(() => {
    const fullHash = window.location.hash.replace(/^#\/?/, '');
    const routePrefix = 'mission-coordination';
    const isCanonicalRoute = fullHash === routePrefix || fullHash.startsWith(`${routePrefix}/`);
    const rawHash = fullHash === routePrefix || fullHash === 'scheduler'
      ? 'schedules'
      : isCanonicalRoute
        ? fullHash.slice(routePrefix.length + 1)
        : fullHash;
    if (!rawHash) return;

    if (!isCanonicalRoute && (fullHash === 'scheduler' || ['schedules', 'history', 'operator', 'workflows'].some((route) => rawHash === route || rawHash.startsWith(`${route}/`)))) {
      window.history.replaceState(null, '', fullHash === 'scheduler' ? `#${routePrefix}` : `#${routePrefix}/${rawHash}`);
    }

    if (rawHash === 'schedules' || rawHash === 'schedules/') {
      setSubTab('schedules');
      setScheduleViewMode('list');
      setSelectedScheduleId(null);
    } else if (rawHash === 'schedules/new') {
      setSubTab('schedules');
      setScheduleViewMode('builder');
      setScheduleBuilderMode('create');
      setSelectedScheduleId(null);
    } else if (rawHash.startsWith('schedules/')) {
      const parts = rawHash.split('/');
      const schId = parts[1];
      const isEdit = parts[2] === 'edit';
      if (schId) {
        setSubTab('schedules');
        setSelectedScheduleId(schId);
        if (isEdit) {
          setScheduleViewMode('builder');
          setScheduleBuilderMode('edit');
        } else {
          setScheduleViewMode('detail');
        }
      }
    } else if (rawHash === 'history') {
      setSubTab('history');
    } else if (rawHash === 'operator' || rawHash.startsWith('operator/')) {
      setSubTab('operator');
    } else if (rawHash === 'workflows' || rawHash === 'workflows/') {
      setSubTab('orchestrator');
      setWorkflowOrchestratorMode('list');
    } else if (rawHash === 'workflows/new') {
      setSubTab('orchestrator');
      setWorkflowOrchestratorMode('builder');
      setWorkflowBuilderMode('create');
    } else if (rawHash.startsWith('workflows/')) {
      const parts = rawHash.split('/');
      const wfId = parts[1];
      const isEdit = parts[2] === 'edit';
      const isSimulation = parts[2] === 'simulation';
      if (wfId) {
        setSelectedWorkflowId(wfId);
        setSubTab('orchestrator');
        if (isSimulation) {
          setWorkflowOrchestratorMode('simulation');
        } else if (isEdit) {
          setWorkflowOrchestratorMode('builder');
          setWorkflowBuilderMode('edit');
        } else {
          setWorkflowOrchestratorMode('detail');
        }
      }
    }
  }, []);

  useEffect(() => {
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [syncFromHash]);

  const updateHash = (hash: string) => {
    try {
      window.history.replaceState(null, '', `#mission-coordination/${hash}`);
    } catch (e) {
      window.location.hash = `mission-coordination/${hash}`;
    }
  };

  // =========================================================================
  // SCHEDULE ACTIONS (Full-Page View / Edit / Create)
  // =========================================================================

  // Full-page: Create a brand new schedule (starts empty, has workflow template option)
  const handleCreateNewSchedule = () => {
    setSelectedScheduleId(null);
    setScheduleBuilderMode('create');
    setScheduleViewMode('builder');
    setSubTab('schedules');
    updateHash('schedules/new');
  };

  // Full-page: Select schedule to view details
  const handleSelectScheduleForView = (scheduleId: string) => {
    setSelectedScheduleId(scheduleId);
    setScheduleViewMode('detail');
    setSubTab('schedules');
    updateHash(`schedules/${scheduleId}`);
  };

  // Full-page: Edit schedule
  const handleSelectScheduleForEdit = (scheduleId: string) => {
    setSelectedScheduleId(scheduleId);
    setScheduleBuilderMode('edit');
    setScheduleViewMode('builder');
    setSubTab('schedules');
    updateHash(`schedules/${scheduleId}/edit`);
  };

  // Back to schedules list
  const handleBackToScheduleList = () => {
    setScheduleViewMode('list');
    setSelectedScheduleId(null);
    updateHash('schedules');
  };

  // Save schedule from ScheduleBuilderView
  const handleSaveSchedule = (savedSchedule: PatrolSchedule) => {
    setSchedules(prev => {
      const exists = prev.some(s => s.id === savedSchedule.id);
      if (exists) {
        return prev.map(s => s.id === savedSchedule.id ? savedSchedule : s);
      }
      return [savedSchedule, ...prev];
    });
    // Navigate to detail view of saved schedule
    setSelectedScheduleId(savedSchedule.id);
    setScheduleViewMode('detail');
    updateHash(`schedules/${savedSchedule.id}`);
    showToast(
      lang === 'vi' 
        ? `Đã lưu lịch tuần tra: "${savedSchedule.nameVI}"` 
        : `Schedule "${savedSchedule.nameEN}" saved successfully`
    );
  };

  // Delete schedule
  const handleDeleteSchedule = (scheduleId: string) => {
    setSchedules(prev => prev.filter(s => s.id !== scheduleId));
    if (selectedScheduleId === scheduleId) {
      setScheduleViewMode('list');
      setSelectedScheduleId(null);
      updateHash('schedules');
    }
    showToast(t('common:scheduleDeleted'));
  };

  // Duplicate schedule
  const handleDuplicateSchedule = (schedule: PatrolSchedule) => {
    const duplicated: PatrolSchedule = {
      ...schedule,
      id: `sch_${Date.now()}`,
      nameVI: `${schedule.nameVI} (Bản sao)`,
      nameEN: `${schedule.nameEN} (Copy)`,
      active: false,
      lastRun: 'Chưa chạy'
    };
    setSchedules(prev => [duplicated, ...prev]);
    showToast(
      lang === 'vi' 
        ? `Đã nhân bản lịch "${schedule.nameVI}".` 
        : `Duplicated schedule "${schedule.nameEN}".`
    );
  };

  // Toggle active/inactive state of a schedule
  const handleToggleScheduleActive = (scheduleId: string) => {
    setSchedules(prev =>
      prev.map(s => {
        if (s.id === scheduleId) {
          const nextActive = !s.active;
          showToast(
            lang === 'vi'
              ? `Lịch trình "${s.nameVI}" đã ${nextActive ? 'kích hoạt' : 'tạm ngưng'}.`
              : `Schedule "${s.nameEN}" is now ${nextActive ? 'active' : 'inactive'}.`
          );
          return { ...s, active: nextActive };
        }
        return s;
      })
    );
  };

  // Run Now on a Schedule: creates Execution instance and dispatches robot
  const handleRunScheduleNow = (sch: PatrolSchedule) => {
    const newExec: ExecutionState = {
      missionId: `exec_${Date.now()}`,
      scheduleId: sch.id,
      workflowId: sch.workflowId,
      titleVI: sch.nameVI,
      titleEN: sch.nameEN,
      workflowName: sch.workflowName || sch.nameEN,
      robotId: 'OTTO-AMR-01',
      status: 'running',
      currentStepIndex: 1,
      totalSteps: sch.waypointsCount || 4,
      currentStepNameVI: 'Kiểm tra điểm chốt 1',
      currentStepNameEN: 'Point 1 scan verification',
      batteryPercent: 92,
      speedMps: 0.4,
      elapsedSeconds: 0,
      estRemainingSeconds: (sch.waypointsCount || 4) * 45,
      mode: sch.mode,
      stepProgressPercent: 20
    };
    setActiveExecution(newExec);

    // Record in history audit log
    const newHistItem: ExecutionHistoryItem = {
      id: `hist_${Date.now()}`,
      scheduleId: sch.id,
      workflowId: sch.workflowId,
      titleVI: `${sch.nameVI} (Chạy Ngay)`,
      titleEN: `${sch.nameEN} (Manual Run)`,
      workflowName: sch.workflowName || sch.nameEN,
      robotId: 'OTTO-AMR-01',
      startTime: t('common:justNow'),
      duration: '4m 10s',
      status: 'SUCCESS',
      completedSteps: sch.waypointsCount || 4,
      totalSteps: sch.waypointsCount || 4,
      triggerType: 'manual',
      summaryVI: `Đã kích hoạt bằng nút Chạy Ngay. Kịch bản "${sch.workflowName || sch.nameVI}" hoàn tất tốt.`,
      summaryEN: `Triggered via Run Now. Workflow "${sch.workflowName || sch.nameEN}" executed.`
    };
    setHistoryList(prev => [newHistItem, ...prev]);

    showToast(
      lang === 'vi'
        ? `Đã điều động robot thực hiện ngay nhiệm vụ: "${sch.nameVI}"!`
        : `Dispatched HSMIBot on immediate mission: "${sch.nameEN}"!`
    );
  };

  // Run Now from Workflow Orchestrator
  const handleRunWorkflowNow = (wf: WorkflowDefinition) => {
    const newExec: ExecutionState = {
      missionId: `exec_${Date.now()}`,
      workflowId: wf.id,
      titleVI: wf.name,
      titleEN: wf.name,
      workflowName: wf.name,
      robotId: 'OTTO-AMR-01',
      status: 'running',
      currentStepIndex: 1,
      totalSteps: wf.steps.length,
      currentStepNameVI: wf.steps[0]?.name || 'Khởi động bước 1',
      currentStepNameEN: wf.steps[0]?.name || 'Step 1 init',
      batteryPercent: 94,
      speedMps: 0.45,
      elapsedSeconds: 0,
      estRemainingSeconds: wf.steps.length * 45,
      mode: 'stealth',
      stepProgressPercent: Math.round((1 / wf.steps.length) * 100)
    };
    setActiveExecution(newExec);

    // Record in history audit log
    const newHistItem: ExecutionHistoryItem = {
      id: `hist_${Date.now()}`,
      workflowId: wf.id,
      titleVI: `${wf.name} (Khởi Chạy Trực Tiếp)`,
      titleEN: `${wf.name} (Direct Workflow Run)`,
      workflowName: wf.name,
      robotId: 'OTTO-AMR-01',
      startTime: t('common:justNow'),
      duration: '5m 30s',
      status: 'SUCCESS',
      completedSteps: wf.steps.length,
      totalSteps: wf.steps.length,
      triggerType: 'manual',
      summaryVI: `Đã khởi chạy kịch bản "${wf.name}". Robot thực thi hoàn tất ${wf.steps.length} bước an ninh.`,
      summaryEN: `Dispatched workflow "${wf.name}". Robot completed ${wf.steps.length} patrol steps.`
    };
    setHistoryList(prev => [newHistItem, ...prev]);

    // Switch to Active Schedules tab to monitor live patrol banner
    setSubTab('schedules');
    updateHash('schedules');
    showToast(
      lang === 'vi' 
        ? `Đã khởi chạy kịch bản "${wf.name}"! Chuyển tới Giám Sát Lịch Tuần Tra.` 
        : `Dispatched workflow "${wf.name}"! Navigated to Active Schedules monitoring.`
    );
  };

  // Execution Control Handler (Pause / Resume / Return to Dock) from Active Schedules
  const handleExecutionControl = (action: 'pause' | 'resume' | 'dock') => {
    setActiveExecution(prev => {
      if (action === 'pause') {
        const updatedSteps = (prev.steps || []).map(s => 
          s.order === prev.currentStepIndex ? { ...s, status: 'paused' as const } : s
        );
        showToast(t('common:robotPatrolPaused'));
        return { ...prev, status: 'paused', steps: updatedSteps };
      }
      if (action === 'resume') {
        const updatedSteps = (prev.steps || []).map(s => 
          s.order === prev.currentStepIndex ? { ...s, status: 'running' as const } : s
        );
        showToast(t('common:robotPatrolResumed'));
        return { ...prev, status: 'running', steps: updatedSteps };
      }
      if (action === 'dock') {
        showToast(t('common:returningRobotToDock'));
        return { ...prev, status: 'returning' };
      }
      return prev;
    });
  };

  const handleNavigateToOperatorControl = (_executionId?: string) => {
    setSubTab('operator');
    updateHash('operator');
  };

  // =========================================================================
  // CANONICAL WORKFLOW ROUTING HELPERS
  // =========================================================================

  // Navigate to Workflow Detail View (canonical route `/workflows/:workflowId`)
  const handleNavigateToWorkflowDetail = (workflowId?: string) => {
    const targetId = workflowId || 'wf_fire_security';
    setSelectedWorkflowId(targetId);
    setWorkflowOrchestratorMode('detail');
    setSubTab('orchestrator');
    updateHash(`workflows/${targetId}`);
  };

  // Navigate to Workflow Edit in Builder (canonical route `/workflows/:workflowId/edit`)
  const handleNavigateToWorkflowEdit = (workflowId: string) => {
    setSelectedWorkflowId(workflowId);
    setWorkflowOrchestratorMode('builder');
    setWorkflowBuilderMode('edit');
    setSubTab('orchestrator');
    updateHash(`workflows/${workflowId}/edit`);
  };

  // Navigate to Create New Workflow (canonical route `/workflows/new`)
  const handleNavigateToWorkflowCreate = () => {
    setWorkflowOrchestratorMode('builder');
    setWorkflowBuilderMode('create');
    setSubTab('orchestrator');
    updateHash('workflows/new');
  };

  // Open full-page schedule builder with a specific workflow pre-selected
  const handleCreateScheduleForWorkflow = (wf: WorkflowDefinition) => {
    const blankForWf: PatrolSchedule = {
      id: `sch_${Date.now()}`,
      workflowId: wf.id,
      workflowName: wf.name,
      nameVI: `Lịch: ${wf.name}`,
      nameEN: `Schedule: ${wf.name}`,
      triggerType: 'time',
      triggerDisplayVI: '01:00 AM Hằng ngày',
      triggerDisplayEN: '01:00 AM Daily',
      time: '01:00 AM',
      frequencyVI: 'Hằng ngày (Mon-Sun)',
      frequencyEN: 'Daily (Mon-Sun)',
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      zonesVI: wf.steps.map(s => s.endpointName),
      zonesEN: wf.steps.map(s => s.endpointName),
      routeNameVI: `${wf.name} • ${wf.steps.length} Điểm`,
      routeNameEN: `${wf.name} • ${wf.steps.length} Waypoints`,
      waypointsCount: wf.steps.length,
      active: true,
      mode: 'stealth',
      lastRun: 'Chưa chạy',
      nextRun: '01:00 AM ngày mai',
      steps: wf.steps
    };
    // Add or prefill schedule
    setSchedules(prev => [blankForWf, ...prev]);
    setSelectedScheduleId(blankForWf.id);
    setScheduleBuilderMode('edit');
    setScheduleViewMode('builder');
    setSubTab('schedules');
    updateHash(`schedules/${blankForWf.id}/edit`);
  };

  return (
    <div className="w-full min-h-full bg-[#F8FAFC] pb-12">
      {/* Floating System Toast */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-white text-slate-800 px-4.5 py-3 rounded-2xl shadow-xl border border-slate-200 flex items-center space-x-2.5 text-xs font-bold animate-in fade-in slide-in-from-top-4 duration-150">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP SUB-NAVIGATION TABS */}
      <div className="max-w-7xl mx-auto px-6 pt-6 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-2.5 rounded-2xl border border-[#E2E8F0] shadow-xs">
          <div className="flex items-center space-x-1.5 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
            {/* Tab 1: Active Schedules */}
            <button
              type="button"
              id="tab-btn-active-schedules"
              onClick={() => {
                setSubTab('schedules');
                setScheduleViewMode('list');
                setSelectedScheduleId(null);
                updateHash('schedules');
              }}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer flex items-center space-x-2 border ${
                subTab === 'schedules'
                  ? 'bg-[#E0F2FE] text-[#0284C7] border-[#BAE6FD] shadow-xs'
                  : 'bg-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100/60 border-transparent'
              }`}
            >
              <CalendarClock className="w-4 h-4" />
              <span>{t('common:activeSchedules')}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                subTab === 'schedules'
                  ? 'bg-white text-[#0284C7] border border-[#BAE6FD]'
                  : 'bg-slate-200/80 text-slate-700'
              }`}>
                {schedules.length}
              </span>
            </button>

            {/* Tab 2: Dedicated Operator Control */}
            <button
              type="button"
              id="tab-btn-operator-control"
              onClick={() => {
                setSubTab('operator');
                updateHash('operator');
              }}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer flex items-center space-x-2 border ${
                subTab === 'operator'
                  ? 'bg-[#E0F2FE] text-[#0284C7] border-[#BAE6FD] shadow-xs'
                  : 'bg-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100/60 border-transparent'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>{t('common:operatorControl')}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                subTab === 'operator'
                  ? 'bg-white text-[#0284C7] border border-[#BAE6FD]'
                  : activeExecution.status === 'running' || activeExecution.status === 'paused'
                  ? 'bg-sky-100 text-[#0284C7] border border-sky-200'
                  : 'bg-slate-200/80 text-slate-700'
              }`}>
                {activeExecution.status === 'running' || activeExecution.status === 'paused' ? 1 : 0}
              </span>
            </button>

            {/* Tab 3: Canonical Workflow Orchestrator */}
            <button
              type="button"
              id="tab-btn-workflow-orchestrator"
              onClick={() => {
                setWorkflowOrchestratorMode('list');
                setSubTab('orchestrator');
                updateHash('workflows');
              }}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer flex items-center space-x-2 border ${
                subTab === 'orchestrator'
                  ? 'bg-[#E0F2FE] text-[#0284C7] border-[#BAE6FD] shadow-xs'
                  : 'bg-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100/60 border-transparent'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>{t('common:workflowOrchestrator')}</span>
              <span className="px-2 py-0.5 rounded-full bg-[#E0F2FE] text-[#0284C7] border border-[#BAE6FD] text-[10px] font-bold font-mono">
                OTTO AMR
              </span>
            </button>

            {/* Tab 4: Execution & Mission History */}
            <button
              type="button"
              id="tab-btn-execution-history"
              onClick={() => {
                setSubTab('history');
                updateHash('history');
              }}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer flex items-center space-x-2 border ${
                subTab === 'history'
                  ? 'bg-[#E0F2FE] text-[#0284C7] border-[#BAE6FD] shadow-xs'
                  : 'bg-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100/60 border-transparent'
              }`}
            >
              <History className="w-4 h-4" />
              <span>{t('common:executionMissionHistory')}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                subTab === 'history'
                  ? 'bg-white text-[#0284C7] border border-[#BAE6FD]'
                  : 'bg-slate-200/80 text-slate-700'
              }`}>
                {historyList.length}
              </span>
            </button>
          </div>

          <div className="hidden sm:flex items-center space-x-2 text-xs text-[#64748B] pr-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium">
              {t('common:ros2TaskEngineReady')}
            </span>
          </div>
        </div>
      </div>

      {/* RENDER CURRENT VIEW */}
      {subTab === 'operator' ? (
        /* OPERATOR CONTROL (Dedicated Runtime Monitoring & Intervention) */
        <OperatorControlView
          execution={activeExecution}
          onUpdateExecution={setActiveExecution}
          onBackToSchedules={() => {
            setSubTab('schedules');
            updateHash('schedules');
          }}
          onNavigateToWorkflow={handleNavigateToWorkflowDetail}
          onToast={showToast}
          lang={lang}
        />
      ) : subTab === 'orchestrator' ? (
        /* CANONICAL WORKFLOW ORCHESTRATOR (Single Source of Truth) */
        <div className="max-w-7xl mx-auto px-6 pt-4">
          <WorkflowOrchestratorView
            lang={lang}
            schedules={schedules}
            initialMode={workflowOrchestratorMode}
            initialBuilderMode={workflowBuilderMode}
            initialWorkflowId={selectedWorkflowId}
            onDeployToSchedule={(newSchedule) => {
              setSchedules((prev) => [newSchedule, ...prev]);
              setSelectedScheduleId(newSchedule.id);
              setScheduleViewMode('detail');
              setSubTab('schedules');
              updateHash(`schedules/${newSchedule.id}`);
            }}
            onRunWorkflowNow={handleRunWorkflowNow}
            onSelectSchedule={(schId) => {
              handleSelectScheduleForView(schId);
            }}
            onNavigateToSchedules={() => {
              setSubTab('schedules');
              setScheduleViewMode('list');
              updateHash('schedules');
            }}
            onCreateScheduleForWorkflow={handleCreateScheduleForWorkflow}
            onToast={showToast}
          />
        </div>
      ) : subTab === 'history' ? (
        /* EXECUTION & MISSION HISTORY AUDIT LOG */
        <div className="max-w-7xl mx-auto px-6 pt-4">
          <ExecutionHistoryView
            historyList={historyList}
            lang={lang}
            onNavigateToWorkflow={handleNavigateToWorkflowDetail}
            onRunAgain={(item) => {
              const sch = schedules.find((s) => s.id === item.scheduleId);
              if (sch) {
                handleRunScheduleNow(sch);
                setSubTab('schedules');
                updateHash('schedules');
              } else {
                showToast(
                  lang === 'vi'
                    ? `Đã khởi chạy lại nhiệm vụ "${item.titleVI}"!`
                    : `Re-dispatched mission "${item.titleEN}"!`
                );
              }
            }}
          />
        </div>
      ) : scheduleViewMode === 'detail' && selectedScheduleId ? (
        /* FULL-PAGE SCHEDULE DETAIL VIEW */
        <div className="max-w-7xl mx-auto px-6 pt-4">
          {(() => {
            const currentSchedule = schedules.find(s => s.id === selectedScheduleId);
            if (!currentSchedule) {
              return (
                <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
                  <p className="text-slate-500 mb-4">
                    {t('common:scheduleNotFound')}
                  </p>
                  <button
                    type="button"
                    onClick={handleBackToScheduleList}
                    className="px-4 py-2 bg-sky-600 text-white rounded-xl font-bold text-xs"
                  >
                    {t('common:backToList')}
                  </button>
                </div>
              );
            }
            const linkedTemplate =
              workflowTemplates.find(w => w.id === currentSchedule.workflowId) ||
              INITIAL_WORKFLOWS.find(w => w.id === currentSchedule.workflowId);
            return (
              <ScheduleDetailView
                schedule={currentSchedule}
                workflowTemplate={linkedTemplate}
                onBack={handleBackToScheduleList}
                onEdit={handleSelectScheduleForEdit}
                onDuplicate={handleDuplicateSchedule}
                onDelete={handleDeleteSchedule}
                onToggleActive={handleToggleScheduleActive}
                onRunNow={handleRunScheduleNow}
                onViewWorkflowTemplate={(wfId) => handleNavigateToWorkflowDetail(wfId)}
                lang={lang}
              />
            );
          })()}
        </div>
      ) : scheduleViewMode === 'builder' ? (
        /* FULL-PAGE SCHEDULE BUILDER (Create / Edit) */
        <div className="max-w-7xl mx-auto px-6 pt-4">
          <ScheduleBuilderView
            mode={scheduleBuilderMode}
            schedule={
              scheduleBuilderMode === 'edit'
                ? schedules.find(s => s.id === selectedScheduleId) || null
                : null
            }
            onSave={handleSaveSchedule}
            onCancel={handleBackToScheduleList}
            lang={lang}
          />
        </div>
      ) : (
        /* ACTIVE SCHEDULES & LIVE MISSION MONITORING (List View) */
        <PatrolHubScreenA
          schedules={schedules}
          onSelectSchedule={handleSelectScheduleForView}
          onEditSchedule={handleSelectScheduleForEdit}
          onCreateNewSchedule={handleCreateNewSchedule}
          onToggleScheduleActive={handleToggleScheduleActive}
          onRunNow={handleRunScheduleNow}
          onDeleteSchedule={handleDeleteSchedule}
          onNavigateToWorkflow={handleNavigateToWorkflowDetail}
          activeExecution={activeExecution}
          onExecutionControl={handleExecutionControl}
          onNavigateToOperatorControl={handleNavigateToOperatorControl}
          lang={lang}
        />
      )}
    </div>
  );
};

export { MissionCoordinationView as MissionCoordinationPage };
