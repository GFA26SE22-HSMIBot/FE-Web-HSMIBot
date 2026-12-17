import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LoaderCircle, MapPin, Play, Radio, RefreshCw, Square,
} from 'lucide-react';
import { Language } from '../../../types';
import { SimulationWorkspaceSkeleton } from '../../../components/ui/SkeletonShimmer';
import { describeError } from '../../../services/apiErrors';
import { EndpointView, MapView, ZoneView, mappingApi } from '../../../services/mappingApi';
import {
  MissionEventView, MissionExecutionView, MissionView, missionApi,
} from '../../../services/missionApi';
import { WorkflowDefinition, workflowApi } from '../../../services/workflowApi';
import { formatEventType } from '../missionEndUserCopy';
import { SlamCanvas } from '../../mapping/components/SlamCanvas';
import { GazeboClassroomView } from './GazeboClassroomView';
import { useLiveRobotStatus } from '../../mapping/hooks/useLiveRobotStatus';
import { ToastViewport, useNotice } from './WorkflowPanels';
import { REALTIME_EVENT, REALTIME_RESYNC, REALTIME_STATE } from '../../../services/realtimeClient';
import {
  ACTIVE_MISSION_STATUSES,
  WorkstationMode,
  canvasPlan,
  canvasPose,
  formatBatteryPercent,
  GAZEBO_SIM_MAP,
  GAZEBO_SPAWN_POSE,
  gatewayReady,
  readWorkstationMode,
  robotStateLabel,
  writeWorkstationMode,
} from '../simulationWorkspace';

const POLL_MS = 1000;
const terminal = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);

