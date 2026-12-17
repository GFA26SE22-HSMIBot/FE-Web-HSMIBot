import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Compass,
  Layers,
  LoaderCircle,
  MapPin,
  Play,
  Search,
  X,
} from 'lucide-react';
import { ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import {
  getCachedWorkflowDetail,
  prefetchWorkflowDetail,
  type WorkflowDefinition,
  type WorkflowStep,
} from '../../../services/workflowApi';
import { enabledSteps, waitDisplay } from '../workflowContract';
import { mappingApi, type HouseMapItem } from '../../../services/mappingApi';
import type { HouseRobotSummary, MissionView } from '../../../services/missionApi';
import type { RobotStatus } from '../../../services/robotApi';
import { workflowMapBlock, workflowMapName } from '../../mapping/multiMap';
import { formatEventType } from '../missionEndUserCopy';

const STEP_ACTION_LABELS: Record<string, { vi: string; en: string }> = {
  MOVE_TO_POINT: { vi: 'Đi đến điểm', en: 'Move to point' },
  PATROL_ZONE: { vi: 'Tuần tra khu vực', en: 'Patrol zone' },
  DOCK: { vi: 'Về trạm sạc / Điểm đỗ', en: 'Return to dock' },
  WAIT: { vi: 'Chờ tại chỗ', en: 'Wait' },
  PLAY_AUDIO: { vi: 'Phát âm thanh / Giọng nói', en: 'Play audio' },
  READ_ENVIRONMENT: { vi: 'Đọc cảm biến môi trường', en: 'Read sensors' },
  ANALYZE_VISION: { vi: 'Phân tích AI Camera', en: 'Analyze vision' },
  CAPTURE_MEDIA: { vi: 'Chụp ảnh', en: 'Take photo' },
  PUSH_ALERT: { vi: 'Gửi cảnh báo', en: 'Push alert' },
  LOG_EVENT: { vi: 'Ghi nhật ký sự kiện', en: 'Log event' },
  CHECK_IF: { vi: 'Kiểm tra điều kiện', en: 'Check condition' },
};

const VISION_MODE_LABELS: Record<string, { vi: string; en: string }> = {
  PERSON_DETECTION: { vi: 'Phát hiện người', en: 'Person detection' },
  FACE_DETECTION: { vi: 'Nhận diện khuôn mặt', en: 'Face recognition' },
  FIRE_DETECTION: { vi: 'Phát hiện lửa / khói', en: 'Fire detection' },
};

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function truncateText(text: string, maxLen = 56): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

function buildKeyNameMap<T>(
  items: T[] | null | undefined,
  getKey: (item: T) => string,
  getName: (item: T) => string
): Map<string, string> {
  const map = new Map<string, string>();
  if (!items) return map;
  for (const item of items) {
    const key = getKey(item);
    const name = getName(item);
    if (key) map.set(key, name || key);
  }
  return map;
}

export function summarizeWorkflowStep(
  step: WorkflowStep,
  options: {
    vi: boolean;
    endpointNameByKey?: Map<string, string>;
    zoneNameByKey?: Map<string, string>;
  }
): { actionLabel: string; detailChips: string[] } {
  const { vi, endpointNameByKey, zoneNameByKey } = options;
  const action = String(step.action || '').toUpperCase();
  const labelPair = STEP_ACTION_LABELS[action];
  const actionLabel = labelPair ? (vi ? labelPair.vi : labelPair.en) : (step.action || step.stepType || 'Step');
  const cfg = (step.staticConfig || {}) as Record<string, unknown>;
  const chips: string[] = [];

  if (action === 'MOVE_TO_POINT') {
    const rawKey = typeof cfg.endpointKey === 'string'
      ? cfg.endpointKey
      : typeof cfg.endpoint_id === 'string'
        ? cfg.endpoint_id
        : '';
    if (rawKey) {
      const friendly = endpointNameByKey?.get(rawKey) || rawKey;
      chips.push(vi ? `Điểm: ${friendly}` : `Point: ${friendly}`);
    }
    const maxSpeed = Number(cfg.maxSpeed ?? cfg.max_speed);
    if (Number.isFinite(maxSpeed) && maxSpeed > 0) {
      chips.push(`${maxSpeed} m/s`);
    }
  } else if (action === 'PATROL_ZONE') {
    const rawZoneKey = typeof cfg.zoneKey === 'string'
      ? cfg.zoneKey
      : typeof cfg.zone_id === 'string'
        ? cfg.zone_id
        : '';
    if (rawZoneKey) {
      const friendly = zoneNameByKey?.get(rawZoneKey) || rawZoneKey;
      chips.push(vi ? `Vùng: ${friendly}` : `Zone: ${friendly}`);
    }
    const dwell = Number(cfg.dwellSeconds);
    if (Number.isFinite(dwell) && dwell > 0) {
      chips.push(vi ? `Dừng ${dwell}s/điểm` : `Dwell ${dwell}s`);
    }
    if (cfg.returnToStart === true) {
      chips.push(vi ? 'Quay về điểm đầu' : 'Return to start');
    }
  } else if (action === 'DOCK') {
    const rawDockKey = typeof cfg.dockEndpointKey === 'string'
      ? cfg.dockEndpointKey
      : typeof cfg.dock_endpoint_id === 'string'
        ? cfg.dock_endpoint_id
        : '';
    if (rawDockKey) {
      const friendly = endpointNameByKey?.get(rawDockKey) || rawDockKey;
      chips.push(vi ? `Điểm đỗ: ${friendly}` : `Dock: ${friendly}`);
    }
  } else if (action === 'WAIT') {
    const sec = Number(cfg.durationSeconds ?? cfg.duration_seconds);
    if (Number.isFinite(sec) && sec > 0) {
      const disp = waitDisplay(Math.round(sec));
      chips.push(
        disp.unit === 'MINUTES'
          ? (vi ? `${disp.value} phút` : `${disp.value} min`)
          : (vi ? `${disp.value} giây` : `${disp.value}s`)
      );
    }
  } else if (action === 'PLAY_AUDIO') {
    const content = typeof cfg.content === 'string' ? cfg.content.trim() : '';
    if (content) {
      chips.push(`"${truncateText(content, 44)}"`);
    }
  } else if (action === 'ANALYZE_VISION') {
    const mode = typeof cfg.mode === 'string' ? cfg.mode.toUpperCase() : '';
    if (mode) {
      const mLabel = VISION_MODE_LABELS[mode];
      chips.push(mLabel ? (vi ? mLabel.vi : mLabel.en) : mode);
    }
    const maxAge = Number(cfg.maxAgeSeconds ?? cfg.max_age_seconds);
    if (Number.isFinite(maxAge) && maxAge > 0) {
      chips.push(vi ? `Giữ ${maxAge}s` : `Hold ${maxAge}s`);
    }
  } else if (action === 'CAPTURE_MEDIA') {
    chips.push(vi ? 'Chụp ảnh' : 'Photo');
  } else if (action === 'PUSH_ALERT') {
    const alertType = typeof cfg.alertType === 'string' ? cfg.alertType : '';
    const msg = typeof cfg.message === 'string' ? cfg.message.trim() : '';
    if (alertType) chips.push(formatEventType(alertType, vi));
    if (msg) chips.push(`"${truncateText(msg, 40)}"`);
  } else if (action === 'READ_ENVIRONMENT') {
    const interval = Number(cfg.sampleIntervalMs);
    if (Number.isFinite(interval) && interval > 0) {
      chips.push(`${Math.round(interval / 1000)}s`);
    }
  } else if (action === 'LOG_EVENT') {
    const desc = typeof cfg.description === 'string' ? cfg.description.trim() : '';
    if (desc) chips.push(truncateText(desc, 44));
  } else if (action === 'CHECK_IF') {
    const field = typeof cfg.field === 'string' ? cfg.field : '';
    const op = typeof cfg.operator === 'string' ? cfg.operator : '';
    const val = cfg.value !== undefined && cfg.value !== null ? String(cfg.value) : '';
    const expr = [field, op, val].filter(Boolean).join(' ');
    if (expr) chips.push(expr);
  }

  return { actionLabel, detailChips: chips };
}

export interface CreateMissionFormState {
  name: string;
  robotId: string;
  type: string;
  priority: string;
  workflowId: string;
}

export interface CreateMissionModalProps {
  houseId?: number | null;
  form: CreateMissionFormState;
  setForm: React.Dispatch<React.SetStateAction<CreateMissionFormState>>;
  workflows: WorkflowDefinition[];
  houseRobots: HouseRobotSummary[];
  robotStatuses?: RobotStatus[];
  activeMissions?: MissionView[];
  houseMaps?: HouseMapItem[];
  activeMap?: HouseMapItem | null;
  mapsReady?: boolean;
  bindingsLoading: boolean;
  busy: boolean;
  error: string;
  vi: boolean;
  copy: Record<string, string>;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
}

export const CreateMissionModal: React.FC<CreateMissionModalProps> = ({
  houseId = null,
  form,
  setForm,
  workflows,
  houseRobots,
  robotStatuses = [],
  activeMissions = [],
  houseMaps = [],
  activeMap = null,
  mapsReady = false,
  bindingsLoading,
  busy,
  error,
  vi,
  copy,
  onClose,
  onSubmit,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const selectedWfId = Number(form.workflowId) || 0;
  const selectedWfSummary = useMemo(
    () => workflows.find((w) => w.workflowId === selectedWfId) ?? null,
    [workflows, selectedWfId]
  );

  const [detailWf, setDetailWf] = useState<WorkflowDefinition | null>(() => {
    if (!houseId || !selectedWfId) return selectedWfSummary;
    return getCachedWorkflowDetail(houseId, selectedWfId) ?? selectedWfSummary;
  });
  const [detailLoading, setDetailLoading] = useState(false);

  const filteredWorkflows = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    if (!q) return workflows;
    return workflows.filter((wf) => {
      const hay = normalizeSearchText(`${wf.name || ''} ${wf.description || ''}`);
      return hay.includes(q);
    });
  }, [workflows, searchQuery]);

  // Load or hydrate full workflow definition (tasks + steps) for the selected workflow
  useEffect(() => {
    if (!selectedWfId || !houseId) {
      setDetailWf(null);
      setDetailLoading(false);
      return;
    }

    const cached = getCachedWorkflowDetail(houseId, selectedWfId);
    if (cached && Array.isArray(cached.tasks)) {
      setDetailWf(cached);
      setDetailLoading(false);
      return;
    }

    if (selectedWfSummary && Array.isArray(selectedWfSummary.tasks) && selectedWfSummary.tasks.length > 0) {
      setDetailWf(selectedWfSummary);
      setDetailLoading(false);
      return;
    }

    let alive = true;
    setDetailWf(selectedWfSummary);
    setDetailLoading(true);
    void prefetchWorkflowDetail(houseId, selectedWfId)
      .then((loaded) => {
        if (!alive) return;
        if (loaded) setDetailWf(loaded);
      })
      .finally(() => {
        if (alive) setDetailLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [houseId, selectedWfId, selectedWfSummary]);

  // Resolve map zones + endpoints for friendly names inside step badges
  const effectiveMapId = detailWf?.mapId ?? selectedWfSummary?.mapId ?? activeMap?.mapId ?? null;
  const [endpointNameByKey, setEndpointNameByKey] = useState<Map<string, string>>(() =>
    buildKeyNameMap(
      effectiveMapId ? mappingApi.getCachedEndpoints(effectiveMapId) : null,
      (ep) => ep.endpointKey,
      (ep) => ep.name
    )
  );
  const [zoneNameByKey, setZoneNameByKey] = useState<Map<string, string>>(() =>
    buildKeyNameMap(
      effectiveMapId ? mappingApi.getCachedZones(effectiveMapId) : null,
      (z) => z.zoneKey,
      (z) => z.name
    )
  );

  useEffect(() => {
    if (!effectiveMapId) {
      setEndpointNameByKey(new Map());
      setZoneNameByKey(new Map());
      return;
    }
    const cachedEps = mappingApi.getCachedEndpoints(effectiveMapId);
    const cachedZones = mappingApi.getCachedZones(effectiveMapId);
    if (cachedEps) setEndpointNameByKey(buildKeyNameMap(cachedEps, (ep) => ep.endpointKey, (ep) => ep.name));
    if (cachedZones) setZoneNameByKey(buildKeyNameMap(cachedZones, (z) => z.zoneKey, (z) => z.name));
    if (cachedEps && cachedZones) return;

    let alive = true;
    void Promise.all([
      cachedEps ? Promise.resolve(cachedEps) : mappingApi.listEndpoints(effectiveMapId).catch(() => []),
      cachedZones ? Promise.resolve(cachedZones) : mappingApi.listZones(effectiveMapId).catch(() => []),
    ]).then(([eps, zones]) => {
      if (!alive) return;
      setEndpointNameByKey(buildKeyNameMap(eps, (ep) => ep.endpointKey, (ep) => ep.name));
      setZoneNameByKey(buildKeyNameMap(zones, (z) => z.zoneKey, (z) => z.name));
    });
    return () => {
      alive = false;
    };
  }, [effectiveMapId]);

  const activeWorkflowData = detailWf ?? selectedWfSummary;
  const previewSteps = useMemo(() => {
    if (!activeWorkflowData || !Array.isArray(activeWorkflowData.tasks)) return [];
    return enabledSteps(activeWorkflowData);
  }, [activeWorkflowData]);

  const mapBlock = useMemo(
    () => workflowMapBlock(selectedWfSummary ?? undefined, activeMap, mapsReady),
    [selectedWfSummary, activeMap, mapsReady]
  );
  const mapName = useMemo(
    () => workflowMapName(selectedWfSummary ?? undefined, houseMaps),
    [selectedWfSummary, houseMaps]
  );

  const selectedRobotId = Number(form.robotId) || Number(houseRobots[0]?.robotId) || 0;
  const noRobotPaired = !bindingsLoading && houseRobots.length === 0;
  const busyMission = useMemo(
    () =>
      activeMissions.find((m) => m.robotId === selectedRobotId)
      ?? (houseRobots.length <= 1 ? activeMissions[0] : undefined),
    [activeMissions, houseRobots.length, selectedRobotId]
  );
  const selectedRobotStatus = useMemo(
    () => robotStatuses.find((s) => s.robotId === selectedRobotId),
    [robotStatuses, selectedRobotId]
  );
  const robotMapping = Boolean(
    selectedRobotStatus?.mode?.live !== false
      && (selectedRobotStatus?.mode?.mode === 'MAPPING' || selectedRobotStatus?.mode?.state === 'SWITCHING')
  );
  const robotOffline = Boolean(selectedRobotStatus && !selectedRobotStatus.online);
  const createGuardBlocked = noRobotPaired || Boolean(busyMission) || robotMapping;

  const handleSelectWorkflow = (workflow: WorkflowDefinition) => {
    setForm((prev) => ({
      ...prev,
      workflowId: String(workflow.workflowId),
      type: workflow.workflowType || prev.type,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-3 sm:p-5 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-mission-title"
        className="my-auto flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/15"
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-slate-100 px-6 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Play className="h-4.5 w-4.5 fill-current" />
            </div>
            <h2 id="create-mission-title" className="text-base font-bold text-slate-900">
              {vi ? 'Khởi tạo nhiệm vụ mới' : 'Create New Mission'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={copy.close || (vi ? 'Đóng' : 'Close')}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {/* Top row: Mission name (+ optional robot picker if house has > 1 robot) */}
            <div className={`grid grid-cols-1 gap-3 ${houseRobots.length > 1 ? 'md:grid-cols-12' : ''}`}>
              <div className={houseRobots.length > 1 ? 'md:col-span-8 space-y-1.5' : 'space-y-1.5'}>
                <label htmlFor="mission-name-input" className="block text-xs font-semibold text-slate-700">
                  {vi ? 'Tên nhiệm vụ' : 'Mission Name'} <span className="text-rose-500">*</span>
                </label>
                <input
                  id="mission-name-input"
                  required
                  maxLength={255}
                  value={form.name}
                  placeholder={vi ? 'VD: Tuần tra phòng khách buổi tối…' : 'e.g. Evening living room patrol…'}
                  onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10"
                  autoFocus
                />
              </div>

              {houseRobots.length > 1 && (
                <div className="md:col-span-4 space-y-1.5">
                  <label htmlFor="mission-robot-select" className="block text-xs font-semibold text-slate-700">
                    {vi ? 'Robot thực hiện' : 'Robot'}
                  </label>
                  <select
                    id="mission-robot-select"
                    value={form.robotId}
                    onChange={(event) => setForm((prev) => ({ ...prev, robotId: event.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10"
                  >
                    {houseRobots.map((robot, index) => (
                      <option key={robot.robotId} value={robot.robotId}>
                        {robot.robotName || (houseRobots.length > 1 ? `Robot ${index + 1}` : 'Robot')}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Split-pane: Left = searchable workflow list, Right = instant workflow detail preview */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              {/* Left pane: Searchable scrollable workflow picker */}
              <div className="md:col-span-5 flex flex-col rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    {vi ? 'Quy trình hoạt động' : 'Active Workflows'} <span className="text-rose-500">*</span>
                  </span>
                  <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                    {workflows.length} {vi ? 'quy trình' : 'total'}
                  </span>
                </div>

                {/* Search box */}
                <div className="relative mb-2.5">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={vi ? 'Tìm nhanh quy trình…' : 'Search workflows…'}
                    aria-label={vi ? 'Tìm quy trình hoạt động' : 'Search workflows'}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-8 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label={vi ? 'Xóa từ khóa' : 'Clear search'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Scrollable list */}
                <div
                  role="listbox"
                  aria-label={vi ? 'Danh sách quy trình hoạt động' : 'Active workflow list'}
                  className="max-h-[300px] min-h-[200px] flex-1 space-y-1.5 overflow-y-auto pr-1"
                >
                  {bindingsLoading && workflows.length === 0 ? (
                    <div className="space-y-2 py-1" aria-busy="true">
                      <ShimmerBlock className="h-14 rounded-xl" />
                      <ShimmerBlock className="h-14 rounded-xl" />
                      <ShimmerBlock className="h-14 rounded-xl" />
                      <ShimmerBlock className="h-14 rounded-xl" />
                    </div>
                  ) : workflows.length === 0 ? (
                    <div className="flex h-full min-h-[180px] items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50/80 p-4 text-center text-[11px] leading-5 text-amber-700">
                      {vi
                        ? 'Chưa có quy trình nào ở trạng thái Hoạt động. Vui lòng kích hoạt một quy trình ở mục Quy trình trước.'
                        : 'No active workflows found. Please activate a workflow first.'}
                    </div>
                  ) : filteredWorkflows.length === 0 ? (
                    <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
                      <span>{vi ? 'Không tìm thấy quy trình phù hợp.' : 'No matching workflows.'}</span>
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="mt-2 text-[11px] font-semibold text-sky-600 hover:underline"
                      >
                        {vi ? 'Xóa bộ lọc tìm kiếm' : 'Clear search'}
                      </button>
                    </div>
                  ) : (
                    filteredWorkflows.map((workflow) => {
                      const isSelected = String(workflow.workflowId) === String(form.workflowId);
                      const wfMapLabel = workflowMapName(workflow, houseMaps);
                      const wfBlocked = Boolean(workflowMapBlock(workflow, activeMap, mapsReady));
                      return (
                        <button
                          key={workflow.workflowId}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => {
                            if (houseId) void prefetchWorkflowDetail(houseId, workflow.workflowId);
                          }}
                          onFocus={() => {
                            if (houseId) void prefetchWorkflowDetail(houseId, workflow.workflowId);
                          }}
                          onClick={() => handleSelectWorkflow(workflow)}
                          className={`w-full rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                            isSelected
                              ? 'border-sky-500 bg-sky-50/90 shadow-2xs ring-1 ring-sky-500/20'
                              : 'border-slate-200/80 bg-white hover:border-sky-300 hover:bg-sky-50/30'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              title={workflow.name}
                              className={`line-clamp-1 text-xs font-semibold ${
                                isSelected ? 'text-sky-950' : 'text-slate-800'
                              }`}
                            >
                              {workflow.name}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  isSelected
                                    ? 'bg-sky-100 text-sky-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                v{workflow.versionNo}
                              </span>
                              {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-sky-600" />}
                            </div>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                            {wfMapLabel && (
                              <span
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
                                  wfBlocked
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                <MapPin className="h-2.5 w-2.5 shrink-0" />
                                <span className="max-w-[140px] truncate">{wfMapLabel}</span>
                              </span>
                            )}
                            {workflow.description && (
                              <span className="truncate text-slate-400">
                                {truncateText(workflow.description, 42)}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right pane: Instant Workflow Detail Preview */}
              <div className="md:col-span-7 flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4">
                {!selectedWfSummary ? (
                  <div className="flex flex-1 min-h-[260px] flex-col items-center justify-center text-center text-slate-400">
                    <Layers className="mb-2 h-8 w-8 text-slate-300" />
                    <p className="text-xs font-medium text-slate-500">
                      {vi
                        ? 'Chọn một quy trình bên trái để xem chi tiết các bước thực hiện'
                        : 'Select a workflow on the left to inspect its steps'}
                    </p>
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col">
                    {/* Detail Header */}
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-bold text-slate-900 break-words">
                            {activeWorkflowData?.name || selectedWfSummary.name}
                          </h3>
                          {(activeWorkflowData?.description || selectedWfSummary.description) && (
                            <p className="mt-1 text-xs leading-relaxed text-slate-500">
                              {activeWorkflowData?.description || selectedWfSummary.description}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200/70">
                            v{selectedWfSummary.versionNo}
                          </span>
                          {!detailLoading && (
                            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
                              {previewSteps.length} {vi ? 'bước' : 'steps'}
                            </span>
                          )}
                        </div>
                      </div>

                      {mapName && !mapBlock && (
                        <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-sky-50/70 px-2.5 py-1 text-[11px] font-medium text-sky-800">
                          <Compass className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                          <span>
                            {vi
                              ? `Bản đồ áp dụng: ${mapName} (Bản đồ chính)`
                              : `Map: ${mapName} (Active Map)`}
                          </span>
                        </div>
                      )}

                      {mapBlock && (
                        <p className="mt-2 rounded-lg border border-amber-200/80 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-4 text-amber-800">
                          {mapBlock}
                        </p>
                      )}
                    </div>

                    {/* Step Breakdown */}
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        {vi ? 'Chi tiết các bước trong quy trình' : 'Workflow steps'}
                      </span>
                    </div>

                    <div className="mt-2 max-h-[245px] flex-1 space-y-2 overflow-y-auto pr-1">
                      {detailLoading ? (
                        <div className="space-y-2 py-1" aria-busy="true">
                          <ShimmerBlock className="h-12 rounded-xl" />
                          <ShimmerBlock className="h-12 rounded-xl" />
                          <ShimmerBlock className="h-12 rounded-xl" />
                        </div>
                      ) : previewSteps.length === 0 ? (
                        <div className="flex min-h-[140px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
                          {vi
                            ? 'Quy trình này chưa có bước thực thi nào được bật.'
                            : 'This workflow has no enabled steps.'}
                        </div>
                      ) : (
                        previewSteps.map((step, index) => {
                          const summary = summarizeWorkflowStep(step, {
                            vi,
                            endpointNameByKey,
                            zoneNameByKey,
                          });
                          return (
                            <div
                              key={step.stepId || `${step.sequenceNo}-${index}`}
                              className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5"
                            >
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[10px] font-bold text-white">
                                {index + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-semibold text-slate-800">
                                    {step.name || summary.actionLabel}
                                  </span>
                                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                                    {summary.actionLabel}
                                  </span>
                                  {step.timeoutSeconds && step.action !== 'MOVE_TO_POINT' && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                                      <Clock3 className="h-2.5 w-2.5" />
                                      {step.timeoutSeconds}s
                                    </span>
                                  )}
                                </div>
                                {summary.detailChips.length > 0 && (
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {summary.detailChips.map((chip, chipIdx) => (
                                      <span
                                        key={chipIdx}
                                        className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800"
                                      >
                                        {chip}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {noRobotPaired && (
              <p className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-5 text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {vi
                    ? 'Ngôi nhà chưa được ghép nối Robot nào. Hãy ghép nối Robot trước khi tạo nhiệm vụ.'
                    : 'No robot is paired with this home yet.'}
                </span>
              </p>
            )}

            {!noRobotPaired && busyMission && (
              <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {String(busyMission.status || '').toUpperCase() === 'QUEUED'
                    ? (vi
                        ? `Nhiệm vụ “${busyMission.name}” đang chờ khởi chạy trên robot này. Vui lòng bắt đầu hoặc hủy nhiệm vụ đang chờ trước khi tạo nhiệm vụ mới.`
                        : `Mission “${busyMission.name}” is waiting to start on this robot. Please start or cancel it before creating a new mission.`)
                    : (vi
                        ? `Robot đang chạy nhiệm vụ “${busyMission.name}”. Vui lòng đợi hoàn tất hoặc dừng nhiệm vụ hiện tại trước khi tạo nhiệm vụ mới.`
                        : `Robot is currently running “${busyMission.name}”. Please wait for it to finish or stop it before creating a new mission.`)}
                </span>
              </p>
            )}

            {!noRobotPaired && !busyMission && robotMapping && (
              <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {vi
                    ? 'Robot đang trong quá trình quét hoặc chuyển đổi bản đồ. Vui lòng hoàn tất trước khi tạo nhiệm vụ.'
                    : 'Robot is currently scanning or switching maps. Please wait until it finishes.'}
                </span>
              </p>
            )}

            {!noRobotPaired && !busyMission && !robotMapping && robotOffline && (
              <p className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-5 text-slate-600">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>
                  {vi
                    ? 'Robot hiện đang ngoại tuyến — bạn vẫn có thể đưa nhiệm vụ vào hàng đợi, nhưng robot sẽ chỉ thực hiện khi trực tuyến trở lại.'
                    : 'Robot is currently offline — you can queue the mission, and it will run once the robot comes back online.'}
                </span>
              </p>
            )}

            {error && (
              <p className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-5 text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </p>
            )}
          </div>

          {/* Footer buttons */}
          <footer className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-6 py-3.5 shrink-0">
            <div className="hidden sm:block text-[11px] text-slate-500 truncate">
              {selectedWfSummary
                ? (vi
                    ? `Đã chọn: ${selectedWfSummary.name} (v${selectedWfSummary.versionNo})`
                    : `Selected: ${selectedWfSummary.name} (v${selectedWfSummary.versionNo})`)
                : (vi ? 'Chưa chọn quy trình' : 'No workflow selected')}
            </div>
            <div className="ml-auto flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="h-9.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                {copy.cancel || (vi ? 'Hủy' : 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={
                  busy ||
                  (bindingsLoading && workflows.length === 0) ||
                  workflows.length === 0 ||
                  !form.workflowId ||
                  !form.name.trim() ||
                  createGuardBlocked ||
                  Boolean(mapBlock)
                }
                className="inline-flex h-9.5 items-center gap-2 rounded-xl bg-sky-600 px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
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
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
};
