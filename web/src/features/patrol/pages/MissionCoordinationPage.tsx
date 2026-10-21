import React, { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertCircle, Bot, Check,
  ChevronLeft, ChevronRight, CircleDashed, ClipboardList, Clock3, History, LoaderCircle,
  Plus, Radio, RefreshCw, Search, X,
} from 'lucide-react';
import { Language } from '../../../types';
import { HouseDetail } from '../../../services/houseApi';
import { MissionGazeboTestPanel } from './MissionGazeboTestPanel';
import {
  MissionBindingView, MissionEventView, MissionExecutionHistoryView, MissionExecutionView,
  MissionPage, MissionStatusHistoryView, MissionView, missionApi,
} from '../../../services/missionApi';
import { WorkflowBindingsPanel, WorkflowDefinitionsPanel, WorkflowEventsPanel, WorkflowRunsPanel } from './WorkflowPanels';

export type MissionSection = 'missions' | 'events' | 'history' | 'test' | 'workflows' | 'bindings' | 'runs' | 'live';

interface MissionCoordinationViewProps {
  lang: Language;
  selectedHouse: HouseDetail | null;
  activeSection: MissionSection;
}

const PAGE_SIZE = 20;

const statusLabels: Record<string, { vi: string; en: string }> = {
  QUEUED: { vi: 'Đang chờ', en: 'Queued' },
  RUNNING: { vi: 'Đang chạy', en: 'Running' },
  PAUSED: { vi: 'Tạm dừng', en: 'Paused' },
  CANCEL_REQUESTED: { vi: 'Đang yêu cầu hủy', en: 'Cancel requested' },
  RECONCILING: { vi: 'Đang đối soát', en: 'Reconciling' },
  COMPLETED: { vi: 'Hoàn thành', en: 'Completed' },
  FAILED: { vi: 'Thất bại', en: 'Failed' },
  CANCELLED: { vi: 'Đã hủy', en: 'Cancelled' },
};

const statusStyle: Record<string, string> = {
  QUEUED: 'bg-amber-50 text-amber-700 ring-amber-200',
  RUNNING: 'bg-sky-50 text-sky-700 ring-sky-200',
  PAUSED: 'bg-slate-100 text-slate-600 ring-slate-200',
  CANCEL_REQUESTED: 'bg-orange-50 text-orange-700 ring-orange-200',
  RECONCILING: 'bg-violet-50 text-violet-700 ring-violet-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  FAILED: 'bg-rose-50 text-rose-700 ring-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-500 ring-slate-200',
};

const terminalStatuses = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);

function formatDate(value: string | null | undefined, vi: boolean) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-US', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date);
}

