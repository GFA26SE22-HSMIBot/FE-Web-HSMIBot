import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock, Clock, Play, Pause, Plus, RefreshCw, Search,
  CheckCircle2, AlertCircle, Trash2, Pencil, History, Bot,
  Layers, ArrowRight, ShieldCheck, X, LoaderCircle, Sparkles, Filter,
  Check, ChevronRight, AlertTriangle
} from 'lucide-react';
import { Language } from '../../../types';
import {
  scheduleApi, ScheduleView, ScheduleWrite, ScheduleExecution,
  workflowApi, WorkflowDefinition,
  missionApi, HouseRobotSummary
} from '../../../services';

interface WorkflowSchedulesPanelProps {
  lang: Language;
  houseId?: number;
  isOwner?: boolean;
}

type Notice = { ok: boolean; text: string };

const CRON_PRESETS = [
  { labelVI: 'Mỗi ngày lúc 07:00 sáng', labelEN: 'Daily at 07:00 AM', expr: '0 0 7 * * *' },
  { labelVI: 'Mỗi ngày lúc 12:00 trưa', labelEN: 'Daily at 12:00 PM', expr: '0 0 12 * * *' },
  { labelVI: 'Mỗi ngày lúc 22:00 tối (Ban đêm)', labelEN: 'Daily at 10:00 PM', expr: '0 0 22 * * *' },
  { labelVI: 'Mỗi 2 giờ một lần', labelEN: 'Every 2 hours', expr: '0 0 */2 * * *' },
  { labelVI: 'Mỗi 4 giờ một lần', labelEN: 'Every 4 hours', expr: '0 0 */4 * * *' },
];

function formatDateTime(value: string | null | undefined, vi: boolean) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-US', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }).format(date);
}

function humanizeCron(expr: string | null | undefined, vi: boolean): string {
  if (!expr) return '—';
  const preset = CRON_PRESETS.find(p => p.expr === expr.trim());
  if (preset) return vi ? preset.labelVI : preset.labelEN;
  return expr;
}

