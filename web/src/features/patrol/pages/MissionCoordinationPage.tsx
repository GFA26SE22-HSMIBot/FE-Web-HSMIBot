import React, { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MissionRoutePanel } from '../components/RoutePlanPanels';

import {
  Activity, AlertCircle, Bot, Camera, Check, CheckCircle2,
  ChevronLeft, ChevronRight, CircleDashed, ClipboardList, Clock3, Compass,
  Eye, FileText, History, Layers, LoaderCircle, MapPin, Play, Plus, Radio,
  RefreshCw, Search, ShieldAlert, Sparkles, X, Workflow, CalendarClock, FlaskConical,
} from 'lucide-react';

import { Language } from '../../../types';
import { parseBackendDate } from '../../../utils/dateTime';

import { HouseDetail } from '../../../services/houseApi';

import { alertApi, MediaResponse } from '../../../services/alertApi';

import { SimulationWorkspacePanel } from './SimulationWorkspacePanel';

import {

  HouseRobotSummary, MissionEventView, MissionExecutionHistoryView, MissionExecutionView,

  MissionPage, MissionStatusHistoryView, MissionView, missionApi,

  buildMissionStatusHistory, buildMissionExecutionHistory,

} from '../../../services/missionApi';

import { WorkflowDefinition, workflowApi } from '../../../services/workflowApi';

import { REALTIME_EVENT, REALTIME_RESYNC } from '../../../services/realtimeClient';

import { WorkflowSchedulesPanel } from './WorkflowSchedulesPanel';

import { QuickNavigationMissionModal } from '../components/QuickNavigationMissionModal';

import { missionProgress, stepStatusLabel } from '../missionLabels';

import { describeError } from '../../../services/apiErrors';
import { useHouseMaps } from '../../mapping/hooks/useHouseMaps';
import { workflowMapBlock, workflowMapName } from '../../mapping/multiMap';

import {

  ToastViewport, useNotice,

  WorkflowDefinitionsPanel,

} from './WorkflowPanels';

export type MissionSection = 'missions' | 'events' | 'history' | 'test' | 'workflows' | 'schedules';

interface MissionCoordinationViewProps {
  lang: Language;
  selectedHouse: HouseDetail | null;
  activeSection: MissionSection;
  onSectionChange?: (section: MissionSection) => void;
  subNav?: React.ReactNode;
}

function toUtcStartIso(dateStr: string): string | undefined {
  if (!dateStr) return undefined;
  const d = new Date(`${dateStr}T00:00:00`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 19);
}

function toUtcExclusiveEndIso(dateStr: string): string | undefined {
  if (!dateStr) return undefined;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return undefined;
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 19);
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

  QUEUED: 'bg-amber-50 text-amber-700 ring-amber-200/90',

  RUNNING: 'bg-sky-50 text-sky-700 ring-sky-200/90',

  PAUSED: 'bg-slate-100 text-slate-600 ring-slate-200',

  CANCEL_REQUESTED: 'bg-orange-50 text-orange-700 ring-orange-200',

  RECONCILING: 'bg-violet-50 text-violet-700 ring-violet-200',

  COMPLETED: 'bg-emerald-50 text-emerald-700 ring-emerald-200/90',

  FAILED: 'bg-rose-50 text-rose-700 ring-rose-200/90',

  CANCELLED: 'bg-slate-100 text-slate-500 ring-slate-200',

};

const missionTypeLabels: Record<string, { vi: string; en: string }> = {

  PATROL: { vi: 'Tuần tra', en: 'Patrol' },

  NAVIGATION: { vi: 'Điều hướng', en: 'Navigation' },

  INSPECTION: { vi: 'Kiểm tra', en: 'Inspection' },

  SECURITY_FIRE_PATROL: { vi: 'An ninh & PCCC', en: 'Security & Fire' },

};

const triggerTypeLabels: Record<string, { vi: string; en: string }> = {

  MANUAL: { vi: 'Thủ công', en: 'Manual' },

  SCHEDULE: { vi: 'Lịch trình', en: 'Scheduled' },

  ALERT: { vi: 'Cảnh báo', en: 'Alert' },

};

const actionFriendlyLabels: Record<string, string> = {

  MOVE_TO_POINT: 'Đi đến điểm',

  PATROL_ZONE: 'Tuần tra khu vực',

  DOCK: 'Về trạm sạc / Điểm đỗ',

  READ_ENVIRONMENT: 'Đọc cảm biến môi trường',

  ANALYZE_VISION: 'Phân tích hình ảnh AI',

  CHECK_IF: 'Kiểm tra điều kiện',

  WAIT: 'Chờ theo thời gian',

  CAPTURE_MEDIA: 'Chụp ảnh / Ghi hình',

  PLAY_AUDIO: 'Phát âm thanh / Còi báo',

  PUSH_ALERT: 'Gửi cảnh báo sự cố',

  LOG_EVENT: 'Ghi nhận sự kiện',

};

const terminalStatuses = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);

function formatDate(value: string | null | undefined, vi: boolean) {

  if (!value) return '—';

  const date = parseBackendDate(value);
  if (!date) return value;

  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-US', {

    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',

  }).format(date);

}