function StatusBadge({ status, vi }: { status: string; vi: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold ring-1 ring-inset ${statusStyle[status] || 'bg-slate-100 text-slate-600 ring-slate-200'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${status === 'RUNNING' ? 'animate-pulse bg-sky-500' : 'bg-current'}`} />
      {statusLabels[status]?.[vi ? 'vi' : 'en'] || status}
    </span>
  );
}

function parseDetails(details?: string | null) {
  if (!details) return '';
  try {
    const parsed = JSON.parse(details);
    return Object.entries(parsed).map(([key, value]) => `${key}: ${String(value)}`).join(' · ');
  } catch {
    return details;
  }
}

const MissionMissionsView: React.FC<MissionCoordinationViewProps> = ({ lang, selectedHouse, activeSection }) => {
  const vi = lang === 'vi';
  const houseId = selectedHouse?.house.houseId;
  const isOwner = selectedHouse?.membership.role === 'OWNER';
  const copy = {
    title: vi ? 'Điều phối nhiệm vụ' : 'Mission coordination',
    subtitle: vi ? 'Theo dõi nhiệm vụ robot và trạng thái thực thi từ hệ thống.' : 'Monitor robot missions and execution states from the backend.',
    missions: vi ? 'Nhiệm vụ' : 'Missions',
    events: vi ? 'Sự kiện' : 'Events',
    history: vi ? 'Lịch sử' : 'History',
    create: vi ? 'Tạo nhiệm vụ' : 'Create mission',
    refresh: vi ? 'Tải lại' : 'Refresh',
    search: vi ? 'Tìm theo tên hoặc mã nhiệm vụ…' : 'Search mission name or ID…',
    allStatuses: vi ? 'Mọi trạng thái' : 'All statuses',
    mission: vi ? 'Nhiệm vụ' : 'Mission',
    robot: vi ? 'Robot' : 'Robot',
    created: vi ? 'Tạo lúc' : 'Created',
    status: vi ? 'Trạng thái' : 'Status',
    priority: vi ? 'Ưu tiên' : 'Priority',
    type: vi ? 'Loại' : 'Type',
    source: vi ? 'Nguồn' : 'Source',
    noHouse: vi ? 'Chọn một ngôi nhà để xem nhiệm vụ.' : 'Select a home to view its missions.',
    loading: vi ? 'Đang tải dữ liệu từ máy chủ…' : 'Loading data from the server…',
    loadError: vi ? 'Không tải được dữ liệu.' : 'Could not load data.',
    retry: vi ? 'Thử lại' : 'Retry',
    noMissions: vi ? 'Chưa có nhiệm vụ nào trong nhà này.' : 'There are no missions in this home yet.',
    noEvents: vi ? 'Chưa có sự kiện nào được ghi nhận.' : 'No mission events have been recorded.',
    noHistory: vi ? 'Chưa có nhiệm vụ để tra cứu lịch sử.' : 'There are no missions to inspect yet.',
    start: vi ? 'Bắt đầu' : 'Start',
    cancelMission: vi ? 'Hủy nhiệm vụ' : 'Cancel mission',
    details: vi ? 'Chi tiết nhiệm vụ' : 'Mission details',
    execution: vi ? 'Tiến trình thực thi' : 'Execution progress',
    stateChanges: vi ? 'Lịch sử trạng thái' : 'Status history',
    executionLog: vi ? 'Nhật ký thực thi' : 'Execution journal',
    noExecution: vi ? 'Mission này chưa có dữ liệu thực thi.' : 'This mission has no execution data.',
    close: vi ? 'Đóng' : 'Close',
    currentPage: vi ? 'Trang' : 'Page',
    of: vi ? '/' : 'of',
    eventsFor: vi ? 'Sự kiện theo thời gian' : 'Events by time',
    eventType: vi ? 'Lọc theo loại sự kiện' : 'Filter by event type',
    eventTitle: vi ? 'Sự kiện' : 'Event',
    time: vi ? 'Thời điểm' : 'Time',
    location: vi ? 'Vị trí' : 'Location',
    selectMission: vi ? 'Chọn nhiệm vụ để xem các lần chuyển trạng thái và nhật ký thực thi.' : 'Select a mission to review status changes and execution records.',
    selectedHome: vi ? 'Ngôi nhà' : 'Home',
    newTitle: vi ? 'Tạo nhiệm vụ mới' : 'Create a mission',
    newDescription: vi ? 'Nhiệm vụ được tạo ở trạng thái chờ, sau đó có thể bắt đầu từ danh sách.' : 'The mission will be queued and can be started from the list.',
    name: vi ? 'Tên nhiệm vụ' : 'Mission name',
    robotId: vi ? 'ID robot' : 'Robot ID',
    robotIdHint: vi ? 'BE chưa có API liệt kê robot; nhập ID robot thuộc ngôi nhà này.' : 'The backend has no robot list endpoint yet. Enter a robot ID from this home.',
    binding: vi ? 'Kịch bản được phép chạy' : 'Runnable workflow',
    chooseBinding: vi ? 'Chọn kịch bản' : 'Select a workflow',
    bindingHint: vi ? 'Mission cần Binding để có snapshot thực thi và chạy được trên robot.' : 'A binding is required to create the execution snapshot and run on the robot.',
    noBindings: vi ? 'Nhà này chưa có kịch bản được bật để chạy nhiệm vụ.' : 'This home has no enabled workflow bindings.',
    priorityHint: vi ? 'Ưu tiên (0–100)' : 'Priority (0–100)',
    required: vi ? 'Vui lòng nhập tên, ID robot hợp lệ và chọn kịch bản.' : 'Enter a name, a valid robot ID, and select a workflow.',
    save: vi ? 'Tạo nhiệm vụ' : 'Create mission',
    cancel: vi ? 'Hủy' : 'Cancel',
    saving: vi ? 'Đang tạo…' : 'Creating…',
    success: vi ? 'Đã tạo nhiệm vụ.' : 'Mission created.',
    noMore: vi ? 'Không còn dữ liệu' : 'No more records',
  };

  const [missionPage, setMissionPage] = useState<MissionPage<MissionView> | null>(null);
  const [eventPage, setEventPage] = useState<MissionPage<MissionEventView> | null>(null);
  const [page, setPage] = useState(0);
  const [eventListPage, setEventListPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const [selectedMissionId, setSelectedMissionId] = useState<number | null>(null);
  const [selectedMission, setSelectedMission] = useState<MissionView | null>(null);
  const [statusHistory, setStatusHistory] = useState<MissionStatusHistoryView[]>([]);
  const [execution, setExecution] = useState<MissionExecutionView | null>(null);
  const [executionHistory, setExecutionHistory] = useState<MissionExecutionHistoryView[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [busyAction, setBusyAction] = useState<'start' | 'pause' | 'resume' | 'cancel' | 'event' | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [bindings, setBindings] = useState<MissionBindingView[]>([]);
  const [bindingsLoading, setBindingsLoading] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState('');
  const [form, setForm] = useState({ name: '', robotId: '', type: 'PATROL', priority: '0', bindingId: '' });

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    setPage(0);
    setEventListPage(0);
    setSelectedMissionId(null);
    setSelectedMission(null);
  }, [houseId, activeSection]);

  useEffect(() => {
    if (!houseId || activeSection === 'events' || activeSection === 'test') return;
    let current = true;
    setLoading(true);
    setError('');
    missionApi.list(houseId, {
      page,
      size: PAGE_SIZE,
      status: activeSection === 'missions' ? statusFilter || undefined : undefined,
    }).then((result) => {
      if (current) setMissionPage(result);
    }).catch((cause: unknown) => {
      if (current) setError(cause instanceof Error ? cause.message : copy.loadError);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [houseId, activeSection, page, statusFilter, reloadToken, copy.loadError]);

  useEffect(() => {
    if (!houseId || activeSection !== 'events') return;
    let current = true;
    setLoading(true);
    setError('');
    missionApi.listEvents(houseId, eventListPage, 30, eventTypeFilter.trim() || undefined)
      .then((result) => { if (current) setEventPage(result); })
      .catch((cause: unknown) => { if (current) setError(cause instanceof Error ? cause.message : copy.loadError); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [houseId, activeSection, eventListPage, eventTypeFilter, reloadToken, copy.loadError]);

  useEffect(() => {
    if (!showCreate || !houseId) return;
    let current = true;
    setBindingsLoading(true);
    missionApi.listBindings(houseId)
      .then((result) => {
        if (!current) return;
        const runnable = result.content.filter((binding) => binding.enabled && (isOwner || binding.memberExecutionEnabled));
        setBindings(runnable);
        setForm((previous) => ({ ...previous, bindingId: previous.bindingId || String(runnable[0]?.bindingId || '') }));
      })
      .catch((cause: unknown) => { if (current) setCreateError(cause instanceof Error ? cause.message : copy.loadError); })
      .finally(() => { if (current) setBindingsLoading(false); });
    return () => { current = false; };
  }, [showCreate, houseId, isOwner, copy.loadError]);

  useEffect(() => {
    if (!selectedMissionId) return;
    let current = true;
    setDetailLoading(true);
    setDetailError('');
    setSelectedMission(null);
    Promise.allSettled([
      missionApi.get(selectedMissionId),
      missionApi.history(selectedMissionId, 0, 30),
      missionApi.execution(selectedMissionId),
      missionApi.executionHistory(selectedMissionId, 0, 50),
    ]).then(([missionResult, historyResult, executionResult, journalResult]) => {
      if (!current) return;
      if (missionResult.status === 'fulfilled') setSelectedMission(missionResult.value);
      else setDetailError(missionResult.reason instanceof Error ? missionResult.reason.message : copy.loadError);
      setStatusHistory(historyResult.status === 'fulfilled' ? historyResult.value.content : []);
      setExecution(executionResult.status === 'fulfilled' ? executionResult.value : null);
      setExecutionHistory(journalResult.status === 'fulfilled' ? journalResult.value.content : []);
    }).finally(() => { if (current) setDetailLoading(false); });
    return () => { current = false; };
  }, [selectedMissionId, reloadToken, copy.loadError]);

  const filteredMissions = useMemo(() => {
    const records = missionPage?.content || [];
    const needle = query.trim().toLowerCase();
    if (!needle) return records;
    return records.filter((item) => item.name.toLowerCase().includes(needle) || String(item.id).includes(needle));
  }, [missionPage, query]);

  const openCreate = () => {
    setCreateError('');
    setNotice(null);
    setForm({ name: '', robotId: '', type: 'PATROL', priority: '0', bindingId: '' });
    setShowCreate(true);
  };

  const submitCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!houseId) return;
    const robotId = Number(form.robotId);
    const bindingId = Number(form.bindingId);
    const priority = Number(form.priority);
    if (!form.name.trim() || !Number.isSafeInteger(robotId) || robotId <= 0 || !Number.isSafeInteger(bindingId) || bindingId <= 0) {
      setCreateError(copy.required);
      return;
    }
    if (!Number.isInteger(priority) || priority < 0 || priority > 100) {
      setCreateError(vi ? 'Mức ưu tiên phải từ 0 đến 100.' : 'Priority must be between 0 and 100.');
      return;
    }
    setCreateBusy(true);
    setCreateError('');
    try {
      const created = await missionApi.create(houseId, {
        robotId,
        bindingId,
        name: form.name.trim(),
        type: form.type.trim() || 'PATROL',
        priority,
        triggerType: 'MANUAL',
      });
      setShowCreate(false);
      setStatusFilter('');
      setQuery('');
      setPage(0);
      setSelectedMissionId(created.id);
      setNotice({ type: 'success', text: copy.success });
      refresh();
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : copy.loadError);
    } finally {
      setCreateBusy(false);
    }
  };

  const runAction = async (action: 'start' | 'pause' | 'resume' | 'cancel') => {
    if (!selectedMissionId) return;
    setBusyAction(action);
    setNotice(null);
    try {
      if (action === 'start') await missionApi.start(selectedMissionId);
      else if (action === 'pause') await missionApi.pause(selectedMissionId);
      else if (action === 'resume') await missionApi.resume(selectedMissionId);
      else await missionApi.cancel(selectedMissionId);
      const messages = { start: vi ? 'Đã gửi yêu cầu bắt đầu nhiệm vụ.' : 'Mission start request sent.', pause: vi ? 'Đã gửi yêu cầu tạm dừng.' : 'Pause request sent.', resume: vi ? 'Đã gửi yêu cầu tiếp tục.' : 'Resume request sent.', cancel: vi ? 'Đã gửi yêu cầu hủy nhiệm vụ.' : 'Mission cancellation requested.' };
      setNotice({ type: 'success', text: messages[action] });
      refresh();
    } catch (cause) {
      setNotice({ type: 'error', text: cause instanceof Error ? cause.message : copy.loadError });
    } finally {
      setBusyAction(null);
    }
  };

  const appendMissionEvent = async (payload: { eventType: string; title: string; description: string }) => {
    if (!selectedMissionId) return;
    setBusyAction('event'); setNotice(null);
    try {
      await missionApi.appendEvent(selectedMissionId, { idempotencyKey: `web-${crypto.randomUUID()}`, eventType: payload.eventType, severity: 'INFO', source: 'WEB', title: payload.title || undefined, description: payload.description || undefined, occurredAt: new Date().toISOString().slice(0, 19) });
      setNotice({ type: 'success', text: vi ? 'Đã ghi sự kiện cho nhiệm vụ.' : 'Mission event recorded.' }); refresh();
    } catch (cause) { setNotice({ type: 'error', text: cause instanceof Error ? cause.message : copy.loadError }); }
    finally { setBusyAction(null); }
  };

  const sectionTitle = activeSection === 'missions' ? copy.missions : activeSection === 'events' ? copy.events : activeSection === 'history' ? copy.history : (vi ? 'Chạy thử' : 'Test run');

  return (
    <main className="min-h-full bg-[#f5f8fc] px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1440px]">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-700">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              {copy.selectedHome}: {selectedHouse?.house.houseName || '—'}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">{copy.title}</h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">{copy.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            {activeSection !== 'test' && <button type="button" onClick={refresh} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-slate-300 hover:text-slate-900 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> {copy.refresh}
            </button>}
            {activeSection === 'missions' && (
              <button type="button" onClick={openCreate} disabled={!houseId} className="inline-flex h-10 items-center gap-2 rounded-lg bg-sky-700 px-4 text-sm font-semibold text-white shadow-sm shadow-sky-900/10 transition hover:bg-sky-800 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2">
                <Plus className="h-4 w-4" /> {copy.create}
              </button>
            )}
          </div>
        </header>

        {notice && (
          <div className={`mb-4 flex items-center gap-2 rounded-lg border px-3.5 py-3 text-sm ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
            {notice.type === 'success' ? <Check className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            {notice.text}
            <button type="button" onClick={() => setNotice(null)} className="ml-auto rounded p-1 hover:bg-black/5" aria-label={copy.close}><X className="h-4 w-4" /></button>
          </div>
        )}

        {!houseId ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center text-sm text-slate-500">{copy.noHouse}</div>
        ) : activeSection === 'test' ? (
          <MissionGazeboTestPanel houseId={houseId} lang={lang} />
        ) : activeSection === 'events' ? (
          <EventsPanel
            page={eventPage}
            loading={loading}
            error={error}
            eventTypeFilter={eventTypeFilter}
            setEventTypeFilter={(value) => { setEventTypeFilter(value); setEventListPage(0); }}
            setPage={setEventListPage}
            vi={vi}
            copy={copy}
            onRetry={refresh}
          />
        ) : (
          <div className={`${selectedMissionId ? 'grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_390px]' : ''}`}>
            <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.025]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-700"><ClipboardList className="h-[18px] w-[18px]" /></div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">{sectionTitle}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{(missionPage?.totalElements ?? 0).toLocaleString(vi ? 'vi-VN' : 'en-US')} {vi ? 'nhiệm vụ' : 'missions'}</p>
                  </div>
                </div>
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <label className="relative min-w-[200px] flex-1 sm:flex-initial">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={copy.search} className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-100 sm:w-64" />
                  </label>
                  {activeSection === 'missions' && (
                    <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0); setSelectedMissionId(null); }} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100">
                      <option value="">{copy.allStatuses}</option>
                      {Object.entries(statusLabels).map(([status, labels]) => <option key={status} value={status}>{labels[vi ? 'vi' : 'en']}</option>)}
                    </select>
                  )}
                </div>
              </div>

              {error ? (
                <ErrorState error={error} retry={copy.retry} onRetry={refresh} />
              ) : loading && !missionPage ? (
                <div className="space-y-3 p-5" aria-label={copy.loading}>
                  {[0, 1, 2, 3].map((item) => <div key={item} className="h-[68px] animate-pulse rounded-lg bg-slate-100" />)}
                </div>
              ) : filteredMissions.length === 0 ? (
                <EmptyState icon={activeSection === 'history' ? History : ClipboardList} title={query ? (vi ? 'Không tìm thấy nhiệm vụ phù hợp.' : 'No matching missions found.') : activeSection === 'history' ? copy.noHistory : copy.noMissions} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left">
                    <thead>
                      <tr className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                        <th className="px-5 py-3">{copy.mission}</th>
                        <th className="px-4 py-3">{copy.robot}</th>
                        <th className="px-4 py-3">{copy.status}</th>
                        <th className="px-4 py-3">{copy.created}</th>
                        <th className="px-4 py-3 text-right">{copy.priority}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMissions.map((mission) => (
                        <tr key={mission.id} onClick={() => setSelectedMissionId(mission.id)} className={`group cursor-pointer transition hover:bg-sky-50/50 ${selectedMissionId === mission.id ? 'bg-sky-50/70' : ''}`}>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${mission.status === 'RUNNING' ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-500'}`}><Bot className="h-[18px] w-[18px]" /></div>
                              <div className="min-w-0">
                                <div className="truncate text-sm font-semibold text-slate-800 group-hover:text-sky-800">{mission.name}</div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500"><span>#{mission.id}</span><span>·</span><span>{mission.type}</span><span>·</span><span>{mission.triggerType}</span></div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5"><span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600"><Bot className="h-3.5 w-3.5 text-slate-400" />{mission.robotId}</span></td>
                          <td className="px-4 py-3.5"><StatusBadge status={mission.status} vi={vi} /></td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums text-slate-500">{formatDate(mission.createdAt, vi)}</td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-600">{mission.priority}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <Pagination page={missionPage?.number ?? page} totalPages={missionPage?.totalPages ?? 0} setPage={setPage} vi={vi} copy={copy} />
            </section>

            {selectedMissionId && (
              <MissionDetailPanel
                mission={selectedMission}
                statusHistory={statusHistory}
                execution={execution}
                executionHistory={executionHistory}
                loading={detailLoading}
                error={detailError}
                vi={vi}
                copy={copy}
                busyAction={busyAction}
                onAction={runAction}
                onAppendEvent={appendMissionEvent}
                onClose={() => { setSelectedMissionId(null); setSelectedMission(null); }}
              />
            )}
          </div>
        )}
      </div>

      {showCreate && (
        <CreateMissionModal
          form={form}
          setForm={setForm}
          bindings={bindings}
          bindingsLoading={bindingsLoading}
          busy={createBusy}
          error={createError}
          vi={vi}
          copy={copy}
          onClose={() => setShowCreate(false)}
          onSubmit={submitCreate}
        />
      )}
    </main>
  );
};

export const MissionCoordinationView: React.FC<MissionCoordinationViewProps> = (props) => {
  if (props.activeSection === 'workflows') return <WorkflowDefinitionsPanel lang={props.lang} houseId={props.selectedHouse?.house.houseId} isOwner={props.selectedHouse?.membership.role === 'OWNER'} />;
  if (props.activeSection === 'bindings') return <WorkflowBindingsPanel lang={props.lang} houseId={props.selectedHouse?.house.houseId} isOwner={props.selectedHouse?.membership.role === 'OWNER'} />;
  if (props.activeSection === 'runs') return <WorkflowRunsPanel lang={props.lang} houseId={props.selectedHouse?.house.houseId} />;
  if (props.activeSection === 'live') return <WorkflowEventsPanel lang={props.lang} houseId={props.selectedHouse?.house.houseId} />;
  return <MissionMissionsView {...props} />;
};

function ErrorState({ error, retry, onRetry }: { error: string; retry: string; onRetry: () => void }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-5 py-14 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600"><AlertCircle className="h-5 w-5" /></div>
      <p className="text-sm font-semibold text-slate-800">{error}</p>
      <button type="button" onClick={onRetry} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"><RefreshCw className="h-3.5 w-3.5" />{retry}</button>
    </div>
  );
}

