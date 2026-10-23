import { useAppTranslation } from '../../../i18n';
import { useAppDialog } from '../../../components/ui/AppDialogProvider';
import React from 'react';
import { 
  ArrowLeft, 
  Edit3, 
  Play, 
  Copy, 
  Trash2, 
  ToggleLeft, 
  ToggleRight, 
  CalendarClock, 
  Shield, 
  Clock, 
  Layers, 
  CheckCircle2, 
  AlertTriangle,
  Radio,
  ExternalLink,
  Plus,
  Compass,
  Eye,
  Flame,
  Volume2,
  Package,
  GitBranch,
  BatteryCharging,
  Info
} from 'lucide-react';
import { 
  WorkflowDefinition, 
  STEP_TYPE_METAS, 
  StepType 
} from './workflowTypes';
import { PatrolSchedule } from '../../../types';
import { RoutePreview } from './RoutePreview';

interface WorkflowDetailViewProps {
  workflow: WorkflowDefinition;
  schedules?: PatrolSchedule[];
  onBack: () => void;
  onEditWorkflow: (id: string) => void;
  onDuplicateWorkflow: (id: string) => void;
  onDeleteWorkflow?: (id: string) => void;
  onToggleStatus: (id: string) => void;
  onRunNow: (wf: WorkflowDefinition) => void;
  onCreateScheduleForWorkflow?: (wf: WorkflowDefinition) => void;
  onSelectSchedule?: (scheduleId: string) => void;
  lang?: 'vi' | 'en';
}

