import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarClock, Clock, Play, Pause, Plus, RefreshCw, Search,
  CheckCircle2, AlertCircle, Trash2, Pencil, History,
  Layers, ArrowRight, ShieldCheck, X, LoaderCircle, Sparkles, Filter,
  Check, ChevronRight, AlertTriangle
} from 'lucide-react';
import { Language } from '../../../types';
import { describeError } from '../../../services/apiErrors';
import { parseBackendDate } from '../../../utils/dateTime';
import { KpiCardsSkeleton, ScheduleGridSkeleton, ScheduleHistorySkeleton, ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import { PaginationBar } from '../../../components/ui/PaginationBar';
import {
  scheduleApi, ScheduleApiError, ScheduleView, ScheduleWrite, ScheduleExecution, ScheduleDurationEstimate,
  workflowApi, WorkflowDefinition,
  missionApi, HouseRobotSummary
} from '../../../services';

interface WorkflowSchedulesPanelProps {
  lang: Language;
  houseId?: number;
  isOwner?: boolean;
  subNav?: React.ReactNode;
}

type Notice = { ok: boolean; text: string };

const CRON_PRESETS = [
  { labelVI: 'Mỗi ngày lúc 07:00 sáng', labelEN: 'Daily at 07:00 AM', expr: '0 0 7 * * *' },
  { labelVI: 'Mỗi ngày lúc 12:00 trưa', labelEN: 'Daily at 12:00 PM', expr: '0 0 12 * * *' },
  { labelVI: 'Mỗi ngày lúc 22:00 tối (Ban đêm)', labelEN: 'Daily at 10:00 PM', expr: '0 0 22 * * *' },
  { labelVI: 'Mỗi 2 giờ một lần', labelEN: 'Every 2 hours', expr: '0 0 */2 * * *' },
  { labelVI: 'Mỗi 4 giờ một lần', labelEN: 'Every 4 hours', expr: '0 0 */4 * * *' },
];

function formatDateTime(value: string | null | undefined, vi: boolean, timeZone?: string) {
  if (!value) return '—';
  const date = parseBackendDate(value);
  if (!date || Number.isNaN(date.getTime())) return value ?? '—';
  return new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-US', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: timeZone ? '2-digit' : undefined, timeZone,
  }).format(date);
}

const WEEKDAYS = [
  { id: 'MON', vi: 'T2', en: 'Mon' },
  { id: 'TUE', vi: 'T3', en: 'Tue' },
  { id: 'WED', vi: 'T4', en: 'Wed' },
  { id: 'THU', vi: 'T5', en: 'Thu' },
  { id: 'FRI', vi: 'T6', en: 'Fri' },
  { id: 'SAT', vi: 'T7', en: 'Sat' },
  { id: 'SUN', vi: 'CN', en: 'Sun' },
] as const;

type RepeatMode = 'DAILY' | 'WEEKLY' | 'INTERVAL' | 'RAW';

function parsePatrolCron(expr: string | null | undefined): { mode: 'DAILY' | 'WEEKLY'; times: string[]; days: string[] } | null {
  if (!expr) return null;
  const match = expr.trim().match(/^0 (\d{1,2}) ((?:\d{1,2})(?:,\d{1,2})*) \* \* (\*|[A-Z]{3}(?:,[A-Z]{3})*)$/);
  if (!match) return null;
  const minute = Number(match[1]);
  const hours = match[2].split(',').map(Number);
  if (minute > 59 || hours.some(hour => hour > 23)) return null;
  const times = [...new Set(hours)].sort((a, b) => a - b).map(hour => `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
  if (match[3] === '*') return { mode: 'DAILY', times, days: [] };
  const days = match[3].split(',');
  if (days.some(day => !WEEKDAYS.some(item => item.id === day))) return null;
  return { mode: 'WEEKLY', times, days };
}

function buildPatrolCron(mode: 'DAILY' | 'WEEKLY', times: string[], days: string[]): string | null {
  if (times.length === 0 || times.some(time => !/^\d{2}:\d{2}$/.test(time))) return null;
  const minutes = new Set(times.map(time => time.slice(3)));
  if (minutes.size !== 1) return null;
  const minute = String(Number([...minutes][0]));
  const hours = [...new Set(times.map(time => String(Number(time.slice(0, 2)))))].sort((a, b) => Number(a) - Number(b));
  if (hours.some(hour => Number(hour) > 23)) return null;
  if (mode === 'WEEKLY' && days.length === 0) return null;
  const ordered = WEEKDAYS.map(day => day.id).filter(id => days.includes(id));
  const dow = mode === 'DAILY' || ordered.length === 7 ? '*' : ordered.join(',');
  return `0 ${minute} ${hours.join(',')} * * ${dow}`;
}

function toScheduleLocal(value: string | null | undefined, timeZone: string): string | undefined {
  const date = parseBackendDate(value);
  if (!date) return undefined;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const { year, month, day, hour, minute, second } = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${year}-${month}-${day}T${hour}:${minute}:${second}`;
}

function skipReason(reason: string, vi: boolean): string {
  const labels: Record<string, [string, string]> = {
    ROBOT_OFFLINE: ['Robot ngoại tuyến', 'Robot offline'],
    ROBOT_BUSY: ['Robot đang bận', 'Robot busy'],
    ROBOT_ERROR: ['Robot gặp lỗi', 'Robot error'],
    ROBOT_STATUS_UNKNOWN: ['Chưa rõ trạng thái Robot', 'Robot status unknown'],
    ROBOT_MODE_MAPPING: ['Robot đang lập bản đồ hoặc chuyển chế độ', 'Robot is mapping or changing modes'],
    MISFIRE_WINDOW_EXPIRED: ['Đã quá giờ chạy', 'Run window expired'],
    ROBOT_BUSY_DELAY_EXPIRED: ['Robot vẫn bận khi hết thời gian chờ', 'Robot was still busy when the wait ended'],
    SCHEDULE_PAUSED: ['Lịch đã tạm dừng trong lúc chờ', 'Schedule was paused while waiting'],
    SCHEDULE_UPDATED: ['Lịch đã được đổi trong lúc chờ', 'Schedule changed while waiting'],
  };
  return labels[reason]?.[vi ? 0 : 1] ?? reason;
}

function durationLabel(seconds: number, vi: boolean): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return [minutes ? `${minutes} ${vi ? 'phút' : 'min'}` : '',
    remainder || !minutes ? `${remainder} ${vi ? 'giây' : 'sec'}` : ''].filter(Boolean).join(' ');
}

