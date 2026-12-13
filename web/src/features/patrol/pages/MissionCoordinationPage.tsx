import React, { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MissionRoutePanel } from '../components/RoutePlanPanels';

import {
  Activity, AlertCircle, Bot, Camera, Check, CheckCircle2,
  CircleDashed, ClipboardList, Clock3, Compass,
  Eye, FileText, History, Layers, LoaderCircle, MapPin, Play, Plus, Radio,
  RefreshCw, Search, ShieldAlert, Sparkles, X, Workflow, CalendarClock, FlaskConical,
} from 'lucide-react';

import { Language } from '../../../types';
import { KpiCardsSkeleton, MissionDetailSkeleton, MissionStepListSkeleton, MissionTableSkeleton, ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import { PaginationBar } from '../../../components/ui/PaginationBar';
import { parseBackendDate } from '../../../utils/dateTime';

import { HouseDetail } from '../../../services/houseApi';

import { alertApi, MediaResponse } from '../../../services/alertApi';
import {
  getCachedMissionExecution,
  getCachedMissionFirstPage,
  invalidateCachedMissionExecution,
  invalidateCachedMissionPages,
  prefetchHouseMissionsData,
  prefetchMissionExecution,
  prefetchTopMissionExecutions,
  setCachedMissionExecution,
  setCachedMissionFirstPage,
} from '../../../services/houseDataCaches';

let simulationChunkPromise: Promise<{ default: React.ComponentType<any> }> | null = null;
export function preloadSimulationWorkspaceChunk() {
  if (!simulationChunkPromise) {
    simulationChunkPromise = import('./SimulationWorkspacePanel')
      .then((m) => ({ default: m.SimulationWorkspacePanel }))
      .catch((err) => {
        simulationChunkPromise = null;
        throw err;
      });
  }
  return simulationChunkPromise;
}
const SimulationWorkspacePanel = React.lazy(() => preloadSimulationWorkspaceChunk());

import {

  HouseRobotSummary, MissionEventView, MissionExecutionHistoryView, MissionExecutionView,

  MissionPage, MissionStatusHistoryView, MissionView, missionApi,

  buildMissionStatusHistory, buildMissionExecutionHistory,

} from '../../../services/missionApi';

import { WorkflowDefinition, workflowApi } from '../../../services/workflowApi';

import { REALTIME_EVENT, REALTIME_RESYNC } from '../../../services/realtimeClient';

import { WorkflowSchedulesPanel, prefetchWorkflowSchedules } from './WorkflowSchedulesPanel';

import { QuickNavigationMissionModal } from '../components/QuickNavigationMissionModal';

import { formatMissionActor, missionProgress, stepStatusLabel } from '../missionLabels';

import { describeError } from '../../../services/apiErrors';
import { useHouseMaps } from '../../mapping/hooks/useHouseMaps';
import { workflowMapBlock, workflowMapName } from '../../mapping/multiMap';

import {

  ToastViewport, useNotice,

  WorkflowDefinitionsPanel, prefetchWorkflowDefinitions,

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
  LOCALIZING: { vi: 'Robot đang xác định vị trí', en: 'Robot is finding its location' },

  QUEUED: { vi: 'Đang chờ', en: 'Queued' },

  RUNNING: { vi: 'Đang chạy', en: 'Running' },

  PAUSED: { vi: 'Tạm dừng', en: 'Paused' },

  CANCEL_REQUESTED: { vi: 'Đang yêu cầu hủy', en: 'Cancel requested' },

  RECONCILING: { vi: 'Đang xác minh kết quả', en: 'Reconciling' },

  COMPLETED: { vi: 'Hoàn thành', en: 'Completed' },

  FAILED: { vi: 'Thất bại', en: 'Failed' },

  CANCELLED: { vi: 'Đã hủy', en: 'Cancelled' },

};

const statusStyle: Record<string, string> = {
  LOCALIZING: 'bg-sky-50 text-sky-700 ring-sky-200',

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

function translateEventType(value: string, vi: boolean): string {
  if (!vi) return value;
  const map: Record<string, string> = {
    MEDIA_CAPTURED: 'Đã chụp ảnh / quay video',
    OPERATOR_NOTE: 'Ghi chú người dùng',
    ALL_ZONES_COMPLETE: 'Hoàn tất tuần tra',
    FIRE_OR_INTRUDER: 'Cảnh báo cháy / đột nhập',
    PATROL_CHECKPOINT_DONE: 'Hoàn tất kiểm tra điểm',
    PERSON_DETECTED: 'Phát hiện người',
    UNKNOWN_PERSON: 'Phát hiện người lạ',
    SMOKE_DETECTED: 'Phát hiện khói',
    GAS_DETECTED: 'Phát hiện khí gas',
  };
  return map[value] || value;
}

function translateSeverity(value: string, vi: boolean): string {
  if (!vi) return value;
  const map: Record<string, string> = {
    CRITICAL: 'Nghiêm trọng',
    HIGH: 'Cao',
    ERROR: 'Lỗi',
    WARNING: 'Cảnh báo',
    WARN: 'Cảnh báo',
    MEDIUM: 'Trung bình',
    LOW: 'Thấp',
    INFO: 'Thông tin',
  };
  return map[value.toUpperCase()] || value;
}

function translateSource(value: string, vi: boolean): string {
  if (!vi) return value;
  const map: Record<string, string> = {
    ROBOT: 'Robot',
    BACKEND: 'Hệ thống',
    SYSTEM: 'Hệ thống',
    USER: 'Người dùng',
    OPERATOR: 'Người dùng',
    SCHEDULE: 'Lịch trình',
  };
  return map[value.toUpperCase()] || value;
}

function translateMediaStatus(value: string, vi: boolean): string {
  if (!vi) return value;
  const map: Record<string, string> = {
    AVAILABLE: 'Sẵn sàng',
    LOCAL_READY: 'Đã lưu trên Robot',
    PENDING: 'Đang tải lên',
    UPLOADING: 'Đang tải lên',
    FAILED: 'Tải lên lỗi',
    IMAGE: 'Ảnh',
    SNAPSHOT: 'Ảnh chụp',
    VIDEO: 'Video',
  };
  return map[value.toUpperCase()] || value;
}

function translateRecognitionStatus(value: string, vi: boolean): string {
  if (!vi) return value;
  const map: Record<string, string> = {
    KNOWN: 'Đã nhận diện thành viên',
    UNKNOWN: 'Người lạ',
    UNVERIFIED: 'Chưa xác minh',
    NONE: 'Không có',
  };
  return map[value.toUpperCase()] || value;
}

function translateJournalKind(value: string, vi: boolean): string {
  if (!vi) return value;
  const map: Record<string, string> = {
    MISSION_CREATED: 'Tạo nhiệm vụ',
    MISSION_STARTED: 'Bắt đầu nhiệm vụ',
    MISSION_COMPLETED: 'Hoàn thành nhiệm vụ',
    MISSION_FAILED: 'Nhiệm vụ thất bại',
    MISSION_CANCELLED: 'Đã hủy nhiệm vụ',
    STEP_STARTED: 'Bắt đầu bước',
    STEP_COMPLETED: 'Hoàn thành bước',
    STEP_FAILED: 'Bước thất bại',
    STEP_DISPATCHED: 'Đã gửi lệnh bước tới Robot',
    COMMAND_ACK: 'Robot xác nhận nhận lệnh',
    STEP_RESULT: 'Kết quả từ Robot',
  };
  return map[value.toUpperCase()] || value;
}

const OUTPUT_FIELD_LABELS_VI: Record<string, string> = {
  endpoint_key: 'Điểm đến',
  zone_key: 'Khu vực',
  duration_seconds: 'Thời lượng (giây)',
  status: 'Trạng thái',
  message: 'Thông báo',
  reason: 'Lý do',
  text: 'Nội dung',
  reached: 'Đã tới nơi',
  count: 'Số lượng',
  detected: 'Phát hiện',
  temperature: 'Nhiệt độ',
  humidity: 'Độ ẩm',
  result: 'Kết quả',
  mode: 'Chế độ',
};

function parseDetails(details: string | null | undefined, vi = false) {

  if (!details) return '';

  try {

    const parsed = JSON.parse(details);

    return Object.entries(parsed).map(([key, value]) => {
      if (!vi) return `${key}: ${String(value)}`;
      const label = OUTPUT_FIELD_LABELS_VI[key] || key;
      const valStr = typeof value === 'boolean' ? (value ? 'Có' : 'Không') : String(value);
      return `${label}: ${valStr}`;
    }).join(' · ');

  } catch {

    return details;

  }

}

const LIST_CACHE_TTL_MS = 30_000;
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
const historyPrefetchInFlight = new Map<number, Promise<void>>();
const eventsPrefetchInFlight = new Map<number, Promise<void>>();

if (typeof window !== 'undefined') {
  window.addEventListener('hsmibot:session-expired', () => {
    missionPageCache.clear();
    missionDetailCache.clear();
    eventPageCache.clear();
    historyPrefetchInFlight.clear();
    eventsPrefetchInFlight.clear();
  });
}

async function prefetchMissionHistoryFirstPage(houseId: number): Promise<void> {
  if (!houseId) return;
  const key = `${houseId}_history_0_____`;
  const missionsKey = `${houseId}_missions_0_____`;
  const existing =
    missionPageCache.get(key) ??
    getCachedMissionFirstPage(key) ??
    missionPageCache.get(missionsKey) ??
    getCachedMissionFirstPage(missionsKey);
  if (existing && Date.now() - existing.fetchedAt < LIST_CACHE_TTL_MS) {
    missionPageCache.set(key, existing);
    setCachedMissionFirstPage(key, existing);
    void prefetchTopMissionExecutions(existing.data.content || []);
    return;
  }

  const inflight = historyPrefetchInFlight.get(houseId);
  if (inflight) return inflight;

  const task = missionApi
    .list(houseId, { page: 0, size: PAGE_SIZE })
    .then((data) => {
      const entry = { data, fetchedAt: Date.now() };
      missionPageCache.set(key, entry);
      missionPageCache.set(missionsKey, entry);
      setCachedMissionFirstPage(key, entry);
      setCachedMissionFirstPage(missionsKey, entry);
      void prefetchTopMissionExecutions(data.content || []);
    })
    .catch(() => undefined)
    .finally(() => {
      if (historyPrefetchInFlight.get(houseId) === task) {
        historyPrefetchInFlight.delete(houseId);
      }
    });

  historyPrefetchInFlight.set(houseId, task);
  return task;
}

async function prefetchMissionEventsFirstPage(houseId: number): Promise<void> {
  if (!houseId) return;
  const key = `${houseId}_0__`;
  if (eventPageCache.has(key)) return;

  const inflight = eventsPrefetchInFlight.get(houseId);
  if (inflight) return inflight;

  const task = missionApi
    .listEvents(houseId, 0, 30)
    .then((data) => {
      eventPageCache.set(key, data);
    })
    .catch(() => undefined)
    .finally(() => {
      if (eventsPrefetchInFlight.get(houseId) === task) {
        eventsPrefetchInFlight.delete(houseId);
      }
    });

  eventsPrefetchInFlight.set(houseId, task);
  return task;
}

const MissionMissionsView: React.FC<MissionCoordinationViewProps> = ({ lang, selectedHouse, activeSection, onSectionChange, subNav }) => {

  const vi = lang === 'vi';

  const houseId = selectedHouse?.house.houseId;

  const isOwner = selectedHouse?.membership.role === 'OWNER';

  const [showCreate, setShowCreate] = useState(false);

  const houseMaps = useHouseMaps(houseId ?? null, !!houseId && showCreate);

  const { toasts, dismiss, setNotice } = useNotice();

  const initialCacheKey = houseId ? `${houseId}_${activeSection}_0_____` : '';
  const cachedPage = initialCacheKey
    ? (missionPageCache.get(initialCacheKey)?.data ?? getCachedMissionFirstPage(initialCacheKey)?.data)
    : undefined;
  const initialEventKey = houseId ? `${houseId}_0__` : '';
  const cachedEventPage = initialEventKey ? eventPageCache.get(initialEventKey) : undefined;

  const copy = {

    title: vi ? 'Điều phối nhiệm vụ' : 'Mission coordination',

    subtitle: activeSection === 'history'

      ? (vi ? 'Tra cứu kết quả thực hiện, phân tích nhật ký lỗi và theo dõi các sự kiện của các nhiệm vụ đã kết thúc.' : 'Audit completed mission records, review error logs, and analyze terminal outcomes.')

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

    search: vi ? 'Tìm nhiệm vụ…' : 'Search missions…',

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

    eventType: vi ? 'Tìm sự kiện...' : 'Search events...',

    eventTitle: vi ? 'Sự kiện' : 'Event',

    time: vi ? 'Thời điểm' : 'Time',

    location: vi ? 'Vị trí' : 'Location',

    selectMission: vi ? 'Chọn một nhiệm vụ từ bảng để xem lộ trình bước, lịch sử trạng thái và nhật ký.' : 'Select a mission to review steps, status changes, and execution records.',

    selectedHome: vi ? 'Ngôi nhà' : 'Home',

    newTitle: vi ? 'Khởi tạo nhiệm vụ mới' : 'Create a mission',

    newDescription: vi ? 'Nhiệm vụ mới sẽ vào danh sách chờ và có thể bấm Bắt đầu ngay.' : 'The mission will enter the waiting list and can be started right away.',

    name: vi ? 'Tên nhiệm vụ' : 'Mission name',

    robotId: vi ? 'Robot thực hiện' : 'Assigned robot',

    robotIdHint: vi ? 'Nhập ID của robot đang hoạt động trong ngôi nhà này.' : 'Enter a robot ID assigned to this home.',

    binding: vi ? 'Quy trình' : 'Workflow',

    chooseBinding: vi ? '— Chọn quy trình đang bật —' : '— Select an enabled workflow —',

    bindingHint: vi ? 'Nhiệm vụ lưu lại cấu hình hiện tại của quy trình này lúc tạo.' : 'The mission keeps the current setup of this workflow when created.',

    noBindings: vi ? 'Chưa có quy trình nào đang bật. Vui lòng bật một quy trình trước.' : 'No enabled workflow yet. Activate one first.',

    priorityHint: vi ? 'Từ 0 (thấp) đến 100 (khẩn cấp)' : 'Priority (0–100)',

    required: vi ? 'Vui lòng nhập tên nhiệm vụ và chọn quy trình đang bật.' : 'Enter a mission name and select an enabled workflow.',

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
      invalidateCachedMissionPages(targetHouseId);
    }
    if (targetMissionId) {
      missionDetailCache.delete(targetMissionId);
      invalidateCachedMissionExecution(targetMissionId);
    }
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
        if (detail?.missionId) {
          missionDetailCache.delete(detail.missionId);
          invalidateCachedMissionExecution(detail.missionId);
        }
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

  const missionPrefetchInFlightRef = useRef<Set<string>>(new Set());
  const eventPrefetchInFlightRef = useRef<Set<string>>(new Set());

  const prefetchMissionPage = useCallback((targetPage: number) => {
    if (!houseId || activeSection === 'events' || activeSection === 'test' || targetPage < 0) return;
    if (fromDate && toDate && fromDate > toDate) return;
    const targetKey = `${houseId}_${activeSection}_${targetPage}_${statusFilter}_${historyClientStatus}_${query}_${fromDate}_${toDate}`;
    const existing = missionPageCache.get(targetKey);
    if (existing && Date.now() - existing.fetchedAt < LIST_CACHE_TTL_MS) return;
    if (missionPrefetchInFlightRef.current.has(targetKey)) return;
    missionPrefetchInFlightRef.current.add(targetKey);

    const effectiveStatus = activeSection === 'missions'
      ? (statusFilter || undefined)
      : (historyClientStatus || undefined);
    const trimmedQuery = query.trim();
    const isNumericIdSearch = /^\d+$/.test(trimmedQuery.replace(/^#/, ''));
    void missionApi.list(houseId, {
      page: targetPage,
      size: PAGE_SIZE,
      status: effectiveStatus,
      search: !isNumericIdSearch && trimmedQuery ? trimmedQuery : undefined,
      from: toUtcStartIso(fromDate),
      to: toUtcExclusiveEndIso(toDate),
    }).then((prefetched) => {
      missionPageCache.set(targetKey, { data: prefetched, fetchedAt: Date.now() });
    }).catch(() => {
      // Background prefetch failures are intentionally ignored.
    }).finally(() => {
      missionPrefetchInFlightRef.current.delete(targetKey);
    });
  }, [houseId, activeSection, statusFilter, historyClientStatus, query, fromDate, toDate]);

  const prefetchEventPage = useCallback((targetPage: number) => {
    if (!houseId || activeSection !== 'events' || targetPage < 0) return;
    const targetKey = `${houseId}_${targetPage}_${eventTypeFilter.trim()}_${eventSeverityFilter}`;
    if (eventPageCache.has(targetKey) || eventPrefetchInFlightRef.current.has(targetKey)) return;
    eventPrefetchInFlightRef.current.add(targetKey);
    void missionApi.listEvents(houseId, targetPage, 30, eventTypeFilter.trim() || undefined, eventSeverityFilter || undefined)
      .then((prefetched) => {
        eventPageCache.set(targetKey, prefetched);
      })
      .catch(() => {
        // Background prefetch failures are intentionally ignored.
      })
      .finally(() => {
        eventPrefetchInFlightRef.current.delete(targetKey);
      });
  }, [houseId, activeSection, eventTypeFilter, eventSeverityFilter]);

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
    const cached = missionPageCache.get(cacheKey) ?? getCachedMissionFirstPage(cacheKey);
    if (cached) {
      missionPageCache.set(cacheKey, cached);
      setMissionPage(cached.data);
      setLoading(false);
      void prefetchTopMissionExecutions(cached.data.content || []);
      if (!isForced && Date.now() - cached.fetchedAt < LIST_CACHE_TTL_MS) {
        if ((cached.data.totalPages ?? 0) > page + 1) prefetchMissionPage(page + 1);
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
      const entry = { data: result, fetchedAt: Date.now() };
      missionPageCache.set(cacheKey, entry);
      if (cacheKey === `${houseId}_missions_0_____` || cacheKey === `${houseId}_history_0_____`) {
        const missionsFirstKey = `${houseId}_missions_0_____`;
        const historyFirstKey = `${houseId}_history_0_____`;
        missionPageCache.set(missionsFirstKey, entry);
        missionPageCache.set(historyFirstKey, entry);
        setCachedMissionFirstPage(missionsFirstKey, entry);
        setCachedMissionFirstPage(historyFirstKey, entry);
      }
      for (const m of result.content || []) {
        const prev = missionDetailCache.get(m.id);
        if (prev && prev.mission.status !== m.status) {
          missionDetailCache.delete(m.id);
          invalidateCachedMissionExecution(m.id);
        }
      }
      void prefetchTopMissionExecutions(result.content || []);
      if ((result.totalPages ?? 0) > page + 1) {
        prefetchMissionPage(page + 1);
      }
    }).catch((cause: unknown) => {
      if (current && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : copy.loadError);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; controller.abort(); };
  }, [houseId, activeSection, page, statusFilter, historyClientStatus, query, fromDate, toDate, vi, reloadToken, copy.loadError, prefetchMissionPage]);

  useEffect(() => {
    if (!houseId || activeSection !== 'events') return;
    let current = true;
    const controller = new AbortController();
    const cacheKey = `${houseId}_${eventListPage}_${eventTypeFilter.trim()}_${eventSeverityFilter}`;
    if (eventPageCache.has(cacheKey)) {
      const cachedEvents = eventPageCache.get(cacheKey)!;
      setEventPage(cachedEvents);
      setLoading(false);
      if ((cachedEvents.totalPages ?? 0) > eventListPage + 1) prefetchEventPage(eventListPage + 1);
    } else {
      setLoading(true);
    }
    setError('');
    missionApi.listEvents(houseId, eventListPage, 30, eventTypeFilter.trim() || undefined, eventSeverityFilter || undefined, undefined, controller.signal)
      .then((result) => {
        if (current) {
          setEventPage(result);
          eventPageCache.set(cacheKey, result);
          if ((result.totalPages ?? 0) > eventListPage + 1) prefetchEventPage(eventListPage + 1);
        }
      })
      .catch((cause: unknown) => { if (current && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : copy.loadError); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; controller.abort(); };
  }, [houseId, activeSection, eventListPage, eventTypeFilter, eventSeverityFilter, reloadToken, copy.loadError, prefetchEventPage]);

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
    const sharedExec = getCachedMissionExecution(selectedMissionId);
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
    } else if (sharedExec && rowMission) {
      const nextStatusHistory = buildMissionStatusHistory(rowMission);
      const nextExecHistory = buildMissionExecutionHistory(rowMission.id, sharedExec.execution);
      setSelectedMission(rowMission);
      setStatusHistory(nextStatusHistory);
      setExecution(sharedExec.execution);
      setExecutionHistory(nextExecHistory);
      setDetailLoading(false);
      setExecutionLoading(false);
      missionDetailCache.set(rowMission.id, {
        mission: rowMission,
        execution: sharedExec.execution,
        statusHistory: nextStatusHistory,
        executionHistory: nextExecHistory,
        fetchedAt: sharedExec.fetchedAt,
      });
      if (!isForced && (terminalStatuses.has(rowMission.status) || Date.now() - sharedExec.fetchedAt < DETAIL_CACHE_TTL_MS)) {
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
      !isForced
        ? prefetchMissionExecution(selectedMissionId, (cached?.mission ?? rowMission)?.status)
        : missionApi.execution(selectedMissionId, controller.signal, false),
    ]).then(([missionResult, executionResult]) => {
      if (!current || controller.signal.aborted) return;
      const resolvedMission = missionResult.status === 'fulfilled' ? missionResult.value : (cached?.mission ?? rowMission);
      const resolvedExec = executionResult.status === 'fulfilled'
        ? (executionResult.value ?? cached?.execution ?? sharedExec?.execution ?? null)
        : (cached?.execution ?? sharedExec?.execution ?? null);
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
        if (resolvedExec) {
          setCachedMissionExecution(resolvedMission.id, resolvedExec, resolvedMission.status);
        }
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
          missionApi.execution(selectedMissionId, undefined, false),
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
          if (currentExecution) {
            setExecutionHistory(nextExecHistory);
            setCachedMissionExecution(mission.id, currentExecution, mission.status);
          }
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

        { key: 'RECONCILING', vi: 'Đang xác minh kết quả', en: 'Reconciling' },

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
                <Compass className="h-4 w-4" /> {vi ? 'Đi nhanh tới các điểm' : 'Quick multi-point trip'}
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

          <React.Suspense fallback={<ShimmerBlock className="h-96 rounded-2xl" />}>
            <SimulationWorkspacePanel houseId={houseId} lang={lang} isOwner={isOwner} />
          </React.Suspense>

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

            onPrefetchPage={prefetchEventPage}

            vi={vi}

            copy={copy}

            onRetry={refresh}

          />

        ) : (

          <>

            {/* KPI CARDS CHO NHIỆM VỤ & LỊCH SỬ */}

            {loading && (!missionPage || missionPage.number !== page) ? (

              <KpiCardsSkeleton

                count={4}

                colsClass="mb-5 grid grid-cols-2 gap-3.5 sm:grid-cols-4"

                ariaLabel={copy.loading}

              />

            ) : (

            <div className="mb-5 grid grid-cols-2 gap-3.5 sm:grid-cols-4">

              {activeSection === 'history' ? (

                <>

                  <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">

                    <p className="text-[11px] font-semibold text-slate-500">{vi ? 'Tổng lượt đã kết thúc' : 'Total Executed'}</p>

                    <p className="mt-1.5 text-2xl font-bold text-slate-900">{kpiStats.total}</p>

                    <p className="mt-0.5 text-[10px] text-slate-400">{vi ? 'Đã lưu trong nhật ký lịch sử' : 'Archived in history audit'}</p>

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

            )}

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

                ) : loading && (!missionPage || missionPage.number !== page) ? (

                  <MissionTableSkeleton rows={5} ariaLabel={copy.loading} />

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

                          const actorLabel = formatMissionActor(mission, vi);

                          const isSelected = selectedMissionId === mission.id;

                          return (

                            <tr
                              key={mission.id}
                              tabIndex={0}
                              onMouseEnter={() => { void prefetchMissionExecution(mission.id, mission.status); }}
                              onFocus={() => { void prefetchMissionExecution(mission.id, mission.status); }}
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

                                      {actorLabel && (
                                        <>
                                          <span>·</span>
                                          <span className="truncate font-medium text-slate-700">{actorLabel}</span>
                                        </>
                                      )}

                                    </div>

                                  </div>

                                </div>

                              </td>

                              <td className="px-4 py-3.5">

                                <StatusBadge status={mission.executionPhase ?? mission.status} vi={vi} />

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

                <PaginationBar page={page} totalPages={missionPage?.totalPages ?? 0} onPageChange={setPage} onPrefetchPage={prefetchMissionPage} vi={vi} className="border-t border-slate-100 px-4 py-3 sm:px-5" />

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
  const houseId = props.selectedHouse?.house.houseId;

  useEffect(() => {
    if (!houseId) return;
    const wave1 = window.setTimeout(() => {
      if (activeSection !== 'workflows') {
        void prefetchWorkflowDefinitions(houseId);
      }
      if (activeSection !== 'schedules') {
        void prefetchWorkflowSchedules(houseId);
      }
    }, 350);
    const wave2 = window.setTimeout(() => {
      if (activeSection !== 'missions') {
        void prefetchHouseMissionsData(houseId);
      }
      if (activeSection !== 'history') {
        void prefetchMissionHistoryFirstPage(houseId);
      }
      if (activeSection !== 'events') {
        void prefetchMissionEventsFirstPage(houseId);
      }
    }, 700);
    return () => {
      window.clearTimeout(wave1);
      window.clearTimeout(wave2);
    };
  }, [houseId, activeSection]);

  const subNavTabs = (
    <div className="flex flex-wrap items-center bg-slate-100 p-1.5 rounded-2xl border border-slate-200 shadow-inner">
      <button
        type="button"
        onClick={() => onSectionChange?.('missions')}
        onMouseEnter={() => {
          if (!houseId) return;
          void prefetchHouseMissionsData(houseId);
          void prefetchMissionHistoryFirstPage(houseId);
        }}
        onFocus={() => {
          if (!houseId) return;
          void prefetchHouseMissionsData(houseId);
          void prefetchMissionHistoryFirstPage(houseId);
        }}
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
        onMouseEnter={() => { if (houseId) void prefetchWorkflowDefinitions(houseId); }}
        onFocus={() => { if (houseId) void prefetchWorkflowDefinitions(houseId); }}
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
        onMouseEnter={() => { if (houseId) void prefetchWorkflowSchedules(houseId); }}
        onFocus={() => { if (houseId) void prefetchWorkflowSchedules(houseId); }}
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
        onMouseEnter={() => { void preloadSimulationWorkspaceChunk(); }}
        onFocus={() => { void preloadSimulationWorkspaceChunk(); }}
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

  return (
    <div className="flex flex-col min-h-full">
      <div className="flex-1">
        {props.activeSection === 'workflows' && (
          <WorkflowDefinitionsPanel
            lang={props.lang}
            houseId={props.selectedHouse?.house.houseId}
            isOwner={props.selectedHouse?.membership.role === 'OWNER'}
            subNav={subNavTabs}
          />
        )}
        {props.activeSection === 'schedules' && (
          <WorkflowSchedulesPanel
            lang={props.lang}
            houseId={props.selectedHouse?.house.houseId}
            isOwner={props.selectedHouse?.membership.role === 'OWNER'}
            subNav={subNavTabs}
          />
        )}
        {props.activeSection !== 'workflows' && props.activeSection !== 'schedules' && (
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

function EventsPanel({ page, loading, error, eventTypeFilter, setEventTypeFilter, eventSeverityFilter, setEventSeverityFilter, setPage, onPrefetchPage, vi, copy, onRetry }: {

  page: MissionPage<MissionEventView> | null;

  loading: boolean;

  error: string;

  eventTypeFilter: string;

  setEventTypeFilter: (value: string) => void;

  eventSeverityFilter: string;

  setEventSeverityFilter: (value: string) => void;

  setPage: (page: number) => void;

  onPrefetchPage?: (page: number) => void;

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

        [eventId]: { loading: false, items: [], error: e instanceof Error ? e.message : 'Không tải được ảnh hoặc video.' }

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

        <MissionTableSkeleton rows={4} ariaLabel={copy.loading} />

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

                      <h3 className="truncate text-sm font-bold text-slate-800">{event.title || translateEventType(event.eventType, vi)}</h3>

                      {!vi && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                          {event.eventType}
                        </span>
                      )}

                      {vi && event.title && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {translateEventType(event.eventType, true)}
                        </span>
                      )}

                      {event.severity && (

                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${sevStyle}`}>

                          {translateSeverity(event.severity, vi)}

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

                          {vi ? 'Nguồn' : 'Source'}: {translateSource(event.source, vi)}

                        </span>

                      )}

                      <button

                        type="button"

                        onClick={() => void loadEventMedia(event.id)}

                        className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200 hover:bg-sky-100"

                      >

                        <Camera className="h-3 w-3" />

                        {mediaState?.loading ? (vi ? 'Đang tải…' : 'Loading…') : (vi ? 'Xem ảnh/video' : 'View Media')}

                      </button>

                    </div>

                    {mediaState && !mediaState.loading && (

                      <div className="mt-3 space-y-2">

                        {mediaState.error ? (

                          <p className="text-xs text-rose-600">{mediaState.error}</p>

                        ) : mediaState.items.length === 0 ? (

                          <p className="text-[11px] text-slate-400">{vi ? 'Sự kiện này không có ảnh hoặc video đính kèm.' : 'No media attached to this event.'}</p>

                        ) : (

                          <div className="grid gap-2.5 sm:grid-cols-2">

                            {mediaState.items.map((m) => (

                              <div key={m.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">

                                <div className="mb-1.5 flex items-center justify-between gap-2">

                                  <span className="truncate font-semibold text-slate-700">{m.fileName}</span>

                                  <span className={`rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-500 ring-1 ring-slate-200 ${vi ? '' : 'font-mono'}`}>

                                    {translateMediaStatus(m.uploadStatus || m.mediaType, vi)}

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

                                      : (vi ? 'Ảnh hoặc video chưa sẵn sàng.' : 'Media not available.')}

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

                  

                </div>

              </article>

            );

          })}

        </div>

      )}

      <PaginationBar page={page?.number ?? 0} totalPages={page?.totalPages ?? 0} onPageChange={setPage} onPrefetchPage={onPrefetchPage} vi={vi} className="border-t border-slate-100 px-4 py-3 sm:px-5" />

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

      setMediaError(e instanceof Error ? e.message : (vi ? 'Không tải được ảnh hoặc video.' : 'Could not load media.'));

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

          <span className="text-slate-600">{vi ? 'Độ tin cậy:' : 'Conf:'} <strong>{(Number(parsed.max_confidence) * 100).toFixed(0)}%</strong></span>

        )}

        {parsed.recognition_status && (

          <span className={vi ? 'text-[10px] text-slate-500' : 'font-mono text-[10px] text-slate-500'}>{translateRecognitionStatus(String(parsed.recognition_status), vi)}</span>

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

            {isVideo ? '🎬 Video' : (vi ? '📷 Ảnh chụp' : '📷 Snapshot')} {mediaId ? `#${mediaId}` : ''} · {translateMediaStatus(String(parsed.upload_status || 'AVAILABLE'), vi)}

          </span>

          {mediaId > 0 && (

            <button

              type="button"

              onClick={() => void handleLoadCaptureMedia(mediaId)}

              disabled={mediaLoading}

              className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50"

            >

              <Eye className="h-3 w-3" />

              {mediaLoading ? (vi ? 'Đang tải…' : 'Loading…') : (vi ? 'Xem ảnh/video' : 'Preview')}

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

    <div className={`mt-1.5 flex flex-wrap gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[10px] text-slate-600 ring-1 ring-slate-200/80 ${vi ? '' : 'font-mono'}`}>

      {Object.entries(parsed).map(([k, v]) => {
        const displayKey = vi ? (OUTPUT_FIELD_LABELS_VI[k] || k) : k;
        const displayVal = typeof v === 'boolean' && vi ? (v ? 'Có' : 'Không') : typeof v === 'object' ? (vi ? 'Đã ghi nhận dữ liệu' : JSON.stringify(v)) : String(v);
        return (
          <span key={k} className="mr-2">
            <span className="text-slate-400">{displayKey}:</span> <strong className="text-slate-800">{displayVal}</strong>
          </span>
        );
      })}

    </div>

  );

}

function MissionDetailPanel({ mission, statusHistory, execution, executionHistory, loading, executionLoading, error, vi, copy, busyAction, onAction, onClose, isHistory }: {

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

  onClose: () => void;

  isHistory?: boolean;

}) {

  const [activeTab, setActiveTab] = useState<'progress' | 'route' | 'logs'>(isHistory ? 'logs' : 'progress');

  useEffect(() => {

    setActiveTab(isHistory ? 'logs' : 'progress');

  }, [isHistory, mission?.id]);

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

        <div className="p-4">

          <MissionDetailSkeleton ariaLabel={copy.loading} />

        </div>

      ) : error && !mission ? (

        <div className="p-4 text-sm text-rose-700">{error}</div>

      ) : mission ? (

        <div className="max-h-[calc(100vh-160px)] overflow-y-auto p-4">

          {error && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{error}</p>}

          {/* STATUS & ACTION HEADER */}

          <div className="flex flex-wrap items-center justify-between gap-2">

            <StatusBadge status={mission.executionPhase ?? mission.status} vi={vi} />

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

              {missionError?.message}{!vi && missionError?.code && <span className="ml-1 font-mono text-[10px] text-rose-500">({missionError.code})</span>}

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

              {vi ? 'Chưa rõ kết quả thực tế trên Robot (đang xác minh kết quả). Không coi là thành công hay đã dừng; hãy kiểm tra Robot trực tiếp.' : 'The physical outcome on the robot is unknown (reconciling). Do not treat it as success or stopped; check the robot.'}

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

          <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100/90 p-1">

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

                    { key: 'logs' as const, vi: 'Lịch sử & Nhật ký', en: 'History' },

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

                <DetailField label={vi ? 'Người thực hiện' : 'Triggered by'} value={formatMissionActor(mission, vi) || '—'} />

                <DetailField label={copy.created} value={formatDate(mission.createdAt, vi)} />

                <DetailField label={vi ? 'Bắt đầu' : 'Started'} value={formatDate(mission.startedAt, vi)} />

                <DetailField label={vi ? 'Kết thúc' : 'Finished'} value={formatDate(mission.completedAt || mission.cancelledAt, vi)} />

                <DetailField label={vi ? 'Lượt chạy' : 'Run'} value={execution?.runId ? `#${execution.runId}` : '—'} />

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

                  <MissionStepListSkeleton rows={3} />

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

                              <span className={`rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200 ${vi ? '' : 'font-mono'}`}>

                                {stepStatusLabel(step.status, vi)}{!vi && <span className="text-slate-400"> · {step.status}</span>}

                              </span>

                            </div>

                            {!vi && (
                              <div className="mt-0.5 flex flex-wrap gap-2 font-mono text-[10px] text-slate-400">

                                <span>{step.type}</span>

                                <span>·</span>

                                <span>{step.action}</span>

                              </div>
                            )}

                            <StepOutputPreview action={step.action} outputData={step.outputData} vi={vi} />

                            {(() => {
                              const stepError = describeError(step.errorMessage, vi);
                              return stepError && <p className="mt-1 text-[11px] text-rose-600">{stepError.message}</p>;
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

                  title: item.fromStatus
                    ? `${vi ? (statusLabels[item.fromStatus]?.vi || item.fromStatus) : item.fromStatus} → ${vi ? (statusLabels[item.toStatus]?.vi || item.toStatus) : item.toStatus}`
                    : (vi ? (statusLabels[item.toStatus]?.vi || item.toStatus) : item.toStatus),

                  detail: item.reason || (item.source ? translateSource(item.source, vi) : ''),

                  time: item.occurredAt,

                }))}

              />

              <Timeline

                title={copy.executionLog}

                empty={vi ? 'Chưa có nhật ký thực thi.' : 'No execution journal entries.'}

                vi={vi}

                items={executionHistory.map((item) => ({

                  id: item.id,

                  title: translateJournalKind(item.kind, vi),

                  detail: parseDetails(item.details, vi),

                  time: item.occurredAt,

                }))}

              />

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
              <p className="text-[11px] text-sky-700 mt-1">{vi ? `Bản đồ của quy trình: ${mapName} (Bản đồ chính)` : `Workflow map: ${mapName} (Active Map)`}</p>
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