export const WorkflowSchedulesPanel: React.FC<WorkflowSchedulesPanelProps> = ({
  lang,
  houseId,
  isOwner = true,
}) => {
  const vi = lang === 'vi';

  // Data states
  const [schedules, setSchedules] = useState<ScheduleView[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);
  const [robots, setRobots] = useState<HouseRobotSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL');
  const [notice, setNotice] = useState<Notice | null>(null);

  // Busy keys
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingSchedule, setEditingSchedule] = useState<ScheduleView | null>(null);
  const [formData, setFormData] = useState<ScheduleWrite>({
    name: '',
    description: '',
    workflowId: 0,
    robotSelection: 'ANY_ONLINE',
    robotId: null,
    scheduleType: 'CRON',
    cronExpression: '0 0 7 * * *',
    repeatInterval: 3600,
    timezone: 'Asia/Ho_Chi_Minh',
    misfirePolicy: 'SKIP',
    maxRetries: 3,
    enabled: true,
  });

  // History modal state
  const [historySchedule, setHistorySchedule] = useState<ScheduleView | null>(null);
  const [historyItems, setHistoryItems] = useState<ScheduleExecution[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Delete confirmation
  const [deletingSchedule, setDeletingSchedule] = useState<ScheduleView | null>(null);

  const showToast = useCallback((ok: boolean, text: string) => {
    setNotice({ ok, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  // Load schedules, workflows, and robots
  const loadData = useCallback(async () => {
    if (!houseId) return;
    setLoading(true);
    try {
      const [schedPage, wfPage, robotList] = await Promise.all([
        scheduleApi.list(houseId, 0, 100),
        workflowApi.list(houseId, 0, 100, 'ACTIVE').catch(() => ({ items: [], content: [] })),
        missionApi.listRobots(houseId).catch(() => []),
      ]);
      setSchedules(schedPage.content || []);
      setWorkflows(wfPage.items || wfPage.content || []);
      setRobots(robotList || []);
    } catch (err: unknown) {
      showToast(false, err instanceof Error ? err.message : (vi ? 'Không thể tải lịch trình.' : 'Failed to load schedules.'));
    } finally {
      setLoading(false);
    }
  }, [houseId, vi, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Filtered schedules
  const filteredSchedules = useMemo(() => {
    let list = schedules;
    if (statusFilter !== 'ALL') {
      list = list.filter(s => s.status === statusFilter);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(s =>
        s.name.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        String(s.scheduleId).includes(q)
      );
    }
    return list;
  }, [schedules, statusFilter, query]);

  // Statistics
  const stats = useMemo(() => {
    const total = schedules.length;
    const active = schedules.filter(s => s.status === 'ACTIVE').length;
    const paused = schedules.filter(s => s.status === 'PAUSED').length;
    return { total, active, paused };
  }, [schedules]);

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingSchedule(null);
    setFormData({
      name: '',
      description: '',
      workflowId: workflows[0]?.workflowId || 0,
      robotSelection: 'ANY_ONLINE',
      robotId: null,
      scheduleType: 'CRON',
      cronExpression: '0 0 7 * * *',
      repeatInterval: 3600,
      timezone: 'Asia/Ho_Chi_Minh',
      misfirePolicy: 'SKIP',
      maxRetries: 3,
      enabled: true,
    });
    setModalMode('create');
  };

  // Open Edit Modal
  const handleOpenEdit = async (schedule: ScheduleView) => {
    if (!houseId) return;
    setEditingSchedule(schedule);
    setFormData({
      name: schedule.name,
      description: schedule.description || '',
      workflowId: schedule.workflowId,
      robotSelection: schedule.robotSelection || 'ANY_ONLINE',
      robotId: schedule.robotId || null,
      scheduleType: schedule.scheduleType,
      cronExpression: schedule.cronExpression || '0 0 7 * * *',
      repeatInterval: schedule.repeatInterval || 3600,
      timezone: schedule.timezone || 'Asia/Ho_Chi_Minh',
      misfirePolicy: (schedule.misfirePolicy as 'SKIP' | 'FIRE_NOW') || 'SKIP',
      maxRetries: schedule.maxRetries ?? 3,
      enabled: schedule.enabled,
    });
    setModalMode('edit');
  };

  // Submit Create or Edit
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!houseId) return;
    if (!formData.name.trim()) {
      showToast(false, vi ? 'Vui lòng nhập tên lịch trình.' : 'Please enter schedule name.');
      return;
    }
    if (!formData.workflowId) {
      showToast(false, vi ? 'Vui lòng chọn quy trình cần chạy.' : 'Please select a workflow.');
      return;
    }

    setBusyAction('submit-form');
    try {
      if (modalMode === 'create') {
        await scheduleApi.create(houseId, formData);
        showToast(true, vi ? 'Đã tạo lịch trình tự động thành công.' : 'Schedule created successfully.');
      } else if (modalMode === 'edit' && editingSchedule) {
        // If schedule is currently ACTIVE, BE requires it to be PAUSED before update
        if (editingSchedule.status === 'ACTIVE') {
          await scheduleApi.disable(houseId, editingSchedule.scheduleId);
        }
        await scheduleApi.update(houseId, editingSchedule.scheduleId, formData);
        // If it was originally enabled, re-enable it
        if (formData.enabled) {
          await scheduleApi.enable(houseId, editingSchedule.scheduleId);
        }
        showToast(true, vi ? 'Đã cập nhật lịch trình thành công.' : 'Schedule updated successfully.');
      }
      setModalMode(null);
      await loadData();
    } catch (err: unknown) {
      showToast(false, err instanceof Error ? err.message : (vi ? 'Thao tác thất bại.' : 'Operation failed.'));
    } finally {
      setBusyAction(null);
    }
  };

  // Toggle Active / Paused
  const handleToggleSchedule = async (schedule: ScheduleView) => {
    if (!houseId) return;
    const key = `toggle-${schedule.scheduleId}`;
    setBusyAction(key);
    try {
      if (schedule.status === 'ACTIVE') {
        await scheduleApi.disable(houseId, schedule.scheduleId);
        showToast(true, vi ? `Đã tạm dừng lịch trình "${schedule.name}".` : `Paused "${schedule.name}".`);
      } else {
        await scheduleApi.enable(houseId, schedule.scheduleId);
        showToast(true, vi ? `Đã kích hoạt lịch trình "${schedule.name}".` : `Activated "${schedule.name}".`);
      }
      await loadData();
    } catch (err: unknown) {
      showToast(false, err instanceof Error ? err.message : (vi ? 'Không thể đổi trạng thái.' : 'Could not change status.'));
    } finally {
      setBusyAction(null);
    }
  };

  // Delete Schedule
  const handleDeleteSchedule = async () => {
    if (!houseId || !deletingSchedule) return;
    const id = deletingSchedule.scheduleId;
    setBusyAction(`delete-${id}`);
    try {
      await scheduleApi.delete(houseId, id);
      showToast(true, vi ? 'Đã xóa lịch trình thành công.' : 'Schedule deleted successfully.');
      setDeletingSchedule(null);
      await loadData();
    } catch (err: unknown) {
      showToast(false, err instanceof Error ? err.message : (vi ? 'Không thể xóa lịch trình.' : 'Could not delete schedule.'));
    } finally {
      setBusyAction(null);
    }
  };

  // Open History Modal
  const handleOpenHistory = async (schedule: ScheduleView) => {
    if (!houseId) return;
    setHistorySchedule(schedule);
    setLoadingHistory(true);
    setHistoryItems([]);
    try {
      const items = await scheduleApi.history(houseId, schedule.scheduleId);
      setHistoryItems(items || []);
    } catch (err: unknown) {
      showToast(false, err instanceof Error ? err.message : (vi ? 'Không thể tải lịch sử kích hoạt.' : 'Could not load execution history.'));
    } finally {
      setLoadingHistory(false);
    }
  };

  return (
    <div className="min-h-full bg-[#f8fafc] p-4 md:p-8">
      {/* Toast Notification */}
      {notice && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-[160] flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-xl backdrop-blur-md transition-all ${
            notice.ok ? 'border-emerald-200 bg-emerald-50/95 text-emerald-800' : 'border-rose-200 bg-rose-50/95 text-rose-800'
          }`}
        >
          {notice.ok ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <AlertCircle className="h-5 w-5 text-rose-600" />}
          <span className="text-xs font-semibold">{notice.text}</span>
          <button onClick={() => setNotice(null)} className="p-1 hover:opacity-70">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header Ribbon */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                <CalendarClock className="h-4 w-4" />
              </span>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
                {vi ? 'Lịch trình tự động' : 'Automated Schedules'}
              </h1>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {vi
                ? 'Thiết lập thời gian biểu và chu kỳ kích hoạt các quy trình tuần tra hoặc nhiệm vụ an ninh cho robot.'
                : 'Configure cron schedules and recurrence intervals for robot patrol workflows and missions.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 shadow-2xs hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{vi ? 'Làm mới' : 'Refresh'}</span>
            </button>

            {isOwner && (
              <button
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                <span>{vi ? 'Tạo lịch trình mới' : 'New schedule'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Stats bar */}
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              {vi ? 'Tổng số lịch trình' : 'Total Schedules'}
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</div>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
            <div className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">
              {vi ? 'Đang hoạt động' : 'Active'}
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">{stats.active}</div>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              {vi ? 'Đang tạm dừng' : 'Paused'}
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-600">{stats.paused}</div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={vi ? 'Tìm theo tên, mô tả hoặc mã lịch trình…' : 'Search by name or description…'}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            {(['ALL', 'ACTIVE', 'PAUSED'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === tab
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-500/20'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab === 'ALL'
                  ? vi ? 'Tất cả' : 'All'
                  : tab === 'ACTIVE'
                  ? vi ? 'Hoạt động' : 'Active'
                  : vi ? 'Tạm dừng' : 'Paused'}
              </button>
            ))}
          </div>
        </div>

        {/* Schedules Cards List */}
        {loading && schedules.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
            <LoaderCircle className="h-8 w-8 animate-spin text-blue-600" />
            <p className="text-sm font-medium">{vi ? 'Đang tải danh sách lịch trình…' : 'Loading schedules…'}</p>
          </div>
        ) : filteredSchedules.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-50 text-slate-400 ring-1 ring-slate-200 mb-3">
              <CalendarClock className="h-7 w-7 text-slate-400" />
            </div>
            <h3 className="text-base font-bold text-slate-800">
              {query || statusFilter !== 'ALL'
                ? vi ? 'Không tìm thấy lịch trình phù hợp' : 'No matching schedules found'
                : vi ? 'Chưa có lịch trình tự động nào' : 'No automated schedules configured'}
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              {vi
                ? 'Tạo lịch trình giúp robot tự động tuần tra định kỳ theo giờ hoặc mốc thời gian bạn chỉ định.'
                : 'Create a schedule to have the robot autonomously execute patrol missions at designated times.'}
            </p>
            {isOwner && !query && statusFilter === 'ALL' && (
              <button
                onClick={handleOpenCreate}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                {vi ? 'Tạo lịch trình đầu tiên' : 'Create first schedule'}
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredSchedules.map((schedule) => {
              const wf = workflows.find(w => w.workflowId === schedule.workflowId);
              const isToggling = busyAction === `toggle-${schedule.scheduleId}`;
              const isDeleting = busyAction === `delete-${schedule.scheduleId}`;

              return (
                <div
                  key={schedule.scheduleId}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition hover:border-blue-300 hover:shadow-md"
                >
                  <div className="space-y-3">
                    {/* Top Row: Name and Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 transition">
                            {schedule.name}
                          </h3>
                        </div>
                        {schedule.description && (
                          <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                            {schedule.description}
                          </p>
                        )}
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${
                          schedule.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                            : 'bg-slate-100 text-slate-600 ring-slate-200'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            schedule.status === 'ACTIVE' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                          }`}
                        />
                        {schedule.status === 'ACTIVE' ? (vi ? 'Hoạt động' : 'Active') : (vi ? 'Tạm dừng' : 'Paused')}
                      </span>
                    </div>

                    {/* Workflow Info Tag */}
                    <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700 border border-slate-100">
                      <Layers className="h-4 w-4 shrink-0 text-blue-500" />
                      <div className="min-w-0 flex-1 truncate">
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">{vi ? 'Quy trình chạy' : 'Workflow'}</span>
                        <span className="font-semibold text-slate-800">{wf?.name || `Workflow #${schedule.workflowId}`}</span>
                      </div>
                    </div>

                    {/* Schedule Rule details */}
                    <div className="space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-medium text-slate-700">
                          {schedule.scheduleType === 'CRON'
                            ? humanizeCron(schedule.cronExpression, vi)
                            : vi
                            ? `Mỗi ${Math.round((schedule.repeatInterval || 3600) / 60)} phút`
                            : `Every ${Math.round((schedule.repeatInterval || 3600) / 60)} mins`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <Bot className="h-3.5 w-3.5 text-slate-400" />
                        <span>
                          {schedule.robotSelection === 'FIXED' && schedule.robotId
                            ? vi ? `Chỉ định Robot #${schedule.robotId}` : `Assigned to Robot #${schedule.robotId}`
                            : vi ? 'Robot khả dụng bất kỳ (ANY_ONLINE)' : 'Any online robot'}
                        </span>
                      </div>

                      {schedule.nextRunAt && (
                        <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                          <span>{vi ? 'Lần chạy tiếp theo: ' : 'Next run: '}</span>
                          <span className="font-semibold text-slate-700">
                            {formatDateTime(schedule.nextRunAt, vi)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5">
                    <div className="flex items-center gap-1.5">
                      {isOwner && (
                        <button
                          type="button"
                          disabled={isToggling}
                          onClick={() => void handleToggleSchedule(schedule)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                            schedule.status === 'ACTIVE'
                              ? 'text-slate-600 hover:bg-slate-100'
                              : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100/80 ring-1 ring-emerald-600/20'
                          } disabled:opacity-50`}
                          title={schedule.status === 'ACTIVE' ? (vi ? 'Tạm dừng' : 'Pause') : (vi ? 'Bật' : 'Enable')}
                        >
                          {isToggling ? (
                            <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                          ) : schedule.status === 'ACTIVE' ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          <span>{schedule.status === 'ACTIVE' ? (vi ? 'Tạm dừng' : 'Pause') : (vi ? 'Bật' : 'Enable')}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleOpenHistory(schedule)}
                        className="inline-flex items-center gap-1 rounded-xl p-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                        title={vi ? 'Xem lịch sử kích hoạt' : 'Execution history'}
                      >
                        <History className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{vi ? 'Lịch sử' : 'History'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {isOwner && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleOpenEdit(schedule)}
                            className="rounded-xl p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                            title={vi ? 'Chỉnh sửa' : 'Edit'}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setDeletingSchedule(schedule)}
                            className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                            title={vi ? 'Xóa lịch trình' : 'Delete'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CREATE & EDIT MODAL */}
      {modalMode && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalMode(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex w-full max-w-4xl flex-col max-h-[92vh] overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-900/10"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4.5 bg-slate-50/80 shrink-0">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100/70 text-blue-700 ring-1 ring-blue-500/10">
                  <CalendarClock className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {modalMode === 'create'
                      ? vi ? 'Tạo lịch trình tự động' : 'Create Automated Schedule'
                      : vi ? 'Chỉnh sửa lịch trình' : 'Edit Schedule'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {vi ? 'Điền thông tin quy trình, mốc thời gian kích hoạt và robot thực thi' : 'Set up workflow, trigger schedule and target robot'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalMode(null)}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmitForm} className="flex flex-col flex-1 overflow-hidden">
              <div className="flex-1 overflow-y-auto px-6 py-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Left Column: General & Workflow & Robot info */}
                  <div className="space-y-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {vi ? '1. Thông tin quy trình & Robot' : '1. Workflow & Robot'}
                    </div>

                    {/* Name */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        {vi ? 'Tên lịch trình' : 'Schedule name'} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder={vi ? 'Ví dụ: Tuần tra buổi sáng, Kiểm tra an ninh đêm…' : 'e.g. Morning patrol…'}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>

                    {/* Workflow selection */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        {vi ? 'Quy trình thực thi' : 'Workflow to execute'} <span className="text-rose-500">*</span>
                      </label>
                      <select
                        required
                        value={formData.workflowId}
                        onChange={(e) => setFormData({ ...formData, workflowId: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs outline-none focus:border-blue-500"
                      >
                        <option value={0} disabled>
                          {vi ? '-- Chọn quy trình đang hoạt động --' : '-- Select active workflow --'}
                        </option>
                        {workflows.map((wf) => (
                          <option key={wf.workflowId} value={wf.workflowId}>
                            {wf.name} (v{wf.versionNo} - {wf.workflowType})
                          </option>
                        ))}
                      </select>
                      {workflows.length === 0 && (
                        <p className="mt-1 text-[11px] text-amber-600">
                          {vi ? 'Chưa có quy trình nào ở trạng thái ACTIVE. Vui lòng kích hoạt quy trình trước.' : 'No active workflows available.'}
                        </p>
                      )}
                    </div>

                    {/* Robot Selection */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        {vi ? 'Chọn robot thực thi' : 'Robot selection'}
                      </label>
                      <select
                        value={formData.robotSelection}
                        onChange={(e) => {
                          const val = e.target.value as 'ANY_ONLINE' | 'FIXED';
                          setFormData({
                            ...formData,
                            robotSelection: val,
                            robotId: val === 'FIXED' ? (robots[0]?.robotId || null) : null,
                          });
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs outline-none focus:border-blue-500"
                      >
                        <option value="ANY_ONLINE">
                          {vi ? 'Robot trực tuyến bất kỳ (Khuyên dùng)' : 'Any online robot (Recommended)'}
                        </option>
                        <option value="FIXED">
                          {vi ? 'Chỉ định robot cụ thể' : 'Specific robot only'}
                        </option>
                      </select>

                      {formData.robotSelection === 'FIXED' && (
                        <div className="mt-2">
                          <select
                            value={formData.robotId || ''}
                            onChange={(e) => setFormData({ ...formData, robotId: Number(e.target.value) })}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs outline-none focus:border-blue-500"
                          >
                            {robots.map((r) => (
                              <option key={r.robotId} value={r.robotId}>
                                Robot #{r.robotId} {r.robotName ? `- ${r.robotName}` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Description */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        {vi ? 'Mô tả (tùy chọn)' : 'Description (optional)'}
                      </label>
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={formData.description || ''}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        placeholder={vi ? 'Mô tả mục đích hoặc ghi chú của lịch trình này…' : 'Describe purpose…'}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>

                    {/* Enabled toggle */}
                    <div className="flex items-center justify-between rounded-2xl border border-slate-200 p-3.5 bg-slate-50/60">
                      <div>
                        <span className="text-xs font-bold text-slate-800 block">
                          {vi ? 'Kích hoạt ngay' : 'Enable immediately'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {vi ? 'Lịch trình sẽ sẵn sàng hoạt động ngay sau khi lưu' : 'Schedule will be active right away'}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={formData.enabled}
                        onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                        className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {/* Right Column: Trigger type & Timing & Advanced options */}
                  <div className="space-y-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {vi ? '2. Thời gian biểu & Kích hoạt' : '2. Timing & Trigger'}
                    </div>

                    {/* Schedule Type Selection */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1.5">
                        {vi ? 'Kiểu kích hoạt' : 'Schedule Type'}
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, scheduleType: 'CRON' })}
                          className={`rounded-2xl border p-3 text-left text-xs transition ${
                            formData.scheduleType === 'CRON'
                              ? 'border-blue-500 bg-blue-50/80 text-blue-900 font-bold ring-1 ring-blue-500/20'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-semibold text-xs">{vi ? 'Thời gian biểu Cron' : 'Cron Schedule'}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{vi ? 'Chạy theo mốc giờ cố định' : 'Fixed time daily/weekly'}</div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, scheduleType: 'INTERVAL' })}
                          className={`rounded-2xl border p-3 text-left text-xs transition ${
                            formData.scheduleType === 'INTERVAL'
                              ? 'border-blue-500 bg-blue-50/80 text-blue-900 font-bold ring-1 ring-blue-500/20'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-semibold text-xs">{vi ? 'Khoảng lặp định kỳ' : 'Recurrence Interval'}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{vi ? 'Lặp lại mỗi X phút/giờ' : 'Repeat every X minutes'}</div>
                        </button>
                      </div>
                    </div>

                    {/* Cron configuration */}
                    {formData.scheduleType === 'CRON' ? (
                      <div className="space-y-3 rounded-2xl bg-slate-50/80 p-4 border border-slate-200/80">
                        <label className="text-xs font-bold text-slate-700 block">
                          {vi ? 'Mẫu lịch phổ biến:' : 'Quick Presets:'}
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {CRON_PRESETS.map((p) => (
                            <button
                              type="button"
                              key={p.expr}
                              onClick={() => setFormData({ ...formData, cronExpression: p.expr })}
                              className={`rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition ${
                                formData.cronExpression === p.expr
                                  ? 'bg-blue-600 text-white shadow-xs'
                                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {vi ? p.labelVI : p.labelEN}
                            </button>
                          ))}
                        </div>

                        <div className="pt-1">
                          <label className="text-xs font-semibold text-slate-700 block mb-1">
                            {vi ? 'Biểu thức Cron 6 trường (Spring format)' : 'Cron Expression (6-part)'}
                          </label>
                          <input
                            type="text"
                            value={formData.cronExpression || ''}
                            onChange={(e) => setFormData({ ...formData, cronExpression: e.target.value })}
                            placeholder="0 0 7 * * *"
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-blue-500"
                          />
                          <p className="text-[10px] text-slate-400 mt-1">
                            {vi ? 'Định dạng: giây phút giờ ngày tháng thứ (ví dụ: "0 0 7 * * *" là 07:00 hàng ngày)' : 'Format: sec min hour day month day-of-week'}
                          </p>
                        </div>
                      </div>
                    ) : (
                      /* Interval configuration */
                      <div className="rounded-2xl bg-slate-50/80 p-4 border border-slate-200/80">
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          {vi ? 'Khoảng thời gian lặp lại (phút)' : 'Repeat interval (minutes)'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10080}
                          value={Math.round((formData.repeatInterval || 3600) / 60)}
                          onChange={(e) => setFormData({ ...formData, repeatInterval: Number(e.target.value) * 60 })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
                        />
                        <p className="text-[10px] text-slate-400 mt-1">
                          {vi ? 'Ví dụ: 30 = mỗi 30 phút, 60 = mỗi 1 giờ, 120 = mỗi 2 giờ' : 'e.g. 60 = every hour'}
                        </p>
                      </div>
                    )}

                    {/* Advanced options: Misfire policy & Max Retries */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">
                          {vi ? 'Chính sách bù giờ' : 'Misfire Policy'}
                        </label>
                        <select
                          value={formData.misfirePolicy}
                          onChange={(e) => setFormData({ ...formData, misfirePolicy: e.target.value as 'SKIP' | 'FIRE_NOW' })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
                        >
                          <option value="SKIP">{vi ? 'Bỏ qua nếu trễ (SKIP)' : 'Skip if missed'}</option>
                          <option value="FIRE_NOW">{vi ? 'Chạy bù ngay (FIRE_NOW)' : 'Fire immediately'}</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">
                          {vi ? 'Số lần thử lại' : 'Max Retries'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={formData.maxRetries ?? 3}
                          onChange={(e) => setFormData({ ...formData, maxRetries: Number(e.target.value) })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pinned Action Buttons Footer */}
              <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/80 px-6 py-4 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 shadow-2xs hover:bg-slate-50"
                >
                  {vi ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'submit-form'}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                >
                  {busyAction === 'submit-form' ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  {modalMode === 'create'
                    ? vi ? 'Tạo lịch trình' : 'Create schedule'
                    : vi ? 'Lưu thay đổi' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EXECUTION HISTORY MODAL */}
      {historySchedule && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-2xs"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHistorySchedule(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex w-full max-w-2xl flex-col max-h-[85vh] overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-900/10"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <History className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {vi ? 'Lịch sử kích hoạt' : 'Execution History'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {historySchedule.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setHistorySchedule(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingHistory ? (
                <div className="flex flex-col items-center justify-center py-12 text-slate-400 gap-2">
                  <LoaderCircle className="h-6 w-6 animate-spin text-blue-600" />
                  <span className="text-xs">{vi ? 'Đang tải lịch sử…' : 'Loading history…'}</span>
                </div>
              ) : historyItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center text-slate-400">
                  <Clock className="h-8 w-8 text-slate-300 mb-2" />
                  <p className="text-xs font-semibold text-slate-600">
                    {vi ? 'Chưa có lượt kích hoạt nào.' : 'No execution history recorded yet.'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {vi ? 'Lịch trình sẽ lưu lại lịch sử khi đến giờ chạy.' : 'Executions will appear when triggered.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                  {historyItems.map((item) => (
                    <div key={item.executionId} className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-4 gap-2 text-xs hover:bg-slate-50/60">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.status === 'COMPLETED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : item.status === 'FAILED'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-sky-50 text-sky-700'
                            }`}
                          >
                            {item.status}
                          </span>
                          <span className="font-semibold text-slate-800">
                            {formatDateTime(item.scheduledAt, vi)}
                          </span>
                        </div>
                        {item.missionId && (
                          <div className="text-[11px] text-slate-500">
                            {vi ? 'Nhiệm vụ phát sinh: ' : 'Mission ID: '}
                            <span className="font-mono font-semibold text-slate-700">#{item.missionId}</span>
                          </div>
                        )}
                        {item.errorMessage && (
                          <div className="text-[11px] text-rose-600">
                            {item.errorMessage}
                          </div>
                        )}
                      </div>

                      <div className="text-right text-[11px] text-slate-400">
                        <div>{vi ? `Lần thử: ${item.attempt}` : `Attempt: ${item.attempt}`}</div>
                        {item.completedAt && (
                          <div>{vi ? 'Xong: ' : 'Done: '}{formatDateTime(item.completedAt, vi)}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 p-4 bg-slate-50/50 flex justify-end">
              <button
                onClick={() => setHistorySchedule(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {vi ? 'Đóng' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingSchedule && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-2xs"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDeletingSchedule(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <Trash2 className="h-5 w-5" />
            </div>
            <h2 className="font-bold text-slate-900 text-sm">
              {vi ? 'Xác nhận xóa lịch trình?' : 'Delete this schedule?'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {deletingSchedule.name}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setDeletingSchedule(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                {vi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                onClick={() => void handleDeleteSchedule()}
                disabled={busyAction === `delete-${deletingSchedule.scheduleId}`}
                className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
              >
                {busyAction === `delete-${deletingSchedule.scheduleId}` ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  vi ? 'Xóa lịch trình' : 'Confirm delete'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
