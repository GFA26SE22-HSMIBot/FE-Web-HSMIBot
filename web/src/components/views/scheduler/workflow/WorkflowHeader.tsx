import { useAppTranslation } from '../../../../i18n';
import React from 'react';
import { Play, Save, Copy, FileText } from 'lucide-react';
import { WorkflowDefinition } from './workflowTypes';

interface WorkflowHeaderProps {
  workflow: WorkflowDefinition;
  mode?: 'create' | 'edit';
  onUpdateWorkflow: (updater: (prev: WorkflowDefinition) => WorkflowDefinition) => void;
  onSaveDraft: () => void;
  onSaveAndActivate: () => void;
  onRunTest?: () => void;
  onRunWorkflow?: () => void;
  onDuplicate?: () => void;
  onCancel: () => void;
  isTesting?: boolean;
  lang?: 'vi' | 'en';
}

export const WorkflowHeader: React.FC<WorkflowHeaderProps> = ({
  workflow,
  mode = 'edit',
  onUpdateWorkflow,
  onSaveDraft,
  onSaveAndActivate,
  onRunTest,
  onRunWorkflow,
  onDuplicate,
  onCancel,
  isTesting = false,
  lang = 'vi'
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  const isCreate = mode === 'create';

  return (
    <div className="bg-white border-b border-[#E2E8F0] px-6 py-4 shadow-xs">
      {/* Header Action Buttons Row */}
      <div className="flex flex-wrap items-center justify-end gap-2 pb-3.5 border-b border-slate-100">
        {/* Header Action Buttons */}
        <div className="flex items-center space-x-2">
          {/* Duplicate (in Edit mode) */}
          {!isCreate && onDuplicate && (
            <button
              type="button"
              onClick={onDuplicate}
              className="px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition shadow-2xs cursor-pointer flex items-center space-x-1.5"
              title={t('workflow:duplicateThisWorkflowIntoA')}
            >
              <Copy className="w-3.5 h-3.5 text-slate-500" />
              <span>{t('workflow:duplicate')}</span>
            </button>
          )}

          {/* Cancel */}
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition shadow-2xs cursor-pointer"
          >
            {t('workflow:cancel')}
          </button>

          {/* Save Draft */}
          <button
            type="button"
            id="btn-save-draft-workflow"
            onClick={onSaveDraft}
            className="px-3.5 py-1.5 text-xs font-bold text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded-xl transition shadow-2xs cursor-pointer flex items-center space-x-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>{t('workflow:saveDraft')}</span>
          </button>

          {/* Save & Activate */}
          <button
            type="button"
            id="btn-save-activate-workflow"
            onClick={onSaveAndActivate}
            className="px-4 py-1.5 text-xs font-bold text-white bg-[#0284C7] hover:bg-sky-700 rounded-xl transition shadow-xs shadow-sky-500/20 cursor-pointer flex items-center space-x-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{t('workflow:saveActivate')}</span>
          </button>

          {/* Run Workflow (in edit mode) */}
          {!isCreate && onRunWorkflow && (
            <button
              type="button"
              id="btn-run-workflow-from-builder"
              onClick={onRunWorkflow}
              className="px-3.5 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition shadow-2xs cursor-pointer flex items-center space-x-1.5"
              title={t('workflow:initializeAndRunTaskImmediately')}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                {isTesting 
                  ? (t('workflow:testing')) 
                  : (t('workflow:runNow'))}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Main Metadata Configuration Row */}
      <div className="pt-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Name and Description Inputs */}
        <div className="lg:col-span-8 space-y-2">
          <div>
            <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
              {t('workflow:workflowName')}
            </label>
            <input
              type="text"
              id="input-workflow-name"
              value={workflow.name}
              onChange={(e) => onUpdateWorkflow(wf => ({ ...wf, name: e.target.value }))}
              className="w-full text-base font-bold text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 hover:border-[#94A3B8] focus:bg-white focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 focus:outline-none transition"
              placeholder={t('workflow:egMainDoorSecuritySweep')}
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
              {t('workflow:workflowDescription')}
            </label>
            <input
              type="text"
              id="input-workflow-description"
              value={workflow.description || ''}
              onChange={(e) => onUpdateWorkflow(wf => ({ ...wf, description: e.target.value }))}
              className="w-full text-xs text-slate-700 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-1.5 hover:border-[#94A3B8] focus:bg-white focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7]/20 focus:outline-none transition"
              placeholder={t('workflow:describePurposeSecurityRequirementsAnd')}
            />
          </div>
        </div>

        {/* Trigger Mode and Schedule Inputs */}
        <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
              {t('workflow:triggerMode_1')}
            </label>
            <select
              id="select-workflow-trigger"
              value={workflow.trigger}
              onChange={(e) => onUpdateWorkflow(wf => ({ ...wf, trigger: e.target.value as any }))}
              className="w-full px-3 py-2 text-xs font-bold text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0284C7] cursor-pointer shadow-2xs"
            >
              <option value="time">
                {t('workflow:fixedTimeRecurring')}
              </option>
              <option value="away_mode">
                {t('workflow:awayModeTrigger')}
              </option>
              <option value="sensor_event">
                {t('workflow:sensorEventSmokeheat')}
              </option>
              <option value="manual">
                {t('workflow:manualDispatch')}
              </option>
            </select>
            <p className="text-[10px] text-slate-400 mt-1">
              {t('workflow:automaticDispatchMechanism')}
            </p>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
              {t('workflow:scheduleFrequency')}
            </label>
            <input
              type="text"
              id="input-workflow-schedule"
              value={workflow.schedule}
              onChange={(e) => onUpdateWorkflow(wf => ({ ...wf, schedule: e.target.value }))}
              className="w-full px-3 py-2 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0284C7] shadow-2xs"
              placeholder={t('workflow:everyDay2200')}
            />
            <p className="text-[10px] text-slate-400 mt-1">
              {t('workflow:defaultExecutionSchedule')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