function EmptyState({ icon: Icon, title }: { icon: React.ComponentType<{ className?: string }>; title: string }) {
  return <div className="flex flex-col items-center px-6 py-16 text-center"><div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-50 text-slate-400"><Icon className="h-5 w-5" /></div><p className="max-w-md text-sm text-slate-500">{title}</p></div>;
}

function Pagination({ page, totalPages, setPage, vi, copy }: { page: number; totalPages: number; setPage: (page: number) => void; vi: boolean; copy: Record<string, string> }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5">
      <span>{copy.currentPage} <strong className="font-semibold text-slate-700">{page + 1}</strong> {copy.of} {totalPages}</span>
      <div className="flex items-center gap-1.5">
        <button type="button" disabled={page <= 0} onClick={() => setPage(page - 1)} aria-label={vi ? 'Trang trước' : 'Previous page'} className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
        <button type="button" disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)} aria-label={vi ? 'Trang tiếp' : 'Next page'} className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

function EventsPanel({ page, loading, error, eventTypeFilter, setEventTypeFilter, setPage, vi, copy, onRetry }: {
  page: MissionPage<MissionEventView> | null;
  loading: boolean;
  error: string;
  eventTypeFilter: string;
  setEventTypeFilter: (value: string) => void;
  setPage: (page: number) => void;
  vi: boolean;
  copy: Record<string, string>;
  onRetry: () => void;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.025]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
        <div className="flex items-center gap-2.5"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-50 text-violet-700"><Radio className="h-[18px] w-[18px]" /></div><div><h2 className="text-sm font-bold text-slate-900">{copy.eventsFor}</h2><p className="mt-0.5 text-xs text-slate-500">{(page?.totalElements ?? 0).toLocaleString(vi ? 'vi-VN' : 'en-US')} {vi ? 'sự kiện' : 'events'}</p></div></div>
        <label className="relative w-full sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={eventTypeFilter} onChange={(event) => setEventTypeFilter(event.target.value)} placeholder={copy.eventType} className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-700 outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-100" /></label>
      </div>
      {error ? <ErrorState error={error} retry={copy.retry} onRetry={onRetry} /> : loading && !page ? <div className="space-y-3 p-5">{[0, 1, 2].map((item) => <div key={item} className="h-[72px] animate-pulse rounded-lg bg-slate-100" />)}</div> : !page?.content.length ? <EmptyState icon={Radio} title={copy.noEvents} /> : (
        <div className="divide-y divide-slate-100">
          {page.content.map((event) => (
            <article key={event.id} className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_190px] sm:px-5">
              <div className="flex min-w-0 gap-3"><div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700"><Activity className="h-4 w-4" /></div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-sm font-semibold text-slate-800">{event.title || event.eventType}</h3><span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">{event.eventType}</span>{event.severity && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">{event.severity}</span>}</div><p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{event.description || (vi ? `Nhiệm vụ #${event.missionId}` : `Mission #${event.missionId}`)}</p><div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-400"><span>{vi ? 'Nhiệm vụ' : 'Mission'} #{event.missionId}</span>{event.stepId && <span>{vi ? 'Bước' : 'Step'} #{event.stepId}</span>}{event.source && <span>{vi ? 'Nguồn' : 'Source'}: {event.source}</span>}</div></div></div>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end sm:justify-start"><time className="inline-flex items-center gap-1.5 text-xs tabular-nums text-slate-500"><Clock3 className="h-3.5 w-3.5" />{formatDate(event.occurredAt, vi)}</time><span className="font-mono text-[11px] tabular-nums text-slate-500">{event.positionX != null && event.positionY != null ? `(${event.positionX}, ${event.positionY}) m` : event.zoneId ? `Zone #${event.zoneId}` : `#${event.id}`}</span></div>
            </article>
          ))}
        </div>
      )}
      <Pagination page={page?.number ?? 0} totalPages={page?.totalPages ?? 0} setPage={setPage} vi={vi} copy={copy} />
    </section>
  );
}

