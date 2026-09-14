import { useAppTranslation } from '../../../../i18n';
import React, { useState } from 'react';
import { X, Play, Bot, CheckCircle2, Shield, Flame, Activity } from 'lucide-react';
import { WorkflowDefinition } from './workflowTypes';

interface RunWorkflowModalProps {
  isOpen: boolean;
  workflow: WorkflowDefinition;
  onClose: () => void;
  onConfirmRun: (params: { robotId: string; mode: 'test' | 'live' }) => void;
  lang?: 'vi' | 'en';
}

export const RunWorkflowModal: React.FC<RunWorkflowModalProps> = ({
  isOpen,
  workflow,
  onClose,
  onConfirmRun,
  lang = 'vi'
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  const [robotId, setRobotId] = useState('auto');
  const [mode, setMode] = useState<'test' | 'live'>('live');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleRun = () => {
    setIsSubmitting(true);
    setTimeout(() => {
      onConfirmRun({
        robotId: robotId === 'auto' ? 'robot_alpha_01' : robotId,
        mode
      });
      setIsSubmitting(false);
      onClose();
    }, 400);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white w-full max-w-md rounded-2xl border border-[#E2E8F0] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center font-bold">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#0F172A]">
                {t('workflow:runWorkflow')}
              </h3>
              <p className="text-[11px] text-[#64748B]">
                {t('workflow:initializeANewTaskMission')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-[#0F172A] rounded-lg hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 text-xs">
          {/* Workflow summary card */}
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
            <div className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider font-mono">
              {t('workflow:workflowTarget')}
            </div>
            <div className="text-sm font-bold text-[#0F172A]">
              {lang === 'vi' ? (workflow.nameVI || workflow.name) : (workflow.nameEN || workflow.name)}
            </div>
            <div className="flex items-center space-x-3 text-[11px] text-[#64748B]">
              <span>{t('workflow:steps')} <strong className="text-[#0F172A]">{workflow.steps?.length || 0}</strong></span>
              <span>•</span>
              <span>{t('workflow:type')} <strong className="text-[#0284C7]">{lang === 'vi' ? (workflow.type === 'DEFAULT' ? 'Mặc định' : 'Tùy chỉnh') : workflow.type}</strong></span>
              <span>•</span>
              <span>{t('workflow:trigger')} <strong className="text-[#0F172A]">
                {workflow.trigger === 'time'
                  ? (t('workflow:scheduled'))
                  : workflow.trigger === 'away_mode'
                  ? (t('workflow:awayMode'))
                  : workflow.trigger === 'sensor_event'
                  ? (t('workflow:sensor'))
                  : (t('workflow:manual'))}
              </strong></span>
            </div>
          </div>

          {/* Robot assignment field */}
          <div className="space-y-1.5">
            <label className="block font-bold text-[#0F172A]">
              {t('workflow:robotAssignment')}
            </label>
            <select
              value={robotId}
              onChange={(e) => setRobotId(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl font-semibold text-[#0F172A] focus:outline-none focus:border-[#0EA5E9]"
            >
              <option value="auto">
                {t('workflow:autoAssignFleetManager')}
              </option>
              <option value="robot_alpha_01">
                {t('workflow:hsmibotAlphaSentryStationaryFloor')}
              </option>
              <option value="robot_otto_100">
                {t('workflow:otto100DomesticAmrHeavy')}
              </option>
              <option value="robot_beta_02">
                {t('workflow:hsmibotBetaCompanionService')}
              </option>
            </select>
          </div>

          {/* Execution Mode */}
          <div className="space-y-1.5">
            <label className="block font-bold text-[#0F172A]">
              {t('workflow:executionMode')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('live')}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  mode === 'live'
                    ? 'bg-[#E0F2FE] border-[#0EA5E9] text-[#0284C7]'
                    : 'bg-white border-[#E2E8F0] text-[#64748B] hover:bg-slate-50'
                }`}
              >
                <div className="font-bold flex items-center space-x-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>{t('workflow:liveExecution')}</span>
                </div>
                <div className="text-[10.5px] mt-0.5 opacity-80">
                  {t('workflow:sendRos2CommandsToDispatch')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('test')}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  mode === 'test'
                    ? 'bg-[#E0F2FE] border-[#0EA5E9] text-[#0284C7]'
                    : 'bg-white border-[#E2E8F0] text-[#64748B] hover:bg-slate-50'
                }`}
              >
                <div className="font-bold flex items-center space-x-1.5">
                  <Play className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>{t('workflow:testSimulation')}</span>
                </div>
                <div className="text-[10.5px] mt-0.5 opacity-80">
                  {t('workflow:simulateWaypointsAndSensorChecks')}
                </div>
              </button>
            </div>
          </div>

          <div className="text-[11px] text-[#64748B] bg-[#F0F9FF] border border-[#BAE6FD] p-2.5 rounded-xl">
            {t('workflow:uponClickingRunTheSystem')}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end space-x-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded-xl transition cursor-pointer shadow-2xs"
          >
            {t('workflow:cancel')}
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleRun}
            className="px-5 py-2 text-xs font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl transition shadow-xs shadow-sky-600/20 cursor-pointer flex items-center space-x-1.5 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>
              {isSubmitting 
                ? (t('workflow:dispatching')) 
                : (t('workflow:run'))}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
