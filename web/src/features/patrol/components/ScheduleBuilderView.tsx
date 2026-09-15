import { useAppTranslation } from '../../../i18n';
import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Save,
  Clock,
  Shield,
  Layers,
  Sparkles,
  AlertCircle,
  FileText,
  RotateCcw,
  Check
} from 'lucide-react';
import { Language, PatrolSchedule } from '../../../types';
import {
  WorkflowDefinition,
  WorkflowStepItem,
  StepType,
  PRESET_ENDPOINTS
} from '../workflow/workflowTypes';
import { WorkflowService } from '../workflow/workflowService';
import { INITIAL_WORKFLOWS } from '../workflow/initialData';
import { WorkflowTimeline } from '../workflow/WorkflowTimeline';
import { WorkflowBuilder } from '../workflow/WorkflowBuilder';
import { StepInspector } from '../workflow/StepInspector';
import { RoutePreview } from '../workflow/RoutePreview';

interface ScheduleBuilderViewProps {
  mode: 'create' | 'edit';
  schedule?: PatrolSchedule | null;
  onSave: (savedSchedule: PatrolSchedule) => void;
  onCancel: () => void;
  lang: Language;
}

const DAYS_OF_WEEK = [
  { id: 'Mon', labelVI: 'Thứ 2', labelEN: 'Mon' },
  { id: 'Tue', labelVI: 'Thứ 3', labelEN: 'Tue' },
  { id: 'Wed', labelVI: 'Thứ 4', labelEN: 'Wed' },
  { id: 'Thu', labelVI: 'Thứ 5', labelEN: 'Thu' },
  { id: 'Fri', labelVI: 'Thứ 6', labelEN: 'Fri' },
  { id: 'Sat', labelVI: 'Thứ 7', labelEN: 'Sat' },
  { id: 'Sun', labelVI: 'CN', labelEN: 'Sun' }
];