function scheduleError(error: unknown, vi: boolean, timeZone: string, fallback: string): string {
  if (!(error instanceof ScheduleApiError) || error.code !== 'SCHEDULE_CONFLICT') {
    return error instanceof Error ? error.message : fallback;
  }
  const { sameSchedule, minimumGapSeconds, conflictingScheduleName, conflictingAt, suggestedStartAt } = error.details;
  if (sameSchedule === 'true') {
    const gap = durationLabel(Number(minimumGapSeconds), vi);
    return vi ? `Hai lượt của lịch này quá gần. Hãy đặt cách nhau ít nhất ${gap}.`
      : `Two runs of this schedule are too close. Set them at least ${gap} apart.`;
  }
  if (!suggestedStartAt) return error.message;
  const filledAt = formatDateTime(conflictingAt, vi, timeZone);
  const availableAt = formatDateTime(suggestedStartAt, vi, timeZone);
  return vi
    ? `Trùng với “${conflictingScheduleName}” lúc ${filledAt}. Có thể đặt lượt này từ ${availableAt}.`
    : `Overlaps “${conflictingScheduleName}” at ${filledAt}. Try scheduling this run from ${availableAt}.`;
}

function humanizeCron(expr: string | null | undefined, vi: boolean): string {
  if (!expr) return '—';
  const parsed = parsePatrolCron(expr);
  if (parsed) {
    const clock = parsed.times.join(', ');
    if (parsed.mode === 'DAILY') return vi ? `Mỗi ngày lúc ${clock}` : `Daily at ${clock}`;
    const days = parsed.days.map(id => WEEKDAYS.find(day => day.id === id)?.[vi ? 'vi' : 'en'] || id).join(', ');
    return vi ? `${days} lúc ${clock}` : `${days} at ${clock}`;
  }
  const preset = CRON_PRESETS.find(p => p.expr === expr.trim());
  if (preset) return vi ? preset.labelVI : preset.labelEN;
  return expr;
}

const SCHEDULE_PAGE_SIZE = 9;
const SCHEDULE_HISTORY_PAGE_SIZE = 10;

interface ScheduleStats {
  total: number;
  active: number;
  paused: number;
}

interface ScheduleMemoryCache {
  schedules: ScheduleView[];
  totalPages: number;
  totalElements: number;
  stats: ScheduleStats;
  workflows: WorkflowDefinition[];
  robots: HouseRobotSummary[];
  fetchedAt?: number;
}
const scheduleMemoryCache = new Map<string, ScheduleMemoryCache>();
const schedulePanelPrefetchInFlight = new Map<number, Promise<void>>();

if (typeof window !== 'undefined') {
  window.addEventListener('hsmibot:session-expired', () => {
    scheduleMemoryCache.clear();
    schedulePanelPrefetchInFlight.clear();
  });
}

export async function prefetchWorkflowSchedules(houseId: number): Promise<void> {
  if (!houseId) return;
  const baseKey = `${houseId}_0_ALL_`;
  const existing = scheduleMemoryCache.get(baseKey);
  if (existing?.fetchedAt && Date.now() - existing.fetchedAt < 45_000) return;

  const inflight = schedulePanelPrefetchInFlight.get(houseId);
  if (inflight) return inflight;

  const task = Promise.all([
    scheduleApi.list(houseId, 0, SCHEDULE_PAGE_SIZE, 'createdAt,desc', { status: 'ALL', search: '' }),
    workflowApi.list(houseId, 0, 100, 'ACTIVE').catch(() => ({ items: [], content: [] })),
    missionApi.listRobots(houseId).catch(() => []),
  ])
    .then(async ([schedPage, wfPage, robotList]) => {
      const nextS = schedPage.content || [];
      const nextTotalPages = Math.max(0, schedPage.totalPages || 0);
      const nextTotalElements = schedPage.totalElements ?? nextS.length;

      let nextStats: ScheduleStats;
      if (nextTotalPages <= 1) {
        nextStats = {
          total: nextTotalElements,
          active: nextS.filter(s => s.status === 'ACTIVE').length,
          paused: nextS.filter(s => s.status === 'PAUSED').length,
        };
      } else {
        const [activeMeta, pausedMeta] = await Promise.all([
          scheduleApi.list(houseId, 0, 1, 'createdAt,desc', { status: 'ACTIVE' }).catch(() => null),
          scheduleApi.list(houseId, 0, 1, 'createdAt,desc', { status: 'PAUSED' }).catch(() => null),
        ]);
        nextStats = {
          total: nextTotalElements,
          active: activeMeta?.totalElements ?? 0,
          paused: pausedMeta?.totalElements ?? 0,
        };
      }

      const nextW = wfPage.items || wfPage.content || [];
      const nextR = robotList || [];
      scheduleMemoryCache.set(baseKey, {
        schedules: nextS,
        totalPages: nextTotalPages,
        totalElements: nextTotalElements,
        stats: nextStats,
        workflows: nextW,
        robots: nextR,
        fetchedAt: Date.now(),
      });
    })
    .catch(() => undefined)
    .finally(() => {
      if (schedulePanelPrefetchInFlight.get(houseId) === task) {
        schedulePanelPrefetchInFlight.delete(houseId);
      }
    });

  schedulePanelPrefetchInFlight.set(houseId, task);
  return task;
}

