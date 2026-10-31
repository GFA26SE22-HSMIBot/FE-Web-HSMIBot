import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, LoaderCircle, MapPin, Play, Radio, RefreshCw, Square,
} from 'lucide-react';
import { Language } from '../../../types';
import { EndpointView, MapView, ZoneView, mappingApi } from '../../../services/mappingApi';
import {
  MissionBindingView, MissionEventView, MissionExecutionView, MissionView, missionApi,
} from '../../../services/missionApi';
import { SlamCanvas } from '../../mapping/components/SlamCanvas';
import { useLiveRobotStatus } from '../../mapping/hooks/useLiveRobotStatus';
import { ToastViewport, useNotice } from './WorkflowPanels';
import { REALTIME_EVENT, REALTIME_RESYNC, REALTIME_STATE } from '../../../services/realtimeClient';
import {
  ACTIVE_MISSION_STATUSES,
  WorkstationMode,
  canvasPlan,
  canvasPose,
  formatBatteryPercent,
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
  const pose = canvasPose(status);
  const plan = canvasPlan(status);
  const ready = gatewayReady(status);

  const [mode, setMode] = useState<WorkstationMode>(readWorkstationMode);
  const [map, setMap] = useState<MapView | null>(null);
  const [zones, setZones] = useState<ZoneView[]>([]);
  const [endpoints, setEndpoints] = useState<EndpointView[]>([]);
  const [rasterUrl, setRasterUrl] = useState<string | null>(null);
  const [mapError, setMapError] = useState('');
  const [bindings, setBindings] = useState<MissionBindingView[]>([]);
  const [bindingId, setBindingId] = useState('');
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
  const selectedBinding = bindings.find((item) => String(item.bindingId) === bindingId);
  const canOperate = isOwner || !!selectedBinding?.memberExecutionEnabled;
  const battery = formatBatteryPercent(status?.batteryLevel);
  const state = robotStateLabel(status, selected?.status);

  const selectMode = (next: WorkstationMode) => {
    setMode(next);
    writeWorkstationMode(next);
  };

  useEffect(() => {
    let current = true;
    let blob: string | null = null;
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
    });
    missionApi.listBindings(houseId).then((page) => {
      if (!current) return;
      const enabled = (page.content || []).filter((item) => item.enabled);
      setBindings(enabled);
      setBindingId((previous) => previous || (enabled[0] ? String(enabled[0].bindingId) : ''));
    }).catch(() => { if (current) setBindings([]); });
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
    if (!canOperate || !robotId || !bindingId) return;
    setBusy('start');
    try {
      const created = await missionApi.create(houseId, {
        robotId,
        name: missionName.trim() || (vi ? 'Tuần tra mô phỏng' : 'Simulation patrol'),
        type: 'PATROL',
        priority: 50,
        triggerType: 'MANUAL',
        bindingId: Number(bindingId),
      });
      const started = await missionApi.start(created.id);
      setSelectedId(started.id);
      setNotice({ ok: true, text: vi ? `Đã bắt đầu nhiệm vụ #${started.id}.` : `Started mission #${started.id}.` });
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

  const hint = useMemo(() => {
    if (mode === 'SIMULATION') {
      return vi
        ? 'Web không khởi động Gazebo. Chạy ops/sim/hsmibot-sim.sh trên máy mô phỏng và tắt FULL Gateway trên Pi (cùng MQTT client hsmibot-robot).'
        : 'The web app does not start Gazebo. Run ops/sim/hsmibot-sim.sh on the sim workstation and stop the Pi FULL Gateway (same MQTT client hsmibot-robot).';
    }
    return vi
      ? 'Chế độ robot thật: tắt SIM Gateway. Chỉ Pi được giữ phiên MQTT hsmibot-robot.'
      : 'Real-robot mode: stop the SIM Gateway. Only the Pi may hold the hsmibot-robot MQTT session.';
  }, [mode, vi]);

  return (
    <div className="space-y-4">
      <ToastViewport toasts={toasts} onDismiss={dismiss} vi={vi} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          {(['SIMULATION', 'REAL_ROBOT'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => selectMode(value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ring-1 ${
                mode === value
                  ? 'bg-sky-600 text-white ring-sky-600'
                  : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {value === 'SIMULATION' ? (vi ? 'Mô phỏng' : 'Simulation') : (vi ? 'Robot thật' : 'Real robot')}
            </button>
          ))}
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${ready ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
            {ready ? (vi ? 'READY' : 'READY') : (vi ? 'CHƯA SẴN SÀNG' : 'NOT READY')}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">{state}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
          <span>WSS {wssConnected ? 'live' : '—'}</span>
          <span>MQTT {status?.source === 'MQTT' && status.online ? 'live' : '—'}</span>
          <span>{vi ? 'Pin' : 'Battery'} {battery}</span>
          <span>graphReady {status?.navigation?.graphReady ? 'true' : 'false'}</span>
        </div>
      </div>

      <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">{hint}</p>
      {live.error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{live.error}</p>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">{vi ? 'Bản đồ & vị trí robot' : 'Map and robot pose'}</h2>
              <p className="text-[11px] text-slate-500">{map?.mapName || (mapError || (vi ? 'Chưa có bản đồ nhà.' : 'No house map.'))}</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setZoomLevel((value) => Math.min(2.4, value + 0.15))} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">+</button>
              <button type="button" onClick={() => setZoomLevel((value) => Math.max(0.4, value - 0.15))} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">−</button>
              <button type="button" onClick={() => { setZoomLevel(0.95); setPanOffset({ x: 0, y: 0 }); }} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">{vi ? 'Reset' : 'Reset'}</button>
            </div>
          </div>
          <div
            className="relative h-[520px] bg-slate-100"
            onPointerDown={(event) => {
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
            {map ? (
              <SlamCanvas
                mapRasterUrl={rasterUrl}
                backendMap={map}
                backendZones={zones}
                backendEndpoints={endpoints}
                panOffset={panOffset}
                zoomLevel={zoomLevel}
                mapRotation={0}
                isDragging={false}
                robotPose={pose}
                isRobotLive={!!pose}
                robotPlan={plan}
                isReadOnly
                showFurniture={false}
                showDimensions={false}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">{mapError || (vi ? 'Đang tải bản đồ…' : 'Loading map…')}</div>
            )}
            {!pose && map && (
              <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200">
                {vi
                  ? 'Chưa có dữ liệu mô phỏng. Marker robot chỉ hiện khi Backend nhận pose frame map từ telemetry MQTT.'
                  : 'No simulation data yet. The robot marker appears only after Backend receives a map-frame pose from MQTT telemetry.'}
              </div>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 border-t border-slate-100 px-4 py-3 text-[11px] text-slate-600">
            <div>
              <div className="font-semibold text-slate-500">{vi ? 'Vị trí' : 'Pose'}</div>
              <div className="font-mono">{pose ? `${pose.x.toFixed(2)}, ${pose.y.toFixed(2)}, ${pose.heading.toFixed(2)}` : '—'}</div>
            </div>
            <div>
              <div className="font-semibold text-slate-500">{vi ? 'Robot' : 'Robot'}</div>
              <div className="font-mono">#{robotId ?? '—'}</div>
            </div>
            <div>
              <div className="font-semibold text-slate-500">{vi ? 'Đường đi Nav2' : 'Nav2 plan'}</div>
              <div>{plan ? `${plan.length} pts` : '—'}</div>
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <h2 className="text-sm font-bold text-slate-900">{vi ? 'Chạy nhiệm vụ' : 'Run mission'}</h2>
            <label className="mt-3 block text-[11px] font-semibold text-slate-500">{vi ? 'Liên kết quy trình' : 'Workflow binding'}</label>
            <select
              value={bindingId}
              onChange={(event) => setBindingId(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">{vi ? '— Chọn binding ACTIVE —' : '— Select an enabled binding —'}</option>
              {bindings.map((item) => (
                <option key={item.bindingId} value={item.bindingId}>
                  {item.workflowName || `#${item.workflowId}`} · v{item.versionNo ?? '—'}
                </option>
              ))}
            </select>
            <input
              value={missionName}
              onChange={(event) => setMissionName(event.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={!canOperate || !ready || !robotId || !bindingId || busy !== null}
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
                {vi ? 'Chờ MQTT online và graphReady từ telemetry (không giả lập chuyển động trên Web).' : 'Wait for MQTT online and graphReady from telemetry (the web app does not animate the robot).'}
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
                <p className="text-xs text-slate-500">{vi ? 'Không có nhiệm vụ QUEUED/RUNNING.' : 'No queued or running missions.'}</p>
              ) : missions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${
                    item.id === selectedId ? 'bg-sky-50 ring-1 ring-sky-200' : 'hover:bg-slate-50'
                  }`}
                >
                  <span className="font-semibold text-slate-800">#{item.id} {item.name}</span>
                  <span className="font-mono text-[10px] text-slate-500">{item.status}</span>
                </button>
              ))}
            </div>
            {selected?.errorMessage && (
              <p className="mt-2 rounded-lg bg-rose-50 px-2 py-1.5 text-[11px] text-rose-700">{selected.errorMessage}</p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <MapPin className="h-4 w-4 text-sky-600" />
              {vi ? 'Tiến trình bước' : 'Step progress'}
            </h2>
            <p className="mt-1 text-[11px] text-slate-500">
              {currentStep ? `${currentStep.action} · ${currentStep.status}` : (vi ? 'Chưa có bước đang chạy.' : 'No active step.')}
              {steps.length ? ` · ${done}/${steps.length}` : ''}
            </p>
            <ol className="mt-2 max-h-48 space-y-1 overflow-y-auto">
              {steps.map((step) => (
                <li key={step.id} className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
                  <div className="flex justify-between gap-2 font-semibold text-slate-800">
                    <span>{step.sequenceNo}. {step.action}</span>
                    <span className="font-mono text-slate-500">{step.status}</span>
                  </div>
                  {step.errorMessage && <div className="mt-0.5 text-rose-700">{step.errorMessage}</div>}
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
                <li>{vi ? 'Chưa có sự kiện Backend cho nhiệm vụ này.' : 'No Backend events for this mission.'}</li>
              ) : events.map((event) => (
                <li key={event.id}>
                  <span className="font-semibold text-slate-800">{event.eventType}</span>
                  {event.title ? ` · ${event.title}` : ''}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>

      <p className="flex items-start gap-2 text-[11px] text-slate-500">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {vi
          ? 'Pose và plan lấy từ GET /robots/status (MQTT telemetry). Mission đi REST → Backend → MQTT v2. Trình duyệt không gửi goal Nav2 và không Pause.'
          : 'Pose and plan come from GET /robots/status (MQTT telemetry). Missions use REST → Backend → MQTT v2. The browser does not send Nav2 goals and does not Pause.'}
      </p>
    </div>
  );
};