export const ScheduleBuilderView: React.FC<ScheduleBuilderViewProps> = ({
  mode,
  schedule,
  onSave,
  onCancel,
  lang = 'vi'
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  const isCreate = mode === 'create';

  // Available workflow templates from WorkflowService
  const [workflowTemplates, setWorkflowTemplates] = useState<WorkflowDefinition[]>(INITIAL_WORKFLOWS);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(() => {
    if (schedule?.workflowId) return schedule.workflowId;
    if (isCreate) return 'wf_night_security';
    return '';
  });

  // Schedule Metadata State
  const [nameVI, setNameVI] = useState<string>(() => {
    if (!isCreate && schedule?.nameVI) return schedule.nameVI;
    return isCreate ? (t('scheduler:nightSecuritySweep')) : '';
  });
  const [nameEN, setNameEN] = useState<string>(() => {
    if (!isCreate && schedule?.nameEN) return schedule.nameEN;
    return isCreate ? 'Night Security Sweep' : '';
  });
  const [triggerType, setTriggerType] = useState<'time' | 'away_mode' | 'recurring'>(
    schedule?.triggerType || 'time'
  );
  const [time, setTime] = useState<string>(schedule?.time || '01:00 AM');
  const [selectedDays, setSelectedDays] = useState<string[]>(
    schedule?.days && schedule.days.length > 0
      ? schedule.days
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  );
  const [securityMode, setSecurityMode] = useState<'stealth' | 'deterrent' | 'quick'>(
    schedule?.mode || 'stealth'
  );
  const [active, setActive] = useState<boolean>(schedule?.active !== false);

  // Workflow steps pipeline for this schedule
  const [steps, setSteps] = useState<WorkflowStepItem[]>(() => {
    if (!isCreate && schedule?.steps && schedule.steps.length > 0) {
      return schedule.steps;
    }
    const defaultTemplate =
      INITIAL_WORKFLOWS.find(w => w.id === schedule?.workflowId) ||
      INITIAL_WORKFLOWS[0];
    return defaultTemplate ? defaultTemplate.steps : [];
  });

  const [selectedStepId, setSelectedStepId] = useState<string>('');
  const [validationError, setValidationError] = useState<string>('');

  // Load workflow templates from WorkflowService
  useEffect(() => {
    const loadTemplates = async () => {
      try {
        const list = await WorkflowService.getWorkflows();
        setWorkflowTemplates(list);
        if (!isCreate && schedule?.workflowId) {
          setSelectedTemplateId(schedule.workflowId);
          // If schedule had no steps loaded yet, seed them from template
          if ((!schedule.steps || schedule.steps.length === 0)) {
            const matched = list.find(w => w.id === schedule.workflowId);
            if (matched && matched.steps && matched.steps.length > 0) {
              setSteps(matched.steps);
              setSelectedStepId(matched.steps[0].id);
            }
          }
        }
      } catch (e) {
        console.error('Failed to load workflow templates', e);
      }
    };
    loadTemplates();
  }, [isCreate, schedule]);

  // Set initial selected step id when steps change
  useEffect(() => {
    if (steps.length > 0 && (!selectedStepId || !steps.some(s => s.id === selectedStepId))) {
      setSelectedStepId(steps[0].id);
    }
  }, [steps, selectedStepId]);

  // Handler when user selects a Workflow Template from the Option dropdown
  const handleSelectTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    setValidationError('');

    if (!templateId) {
      // User chose "-- None / Blank (Tự tạo mới hoàn toàn) --"
      return;
    }

    const template = workflowTemplates.find(w => w.id === templateId);
    if (!template) return;

    // Load data from that workflow template into current schedule
    // Auto-fill name if user hasn't typed a custom one yet
    if (!nameVI.trim()) {
      setNameVI(t('scheduler:scheduleNamePrefix', { name: template.name }));
    }
    if (!nameEN.trim()) {
      setNameEN(`Schedule: ${template.name}`);
    }

    // Deep clone steps from template
    const clonedSteps: WorkflowStepItem[] = template.steps.map((st, idx) => ({
      ...st,
      id: `sch_step_${Date.now()}_${idx}`
    }));

    setSteps(clonedSteps);
    if (clonedSteps.length > 0) {
      setSelectedStepId(clonedSteps[0].id);
    }
  };

  // Step manipulation handlers (same as WorkflowBuilder)
  const handleSelectStep = (id: string) => {
    setSelectedStepId(id);
  };

  const handleUpdateStep = (id: string, partial: Partial<WorkflowStepItem>) => {
    setSteps(prev =>
      prev.map(step => (step.id === id ? { ...step, ...partial } : step))
    );
  };

  const handleAddStep = (type: StepType) => {
    const newIdx = steps.length + 1;
    const defaultEp = PRESET_ENDPOINTS[steps.length % PRESET_ENDPOINTS.length];
    const newStep: WorkflowStepItem = {
      id: `sch_step_${Date.now()}_${newIdx}`,
      order: newIdx,
      type,
      name: t('scheduler:stepTypeNameIndex', { type, index: newIdx }),
      endpointId: defaultEp.id,
      endpointName: lang === 'vi' ? defaultEp.nameVI : defaultEp.nameEN,
      x: defaultEp.x,
      y: defaultEp.y,
      dwellSeconds: type === 'NAVIGATE' ? 0 : 15,
      speedLimit: 0.5,
      configSummary: t('scheduler:stepConfigSummary', { type, endpoint: lang === 'vi' ? defaultEp.nameVI : defaultEp.nameEN })
    };

    setSteps(prev => [...prev, newStep]);
    setSelectedStepId(newStep.id);
  };

  const handleDuplicateStep = (id: string) => {
    const source = steps.find(s => s.id === id);
    if (!source) return;

    const dupStep: WorkflowStepItem = {
      ...source,
      id: `sch_step_${Date.now()}`,
      order: steps.length + 1,
      name: `${source.name} ${t('scheduler:copy')}`
    };

    setSteps(prev => [...prev, dupStep]);
    setSelectedStepId(dupStep.id);
  };

  const handleDeleteStep = (id: string) => {
    setSteps(prev => {
      const filtered = prev.filter(s => s.id !== id);
      return filtered.map((s, idx) => ({ ...s, order: idx + 1 }));
    });
    if (selectedStepId === id) {
      const remaining = steps.filter(s => s.id !== id);
      if (remaining.length > 0) {
        setSelectedStepId(remaining[0].id);
      } else {
        setSelectedStepId('');
      }
    }
  };

  const handleReorderStep = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= steps.length) return;

    const newSteps = [...steps];
    const [moved] = newSteps.splice(index, 1);
    newSteps.splice(targetIndex, 0, moved);

    const reordered = newSteps.map((s, idx) => ({ ...s, order: idx + 1 }));
    setSteps(reordered);
  };

  // Day toggle
  const handleToggleDay = (dayId: string) => {
    setSelectedDays(prev => {
      if (prev.includes(dayId)) {
        if (prev.length === 1) return prev;
        return prev.filter(d => d !== dayId);
      } else {
        return [...prev, dayId];
      }
    });
  };

  const handleSetPresetDays = (preset: 'all' | 'weekdays' | 'weekends') => {
    if (preset === 'all') {
      setSelectedDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    } else if (preset === 'weekdays') {
      setSelectedDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    } else if (preset === 'weekends') {
      setSelectedDays(['Sat', 'Sun']);
    }
  };

  // Save Schedule Handler
  const handleSave = (activateImmediately = true) => {
    if (!nameVI.trim()) {
      setValidationError(
        t('scheduler:pleaseEnterANameFor')
      );
      return;
    }

    if (steps.length === 0) {
      setValidationError(
        t('scheduler:pleaseSelectAWorkflowTemplate')
      );
      return;
    }

    const template = workflowTemplates.find(w => w.id === selectedTemplateId);

    const frequencyVI =
      selectedDays.length === 7
        ? 'Hàng ngày'
        : selectedDays.length === 5 && !selectedDays.includes('Sat') && !selectedDays.includes('Sun')
        ? 'Ngày trong tuần (T2 - T6)'
        : `Các ngày: ${selectedDays.map(d => DAYS_OF_WEEK.find(item => item.id === d)?.labelVI || d).join(', ')}`;

    const frequencyEN =
      selectedDays.length === 7
        ? 'Daily'
        : selectedDays.length === 5 && !selectedDays.includes('Sat') && !selectedDays.includes('Sun')
        ? 'Weekdays (Mon - Fri)'
        : `Days: ${selectedDays.map(d => DAYS_OF_WEEK.find(item => item.id === d)?.labelEN || d).join(', ')}`;

    const triggerDisplayVI =
      triggerType === 'away_mode'
        ? 'Khi bật chế độ vắng nhà'
        : triggerType === 'recurring'
        ? `${time} (Lặp định kỳ)`
        : `${time} (${frequencyVI})`;

    const triggerDisplayEN =
      triggerType === 'away_mode'
        ? 'On Away Mode Trigger'
        : triggerType === 'recurring'
        ? `${time} (Recurring)`
        : `${time} (${frequencyEN})`;

    const zones: string[] = Array.from(new Set(steps.map(s => s.endpointName)));

    const savedSchedule: PatrolSchedule = {
      id: schedule?.id || `sch_${Date.now()}`,
      workflowId: selectedTemplateId || template?.id || undefined,
      workflowName: template?.name || nameVI.trim(),
      nameVI: nameVI.trim(),
      nameEN: nameEN.trim() || nameVI.trim(),
      triggerType,
      triggerDisplayVI,
      triggerDisplayEN,
      time,
      frequencyVI,
      frequencyEN,
      days: selectedDays,
      zonesVI: zones.length > 0 ? zones : ['Cửa Chính', 'Phòng Khách', 'Bếp', 'Trạm Sạc'],
      zonesEN: zones.length > 0 ? zones : ['Main Door', 'Living Room', 'Kitchen', 'Dock'],
      routeNameVI: `${nameVI.trim()} • ${steps.length} Điểm`,
      routeNameEN: `${nameEN.trim() || nameVI.trim()} • ${steps.length} Waypoints`,
      waypointsCount: steps.length,
      active: activateImmediately,
      mode: securityMode,
      lastRun: schedule?.lastRun || (t('scheduler:never')),
      nextRun: activateImmediately
        ? triggerType === 'time'
          ? `${time} ${t('scheduler:tomorrow')}`
          : (t('scheduler:uponTrigger'))
        : (t('scheduler:paused_1')),
      steps: steps
    };

    onSave(savedSchedule);
  };

  const selectedStep = steps.find(s => s.id === selectedStepId) || steps[0] || null;

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden animate-in fade-in duration-200">
      {/* 1. TOP SUB-BAR WITH BACK NAVIGATION */}
      <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <button
          type="button"
          id="btn-back-from-schedule-builder"
          onClick={onCancel}
          className="text-xs text-slate-600 hover:text-[#0284C7] font-bold flex items-center space-x-1.5 cursor-pointer transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>
            {isCreate
              ? t('scheduler:backToSchedules')
              : t('scheduler:backToDetail')}
          </span>
        </button>

        <span className="text-[11px] font-mono text-slate-400 font-semibold">
          {isCreate
            ? t('scheduler:createNewSchedule')
            : `${t('scheduler:editSchedule_1')} ${schedule?.id}`}
        </span>
      </div>

      {/* 2. UNIFIED SCHEDULE HEADER & ACTION BUTTONS */}
      <div className="bg-white border-b border-[#E2E8F0] px-6 py-4 shadow-xs">
        {/* Actions row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center space-x-2">
              <Shield className="w-4 h-4 text-[#0284C7]" />
              <span>
                {isCreate
                  ? t('scheduler:newPatrolScheduleBuilder')
                  : t('scheduler:editPatrolSchedule')}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('scheduler:configureTriggerTimingLoadTemplate')}
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition shadow-2xs cursor-pointer"
            >
              {t('scheduler:cancel')}
            </button>

            <button
              type="button"
              id="btn-save-draft-schedule"
              onClick={() => handleSave(false)}
              className="px-3.5 py-1.5 text-xs font-bold text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded-xl transition shadow-2xs cursor-pointer flex items-center space-x-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>{t('scheduler:saveInactive')}</span>
            </button>

            <button
              type="button"
              id="btn-save-activate-schedule"
              onClick={() => handleSave(true)}
              className="px-4 py-1.5 text-xs font-bold text-white bg-[#0284C7] hover:bg-sky-700 rounded-xl transition shadow-xs shadow-sky-500/20 cursor-pointer flex items-center space-x-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{t('scheduler:saveActivate')}</span>
            </button>
          </div>
        </div>

        {/* Validation Error Alert */}
        {validationError && (
          <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="font-semibold">{validationError}</span>
          </div>
        )}

        {/* Form Fields Grid */}
        <div className="pt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Col 1: Schedule Names */}
          <div className="lg:col-span-4 space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
                {t('scheduler:patrolScheduleNameVi')}
              </label>
              <input
                type="text"
                id="input-schedule-name-vi"
                value={nameVI}
                onChange={e => {
                  setNameVI(e.target.value);
                  if (validationError) setValidationError('');
                }}
                placeholder={t('scheduler:egNightPatrolLoop0100')}
                className="w-full text-xs font-bold text-[#0F172A] border border-[#CBD5E1] rounded-xl px-3 py-2 focus:outline-hidden focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition bg-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
                {t('scheduler:englishName')}
              </label>
              <input
                type="text"
                id="input-schedule-name-en"
                value={nameEN}
                onChange={e => setNameEN(e.target.value)}
                placeholder={t('scheduler:egNightPatrolLoop')}
                className="w-full text-xs font-semibold text-[#0F172A] border border-[#CBD5E1] rounded-xl px-3 py-2 focus:outline-hidden focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition bg-white"
              />
            </div>
          </div>

          {/* Col 2: WORKFLOW TEMPLATE OPTION DROPDOWN */}
          <div className="lg:col-span-4 space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono flex items-center justify-between">
                <span>{t('scheduler:workflowTemplateOption')}</span>
                <span className="text-[10px] text-[#0284C7] font-semibold">
                  {t('scheduler:fromOrchestrator')}
                </span>
              </label>
              <select
                id="select-workflow-template"
                value={selectedTemplateId}
                onChange={e => handleSelectTemplate(e.target.value)}
                className="w-full text-xs font-bold text-[#0F172A] border border-[#CBD5E1] rounded-xl px-3 py-2 focus:outline-hidden focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition bg-white cursor-pointer"
              >
                <option value="">
                  {t('scheduler:noneCustomWorkflowFromScratch')}
                </option>
                {workflowTemplates.map(wf => (
                  <option key={wf.id} value={wf.id}>
                    [{wf.type}] {wf.name} ({wf.steps.length} {t('scheduler:steps')})
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                {t('scheduler:selectingATemplateLoadsIts')}
              </p>
            </div>

            {/* Security Mode Selector */}
            <div>
              <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
                {t('scheduler:securityOperatingMode')}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'stealth', labelVI: 'Tàng hình', labelEN: 'Stealth' },
                  { id: 'deterrent', labelVI: 'Răn đe', labelEN: 'Deterrent' },
                  { id: 'quick', labelVI: 'Nhanh', labelEN: 'Quick' }
                ].map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSecurityMode(m.id as any)}
                    className={`py-1.5 px-2 text-xs font-bold rounded-lg border transition cursor-pointer text-center ${
                      securityMode === m.id
                        ? 'bg-sky-50 text-[#0284C7] border-sky-300 shadow-2xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {lang === 'vi' ? m.labelVI : m.labelEN}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Col 3: Trigger & Days Schedule */}
          <div className="lg:col-span-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
                  {t('scheduler:triggerType')}
                </label>
                <select
                  value={triggerType}
                  onChange={e => setTriggerType(e.target.value as any)}
                  className="w-full text-xs font-bold text-[#0F172A] border border-[#CBD5E1] rounded-xl px-2.5 py-2 focus:outline-hidden focus:border-[#0284C7] transition bg-white cursor-pointer"
                >
                  <option value="time">{t('scheduler:fixedTime')}</option>
                  <option value="away_mode">{t('scheduler:awayMode')}</option>
                  <option value="recurring">{t('scheduler:recurringInterval')}</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
                  {t('scheduler:timeInterval')}
                </label>
                <input
                  type="text"
                  value={time}
                  onChange={e => setTime(e.target.value)}
                  placeholder={t('scheduler:0100AmOrEvery2')}
                  className="w-full text-xs font-bold text-[#0F172A] border border-[#CBD5E1] rounded-xl px-2.5 py-2 focus:outline-hidden focus:border-[#0284C7] transition bg-white"
                />
              </div>
            </div>

            {/* Days of Week buttons */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider font-mono">
                  {t('scheduler:daysOfWeek')}
                </label>
                <div className="flex space-x-1 text-[10px] text-slate-500 font-mono">
                  <button
                    type="button"
                    onClick={() => handleSetPresetDays('all')}
                    className="hover:text-[#0284C7] underline cursor-pointer"
                  >
                    {t('scheduler:all')}
                  </button>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => handleSetPresetDays('weekdays')}
                    className="hover:text-[#0284C7] underline cursor-pointer"
                  >
                    {t('scheduler:monfri')}
                  </button>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => handleSetPresetDays('weekends')}
                    className="hover:text-[#0284C7] underline cursor-pointer"
                  >
                    {t('scheduler:satsun')}
                  </button>
                </div>
              </div>
              <div className="flex items-center space-x-1">
                {DAYS_OF_WEEK.map(d => {
                  const isSelected = selectedDays.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => handleToggleDay(d.id)}
                      className={`flex-1 py-1.5 rounded-lg text-center text-[10px] font-bold font-mono transition cursor-pointer border ${
                        isSelected
                          ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-2xs'
                          : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                      }`}
                      title={lang === 'vi' ? d.labelVI : d.labelEN}
                    >
                      {lang === 'vi' ? d.labelVI : d.labelEN}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. HORIZONTAL PIPELINE FLOW TIMELINE */}
      <WorkflowTimeline
        steps={steps}
        selectedStepId={selectedStepId}
        onSelectStep={handleSelectStep}
        lang={lang}
      />

      {/* 4. MAIN WORK AREA: STEP CARDS BUILDER + STEP INSPECTOR + 2D ROUTE PREVIEW */}
      <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#F8FAFC]">
        {/* Left: Step Cards Builder (cols 7) */}
        <div className="lg:col-span-7">
          <WorkflowBuilder
            steps={steps}
            selectedStepId={selectedStepId}
            onSelectStep={handleSelectStep}
            onUpdateStep={handleUpdateStep}
            onAddStep={handleAddStep}
            onDuplicateStep={handleDuplicateStep}
            onDeleteStep={handleDeleteStep}
            onReorderStep={handleReorderStep}
            lang={lang}
          />
        </div>

        {/* Right: Step Inspector & Route Preview Map (cols 5) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Step Inspector (Properties Panel) */}
          <StepInspector
            step={selectedStep}
            onUpdateStep={handleUpdateStep}
            onSaveStep={() => {}}
            lang={lang}
          />

          {/* Route Preview 2D Map */}
          <RoutePreview
            steps={steps}
            selectedStepId={selectedStepId}
            onSelectStep={setSelectedStepId}
            lang={lang}
          />
        </div>
      </div>
    </div>
  );
};
