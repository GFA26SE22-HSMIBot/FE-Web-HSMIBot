import React from 'react';
import {
  ArrowLeft,
  Edit3,
  Play,
  Copy,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Clock,
  Shield,
  Layers,
  CheckCircle2,
  Compass,
  Eye,
  Flame,
  Volume2,
  Package,
  GitBranch,
  BatteryCharging,
  Calendar,
  AlertCircle
} from 'lucide-react';
import { Language, PatrolSchedule } from '../../../types';
import { WorkflowDefinition, STEP_TYPE_METAS, StepType, WorkflowStepItem } from './workflow/workflowTypes';
import { RoutePreview } from './workflow/RoutePreview';
import { INITIAL_WORKFLOWS } from './workflow/initialData';

interface ScheduleDetailViewProps {
  schedule: PatrolSchedule;
  workflowTemplate?: WorkflowDefinition | null;
  onBack: () => void;
  onEdit: (scheduleId: string) => void;
  onDuplicate: (schedule: PatrolSchedule) => void;
  onDelete: (scheduleId: string) => void;
  onToggleActive: (scheduleId: string) => void;
  onRunNow: (schedule: PatrolSchedule) => void;
  onViewWorkflowTemplate?: (workflowId: string) => void;
  lang: Language;
}

export const ScheduleDetailView: React.FC<ScheduleDetailViewProps> = ({
  schedule,
  workflowTemplate,
  onBack,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleActive,
  onRunNow,
  onViewWorkflowTemplate,
  lang = 'vi'
}) => {
  const isActive = schedule.active;
  const name = lang === 'vi' ? schedule.nameVI : schedule.nameEN;

  // Resolve linked workflow template with robust multi-strategy fallback
  const effectiveTemplate: WorkflowDefinition =
    (workflowTemplate && workflowTemplate.steps && workflowTemplate.steps.length > 0 ? workflowTemplate : undefined) ||
    INITIAL_WORKFLOWS.find(w => w.id === schedule.workflowId) ||
    INITIAL_WORKFLOWS.find(w => w.name.toLowerCase() === (schedule.workflowName || '').toLowerCase()) ||
    INITIAL_WORKFLOWS.find(w => (schedule.nameVI || '').toLowerCase().includes(w.name.toLowerCase()) || (schedule.nameEN || '').toLowerCase().includes(w.name.toLowerCase())) ||
    INITIAL_WORKFLOWS.find(w => {
      const sName = ((schedule.nameVI || '') + ' ' + (schedule.nameEN || '')).toLowerCase();
      if (sName.includes('đêm') || sName.includes('night')) return w.id === 'wf_night_security';
      if (sName.includes('vắng') || sName.includes('away')) return w.id === 'wf_away_patrol';
      if (sName.includes('bếp') || sName.includes('cháy') || sName.includes('fire') || sName.includes('kitchen')) return w.id === 'wf_fire_security';
      if (sName.includes('thuốc') || sName.includes('giao') || sName.includes('delivery')) return w.id === 'wf_service_delivery';
      return false;
    }) ||
    INITIAL_WORKFLOWS[0];

  // Retrieve steps either from customized schedule.steps or from the linked workflowTemplate.steps
  const steps: WorkflowStepItem[] = (schedule.steps && schedule.steps.length > 0)
    ? schedule.steps
    : (effectiveTemplate?.steps && effectiveTemplate.steps.length > 0)
    ? effectiveTemplate.steps
    : INITIAL_WORKFLOWS[0].steps;

  // Resolved zones and route name
  const rawZones = (lang === 'vi' ? schedule.zonesVI : schedule.zonesEN) || [];
  const zones: string[] = rawZones.length > 0
    ? rawZones
    : Array.from(new Set(steps.map(s => s.endpointName)));

  const templateName = (lang === 'vi' ? (effectiveTemplate?.nameVI || effectiveTemplate?.name) : (effectiveTemplate?.nameEN || effectiveTemplate?.name)) || schedule.workflowName || (lang === 'vi' ? 'Tuần tra an ninh ca đêm' : 'Night Security Sweep');
  const templateId = schedule.workflowId || effectiveTemplate?.id || 'wf_night_security';

  const routeName = (lang === 'vi' ? schedule.routeNameVI : schedule.routeNameEN) ||
    `${templateName} • ${steps.length} ${lang === 'vi' ? 'Điểm' : 'Waypoints'}`;

  const getStepIcon = (type: StepType) => {
    switch (type) {
      case 'NAVIGATE':
        return <Compass className="w-4 h-4 text-slate-600" />;
      case 'SECURITY_SCAN':
        return <Eye className="w-4 h-4 text-indigo-600" />;
      case 'ENVIRONMENT_SENSE':
        return <Flame className="w-4 h-4 text-orange-600" />;
      case 'INTERACT_ALERT':
        return <Volume2 className="w-4 h-4 text-purple-600" />;
      case 'SERVICE_DELIVER':
        return <Package className="w-4 h-4 text-cyan-600" />;
      case 'CONDITIONAL_BRANCH':
        return <GitBranch className="w-4 h-4 text-amber-600" />;
      case 'DOCK_CHARGE':
        return <BatteryCharging className="w-4 h-4 text-emerald-600" />;
      default:
        return <Layers className="w-4 h-4 text-slate-600" />;
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. TOP HEADER & BREADCRUMBS */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          {/* Breadcrumb Navigation */}
          <div className="flex items-center space-x-2 text-xs">
            <button
              type="button"
              onClick={onBack}
              className="text-slate-500 hover:text-[#0284C7] font-medium transition cursor-pointer flex items-center space-x-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Quay lại danh sách lịch' : 'Back to Schedules'}</span>
            </button>
            <span className="text-slate-300">/</span>
            <span className="text-slate-400 font-mono text-[11px]">{schedule.id}</span>
            <span className="text-slate-300">/</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-50 text-[#0284C7] border border-sky-200">
              {lang === 'vi' ? 'Chế độ xem' : 'View Mode'}
            </span>
          </div>

          {/* Schedule Title & Badges */}
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              {name}
            </h1>

            {/* Mode Badge */}
            <span
              className={`px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider uppercase border ${
                schedule.mode === 'stealth'
                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                  : schedule.mode === 'deterrent'
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-sky-50 text-sky-700 border-sky-200'
              }`}
            >
              {lang === 'vi' 
                ? (schedule.mode === 'stealth' ? 'CHẾ ĐỘ TÀNG HÌNH' : schedule.mode === 'deterrent' ? 'CHẾ ĐỘ RĂN ĐE' : 'CHẾ ĐỘ TIÊU CHUẨN')
                : `${(schedule.mode || 'STANDARD').toUpperCase()} MODE`}
            </span>

            {/* Active Status Badge */}
            <span
              className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                isActive
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isActive ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              <span>{isActive ? (lang === 'vi' ? 'HOẠT ĐỘNG' : 'ACTIVE') : (lang === 'vi' ? 'TẠM DỪNG' : 'INACTIVE')}</span>
            </span>

            {/* Workflow Template Indicator */}
            <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-mono font-semibold border border-slate-200 flex items-center space-x-1">
              <Layers className="w-3 h-3 text-[#0284C7]" />
              <span>{lang === 'vi' ? 'Kịch bản mẫu:' : 'Template:'} {templateName}</span>
            </span>
          </div>

          {/* Subtitle / Route summary */}
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
            {routeName} • {steps.length} {lang === 'vi' ? 'bước tuần tra' : 'patrol steps'}
          </p>
        </div>

        {/* Top Actions: Edit Schedule, Run Now, Duplicate, Toggle Active, Delete */}
        <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-0 shrink-0">
          {/* PRIMARY ACTION: EDIT SCHEDULE */}
          <button
            type="button"
            id="btn-edit-schedule-view"
            onClick={() => onEdit(schedule.id)}
            className="px-4 py-2 bg-[#0284C7] hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-2 shadow-sm shadow-sky-500/20 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Chỉnh sửa lịch' : 'Edit Schedule'}</span>
          </button>

          {/* RUN NOW BUTTON */}
          <button
            type="button"
            id="btn-run-schedule-now-view"
            onClick={() => onRunNow(schedule)}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-sm shadow-emerald-600/20 cursor-pointer"
            title={lang === 'vi' ? 'Thực thi ngay lịch tuần tra này trên robot' : 'Execute this patrol schedule on robot now'}
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>{lang === 'vi' ? 'Chạy ngay' : 'Run Now'}</span>
          </button>

          {/* DUPLICATE */}
          <button
            type="button"
            onClick={() => onDuplicate(schedule)}
            className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
            title={lang === 'vi' ? 'Nhân bản lịch tuần tra này' : 'Duplicate this schedule'}
          >
            <Copy className="w-3.5 h-3.5 text-slate-500" />
            <span>{lang === 'vi' ? 'Nhân bản' : 'Duplicate'}</span>
          </button>

          {/* ACTIVATE / DEACTIVATE */}
          <button
            type="button"
            onClick={() => onToggleActive(schedule.id)}
            className={`p-2 rounded-xl border transition cursor-pointer ${
              isActive
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
            }`}
            title={lang === 'vi' ? (isActive ? 'Đang hoạt động (Bấm để tạm dừng)' : 'Đang tạm dừng (Bấm để kích hoạt)') : (isActive ? 'Active (Click to pause)' : 'Paused (Click to activate)')}
          >
            {isActive ? <ToggleRight className="w-5 h-5 text-emerald-600" /> : <ToggleLeft className="w-5 h-5 text-slate-400" />}
          </button>

          {/* DELETE */}
          <button
            type="button"
            onClick={() => {
              if (confirm(lang === 'vi' ? `Xác nhận xóa lịch tuần tra "${name}"?` : `Delete schedule "${name}"?`)) {
                onDelete(schedule.id);
              }
            }}
            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-xl transition cursor-pointer"
            title={lang === 'vi' ? 'Xóa lịch tuần tra' : 'Delete patrol schedule'}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. METRICS & OPERATIONAL CONTEXT GRID */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Metric 1: Step Count */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
            {lang === 'vi' ? 'Số Bước Thực Thi' : 'Number of Steps'}
          </span>
          <div className="text-2xl font-black text-slate-900 mt-1 flex items-baseline space-x-1.5">
            <span>{steps.length}</span>
            <span className="text-xs font-semibold text-slate-500 font-sans">{lang === 'vi' ? 'bước tuần tự' : 'steps'}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {lang === 'vi' ? 'Đã liên kết và cấu hình' : 'Configured task pipeline'}
          </div>
        </div>

        {/* Metric 2: Trigger & Time */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
            {lang === 'vi' ? 'Kích Hoạt / Thời Gian' : 'Trigger / Time'}
          </span>
          <div className="text-sm font-black text-[#0284C7] mt-1.5 flex items-center space-x-1.5">
            <Clock className="w-4 h-4 text-[#0284C7]" />
            <span className="truncate">{lang === 'vi' ? schedule.triggerDisplayVI : schedule.triggerDisplayEN}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {lang === 'vi' ? schedule.frequencyVI : schedule.frequencyEN}
          </div>
        </div>

        {/* Metric 3: Active Days of Week */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
            {lang === 'vi' ? 'Ngày Áp Dụng' : 'Active Days'}
          </span>
          <div className="flex flex-wrap gap-1 mt-1.5">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => {
              const isSelected = schedule.days?.includes(day);
              return (
                <span
                  key={day}
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold ${
                    isSelected
                      ? 'bg-sky-100 text-[#0284C7] border border-sky-200'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {day}
                </span>
              );
            })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            {schedule.days?.length || 7}/7 {lang === 'vi' ? 'ngày trong tuần' : 'days/week'}
          </div>
        </div>

        {/* Metric 4: Last Run / Next Run */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
            {lang === 'vi' ? 'Trạng Thái Chạy' : 'Run Schedule'}
          </span>
          <div className="text-xs font-black text-slate-800 mt-1.5 flex items-center space-x-1.5">
            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
            <span>{lang === 'vi' ? 'Lần tới:' : 'Next:'} {schedule.nextRun || '—'}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            {lang === 'vi' ? 'Lần trước:' : 'Last:'} {schedule.lastRun || (lang === 'vi' ? 'Chưa chạy' : 'Never')}
          </div>
        </div>
      </div>

      {/* 3. LINKED WORKFLOW TEMPLATE INFO */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <Layers className="w-4 h-4 text-[#0284C7]" />
            <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
              {lang === 'vi' ? 'Kịch bản mẫu liên kết' : 'Linked Workflow Template'}
            </h3>
          </div>

          {templateId && onViewWorkflowTemplate && (
            <button
              type="button"
              onClick={() => onViewWorkflowTemplate(templateId)}
              className="text-xs text-[#0284C7] hover:text-sky-800 font-bold transition flex items-center space-x-1 cursor-pointer"
            >
              <span>{lang === 'vi' ? 'Xem kịch bản gốc tại bộ điều phối' : 'View Template in Orchestrator'}</span>
              <span>→</span>
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-700">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <span className="text-[10px] text-slate-400 font-mono font-bold uppercase block">
              {lang === 'vi' ? 'Tên kịch bản mẫu' : 'Template Name'}
            </span>
            <span className="font-bold text-slate-800 text-sm mt-0.5 block">
              {templateName}
            </span>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <span className="text-[10px] text-slate-400 font-mono font-bold uppercase block">
              {lang === 'vi' ? 'Mã định danh' : 'Workflow ID'}
            </span>
            <span className="font-mono text-slate-700 mt-0.5 block">
              {templateId}
            </span>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <span className="text-[10px] text-slate-400 font-mono font-bold uppercase block">
              {lang === 'vi' ? 'Các khu vực tuần tra' : 'Patrol Zones'}
            </span>
            <div className="flex flex-wrap gap-1 mt-1">
              {zones.map((zone, idx) => (
                <span key={idx} className="text-[10px] px-1.5 py-0.5 bg-white rounded border border-slate-200 text-slate-700">
                  {zone}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4. WORKFLOW STEPS PIPELINE LIST & 2D MAP PREVIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Ordered Steps Cards */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                {lang === 'vi' ? 'Danh Sách Các Bước Thực Thi Của Lịch' : 'Patrol Execution Steps'}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {lang === 'vi' ? 'Robot sẽ lần lượt thực hiện tuần tự các bước này khi lịch kích hoạt' : 'Robot executes these sequential tasks upon schedule trigger'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onEdit(schedule.id)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Chỉnh sửa bước' : 'Edit Steps'}</span>
            </button>
          </div>

          {steps.length === 0 ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
              <AlertCircle className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              <p className="text-xs font-semibold">
                {lang === 'vi' ? 'Lịch này chưa có bước tuần tra nào.' : 'This schedule has no steps configured.'}
              </p>
              <button
                type="button"
                onClick={() => onEdit(schedule.id)}
                className="mt-3 px-3.5 py-1.5 bg-[#0284C7] text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                {lang === 'vi' ? 'Thêm bước tuần tra' : 'Add Patrol Steps'}
              </button>
            </div>
          ) : (
            <div className="space-y-3 relative">
              {/* Connecting vertical line */}
              <div className="absolute top-5 bottom-5 left-5 w-0.5 bg-slate-200 z-0" />

              {steps.map((step, idx) => {
                const meta = STEP_TYPE_METAS[step.type];
                const isConditional = step.type === 'CONDITIONAL_BRANCH';

                return (
                  <div
                    key={step.id || idx}
                    className="relative z-10 p-4 rounded-xl border border-slate-200 bg-white hover:border-sky-300 transition-shadow shadow-2xs flex items-start space-x-3.5"
                  >
                    {/* Step Number Circle */}
                    <div className="w-8 h-8 rounded-full bg-slate-100 border-2 border-white shadow-xs text-slate-800 flex items-center justify-center font-mono font-black text-xs shrink-0">
                      {idx + 1}
                    </div>

                    {/* Step Body */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center space-x-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase tracking-wider flex items-center space-x-1 ${meta?.badgeClass || 'bg-slate-100 text-slate-700'}`}>
                            {getStepIcon(step.type)}
                            <span>{lang === 'vi' ? (meta?.labelVI || step.type) : (meta?.labelEN || step.type)}</span>
                          </span>

                          <span className="text-xs font-extrabold text-slate-900 truncate">
                            {step.name}
                          </span>
                        </div>

                        {/* Endpoint badge */}
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[10px] font-bold border border-slate-200 shrink-0">
                          {step.endpointName}
                        </span>
                      </div>

                      {/* Config summary & Parameters */}
                      <div className="mt-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100 font-medium">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono mb-1">
                          <span>{lang === 'vi' ? 'Dừng:' : 'Dwell:'} <strong>{step.dwellSeconds}s</strong></span>
                          <span>{lang === 'vi' ? 'Tốc độ:' : 'Speed:'} <strong>{step.speedLimit} m/s</strong></span>
                          <span>{lang === 'vi' ? 'Tọa độ:' : 'Pos:'} <strong>({step.x}%, {step.y}%)</strong></span>
                        </div>
                        <p className="text-slate-800">{step.configSummary}</p>

                        {/* If conditional branch, show branching logic */}
                        {isConditional && step.conditionalConfig && (
                          <div className="mt-2 pt-2 border-t border-slate-200 text-[11px] font-mono space-y-1">
                            <div className="text-amber-800 font-bold">
                              {lang === 'vi' ? 'NẾU:' : 'IF:'} {step.conditionalConfig.ifCondition}
                              {step.conditionalConfig.secondCondition && ` OR ${step.conditionalConfig.secondCondition}`}
                            </div>
                            <div className="text-emerald-700">
                              ├── {lang === 'vi' ? 'ĐÚNG' : 'TRUE'} → {step.conditionalConfig.thenAction}
                            </div>
                            <div className="text-slate-600">
                              └── {lang === 'vi' ? 'SAI' : 'FALSE'} → {step.conditionalConfig.elseAction}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 5 cols: Route Spatial Preview Map */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center space-x-2 pb-3 mb-3 border-b border-slate-100">
              <Compass className="w-4 h-4 text-[#0284C7]" />
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                {lang === 'vi' ? 'Bản đồ lộ trình 2D' : '2D Route Map Preview'}
              </h3>
            </div>

            <RoutePreview
              steps={steps}
              selectedStepId={steps[0]?.id || ''}
              onSelectStep={() => {}}
              lang={lang}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
