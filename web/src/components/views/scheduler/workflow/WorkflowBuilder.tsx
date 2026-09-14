import React, { useState } from 'react';
import { 
  ChevronUp, 
  ChevronDown, 
  Copy, 
  Trash2, 
  Plus, 
  ArrowDown, 
  Split, 
  MoreVertical,
  GripVertical,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { WorkflowStepItem, StepType, STEP_TYPE_METAS, PRESET_ENDPOINTS } from './workflowTypes';

interface WorkflowBuilderProps {
  steps: WorkflowStepItem[];
  selectedStepId: string;
  onSelectStep: (id: string) => void;
  onUpdateStep: (id: string, partial: Partial<WorkflowStepItem>) => void;
  onAddStep: (type: StepType) => void;
  onDuplicateStep: (id: string) => void;
  onDeleteStep: (id: string) => void;
  onReorderStep: (index: number, direction: 'up' | 'down') => void;
  testActiveIndex?: number | null;
  lang?: 'vi' | 'en';
}

export const WorkflowBuilder: React.FC<WorkflowBuilderProps> = ({
  steps,
  selectedStepId,
  onSelectStep,
  onUpdateStep,
  onAddStep,
  onDuplicateStep,
  onDeleteStep,
  onReorderStep,
  testActiveIndex = null,
  lang = 'vi'
}) => {
  const [showAddMenu, setShowAddMenu] = useState(false);

  // Group step types for categorized Add Step Menu
  const CATEGORIES = [
    { 
      nameVI: 'Điều hướng',
      nameEN: 'Navigation', 
      types: ['NAVIGATE'] as StepType[] 
    },
    { 
      nameVI: 'An ninh & Thị giác',
      nameEN: 'Security & Vision', 
      types: ['SECURITY_SCAN'] as StepType[] 
    },
    { 
      nameVI: 'Cảm biến môi trường',
      nameEN: 'Environmental Sensing', 
      types: ['ENVIRONMENT_SENSE'] as StepType[] 
    },
    { 
      nameVI: 'Tương tác & Cảnh báo',
      nameEN: 'Human Interaction', 
      types: ['INTERACT_ALERT'] as StepType[] 
    },
    { 
      nameVI: 'Dịch vụ & Giao nhận',
      nameEN: 'Domestic Service', 
      types: ['SERVICE_DELIVER'] as StepType[] 
    },
    { 
      nameVI: 'Rẽ nhánh logic',
      nameEN: 'Conditional Logic', 
      types: ['CONDITIONAL_BRANCH'] as StepType[] 
    },
    { 
      nameVI: 'Bảo dưỡng robot',
      nameEN: 'Robot Maintenance', 
      types: ['DOCK_CHARGE'] as StepType[] 
    }
  ];

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center space-x-2">
          <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            {lang === 'vi' ? 'Các bước kịch bản' : 'Workflow Steps'}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono text-[11px] font-bold">
            {steps.length}
          </span>
        </div>

        <span className="text-[11px] text-slate-400">
          {lang === 'vi' ? 'Nhấp để mở bảng cấu hình chi tiết' : 'Click to open step inspector'}
        </span>
      </div>

      {/* Steps List */}
      <div className="space-y-3">
        {steps.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-2xl border-2 border-dashed border-[#CBD5E1] space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F0F9FF] text-[#0284C7] flex items-center justify-center font-bold">
              <Plus className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div className="max-w-xs mx-auto space-y-1">
              <h4 className="text-sm font-bold text-[#0F172A]">
                {lang === 'vi' ? 'Chưa có bước nào trong kịch bản' : 'No steps in workflow'}
              </h4>
              <p className="text-xs text-[#64748B]">
                {lang === 'vi'
                  ? 'Bấm nút "Thêm bước tác vụ" bên dưới để chọn loại tác vụ tự hành (Điều hướng, An ninh, Môi trường, Logic...).'
                  : 'Click "Add Workflow Step" below to configure autonomous robot tasks (Navigation, Security, Environment, Logic...).'}
              </p>
            </div>
          </div>
        ) : (
          steps.map((step, idx) => {
          const isSelected = selectedStepId === step.id;
          const isRunning = testActiveIndex === idx;
          const meta = STEP_TYPE_METAS[step.type];
          const isConditional = step.type === 'CONDITIONAL_BRANCH';

          return (
            <React.Fragment key={step.id}>
              {/* Connector arrow between steps */}
              {idx > 0 && (
                <div className="flex justify-center -my-1.5">
                  <div className="flex items-center space-x-1 text-slate-300">
                    <div className="w-px h-3 bg-slate-300" />
                    <ArrowDown className="w-3 h-3 text-slate-400" />
                    <div className="w-px h-3 bg-slate-300" />
                  </div>
                </div>
              )}

              {/* =========================================================================
                  SPECIAL CARD: CONDITIONAL_BRANCH (Logic branching architecture)
                  ========================================================================= */}
              {isConditional ? (
                <div
                  onClick={() => onSelectStep(step.id)}
                  className={`rounded-xl border p-3.5 transition cursor-pointer relative shadow-xs ${
                    isRunning
                      ? 'bg-amber-50/80 border-[1.5px] border-amber-500 ring-2 ring-amber-300/40'
                      : isSelected
                      ? 'bg-[#FFFDF5] border-[1.5px] border-[#F59E0B] border-l-4 border-l-[#F59E0B]'
                      : 'bg-white border-[#E2E8F0] hover:border-amber-300 hover:bg-[#FFFDF5]/40'
                  }`}
                >
                  {/* Step Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start space-x-3 min-w-0">
                      <div className="flex items-center space-x-2 shrink-0">
                        <GripVertical className="w-3.5 h-3.5 text-slate-300 hover:text-slate-500" />
                        <span className={`text-xs font-mono font-bold px-1.5 py-0.5 rounded ${
                          isSelected ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </div>

                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded border bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]">
                            {lang === 'vi' ? meta.labelVI : 'CONDITIONAL_BRANCH'}
                          </span>
                          <span className="text-xs font-bold text-[#0F172A] truncate">
                            {step.name}
                          </span>
                        </div>

                        {/* Visual Logic Diagram */}
                        <div className="pt-2 pb-1 pl-1 text-[11px] font-mono text-slate-700 space-y-1.5">
                          <div className="flex items-center space-x-1.5 text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-[#E2E8F0]">
                            <span className="font-bold text-[#B45309]">
                              {lang === 'vi' ? 'NẾU:' : 'IF:'}
                            </span>
                            <span>{step.conditionalConfig?.ifCondition || 'Gas > 400 ppm'}</span>
                            <span className="text-[#94A3B8]">
                              {lang === 'vi' ? 'HOẶC' : 'OR'}
                            </span>
                            <span>{step.conditionalConfig?.secondCondition || 'Temperature > 60°C'}</span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            {/* TRUE Branch */}
                            <div className="flex items-center space-x-1.5 bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-1 rounded-lg text-[#991B1B]">
                              <span className="font-bold text-[10px]">
                                {lang === 'vi' ? 'ĐÚNG ➔' : 'TRUE ➔'}
                              </span>
                              <span className="truncate font-sans font-semibold text-[11px]">
                                {step.conditionalConfig?.thenAction || 'Fire Alert & SOS'}
                              </span>
                            </div>

                            {/* FALSE Branch */}
                            <div className="flex items-center space-x-1.5 bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 rounded-lg text-[#065F46]">
                              <span className="font-bold text-[10px]">
                                {lang === 'vi' ? 'SAI ➔' : 'FALSE ➔'}
                              </span>
                              <span className="truncate font-sans font-semibold text-[11px]">
                                {step.conditionalConfig?.elseAction || 'Continue Workflow'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Step Actions */}
                    <div className="flex items-center space-x-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onReorderStep(idx, 'up');
                        }}
                        disabled={idx === 0}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded hover:bg-slate-100"
                        title={lang === 'vi' ? 'Di chuyển lên' : 'Move Up'}
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onReorderStep(idx, 'down');
                        }}
                        disabled={idx === steps.length - 1}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded hover:bg-slate-100"
                        title={lang === 'vi' ? 'Di chuyển xuống' : 'Move Down'}
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateStep(step.id);
                        }}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
                        title={lang === 'vi' ? 'Nhân bản bước' : 'Duplicate Step'}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteStep(step.id);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                        title={lang === 'vi' ? 'Xóa bước' : 'Delete Step'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* =========================================================================
                    STANDARD COMPACT STEP CARD
                    ========================================================================= */
                <div
                  onClick={() => onSelectStep(step.id)}
                  className={`rounded-xl border p-3 transition cursor-pointer relative shadow-xs ${
                    isRunning
                      ? 'bg-[#E0F2FE] border-[1.5px] border-[#0284C7] ring-2 ring-sky-300/40'
                      : isSelected
                      ? 'bg-[#F0F9FF] border-[1.5px] border-[#0EA5E9] border-l-4 border-l-[#0EA5E9] shadow-sky-500/10'
                      : 'bg-white border-[#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F8FDFF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    {/* Left details */}
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="flex items-center space-x-2 shrink-0">
                        <GripVertical className="w-3.5 h-3.5 text-slate-300 hover:text-slate-500" />
                        <span className={`text-xs font-mono font-bold px-1.5 py-0.5 rounded ${
                          isSelected ? 'bg-[#E0F2FE] text-[#0284C7]' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center space-x-2">
                          <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${meta.badgeClass}`}>
                            {lang === 'vi' ? meta.labelVI : step.type}
                          </span>
                          <span className="text-xs font-bold text-[#0F172A] truncate">
                            {step.name}
                          </span>
                        </div>

                        <div className="flex items-center space-x-2 text-[11px] text-slate-500">
                          <span className="font-semibold text-[#334155]">
                            {lang === 'vi' ? 'Điểm đến:' : 'Endpoint:'} {step.endpointName}
                          </span>
                          <span>•</span>
                          <span className="truncate text-[#64748B] font-mono">
                            {step.configSummary}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right actions */}
                    <div className="flex items-center space-x-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onReorderStep(idx, 'up');
                        }}
                        disabled={idx === 0}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded hover:bg-slate-100"
                        title={lang === 'vi' ? 'Di chuyển lên' : 'Move Up'}
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onReorderStep(idx, 'down');
                        }}
                        disabled={idx === steps.length - 1}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded hover:bg-slate-100"
                        title={lang === 'vi' ? 'Di chuyển xuống' : 'Move Down'}
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateStep(step.id);
                        }}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
                        title={lang === 'vi' ? 'Nhân bản bước' : 'Duplicate Step'}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteStep(step.id);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                        title={lang === 'vi' ? 'Xóa bước' : 'Delete Step'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        }))}
      </div>

      {/* Add Step Button with Category Dropdown (Clean, single +, no duplicate +) */}
      <div className="pt-2 relative">
        <button
          type="button"
          onClick={() => setShowAddMenu(!showAddMenu)}
          className="w-full py-2.5 border-2 border-dashed border-[#CBD5E1] hover:border-[#0EA5E9] hover:bg-[#F0F9FF] rounded-xl text-xs font-bold text-[#475569] hover:text-[#0284C7] transition flex items-center justify-center space-x-2 cursor-pointer shadow-2xs"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'vi' ? 'Thêm bước tác vụ' : 'Add Workflow Step'}</span>
        </button>

        {showAddMenu && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl border border-[#E2E8F0] shadow-xl p-3 z-30 animate-in fade-in slide-in-from-top-2">
            <div className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-2 px-1">
              {lang === 'vi' ? 'Chọn loại bước tác vụ' : 'Select Step Type'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CATEGORIES.map(cat => (
                <div key={cat.nameEN} className="space-y-1">
                  <div className="text-[10px] font-semibold text-[#94A3B8] uppercase px-2 pt-1">
                    {lang === 'vi' ? cat.nameVI : cat.nameEN}
                  </div>
                  {cat.types.map(t => {
                    const m = STEP_TYPE_METAS[t];
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          onAddStep(t);
                          setShowAddMenu(false);
                        }}
                        className="w-full text-left p-2 rounded-lg hover:bg-[#F0F9FF] border border-transparent hover:border-[#BAE6FD] transition flex items-center justify-between cursor-pointer group"
                      >
                        <div className="space-y-0.5 min-w-0 pr-2">
                          <div className="text-xs font-bold text-[#0F172A] group-hover:text-[#0284C7]">
                            {lang === 'vi' ? m.labelVI : m.labelEN}
                          </div>
                          <div className="text-[10px] text-[#64748B] truncate">
                            {lang === 'vi' ? m.descriptionVI : m.descriptionEN}
                          </div>
                        </div>
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${m.badgeClass}`}>
                          {lang === 'vi' ? m.labelVI : t}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
