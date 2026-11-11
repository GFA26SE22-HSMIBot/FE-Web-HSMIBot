import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, AlertTriangle, CheckCircle2, Circle, CloudUpload, LoaderCircle, Map as MapIcon, Navigation,
  Crosshair, Play, Radar, RefreshCw, Save, ShieldAlert, Square, Undo2, X, ZoomIn, ZoomOut,
} from 'lucide-react';
import type { HouseDetail } from '../../../services/houseApi';
import { missionApi, MissionView } from '../../../services/missionApi';
import { mappingApi } from '../../../services/mappingApi';
import { ApiCodeError } from '../../../services/apiErrors';
import { navigationApi } from '../../../services/navigationApi';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';
import {
  MappingStudioStatus, mappingStudioApi, OperationRequestView, SavedMapView,
} from '../../../services/mappingStudioApi';
import { useLiveRobotStatus } from '../hooks/useLiveRobotStatus';
import { useHouseMaps } from '../hooks/useHouseMaps';
import { TeleopPad } from '../../camera/components/TeleopPad';
import {
  ACTIVE_MISSION_STATUSES, actionBlock, defaultMapName, describeRequest, effectiveMode, MODE_LABELS,
  MODE_STATE_LABELS, OPERATION_LABELS, PREVIEW_STATE_LABELS, PREVIEW_ZOOM_MAX, PREVIEW_ZOOM_MIN,
  previewState, projectPreviewPose, resultMessage, StudioAction, StudioContext, zoomIn, zoomOut,
} from '../mappingStudio';
import {
  ACTIVATION_NOTES, activateBlock, deriveActivationStatus, houseMapByRobotKey, isActivationPending, rollbackBlock, trackedFromView,
} from '../multiMap';

const STATUS_POLL_MS = 2000;
const PREVIEW_POLL_MS = 2000;
const REQUEST_POLL_MS = 1000;
const MISSION_POLL_MS = 5000;
const SAVED_POLL_MS = 5000;

interface Props {
  lang: 'vi' | 'en';
  selectedHouse: HouseDetail | null;
}

type Failure = { message: string; code?: string };
const failure = (cause: unknown): Failure => cause instanceof ApiCodeError
  ? { message: cause.message, code: cause.code }
  : { message: cause instanceof Error ? cause.message : String(cause) };

type Confirm = { kind: 'stop' }
  | { kind: 'apply'; name: string; mapId: number }
  | { kind: 'rollback'; name: string; mapId: number }
  | { kind: 'register'; name: string };

const visible = () => document.visibilityState === 'visible';
const isAbort = (cause: unknown) => (cause as Error)?.name === 'AbortError';

const ErrorBox: React.FC<{ error: Failure | null }> = ({ error }) => error ? (
  <p role="alert" className="flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] leading-4 text-rose-700">
    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
    <span>{error.message}{error.code && <span className="ml-1 font-mono text-[10px] text-rose-500">({error.code})</span>}</span>
  </p>
) : null;

const Card: React.FC<{ title: string; icon: React.ReactNode; children: React.ReactNode; right?: React.ReactNode }> = ({ title, icon, children, right }) => (
  <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
    <div className="flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">{icon}{title}</h2>
      {right}
    </div>
    {children}
  </section>
);

const Hint: React.FC<{ reason: string | null }> = ({ reason }) => reason
  ? <p className="text-[10px] leading-4 text-slate-500">{reason}</p> : null;

