import React, { useState } from 'react';
import { 
  Search, 
  Plus, 
  Layers, 
  Copy, 
  Trash2, 
  Play, 
  Edit3, 
  CalendarClock,
  ExternalLink,
  ChevronDown
} from 'lucide-react';
import { WorkflowDefinition } from './workflowTypes';
import { PatrolSchedule } from '../../../../types';

interface WorkflowListViewProps {
  workflows: WorkflowDefinition[];
  schedules?: PatrolSchedule[];
  activeWorkflowId: string;
  onSelectWorkflow: (id: string) => void;
  onCreateWorkflow: () => void;
  onDuplicateWorkflow: (id: string) => void;
  onDeleteWorkflow: (id: string) => void;
  onRunWorkflow: (wf: WorkflowDefinition) => void;
  onOpenBuilder: (id: string) => void;
  lang?: 'vi' | 'en';
}

export const WorkflowListView: React.FC<WorkflowListViewProps> = ({
  workflows,
  schedules = [],
  activeWorkflowId,
  onSelectWorkflow,
  onCreateWorkflow,
  onDuplicateWorkflow,
  onDeleteWorkflow,
  onRunWorkflow,
  onOpenBuilder,
  lang = 'vi'
}) => {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'DRAFT' | 'INACTIVE'>('ALL');
  const [filterType, setFilterType] = useState<'ALL' | 'DEFAULT' | 'CUSTOM'>('ALL');

  // Compute schedules linked to each workflow
  const getLinkedSchedulesCount = (wfId: string) => {
    return schedules.filter(s => 
      s.workflowId === wfId || 
      (wfId === 'wf_fire_security' && s.id === 'sch_1') ||
      (wfId === 'wf_away_patrol' && s.id === 'sch_2') ||
      (wfId === 'wf_kitchen_check' && s.id === 'sch_3') ||
      (wfId === 'wf_nursery_monitor' && s.id === 'sch_4')
    ).length;
  };

  const filteredWorkflows = workflows.filter(wf => {
    // Search match
    if (search.trim()) {
      const q = search.toLowerCase();
      const match = 
        wf.name.toLowerCase().includes(q) ||
        (wf.description && wf.description.toLowerCase().includes(q)) ||
        wf.id.toLowerCase().includes(q);
      if (!match) return false;
    }

    // Status filter
    if (filterStatus !== 'ALL') {
      if (wf.status.toUpperCase() !== filterStatus) return false;
    }

    // Type filter
    if (filterType !== 'ALL') {
      if (wf.type !== filterType) return false;
    }

    return true;
  });

  const getStatusBadge = (status: string) => {
    const s = status.toUpperCase();
    if (s === 'ACTIVE') {
      return (
        <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#059669]" />
          <span>{lang === 'vi' ? 'Hoạt động' : 'Active'}</span>
        </span>
      );
    }
    if (s === 'DRAFT') {
      return (
        <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-[#475569] border border-slate-200">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
          <span>{lang === 'vi' ? 'Bản nháp' : 'Draft'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A]">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        <span>{lang === 'vi' ? 'Tạm ngưng' : 'Inactive'}</span>
      </span>
    );
  };

  const getTypeBadge = (type: string) => {
    if (type === 'DEFAULT') {
      return (
        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#475569] border border-slate-200 text-[10px] font-mono font-bold uppercase tracking-wider inline-block">
          {lang === 'vi' ? 'Mặc định' : 'DEFAULT'}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md bg-[#E0F2FE] text-[#0284C7] border border-[#BAE6FD] text-[10px] font-mono font-bold uppercase tracking-wider inline-block">
        {lang === 'vi' ? 'Tùy chỉnh' : 'CUSTOM'}
      </span>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
      {/* Header with Search and Filter Toolbar */}
      <div className="p-5 border-b border-[#E2E8F0] bg-gradient-to-r from-[#F8FAFC] via-white to-[#F0F9FF] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-black text-[#0F172A] flex items-center space-x-2">
              <Layers className="w-4 h-4 text-[#0284C7]" />
              <span>{lang === 'vi' ? 'DANH SÁCH KỊCH BẢN' : 'WORKFLOW DIRECTORY'}</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {lang === 'vi' 
                ? 'Quản lý các định nghĩa quy trình thực thi của robot (Không giới hạn kịch bản tùy chỉnh).'
                : 'Manage robot task sequence definitions and custom autonomous routines.'}
            </p>
          </div>

          {/* THE SINGLE PRIMARY "Create Workflow" BUTTON */}
          <button
            type="button"
            id="btn-create-workflow-directory"
            onClick={onCreateWorkflow}
            className="px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-xl text-xs font-bold transition shadow-xs shadow-sky-600/20 cursor-pointer flex items-center space-x-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Tạo kịch bản mới' : 'Create Workflow'}</span>
          </button>
        </div>

        {/* Controls Row: Search Input & Dropdown Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* Search box */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              id="input-search-workflow"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'vi' ? 'Tìm theo tên kịch bản, mô tả, ID...' : 'Search by workflow name, description, ID...'}
              className="w-full pl-9 pr-4 py-2 bg-white border border-[#CBD5E1] rounded-xl text-xs font-medium text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0EA5E9] focus:ring-1 focus:ring-[#0EA5E9]"
            />
          </div>

          {/* Filter Dropdown Menus */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* 1. Type Filter Dropdown */}
            <div className="relative inline-flex items-center">
              <select
                id="select-workflow-type-filter"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as 'ALL' | 'DEFAULT' | 'CUSTOM')}
                className="appearance-none pl-3 pr-8 py-2 bg-white border border-[#CBD5E1] hover:border-[#0284C7] rounded-xl text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 cursor-pointer shadow-2xs transition"
              >
                <option value="ALL">
                  {lang === 'vi' ? `Phân loại: Tất cả (${workflows.length})` : `Type: All (${workflows.length})`}
                </option>
                <option value="DEFAULT">
                  {lang === 'vi' 
                    ? `Phân loại: Mặc định (${workflows.filter(w => w.type === 'DEFAULT').length})` 
                    : `Type: Default (${workflows.filter(w => w.type === 'DEFAULT').length})`}
                </option>
                <option value="CUSTOM">
                  {lang === 'vi' 
                    ? `Phân loại: Tùy chỉnh (${workflows.filter(w => w.type === 'CUSTOM').length})` 
                    : `Type: Custom (${workflows.filter(w => w.type === 'CUSTOM').length})`}
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 pointer-events-none" />
            </div>

            {/* 2. Status Filter Dropdown */}
            <div className="relative inline-flex items-center">
              <select
                id="select-workflow-status-filter"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'ALL' | 'ACTIVE' | 'DRAFT' | 'INACTIVE')}
                className="appearance-none pl-3 pr-8 py-2 bg-white border border-[#CBD5E1] hover:border-[#0284C7] rounded-xl text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 cursor-pointer shadow-2xs transition"
              >
                <option value="ALL">
                  {lang === 'vi' ? 'Trạng thái: Tất cả' : 'Status: All'}
                </option>
                <option value="ACTIVE">
                  {lang === 'vi' ? 'Trạng thái: Đang hoạt động' : 'Status: Active'}
                </option>
                <option value="DRAFT">
                  {lang === 'vi' ? 'Trạng thái: Bản nháp' : 'Status: Draft'}
                </option>
                <option value="INACTIVE">
                  {lang === 'vi' ? 'Trạng thái: Tạm ngưng' : 'Status: Inactive'}
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 pointer-events-none" />
            </div>

            {/* Reset Filters button if any filter is non-default */}
            {(filterType !== 'ALL' || filterStatus !== 'ALL' || search.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setFilterType('ALL');
                  setFilterStatus('ALL');
                  setSearch('');
                }}
                className="px-2.5 py-2 text-xs font-bold text-slate-500 hover:text-rose-600 bg-slate-100 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-xl transition cursor-pointer"
                title={lang === 'vi' ? 'Đặt lại bộ lọc' : 'Reset filters'}
              >
                {lang === 'vi' ? 'Đặt lại' : 'Reset'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F8FAFC] text-[#64748B] uppercase tracking-wider font-mono text-[10px] border-b border-[#E2E8F0]">
            <tr>
              <th className="px-6 py-3.5">{lang === 'vi' ? 'TÊN KỊCH BẢN' : 'NAME'}</th>
              <th className="px-4 py-3.5">{lang === 'vi' ? 'PHÂN LOẠI' : 'TYPE'}</th>
              <th className="px-4 py-3.5 text-center">{lang === 'vi' ? 'SỐ BƯỚC' : 'STEPS'}</th>
              <th className="px-4 py-3.5">{lang === 'vi' ? 'TRẠNG THÁI' : 'STATUS'}</th>
              <th className="px-4 py-3.5">{lang === 'vi' ? 'KÍCH HOẠT / LỊCH' : 'TRIGGER / SCHEDULE'}</th>
              <th className="px-4 py-3.5">{lang === 'vi' ? 'CẬP NHẬT' : 'LAST UPDATED'}</th>
              <th className="px-6 py-3.5 text-right">{lang === 'vi' ? 'THAO TÁC' : 'ACTIONS'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {filteredWorkflows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                  <div className="space-y-2">
                    <p className="font-semibold text-slate-600">
                      {lang === 'vi' ? 'Không tìm thấy kịch bản nào phù hợp bộ lọc.' : 'No workflows match the current filters.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setFilterStatus('ALL');
                        setFilterType('ALL');
                      }}
                      className="text-xs text-[#0284C7] underline font-bold cursor-pointer"
                    >
                      {lang === 'vi' ? 'Đặt lại bộ lọc' : 'Reset filters'}
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              filteredWorkflows.map((wf) => {
                const isSelected = wf.id === activeWorkflowId;
                const isDefault = wf.type === 'DEFAULT';
                const linkedSchedules = getLinkedSchedulesCount(wf.id);

                return (
                  <tr 
                    key={wf.id} 
                    className={`hover:bg-[#F8FAFC] transition ${isSelected ? 'bg-[#F0F9FF]/40' : ''}`}
                  >
                    {/* 1. Name column: CLICKABLE to open read-only Workflow Detail */}
                    <td className="px-6 py-4 min-w-[260px]">
                      <div className="space-y-1">
                        <button
                          type="button"
                          id={`btn-open-detail-${wf.id}`}
                          onClick={() => onSelectWorkflow(wf.id)}
                          className="text-xs font-bold text-[#0F172A] hover:text-[#0284C7] transition text-left cursor-pointer flex items-center space-x-1.5 group"
                          title={lang === 'vi' ? 'Xem chi tiết kịch bản' : 'View workflow details'}
                        >
                          <span className="underline decoration-transparent group-hover:decoration-[#0284C7] underline-offset-2">
                            {lang === 'vi' ? (wf.nameVI || wf.name) : (wf.nameEN || wf.name)}
                          </span>
                          <span className="text-[11px] text-[#0284C7] opacity-0 group-hover:opacity-100 transition">
                            →
                          </span>
                        </button>

                        {(wf.description || wf.descriptionVI || wf.descriptionEN) && (
                          <div className="text-[11px] text-[#64748B] line-clamp-1 max-w-sm">
                            {lang === 'vi' ? (wf.descriptionVI || wf.description) : (wf.descriptionEN || wf.description)}
                          </div>
                        )}
                        <div className="text-[10px] font-mono text-slate-400 flex items-center space-x-2">
                          <span>ID: {wf.id}</span>
                          {isSelected && (
                            <span className="px-1.5 py-0.2 rounded bg-sky-100 text-[#0284C7] text-[9px] font-bold">
                              {lang === 'vi' ? 'Đang chọn' : 'Viewing'}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* 2. Type column */}
                    <td className="px-4 py-4">
                      {getTypeBadge(wf.type)}
                    </td>

                    {/* 3. Steps count */}
                    <td className="px-4 py-4 text-center">
                      <span className="font-mono font-bold text-[#0F172A] bg-slate-100 px-2 py-1 rounded-md text-xs">
                        {wf.steps?.length || 0}
                      </span>
                    </td>

                    {/* 4. Status badge */}
                    <td className="px-4 py-4">
                      {getStatusBadge(wf.status)}
                    </td>

                    {/* 5. Trigger / Schedule */}
                    <td className="px-4 py-4 text-[#64748B]">
                      <div className="space-y-0.5">
                        <div className="font-bold text-[#0F172A] text-[11px]">
                          {wf.trigger === 'time' 
                            ? (lang === 'vi' ? 'Định kỳ theo giờ' : 'Scheduled Time')
                            : wf.trigger === 'away_mode' 
                            ? (lang === 'vi' ? 'Chế độ vắng nhà' : 'Away Mode')
                            : wf.trigger === 'sensor_event' 
                            ? (lang === 'vi' ? 'Sự kiện cảm biến' : 'Sensor Event')
                            : (lang === 'vi' ? 'Kích hoạt thủ công' : 'Manual Dispatch')}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 truncate max-w-[160px]">
                          {lang === 'vi' ? (wf.scheduleVI || wf.schedule) : (wf.scheduleEN || wf.schedule)}
                        </div>
                        <div className="flex items-center space-x-1 text-[10px] font-medium text-slate-500">
                          <CalendarClock className="w-3 h-3 text-slate-400" />
                          <span>
                            {linkedSchedules > 0 
                              ? (lang === 'vi' ? `Dùng trong ${linkedSchedules} lịch` : `Used by ${linkedSchedules} schedule${linkedSchedules > 1 ? 's' : ''}`)
                              : (lang === 'vi' ? 'Chưa gán vào lịch' : 'No schedules linked')}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* 6. Last Updated */}
                    <td className="px-4 py-4 text-[#64748B] text-[11px] font-mono whitespace-nowrap">
                      {lang === 'vi' ? (wf.updatedAtVI || wf.updatedAt) : (wf.updatedAtEN || wf.updatedAt)}
                    </td>

                    {/* 7. ACTIONS column */}
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end space-x-1.5">
                        {/* Edit */}
                        <button
                          type="button"
                          id={`btn-edit-wf-${wf.id}`}
                          onClick={() => onOpenBuilder(wf.id)}
                          className="px-2.5 py-1 text-xs font-bold text-[#0284C7] bg-[#E0F2FE] hover:bg-sky-100 border border-[#BAE6FD] rounded-lg transition cursor-pointer flex items-center space-x-1 shadow-2xs"
                          title={lang === 'vi' ? 'Chỉnh sửa kịch bản' : 'Edit Workflow'}
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{lang === 'vi' ? 'Sửa' : 'Edit'}</span>
                        </button>

                        {/* Duplicate */}
                        <button
                          type="button"
                          id={`btn-dup-wf-${wf.id}`}
                          onClick={() => onDuplicateWorkflow(wf.id)}
                          className="px-2.5 py-1 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition cursor-pointer flex items-center space-x-1 shadow-2xs"
                          title={lang === 'vi' ? 'Nhân bản kịch bản' : 'Duplicate Workflow'}
                        >
                          <Copy className="w-3 h-3 text-slate-500" />
                          <span>{lang === 'vi' ? 'Nhân bản' : 'Duplicate'}</span>
                        </button>

                        {/* Run Now */}
                        <button
                          type="button"
                          id={`btn-run-wf-${wf.id}`}
                          onClick={() => onRunWorkflow(wf)}
                          className="px-2.5 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition cursor-pointer flex items-center space-x-1 shadow-2xs"
                          title={lang === 'vi' ? 'Chạy kịch bản ngay' : 'Run Workflow Now'}
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>{lang === 'vi' ? 'Chạy' : 'Run'}</span>
                        </button>

                        {/* Delete */}
                        {!isDefault ? (
                          <button
                            type="button"
                            id={`btn-del-wf-${wf.id}`}
                            onClick={() => onDeleteWorkflow(wf.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg transition cursor-pointer"
                            title={lang === 'vi' ? 'Xóa kịch bản' : 'Delete Workflow'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
