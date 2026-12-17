import React from 'react';
import { WorkflowStepItem, SimulationStepState } from './workflowTypes';

interface HotelWorkflowStepsListProps {
  steps: WorkflowStepItem[];
  currentStepIndex: number;
  status: string;
  stepStates: SimulationStepState[];
  stepProgress: number;
  onSelectStep: (idx: number) => void;
  onResetTarget: () => void;
}

export const HotelWorkflowStepsList: React.FC<HotelWorkflowStepsListProps> = ({
  steps,
  currentStepIndex,
  status,
  stepStates,
  stepProgress,
  onSelectStep,
  onResetTarget
}) => {
  const currentStep = steps[currentStepIndex];
  const activeStatusText = 
    status === 'PASSED' ? 'HOÀN THÀNH' :
    currentStep?.type === 'NAVIGATE' ? 'Đang di chuyển' :
    currentStep?.type === 'INTERACT_ALERT' ? 'Đang chào hỏi' :
    currentStep?.type === 'SERVICE_DELIVER' ? 'Đang hiển thị' :
    currentStep?.type === 'SECURITY_SCAN' ? 'Đang quan sát' :
    'Đang di chuyển';

  return (
    <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-2">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
          <h3 className="text-xs font-black text-[#0F172A] uppercase tracking-wider">
            TIẾN TRÌNH QUY TRÌNH
          </h3>
        </div>
        <span className="text-xs font-mono font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
          {steps.length} bước
        </span>
      </div>

      {/* Current Status Box */}
      <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">TRẠNG THÁI</span>
        <span className="px-3 py-1 rounded-md bg-sky-100 text-sky-800 border border-sky-300 font-mono font-bold text-xs shadow-2xs">
          [ {activeStatusText} ]
        </span>
      </div>

      {/* Steps List */}
      <div className="p-4 space-y-3 overflow-y-auto flex-1 min-h-[460px]">
        {steps.map((step, idx) => {
          const isCurrent = idx === currentStepIndex && status === 'RUNNING';
          const isCompleted = stepStates[idx]?.status === 'COMPLETED';

          return (
            <div
              key={step.id}
              onClick={() => onSelectStep(idx)}
              className={`p-3.5 rounded-xl border transition cursor-pointer ${
                isCurrent
                  ? 'bg-[#F0F9FF] border-[#0284C7] ring-1 ring-[#0284C7]/30 shadow-xs'
                  : isCompleted
                  ? 'bg-emerald-50/50 border-emerald-200'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-xs text-slate-900 leading-snug">
                  {step.name}
                </span>
                {idx === 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onResetTarget();
                    }}
                    className="px-2 py-0.5 text-[10px] font-bold text-sky-700 bg-sky-100 hover:bg-sky-200 rounded border border-sky-300 transition shrink-0 cursor-pointer"
                  >
                    Đổi điểm
                  </button>
                )}
              </div>

              <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                {step.configSummary || step.endpointName}
              </p>

              {/* Progress Bar for Active Step */}
              {isCurrent && (
                <div className="mt-2.5 w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-sky-600 h-full rounded-full transition-all duration-150"
                    style={{ width: `${stepProgress}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