export const SimulationWorkspacePanel: React.FC<{
  houseId: number;
  lang: Language;
  isOwner: boolean;
}> = ({ houseId, lang, isOwner }) => {
  const vi = lang === 'vi';
  const { toasts, dismiss, setNotice } = useNotice();
  const live = useLiveRobotStatus(houseId, true);
  const status = live.status;
  const plan = canvasPlan(status);
  const ready = gatewayReady(status);

  const [mode, setMode] = useState<WorkstationMode>(readWorkstationMode);
  const [map, setMap] = useState<MapView | null>(null);
  const [zones, setZones] = useState<ZoneView[]>([]);
  const [endpoints, setEndpoints] = useState<EndpointView[]>([]);
  const [rasterUrl, setRasterUrl] = useState<string | null>(null);
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState('');
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);
  const [workflowId, setWorkflowId] = useState('');
  const [missionName, setMissionName] = useState(vi ? 'Tuần tra mô phỏng' : 'Simulation patrol');
  const [missions, setMissions] = useState<MissionView[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [execution, setExecution] = useState<MissionExecutionView | null>(null);
  const [events, setEvents] = useState<MissionEventView[]>([]);
  const [busy, setBusy] = useState<'start' | 'cancel' | null>(null);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [zoomLevel, setZoomLevel] = useState(0.95);
  const [wssConnected, setWssConnected] = useState(false);

  const selected = missions.find((item) => item.id === selectedId) || null;
  const robotId = status?.robotId;
  const selectedWorkflow = workflows.find((item) => String(item.workflowId) === workflowId);
  const canOperate = true;
  const battery = formatBatteryPercent(status?.batteryLevel);
  const state = robotStateLabel(status, selected?.status);

  const selectMode = (next: WorkstationMode) => {
    setMode(next);
    writeWorkstationMode(next);
  };

  useEffect(() => {
    let current = true;
    let blob: string | null = null;
    setMapLoading(true);
    setMapError('');
    mappingApi.getMap(houseId).then(async (houseMap) => {
      if (!current) return;
      setMap(houseMap);
      const [zoneList, endpointList, image] = await Promise.all([
        mappingApi.listZones(houseMap.mapId).catch(() => [] as ZoneView[]),
        mappingApi.listEndpoints(houseMap.mapId).catch(() => [] as EndpointView[]),
        mappingApi.getMapImageBlobUrl(houseMap.mapId).catch(() => null),
      ]);
      if (!current) return;
      setZones(zoneList);
      setEndpoints(endpointList);
      blob = image;
      setRasterUrl(image);
    }).catch((cause: unknown) => {
      if (current) setMapError(cause instanceof Error ? cause.message : (vi ? 'Không tải được bản đồ.' : 'Could not load the map.'));
    }).finally(() => {
      if (current) setMapLoading(false);
    });
    workflowApi.list(houseId, 0, 100, 'ACTIVE').then((page) => {
      if (!current) return;
      const active = page.items || page.content || [];
      setWorkflows(active);
      setWorkflowId((previous) => previous || (active[0] ? String(active[0].workflowId) : ''));
    }).catch(() => { if (current) setWorkflows([]); });
    return () => {
      current = false;
      if (blob) URL.revokeObjectURL(blob);
    };
  }, [houseId, vi]);

  const refreshMissions = useCallback(async (signal?: AbortSignal) => {
    const page = await missionApi.list(houseId, { page: 0, size: 30 });
    if (signal?.aborted) return;
    const active = new Set(ACTIVE_MISSION_STATUSES.split(','));
    const items = (page.content || []).filter((item) => active.has(item.status));
    setMissions(items);
    setSelectedId((previous) => {
      if (previous && items.some((item) => item.id === previous)) return previous;
      return items[0]?.id ?? null;
    });
  }, [houseId]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    const tick = async () => {
      if (document.visibilityState === 'visible') {
        try {
          await refreshMissions(controller.signal);
        } catch {
          /* keep last list */
        }
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [refreshMissions]);

  useEffect(() => {
    const onState = (event: Event) => setWssConnected(!!(event as CustomEvent).detail?.connected);
    const onRealtime = () => { void refreshMissions(); };
    window.addEventListener(REALTIME_STATE, onState as EventListener);
    window.addEventListener(REALTIME_RESYNC, onRealtime);
    window.addEventListener(REALTIME_EVENT, onRealtime);
    return () => {
      window.removeEventListener(REALTIME_STATE, onState as EventListener);
      window.removeEventListener(REALTIME_RESYNC, onRealtime);
      window.removeEventListener(REALTIME_EVENT, onRealtime);
    };
  }, [refreshMissions]);

  useEffect(() => {
    if (!selectedId) {
      setExecution(null);
      setEvents([]);
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (document.visibilityState === 'visible') {
        try {
          const [detail, eventPage] = await Promise.all([
            missionApi.execution(selectedId),
            missionApi.listEvents(houseId, 0, 30),
          ]);
          if (!stopped) {
            setExecution(detail);
            setEvents((eventPage.content || []).filter((event) => event.missionId === selectedId));
            setMissions((current) => current.map((item) => (
              item.id === selectedId ? { ...item, status: detail.status, errorMessage: item.errorMessage } : item
            )));
          }
        } catch {
          /* keep last execution */
        }
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [houseId, selectedId]);

  const startMission = async () => {
    if (!canOperate || !robotId || !selectedWorkflow) return;
    setBusy('start');
    try {
      const created = await missionApi.create(houseId, {
        robotId,
        name: missionName.trim() || (vi ? 'Tuần tra mô phỏng' : 'Simulation patrol'),
        type: selectedWorkflow.workflowType || 'PATROL',
        priority: 50,
        triggerType: 'MANUAL',
        workflowId: selectedWorkflow.workflowId,
      });
      const started = await missionApi.start(created.id);
      setSelectedId(started.id);
      setNotice({ ok: true, text: vi ? `Đã bắt đầu nhiệm vụ "${started.name}".` : `Started mission "${started.name}".` });
      await refreshMissions();
    } catch (cause: unknown) {
      setNotice({ ok: false, text: cause instanceof Error ? cause.message : (vi ? 'Không bắt đầu được nhiệm vụ.' : 'Could not start the mission.') });
    } finally {
      setBusy(null);
    }
  };

  const cancelMission = async () => {
    if (!canOperate || !selectedId) return;
    setBusy('cancel');
    try {
      await missionApi.cancel(selectedId);
      setNotice({ ok: true, text: vi ? 'Đã gửi yêu cầu hủy.' : 'Cancel requested.' });
    } catch (cause: unknown) {
      setNotice({ ok: false, text: cause instanceof Error ? cause.message : (vi ? 'Không hủy được nhiệm vụ.' : 'Could not cancel the mission.') });
    } finally {
      setBusy(null);
    }
  };

  const steps = execution?.steps ?? [];
  const done = steps.filter((step) => step.status === 'COMPLETED' || step.status === 'SUCCEEDED').length;
  const currentStep = steps.find((step) => !terminal.has(step.status) && step.status !== 'PENDING' && step.status !== 'SKIPPED')
    || steps.find((step) => step.status === 'PENDING');

  const gazeboMode = mode === 'SIMULATION';
  const livePose = canvasPose(status);
  const shownPose = gazeboMode ? (livePose ?? GAZEBO_SPAWN_POSE) : livePose;
  const displayMap = gazeboMode ? GAZEBO_SIM_MAP : map;
  const displayRaster = gazeboMode ? GAZEBO_SIM_MAP.imageUrl : rasterUrl;
  const displayZones = gazeboMode ? [] : zones;
  const displayEndpoints = gazeboMode ? [] : endpoints;



  return (
    <div className="space-y-4">
      <ToastViewport toasts={toasts} onDismiss={dismiss} vi={vi} />


      {live.error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{live.error}</p>
      )}

      {!gazeboMode && mapLoading && !map && !mapError ? (
        <SimulationWorkspaceSkeleton ariaLabel={vi ? 'Đang tải không gian mô phỏng…' : 'Loading simulation workspace…'} />
      ) : (
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">{vi ? 'Bản đồ & vị trí robot' : 'Map and robot position'}</h2>
              <p className="text-[11px] text-slate-500">{displayMap?.mapName || (mapError || (vi ? 'Chưa có bản đồ.' : 'No map.'))}</p>
            </div>
            {!gazeboMode && (
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setZoomLevel((value) => Math.min(2.4, value + 0.15))} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">+</button>
                <button type="button" onClick={() => setZoomLevel((value) => Math.max(0.4, value - 0.15))} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">−</button>
                <button type="button" onClick={() => { setZoomLevel(0.95); setPanOffset({ x: 0, y: 0 }); }} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">{vi ? 'Đặt lại' : 'Reset'}</button>
              </div>
            )}
          </div>
          <div
            className="relative h-[520px] bg-slate-100"
            onPointerDown={gazeboMode ? undefined : (event) => {
              const origin = { x: event.clientX - panOffset.x, y: event.clientY - panOffset.y };
              const move = (next: PointerEvent) => setPanOffset({ x: next.clientX - origin.x, y: next.clientY - origin.y });
              const up = () => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
              };
              window.addEventListener('pointermove', move);
              window.addEventListener('pointerup', up);
            }}
          >
            {gazeboMode && shownPose ? (
              <GazeboClassroomView pose={shownPose} live={!!livePose} plan={plan} vi={vi} />
            ) : displayMap ? (
              <SlamCanvas
                mapRasterUrl={displayRaster}
                backendMap={displayMap}
                backendZones={displayZones}
                backendEndpoints={displayEndpoints}
                panOffset={panOffset}
                zoomLevel={zoomLevel}
                mapRotation={0}
                isDragging={false}
                robotPose={shownPose}
                isRobotLive={!!livePose}
                robotPlan={plan}
                isReadOnly
                showFurniture={false}
                showDimensions={false}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">{mapError || (vi ? 'Đang tải bản đồ…' : 'Loading map…')}</div>
            )}
            {gazeboMode && !livePose && displayMap && (
              <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200">
                {vi
                  ? 'Robot đang ở vị trí khởi đầu mô phỏng. Vị trí trên bản đồ sẽ tự động cập nhật khi hệ thống nhận được tín hiệu từ robot.'
                  : 'The robot is at the starting point. The marker follows updates once a map position arrives.'}
              </div>
            )}
          </div>

        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <h2 className="text-sm font-bold text-slate-900">{vi ? 'Chạy nhiệm vụ' : 'Run mission'}</h2>
            <label className="mt-3 block text-[11px] font-semibold text-slate-500">{vi ? 'Quy trình' : 'Workflow'}</label>
            <select
              value={workflowId}
              onChange={(event) => setWorkflowId(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">{vi ? '— Chọn quy trình đang bật —' : '— Select an active workflow —'}</option>
              {workflows.map((item) => (
                <option key={item.workflowId} value={item.workflowId}>
                  {item.name} · v{item.versionNo}
                </option>
              ))}
            </select>
            {workflows.length === 0 && (
              <p className="mt-1 text-[11px] text-slate-500">
                {isOwner
                  ? (vi ? 'Ngôi nhà này chưa có quy trình nào đang bật. Hãy kích hoạt một quy trình trước khi chạy thử.' : 'This house has no active workflow. Activate one before running.')
                  : (vi ? 'Ngôi nhà này chưa có quy trình nào đang bật để chạy.' : 'This house has no active workflow to run.')}
              </p>
            )}
            <input
              value={missionName}
              onChange={(event) => setMissionName(event.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={!canOperate || !ready || !robotId || !selectedWorkflow || busy !== null}
                onClick={startMission}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {busy === 'start' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                {vi ? 'Bắt đầu' : 'Start'}
              </button>
              <button
                type="button"
                disabled={!canOperate || !selected || terminal.has(selected.status) || busy !== null}
                onClick={cancelMission}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700 disabled:opacity-50"
              >
                <Square className="h-3.5 w-3.5" />
                {vi ? 'Dừng' : 'Stop'}
              </button>
            </div>
            {!ready && (
              <p className="mt-2 text-[11px] text-amber-800">
                {vi ? 'Đang chờ robot kết nối trực tuyến.' : 'Wait until the robot is online.'}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">{vi ? 'Nhiệm vụ đang mở' : 'Open missions'}</h2>
              <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <div className="mt-2 space-y-1.5">
              {missions.length === 0 ? (
                <p className="text-xs text-slate-500">{vi ? 'Chưa có nhiệm vụ nào đang chờ hoặc đang chạy.' : 'No queued or running missions.'}</p>
              ) : missions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${
                    item.id === selectedId ? 'bg-sky-50 ring-1 ring-sky-200' : 'hover:bg-slate-50'
                  }`}
                >
                  <span className="font-semibold text-slate-800">{item.name}</span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {({
                      QUEUED: vi ? 'Đang chờ' : 'Queued',
                      RUNNING: vi ? 'Đang chạy' : 'Running',
                      PAUSED: vi ? 'Tạm dừng' : 'Paused',
                      COMPLETED: vi ? 'Hoàn thành' : 'Completed',
                      FAILED: vi ? 'Thất bại' : 'Failed',
                      CANCELLED: vi ? 'Đã hủy' : 'Cancelled',
                      CANCEL_REQUESTED: vi ? 'Đang dừng' : 'Canceling',
                      RECONCILING: vi ? 'Đang xác minh' : 'Reconciling',
                    } as Record<string, string>)[item.status] ?? (vi ? 'Đang cập nhật' : item.status)}
                  </span>
                </button>
              ))}
            </div>
            {selected?.errorMessage && (
              <p className="mt-2 rounded-lg bg-rose-50 px-2 py-1.5 text-[11px] text-rose-700">{describeError(selected.errorMessage, vi)?.message}</p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <MapPin className="h-4 w-4 text-sky-600" />
              {vi ? 'Tiến trình bước' : 'Step progress'}
            </h2>
            <p className="mt-1 text-[11px] text-slate-500">
              {currentStep
                ? `${({
                    MOVE_TO_POINT: vi ? 'Di chuyển tới điểm' : 'Move to point',
                    PATROL_ZONE: vi ? 'Tuần tra khu vực' : 'Patrol zone',
                    DOCK: vi ? 'Về trạm sạc' : 'Return to dock',
                    WAIT: vi ? 'Chờ' : 'Wait',
                    CHECK_IF: vi ? 'Kiểm tra điều kiện' : 'Check condition',
                    READ_ENVIRONMENT: vi ? 'Đo môi trường' : 'Read environment',
                    ANALYZE_VISION: vi ? 'Quan sát bằng camera' : 'Analyze vision',
                    CAPTURE_MEDIA: vi ? 'Chụp ảnh' : 'Take photo',
                    PLAY_AUDIO: vi ? 'Phát loa' : 'Play audio',
                    LOG_EVENT: vi ? 'Ghi nhận sự kiện' : 'Log event',
                    PUSH_ALERT: vi ? 'Gửi cảnh báo' : 'Push alert',
                  } as Record<string, string>)[currentStep.action] ?? currentStep.action} · ${({
                    PENDING: vi ? 'Chờ thực hiện' : 'Pending',
                    RUNNING: vi ? 'Đang chạy' : 'Running',
                    SUCCEEDED: vi ? 'Hoàn thành' : 'Succeeded',
                    COMPLETED: vi ? 'Hoàn thành' : 'Completed',
                    FAILED: vi ? 'Thất bại' : 'Failed',
                    SKIPPED: vi ? 'Đã bỏ qua' : 'Skipped',
                    CANCELLED: vi ? 'Đã hủy' : 'Cancelled',
                  } as Record<string, string>)[currentStep.status] ?? (vi ? 'Đang cập nhật' : currentStep.status)}`
                : (vi ? 'Chưa có bước đang chạy.' : 'No active step.')}
              {steps.length ? ` · ${done}/${steps.length}` : ''}
            </p>
            <ol className="mt-2 max-h-48 space-y-1 overflow-y-auto">
              {steps.map((step) => (
                <li key={step.id} className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
                  <div className="flex justify-between gap-2 font-semibold text-slate-800">
                    <span>{step.sequenceNo}. {({
                      MOVE_TO_POINT: vi ? 'Di chuyển tới điểm' : 'Move to point',
                      PATROL_ZONE: vi ? 'Tuần tra khu vực' : 'Patrol zone',
                      DOCK: vi ? 'Về trạm sạc' : 'Return to dock',
                      WAIT: vi ? 'Chờ' : 'Wait',
                      CHECK_IF: vi ? 'Kiểm tra điều kiện' : 'Check condition',
                      READ_ENVIRONMENT: vi ? 'Đo môi trường' : 'Read environment',
                      ANALYZE_VISION: vi ? 'Quan sát bằng camera' : 'Analyze vision',
                      CAPTURE_MEDIA: vi ? 'Chụp ảnh' : 'Take photo',
                      PLAY_AUDIO: vi ? 'Phát loa' : 'Play audio',
                      LOG_EVENT: vi ? 'Ghi nhận sự kiện' : 'Log event',
                      PUSH_ALERT: vi ? 'Gửi cảnh báo' : 'Push alert',
                    } as Record<string, string>)[step.action] ?? step.action}</span>
                    <span className="text-slate-500">{({
                      PENDING: vi ? 'Chờ thực hiện' : 'Pending',
                      RUNNING: vi ? 'Đang chạy' : 'Running',
                      SUCCEEDED: vi ? 'Hoàn thành' : 'Succeeded',
                      COMPLETED: vi ? 'Hoàn thành' : 'Completed',
                      FAILED: vi ? 'Thất bại' : 'Failed',
                      SKIPPED: vi ? 'Đã bỏ qua' : 'Skipped',
                      CANCELLED: vi ? 'Đã hủy' : 'Cancelled',
                    } as Record<string, string>)[step.status] ?? (vi ? 'Đang cập nhật' : step.status)}</span>
                  </div>
                  {step.errorMessage && <div className="mt-0.5 text-rose-700">{describeError(step.errorMessage, vi)?.message ?? step.errorMessage}</div>}
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Radio className="h-4 w-4 text-sky-600" />
              {vi ? 'Sự kiện' : 'Events'}
            </h2>
            <ol className="mt-2 max-h-40 space-y-1 overflow-y-auto text-[11px] text-slate-600">
              {events.length === 0 ? (
                <li>{vi ? 'Chưa có sự kiện nào cho nhiệm vụ này.' : 'No events recorded for this mission.'}</li>
              ) : events.map((event) => (
                <li key={event.id}>
                  <span className="font-semibold text-slate-800">{event.title || formatEventType(event.eventType, vi)}</span>
                  {event.title && event.message ? ` · ${event.message}` : ''}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
      )}
    </div>
  );
};