export const WorkflowDetailView: React.FC<WorkflowDetailViewProps> = ({
  workflow,
  schedules = [],
  onBack,
  onEditWorkflow,
  onDuplicateWorkflow,
  onDeleteWorkflow,
  onToggleStatus,
  onRunNow,
  onCreateScheduleForWorkflow,
  onSelectSchedule,
  lang = 'vi'
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  const { confirm } = useAppDialog();
  // Find all schedules referencing this workflow
  const activeSchedules = schedules.filter(
    s => s.workflowId === workflow.id || 
         (workflow.id === 'wf_fire_security' && s.id === 'sch_1') ||
         (workflow.id === 'wf_away_patrol' && s.id === 'sch_2') ||
         (workflow.id === 'wf_kitchen_check' && s.id === 'sch_3') ||
         (workflow.id === 'wf_nursery_monitor' && s.id === 'sch_4')
  );

  const isDefault = workflow.type === 'DEFAULT';
  const isActive = workflow.status.toUpperCase() === 'ACTIVE';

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
      {/* 1. TOP HEADER & NAVIGATION (SIMPLIFIED & CLEANED) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 px-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          {/* Back Button */}
          <div className="flex items-center space-x-2">
            <button
              type="button"
              id="btn-back-to-workflows-list"
              onClick={onBack}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-sky-600 font-semibold text-xs transition cursor-pointer shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isVI ? 'Quay lại Danh sách Kịch bản' : 'Back to Workflow List'}</span>
            </button>
          </div>

          {/* Workflow Title & Badges */}
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              {isVI ? (workflow.nameVI || workflow.name) : (workflow.nameEN || workflow.name)}
            </h1>

            {/* Type Badge */}
            <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider uppercase border ${
              isDefault
                ? 'bg-slate-100 text-slate-700 border-slate-200'
                : 'bg-purple-50 text-purple-700 border-purple-200'
            }`}>
              {isDefault ? (isVI ? 'Kịch bản Mặc định' : 'Default Workflow') : (isVI ? 'Kịch bản Tùy chỉnh' : 'Custom Workflow')}
            </span>

            {/* Status Badge */}
            <span className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
              isActive
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : workflow.status.toUpperCase() === 'DRAFT'
                ? 'bg-slate-100 text-slate-600 border-slate-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}>
              <span className={`w-2 h-2 rounded-full ${
                isActive ? 'bg-emerald-500' : workflow.status.toUpperCase() === 'DRAFT' ? 'bg-slate-400' : 'bg-amber-500'
              }`} />
              <span>
                {isActive ? (isVI ? 'Hoạt động' : 'Active') : (isVI ? 'Tạm dừng' : 'Paused')}
              </span>
            </span>
          </div>

          {/* Description */}
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
            {(isVI ? (workflow.descriptionVI || workflow.description) : (workflow.descriptionEN || workflow.description)) || (isVI ? 'Không có mô tả chi tiết.' : 'No description provided.')}
          </p>
        </div>

        {/* Top Actions: Edit Workflow, Run Now, Duplicate, Toggle Active */}
        <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-0 shrink-0">
          {/* PRIMARY ACTION: EDIT WORKFLOW */}
          <button
            type="button"
            id="btn-edit-workflow"
            onClick={() => onEditWorkflow(workflow.id)}
            className="px-4 py-2 bg-[#0284C7] hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-2 shadow-sm shadow-sky-500/20 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isVI ? 'Chỉnh sửa' : 'Edit Workflow'}</span>
          </button>

          {/* RUN NOW BUTTON */}
          <button
            type="button"
            id="btn-run-workflow-now"
            onClick={() => onRunNow(workflow)}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-sm shadow-emerald-600/20 cursor-pointer"
            title={isVI ? 'Mở không gian mô phỏng trước khi chạy thực tế' : 'Open Simulation Workspace before real execution'}
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>{isVI ? 'Chạy mô phỏng' : 'Simulate & Run'}</span>
          </button>

          {/* DUPLICATE */}
          <button
            type="button"
            onClick={() => onDuplicateWorkflow(workflow.id)}
            className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
            title={isVI ? 'Nhân bản thành kịch bản tùy chỉnh mới' : 'Duplicate into new custom workflow'}
          >
            <Copy className="w-3.5 h-3.5 text-slate-500" />
            <span>{isVI ? 'Nhân bản' : 'Duplicate'}</span>
          </button>

          {/* ACTIVATE / DEACTIVATE */}
          <button
            type="button"
            onClick={() => onToggleStatus(workflow.id)}
            className={`p-2 rounded-xl border transition cursor-pointer ${
              isActive 
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
            }`}
            title={isActive 
              ? (isVI ? 'Đang hoạt động (Bấm để tạm dừng)' : 'Active (Click to pause)') 
              : (isVI ? 'Đang tạm dừng (Bấm để kích hoạt)' : 'Paused (Click to activate)')}
          >
            {isActive ? <ToggleRight className="w-5 h-5 text-emerald-600" /> : <ToggleLeft className="w-5 h-5 text-slate-400" />}
          </button>

          {/* DELETE (Custom only) */}
          {!isDefault && onDeleteWorkflow && (
            <button
              type="button"
              onClick={async () => {
                const wfName = isVI ? (workflow.nameVI || workflow.name) : (workflow.nameEN || workflow.name);
                const accepted = await confirm({ title: isVI ? 'Xóa kịch bản này?' : 'Delete this workflow?', description: isVI ? `“${wfName}” sẽ bị xóa khỏi thư viện kịch bản và không thể khôi phục bằng nút hoàn tác.` : `“${wfName}” will be removed from the workflow library and cannot be restored with an undo action.`, confirmLabel: isVI ? 'Xóa kịch bản' : 'Delete workflow', cancelLabel: isVI ? 'Giữ lại' : 'Keep workflow', tone: 'danger' });
                if (accepted) onDeleteWorkflow(workflow.id);
              }}
              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-xl transition cursor-pointer"
              title={isVI ? 'Xóa kịch bản tùy chỉnh này' : 'Delete this custom workflow'}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. METRICS & OPERATIONAL CONTEXT GRID */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Metric 1: Step Count */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
            {isVI ? 'SỐ BƯỚC THỰC THI' : 'NUMBER OF STEPS'}
          </span>
          <div className="text-2xl font-black text-slate-900 mt-1 flex items-baseline space-x-1.5">
            <span>{workflow.steps.length}</span>
            <span className="text-xs font-semibold text-slate-500 font-sans">
              {isVI ? 'bước tuần tự' : 'steps'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {isVI ? 'Quy trình thực thi ROS2 tuần tự' : 'Ordered ROS2 Pipeline'}
          </div>
        </div>

        {/* Metric 2: Associated Active Schedules */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
            {isVI ? 'LỊCH TRÌNH LIÊN KẾT' : 'LINKED SCHEDULES'}
          </span>
          <div className="text-2xl font-black text-[#0284C7] mt-1 flex items-baseline space-x-1.5">
            <span>{activeSchedules.length}</span>
            <span className="text-xs font-semibold text-slate-500 font-sans">
              {isVI ? 'lịch' : 'schedules'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {activeSchedules.length > 0 
              ? (isVI ? `${activeSchedules.filter(s => s.active).length} lịch đang hoạt động` : `${activeSchedules.filter(s => s.active).length} active`)
              : (isVI ? 'Chưa liên kết lịch nào' : 'Not linked to any schedule')}
          </div>
        </div>

        {/* Metric 3: Execution Trigger & Frequency */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
            {isVI ? 'CHẾ ĐỘ KÍCH HOẠT' : 'TRIGGER MODE'}
          </span>
          <div className="text-sm font-black text-slate-900 mt-1.5 flex items-center space-x-1.5">
            <Clock className="w-4 h-4 text-[#0284C7]" />
            <span>
              {workflow.trigger === 'time'
                ? (isVI ? 'Định kỳ theo giờ' : 'Scheduled Time')
                : workflow.trigger === 'away_mode'
                ? (isVI ? 'Chế độ vắng nhà' : 'Away Mode')
                : workflow.trigger === 'sensor_event'
                ? (isVI ? 'Sự kiện cảm biến' : 'Sensor Event')
                : (isVI ? 'Kích hoạt thủ công' : 'Manual Dispatch')}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono truncate">
            {isVI ? (workflow.scheduleVI || workflow.schedule) : (workflow.scheduleEN || workflow.schedule)}
          </div>
        </div>

        {/* Metric 4: Last Execution Status */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
            {isVI ? 'LẦN CHẠY GẦN NHẤT' : 'LAST EXECUTION'}
          </span>
          <div className="text-sm font-black text-emerald-700 mt-1.5 flex items-center space-x-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{isVI ? 'Hoàn thành' : 'Completed'}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            {isVI ? (workflow.updatedAtVI || workflow.updatedAt) : (workflow.updatedAtEN || workflow.updatedAt)}
          </div>
        </div>
      </div>

      {/* 3. LINKED SCHEDULES SECTION */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <CalendarClock className="w-4 h-4 text-[#0284C7]" />
            <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
              {isVI ? 'LỊCH TUẦN TRA ÁP DỤNG KỊCH BẢN NÀY' : 'ACTIVE SCHEDULES USING THIS WORKFLOW'}
            </h3>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {activeSchedules.length}
            </span>
          </div>

          {onCreateScheduleForWorkflow && (
            <button
              type="button"
              onClick={() => onCreateScheduleForWorkflow(workflow)}
              className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0284C7] rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer border border-sky-200"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isVI ? '+ Tạo lịch trình mới' : '+ Create Schedule'}</span>
            </button>
          )}
        </div>

        {activeSchedules.length === 0 ? (
          <div className="py-6 text-center text-slate-400">
            <p className="text-xs font-medium">
              {isVI ? 'Chưa có lịch tuần tra nào được cấu hình cho kịch bản này.' : 'No patrol schedules currently configured for this workflow.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
            {activeSchedules.map((sch) => (
              <div 
                key={sch.id}
                onClick={() => onSelectSchedule && onSelectSchedule(sch.id)}
                className="p-3.5 rounded-xl border border-slate-200 hover:border-sky-300 hover:bg-sky-50/40 transition cursor-pointer flex items-center justify-between group"
              >
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-slate-900 group-hover:text-[#0284C7] transition">
                      {isVI ? sch.nameVI : sch.nameEN}
                    </span>
                    <span className={`px-2 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      sch.active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'
                    }`}>
                      {sch.active 
                        ? (isVI ? 'Hoạt động' : 'Active') 
                        : (isVI ? 'Tạm dừng' : 'Paused')}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 flex items-center space-x-2 font-mono">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{isVI ? sch.triggerDisplayVI : sch.triggerDisplayEN}</span>
                    <span>•</span>
                    <span>{isVI ? sch.frequencyVI : sch.frequencyEN}</span>
                  </div>
                </div>

                <div className="flex items-center space-x-1 text-xs text-slate-400 group-hover:text-[#0284C7] font-semibold">
                  <span>{isVI ? 'Xem lịch' : 'View'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. WORKFLOW STEPS PIPELINE LIST & 2D MAP PREVIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Ordered Steps Cards */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                {isVI ? 'DANH SÁCH CÁC BƯỚC TUẦN TỰ' : 'ORDERED STEP SEQUENCE'}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isVI ? 'Robot sẽ thực thi lần lượt từ bước đầu đến bước cuối' : 'Robot executes sequentially from first to last step'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onEditWorkflow(workflow.id)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isVI ? 'Chỉnh sửa các bước' : 'Edit Steps'}</span>
            </button>
          </div>

          {workflow.steps.length === 0 ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
              <p className="text-xs font-semibold">
                {isVI ? 'Kịch bản này chưa có bước nào.' : 'This workflow has no steps.'}
              </p>
              <button
                type="button"
                onClick={() => onEditWorkflow(workflow.id)}
                className="mt-3 px-3.5 py-1.5 bg-[#0284C7] text-white rounded-lg text-xs font-bold"
              >
                {isVI ? '+ Thêm Bước Đầu Tiên' : '+ Add First Step'}
              </button>
            </div>
          ) : (
            <div className="space-y-3 relative">
              {/* Connecting line */}
              <div className="absolute top-5 bottom-5 left-5 w-0.5 bg-slate-200 z-0" />

              {workflow.steps.map((step, idx) => {
                const meta = STEP_TYPE_METAS[step.type];
                const isConditional = step.type === 'CONDITIONAL_BRANCH';

                return (
                  <div
                    key={step.id}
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
                            <span>{isVI ? meta?.labelVI || step.type : step.type}</span>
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
                          <span>{isVI ? 'Dừng:' : 'Dwell:'} <strong>{step.dwellSeconds}s</strong></span>
                          <span>{isVI ? 'Tốc độ:' : 'Speed:'} <strong>{step.speedLimit} m/s</strong></span>
                          <span>{isVI ? 'Vị trí:' : 'Pos:'} <strong>({step.x}%, {step.y}%)</strong></span>
                        </div>
                        <p className="text-slate-800">{step.configSummary}</p>

                        {/* If conditional branch, show branching logic */}
                        {isConditional && step.conditionalConfig && (
                          <div className="mt-2 pt-2 border-t border-slate-200 text-[11px] font-mono space-y-1">
                            <div className="text-amber-800 font-bold">
                              {isVI ? 'NẾU:' : 'IF:'} {step.conditionalConfig.ifCondition}
                              {step.conditionalConfig.secondCondition && ` ${isVI ? 'HOẶC' : 'OR'} ${step.conditionalConfig.secondCondition}`}
                            </div>
                            <div className="text-emerald-700">
                              ├── {isVI ? 'ĐÚNG ➔' : 'TRUE ➔'} {step.conditionalConfig.thenAction}
                            </div>
                            <div className="text-slate-600">
                              └── {isVI ? 'SAI ➔' : 'FALSE ➔'} {step.conditionalConfig.elseAction}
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
                {isVI ? 'BẢN ĐỒ LỘ TRÌNH 2D' : '2D ROUTE MAP PREVIEW'}
              </h3>
            </div>

            <RoutePreview
              steps={workflow.steps}
              selectedStepId={workflow.steps[0]?.id || ''}
              onSelectStep={() => {}}
              lang={lang}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