function StatusBadge({ status, vi }: { status: string; vi: boolean }) {

  return (

    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${statusStyle[status] || 'bg-slate-100 text-slate-600 ring-slate-200'}`}>

      <span className={`h-1.5 w-1.5 rounded-full ${status === 'RUNNING' ? 'animate-pulse bg-sky-500' : 'bg-current'}`} />

      {statusLabels[status]?.[vi ? 'vi' : 'en'] || status}

    </span>

  );

}

function PriorityBadge({ priority, vi }: { priority?: number | null; vi: boolean }) {
  if (typeof priority !== 'number' || Number.isNaN(priority)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
        {vi ? 'Tiêu chuẩn' : 'Standard'}
      </span>
    );
  }

  if (priority >= 75) {

    return (

      <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200/80">

        {vi ? 'Cao' : 'High'} · {priority}

      </span>

    );

  }

  if (priority >= 30) {

    return (

      <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200/80">

        {vi ? 'Trung bình' : 'Normal'} · {priority}

      </span>

    );

  }

  return (

    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">

      {vi ? 'Thường' : 'Low'} · {priority}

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

const LIST_CACHE_TTL_MS = 10_000;
const DETAIL_CACHE_TTL_MS = 5_000;

interface MissionListCacheEntry {
  data: MissionPage<MissionView>;
  fetchedAt: number;
}

interface MissionDetailCacheEntry {
  mission: MissionView;
  execution: MissionExecutionView | null;
  statusHistory: MissionStatusHistoryView[];
  executionHistory: MissionExecutionHistoryView[];
  fetchedAt: number;
}

const missionPageCache = new Map<string, MissionListCacheEntry>();
const missionDetailCache = new Map<number, MissionDetailCacheEntry>();
const eventPageCache = new Map<string, MissionPage<MissionEventView>>();

const MissionMissionsView: React.FC<MissionCoordinationViewProps> = ({ lang, selectedHouse, activeSection, onSectionChange, subNav }) => {

  const vi = lang === 'vi';

  const houseId = selectedHouse?.house.houseId;

  const isOwner = selectedHouse?.membership.role === 'OWNER';

  const [showCreate, setShowCreate] = useState(false);

  const houseMaps = useHouseMaps(houseId ?? null, !!houseId && showCreate);

  const { toasts, dismiss, setNotice } = useNotice();

  const initialCacheKey = houseId ? `${houseId}_${activeSection}_0_____` : '';
  const cachedPage = initialCacheKey ? missionPageCache.get(initialCacheKey)?.data : undefined;
  const initialEventKey = houseId ? `${houseId}_0__` : '';
  const cachedEventPage = initialEventKey ? eventPageCache.get(initialEventKey) : undefined;

  const copy = {

    title: vi ? 'Điều phối nhiệm vụ' : 'Mission coordination',

    subtitle: activeSection === 'history'

      ? (vi ? 'Tra cứu kết quả kiểm toán, phân tích nhật ký lỗi và đối soát dòng sự kiện của các nhiệm vụ đã kết thúc.' : 'Audit completed mission records, review error logs, and analyze terminal outcomes.')

      : activeSection === 'events'

        ? (vi ? 'Nhật ký các sự kiện an ninh, phát hiện và cảnh báo được ghi lại trong quá trình vận hành.' : 'Security events, detections, and alerts captured during robot missions.')

        : activeSection === 'test'

          ? (vi ? 'Không gian kiểm thử kịch bản mô phỏng trước khi triển khai thực tế trên robot.' : 'Simulation testbed for workflow validation before real robot execution.')

          : (vi ? 'Tạo mới, xếp hàng đợi và điều khiển tiến trình thực thi nhiệm vụ của robot trong thời gian thực.' : 'Dispatch, queue, and control robot mission execution in real time.'),

    missions: vi ? 'Danh sách nhiệm vụ' : 'Missions',

    events: vi ? 'Nhật ký sự kiện' : 'Events',

    history: vi ? 'Lịch sử nhiệm vụ' : 'Mission history',

    create: vi ? 'Tạo nhiệm vụ mới' : 'Create mission',

    refresh: vi ? 'Làm mới' : 'Refresh',

    search: vi ? 'Tìm theo tên hoặc mã nhiệm vụ (#ID)…' : 'Search mission name or ID…',

    allStatuses: vi ? 'Tất cả trạng thái' : 'All statuses',

    mission: vi ? 'Nhiệm vụ' : 'Mission',

    robot: vi ? 'Robot' : 'Robot',

    created: vi ? 'Thời gian tạo' : 'Created',

    status: vi ? 'Trạng thái' : 'Status',

    priority: vi ? 'Độ ưu tiên' : 'Priority',

    type: vi ? 'Phân loại' : 'Type',

    source: vi ? 'Nguồn kích hoạt' : 'Trigger',

    noHouse: vi ? 'Chọn một ngôi nhà để xem và quản lý nhiệm vụ.' : 'Select a home to view its missions.',

    loading: vi ? 'Đang tải dữ liệu từ máy chủ…' : 'Loading data from the server…',

    loadError: vi ? 'Không tải được dữ liệu.' : 'Could not load data.',

    retry: vi ? 'Thử lại' : 'Retry',

    noMissions: vi ? 'Chưa có nhiệm vụ nào trong ngôi nhà này.' : 'There are no missions in this home yet.',

    noEvents: vi ? 'Chưa có sự kiện nào được ghi nhận.' : 'No mission events have been recorded.',

    noHistory: vi ? 'Chưa có nhiệm vụ để tra cứu lịch sử.' : 'There are no missions to inspect yet.',

    start: vi ? 'Bắt đầu' : 'Start',

    cancelMission: vi ? 'Hủy nhiệm vụ' : 'Cancel mission',

    details: vi ? 'Chi tiết nhiệm vụ' : 'Mission details',

    execution: vi ? 'Tiến trình thực thi' : 'Execution progress',

    stateChanges: vi ? 'Lịch sử chuyển trạng thái' : 'Status history',

    executionLog: vi ? 'Nhật ký thực thi chi tiết' : 'Execution journal',

    noExecution: vi ? 'Nhiệm vụ này chưa có dữ liệu bước thực thi.' : 'This mission has no execution data.',

    close: vi ? 'Đóng' : 'Close',

    currentPage: vi ? 'Trang' : 'Page',

    of: vi ? '/' : 'of',

    eventsFor: vi ? 'Dòng thời gian sự kiện nhiệm vụ' : 'Mission events timeline',

    eventType: vi ? 'Lọc theo mã loại sự kiện...' : 'Filter by event type...',

    eventTitle: vi ? 'Sự kiện' : 'Event',

    time: vi ? 'Thời điểm' : 'Time',

    location: vi ? 'Vị trí' : 'Location',

    selectMission: vi ? 'Chọn một nhiệm vụ từ bảng để xem lộ trình bước, lịch sử trạng thái và nhật ký.' : 'Select a mission to review steps, status changes, and execution records.',

    selectedHome: vi ? 'Ngôi nhà' : 'Home',

    newTitle: vi ? 'Khởi tạo nhiệm vụ mới' : 'Create a mission',

    newDescription: vi ? 'Nhiệm vụ mới sẽ được xếp vào hàng đợi (QUEUED) và có thể bấm Bắt đầu ngay từ bảng điều khiển.' : 'The mission will be queued and can be started from the dashboard.',

    name: vi ? 'Tên nhiệm vụ' : 'Mission name',

    robotId: vi ? 'Mã Robot (Robot ID)' : 'Robot ID',

    robotIdHint: vi ? 'Nhập ID của robot đang hoạt động trong ngôi nhà này.' : 'Enter a robot ID assigned to this home.',

    binding: vi ? 'Quy trình' : 'Workflow',

    chooseBinding: vi ? '— Chọn quy trình ACTIVE —' : '— Select an ACTIVE workflow —',

    bindingHint: vi ? 'Nhiệm vụ chép snapshot của quy trình ACTIVE này lúc tạo.' : 'The mission copies this ACTIVE workflow when it is created.',

    noBindings: vi ? 'Nhà này chưa có quy trình ACTIVE. Hãy kích hoạt một quy trình trước.' : 'This home has no ACTIVE workflow. Activate one first.',

    priorityHint: vi ? 'Từ 0 (thấp) đến 100 (khẩn cấp)' : 'Priority (0–100)',

    required: vi ? 'Vui lòng nhập tên nhiệm vụ, ID robot hợp lệ và chọn quy trình ACTIVE.' : 'Enter a name, a valid robot ID, and select an ACTIVE workflow.',

    save: vi ? 'Tạo nhiệm vụ' : 'Create mission',

    cancel: vi ? 'Hủy' : 'Cancel',

    saving: vi ? 'Đang tạo…' : 'Creating…',

    success: vi ? 'Đã tạo nhiệm vụ mới thành công.' : 'Mission created.',

    noMore: vi ? 'Không còn dữ liệu' : 'No more records',

  };

  const [missionPage, setMissionPage] = useState<MissionPage<MissionView> | null>(() => cachedPage || null);

  const [eventPage, setEventPage] = useState<MissionPage<MissionEventView> | null>(() => cachedEventPage || null);

  const [page, setPage] = useState(0);

  const [eventListPage, setEventListPage] = useState(0);

  const [statusFilter, setStatusFilter] = useState('');

  const [historyClientStatus, setHistoryClientStatus] = useState('');

  const [eventTypeFilter, setEventTypeFilter] = useState('');

  const [eventSeverityFilter, setEventSeverityFilter] = useState('');

  const [query, setQuery] = useState('');

  const [fromDate, setFromDate] = useState('');

  const [toDate, setToDate] = useState('');

  const [loading, setLoading] = useState(() => (activeSection === 'events' ? !cachedEventPage : !cachedPage));

  const [error, setError] = useState('');

  const [reloadToken, setReloadToken] = useState(0);

  const [selectedMissionId, setSelectedMissionId] = useState<number | null>(null);

  const [selectedMission, setSelectedMission] = useState<MissionView | null>(null);

  const [statusHistory, setStatusHistory] = useState<MissionStatusHistoryView[]>([]);

  const [execution, setExecution] = useState<MissionExecutionView | null>(null);

  const [executionHistory, setExecutionHistory] = useState<MissionExecutionHistoryView[]>([]);

  const [detailLoading, setDetailLoading] = useState(false);

  const [executionLoading, setExecutionLoading] = useState(false);

  const [detailError, setDetailError] = useState('');

  const [busyAction, setBusyAction] = useState<'start' | 'pause' | 'resume' | 'cancel' | 'event' | null>(null);

  const [showQuickNav, setShowQuickNav] = useState(false);

  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);

  const [houseRobots, setHouseRobots] = useState<HouseRobotSummary[]>([]);

  const [bindingsLoading, setBindingsLoading] = useState(false);

  const [createBusy, setCreateBusy] = useState(false);

  const [createError, setCreateError] = useState('');

  const [form, setForm] = useState({ name: '', robotId: '1', type: 'PATROL', priority: '50', workflowId: '' });

  const refreshTimerRef = useRef<any>(null);
  const missionPageRef = useRef<MissionPage<MissionView> | null>(missionPage);
  missionPageRef.current = missionPage;
  const handledListReloadRef = useRef<number>(reloadToken);
  const handledDetailReloadRef = useRef<number>(reloadToken);

  const invalidateHouseCache = useCallback((targetHouseId?: number, targetMissionId?: number | null) => {
    if (targetHouseId) {
      const prefix = `${targetHouseId}_`;
      for (const key of missionPageCache.keys()) {
        if (key.startsWith(prefix)) missionPageCache.delete(key);
      }
    }
    if (targetMissionId) missionDetailCache.delete(targetMissionId);
  }, []);

  const refresh = useCallback(() => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    invalidateHouseCache(houseId, selectedMissionId);
    refreshTimerRef.current = setTimeout(() => {
      setReloadToken((token) => token + 1);
    }, 250);
  }, [houseId, selectedMissionId, invalidateHouseCache]);

  useEffect(() => {
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<{ eventType?: string; missionId?: number }>).detail;
      const type = detail?.eventType;
      if (type?.startsWith('mission.') || type === 'alert.created') {
        if (detail?.missionId) missionDetailCache.delete(detail.missionId);
        refresh();
      }
    };
    window.addEventListener(REALTIME_EVENT, onRealtime as EventListener);
    window.addEventListener(REALTIME_RESYNC, refresh);
    return () => {
      window.removeEventListener(REALTIME_EVENT, onRealtime as EventListener);
      window.removeEventListener(REALTIME_RESYNC, refresh);
    };
  }, [refresh]);

  useEffect(() => {
    setPage(0);
    setEventListPage(0);
    setHistoryClientStatus('');
    setFromDate('');
    setToDate('');
    setSelectedMissionId(null);
    setSelectedMission(null);
    setExecution(null);
    setStatusHistory([]);
    setExecutionHistory([]);
  }, [houseId, activeSection]);

  useEffect(() => {
    if (!houseId || activeSection === 'events' || activeSection === 'test') return;
    let current = true;
    const controller = new AbortController();
    if (fromDate && toDate && fromDate > toDate) {
      setLoading(false);
      setError(vi ? 'Khoảng thời gian chưa hợp lệ: Từ ngày phải trước hoặc bằng Đến ngày.' : 'Invalid date range: From date must be on or before To date.');
      return () => { current = false; controller.abort(); };
    }
    const cacheKey = `${houseId}_${activeSection}_${page}_${statusFilter}_${historyClientStatus}_${query}_${fromDate}_${toDate}`;
    const isForced = handledListReloadRef.current !== reloadToken;
    handledListReloadRef.current = reloadToken;
    const cached = missionPageCache.get(cacheKey);
    if (cached) {
      setMissionPage(cached.data);
      setLoading(false);
      if (!isForced && Date.now() - cached.fetchedAt < LIST_CACHE_TTL_MS) {
        return () => { current = false; controller.abort(); };
      }
    } else {
      setLoading(true);
    }
    setError('');
    const effectiveStatus = activeSection === 'missions'
      ? (statusFilter || undefined)
      : (historyClientStatus || undefined);
    const trimmedQuery = query.trim();
    const isNumericIdSearch = /^\d+$/.test(trimmedQuery.replace(/^#/, ''));
    missionApi.list(houseId, {
      page,
      size: PAGE_SIZE,
      status: effectiveStatus,
      search: !isNumericIdSearch && trimmedQuery ? trimmedQuery : undefined,
      from: toUtcStartIso(fromDate),
      to: toUtcExclusiveEndIso(toDate),
      signal: controller.signal,
    }).then((result) => {
      if (!current) return;
      setMissionPage(result);
      missionPageCache.set(cacheKey, { data: result, fetchedAt: Date.now() });
      for (const m of result.content || []) {
        const prev = missionDetailCache.get(m.id);
        if (prev && prev.mission.status !== m.status) missionDetailCache.delete(m.id);
      }
    }).catch((cause: unknown) => {
      if (current && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : copy.loadError);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; controller.abort(); };
  }, [houseId, activeSection, page, statusFilter, historyClientStatus, query, fromDate, toDate, vi, reloadToken, copy.loadError]);

  useEffect(() => {
    if (!houseId || activeSection !== 'events') return;
    let current = true;
    const controller = new AbortController();
    const cacheKey = `${houseId}_${eventListPage}_${eventTypeFilter.trim()}_${eventSeverityFilter}`;
    if (eventPageCache.has(cacheKey)) {
      setEventPage(eventPageCache.get(cacheKey)!);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError('');
    missionApi.listEvents(houseId, eventListPage, 30, eventTypeFilter.trim() || undefined, eventSeverityFilter || undefined, undefined, controller.signal)
      .then((result) => {
        if (current) {
          setEventPage(result);
          eventPageCache.set(cacheKey, result);
        }
      })
      .catch((cause: unknown) => { if (current && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : copy.loadError); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; controller.abort(); };
  }, [houseId, activeSection, eventListPage, eventTypeFilter, eventSeverityFilter, reloadToken, copy.loadError]);

  useEffect(() => {
    if (!showCreate || !houseId) return;
    let current = true;
    setBindingsLoading(true);
    Promise.all([
      workflowApi.list(houseId, 0, 100, 'ACTIVE').catch(() => null),
      missionApi.listRobots(houseId).catch(() => [] as HouseRobotSummary[]),
    ])
      .then(([wfPage, robotsList]) => {
        if (!current) return;
        const active = wfPage?.items || wfPage?.content || [];
        setWorkflows(active);
        setHouseRobots(robotsList);
        const preferredRobot = robotsList.find((r) => (r.status || '').toUpperCase() === 'IDLE') || robotsList[0];
        setForm((previous) => ({
          ...previous,
          robotId: preferredRobot ? String(preferredRobot.robotId) : (previous.robotId || '1'),
          workflowId: previous.workflowId || String(active[0]?.workflowId || ''),
          type: previous.workflowId ? previous.type : (active[0]?.workflowType || previous.type),
        }));
      })
      .catch((cause: unknown) => { if (current) setCreateError(cause instanceof Error ? cause.message : copy.loadError); })
      .finally(() => { if (current) setBindingsLoading(false); });
    return () => { current = false; };
  }, [showCreate, houseId, copy.loadError]);

  const lastFetchedIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!selectedMissionId) {
      lastFetchedIdRef.current = null;
      setDetailLoading(false);
      setExecutionLoading(false);
      return;
    }
    let current = true;
    const controller = new AbortController();
    const isForced = handledDetailReloadRef.current !== reloadToken;
    handledDetailReloadRef.current = reloadToken;
    lastFetchedIdRef.current = selectedMissionId;
    const cached = missionDetailCache.get(selectedMissionId);
    const rowMission = missionPageRef.current?.content?.find((m) => m.id === selectedMissionId) || null;
    setDetailError('');

    if (cached) {
      setSelectedMission(cached.mission);
      setStatusHistory(cached.statusHistory);
      setExecution(cached.execution);
      setExecutionHistory(cached.executionHistory);
      setDetailLoading(false);
      setExecutionLoading(false);
      const isTerminal = terminalStatuses.has(cached.mission.status);
      if (!isForced && cached.execution !== null && (isTerminal || Date.now() - cached.fetchedAt < DETAIL_CACHE_TTL_MS)) {
        return () => { current = false; controller.abort(); };
      }
    } else if (rowMission) {
      setSelectedMission(rowMission);
      setStatusHistory(buildMissionStatusHistory(rowMission));
      setExecution(null);
      setExecutionHistory([]);
      setDetailLoading(false);
      setExecutionLoading(true);
    } else {
      setSelectedMission(null);
      setStatusHistory([]);
      setExecution(null);
      setExecutionHistory([]);
      setDetailLoading(true);
      setExecutionLoading(true);
    }

    const needGet = !rowMission || !terminalStatuses.has(rowMission.status) || isForced;
    Promise.allSettled([
      needGet ? missionApi.get(selectedMissionId, controller.signal) : Promise.resolve(rowMission!),
      missionApi.execution(selectedMissionId, controller.signal),
    ]).then(([missionResult, executionResult]) => {
      if (!current || controller.signal.aborted) return;
      const resolvedMission = missionResult.status === 'fulfilled' ? missionResult.value : (cached?.mission ?? rowMission);
      const resolvedExec = executionResult.status === 'fulfilled' ? executionResult.value : (cached?.execution ?? null);
      if (missionResult.status === 'rejected' && !cached && !rowMission) {
        setDetailError(missionResult.reason instanceof Error ? missionResult.reason.message : copy.loadError);
      }
      if (resolvedMission) {
        const nextStatusHistory = buildMissionStatusHistory(resolvedMission);
        const nextExecHistory = resolvedExec ? buildMissionExecutionHistory(resolvedMission.id, resolvedExec) : [];
        setSelectedMission(resolvedMission);
        setStatusHistory(nextStatusHistory);
        setExecution(resolvedExec);
        setExecutionHistory(nextExecHistory);
        missionDetailCache.set(resolvedMission.id, {
          mission: resolvedMission,
          execution: resolvedExec,
          statusHistory: nextStatusHistory,
          executionHistory: nextExecHistory,
          fetchedAt: Date.now(),
        });
      }
    }).finally(() => {
      if (current) {
        setDetailLoading(false);
        setExecutionLoading(false);
      }
    });
    return () => { current = false; controller.abort(); };
  }, [selectedMissionId, reloadToken, copy.loadError]);

  useEffect(() => {
    if (!selectedMissionId || !selectedMission || terminalStatuses.has(selectedMission.status)) return;
    let alive = true;
    let timer: number | undefined;
    let stablePolls = 0;
    let inFlight = false;
    let previousSnapshot = '';
    const poll = async () => {
      if (!alive || document.visibilityState !== 'visible' || inFlight) return;
      inFlight = true;
      try {
        const [missionResult, executionResult] = await Promise.allSettled([
          missionApi.get(selectedMissionId),
          missionApi.execution(selectedMissionId),
        ]);
        if (!alive) return;
        const mission = missionResult.status === 'fulfilled' ? missionResult.value : null;
        const currentExecution = executionResult.status === 'fulfilled' ? executionResult.value : null;
        const snapshot = JSON.stringify([mission, currentExecution]);
        if (snapshot !== previousSnapshot) {
          previousSnapshot = snapshot;
          stablePolls = 0;
        } else {
          stablePolls += 1;
        }
        if (mission) setSelectedMission(mission);
        if (currentExecution) setExecution(currentExecution);
        if (mission) {
          const nextStatusHistory = buildMissionStatusHistory(mission);
          const nextExecHistory = currentExecution ? buildMissionExecutionHistory(mission.id, currentExecution) : [];
          setStatusHistory(nextStatusHistory);
          if (currentExecution) setExecutionHistory(nextExecHistory);
          missionDetailCache.set(mission.id, {
            mission,
            execution: currentExecution,
            statusHistory: nextStatusHistory,
            executionHistory: nextExecHistory,
            fetchedAt: Date.now(),
          });
        }
        if (mission && terminalStatuses.has(mission.status)) return;
      } finally {
        inFlight = false;
        if (alive && document.visibilityState === 'visible') {
          const delay = stablePolls === 0 ? 2000 : Math.min(15000, 2000 * (2 ** Math.min(stablePolls, 3)));
          timer = window.setTimeout(poll, delay);
        }
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = undefined;
      } else {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = window.setTimeout(poll, 0);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    timer = window.setTimeout(poll, 2000);
    return () => {
      alive = false;
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [selectedMissionId, selectedMission?.status]);

  const filteredMissions = useMemo(() => {

    let records = missionPage?.content || [];

    if (activeSection === 'history') {

      records = historyClientStatus

        ? records.filter((item) => item.status === historyClientStatus)

        : records.filter((item) => terminalStatuses.has(item.status));

    }

    const needle = query.trim().toLowerCase();

    if (!needle) return records;

    return records.filter((item) => item.name.toLowerCase().includes(needle) || String(item.id).includes(needle));

  }, [missionPage, query, activeSection, historyClientStatus]);

  const kpiStats = useMemo(() => {

    const records = missionPage?.content || [];

    if (activeSection === 'history') {

      const completed = records.filter((m) => m.status === 'COMPLETED').length;

      const failed = records.filter((m) => m.status === 'FAILED').length;

      const cancelled = records.filter((m) => m.status === 'CANCELLED').length;

      const total = missionPage?.totalElements ?? records.length;

      const successRate = (completed + failed + cancelled) > 0 

        ? Math.round((completed / (completed + failed + cancelled)) * 100) 

        : 100;

      return {

        total,

        completed,

        failed,

        cancelled,

        successRate,

        active: 0,

        failedOrCancelled: failed + cancelled,

      };

    }

    const active = records.filter((m) => m.status === 'RUNNING' || m.status === 'QUEUED' || m.status === 'RECONCILING').length;

    const completed = records.filter((m) => m.status === 'COMPLETED').length;

    const failed = records.filter((m) => m.status === 'FAILED').length;

    const cancelled = records.filter((m) => m.status === 'CANCELLED').length;

    const failedOrCancelled = failed + cancelled;

    return {

      total: missionPage?.totalElements ?? records.length,

      active,

      completed,

      failed,

      cancelled,

      failedOrCancelled,

      successRate: 0,

    };

  }, [missionPage, activeSection]);

  const openCreate = () => {

    setCreateError('');

    const defaultRobotId = String(houseRobots.find((r) => (r.status || '').toUpperCase() === 'IDLE')?.robotId || houseRobots[0]?.robotId || '1');

    setForm({ name: '', robotId: defaultRobotId, type: 'PATROL', priority: '50', workflowId: String(workflows[0]?.workflowId || '') });

    setShowCreate(true);

  };

  const submitCreate = async (event: FormEvent) => {

    event.preventDefault();

    if (!houseId) return;

    const robotId = Number(form.robotId) || Number(houseRobots[0]?.robotId) || 1;

    const workflowId = Number(form.workflowId);

    const priority = Number(form.priority) || 50;

    if (!form.name.trim() || !Number.isSafeInteger(robotId) || robotId <= 0 || !Number.isSafeInteger(workflowId) || workflowId <= 0) {

      setCreateError(copy.required);

      return;

    }

    if (!Number.isInteger(priority) || priority < 0 || priority > 100) {

      setCreateError(vi ? 'Mức ưu tiên phải từ 0 đến 100.' : 'Priority must be between 0 and 100.');

      return;

    }

    const selectedWf = workflows.find((w) => String(w.workflowId) === String(workflowId));

    const mapBlock = workflowMapBlock(selectedWf, houseMaps.activeMap, houseMaps.loaded && !houseMaps.error);

    if (mapBlock) {

      setCreateError(mapBlock);

      return;

    }

    const missionType = selectedWf?.workflowType || form.type || 'PATROL';

    setCreateBusy(true);

    setCreateError('');

    try {

      const created = await missionApi.create(houseId, {

        robotId,

        workflowId,

        name: form.name.trim(),

        type: missionType,

        priority,

        triggerType: 'MANUAL',

      });

      setShowCreate(false);

      setStatusFilter('');

      setQuery('');

      setPage(0);

      setSelectedMissionId(created.id);

      setNotice({ ok: true, text: copy.success });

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

    try {

      if (action === 'start') await missionApi.start(selectedMissionId);

      else if (action === 'pause') await missionApi.pause(selectedMissionId);

      else if (action === 'resume') await missionApi.resume(selectedMissionId);

      else await missionApi.cancel(selectedMissionId);

      const messages = {

        start: vi ? 'Đã gửi yêu cầu bắt đầu nhiệm vụ.' : 'Mission start request sent.',

        pause: vi ? 'Đã gửi yêu cầu tạm dừng.' : 'Pause request sent.',

        resume: vi ? 'Đã gửi yêu cầu tiếp tục.' : 'Resume request sent.',

        cancel: vi ? 'Đã gửi yêu cầu hủy (Đang yêu cầu hủy). Robot chỉ thực sự dừng khi trạng thái chuyển sang Đã hủy.' : 'Cancel requested. The robot has only stopped once the status becomes Cancelled.',

      };

      setNotice({ ok: true, text: messages[action] });

      refresh();

    } catch (cause) {

      setNotice({ ok: false, text: cause instanceof Error ? cause.message : copy.loadError });

    } finally {

      setBusyAction(null);

    }

  };

  const appendMissionEvent = async (payload: { eventType: string; title: string; description: string }) => {

    if (!selectedMissionId) return;

    setBusyAction('event');

    try {

      await missionApi.appendEvent(selectedMissionId, {

        idempotencyKey: `web-${crypto.randomUUID()}`,

        eventType: payload.eventType,

        severity: 'INFO',

        source: 'WEB',

        title: payload.title || undefined,

        description: payload.description || undefined,

        occurredAt: new Date().toISOString().slice(0, 19),

      });

      setNotice({ ok: true, text: vi ? 'Đã ghi sự kiện vào nhật ký nhiệm vụ.' : 'Mission event recorded.' });

      refresh();

    } catch (cause) {

      setNotice({ ok: false, text: cause instanceof Error ? cause.message : copy.loadError });

    } finally {

      setBusyAction(null);

    }

  };

  const sectionTitle =

    activeSection === 'missions'

      ? copy.missions

      : activeSection === 'events'

        ? copy.events

        : activeSection === 'history'

          ? copy.history

          : (vi ? 'Không gian mô phỏng' : 'Simulation workspace');

  const quickStatusTabs = activeSection === 'history'

    ? [

        { key: '', vi: 'Tất cả đã kết thúc', en: 'All Terminated' },

        { key: 'COMPLETED', vi: 'Hoàn thành thành công', en: 'Completed' },

        { key: 'FAILED', vi: 'Thất bại', en: 'Failed' },

        { key: 'CANCELLED', vi: 'Đã hủy', en: 'Cancelled' },

      ]

    : [

        { key: '', vi: 'Tất cả trạng thái', en: 'All Statuses' },

        { key: 'RUNNING', vi: 'Đang chạy', en: 'Running' },

        { key: 'QUEUED', vi: 'Đang chờ', en: 'Queued' },

        { key: 'PAUSED', vi: 'Tạm dừng', en: 'Paused' },

        { key: 'RECONCILING', vi: 'Đang đồng bộ', en: 'Reconciling' },

      ];

  const activeFilterValue = activeSection === 'missions' ? statusFilter : historyClientStatus;

  return (

    <main className="min-h-full bg-[#f5f8fc] px-4 py-5 sm:px-6 lg:px-8">

      <ToastViewport toasts={toasts} onDismiss={dismiss} vi={vi} />

      <div className="mx-auto max-w-[1440px]">

        <span className="sr-only">{sectionTitle}</span>

        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>{subNav}</div>
          {activeSection === 'missions' && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setShowQuickNav(true)} disabled={!houseId} className="inline-flex h-9.5 items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 text-xs font-semibold text-sky-700 shadow-2xs transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50">
                <Compass className="h-4 w-4" /> {vi ? 'Tạo Mission Navigation nhanh' : 'Quick navigation mission'}
              </button>
              <button
                type="button"
                onClick={openCreate}
                disabled={!houseId}
                className="inline-flex h-9.5 items-center gap-2 rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white shadow-sm shadow-sky-600/15 transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> {copy.create}
              </button>
            </div>
          )}
        </header>

        {!houseId ? (

          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center text-sm text-slate-500">

            {copy.noHouse}

          </div>

        ) : activeSection === 'test' ? (

          <SimulationWorkspacePanel houseId={houseId} lang={lang} isOwner={isOwner} />

        ) : activeSection === 'events' ? (

          <EventsPanel

            page={eventPage}

            loading={loading}

            error={error}

            eventTypeFilter={eventTypeFilter}

            setEventTypeFilter={(value) => { setEventTypeFilter(value); setEventListPage(0); }}

            eventSeverityFilter={eventSeverityFilter}

            setEventSeverityFilter={(value) => { setEventSeverityFilter(value); setEventListPage(0); }}

            setPage={setEventListPage}

            vi={vi}

            copy={copy}

            onRetry={refresh}

          />

        ) : (

          <>

            {/* KPI CARDS CHO NHIỆM VỤ & LỊCH SỬ */}

            <div className="mb-5 grid grid-cols-2 gap-3.5 sm:grid-cols-4">

              {activeSection === 'history' ? (

                <>

                  <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">

                    <p className="text-[11px] font-semibold text-slate-500">{vi ? 'Tổng lượt đã kết thúc' : 'Total Executed'}</p>

                    <p className="mt-1.5 text-2xl font-bold text-slate-900">{kpiStats.total}</p>

                    <p className="mt-0.5 text-[10px] text-slate-400">{vi ? 'Đã lưu trong lịch sử kiểm toán' : 'Archived in history audit'}</p>

                  </div>

                  <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 shadow-2xs">

                    <p className="text-[11px] font-semibold text-emerald-700">{vi ? 'Hoàn thành thành công' : 'Completed'}</p>

                    <div className="mt-1.5 flex items-baseline gap-2">

                      <p className="text-2xl font-bold text-emerald-800">{kpiStats.completed}</p>

                      <span className="text-xs font-semibold text-emerald-600">({kpiStats.successRate}%)</span>

                    </div>

                    <p className="mt-0.5 text-[10px] text-emerald-600/80">{vi ? 'Nhiệm vụ đạt yêu cầu' : 'Succeeded on page'}</p>

                  </div>

                  <div className="rounded-2xl border border-rose-200/80 bg-rose-50/30 p-4 shadow-2xs">

                    <p className="text-[11px] font-semibold text-rose-700">{vi ? 'Thất bại khi chạy' : 'Failed'}</p>

                    <p className="mt-1.5 text-2xl font-bold text-rose-800">{kpiStats.failed}</p>

                    <p className="mt-0.5 text-[10px] text-rose-600/80">{vi ? 'Cần kiểm tra nhật ký lỗi' : 'Check error journal'}</p>

                  </div>

                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/30 p-4 shadow-2xs">

                    <p className="text-[11px] font-semibold text-amber-700">{vi ? 'Đã hủy bỏ' : 'Cancelled'}</p>

                    <p className="mt-1.5 text-2xl font-bold text-amber-800">{kpiStats.cancelled}</p>

                    <p className="mt-0.5 text-[10px] text-amber-600/80">{vi ? 'Dừng do người vận hành' : 'Stopped by operator'}</p>

                  </div>

                </>

              ) : (

                <>

                  <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">

                    <p className="text-[11px] font-semibold text-slate-500">{vi ? 'Tổng số nhiệm vụ' : 'Total missions'}</p>

                    <p className="mt-1.5 text-2xl font-bold text-slate-900">{kpiStats.total}</p>

                    <p className="mt-0.5 text-[10px] text-slate-400">{vi ? 'Theo bộ lọc hiện tại' : 'Matching current query'}</p>

                  </div>

                  <div className="rounded-2xl border border-sky-200/80 bg-sky-50/40 p-4 shadow-2xs">

                    <p className="text-[11px] font-semibold text-sky-700">{vi ? 'Đang chạy / Đang chờ' : 'Active / Queued'}</p>

                    <p className="mt-1.5 text-2xl font-bold text-sky-800">{kpiStats.active}</p>

                    <p className="mt-0.5 text-[10px] text-sky-600/80">{vi ? 'Nhiệm vụ trên trang này' : 'On current page'}</p>

                  </div>

                  <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 shadow-2xs">

                    <p className="text-[11px] font-semibold text-emerald-700">{vi ? 'Hoàn thành' : 'Completed'}</p>

                    <p className="mt-1.5 text-2xl font-bold text-emerald-800">{kpiStats.completed}</p>

                    <p className="mt-0.5 text-[10px] text-emerald-600/80">{vi ? 'Thực thi thành công' : 'Succeeded on page'}</p>

                  </div>

                  <div className="rounded-2xl border border-rose-200/80 bg-rose-50/30 p-4 shadow-2xs">

                    <p className="text-[11px] font-semibold text-rose-700">{vi ? 'Thất bại / Đã hủy' : 'Failed / Cancelled'}</p>

                    <p className="mt-1.5 text-2xl font-bold text-rose-800">{kpiStats.failedOrCancelled}</p>

                    <p className="mt-0.5 text-[10px] text-rose-600/80">{vi ? 'Cần kiểm tra nếu có lỗi' : 'Stopped or failed'}</p>

                  </div>

                </>

              )}

            </div>

            <div className={`${selectedMissionId ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]' : ''}`}>

              <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">

                {/* THANH BỘ LỌC & TÌM KIẾM */}

                <div className="border-b border-slate-100 px-4 py-4 sm:px-5">

                  <div className="flex flex-wrap items-center justify-between gap-3">

                    <div className="flex items-center gap-2.5">

                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/70">

                        {activeSection === 'history' ? <History className="h-[18px] w-[18px]" /> : <ClipboardList className="h-[18px] w-[18px]" />}

                      </div>

                      <div>

                        <h2 className="text-sm font-bold text-slate-900">{sectionTitle}</h2>

                        <p className="mt-0.5 text-xs text-slate-500">

                          {filteredMissions.length} / {(missionPage?.totalElements ?? 0).toLocaleString(vi ? 'vi-VN' : 'en-US')} {vi ? 'nhiệm vụ' : 'missions'}

                        </p>

                      </div>

                    </div>

                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">

                      <label className="relative min-w-[220px] flex-1 sm:flex-initial">

                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />

                        <input

                          value={query}

                          onChange={(event) => setQuery(event.target.value)}

                          placeholder={copy.search}

                          className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-7 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:bg-white sm:w-64"

                        />

                        {query && (

                          <button

                            type="button"

                            onClick={() => setQuery('')}

                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"

                          >

                            <X className="h-3 w-3" />

                          </button>

                        )}

                      </label>

                      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1">
                        <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                          <span>{vi ? 'Từ' : 'From'}</span>
                          <input
                            type="date"
                            aria-label={vi ? 'Từ ngày' : 'From date'}
                            value={fromDate}
                            max={toDate || undefined}
                            onChange={(e) => { setFromDate(e.target.value); setPage(0); setSelectedMissionId(null); }}
                            className="h-7 rounded-lg border border-slate-200/80 bg-white px-2 text-xs text-slate-700 outline-none focus:border-sky-500"
                          />
                        </label>
                        <span className="text-xs text-slate-400">→</span>
                        <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                          <span>{vi ? 'Đến' : 'To'}</span>
                          <input
                            type="date"
                            aria-label={vi ? 'Đến ngày' : 'To date'}
                            value={toDate}
                            min={fromDate || undefined}
                            onChange={(e) => { setToDate(e.target.value); setPage(0); setSelectedMissionId(null); }}
                            className="h-7 rounded-lg border border-slate-200/80 bg-white px-2 text-xs text-slate-700 outline-none focus:border-sky-500"
                          />
                        </label>
                        {(fromDate || toDate) && (
                          <button
                            type="button"
                            onClick={() => { setFromDate(''); setToDate(''); setPage(0); setSelectedMissionId(null); }}
                            title={vi ? 'Xóa lọc ngày' : 'Clear date filter'}
                            className="ml-0.5 rounded-lg p-1 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                    </div>

                  </div>

                  {/* QUICK STATUS PILLS */}

                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5">

                    {quickStatusTabs.map((tab) => {

                      const active = activeFilterValue === tab.key;

                      return (

                        <button

                          key={tab.key || 'ALL'}

                          type="button"

                          onClick={() => {

                            if (activeSection === 'missions') {

                              setStatusFilter(tab.key);

                              setPage(0);

                              setSelectedMissionId(null);

                            } else {

                              setHistoryClientStatus(tab.key);

                            }

                          }}

                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${

                            active

                              ? 'bg-sky-600 text-white shadow-2xs'

                              : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'

                          }`}

                        >

                          {vi ? tab.vi : tab.en}

                        </button>

                      );

                    })}

                  </div>

                </div>

                {error ? (

                  <ErrorState error={error} retry={copy.retry} onRetry={refresh} />

                ) : loading && !missionPage ? (

                  <div className="space-y-3 p-5" aria-label={copy.loading}>

                    {[0, 1, 2, 3].map((item) => <div key={item} className="h-[68px] animate-pulse rounded-xl bg-slate-100" />)}

                  </div>

                ) : filteredMissions.length === 0 ? (

                  <EmptyState

                    icon={activeSection === 'history' ? History : ClipboardList}

                    title={query || activeFilterValue || fromDate || toDate ? (vi ? 'Không tìm thấy nhiệm vụ phù hợp bộ lọc.' : 'No matching missions found.') : activeSection === 'history' ? copy.noHistory : copy.noMissions}

                  />

                ) : (

                  <div className="overflow-x-auto">

                    <table className="w-full min-w-[600px] border-collapse text-left">

                      <thead>

                        <tr className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">

                          <th className="px-5 py-3">{copy.mission}</th>

                          <th className="px-4 py-3">{copy.status}</th>

                          <th className="px-4 py-3">{copy.created}</th>

                          <th className="px-5 py-3 text-right">{copy.priority}</th>

                        </tr>

                      </thead>

                      <tbody className="divide-y divide-slate-100">

                        {filteredMissions.map((mission) => {

                          const mType = (mission.type && missionTypeLabels[mission.type]?.[vi ? 'vi' : 'en']) || mission.type || (vi ? 'Tuần tra' : 'Patrol');

                          const trigType = triggerTypeLabels[mission.triggerType]?.[vi ? 'vi' : 'en'] || mission.triggerType;

                          const isSelected = selectedMissionId === mission.id;

                          return (

                            <tr

                              key={mission.id}

                              onClick={() => setSelectedMissionId(mission.id)}

                              className={`group cursor-pointer transition hover:bg-sky-50/50 ${isSelected ? 'bg-sky-50/80' : ''}`}

                            >

                              <td className="px-5 py-3.5">

                                <div className="flex items-center gap-3">

                                  <div

                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${

                                      mission.status === 'RUNNING'

                                        ? 'bg-sky-100 text-sky-700 ring-sky-200'

                                        : mission.status === 'COMPLETED'

                                          ? 'bg-emerald-50 text-emerald-600 ring-emerald-200/80'

                                          : 'bg-slate-100 text-slate-500 ring-slate-200/80'

                                    }`}

                                  >

                                    <Bot className="h-[18px] w-[18px]" />

                                  </div>

                                  <div className="min-w-0">

                                    <div className="truncate text-sm font-bold text-slate-800 group-hover:text-sky-800">

                                      {mission.name}

                                    </div>

                                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">

                                      <span className="font-mono font-semibold text-slate-600">#{mission.id}</span>

                                      <span>·</span>

                                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">

                                        {mType}

                                      </span>

                                      <span>·</span>

                                      <span>{trigType}</span>

                                    </div>

                                  </div>

                                </div>

                              </td>

                              <td className="px-4 py-3.5">

                                <StatusBadge status={mission.status} vi={vi} />

                              </td>

                              <td className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums text-slate-500">

                                {formatDate(mission.createdAt, vi)}

                              </td>

                              <td className="px-5 py-3.5 text-right">

                                <PriorityBadge priority={mission.priority} vi={vi} />

                              </td>

                            </tr>

                          );

                        })}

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

                  executionLoading={executionLoading}

                  error={detailError}

                  vi={vi}

                  copy={copy}

                  busyAction={busyAction}

                  onAction={runAction}

                  onAppendEvent={appendMissionEvent}

                  onClose={() => { setSelectedMissionId(null); setSelectedMission(null); }}

                  isHistory={activeSection === 'history'}

                />

              )}

            </div>

          </>

        )}

      </div>

      {showQuickNav && houseId && (

        <QuickNavigationMissionModal

          houseId={houseId}

          vi={vi}

          onClose={() => { setShowQuickNav(false); refresh(); }}

          onMissionReady={(created) => { setStatusFilter(''); setQuery(''); setPage(0); setSelectedMissionId(created.id); refresh(); }}

        />

      )}

      {showCreate && (

        <CreateMissionModal

          form={form}

          setForm={setForm}

          workflows={workflows}

          houseRobots={houseRobots}

          bindingsLoading={bindingsLoading}

          busy={createBusy}

          error={createError}

          vi={vi}

          copy={copy}

          onClose={() => setShowCreate(false)}

          onSubmit={submitCreate}

          mapBlock={workflowMapBlock(workflows.find((w) => String(w.workflowId) === String(form.workflowId)), houseMaps.activeMap, houseMaps.loaded && !houseMaps.error)}

          mapName={workflowMapName(workflows.find((w) => String(w.workflowId) === String(form.workflowId)), houseMaps.maps)}

        />

      )}

    </main>

  );

};