function MissionDetailPanel({ mission, statusHistory, execution, executionHistory, loading, error, vi, copy, busyAction, onAction, onAppendEvent, onClose }: {
  mission: MissionView | null;
  statusHistory: MissionStatusHistoryView[];
  execution: MissionExecutionView | null;
  executionHistory: MissionExecutionHistoryView[];
  loading: boolean;
  error: string;
  vi: boolean;
  copy: Record<string, string>;
  busyAction: 'start' | 'pause' | 'resume' | 'cancel' | 'event' | null;
  onAction: (action: 'start' | 'pause' | 'resume' | 'cancel') => void;
  onAppendEvent: (event: { eventType: string; title: string; description: string }) => void;
  onClose: () => void;
}) {
  const [eventType, setEventType] = useState('OPERATOR_NOTE');
  const [eventTitle, setEventTitle] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const canStart = mission?.status === 'QUEUED';
  const canPause = mission?.status === 'RUNNING';
  const canResume = mission?.status === 'PAUSED';
  const canCancel = !!mission && !terminalStatuses.has(mission.status);
  const completedSteps = execution?.steps.filter((step) => step.status === 'SUCCEEDED').length ?? 0;
  return (
    <aside className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.025] xl:sticky xl:top-4">
      <div className="flex items-start justify-between border-b border-slate-100 px-4 py-4">
        <div className="min-w-0"><div className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700">{copy.details}</div><h2 className="mt-1 truncate text-base font-bold text-slate-900">{mission?.name || (loading ? copy.loading : '—')}</h2>{mission && <p className="mt-1 font-mono text-[11px] text-slate-500">#{mission.id}</p>}</div>
        <button type="button" onClick={onClose} aria-label={copy.close} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-4 w-4" /></button>
      </div>
      {loading ? <div className="space-y-3 p-4"><div className="h-14 animate-pulse rounded-lg bg-slate-100" /><div className="h-24 animate-pulse rounded-lg bg-slate-100" /><div className="h-24 animate-pulse rounded-lg bg-slate-100" /></div> : error && !mission ? <div className="p-4 text-sm text-rose-700">{error}</div> : mission ? (
        <div className="max-h-[calc(100vh-180px)] overflow-y-auto p-4">
          {error && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2"><StatusBadge status={mission.status} vi={vi} /><span className="text-xs text-slate-500">{vi ? 'Robot' : 'Robot'} #{mission.robotId}</span></div>
          {mission.errorMessage && <p className="mt-3 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-700">{mission.errorMessage}</p>}
          <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 rounded-lg bg-slate-50 p-3 text-xs">
            <DetailField label={copy.type} value={mission.type} />
            <DetailField label={copy.priority} value={String(mission.priority)} />
            <DetailField label={copy.source} value={mission.triggerType} />
            <DetailField label={copy.created} value={formatDate(mission.createdAt, vi)} />
            <DetailField label={vi ? 'Bắt đầu' : 'Started'} value={formatDate(mission.startedAt, vi)} />
            <DetailField label={vi ? 'Kết thúc' : 'Finished'} value={formatDate(mission.completedAt || mission.cancelledAt, vi)} />
          </dl>
          <div className="mt-4 flex gap-2">
            {canStart && <button type="button" disabled={!!busyAction} onClick={() => onAction('start')} className="flex-1 rounded-lg bg-sky-700 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:opacity-60">{busyAction === 'start' ? (vi ? 'Đang gửi…' : 'Starting…') : (vi ? 'Bắt đầu nhiệm vụ' : 'Start mission')}</button>}
            {(canPause || canResume) && <button type="button" disabled title={vi ? 'Backend hiện trả về MISSION_PAUSE_UNSUPPORTED.' : 'The backend currently returns MISSION_PAUSE_UNSUPPORTED.'} className="flex-1 cursor-not-allowed rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-400">{canPause ? (vi ? 'Tạm dừng chưa hỗ trợ' : 'Pause unavailable') : (vi ? 'Tiếp tục chưa hỗ trợ' : 'Resume unavailable')}</button>}
            {canCancel && <button type="button" disabled={!!busyAction} onClick={() => onAction('cancel')} className="rounded-lg border border-rose-200 px-3 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60">{busyAction === 'cancel' ? (vi ? 'Đang gửi…' : 'Sending…') : copy.cancelMission}</button>}
          </div>

          <details className="mt-5 rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-semibold text-slate-700">{vi ? 'Ghi sự kiện nhiệm vụ' : 'Record a mission event'}</summary><div className="mt-3 space-y-2"><input maxLength={64} className="h-9 w-full rounded-md border border-slate-200 px-2.5 text-xs" value={eventType} onChange={e=>setEventType(e.target.value)} placeholder="Event type"/><input maxLength={255} className="h-9 w-full rounded-md border border-slate-200 px-2.5 text-xs" value={eventTitle} onChange={e=>setEventTitle(e.target.value)} placeholder={vi?'Tiêu đề':'Title'}/><textarea maxLength={10000} rows={2} className="w-full rounded-md border border-slate-200 px-2.5 py-2 text-xs" value={eventDescription} onChange={e=>setEventDescription(e.target.value)} placeholder={vi?'Mô tả (không bắt buộc)':'Description (optional)'}/><button disabled={!!busyAction||!eventType.trim()} className="w-full rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" onClick={()=>onAppendEvent({eventType:eventType.trim(),title:eventTitle.trim(),description:eventDescription.trim()})}>{busyAction==='event'?(vi?'Đang ghi…':'Recording…'):(vi?'Ghi sự kiện':'Record event')}</button><p className="text-[10px] leading-4 text-amber-700">{vi?'API này yêu cầu quyền Chủ nhà; backend sẽ kiểm tra quyền khi lưu.':'This API requires Owner access; the backend verifies permission on save.'}</p></div></details>

          <section className="mt-6">
            <div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-bold text-slate-800">{copy.execution}</h3>{execution?.runId && <span className="max-w-36 truncate font-mono text-[10px] text-slate-400">{execution.runId}</span>}</div>
            {!execution || execution.steps.length === 0 ? <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-xs leading-5 text-slate-500">{copy.noExecution}</p> : (
              <div className="space-y-2">
                <div className="mb-3 flex items-center justify-between text-[11px] text-slate-500"><span>{execution.tasks.length} {vi ? 'tác vụ' : 'tasks'} · {execution.steps.length} {vi ? 'bước' : 'steps'}</span><span className="font-mono tabular-nums">{completedSteps}/{execution.steps.length}</span></div>
                {execution.steps.map((step) => <div key={step.id} className="flex items-start gap-2.5 rounded-lg border border-slate-100 px-3 py-2.5"><span className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${step.status === 'SUCCEEDED' ? 'bg-emerald-100 text-emerald-700' : step.status === 'FAILED' ? 'bg-rose-100 text-rose-700' : step.status === 'RUNNING' || step.status.startsWith('DISPATCH') ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-500'}`}>{step.status === 'SUCCEEDED' ? <Check className="h-3 w-3" /> : step.status === 'FAILED' ? <AlertCircle className="h-3 w-3" /> : <CircleDashed className="h-3 w-3" />}</span><div className="min-w-0 flex-1"><div className="text-xs font-semibold text-slate-700">{step.sequenceNo}. {step.action}</div><div className="mt-0.5 flex flex-wrap gap-2 text-[10px] text-slate-400"><span>{step.type}</span><span>{step.status}</span></div>{step.errorMessage && <p className="mt-1 text-[10px] text-rose-600">{step.errorMessage}</p>}</div></div>)}
              </div>
            )}
          </section>

          <Timeline title={copy.stateChanges} empty={vi ? 'Chưa có thay đổi trạng thái.' : 'No status changes recorded.'} vi={vi} items={statusHistory.map((item) => ({ id: item.id, title: item.fromStatus ? `${item.fromStatus} → ${item.toStatus}` : item.toStatus, detail: item.reason || item.source || '', time: item.occurredAt }))} />
          <Timeline title={copy.executionLog} empty={vi ? 'Chưa có nhật ký thực thi.' : 'No execution journal entries.'} vi={vi} items={executionHistory.map((item) => ({ id: item.id, title: item.kind, detail: parseDetails(item.details), time: item.occurredAt }))} />
        </div>
      ) : null}
    </aside>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-[10px] font-medium text-slate-400">{label}</dt><dd className="mt-1 truncate font-medium text-slate-700">{value}</dd></div>;
}

function Timeline({ title, empty, vi, items }: { title: string; empty: string; vi: boolean; items: Array<{ id: number; title: string; detail: string; time: string }> }) {
  return (
    <section className="mt-6"><h3 className="mb-3 text-xs font-bold text-slate-800">{title}</h3>{items.length === 0 ? <p className="rounded-lg bg-slate-50 px-3 py-3 text-[11px] text-slate-500">{empty}</p> : <ol className="space-y-0">{items.map((item, index) => <li key={item.id} className="relative flex gap-3 pb-4 last:pb-0"><span className="relative flex w-3 shrink-0 justify-center"><span className="mt-1 h-2.5 w-2.5 rounded-full border-2 border-sky-500 bg-white" />{index < items.length - 1 && <span className="absolute top-4 h-full w-px bg-slate-200" />}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1"><p className="text-[11px] font-semibold text-slate-700">{item.title}</p><time className="text-[10px] tabular-nums text-slate-400">{formatDate(item.time, vi)}</time></div>{item.detail && <p className="mt-1 break-words text-[10px] leading-4 text-slate-500">{item.detail}</p>}</div></li>)}</ol>}</section>
  );
}

function CreateMissionModal({ form, setForm, bindings, bindingsLoading, busy, error, vi, copy, onClose, onSubmit }: {
  form: { name: string; robotId: string; type: string; priority: string; bindingId: string };
  setForm: React.Dispatch<React.SetStateAction<typeof form>>;
  bindings: MissionBindingView[];
  bindingsLoading: boolean;
  busy: boolean;
  error: string;
  vi: boolean;
  copy: Record<string, string>;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/40 p-4 backdrop-blur-[2px]" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="create-mission-title" className="my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-950/20">
        <header className="flex items-start justify-between border-b border-slate-100 px-5 py-4 sm:px-6"><div><h2 id="create-mission-title" className="text-lg font-bold tracking-tight text-slate-900">{copy.newTitle}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{copy.newDescription}</p></div><button type="button" onClick={onClose} disabled={busy} aria-label={copy.close} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"><X className="h-4 w-4" /></button></header>
        <form onSubmit={onSubmit} className="space-y-4 px-5 py-5 sm:px-6">
          <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">{copy.name} <span className="text-rose-500">*</span></span><input required maxLength={255} value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100" autoFocus /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">{copy.robotId} <span className="text-rose-500">*</span></span><input required type="number" min="1" step="1" value={form.robotId} onChange={(event) => setForm((prev) => ({ ...prev, robotId: event.target.value }))} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100" /><span className="mt-1.5 block text-[10px] leading-4 text-slate-500">{copy.robotIdHint}</span></label>
            <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">{copy.binding} <span className="text-rose-500">*</span></span><select required value={form.bindingId} onChange={(event) => setForm((prev) => ({ ...prev, bindingId: event.target.value }))} disabled={bindingsLoading || bindings.length === 0} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50 disabled:text-slate-400"><option value="">{bindingsLoading ? (vi ? 'Đang tải kịch bản…' : 'Loading workflows…') : copy.chooseBinding}</option>{bindings.map((binding) => <option key={binding.bindingId} value={binding.bindingId}>{vi ? `Kịch bản #${binding.workflowId} · Bản ${binding.versionId}` : `Workflow #${binding.workflowId} · v${binding.versionId}`}</option>)}</select><span className="mt-1.5 block text-[10px] leading-4 text-slate-500">{bindings.length ? copy.bindingHint : copy.noBindings}</span></label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">{copy.type}</span><input maxLength={64} value={form.type} onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100" /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">{copy.priority}</span><input type="number" min="0" max="100" step="1" value={form.priority} onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100" /><span className="mt-1.5 block text-[10px] text-slate-500">{copy.priorityHint}</span></label>
          </div>
          {error && <p className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
          <footer className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={onClose} disabled={busy} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">{copy.cancel}</button><button type="submit" disabled={busy || bindingsLoading || bindings.length === 0} className="inline-flex h-10 items-center gap-2 rounded-lg bg-sky-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50">{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{busy ? copy.saving : copy.save}</button></footer>
        </form>
      </section>
    </div>
  );
}