export const MappingStudioPage: React.FC<Props> = ({ lang, selectedHouse }) => {
  const vi = lang === 'vi';
  const houseId = selectedHouse?.house.houseId ?? null;
  const isOwner = selectedHouse?.membership?.role === 'OWNER';
  const live = useLiveRobotStatus(houseId, houseId !== null);
  const robot = live.status;
  const robotId = robot?.robotId ?? null;

  const [studio, setStudio] = useState<MappingStudioStatus | null>(null);
  const [studioError, setStudioError] = useState<Failure | null>(null);
  const [activeMission, setActiveMission] = useState<MissionView | null>(null);
  const [savedMaps, setSavedMaps] = useState<SavedMapView[]>([]);
  const [preview, setPreview] = useState<{ url: string; width: number; height: number } | null>(null);
  const [previewMissing, setPreviewMissing] = useState(false);
  const [previewError, setPreviewError] = useState<Failure | null>(null);
  const [request, setRequest] = useState<OperationRequestView | null>(null);
  const [actionError, setActionError] = useState<Failure | null>(null);
  const [sending, setSending] = useState(false);
  const [registering, setRegistering] = useState<string | null>(null);
  const [registerResult, setRegisterResult] = useState<{ ok: boolean; message: string; code?: string } | null>(null);
  const houseMaps = useHouseMaps(houseId, houseId !== null);
  const [activationTarget, setActivationTarget] = useState<{ mapId: number; requestId: string | null } | null>(null);
  const [activationError, setActivationError] = useState<Failure | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [mapName, setMapName] = useState(() => defaultMapName());
  const [previewZoom, setPreviewZoom] = useState(PREVIEW_ZOOM_MIN);

  const modeView = robot?.mode ?? studio?.mode ?? null;
  const mode = effectiveMode(modeView);
  const mapping = mode.mode === 'MAPPING';
  const online = !!robot?.online;

  const refreshStudio = useCallback(async (signal?: AbortSignal) => {
    if (!houseId || !robotId) return;
    try {
      setStudio(await mappingStudioApi.getStatus(houseId, robotId, signal));
      setStudioError(null);
    } catch (cause) {
      if (!isAbort(cause)) setStudioError(failure(cause));
    }
  }, [houseId, robotId]);

  const refreshSaved = useCallback(async (signal?: AbortSignal) => {
    if (!houseId || !robotId) return;
    try { setSavedMaps(await mappingStudioApi.listSavedMaps(houseId, robotId, signal)); } catch { /* keep the last list */ }
  }, [houseId, robotId]);

  const refreshMissions = useCallback(async () => {
    if (!houseId || !robotId) return;
    try {
      const page = await missionApi.list(houseId, { page: 0, size: 20, robotId });
      setActiveMission(page.content.find(m => ACTIVE_MISSION_STATUSES.has(m.status)) ?? null);
    } catch {
      setActiveMission(null);
    }
  }, [houseId, robotId]);

  useEffect(() => {
    setStudio(null);
    setRequest(null);
    setSavedMaps([]);
    setActionError(null);
    setRegisterResult(null);
    setActivationTarget(null);
    setActivationError(null);
    if (!houseId || !robotId) return;
    const controller = new AbortController();
    refreshStudio(controller.signal);
    refreshSaved(controller.signal);
    refreshMissions();
    const timers = [
      window.setInterval(() => { if (visible()) refreshStudio(controller.signal); }, STATUS_POLL_MS),
      window.setInterval(() => { if (visible()) refreshSaved(controller.signal); }, SAVED_POLL_MS),
      window.setInterval(() => { if (visible()) refreshMissions(); }, MISSION_POLL_MS),
    ];
    return () => { timers.forEach(window.clearInterval); controller.abort(); };
  }, [houseId, robotId, refreshStudio, refreshSaved, refreshMissions]);

  const previewUrl = useRef<string | null>(null);
  const showPreview = (next: { url: string; width: number; height: number } | null) => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = next?.url ?? null;
    setPreview(next);
  };
  useEffect(() => () => { if (previewUrl.current) URL.revokeObjectURL(previewUrl.current); }, []);

  // Live OccupancyGrid preview, only while the Robot is in MAPPING mode.
  useEffect(() => {
    setPreviewMissing(false);
    setPreviewError(null);
    if (!houseId || !robotId || !mapping) {
      showPreview(null);
      return;
    }
    let stopped = false;
    const controller = new AbortController();
    const load = async () => {
      if (!visible()) return;
      try {
        const result = await mappingStudioApi.getPreview(houseId, robotId, controller.signal);
        if (stopped) return;
        setPreviewError(null);
        if (!result) { setPreviewMissing(true); return; }
        setPreviewMissing(false);
        const url = URL.createObjectURL(result.blob);
        const image = new Image();
        image.onload = () => {
          if (stopped) { URL.revokeObjectURL(url); return; }
          showPreview({ url, width: image.naturalWidth, height: image.naturalHeight });
        };
        image.onerror = () => URL.revokeObjectURL(url);
        image.src = url;
      } catch (cause) {
        if (!stopped && !isAbort(cause)) setPreviewError(failure(cause));
      }
    };
    load();
    const timer = window.setInterval(load, PREVIEW_POLL_MS);
    return () => { stopped = true; window.clearInterval(timer); controller.abort(); };
  }, [houseId, robotId, mapping]);

  // OPERATION_ACK: poll the shared request registry until it is terminal, and react to realtime ACKs.
  const requestPending = request?.status === 'SENT';
  useEffect(() => {
    if (!houseId || !robotId || !request || !requestPending) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      navigationApi.getLocalizationRequest(houseId, robotId, request.requestId, controller.signal).then(setRequest).catch(cause => {
        if (!isAbort(cause)) setActionError(failure(cause));
      });
    }, REQUEST_POLL_MS);
    return () => { window.clearInterval(timer); controller.abort(); };
  }, [houseId, robotId, request?.requestId, requestPending]);

  useEffect(() => {
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (!detail || detail.houseId !== houseId || (detail.robotId != null && robotId != null && detail.robotId !== robotId)) return;
      if (detail.eventType?.startsWith('mission.')) refreshMissions();
      if (detail.eventType === 'robot.operation.ack' && houseId && robotId && request
        && (!detail.data?.requestId || detail.data.requestId === request.requestId)) {
        navigationApi.getLocalizationRequest(houseId, robotId, request.requestId).then(setRequest).catch(() => {});
      }
    };
    window.addEventListener(REALTIME_EVENT, onRealtime as EventListener);
    return () => window.removeEventListener(REALTIME_EVENT, onRealtime as EventListener);
  }, [houseId, robotId, request?.requestId, refreshMissions]);

  const outcome = describeRequest(request, modeView);
  useEffect(() => {
    if (outcome?.final) { refreshStudio(); refreshSaved(); }
  }, [outcome?.final, outcome?.code]);

  const busyReason = activeMission ? `Robot đang có Mission #${activeMission.id} (${activeMission.status}) chưa kết thúc.` : null;
  const ctx: StudioContext = { hasRobot: !!robot, online, isOwner, mode: modeView, busyReason, requestPending };
  const block = (action: StudioAction, name?: string) => actionBlock(action, ctx, { name });
  const activation = houseMaps.activation;
  const activationPending = isActivationPending(activation);
  const gateCtx = { isOwner, activation, busyReason, mode: modeView };
  const activationCtx: StudioContext = { ...ctx, requestPending: requestPending || activationPending };
  /** Robot catalog Apply = activate the House Map registered with that robotMapKey. */
  const applyBlock = (name: string): string | null => {
    const houseMap = houseMapByRobotKey(houseMaps.maps, name);
    if (!houseMap) return 'Bản đồ này chưa được đăng ký vào House: đăng ký bundle đã lưu (hoặc nhập file) trước khi kích hoạt.';
    return actionBlock('activate', activationCtx) ?? activateBlock(houseMap, gateCtx);
  };
  const previousActive = houseMaps.maps.find(map => map.mapId === activation?.previousActiveMapId) ?? null;
  const houseRollbackBlock = actionBlock('activate', activationCtx) ?? rollbackBlock(gateCtx);
  const activationStatus = deriveActivationStatus(activation, activationTarget, modeView);

  const send = async (run: () => Promise<OperationRequestView>) => {
    setActionError(null);
    setSending(true);
    try {
      setRequest(await run());
    } catch (cause) {
      setActionError(failure(cause));
    } finally {
      setSending(false);
    }
  };

  const startMapping = () => {
    if (houseId && robotId && !block('start')) send(() => mappingStudioApi.startMapping(houseId, robotId));
  };
  const saveMap = () => {
    if (houseId && robotId && !block('save', mapName)) send(() => mappingStudioApi.saveMap(houseId, robotId, mapName));
  };

  const runConfirmed = async () => {
    const current = confirm;
    setConfirm(null);
    if (!current || !houseId || !robotId) return;
    if (current.kind === 'stop') await send(() => mappingStudioApi.stopMapping(houseId, robotId));
    else if (current.kind === 'apply' || current.kind === 'rollback') {
      setActivationError(null);
      setSending(true);
      try {
        const sent = current.kind === 'apply'
          ? await mappingApi.activateMap(houseId, current.mapId)
          : await mappingApi.rollbackActiveMap(houseId);
        setActivationTarget(trackedFromView(current.mapId, sent));
        await houseMaps.refresh();
      } catch (cause) {
        setActivationError(failure(cause));
      } finally {
        setSending(false);
      }
    } else {
      setRegistering(current.name);
      setRegisterResult(null);
      try {
        const created = await mappingStudioApi.registerSavedMap(houseId, robotId, current.name);
        mappingApi.clearCache(houseId);
        setRegisterResult({ ok: true, message: `Đã đăng ký "${current.name}" thành bản đồ mới của House${created?.mapName ? ` (${created.mapName})` : ''}. Zone/Endpoint của bản đồ mới đang trống; Active Map chưa thay đổi.` });
        await houseMaps.refresh();
        refreshStudio();
      } catch (cause) {
        const error = failure(cause);
        setRegisterResult({ ok: false, message: error.message, code: error.code });
      } finally {
        setRegistering(null);
      }
    }
  };

  const meta = studio?.preview ?? null;
  const metaMatchesImage = !!preview && !!meta && preview.width === Number(meta.width) && preview.height === Number(meta.height);
  const pose = online && robot?.source === 'MQTT' ? robot?.pose ?? null : null;
  const marker = metaMatchesImage ? projectPreviewPose(meta, pose) : null;
  const previewAgeS = meta?.ageMs != null ? meta.ageMs / 1000
    : meta?.receivedAt ? Math.max(0, (Date.now() - Date.parse(meta.receivedAt)) / 1000) : null;
  const gridState = previewState({
    online, mapping, hasPreview: !!preview, failed: !!previewError, ageSeconds: previewAgeS,
  });
  const lastResult = resultMessage(modeView?.lastResult);
  const maps = useMemo(() => [...(modeView?.maps ?? [])].sort(), [modeView?.maps]);
  const houseActive = houseMaps.activeMap;
  const otherMap = maps.find(name => name !== houseActive?.robotMapKey);
  const catalogHint = otherMap ? applyBlock(otherMap) : null;
  const loc = robot?.localization ?? null;
  const checklist = [
    { done: activation ? activation.consistent : !studio?.mapMismatch, label: 'Backend xác nhận Active Map của House khớp bản đồ Robot đang dùng (tên + SHA-256).' },
    { done: loc?.startPose === 'CONFIGURED', label: 'Đặt vị trí ban đầu (Initial Pose) và chọn "Lưu làm START pose".' },
    { done: loc?.status === 'READY', label: 'Nhìn Robot thật rồi bấm "Xác nhận định vị" (READY).' },
  ];

  if (!houseId) return <div className="p-8 text-sm text-slate-500">Vui lòng chọn một ngôi nhà.</div>;

  const modeTone = mode.state === 'FAILED' ? 'border-rose-200 bg-rose-50 text-rose-800'
    : mode.state === 'SWITCHING' ? 'border-amber-200 bg-amber-50 text-amber-800'
    : mapping ? 'border-violet-200 bg-violet-50 text-violet-800' : 'border-sky-200 bg-sky-50 text-sky-800';
  const actionButton = 'flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-4 text-xs text-slate-700 lg:p-6" data-testid="mapping-studio">
      <h1 className="sr-only">Mapping Studio</h1>
      {!isOwner && <p className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600"><Radar className="h-4 w-4 text-violet-600" />Chỉ OWNER được điều khiển SLAM và bản đồ. Bạn đang xem ở quyền MEMBER.</p>}
      {live.error && <ErrorBox error={{ message: live.error }} />}
      {!robot && !live.error && <p className="rounded-xl bg-slate-100 px-3 py-2 text-slate-600">Nhà chưa có Robot hoặc đang tải trạng thái Robot…</p>}

      {studio?.mapMismatch && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold leading-5 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Active Map của House khác bản đồ Robot đang dùng: Mission, Direct Goal và Initial Pose sẽ bị từ chối ROBOT_MAP_MISMATCH cho tới khi Robot áp dụng xong Active Map.
          <span className="font-mono font-normal"> (Active Map: {studio.houseMap?.robotMapKey ?? '—'} · Robot: {modeView?.activeMap ?? '—'})</span>
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card title="Chế độ Robot" icon={<Navigation className="h-4 w-4 text-sky-600" />}
            right={<span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${!robot ? 'bg-slate-100 text-slate-500' : online && mode.live ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {!robot ? '—' : !online ? 'Robot offline' : mode.live ? 'Trực tiếp' : 'Dữ liệu cũ'}
            </span>}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-lg border px-2 py-1 text-xs font-bold ${modeTone}`}>{MODE_LABELS[mode.mode] ?? mode.mode}</span>
              <span className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${modeTone}`}>
                {mode.state === 'SWITCHING' && <LoaderCircle className="mr-1 inline h-3 w-3 animate-spin" />}
                {MODE_STATE_LABELS[mode.state] ?? mode.state}
              </span>
              {!mode.reported && <span className="text-[10px] text-slate-500">Robot chưa báo chế độ (Robot cũ hoặc Mode Manager chưa có trạng thái) — coi là NAVIGATION.</span>}
              {mode.reported && !mode.live && <span className="text-[10px] text-amber-700">Trạng thái chế độ đã cũ; Backend coi như NAVIGATION cho tới khi Robot báo lại.</span>}
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:grid-cols-4">
              <div><dt className="text-slate-400">Bản đồ đang dùng</dt><dd className="font-mono font-semibold">{modeView?.activeMap ?? '—'}</dd></div>
              <div><dt className="text-slate-400">Bản đồ trước</dt><dd className="font-mono font-semibold">{modeView?.previousMap ?? '—'}</dd></div>
              <div><dt className="text-slate-400">Độ mới</dt><dd className="font-semibold">{modeView?.ageMs != null ? `${(modeView.ageMs / 1000).toFixed(1)} s` : '—'}</dd></div>
              <div><dt className="text-slate-400">Kết quả gần nhất</dt><dd className="font-mono font-semibold">{modeView?.lastResult ?? '—'}</dd></div>
            </dl>
            {lastResult && !outcome?.final && (
              <p className={`rounded-lg px-2.5 py-1.5 text-[11px] ${lastResult.tone === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>{lastResult.message}</p>
            )}
            {mode.state === 'FAILED' && <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">Robot báo lỗi chuyển chế độ. Kiểm tra Robot trước khi thử lại.</p>}

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={startMapping} disabled={!!block('start') || sending} title={block('start') ?? undefined}
                className={`${actionButton} bg-violet-600 text-white hover:bg-violet-700`}>
                {sending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}Bắt đầu SLAM
              </button>
              <button type="button" onClick={() => setConfirm({ kind: 'stop' })} disabled={!!block('stop') || sending} title={block('stop') ?? undefined}
                className={`${actionButton} border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100`}>
                <Square className="h-3.5 w-3.5" />Dừng SLAM
              </button>
            </div>
            <Hint reason={mapping ? block('stop') : block('start')} />
            {mapping && <p className="text-[10px] leading-4 text-slate-500">Thả điều khiển tay trước khi Dừng SLAM: Backend từ chối (TELEOP_ACTIVE) khi phiên Teleop còn quyền điều khiển.</p>}

            {request && outcome && (
              <div className={`rounded-lg px-2.5 py-2 text-[11px] leading-4 ${outcome.tone === 'success' ? 'bg-emerald-50 text-emerald-800' : outcome.tone === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-sky-50 text-sky-800'}`}>
                <span className="font-bold">{OPERATION_LABELS[request.operation as keyof typeof OPERATION_LABELS] ?? request.operation}: </span>
                {outcome.tone === 'pending' && <LoaderCircle className="mr-1 inline h-3 w-3 animate-spin" />}
                {outcome.message}
                {outcome.code && <span className="ml-1 font-mono text-[10px] opacity-70">({outcome.code})</span>}
              </div>
            )}
            <ErrorBox error={actionError} />
            <ErrorBox error={studioError} />
          </Card>

          <Card title="Bản đồ đang quét (OccupancyGrid)" icon={<MapIcon className="h-4 w-4 text-violet-600" />}
            right={<span className="flex items-center gap-2">
              <span data-testid="grid-state" className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                gridState === 'MAPPING' ? 'bg-emerald-50 text-emerald-700'
                : gridState === 'ERROR' ? 'bg-rose-50 text-rose-700'
                : gridState === 'STALE' || gridState === 'WAITING' ? 'bg-amber-50 text-amber-800'
                : 'bg-slate-100 text-slate-600'}`}>{PREVIEW_STATE_LABELS[gridState]}</span>
              {meta && mapping && <span className="font-mono text-[10px] text-slate-500">{meta.width}×{meta.height} px · {Number(meta.resolution).toFixed(3)} m/px{previewAgeS != null ? ` · ${previewAgeS.toFixed(1)} s` : ''}</span>}
            </span>}>
            {!mapping ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-slate-500">Bản đồ đang quét chỉ hiển thị khi Robot ở chế độ MAPPING.</p>
            ) : preview ? (
              <>
              <div className="relative mx-auto w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-300" style={{ aspectRatio: `${preview.width} / ${preview.height}` }}>
                {/* Image and marker share one transformed layer, so zooming can never move the Robot
                    relative to the map it is drawn on. */}
                <div className="absolute inset-0 origin-center transition-transform" style={{ transform: `scale(${previewZoom})` }}>
                  <img src={preview.url} alt="Bản đồ SLAM đang quét" className="absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />
                  {marker && (
                    <div className="pointer-events-none absolute h-0 w-0" style={{ left: `${marker.leftPct}%`, top: `${marker.topPct}%` }}>
                      <div className="absolute -left-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-sky-600 shadow"
                        style={{ transform: `rotate(${marker.rotationDeg}deg) scale(${1 / previewZoom})` }}>
                        <span className="block h-0 w-0 -translate-y-px border-x-[4px] border-b-[7px] border-x-transparent border-b-white" />
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" aria-label="Thu nhỏ" title="Thu nhỏ" disabled={previewZoom <= PREVIEW_ZOOM_MIN}
                  onClick={() => setPreviewZoom(zoomOut)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"><ZoomOut className="h-3.5 w-3.5" /></button>
                <button type="button" aria-label="Phóng to" title="Phóng to" disabled={previewZoom >= PREVIEW_ZOOM_MAX}
                  onClick={() => setPreviewZoom(zoomIn)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"><ZoomIn className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => setPreviewZoom(PREVIEW_ZOOM_MIN)}
                  title="Khớp toàn bộ bản đồ vào khung và đặt lại khung xem"
                  className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-50">
                  <Crosshair className="h-3 w-3" />Khớp khung / Đặt lại
                </button>
                <span data-testid="grid-zoom" className="font-mono text-[10px] text-slate-500">{previewZoom.toFixed(2)}x</span>
              </div>
              </>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-slate-500">
                {previewMissing ? 'Chưa có dữ liệu bản đồ.' : <><LoaderCircle className="mr-1 inline h-3.5 w-3.5 animate-spin" />Đang tải bản đồ đang quét…</>}
              </p>
            )}
            {mapping && preview && !marker && <p className="text-[10px] text-slate-500">Chưa vẽ được vị trí Robot (chưa có pose hoặc pose/metadata chưa khớp ảnh mới nhất).</p>}
            <ErrorBox error={previewError} />
          </Card>
        </div>

        <div className="space-y-4">
          {mapping && (
            <Card title="Điều khiển tay có giám sát" icon={<ShieldAlert className="h-4 w-4 text-amber-600" />}>
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-4 text-amber-900">
                Lệnh đi qua Backend (TELEOP) tới Gateway, không kết nối trực tiếp Robot. Collision monitor và watchdog vẫn hoạt động;
                thả nút/phím là Robot dừng. Luôn quan sát Robot thật khi lái.
              </p>
              <TeleopPad vi={vi} houseId={houseId} robotId={robotId} online={online}
                limits={robot?.teleop ?? null} disabledReason={block('teleop')} />
            </Card>
          )}

          <Card title="Lưu bản đồ" icon={<Save className="h-4 w-4 text-emerald-600" />}>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">Tên bản đồ</span>
              <input value={mapName} onChange={e => setMapName(e.target.value.trim())} disabled={!mapping || !isOwner} maxLength={48}
                className="h-9 w-full rounded-xl border border-slate-200 px-3 font-mono text-slate-800 outline-none focus:border-emerald-500 disabled:bg-slate-50" />
            </label>
            <p className="text-[10px] text-slate-500">3–48 ký tự: bắt đầu bằng chữ thường, chỉ gồm a-z, 0-9, “_”. Bản đồ đã lưu không bao giờ bị ghi đè.</p>
            <div className="flex gap-2">
              <button type="button" onClick={saveMap} disabled={!!block('save', mapName) || sending}
                className={`${actionButton} flex-1 bg-emerald-600 text-white hover:bg-emerald-700`}>
                <Save className="h-3.5 w-3.5" />Lưu bản đồ
              </button>
              <button type="button" onClick={() => setMapName(defaultMapName())} disabled={!mapping || !isOwner} title="Tên gợi ý theo thời gian"
                className={`${actionButton} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}><RefreshCw className="h-3.5 w-3.5" /></button>
            </div>
            <Hint reason={block('save', mapName)} />
          </Card>

          <Card title="Danh mục bản đồ trên Robot" icon={<MapIcon className="h-4 w-4 text-sky-600" />}>
            <p className="text-[10px] leading-4 text-slate-500">“Kích hoạt” dùng đường kích hoạt Active Map của House: bản đồ phải được đăng ký vào House (cùng tên), Robot kiểm tra SHA-256 và Backend chỉ đổi Active Map khi Robot xác nhận.</p>
            {maps.length === 0 ? <p className="text-slate-500">Robot chưa báo danh mục bản đồ.</p> : (
              <ul className="space-y-1.5">
                {maps.map(name => {
                  const houseMap = houseMapByRobotKey(houseMaps.maps, name);
                  const reason = applyBlock(name);
                  return (
                    <li key={name} className="flex items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono font-semibold text-slate-800">{name}</span>
                        <span className="block truncate text-[10px] text-slate-400">{houseMap ? `House: ${houseMap.mapName} (#${houseMap.mapId})` : 'Chưa đăng ký vào House'}</span>
                      </span>
                      {name === modeView?.activeMap && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">Robot đang dùng</span>}
                      {houseMap && houseMap.mapId === houseMaps.activeMapId && <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">Active Map</span>}
                      {houseMap && activation?.pending?.mapId === houseMap.mapId && activationPending && <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">Đang kích hoạt</span>}
                      <button type="button" onClick={() => houseMap && setConfirm({ kind: 'apply', name, mapId: houseMap.mapId })} disabled={!!reason || sending} title={reason ?? undefined}
                        className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-40">Kích hoạt</button>
                    </li>
                  );
                })}
              </ul>
            )}
            {previousActive && (
              <button type="button" onClick={() => setConfirm({ kind: 'rollback', name: previousActive.mapName, mapId: previousActive.mapId })} disabled={!!houseRollbackBlock || sending} title={houseRollbackBlock ?? undefined}
                className={`${actionButton} w-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}>
                <Undo2 className="h-3.5 w-3.5" />Khôi phục Active Map trước ({previousActive.mapName} · {previousActive.robotMapKey})
              </button>
            )}
            <Hint reason={catalogHint} />
            {activationStatus.phase !== 'idle' && (
              <div className={`rounded-lg px-2.5 py-2 text-[11px] leading-4 ${activationStatus.tone === 'success' ? 'bg-emerald-50 text-emerald-800' : activationStatus.tone === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-sky-50 text-sky-800'}`}>
                <span className="font-bold">Kích hoạt bản đồ: </span>
                {activationStatus.tone === 'pending' && <LoaderCircle className="mr-1 inline h-3 w-3 animate-spin" />}
                {activationStatus.message}
                {activationStatus.code && <span className="ml-1 font-mono text-[10px] opacity-70">({activationStatus.code})</span>}
              </div>
            )}
            <ErrorBox error={activationError} />
          </Card>

          <Card title="Bản đồ đã tải lên Backend" icon={<CloudUpload className="h-4 w-4 text-indigo-600" />}>
            {savedMaps.length === 0 ? <p className="text-slate-500">Chưa có bản đồ đã lưu nào được Robot tải lên.</p> : (
              <ul className="space-y-1.5">
                {savedMaps.map(saved => {
                  const registered = houseMapByRobotKey(houseMaps.maps, saved.name);
                  return (
                    <li key={saved.name} className="flex items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono font-semibold text-slate-800">{saved.name}</span>
                        <span className="block font-mono text-[10px] text-slate-400">{saved.width}×{saved.height} px · {Number(saved.resolution).toFixed(3)} m/px{saved.receivedAt ? ` · ${new Date(saved.receivedAt).toLocaleString('vi-VN')}` : ''}</span>
                      </span>
                      {registered ? (
                        <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700" title={`House Map #${registered.mapId}`}>Đã đăng ký: {registered.mapName}</span>
                      ) : (
                        <button type="button" onClick={() => setConfirm({ kind: 'register', name: saved.name })} disabled={!!block('register') || registering !== null}
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40">
                          {registering === saved.name ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : 'Đăng ký vào House'}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <Hint reason={savedMaps.length ? block('register') : null} />
            {registerResult && (
              <p className={`rounded-lg px-2.5 py-1.5 text-[11px] leading-4 ${registerResult.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
                {registerResult.message}{registerResult.code && <span className="ml-1 font-mono text-[10px] opacity-70">({registerResult.code})</span>}
              </p>
            )}
          </Card>

          {!mapping && (
            <Card title="Sau khi áp dụng bản đồ" icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}>
              <ol className="space-y-1.5">
                {checklist.map((item, index) => (
                  <li key={index} className={`flex items-start gap-2 text-[11px] leading-4 ${item.done ? 'text-emerald-700' : 'text-slate-700'}`}>
                    {item.done ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />}
                    <span>{index + 1}. {item.label}</span>
                  </li>
                ))}
              </ol>
              <a href="#navigation" className={`${actionButton} w-full border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100`}>
                <Navigation className="h-3.5 w-3.5" />Mở tab Điều hướng để đặt vị trí ban đầu
              </a>
            </Card>
          )}
        </div>
      </div>

      {confirm && (
        <ConfirmDialog confirm={confirm} onCancel={() => setConfirm(null)} onConfirm={runConfirmed} />
      )}
    </div>
  );
};

const CONFIRM_COPY: Record<Confirm['kind'], { title: string; action: string; tone: string }> = {
  stop: { title: 'Dừng SLAM?', action: 'Dừng SLAM', tone: 'bg-rose-600 hover:bg-rose-700' },
  apply: { title: 'Kích hoạt bản đồ làm Active Map?', action: 'Kích hoạt', tone: 'bg-sky-600 hover:bg-sky-700' },
  rollback: { title: 'Khôi phục Active Map trước?', action: 'Khôi phục', tone: 'bg-sky-600 hover:bg-sky-700' },
  register: { title: 'Đăng ký vào House?', action: 'Đăng ký', tone: 'bg-indigo-600 hover:bg-indigo-700' },
};

const ConfirmDialog: React.FC<{ confirm: Confirm; onCancel: () => void; onConfirm: () => void }> = ({ confirm, onCancel, onConfirm }) => {
  const copy = CONFIRM_COPY[confirm.kind];
  const name = confirm.kind === 'stop' ? null : confirm.name;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4" role="presentation"
      onMouseDown={event => { if (event.target === event.currentTarget) onCancel(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="mapping-confirm-title" className="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-700 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <h2 id="mapping-confirm-title" className="text-sm font-bold text-slate-900">{copy.title}</h2>
          <button type="button" onClick={onCancel} aria-label="Đóng" className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        {name && <p className="font-mono font-semibold text-slate-800">{name}</p>}
        {confirm.kind === 'stop' && <p className="leading-5">Robot sẽ dừng SLAM và quay lại chế độ NAVIGATION. <b>Bản đồ đang quét chưa lưu sẽ bị hủy.</b> Hãy lưu bản đồ trước nếu muốn giữ.</p>}
        {(confirm.kind === 'apply' || confirm.kind === 'rollback') && (
          <ul className="list-disc space-y-1 pl-4 leading-5">
            {ACTIVATION_NOTES.map(note => <li key={note}>{note}</li>)}
          </ul>
        )}
        {confirm.kind === 'register' && (
          <p className="leading-5">Tạo một bản đồ <b>mới</b> trong danh sách bản đồ của nhà từ bundle này (Zone/Endpoint trống). Không xóa hay thay thế bản đồ nào; Active Map không đổi cho tới khi bạn kích hoạt bản đồ mới.</p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onCancel} className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50">Hủy</button>
          <button type="button" onClick={onConfirm} className={`rounded-xl px-4 py-2 font-bold text-white ${copy.tone}`}>{copy.action}</button>
        </div>
      </section>
    </div>
  );
};