export const MissionCoordinationView: React.FC<MissionCoordinationViewProps> = (props) => {
  const vi = props.lang === 'vi';
  const activeSection = props.activeSection;
  const onSectionChange = props.onSectionChange;

  const subNavTabs = (
    <div className="flex flex-wrap items-center bg-slate-100 p-1.5 rounded-2xl border border-slate-200 shadow-inner">
      <button
        type="button"
        onClick={() => onSectionChange?.('missions')}
        className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
          activeSection === 'missions' || activeSection === 'history'
            ? 'bg-white text-blue-700 shadow-sm border border-slate-200'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <ClipboardList className="w-3.5 h-3.5" />
        <span>{vi ? 'Nhiệm Vụ Đang Chạy' : 'Missions'}</span>
      </button>

      <button
        type="button"
        onClick={() => onSectionChange?.('workflows')}
        className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
          activeSection === 'workflows'
            ? 'bg-white text-blue-700 shadow-sm border border-slate-200'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Workflow className="w-3.5 h-3.5" />
        <span>{vi ? 'Quy Trình' : 'Workflows'}</span>
      </button>

      <button
        type="button"
        onClick={() => onSectionChange?.('schedules')}
        className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
          activeSection === 'schedules'
            ? 'bg-white text-blue-700 shadow-sm border border-slate-200'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <CalendarClock className="w-3.5 h-3.5" />
        <span>{vi ? 'Lịch Trình' : 'Schedules'}</span>
      </button>

      <button
        type="button"
        onClick={() => onSectionChange?.('test')}
        className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
          activeSection === 'test'
            ? 'bg-white text-blue-700 shadow-sm border border-slate-200'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <FlaskConical className="w-3.5 h-3.5" />
        <span>{vi ? 'Không Gian Mô Phỏng' : 'Simulation'}</span>
      </button>
    </div>
  );

  const usesStandaloneHeader = activeSection === 'workflows' || activeSection === 'schedules';

  return (
    <div className="flex flex-col min-h-full">
      {usesStandaloneHeader && (
        <div className="bg-[#f5f8fc] px-4 pt-5 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1440px]">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              {subNavTabs}
            </div>
          </div>
        </div>
      )}

      <div className="flex-1">
        {props.activeSection === 'workflows' && (
          <WorkflowDefinitionsPanel
            lang={props.lang}
            houseId={props.selectedHouse?.house.houseId}
            isOwner={props.selectedHouse?.membership.role === 'OWNER'}
          />
        )}
        {props.activeSection === 'schedules' && (
          <WorkflowSchedulesPanel
            lang={props.lang}
            houseId={props.selectedHouse?.house.houseId}
            isOwner={props.selectedHouse?.membership.role === 'OWNER'}
          />
        )}
        {!usesStandaloneHeader && (
          <MissionMissionsView {...props} subNav={subNavTabs} />
        )}
      </div>
    </div>
  );
};

