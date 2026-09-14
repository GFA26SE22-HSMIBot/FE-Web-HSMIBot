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
              title={lang === 'vi' ? 'Nhân bản kịch bản này thành kịch bản tùy chỉnh mới' : 'Duplicate this workflow into a new custom workflow'}
            >
              <Copy className="w-3.5 h-3.5 text-slate-500" />
              <span>{lang === 'vi' ? 'Nhân bản' : 'Duplicate'}</span>
            </button>
          )}

          {/* Cancel */}
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition shadow-2xs cursor-pointer"
          >
            {lang === 'vi' ? 'Hủy' : 'Cancel'}
          </button>

          {/* Save Draft */}
          <button
            type="button"
            id="btn-save-draft-workflow"
            onClick={onSaveDraft}
            className="px-3.5 py-1.5 text-xs font-bold text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded-xl transition shadow-2xs cursor-pointer flex items-center space-x-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>{lang === 'vi' ? 'Lưu bản nháp' : 'Save Draft'}</span>
          </button>

          {/* Save & Activate */}
          <button
            type="button"
            id="btn-save-activate-workflow"
            onClick={onSaveAndActivate}
            className="px-4 py-1.5 text-xs font-bold text-white bg-[#0284C7] hover:bg-sky-700 rounded-xl transition shadow-xs shadow-sky-500/20 cursor-pointer flex items-center space-x-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Lưu & Kích hoạt' : 'Save & Activate'}</span>
          </button>

          {/* Run Workflow (in edit mode) */}
          {!isCreate && onRunWorkflow && (
            <button
              type="button"
              id="btn-run-workflow-from-builder"
              onClick={onRunWorkflow}
              className="px-3.5 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition shadow-2xs cursor-pointer flex items-center space-x-1.5"
              title={lang === 'vi' ? 'Khởi tạo nhiệm vụ chạy ngay trên robot' : 'Initialize and run task immediately on robot'}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                {isTesting 
                  ? (lang === 'vi' ? 'Đang chạy thử...' : 'Testing...') 
                  : (lang === 'vi' ? 'Chạy ngay' : 'Run Now')}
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
              {lang === 'vi' ? 'TÊN KỊCH BẢN *' : 'WORKFLOW NAME *'}
            </label>
            <input
              type="text"
              id="input-workflow-name"
              value={workflow.name}
              onChange={(e) => onUpdateWorkflow(wf => ({ ...wf, name: e.target.value }))}
              className="w-full text-base font-bold text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-2 hover:border-[#94A3B8] focus:bg-white focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 focus:outline-none transition"
              placeholder={lang === 'vi' ? 'Ví dụ: Tuần tra an ninh cửa chính & ban công...' : 'e.g., Main Door Security Sweep & Balcony Check...'}
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
              {lang === 'vi' ? 'MÔ TẢ CHI TIẾT' : 'WORKFLOW DESCRIPTION'}
            </label>
            <input
              type="text"
              id="input-workflow-description"
              value={workflow.description || ''}
              onChange={(e) => onUpdateWorkflow(wf => ({ ...wf, description: e.target.value }))}
              className="w-full text-xs text-slate-700 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3.5 py-1.5 hover:border-[#94A3B8] focus:bg-white focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7]/20 focus:outline-none transition"
              placeholder={lang === 'vi' ? 'Mô tả mục đích, yêu cầu an ninh và điều kiện thực thi của kịch bản...' : 'Describe purpose, security requirements, and execution conditions...'}
            />
          </div>
        </div>

        {/* Trigger Mode and Schedule Inputs */}
        <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
              {lang === 'vi' ? 'CHẾ ĐỘ KÍCH HOẠT' : 'TRIGGER MODE'}
            </label>
            <select
              id="select-workflow-trigger"
              value={workflow.trigger}
              onChange={(e) => onUpdateWorkflow(wf => ({ ...wf, trigger: e.target.value as any }))}
              className="w-full px-3 py-2 text-xs font-bold text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0284C7] cursor-pointer shadow-2xs"
            >
              <option value="time">
                {lang === 'vi' ? 'Thời gian / Định kỳ' : 'Fixed Time / Recurring'}
              </option>
              <option value="away_mode">
                {lang === 'vi' ? 'Chế độ vắng nhà' : 'Away Mode Trigger'}
              </option>
              <option value="sensor_event">
                {lang === 'vi' ? 'Sự kiện cảm biến (Khói/Nhiệt)' : 'Sensor Event (Smoke/Heat)'}
              </option>
              <option value="manual">
                {lang === 'vi' ? 'Thủ công theo lệnh' : 'Manual Dispatch'}
              </option>
            </select>
            <p className="text-[10px] text-slate-400 mt-1">
              {lang === 'vi' ? 'Cơ chế phát lệnh tự động' : 'Automatic dispatch mechanism'}
            </p>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1 font-mono">
              {lang === 'vi' ? 'LỊCH TRÌNH / TẦN SUẤT' : 'SCHEDULE / FREQUENCY'}
            </label>
            <input
              type="text"
              id="input-workflow-schedule"
              value={workflow.schedule}
              onChange={(e) => onUpdateWorkflow(wf => ({ ...wf, schedule: e.target.value }))}
              className="w-full px-3 py-2 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0284C7] shadow-2xs"
              placeholder={lang === 'vi' ? 'Mỗi ngày lúc 22:00' : 'Every day, 22:00'}
            />
            <p className="text-[10px] text-slate-400 mt-1">
              {lang === 'vi' ? 'Cấu hình thời gian thực thi' : 'Default execution schedule'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
