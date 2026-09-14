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
} from './workflow/workflowTypes';
import { WorkflowService } from './workflow/workflowService';
import { INITIAL_WORKFLOWS } from './workflow/initialData';
import { WorkflowTimeline } from './workflow/WorkflowTimeline';
import { WorkflowBuilder } from './workflow/WorkflowBuilder';
import { StepInspector } from './workflow/StepInspector';
import { RoutePreview } from './workflow/RoutePreview';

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
    return isCreate ? (lang === 'vi' ? 'Tuần Tra Ban Đêm Sentry' : 'Night Security Sweep') : '';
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
      setNameVI(lang === 'vi' ? `Lịch: ${template.name}` : `Schedule: ${template.name}`);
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
      name: lang === 'vi' ? `Bước ${type} ${newIdx}` : `${type} Step ${newIdx}`,
      endpointId: defaultEp.id,
      endpointName: lang === 'vi' ? defaultEp.nameVI : defaultEp.nameEN,
      x: defaultEp.x,
      y: defaultEp.y,
      dwellSeconds: type === 'NAVIGATE' ? 0 : 15,
      speedLimit: 0.5,
      configSummary: lang === 'vi' 
        ? `Cấu hình bước ${type} tại ${defaultEp.nameVI}` 
        : `${type} task configured for ${defaultEp.nameEN}`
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
      name: `${source.name} ${lang === 'vi' ? '(Bản sao)' : '(Copy)'}`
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
        lang === 'vi'
          ? 'Vui lòng nhập tên cho lịch tuần tra.'
          : 'Please enter a name for the schedule.'
      );
      return;
    }

    if (steps.length === 0) {
      setValidationError(
        lang === 'vi'
          ? 'Vui lòng chọn 1 Workflow Template hoặc tự thêm ít nhất 1 bước tuần tra.'
          : 'Please select a Workflow Template or add at least 1 step.'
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
      lastRun: schedule?.lastRun || (lang === 'vi' ? 'Chưa chạy' : 'Never'),
      nextRun: activateImmediately
        ? triggerType === 'time'
          ? `${time} ${lang === 'vi' ? 'ngày mai' : 'tomorrow'}`
          : (lang === 'vi' ? 'Khi kích hoạt' : 'Upon trigger')
        : (lang === 'vi' ? 'Tạm dừng' : 'Paused'),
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
              ? lang === 'vi'
                ? 'Quay lại danh sách lịch'
                : 'Back to Schedules'
              : lang === 'vi'
              ? 'Quay lại xem chi tiết'
              : 'Back to Detail'}
          </span>
        </button>

        <span className="text-[11px] font-mono text-slate-400 font-semibold">
          {isCreate
            ? lang === 'vi'
              ? 'Tạo lịch mới'
              : 'Create New Schedule'
            : `${lang === 'vi' ? 'Chỉnh sửa lịch:' : 'Edit Schedule:'} ${schedule?.id}`}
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
                  ? lang === 'vi'
                    ? 'THIẾT LẬP LỊCH TUẦN TRA MỚI'
                    : 'NEW PATROL SCHEDULE BUILDER'
                  : lang === 'vi'
                  ? 'CHỈNH SỬA CẤU HÌNH LỊCH TUẦN TRA'
                  : 'EDIT PATROL SCHEDULE'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'vi'
                ? 'Cấu hình trigger, thời gian định kỳ và nạp kịch bản mẫu hoặc tự thiết kế các bước thực thi'
                : 'Configure trigger timing, load template workflow or define custom steps'}
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition shadow-2xs cursor-pointer"
            >
              {lang === 'vi' ? 'Hủy' : 'Cancel'}
            </button>

            <button
              type="button"
              id="btn-save-draft-schedule"
              onClick={() => handleSave(false)}
              className="px-3.5 py-1.5 text-xs font-bold text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded-xl transition shadow-2xs cursor-pointer flex items-center space-x-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>{lang === 'vi' ? 'Lưu tạm dừng' : 'Save Inactive'}</span>
            </button>

            <button
              type="button"
              id="btn-save-activate-schedule"
              onClick={() => handleSave(true)}
              className="px-4 py-1.5 text-xs font-bold text-white bg-[#0284C7] hover:bg-sky-700 rounded-xl transition shadow-xs shadow-sky-500/20 cursor-pointer flex items-center space-x-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Lưu & Kích hoạt' : 'Save & Activate'}</span>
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
                {lang === 'vi' ? 'TÊN LỊCH TUẦN TRA (TIẾNG VIỆT) *' : 'PATROL SCHEDULE NAME (VI) *'}
              </label>
              <input
                type="text"
                id="input-schedule-name-vi"
                value={nameVI}
                onChange={e => {
                  setNameVI(e.target.value);
                  if (validationError) setValidationError('');
                }}
                placeholder={lang === 'vi' ? 'Ví dụ: Tuần Tra An Ninh Đêm 01:00 AM' : 'e.g., Night Patrol Loop 01:00 AM'}
                className="w-full text-xs font-bold text-[#0F172A] border border-[#CBD5E1] rounded-xl px-3 py-2 focus:outline-hidden focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition bg-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
                {lang === 'vi' ? 'TÊN TIẾNG ANH' : 'ENGLISH NAME'}
              </label>
              <input
                type="text"
                id="input-schedule-name-en"
                value={nameEN}
                onChange={e => setNameEN(e.target.value)}
                placeholder={lang === 'vi' ? 'Ví dụ: Night Patrol Loop' : 'e.g. Night Patrol Loop'}
                className="w-full text-xs font-semibold text-[#0F172A] border border-[#CBD5E1] rounded-xl px-3 py-2 focus:outline-hidden focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition bg-white"
              />
            </div>
          </div>

          {/* Col 2: WORKFLOW TEMPLATE OPTION DROPDOWN */}
          <div className="lg:col-span-4 space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono flex items-center justify-between">
                <span>{lang === 'vi' ? 'CHỌN KỊCH BẢN MẪU' : 'WORKFLOW TEMPLATE OPTION'}</span>
                <span className="text-[10px] text-[#0284C7] font-semibold">
                  {lang === 'vi' ? 'Từ bộ điều phối' : 'From Orchestrator'}
                </span>
              </label>
              <select
                id="select-workflow-template"
                value={selectedTemplateId}
                onChange={e => handleSelectTemplate(e.target.value)}
                className="w-full text-xs font-bold text-[#0F172A] border border-[#CBD5E1] rounded-xl px-3 py-2 focus:outline-hidden focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition bg-white cursor-pointer"
              >
                <option value="">
                  {lang === 'vi'
                    ? '-- Không chọn / Tự tạo quy trình từ đầu --'
                    : '-- None / Custom Workflow From Scratch --'}
                </option>
                {workflowTemplates.map(wf => (
                  <option key={wf.id} value={wf.id}>
                    [{wf.type}] {wf.name} ({wf.steps.length} {lang === 'vi' ? 'bước' : 'steps'})
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                {lang === 'vi'
                  ? 'Khi chọn kịch bản mẫu, toàn bộ dữ liệu bước và tọa độ sẽ được nạp tự động, bạn có thể chỉnh sửa tùy thích.'
                  : 'Selecting a template loads its tasks and endpoints automatically. You can freely customize them.'}
              </p>
            </div>

            {/* Security Mode Selector */}
            <div>
              <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
                {lang === 'vi' ? 'CHẾ ĐỘ AN NINH ROBOT' : 'SECURITY OPERATING MODE'}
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
                  {lang === 'vi' ? 'LOẠI KÍCH HOẠT' : 'TRIGGER TYPE'}
                </label>
                <select
                  value={triggerType}
                  onChange={e => setTriggerType(e.target.value as any)}
                  className="w-full text-xs font-bold text-[#0F172A] border border-[#CBD5E1] rounded-xl px-2.5 py-2 focus:outline-hidden focus:border-[#0284C7] transition bg-white cursor-pointer"
                >
                  <option value="time">{lang === 'vi' ? 'Giờ Cố Định' : 'Fixed Time'}</option>
                  <option value="away_mode">{lang === 'vi' ? 'Chế Độ Vắng Nhà' : 'Away Mode'}</option>
                  <option value="recurring">{lang === 'vi' ? 'Lặp Định Kỳ' : 'Recurring Interval'}</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
                  {lang === 'vi' ? 'GIỜ / CHU KỲ' : 'TIME / INTERVAL'}
                </label>
                <input
                  type="text"
                  value={time}
                  onChange={e => setTime(e.target.value)}
                  placeholder={lang === 'vi' ? '01:00 AM hoặc Mỗi 2 giờ' : '01:00 AM or Every 2 hours'}
                  className="w-full text-xs font-bold text-[#0F172A] border border-[#CBD5E1] rounded-xl px-2.5 py-2 focus:outline-hidden focus:border-[#0284C7] transition bg-white"
                />
              </div>
            </div>

            {/* Days of Week buttons */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider font-mono">
                  {lang === 'vi' ? 'NGÀY LẶP LẠI TRONG TUẦN' : 'DAYS OF WEEK'}
                </label>
                <div className="flex space-x-1 text-[10px] text-slate-500 font-mono">
                  <button
                    type="button"
                    onClick={() => handleSetPresetDays('all')}
                    className="hover:text-[#0284C7] underline cursor-pointer"
                  >
                    {lang === 'vi' ? 'Tất cả' : 'All'}
                  </button>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => handleSetPresetDays('weekdays')}
                    className="hover:text-[#0284C7] underline cursor-pointer"
                  >
                    {lang === 'vi' ? 'T2-T6' : 'Mon-Fri'}
                  </button>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => handleSetPresetDays('weekends')}
                    className="hover:text-[#0284C7] underline cursor-pointer"
                  >
                    {lang === 'vi' ? 'T7-CN' : 'Sat-Sun'}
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