function ErrorState({ error, retry, onRetry }: { error: string; retry: string; onRetry: () => void }) {

  return (

    <div className="mx-auto flex max-w-xl flex-col items-center px-5 py-14 text-center">

      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">

        <AlertCircle className="h-5 w-5" />

      </div>

      <p className="text-sm font-semibold text-slate-800">{error}</p>

      <button

        type="button"

        onClick={onRetry}

        className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"

      >

        <RefreshCw className="h-3.5 w-3.5" />

        {retry}

      </button>

    </div>

  );

}

function EmptyState({ icon: Icon, title }: { icon: React.ComponentType<{ className?: string }>; title: string }) {

  return (

    <div className="flex flex-col items-center px-6 py-16 text-center">

      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-400">

        <Icon className="h-5 w-5" />

      </div>

      <p className="max-w-md text-sm text-slate-500">{title}</p>

    </div>

  );

}

function Pagination({ page, totalPages, setPage, vi, copy }: { page: number; totalPages: number; setPage: (page: number) => void; vi: boolean; copy: Record<string, string> }) {

  if (totalPages <= 1) return null;

  return (

    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5">

      <span>

        {copy.currentPage} <strong className="font-semibold text-slate-700">{page + 1}</strong> {copy.of} {totalPages}

      </span>

      <div className="flex items-center gap-1.5">

        <button

          type="button"

          disabled={page <= 0}

          onClick={() => setPage(page - 1)}

          aria-label={vi ? 'Trang trước' : 'Previous page'}

          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"

        >

          <ChevronLeft className="h-4 w-4" />

        </button>

        <button

          type="button"

          disabled={page >= totalPages - 1}

          onClick={() => setPage(page + 1)}

          aria-label={vi ? 'Trang tiếp' : 'Next page'}

          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"

        >

          <ChevronRight className="h-4 w-4" />

        </button>

      </div>

    </div>

  );

}