export const WorkflowSchedulesPanel: React.FC<WorkflowSchedulesPanelProps> = ({
  lang,
  houseId,
  isOwner = true,
  subNav,
}) => {
  const vi = lang === 'vi';
  const [schedulePage, setSchedulePage] = useState(0);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL');
  const cacheKey = houseId ? `${houseId}_${schedulePage}_${statusFilter}_${query.trim()}` : '';
  const cached = cacheKey ? scheduleMemoryCache.get(cacheKey) : undefined;

  // Data states
  const [schedules, setSchedules] = useState<ScheduleView[]>(() => cached?.schedules || []);
  const [scheduleTotalPages, setScheduleTotalPages] = useState(() => cached?.totalPages ?? 0);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(() => Boolean(cached));
  const [stats, setStats] = useState<ScheduleStats>(() => cached?.stats ?? { total: 0, active: 0, paused: 0 });
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>(() => cached?.workflows || []);
  const [robots, setRobots] = useState<HouseRobotSummary[]>(() => cached?.robots || []);
  const [loading, setLoading] = useState(() => !cached);
  const [notice, setNotice] = useState<Notice | null>(null);

  // Busy keys
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingSchedule, setEditingSchedule] = useState<ScheduleView | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<{ key: string; value: ScheduleDurationEstimate | null } | null>(null);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('DAILY');
  const [times, setTimes] = useState<string[]>(['08:00']);
  const [weekdays, setWeekdays] = useState<string[]>(['MON', 'WED', 'FRI']);
  const [timeDraft, setTimeDraft] = useState('08:00');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [formData, setFormData] = useState<ScheduleWrite>({
    name: '',
    description: '',
    workflowId: 0,
    robotSelection: 'FIXED',
    robotId: null,
    scheduleType: 'CRON',
    cronExpression: '0 0 7 * * *',
    repeatInterval: 3600,
    timezone: 'Asia/Ho_Chi_Minh',
    misfirePolicy: 'SKIP',
    maxRetries: 3,
    busyDelaySeconds: 0,
    enabled: true,
  });

  const selectedRobotId = formData.robotId ?? (robots.length === 1 ? robots[0].robotId : undefined);
  const estimateKey = modalMode && houseId && formData.workflowId && selectedRobotId
    ? `${houseId}:${formData.workflowId}:${selectedRobotId}` : null;
  useEffect(() => {
    if (!estimateKey || !houseId || !selectedRobotId) return;
    const controller = new AbortController();
    scheduleApi.estimate(houseId, formData.workflowId, selectedRobotId, controller.signal)
      .then(value => {
        if (!controller.signal.aborted) setEstimate({ key: estimateKey, value });
      })
      .catch(() => {
        if (!controller.signal.aborted) setEstimate({ key: estimateKey, value: null });
      });
    return () => controller.abort();
  }, [estimateKey, houseId, formData.workflowId, selectedRobotId]);

  // History modal state (initial 10 -> 1-time Show more button -> Facebook-style infinite scroll)
  const [historySchedule, setHistorySchedule] = useState<ScheduleView | null>(null);
  const [historyItems, setHistoryItems] = useState<ScheduleExecution[]>([]);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [historyAutoScrollEnabled, setHistoryAutoScrollEnabled] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false);
  const loadingMoreHistoryRef = useRef(false);
  const activeHistoryScheduleIdRef = useRef<number | null>(null);

  // Delete confirmation
  const [deletingSchedule, setDeletingSchedule] = useState<ScheduleView | null>(null);

  const showToast = useCallback((ok: boolean, text: string) => {
    setNotice({ ok, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  // Reset to page 0 whenever house switches
  useEffect(() => {
    setSchedulePage(0);
  }, [houseId]);

  const schedulePrefetchInFlightRef = useRef<Set<string>>(new Set());

  const prefetchSchedulePage = useCallback((
    targetPage: number,
    sharedMeta?: { stats: ScheduleStats; workflows: WorkflowDefinition[]; robots: HouseRobotSummary[] },
  ) => {
    if (!houseId || targetPage < 0) return;
    const trimmedQuery = query.trim();
    const targetKey = `${houseId}_${targetPage}_${statusFilter}_${trimmedQuery}`;
    if (scheduleMemoryCache.has(targetKey) || schedulePrefetchInFlightRef.current.has(targetKey)) return;
    schedulePrefetchInFlightRef.current.add(targetKey);

    void scheduleApi.list(houseId, targetPage, SCHEDULE_PAGE_SIZE, 'createdAt,desc', {
      status: statusFilter,
      search: query,
    }).then((prefetched) => {
      const baseKey = `${houseId}_${schedulePage}_${statusFilter}_${trimmedQuery}`;
      const fallbackCache = scheduleMemoryCache.get(baseKey);
      const nextStats = sharedMeta?.stats ?? fallbackCache?.stats ?? { total: 0, active: 0, paused: 0 };
      const nextWf = sharedMeta?.workflows ?? fallbackCache?.workflows ?? [];
      const nextRobots = sharedMeta?.robots ?? fallbackCache?.robots ?? [];
      scheduleMemoryCache.set(targetKey, {
        schedules: prefetched.content || [],
        totalPages: Math.max(0, prefetched.totalPages || 0),
        totalElements: prefetched.totalElements ?? (prefetched.content?.length || 0),
        stats: nextStats,
        workflows: nextWf,
        robots: nextRobots,
      });
    }).catch(() => {
      // Background prefetch failures are intentionally ignored.
    }).finally(() => {
      schedulePrefetchInFlightRef.current.delete(targetKey);
    });
  }, [houseId, schedulePage, statusFilter, query]);

  // Load paginated schedules (9/page), global stats, workflows, and robots
  const loadData = useCallback(async () => {
    if (!houseId) return;
    const activeKey = `${houseId}_${schedulePage}_${statusFilter}_${query.trim()}`;
    if (!scheduleMemoryCache.has(activeKey)) {
      setLoading(true);
    }
    try {
      const hasFilters = statusFilter !== 'ALL' || Boolean(query.trim());
      const [schedPage, wfPage, robotList] = await Promise.all([
        scheduleApi.list(houseId, schedulePage, SCHEDULE_PAGE_SIZE, 'createdAt,desc', {
          status: statusFilter,
          search: query,
        }),
        workflowApi.list(houseId, 0, 100, 'ACTIVE').catch(() => ({ items: [], content: [] })),
        missionApi.listRobots(houseId).catch(() => []),
      ]);
      const nextS = schedPage.content || [];
      const nextTotalPages = Math.max(0, schedPage.totalPages || 0);
      const nextTotalElements = schedPage.totalElements ?? nextS.length;

      let nextStats: ScheduleStats;
      if (!hasFilters && nextTotalPages <= 1) {
        nextStats = {
          total: nextTotalElements,
          active: nextS.filter(s => s.status === 'ACTIVE').length,
          paused: nextS.filter(s => s.status === 'PAUSED').length,
        };
      } else {
        const [allMeta, activeMeta, pausedMeta] = await Promise.all([
          hasFilters ? scheduleApi.list(houseId, 0, 1).catch(() => null) : Promise.resolve(schedPage),
          scheduleApi.list(houseId, 0, 1, 'createdAt,desc', { status: 'ACTIVE' }).catch(() => null),
          scheduleApi.list(houseId, 0, 1, 'createdAt,desc', { status: 'PAUSED' }).catch(() => null),
        ]);
        nextStats = {
          total: allMeta?.totalElements ?? nextTotalElements,
          active: activeMeta?.totalElements ?? 0,
          paused: pausedMeta?.totalElements ?? 0,
        };
      }

      const nextW = wfPage.items || wfPage.content || [];
      const nextR = robotList || [];
      setSchedules(nextS);
      setScheduleTotalPages(nextTotalPages);
      setStats(nextStats);
      setWorkflows(nextW);
      setRobots(nextR);
      setHasLoadedOnce(true);
      scheduleMemoryCache.set(activeKey, {
        schedules: nextS,
        totalPages: nextTotalPages,
        totalElements: nextTotalElements,
        stats: nextStats,
        workflows: nextW,
        robots: nextR,
        fetchedAt: Date.now(),
      });
      if (nextTotalPages > schedulePage + 1) {
        prefetchSchedulePage(schedulePage + 1, { stats: nextStats, workflows: nextW, robots: nextR });
      }
    } catch (err: unknown) {
      showToast(false, err instanceof Error ? err.message : (vi ? 'Không thể tải lịch trình.' : 'Failed to load schedules.'));
    } finally {
      setLoading(false);
    }
  }, [houseId, schedulePage, statusFilter, query, vi, showToast, prefetchSchedulePage]);

  useEffect(() => {
    if (cacheKey && scheduleMemoryCache.has(cacheKey)) {
      const c = scheduleMemoryCache.get(cacheKey)!;
      setSchedules(c.schedules);
      setScheduleTotalPages(c.totalPages);
      setStats(c.stats);
      setWorkflows(c.workflows);
      setRobots(c.robots);
      setHasLoadedOnce(true);
      setLoading(false);
      if (c.fetchedAt && Date.now() - c.fetchedAt < 30_000) {
        return;
      }
    } else if (!hasLoadedOnce) {
      setSchedules([]);
      setScheduleTotalPages(0);
      setLoading(true);
    }
    void loadData();
  }, [cacheKey, hasLoadedOnce, loadData]);

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingSchedule(null);
    setFormError(null);
    setEstimate(null);
    setRepeatMode('DAILY');
    setTimes(['08:00', '12:00', '22:00']);
    setWeekdays(['MON', 'WED', 'FRI']);
    setTimeDraft('08:00');
    setStartDate('');
    setEndDate('');
    setFormData({
      name: '',
      description: '',
      workflowId: workflows[0]?.workflowId || 0,
      robotSelection: 'FIXED',
      robotId: null,
      scheduleType: 'CRON',
      cronExpression: '0 0 7 * * *',
      repeatInterval: 3600,
      timezone: 'Asia/Ho_Chi_Minh',
      misfirePolicy: 'SKIP',
      maxRetries: 3,
      busyDelaySeconds: 0,
      enabled: true,
    });
    setModalMode('create');
  };

  // Open Edit Modal
  const handleOpenEdit = async (schedule: ScheduleView) => {
    if (!houseId) return;
    setEditingSchedule(schedule);
    setFormError(null);
    setEstimate(null);
    const timezone = schedule.timezone || 'Asia/Ho_Chi_Minh';
    const localStart = toScheduleLocal(schedule.startAt, timezone);
    const localEnd = toScheduleLocal(schedule.endAt, timezone);
    setStartDate(localStart?.slice(0, 10) ?? '');
    setEndDate(localEnd?.slice(0, 10) ?? '');
    if (schedule.scheduleType === 'INTERVAL') setRepeatMode('INTERVAL');
    else {
      const parsed = parsePatrolCron(schedule.cronExpression);
      if (!parsed) setRepeatMode('RAW');
      else {
        setRepeatMode(parsed.mode);
        setTimes(parsed.times);
        setWeekdays(parsed.days.length ? parsed.days : ['MON', 'WED', 'FRI']);
      }
    }
    setFormData({
      name: schedule.name,
      description: schedule.description || '',
      workflowId: schedule.workflowId,
      robotSelection: 'FIXED',
      robotId: schedule.robotId || null,
      scheduleType: schedule.scheduleType,
      cronExpression: schedule.cronExpression || '0 0 7 * * *',
      repeatInterval: schedule.repeatInterval || 3600,
      timezone,
      startAt: localStart,
      endAt: localEnd,
      misfirePolicy: (schedule.misfirePolicy as 'SKIP' | 'FIRE_NOW') || 'SKIP',
      maxRetries: schedule.maxRetries ?? 3,
      busyDelaySeconds: schedule.busyDelaySeconds ?? 0,
      enabled: schedule.enabled,
    });
    setModalMode('edit');
  };

  // Submit Create or Edit
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!houseId) return;
    setFormError(null);
    if (!formData.name.trim()) {
      showToast(false, vi ? 'Vui lòng nhập tên lịch trình.' : 'Please enter schedule name.');
      return;
    }
    if (!formData.workflowId) {
      showToast(false, vi ? 'Vui lòng chọn quy trình cần chạy.' : 'Please select a workflow.');
      return;
    }
    let payload: ScheduleWrite = {
      ...formData,
      robotSelection: 'FIXED',
      robotId: selectedRobotId ?? null,
      timezone: formData.timezone || 'Asia/Ho_Chi_Minh',
      misfirePolicy: modalMode === 'create' ? 'FIRE_NOW' : formData.misfirePolicy,
      busyDelaySeconds: formData.busyDelaySeconds ?? 0,
    };
    if (repeatMode === 'DAILY' || repeatMode === 'WEEKLY') {
      const cron = buildPatrolCron(repeatMode, times, weekdays);
      if (!cron) {
        showToast(false, vi ? 'Chọn ít nhất một giờ. Các giờ phải cùng phút, ví dụ 08:00 và 20:00.' : 'Add at least one time. All times must share the same minute.');
        return;
      }
      payload = {
        ...payload,
        scheduleType: 'CRON',
        cronExpression: cron,
        startAt: startDate === formData.startAt?.slice(0, 10) ? formData.startAt : startDate ? `${startDate}T00:00:00` : undefined,
        endAt: endDate === formData.endAt?.slice(0, 10) ? formData.endAt : endDate ? `${endDate}T23:59:59` : undefined,
      };
    }

    setBusyAction('submit-form');
    try {
      if (modalMode === 'create') {
        await scheduleApi.create(houseId, payload);
        showToast(true, vi ? 'Đã tạo lịch trình tự động thành công.' : 'Schedule created successfully.');
      } else if (modalMode === 'edit' && editingSchedule) {
        // The server checks conflicts and saves the edit in one transaction.
        await scheduleApi.update(houseId, editingSchedule.scheduleId, payload);
        showToast(true, vi ? 'Đã cập nhật lịch trình thành công.' : 'Schedule updated successfully.');
      }
      setModalMode(null);
      await loadData();
    } catch (err: unknown) {
      setFormError(scheduleError(err, vi, payload.timezone ?? 'Asia/Ho_Chi_Minh',
        vi ? 'Thao tác thất bại.' : 'Operation failed.'));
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
      showToast(false, scheduleError(err, vi, schedule.timezone,
        vi ? 'Không thể đổi trạng thái.' : 'Could not change status.'));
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

  // Open History Modal (loads first 10 items)
  const handleOpenHistory = async (schedule: ScheduleView) => {
    if (!houseId) return;
    activeHistoryScheduleIdRef.current = schedule.scheduleId;
    loadingMoreHistoryRef.current = false;
    setHistorySchedule(schedule);
    setHistoryItems([]);
    setHistoryPage(0);
    setHistoryHasMore(false);
    setHistoryAutoScrollEnabled(false);
    setLoadingMoreHistory(false);
    setLoadingHistory(true);
    try {
      const pageData = await scheduleApi.historyPage(houseId, schedule.scheduleId, 0, SCHEDULE_HISTORY_PAGE_SIZE);
      if (activeHistoryScheduleIdRef.current !== schedule.scheduleId) return;
      const items = pageData.content || [];
      setHistoryItems(items);
      setHistoryPage(pageData.number ?? 0);
      setHistoryHasMore((pageData.number ?? 0) + 1 < (pageData.totalPages ?? 1));
    } catch (err: unknown) {
      if (activeHistoryScheduleIdRef.current === schedule.scheduleId) {
        showToast(false, err instanceof Error ? err.message : (vi ? 'Không thể tải lịch sử kích hoạt.' : 'Could not load execution history.'));
      }
    } finally {
      if (activeHistoryScheduleIdRef.current === schedule.scheduleId) {
        setLoadingHistory(false);
      }
    }
  };

  // Load next 10 history records (first via one-time button, then via scroll to bottom)
  const loadMoreHistory = async (fromInitialButton = false) => {
    if (!houseId || !historySchedule || loadingMoreHistoryRef.current || !historyHasMore) return;
    const scheduleId = historySchedule.scheduleId;
    const nextPage = historyPage + 1;
    if (fromInitialButton) {
      setHistoryAutoScrollEnabled(true);
    }
    loadingMoreHistoryRef.current = true;
    setLoadingMoreHistory(true);
    try {
      const pageData = await scheduleApi.historyPage(houseId, scheduleId, nextPage, SCHEDULE_HISTORY_PAGE_SIZE);
      if (activeHistoryScheduleIdRef.current !== scheduleId) return;
      const incoming = pageData.content || [];
      setHistoryItems((prev) => {
        const seen = new Set(prev.map((item) => item.executionId));
        const merged = [...prev];
        for (const item of incoming) {
          if (!seen.has(item.executionId)) merged.push(item);
        }
        return merged;
      });
      setHistoryPage(pageData.number ?? nextPage);
      setHistoryHasMore((pageData.number ?? nextPage) + 1 < (pageData.totalPages ?? 1));
    } catch (err: unknown) {
      if (activeHistoryScheduleIdRef.current === scheduleId) {
        showToast(false, err instanceof Error ? err.message : (vi ? 'Không thể tải thêm lịch sử.' : 'Could not load more history.'));
      }
    } finally {
      loadingMoreHistoryRef.current = false;
      if (activeHistoryScheduleIdRef.current === scheduleId) {
        setLoadingMoreHistory(false);
      }
    }
  };

  const handleHistoryScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (!historyAutoScrollEnabled || !historyHasMore || loadingMoreHistoryRef.current) return;
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 56) {
      void loadMoreHistory(false);
    }
  };

  const closeHistoryModal = () => {
    activeHistoryScheduleIdRef.current = null;
    loadingMoreHistoryRef.current = false;
    setHistorySchedule(null);
  };

  return (
    <div className="min-h-full bg-[#f5f8fc] px-4 py-5 sm:px-6 lg:px-8">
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

      <div className="mx-auto max-w-[1440px] space-y-5">
        {/* Top Action Ribbon */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <span className="sr-only">{vi ? 'Lịch trình tự động' : 'Automated Schedules'}</span>
          <div>{subNav}</div>
          {isOwner && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex h-9.5 items-center gap-2 rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white shadow-sm shadow-sky-600/15 transition hover:bg-sky-700"
            >
              <Plus className="h-4 w-4" />
              <span>{vi ? 'Tạo lịch trình mới' : 'New schedule'}</span>
            </button>
          )}
        </header>

        {/* Stats bar */}
        {loading && !hasLoadedOnce ? (
          <KpiCardsSkeleton
            count={3}
            colsClass="grid grid-cols-3 gap-4"
            ariaLabel={vi ? 'Đang tải thống kê lịch trình…' : 'Loading schedule summary…'}
          />
        ) : (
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
        )}

        {/* Filter & Search Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSchedulePage(0);
              }}
              placeholder={vi ? 'Tìm lịch trình…' : 'Search schedules…'}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            {(['ALL', 'ACTIVE', 'PAUSED'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setStatusFilter(tab);
                  setSchedulePage(0);
                }}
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

        {/* Schedules Cards List (9 cards / page) */}
        {loading && !hasLoadedOnce ? (
          <ScheduleGridSkeleton cards={SCHEDULE_PAGE_SIZE} ariaLabel={vi ? 'Đang tải danh sách lịch trình…' : 'Loading schedules…'} />
        ) : schedules.length === 0 ? (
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
          <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {schedules.map((schedule) => {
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
                        {schedule.status === 'ACTIVE' ? (vi ? 'Hoạt động' : 'Active')
                          : schedule.status === 'EXPIRED' ? (vi ? 'Hết hạn' : 'Expired')
                          : schedule.status === 'FAILED' ? (vi ? 'Lỗi' : 'Failed')
                          : (vi ? 'Tạm dừng' : 'Paused')}
                      </span>
                    </div>

                    {/* Workflow Info Tag */}
                    <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700 border border-slate-100">
                      <Layers className="h-4 w-4 shrink-0 text-blue-500" />
                      <div className="min-w-0 flex-1 truncate">
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">{vi ? 'Quy trình chạy' : 'Workflow'}</span>
                        <span className="font-semibold text-slate-800">{wf?.name || (vi ? 'Quy trình tuần tra' : 'Patrol workflow')}</span>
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

                      {schedule.nextRunAt && (
                        <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                          <span>{vi ? 'Lần chạy tiếp theo: ' : 'Next run: '}</span>
                          <span className="font-semibold text-slate-700">
                            {formatDateTime(schedule.nextRunAt, vi)}
                          </span>
                        </div>
                      )}
                      {schedule.lastError === 'ROBOT_BUSY_DEFERRED' && (
                        <p className="text-xs font-semibold text-amber-700">
                          {vi ? 'Đang chờ Robot rảnh để chạy bù' : 'Waiting for the robot to become free'}
                        </p>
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
          <PaginationBar
            page={schedulePage}
            totalPages={scheduleTotalPages}
            onPageChange={setSchedulePage}
            onPrefetchPage={(p) => prefetchSchedulePage(p)}
            vi={vi}
            className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs"
          />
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
                    {vi ? 'Điền thông tin quy trình và mốc thời gian kích hoạt' : 'Set up workflow and trigger schedule'}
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
                {formError && <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{formError}</p>}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Left Column: General & Workflow & Robot info */}
                  <div className="space-y-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {vi ? '1. Thông tin quy trình' : '1. Workflow info'}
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
                          {vi ? '-- Chọn quy trình --' : '-- Select workflow --'}
                        </option>
                        {workflows.map((wf) => (
                          <option key={wf.workflowId} value={wf.workflowId}>
                            {wf.name} (v{wf.versionNo})
                          </option>
                        ))}
                      </select>
                      {workflows.length === 0 && (
                        <p className="mt-1 text-[11px] text-amber-600">
                          {vi ? 'Chưa có quy trình nào đang bật. Vui lòng bật một quy trình ở mục Quy trình trước.' : 'No enabled workflows available.'}
                        </p>
                      )}
                    </div>
                    {robots.length > 1 && (
                      <label className="block text-xs font-bold text-slate-700">
                        {vi ? 'Robot thực hiện' : 'Assigned robot'}
                        <select required value={selectedRobotId ?? ''} onChange={e => setFormData({ ...formData, robotId: Number(e.target.value) })}
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-normal">
                          <option value="" disabled>{vi ? 'Chọn Robot' : 'Select a robot'}</option>
                          {robots.map(robot => <option key={robot.robotId} value={robot.robotId}>{robot.robotName || (vi ? 'Robot chưa đặt tên' : 'Unnamed robot')}</option>)}
                        </select>
                      </label>
                    )}
                    {estimateKey && (estimate?.key !== estimateKey ? (
                      <div role="status" aria-label={vi ? 'Đang ước lượng thời gian chạy' : 'Estimating run time'}>
                        <ShimmerBlock className="h-10 w-full rounded-xl" />
                      </div>
                    ) : estimate.value ? (
                      <div className="space-y-0.5 rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-950">
                        <p className="font-semibold">
                          {vi ? 'Cách lượt kế tiếp ít nhất' : 'Leave at least'} {durationLabel(estimate.value.reservationSeconds, vi)}{vi ? '' : ' before the next run'}
                        </p>
                        <p>
                          {estimate.value.averageSeconds != null && (vi
                            ? `Trung bình ${durationLabel(estimate.value.averageSeconds, vi)}. `
                            : `Average ${durationLabel(estimate.value.averageSeconds, vi)}. `)}
                          {estimate.value.source === 'FALLBACK'
                            ? (vi ? 'Đang dùng khoảng dự phòng vì còn ít lượt hoàn tất.' : 'Using a fallback until more runs finish.')
                            : (vi ? `Dựa trên ${estimate.value.sampleCount} lượt hoàn tất gần nhất.` : `Based on the last ${estimate.value.sampleCount} completed runs.`)}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">{vi ? 'Chưa tải được ước lượng thời lượng.' : 'Could not load the run time estimate.'}</p>
                    ))}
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
                    <label className="block text-xs font-bold text-slate-700">
                      {vi ? 'Khi đến giờ mà Robot đang bận' : 'When the robot is busy'}
                      <select value={formData.busyDelaySeconds ?? 0}
                        onChange={e => setFormData({ ...formData, busyDelaySeconds: Number(e.target.value) })}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-normal">
                        <option value={0}>{vi ? 'Bỏ qua lượt này' : 'Skip this run'}</option>
                        {[...new Set([60, 120, 180, 300, formData.busyDelaySeconds ?? 0])].filter(Boolean).sort((a, b) => a - b)
                          .map(seconds => <option key={seconds} value={seconds}>{vi ? 'Chờ tối đa' : 'Wait up to'} {durationLabel(seconds, vi)}</option>)}
                      </select>
                      {!!formData.busyDelaySeconds && <span className="mt-1 block font-normal text-slate-500">
                        {vi ? 'Chạy bù nếu Robot rảnh trước lượt kế tiếp và trong thời gian chờ.' : 'Run later if the robot is free within the wait and before the next run.'}
                      </span>}
                    </label>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1.5">
                        {vi ? 'Kiểu lặp' : 'Repeat'}
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(['DAILY', 'WEEKLY'] as const).map(mode => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setRepeatMode(mode)}
                            className={`rounded-2xl border p-3 text-left text-xs transition ${
                              repeatMode === mode
                                ? 'border-blue-500 bg-blue-50/80 text-blue-900 font-bold ring-1 ring-blue-500/20'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {mode === 'DAILY' ? (vi ? 'Hằng ngày' : 'Daily') : (vi ? 'Theo thứ' : 'Weekly')}
                          </button>
                        ))}
                      </div>
                    </div>

                    {repeatMode === 'WEEKLY' && (
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS.map(day => (
                          <button
                            key={day.id}
                            type="button"
                            onClick={() => setWeekdays(current => current.includes(day.id) ? current.filter(item => item !== day.id) : [...current, day.id])}
                            className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${weekdays.includes(day.id) ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}
                          >
                            {vi ? day.vi : day.en}
                          </button>
                        ))}
                      </div>
                    )}

                    {(repeatMode === 'DAILY' || repeatMode === 'WEEKLY') && (
                      <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                        <label className="text-xs font-bold text-slate-700 block">{vi ? 'Giờ chạy' : 'Execution times'}</label>
                        <div className="flex flex-wrap gap-1.5">
                          {times.map(time => (
                            <button key={time} type="button" onClick={() => setTimes(current => current.filter(item => item !== time))} className="rounded-xl bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                              {time} ×
                            </button>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input type="time" value={timeDraft} onChange={event => setTimeDraft(event.target.value)} className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
                          <button
                            type="button"
                            onClick={() => { if (timeDraft && !times.includes(timeDraft)) setTimes(current => [...current, timeDraft].sort()); }}
                            className="rounded-xl bg-blue-600 px-3 py-2 text-[11px] font-semibold text-white"
                          >
                            {vi ? 'Thêm' : 'Add'}
                          </button>
                        </div>
                                                <div className="grid grid-cols-2 gap-2">
                          <label className="text-[11px] text-slate-600">{vi ? 'Ngày bắt đầu' : 'Start date'}
                            <input type="date" value={startDate} onChange={event => setStartDate(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs" />
                          </label>
                          <label className="text-[11px] text-slate-600">{vi ? 'Ngày kết thúc' : 'End date'}
                            <input type="date" value={endDate} onChange={event => setEndDate(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs" />
                          </label>
                        </div>
                                              </div>
                    )}

                    {repeatMode === 'RAW' && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
                        {vi ? 'Lịch này đang dùng lịch lặp nâng cao. Chọn Hằng ngày hoặc Theo thứ để thay bằng lịch mới; các lần đã ghi không đổi.' : `This schedule uses cron ${formData.cronExpression}. Choose Daily or Weekly to replace future slots.`}
                      </div>
                    )}

                    {repeatMode === 'INTERVAL' && (
                      <div className="rounded-2xl bg-slate-50/80 p-4 border border-slate-200/80">
                        <label className="text-xs font-semibold text-slate-700 block mb-1">{vi ? 'Khoảng lặp (phút)' : 'Repeat interval (minutes)'}</label>
                        <input type="number" min={1} max={10080} value={Math.round((formData.repeatInterval || 3600) / 60)} onChange={(e) => setFormData({ ...formData, repeatInterval: Number(e.target.value) * 60 })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500" />
                      </div>
                    )}

                    <div className="pt-1">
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
            if (e.target === e.currentTarget) closeHistoryModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex w-full max-w-2xl flex-col max-h-[85vh] overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-900/10"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/70 shrink-0">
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
                onClick={closeHistoryModal}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-3" onScroll={handleHistoryScroll}>
              {loadingHistory ? (
                <ScheduleHistorySkeleton ariaLabel={vi ? 'Đang tải lịch sử…' : 'Loading history…'} />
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
                <>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                    {historyItems.map((item) => (
                      <div key={item.executionId} className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-4 gap-2 text-xs hover:bg-slate-50/60">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                item.status === 'TRIGGERED'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : item.status === 'FAILED'
                                  ? 'bg-rose-50 text-rose-700'
                                  : item.status === 'SKIPPED'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-sky-50 text-sky-700'
                              }`}
                            >
                              {vi
  ? ({ SKIPPED: 'Bỏ qua', TRIGGERED: 'Đã chạy', FAILED: 'Thất bại', CANCELLED: 'Đã hủy', COMPLETED: 'Hoàn thành', PENDING: 'Đang chờ' }[item.status] || item.status)
  : (item.status === 'SKIPPED' ? 'Skipped' : item.status === 'TRIGGERED' ? 'Triggered' : item.status)}
                            </span>
                            <span className="font-semibold text-slate-800">
                              {formatDateTime(item.scheduledAt, vi)}
                            </span>
                          </div>
                          {item.missionId && (
                            <div className="text-[11px] text-slate-500">
                              {vi ? 'Nhiệm vụ đã tạo: ' : 'Mission: '}
                              <span className="font-mono font-semibold text-slate-700">#{item.missionId}</span>
                            </div>
                          )}
                          {item.errorMessage && (
                            <div className={`text-[11px] ${item.status === 'SKIPPED' ? 'text-amber-700' : 'text-rose-600'}`}>
                              {item.status === 'SKIPPED' ? skipReason(item.errorMessage, vi) : (vi ? (describeError(item.errorMessage, true)?.message || item.errorMessage) : item.errorMessage)}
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

                  {historyHasMore && !historyAutoScrollEnabled && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => void loadMoreHistory(true)}
                        disabled={loadingMoreHistory}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-sky-300 hover:bg-sky-50/70 hover:text-sky-700 cursor-pointer disabled:opacity-50"
                      >
                        {vi ? 'Hiển thị thêm lịch sử' : 'Show more history'}
                      </button>
                    </div>
                  )}

                  {historyAutoScrollEnabled && loadingMoreHistory && (
                    <div className="space-y-2 pt-1" role="status" aria-label={vi ? 'Đang tải thêm lịch sử…' : 'Loading more history…'}>
                      <ShimmerBlock className="h-14 w-full rounded-2xl" />
                      <ShimmerBlock className="h-14 w-full rounded-2xl" />
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="border-t border-slate-100 p-4 bg-slate-50/50 flex justify-end shrink-0">
              <button
                onClick={closeHistoryModal}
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
            className="w-full max-w-[420px] overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xl"
          >
            <div className="p-6 pb-5">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/80">
                <Trash2 className="h-5 w-5" />
              </div>
              <h2 className="font-bold text-slate-900 text-[17px]">
                {vi ? 'Xóa lịch trình này?' : 'Delete this schedule?'}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {vi
                  ? `Lịch trình “${deletingSchedule.name}” sẽ bị xóa và Robot sẽ không còn tự động chạy theo lịch này nữa.`
                  : `“${deletingSchedule.name}” will be removed and will no longer trigger automatically.`}
              </p>
            </div>
            <div className="flex justify-end gap-2.5 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
              <button
                onClick={() => setDeletingSchedule(null)}
                className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                {vi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                onClick={() => void handleDeleteSchedule()}
                disabled={busyAction === `delete-${deletingSchedule.scheduleId}`}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white shadow-sm shadow-rose-600/20 hover:bg-rose-700 disabled:opacity-50"
              >
                {busyAction === `delete-${deletingSchedule.scheduleId}` ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  vi ? 'Xóa lịch trình' : 'Delete schedule'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
