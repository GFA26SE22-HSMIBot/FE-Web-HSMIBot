import { useAppTranslation } from '../../../../i18n';
import React from 'react';
import { Check, Loader2 } from 'lucide-react';
import { WorkflowStepItem, STEP_TYPE_METAS } from './workflowTypes';

interface WorkflowTimelineProps {
  steps: WorkflowStepItem[];
  selectedStepId: string;
  onSelectStep: (id: string) => void;
  testActiveIndex?: number | null; // index of step currently running during test run
  lang?: 'vi' | 'en';
}

export const WorkflowTimeline: React.FC<WorkflowTimelineProps> = ({
  steps,
  selectedStepId,
  onSelectStep,
  testActiveIndex = null,
  lang = 'vi'
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  if (steps.length === 0) return null;

  return (
    <div className="bg-white border-b border-[#E2E8F0] px-6 py-2.5 overflow-x-auto">
      <div className="flex items-center min-w-max space-x-2 text-xs">
        <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider mr-2 shrink-0">
          {t('workflow:pipelineFlow')}
        </span>

        {steps.map((step, idx) => {
          const isSelected = selectedStepId === step.id;
          const isRunning = testActiveIndex === idx;
          const isPast = testActiveIndex !== null && testActiveIndex > idx;
          const meta = STEP_TYPE_METAS[step.type];

          // Determine subtle color theme according to Section 5
          let stepStyle = 'bg-[#F8FAFC] border-[#CBD5E1] text-[#475569] hover:border-[#38BDF8] hover:bg-[#F0F9FF]';

          if (isRunning) {
            stepStyle = 'bg-[#E0F2FE] border-[#0284C7] ring-2 ring-[#0284C7]/25 text-[#0284C7] font-bold shadow-2xs';
          } else if (isSelected) {
            stepStyle = 'bg-[#E0F2FE] border-[#38BDF8] text-[#0369A1] font-bold shadow-2xs ring-1 ring-[#38BDF8]/40';
          } else if (isPast) {
            stepStyle = 'bg-[#ECFDF5] border-[#86EFAC] text-[#059669]';
          } else if (step.type === 'CONDITIONAL_BRANCH') {
            stepStyle = 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E] hover:bg-[#FEF3C7]';
          } else if (step.type === 'DOCK_CHARGE') {
            stepStyle = 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857] hover:bg-[#D1FAE5]';
          }

          return (
            <React.Fragment key={`timeline_${step.id}`}>
              {idx > 0 && (
                <div className="w-5 h-px bg-slate-300 shrink-0" />
              )}

              <button
                type="button"
                onClick={() => onSelectStep(step.id)}
                className={`group flex items-center space-x-2 px-2.5 py-1 rounded-md border text-left transition cursor-pointer shrink-0 ${stepStyle}`}
              >
                {/* Order / Status indicator */}
                <div className="flex items-center justify-center">
                  {isRunning ? (
                    <Loader2 className="w-3 h-3 text-[#0284C7] animate-spin" />
                  ) : isPast ? (
                    <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[9px] font-bold">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  ) : (
                    <span className={`text-[11px] font-mono font-bold ${
                      isSelected ? 'text-[#0284C7]' : 'text-[#64748B]'
                    }`}>
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  )}
                </div>

                <div className="flex flex-col">
                  <span className={`text-[10px] font-mono uppercase tracking-tight ${
                    isSelected ? 'text-[#0369A1] font-bold' : 'text-[#64748B]'
                  }`}>
                    {lang === 'vi' ? meta.labelVI : step.type}
                  </span>
                  <span className={`text-xs max-w-[120px] truncate ${
                    isSelected ? 'text-[#0F172A] font-bold' : 'text-[#334155] font-medium'
                  }`}>
                    {step.endpointName}
                  </span>
                </div>
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