const eventFilterPresets = [

  { key: '', vi: 'Tất cả sự kiện', en: 'All events' },

  { key: 'MEDIA_CAPTURED', vi: 'Ảnh / Video ghi hình', en: 'Captured Media' },

  { key: 'OPERATOR_NOTE', vi: 'Ghi chú vận hành', en: 'Operator Note' },

  { key: 'ALL_ZONES_COMPLETE', vi: 'Hoàn tất tuần tra', en: 'Zones Complete' },

  { key: 'FIRE_OR_INTRUDER', vi: 'Cảnh báo cháy / đột nhập', en: 'Fire / Intruder' },

];

const severityBadgeStyle: Record<string, string> = {

  CRITICAL: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',

  ERROR: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',

  WARNING: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',

  WARN: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',

  INFO: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200',

};

function EventsPanel({ page, loading, error, eventTypeFilter, setEventTypeFilter, eventSeverityFilter, setEventSeverityFilter, setPage, vi, copy, onRetry }: {

  page: MissionPage<MissionEventView> | null;

  loading: boolean;

  error: string;

  eventTypeFilter: string;

  setEventTypeFilter: (value: string) => void;

  eventSeverityFilter: string;

  setEventSeverityFilter: (value: string) => void;

  setPage: (page: number) => void;

  vi: boolean;

  copy: Record<string, string>;

  onRetry: () => void;

}) {

  const [eventMediaMap, setEventMediaMap] = useState<Record<number, { loading: boolean; items: MediaResponse[]; error?: string }>>({});

  const loadEventMedia = async (eventId: number) => {

    setEventMediaMap(prev => ({ ...prev, [eventId]: { loading: true, items: [] } }));

    try {

      const items = await alertApi.listMediaByEvent(eventId);

      const enriched = await Promise.all(

        items.map(async (m) => {

          if (m.filePath && /^https?:\/\/|^data:/i.test(m.filePath)) return m;

          if (!m.uploadStatus || m.uploadStatus === 'AVAILABLE') {

            try {

              const url = await alertApi.resolveMediaPlayableUrl(m);

              return { ...m, filePath: url };

            } catch {

              return m;

            }

          }

          return m;

        })

      );

      setEventMediaMap(prev => ({ ...prev, [eventId]: { loading: false, items: enriched } }));

    } catch (e) {

      setEventMediaMap(prev => ({

        ...prev,

        [eventId]: { loading: false, items: [], error: e instanceof Error ? e.message : 'Không tải được media.' }

      }));

    }

  };

  return (

    <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">

      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div className="flex items-center gap-2.5">

            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200/70">

              <Radio className="h-[18px] w-[18px]" />

            </div>

            <div>

              <h2 className="text-sm font-bold text-slate-900">{copy.eventsFor}</h2>

              <p className="mt-0.5 text-xs text-slate-500">

                {(page?.totalElements ?? 0).toLocaleString(vi ? 'vi-VN' : 'en-US')} {vi ? 'sự kiện đã ghi nhận' : 'recorded events'}

              </p>

            </div>

          </div>

          <label className="relative w-full sm:w-72">

            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />

            <input

              value={eventTypeFilter}

              onChange={(event) => setEventTypeFilter(event.target.value)}

              placeholder={copy.eventType}

              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-7 text-xs text-slate-700 outline-none placeholder:text-slate-400 focus:border-sky-500 focus:bg-white"

            />

            {eventTypeFilter && (

              <button

                type="button"

                onClick={() => setEventTypeFilter('')}

                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"

              >

                <X className="h-3 w-3" />

              </button>

            )}

          </label>

        </div>

        {/* QUICK EVENT TYPE & SEVERITY FILTER PILLS */}

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">

          <div className="flex flex-wrap items-center gap-1.5">

            {eventFilterPresets.map((preset) => {

              const active = eventTypeFilter === preset.key;

              return (

                <button

                  key={preset.key || 'ALL'}

                  type="button"

                  onClick={() => setEventTypeFilter(preset.key)}

                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${

                    active

                      ? 'bg-violet-600 text-white shadow-2xs'

                      : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'

                  }`}

                >

                  {vi ? preset.vi : preset.en}

                </button>

              );

            })}

          </div>

          <div className="flex flex-wrap items-center gap-1">

            {[

              { key: '', vi: 'Mọi mức độ', en: 'All severities' },

              { key: 'CRITICAL', vi: 'Nghiêm trọng', en: 'Critical' },

              { key: 'WARNING', vi: 'Cảnh báo', en: 'Warning' },

              { key: 'INFO', vi: 'Thông tin', en: 'Info' },

            ].map((sev) => (

              <button

                key={sev.key || 'ALL_SEV'}

                type="button"

                onClick={() => setEventSeverityFilter(sev.key)}

                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${

                  eventSeverityFilter === sev.key

                    ? 'bg-slate-800 text-white'

                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'

                }`}

              >

                {vi ? sev.vi : sev.en}

              </button>

            ))}

          </div>

        </div>

      </div>

      {error ? (

        <ErrorState error={error} retry={copy.retry} onRetry={onRetry} />

      ) : loading && !page ? (

        <div className="space-y-3 p-5">

          {[0, 1, 2].map((item) => <div key={item} className="h-[72px] animate-pulse rounded-xl bg-slate-100" />)}

        </div>

      ) : !page?.content.length ? (

        <EmptyState icon={Radio} title={copy.noEvents} />

      ) : (

        <div className="divide-y divide-slate-100">

          {page.content.map((event) => {

            const sevStyle = severityBadgeStyle[(event.severity || '').toUpperCase()] || 'bg-slate-100 text-slate-600';

            const mediaState = eventMediaMap[event.id];

            return (

              <article key={event.id} className="grid gap-3 px-4 py-4 transition hover:bg-slate-50/60 sm:grid-cols-[minmax(0,1fr)_210px] sm:px-5">

                <div className="flex min-w-0 gap-3.5">

                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200/70">

                    {event.eventType === 'MEDIA_CAPTURED' ? <Camera className="h-4 w-4" /> : <Activity className="h-4 w-4" />}

                  </div>

                  <div className="min-w-0 flex-1">

                    <div className="flex flex-wrap items-center gap-2">

                      <h3 className="truncate text-sm font-bold text-slate-800">{event.title || event.eventType}</h3>

                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">

                        {event.eventType}

                      </span>

                      {event.severity && (

                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${sevStyle}`}>

                          {event.severity}

                        </span>

                      )}

                    </div>

                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">

                      {event.description || (vi ? `Sự kiện phát sinh từ nhiệm vụ #${event.missionId}` : `Recorded for mission #${event.missionId}`)}

                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">

                      <span className="rounded bg-slate-100 px-2 py-0.5">

                        {vi ? 'Nhiệm vụ' : 'Mission'} #{event.missionId}

                      </span>

                      {event.stepId && (

                        <span className="rounded bg-slate-100 px-2 py-0.5">

                          {vi ? 'Bước' : 'Step'} #{event.stepId}

                        </span>

                      )}

                      {event.source && (

                        <span className="rounded bg-slate-100 px-2 py-0.5">

                          {vi ? 'Nguồn' : 'Source'}: {event.source}

                        </span>

                      )}

                      <button

                        type="button"

                        onClick={() => void loadEventMedia(event.id)}

                        className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200 hover:bg-sky-100"

                      >

                        <Camera className="h-3 w-3" />

                        {mediaState?.loading ? (vi ? 'Đang tải…' : 'Loading…') : (vi ? 'Xem Media' : 'View Media')}

                      </button>

                    </div>

                    {mediaState && !mediaState.loading && (

                      <div className="mt-3 space-y-2">

                        {mediaState.error ? (

                          <p className="text-xs text-rose-600">{mediaState.error}</p>

                        ) : mediaState.items.length === 0 ? (

                          <p className="text-[11px] text-slate-400">{vi ? 'Sự kiện này không có tệp media đính kèm.' : 'No media attached to this event.'}</p>

                        ) : (

                          <div className="grid gap-2.5 sm:grid-cols-2">

                            {mediaState.items.map((m) => (

                              <div key={m.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">

                                <div className="mb-1.5 flex items-center justify-between gap-2">

                                  <span className="truncate font-semibold text-slate-700">{m.fileName}</span>

                                  <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500 ring-1 ring-slate-200">

                                    {m.uploadStatus || m.mediaType}

                                  </span>

                                </div>

                                {m.filePath && /^https?:\/\/|^blob:|^data:/i.test(m.filePath) ? (

                                  m.mediaType === 'VIDEO' ? (

                                    <video src={m.filePath} controls className="aspect-video w-full rounded-lg bg-black object-cover" />

                                  ) : (

                                    <a href={m.filePath} target="_blank" rel="noreferrer">

                                      <img src={m.filePath} alt={m.fileName} className="aspect-video w-full rounded-lg object-cover" />

                                    </a>

                                  )

                                ) : (

                                  <p className="py-3 text-center text-[11px] text-slate-400">

                                    {m.uploadStatus === 'PENDING'

                                      ? (vi ? 'Đang chờ robot tải file lên…' : 'Waiting for robot upload…')

                                      : (vi ? 'Tệp media chưa sẵn sàng.' : 'Media not available.')}

                                  </p>

                                )}

                              </div>

                            ))}

                          </div>

                        )}

                      </div>

                    )}

                  </div>

                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end sm:justify-start">

                  <time className="inline-flex items-center gap-1.5 text-xs tabular-nums text-slate-500">

                    <Clock3 className="h-3.5 w-3.5 text-slate-400" />

                    {formatDate(event.occurredAt, vi)}

                  </time>

                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] tabular-nums text-slate-600">

                    <MapPin className="h-3 w-3 text-slate-400" />

                    {event.positionX != null && event.positionY != null

                      ? `(${event.positionX}, ${event.positionY}) m`

                      : event.zoneId

                        ? `Zone #${event.zoneId}`

                        : `Event #${event.id}`}

                  </span>

                </div>

              </article>

            );

          })}

        </div>

      )}

      <Pagination page={page?.number ?? 0} totalPages={page?.totalPages ?? 0} setPage={setPage} vi={vi} copy={copy} />

    </section>

  );

}

function StepOutputPreview({ action, outputData, vi }: { action: string; outputData?: string | null; vi: boolean }) {

  const [mediaUrl, setMediaUrl] = useState<string | null>(null);

  const [mediaLoading, setMediaLoading] = useState(false);

  const [mediaError, setMediaError] = useState('');

  const parsed = useMemo(() => {

    if (!outputData) return null;

    try {

      const obj = JSON.parse(outputData);

      return obj && typeof obj === 'object' ? (obj as Record<string, any>) : null;

    } catch {

      return null;

    }

  }, [outputData]);

  if (!outputData) return null;

  if (!parsed) {

    return (

      <p className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 font-mono text-[10px] text-slate-600 ring-1 ring-slate-200/80">

        {outputData}

      </p>

    );

  }

  const handleLoadCaptureMedia = async (mediaId: number) => {

    setMediaLoading(true);

    setMediaError('');

    try {

      const url = await alertApi.resolveMediaPlayableUrl(mediaId);

      setMediaUrl(url);

    } catch (e) {

      setMediaError(e instanceof Error ? e.message : (vi ? 'Không tải được media.' : 'Could not load media.'));

    } finally {

      setMediaLoading(false);

    }

  };

  if (action === 'READ_ENVIRONMENT') {

    return (

      <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-lg bg-white p-2 text-[11px] ring-1 ring-slate-200/80">

        {parsed.temperature != null && (

          <div><span className="text-slate-400">{vi ? 'Nhiệt độ:' : 'Temp:'}</span> <strong className="text-slate-800">{parsed.temperature}°C</strong></div>

        )}

        {parsed.humidity != null && (

          <div><span className="text-slate-400">{vi ? 'Độ ẩm:' : 'Humidity:'}</span> <strong className="text-slate-800">{parsed.humidity}%</strong></div>

        )}

        {parsed.smoke != null && (

          <div><span className="text-slate-400">{vi ? 'Khói:' : 'Smoke:'}</span> <strong className="text-slate-800">{parsed.smoke}</strong></div>

        )}

        {parsed.air_quality_raw != null && (

          <div><span className="text-slate-400">{vi ? 'Không khí:' : 'Air:'}</span> <strong className="text-slate-800">{parsed.air_quality_raw}</strong></div>

        )}

      </div>

    );

  }

  if (action === 'PERSON_DETECTION' || parsed.recognition != null || parsed.recognition_status != null) {

    const rec = parsed.recognition || {};

    const status = parsed.recognition_status || rec.status || (parsed.unknown_person ? 'UNKNOWN' : 'UNVERIFIED');

    const isKnown = status === 'KNOWN';

    const isUnknown = status === 'UNKNOWN';

    const mediaList = parsed.evidence?.media || (parsed.media_id ? [{ media_id: parsed.media_id }] : []);

    const firstMediaId = mediaList[0]?.media_id ? Number(mediaList[0].media_id) : null;

    return (

      <div className="mt-2 space-y-2 rounded-lg bg-white p-2.5 text-[11px] ring-1 ring-slate-200/80">

        <div className="flex flex-wrap items-center justify-between gap-2">

          <div className="flex items-center space-x-2">

            <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold text-[11px] ${

              isKnown

                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-300'

                : isUnknown

                  ? 'bg-rose-50 text-rose-800 ring-1 ring-rose-300'

                  : 'bg-amber-50 text-amber-800 ring-1 ring-amber-300'

            }`}>

              {isKnown ? '👤 Thành viên:' : isUnknown ? '⚠️ Người lạ:' : '🔍 Nhận diện:'}

              <strong>{rec.display_name || (isKnown ? (vi ? 'Khuôn mặt đã lưu' : 'Known Face') : isUnknown ? (vi ? 'Chưa đăng ký' : 'Unregistered') : (vi ? 'Chưa xác minh' : 'Unverified'))}</strong>

            </span>

            {rec.similarity != null && (

              <span className="text-slate-500 font-mono text-[10px]">

                {vi ? 'Khớp:' : 'Match:'} <strong>{(Number(rec.similarity) * 100).toFixed(0)}%</strong>

              </span>

            )}

          </div>

          {firstMediaId && (

            <button

              type="button"

              onClick={() => void handleLoadCaptureMedia(firstMediaId)}

              disabled={mediaLoading}

              className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"

            >

              <Eye className="h-3 w-3" />

              {mediaLoading ? (vi ? 'Đang tải ảnh…' : 'Loading…') : (vi ? 'Xem ảnh bằng chứng' : 'View Evidence')}

            </button>

          )}

        </div>

        {rec.reason && (

          <p className="text-[10px] text-slate-500 italic">

            {vi ? 'Ghi chú AI:' : 'AI Note:'} {rec.reason}

          </p>

        )}

        {mediaError && <p className="text-[10px] text-rose-600">{mediaError}</p>}

        {mediaUrl && (

          <div className="mt-2 rounded-lg overflow-hidden border border-slate-200">

            <a href={mediaUrl} target="_blank" rel="noreferrer">

              <img src={mediaUrl} alt="Bằng chứng khuôn mặt" className="aspect-video w-full object-cover" />

            </a>

          </div>

        )}

      </div>

    );

  }

  if (action === 'ANALYZE_VISION') {

    return (

      <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-white p-2 text-[11px] ring-1 ring-slate-200/80">

        <span className={`rounded px-1.5 py-0.5 font-semibold ${parsed.detected ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>

          {parsed.detected ? (vi ? `Phát hiện (${parsed.count ?? 1})` : `Detected (${parsed.count ?? 1})`) : (vi ? 'Không phát hiện' : 'None detected')}

        </span>

        {parsed.max_confidence != null && (

          <span className="text-slate-600">Conf: <strong>{(Number(parsed.max_confidence) * 100).toFixed(0)}%</strong></span>

        )}

        {parsed.recognition_status && (

          <span className="font-mono text-[10px] text-slate-500">{String(parsed.recognition_status)}</span>

        )}

      </div>

    );

  }

  if (action === 'CAPTURE_MEDIA') {

    const mediaId = Number(parsed.media_id);

    const isVideo = parsed.mode === 'VIDEO' || String(parsed.mime_type || '').startsWith('video/');

    return (

      <div className="mt-2 space-y-2 rounded-lg bg-white p-2.5 text-[11px] ring-1 ring-slate-200/80">

        <div className="flex flex-wrap items-center justify-between gap-2">

          <span className="font-semibold text-slate-700">

            {isVideo ? '🎬 Video' : '📷 Snapshot'} {mediaId ? `#${mediaId}` : ''} · {parsed.upload_status || 'AVAILABLE'}

          </span>

          {mediaId > 0 && (

            <button

              type="button"

              onClick={() => void handleLoadCaptureMedia(mediaId)}

              disabled={mediaLoading}

              className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50"

            >

              <Eye className="h-3 w-3" />

              {mediaLoading ? (vi ? 'Đang tải…' : 'Loading…') : (vi ? 'Xem Media' : 'Preview')}

            </button>

          )}

        </div>

        {mediaError && <p className="text-[10px] text-rose-600">{mediaError}</p>}

        {mediaUrl && (

          isVideo ? (

            <video src={mediaUrl} controls className="aspect-video w-full rounded-lg bg-black object-cover" />

          ) : (

            <a href={mediaUrl} target="_blank" rel="noreferrer">

              <img src={mediaUrl} alt={`Media #${mediaId}`} className="aspect-video w-full rounded-lg object-cover" />

            </a>

          )

        )}

      </div>

    );

  }

  return (

    <div className="mt-1.5 flex flex-wrap gap-1.5 rounded-lg bg-white px-2.5 py-1.5 font-mono text-[10px] text-slate-600 ring-1 ring-slate-200/80">

      {Object.entries(parsed).map(([k, v]) => (

        <span key={k} className="mr-2">

          <span className="text-slate-400">{k}:</span> <strong className="text-slate-800">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</strong>

        </span>

      ))}

    </div>

  );

}

function MissionDetailPanel({ mission, statusHistory, execution, executionHistory, loading, executionLoading, error, vi, copy, busyAction, onAction, onAppendEvent, onClose, isHistory }: {

  mission: MissionView | null;

  statusHistory: MissionStatusHistoryView[];

  execution: MissionExecutionView | null;

  executionHistory: MissionExecutionHistoryView[];

  loading: boolean;

  executionLoading?: boolean;

  error: string;

  vi: boolean;

  copy: Record<string, string>;

  busyAction: 'start' | 'pause' | 'resume' | 'cancel' | 'event' | null;

  onAction: (action: 'start' | 'pause' | 'resume' | 'cancel') => void;

  onAppendEvent: (event: { eventType: string; title: string; description: string }) => void;

  onClose: () => void;

  isHistory?: boolean;

}) {

  const [activeTab, setActiveTab] = useState<'progress' | 'route' | 'logs' | 'record'>(isHistory ? 'logs' : 'progress');

  useEffect(() => {

    setActiveTab(isHistory ? 'logs' : 'progress');

  }, [isHistory, mission?.id]);

  const [eventType, setEventType] = useState('OPERATOR_NOTE');

  const [eventTitle, setEventTitle] = useState('');

  const [eventDescription, setEventDescription] = useState('');

  const canStart = mission?.status === 'QUEUED';

  const canCancel = !!mission && !terminalStatuses.has(mission.status) && mission.status !== 'CANCEL_REQUESTED';

  const missionError = describeError(mission?.errorMessage, vi);

  const { done: completedSteps, total: totalSteps, percent: progressPercent } = missionProgress(execution?.steps);

  return (

    <aside className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs xl:sticky xl:top-4">

      <div className="flex items-start justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-4">

        <div className="min-w-0">

          <div className="flex items-center gap-2">

            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700">{copy.details}</span>

            {mission && (

              <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200">

                #{mission.id}

              </span>

            )}

          </div>

          <h2 className="mt-1 truncate text-base font-bold text-slate-900">

            {mission?.name || (loading ? copy.loading : '—')}

          </h2>

        </div>

        <button

          type="button"

          onClick={onClose}

          aria-label={copy.close}

          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"

        >

          <X className="h-4 w-4" />

        </button>

      </div>

      {loading ? (

        <div className="space-y-3 p-4">

          <div className="h-14 animate-pulse rounded-xl bg-slate-100" />

          <div className="h-24 animate-pulse rounded-xl bg-slate-100" />

          <div className="h-24 animate-pulse rounded-xl bg-slate-100" />

        </div>

      ) : error && !mission ? (

        <div className="p-4 text-sm text-rose-700">{error}</div>

      ) : mission ? (

        <div className="max-h-[calc(100vh-160px)] overflow-y-auto p-4">

          {error && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{error}</p>}

          {/* STATUS & ACTION HEADER */}

          <div className="flex flex-wrap items-center justify-between gap-2">

            <StatusBadge status={mission.status} vi={vi} />

            <div className="flex items-center gap-2">

              <PriorityBadge priority={mission.priority} vi={vi} />

              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">

                <Bot className="h-3.5 w-3.5 text-slate-500" />

                #{mission.robotId}

              </span>

            </div>

          </div>

          {mission.errorMessage && mission.status !== 'FAILED' && mission.status !== 'CANCELLED' && (

            <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-700">

              {missionError?.message}{missionError?.code && <span className="ml-1 font-mono text-[10px] text-rose-500">({missionError.code})</span>}

            </p>

          )}

          {/* AUDIT RESULT BANNER DÀNH CHO TAB LỊCH SỬ / KẾT THÚC */}

          {mission.status === 'COMPLETED' && (

            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-800">

              <div className="flex items-center gap-2 font-bold text-emerald-900">

                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />

                {vi ? 'Nhiệm vụ hoàn thành thành công' : 'Mission Completed Successfully'}

              </div>

              <p className="mt-1 text-[11px] text-emerald-700">

                {vi ? 'Tất cả các bước lộ trình và kiểm tra an ninh đã được robot thực hiện đạt tiêu chuẩn.' : 'All inspection waypoints and security routines completed without fatal errors.'}

              </p>

            </div>

          )}

          {mission.status === 'FAILED' && (

            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-800">

              <div className="flex items-center gap-2 font-bold text-rose-900">

                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />

                {vi ? 'Nhiệm vụ thất bại khi thực thi' : 'Mission Execution Failed'}

              </div>

              <p className="mt-1 text-[11px] font-medium leading-relaxed text-rose-700">

                {missionError?.message || (vi ? 'Robot gặp sự cố trong quá trình thực hiện nhiệm vụ. Vui lòng kiểm tra thiết bị và thử lại.' : 'The robot encountered an issue while running this mission. Please check the device and try again.')}

              </p>

              {missionError?.technicalDetail && (
                <details className="mt-1.5 text-[10px] text-rose-600/90">
                  <summary className="cursor-pointer font-semibold hover:text-rose-800">
                    {vi ? 'Xem chi tiết kỹ thuật' : 'Show technical details'}
                  </summary>
                  <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-white/70 p-2 font-mono text-[10px] text-rose-700 ring-1 ring-rose-200/70">
                    {missionError.technicalDetail}
                  </pre>
                </details>
              )}

            </div>

          )}

          {mission.status === 'CANCELLED' && (

            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-100/90 p-3 text-xs text-slate-700">

              <div className="flex items-center gap-2 font-bold text-slate-800">

                <AlertCircle className="h-4 w-4 text-slate-500 shrink-0" />

                {vi ? 'Nhiệm vụ đã bị hủy bỏ' : 'Mission Cancelled'}

              </div>

              <p className="mt-1 text-[11px] text-slate-600">

                {missionError?.message || (vi ? 'Nhiệm vụ bị dừng chủ động bởi người vận hành hoặc hệ thống can thiệp an toàn.' : 'Mission stopped proactively by operator command or safety override.')}

              </p>

            </div>

          )}

          {mission.status === 'CANCEL_REQUESTED' && (

            <p className="mt-3 flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2.5 text-[11px] leading-5 text-orange-800">

              <LoaderCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />

              {vi ? 'Đã gửi yêu cầu hủy. Đang chờ Robot xác nhận dừng — chưa được coi là đã hủy cho tới khi trạng thái chuyển sang "Đã hủy".' : 'Cancel requested. Waiting for the robot to confirm it stopped; not cancelled until the status becomes Cancelled.'}

            </p>

          )}

          {mission.status === 'RECONCILING' && (

            <p className="mt-3 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-[11px] leading-5 text-violet-800">

              {vi ? 'Chưa rõ kết quả thực tế trên Robot (đang đối soát). Không coi là thành công hay đã dừng; hãy kiểm tra Robot trực tiếp.' : 'The physical outcome on the robot is unknown (reconciling). Do not treat it as success or stopped; check the robot.'}

            </p>

          )}

          {/* CONTROL BUTTONS (Chỉ hiển thị ở tab Nhiệm vụ điều hành, ẩn hoàn toàn ở Lịch sử) */}

          {!isHistory && (canStart || canCancel) && (

            <div className="mt-3.5 flex flex-wrap gap-2">

              {canStart && (

                <button

                  type="button"

                  disabled={!!busyAction}

                  onClick={() => onAction('start')}

                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-60"

                >

                  <Play className="h-3.5 w-3.5" />

                  {busyAction === 'start' ? (vi ? 'Đang gửi…' : 'Starting…') : (vi ? 'Bắt đầu nhiệm vụ' : 'Start mission')}

                </button>

              )}

              {canCancel && (

                <button

                  type="button"

                  disabled={!!busyAction}

                  onClick={() => onAction('cancel')}

                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"

                >

                  <X className="h-3.5 w-3.5" />

                  {busyAction === 'cancel' ? (vi ? 'Đang gửi…' : 'Sending…') : copy.cancelMission}

                </button>

              )}

            </div>

          )}

          {/* TABS NAVIGATION */}

          <div className={`mt-4 grid ${isHistory ? 'grid-cols-3' : 'grid-cols-4'} gap-1 rounded-xl bg-slate-100/90 p-1`}>

            {([

              ...(isHistory

                ? [

                    { key: 'logs' as const, vi: 'Nhật ký & Lịch sử', en: 'Audit & Logs' },

                    { key: 'progress' as const, vi: 'Chi tiết các bước', en: 'Steps Breakdown' },

                    { key: 'route' as const, vi: 'Lộ trình', en: 'Route' },

                  ]

                : [

                    { key: 'progress' as const, vi: 'Tiến trình', en: 'Progress' },

                    { key: 'route' as const, vi: 'Lộ trình', en: 'Route' },

                    { key: 'logs' as const, vi: 'Lịch sử & Log', en: 'History' },

                    { key: 'record' as const, vi: 'Ghi sự kiện', en: 'Add Event' },

                  ]),

            ]).map((tab) => (

              <button

                key={tab.key}

                type="button"

                onClick={() => setActiveTab(tab.key)}

                className={`rounded-lg py-1.5 text-xs font-semibold transition ${

                  activeTab === tab.key ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'

                }`}

              >

                {vi ? tab.vi : tab.en}

              </button>

            ))}

          </div>

          {activeTab === 'progress' && (

            <>

              <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 text-xs">

                <DetailField label={copy.type} value={(mission.type && (missionTypeLabels[mission.type]?.[vi ? 'vi' : 'en'] || mission.type)) || (vi ? 'Tuần tra' : 'Patrol')} />

                <DetailField label={copy.source} value={triggerTypeLabels[mission.triggerType]?.[vi ? 'vi' : 'en'] || mission.triggerType} />

                <DetailField label={copy.created} value={formatDate(mission.createdAt, vi)} />

                <DetailField label={vi ? 'Bắt đầu' : 'Started'} value={formatDate(mission.startedAt, vi)} />

                <DetailField label={vi ? 'Kết thúc' : 'Finished'} value={formatDate(mission.completedAt || mission.cancelledAt, vi)} />

                <DetailField label={vi ? 'Run ID' : 'Run ID'} value={execution?.runId ? `#${execution.runId}` : '—'} />

              </dl>

              <section className="mt-5">

                <div className="mb-2 flex items-center justify-between">

                  <h3 className="text-xs font-bold text-slate-800">{copy.execution}</h3>

                  {totalSteps > 0 && (

                    <span className="font-mono text-xs font-bold text-slate-700">

                      {completedSteps}/{totalSteps} {vi ? 'bước' : 'steps'} ({progressPercent}%)

                    </span>

                  )}

                </div>

                {totalSteps > 0 && (

                  <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">

                    <div

                      className="h-full rounded-full bg-sky-600 transition-all duration-300"

                      style={{ width: `${progressPercent}%` }}

                    />

                  </div>

                )}

                {executionLoading && !execution ? (

                  <div className="space-y-2">

                    <div className="h-12 animate-pulse rounded-xl bg-slate-100" />

                    <div className="h-12 animate-pulse rounded-xl bg-slate-100" />

                  </div>

                ) : !execution || execution.steps.length === 0 ? (

                  <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs leading-5 text-slate-500">

                    {copy.noExecution}

                  </p>

                ) : (

                  <div className="space-y-2">

                    {execution.steps.map((step) => {

                      const isDone = ['SUCCESS', 'SUCCEEDED', 'COMPLETED'].includes(step.status);

                      return (

                        <div key={step.id} className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/40 px-3 py-2.5">

                          <span

                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${

                              isDone

                                ? 'bg-emerald-100 text-emerald-700'

                                : step.status === 'FAILED'

                                  ? 'bg-rose-100 text-rose-700'

                                  : step.status === 'RUNNING' || step.status.startsWith('DISPATCH')

                                    ? 'bg-sky-100 text-sky-700'

                                    : 'bg-slate-100 text-slate-500'

                            }`}

                          >

                            {isDone ? (

                              <Check className="h-3.5 w-3.5" />

                            ) : step.status === 'FAILED' ? (

                              <AlertCircle className="h-3.5 w-3.5" />

                            ) : (

                              <CircleDashed className="h-3.5 w-3.5" />

                            )}

                          </span>

                          <div className="min-w-0 flex-1">

                            <div className="flex items-center justify-between gap-2">

                              <span className="text-xs font-bold text-slate-800">

                                {step.sequenceNo}. {actionFriendlyLabels[step.action] || step.action}

                              </span>

                              <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">

                                {stepStatusLabel(step.status, vi)} <span className="text-slate-400">· {step.status}</span>

                              </span>

                            </div>

                            <div className="mt-0.5 flex flex-wrap gap-2 font-mono text-[10px] text-slate-400">

                              <span>{step.type}</span>

                              <span>·</span>

                              <span>{step.action}</span>

                            </div>

                            <StepOutputPreview action={step.action} outputData={step.outputData} vi={vi} />

                            {(() => {
                              const stepError = describeError(step.errorMessage, vi);
                              if (!stepError) return null;
                              return (
                                <div className="mt-1 text-[11px] text-rose-600">
                                  <p>
                                    {stepError.message}
                                    {stepError.code && <span className="ml-1 font-mono text-[10px] text-rose-400">({stepError.code})</span>}
                                  </p>
                                  {stepError.technicalDetail && (
                                    <details className="mt-0.5 text-[10px] text-rose-500">
                                      <summary className="cursor-pointer hover:text-rose-700">{vi ? 'Chi tiết kỹ thuật' : 'Technical log'}</summary>
                                      <pre className="mt-0.5 whitespace-pre-wrap break-words rounded bg-white/80 p-1.5 font-mono text-[10px] text-rose-700">{stepError.technicalDetail}</pre>
                                    </details>
                                  )}
                                </div>
                              );
                            })()}

                          </div>

                        </div>

                      );

                    })}

                  </div>

                )}

              </section>

            </>

          )}

          {activeTab === 'route' && (

            <div className="mt-4">

              <MissionRoutePanel missionId={mission.id} missionStatus={mission.status} vi={vi} />

            </div>

          )}

          {activeTab === 'logs' && (

            <div className="space-y-5">

              <Timeline

                title={copy.stateChanges}

                empty={vi ? 'Chưa có thay đổi trạng thái.' : 'No status changes recorded.'}

                vi={vi}

                items={statusHistory.map((item) => ({

                  id: item.id,

                  title: item.fromStatus ? `${item.fromStatus} → ${item.toStatus}` : item.toStatus,

                  detail: item.reason || item.source || '',

                  time: item.occurredAt,

                }))}

              />

              <Timeline

                title={copy.executionLog}

                empty={vi ? 'Chưa có nhật ký thực thi.' : 'No execution journal entries.'}

                vi={vi}

                items={executionHistory.map((item) => ({

                  id: item.id,

                  title: item.kind,

                  detail: parseDetails(item.details),

                  time: item.occurredAt,

                }))}

              />

            </div>

          )}

          {activeTab === 'record' && (

            <div className="mt-4 space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5">

              <div>

                <p className="text-xs font-bold text-slate-800">{vi ? 'Ghi nhận sự kiện vận hành' : 'Record mission event'}</p>

                <p className="mt-0.5 text-[11px] text-slate-500">

                  {vi ? 'Chọn loại sự kiện hoặc nhập mã tùy chỉnh để lưu vào nhật ký nhiệm vụ.' : 'Choose an event preset or enter a custom type.'}

                </p>

              </div>

              <div className="flex flex-wrap gap-1.5">

                {['OPERATOR_NOTE', 'INSPECTION_CHECK', 'OBSTACLE_REPORTED'].map((preset) => (

                  <button

                    key={preset}

                    type="button"

                    onClick={() => setEventType(preset)}

                    className={`rounded-lg px-2 py-1 font-mono text-[10px] font-semibold transition ${

                      eventType === preset ? 'bg-sky-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'

                    }`}

                  >

                    {preset}

                  </button>

                ))}

              </div>

              <input

                maxLength={64}

                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none focus:border-sky-500"

                value={eventType}

                onChange={(e) => setEventType(e.target.value)}

                placeholder="Event type"

              />

              <input

                maxLength={255}

                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none focus:border-sky-500"

                value={eventTitle}

                onChange={(e) => setEventTitle(e.target.value)}

                placeholder={vi ? 'Tiêu đề ngắn gọn (VD: Đã kiểm tra cửa chính)' : 'Short title'}

              />

              <textarea

                maxLength={10000}

                rows={3}

                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-sky-500"

                value={eventDescription}

                onChange={(e) => setEventDescription(e.target.value)}

                placeholder={vi ? 'Mô tả chi tiết (không bắt buộc)...' : 'Detailed description (optional)...'}

              />

              <button

                type="button"

                disabled={!!busyAction || !eventType.trim()}

                className="w-full rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-sky-700 disabled:opacity-50"

                onClick={() => {

                  onAppendEvent({

                    eventType: eventType.trim(),

                    title: eventTitle.trim(),

                    description: eventDescription.trim(),

                  });

                  setEventTitle('');

                  setEventDescription('');

                }}

              >

                {busyAction === 'event' ? (vi ? 'Đang ghi…' : 'Recording…') : (vi ? 'Lưu sự kiện vào nhiệm vụ' : 'Record event')}

              </button>

              <p className="text-[10px] leading-4 text-amber-700">

                {vi ? 'Lưu ý: API này yêu cầu quyền Chủ nhà (OWNER).' : 'Note: This API requires Owner access.'}

              </p>

            </div>

          )}

        </div>

      ) : null}

    </aside>

  );

}

function DetailField({ label, value }: { label: string; value: string }) {

  return (

    <div className="min-w-0">

      <dt className="text-[10px] font-medium text-slate-400">{label}</dt>

      <dd className="mt-1 truncate font-semibold text-slate-700">{value}</dd>

    </div>

  );

}

function Timeline({ title, empty, vi, items }: { title: string; empty: string; vi: boolean; items: Array<{ id: number; title: string; detail: string; time: string }> }) {

  return (

    <section className="mt-4">

      <h3 className="mb-3 text-xs font-bold text-slate-800">{title}</h3>

      {items.length === 0 ? (

        <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-[11px] text-slate-500">{empty}</p>

      ) : (

        <ol className="space-y-0">

          {items.map((item, index) => (

            <li key={item.id} className="relative flex gap-3 pb-4 last:pb-0">

              <span className="relative flex w-3 shrink-0 justify-center">

                <span className="mt-1 h-2.5 w-2.5 rounded-full border-2 border-sky-500 bg-white" />

                {index < items.length - 1 && <span className="absolute top-4 h-full w-px bg-slate-200" />}

              </span>

              <div className="min-w-0 flex-1">

                <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">

                  <p className="text-[11px] font-bold text-slate-700">{item.title}</p>

                  <time className="text-[10px] tabular-nums text-slate-400">{formatDate(item.time, vi)}</time>

                </div>

                {item.detail && <p className="mt-1 break-words text-[10px] leading-4 text-slate-500">{item.detail}</p>}

              </div>

            </li>

          ))}

        </ol>

      )}

    </section>

  );

}

function CreateMissionModal({ form, setForm, workflows, houseRobots, bindingsLoading, busy, error, vi, copy, onClose, onSubmit, mapBlock = null, mapName = null }: {

  /** WORKFLOW_MAP_NOT_ACTIVE / ACTIVE_MAP_NOT_SET explanation for the selected workflow. */
  mapBlock?: string | null;

  mapName?: string | null;


  form: { name: string; robotId: string; type: string; priority: string; workflowId: string };

  setForm: React.Dispatch<React.SetStateAction<typeof form>>;

  workflows: WorkflowDefinition[];

  houseRobots: HouseRobotSummary[];

  bindingsLoading: boolean;

  busy: boolean;

  error: string;

  vi: boolean;

  copy: Record<string, string>;

  onClose: () => void;

  onSubmit: (event: FormEvent) => void;

}) {

  const selectedWf = workflows.find((w) => String(w.workflowId) === String(form.workflowId));

  return (

    <div

      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px]"

      role="presentation"

      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}

    >

      <section role="dialog" aria-modal="true" aria-labelledby="create-mission-title" className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/15">

        {/* Header */}

        <header className="flex items-start justify-between border-b border-slate-100 px-6 py-5">

          <div className="flex items-center gap-3">

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">

              <Play className="h-5 w-5 fill-current" />

            </div>

            <div>

              <h2 id="create-mission-title" className="text-base font-bold text-slate-900">

                {vi ? 'Khởi tạo nhiệm vụ mới' : 'Create New Mission'}

              </h2>

              <p className="text-xs text-slate-500 mt-0.5">

                {vi ? 'Nhiệm vụ sẽ được đưa vào hàng đợi để robot sẵn sàng thực hiện.' : 'Mission will be queued for robot execution.'}

              </p>

            </div>

          </div>

          <button

            type="button"

            onClick={onClose}

            disabled={busy}

            aria-label={copy.close}

            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition disabled:opacity-40"

          >

            <X className="h-4 w-4" />

          </button>

        </header>

        <form onSubmit={onSubmit} className="space-y-4 px-6 py-5">

          {/* Tên nhiệm vụ */}

          <div className="space-y-1.5">

            <label className="block text-xs font-semibold text-slate-700">

              {vi ? 'Tên nhiệm vụ' : 'Mission Name'} <span className="text-rose-500">*</span>

            </label>

            <input

              required

              maxLength={255}

              placeholder={vi ? 'VD: Tuần tra an ninh tầng 1 buổi tối' : 'e.g. Evening Floor 1 Security Patrol'}

              value={form.name}

              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}

              className="h-10 w-full rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10"

              autoFocus

            />

          </div>

          {/* Quy trình thực thi */}

          <div className="space-y-1.5">

            <div className="flex items-center justify-between">

              <label className="block text-xs font-semibold text-slate-700">

                {vi ? 'Quy trình hoạt động' : 'Workflow'} <span className="text-rose-500">*</span>

              </label>

              {selectedWf && (

                <span className="text-[11px] font-medium text-sky-600 bg-sky-50 px-2 py-0.5 rounded-md">

                  v{selectedWf.versionNo}

                </span>

              )}

            </div>

            <select

              required

              value={form.workflowId}

              onChange={(event) => {

                const workflowId = event.target.value;

                const selected = workflows.find((item) => String(item.workflowId) === workflowId);

                setForm((prev) => ({

                  ...prev,

                  workflowId,

                  type: selected?.workflowType || prev.type,

                }));

              }}

              disabled={bindingsLoading || workflows.length === 0}

              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-800 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10 disabled:bg-slate-50 disabled:text-slate-400"

            >

              <option value="">

                {bindingsLoading

                  ? (vi ? 'Đang tải quy trình…' : 'Loading workflows…')

                  : (vi ? 'Chọn một quy trình hoạt động' : 'Select an active workflow')}

              </option>

              {workflows.map((workflow) => (

                <option key={workflow.workflowId} value={workflow.workflowId}>

                  {workflow.name}

                </option>

              ))}

            </select>

            {workflows.length === 0 && !bindingsLoading && (

              <p className="text-[11px] text-amber-600 bg-amber-50 border border-amber-200/60 rounded-lg px-2.5 py-1.5 mt-1">

                {vi

                  ? 'Chưa có quy trình nào ở trạng thái Hoạt động. Vui lòng kích hoạt một quy trình ở mục Quy trình trước.'

                  : 'No active workflows found. Please activate a workflow first.'}

              </p>

            )}

            {mapName && !mapBlock && (
              <p className="text-[11px] text-sky-700 mt-1">{vi ? `Bản đồ của quy trình: ${mapName} (Active Map)` : `Workflow map: ${mapName} (Active Map)`}</p>
            )}

            {mapBlock && (
              <p className="text-[11px] leading-4 text-amber-800 bg-amber-50 border border-amber-200/60 rounded-lg px-2.5 py-1.5 mt-1">{mapBlock}</p>
            )}

          </div>
{/* Error notice */}

          {error && (

            <p className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-5 text-rose-700">

              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />

              {error}

            </p>

          )}

          {/* Footer buttons */}

          <footer className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">

            <button

              type="button"

              onClick={onClose}

              disabled={busy}

              className="h-9.5 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"

            >

              {copy.cancel || (vi ? 'Hủy' : 'Cancel')}

            </button>

            <button

              type="submit"

              disabled={busy || bindingsLoading || workflows.length === 0 || !!mapBlock}

              className="inline-flex h-9.5 items-center gap-2 rounded-xl bg-sky-600 px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"

            >

              {busy ? (

                <>

                  <LoaderCircle className="h-4 w-4 animate-spin" />

                  <span>{copy.saving || (vi ? 'Đang tạo…' : 'Creating…')}</span>

                </>

              ) : (

                <span>{vi ? 'Tạo nhiệm vụ' : 'Create Mission'}</span>

              )}

            </button>

          </footer>

        </form>

      </section>

    </div>

  );

}

