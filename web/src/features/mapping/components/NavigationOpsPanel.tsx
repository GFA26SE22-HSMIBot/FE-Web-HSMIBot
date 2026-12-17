import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Crosshair, Flag, LoaderCircle, LocateFixed, Navigation, RotateCcw, ScanSearch, ShieldCheck, X } from 'lucide-react';
import type { MapView } from '../../../services/mappingApi';
import type { RobotStatus } from '../../../services/robotApi';
import { MissionView, missionApi } from '../../../services/missionApi';
import { ApiCodeError, codeMessage } from '../../../services/apiErrors';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';
import {
  buildPoseBody, DirectGoalView, GOAL_STATUS_LABELS, LOCALIZATION_REQUEST_LABELS, LocalizationRequestView,
  navigationApi, TERMINAL_GOAL_STATUSES,
} from '../../../services/navigationApi';
import { MapGeometry, poseProblem } from '../mapGeometry';
import {
  AMCL_LABELS, localizationConverged, poseForStart, SIGMA_XY_LIMIT_M, SIGMA_YAW_LIMIT_RAD, START_POSE_LABELS, summarizeLocalization,
} from '../localizationStatus';
import { ACTIVE_MISSION_STATUSES, navigationModeBlock } from '../mappingStudio';
import { ClearanceField, goalClearanceProblem } from '../utils/mapOccupancy';
import type { PickedPose, PoseTool } from './SlamCanvas';

const POLL_MS = 1000;
const MISSION_POLL_MS = 5000;

export interface NavigationOpsPanelProps {
  isVI: boolean;
  houseId: number;
  robot: RobotStatus | null;
  /** Always the House Active Map (Direct Goal / Initial Pose mapId must be the Active Map). */
  map: MapView | null;
  /** ROBOT_MAP_MISMATCH explanation when the Robot runs another map than the Active Map. */
  mapBlockReason?: string | null;
  /** House role when known; MEMBER cannot send localization operations. */
  role?: string | null;
  tool: PoseTool;
  onToolChange: (tool: PoseTool) => void;
  draftPose: PickedPose | null;
  onDraftPoseChange: (pose: PickedPose | null) => void;
  onActiveGoalChange: (pose: PickedPose | null) => void;
  layout?: 'floating' | 'sidebar';
  /** Clearance of the Active Map while the safe area is on; null when it is off or the image is not loaded. */
  clearanceField?: ClearanceField | null;
}

type Failure = { message: string; code?: string };
const failure = (cause: unknown): Failure => cause instanceof ApiCodeError
  ? { message: cause.message, code: cause.code }
  : { message: cause instanceof Error ? cause.message : String(cause) };

const goalTone: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  RUNNING: 'bg-sky-50 text-sky-800 border-sky-200',
  CANCELING: 'bg-orange-50 text-orange-800 border-orange-200',
  RECONCILING: 'bg-violet-50 text-violet-800 border-violet-200',
  SUCCEEDED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  FAILED: 'bg-rose-50 text-rose-800 border-rose-200',
  CANCELED: 'bg-slate-100 text-slate-700 border-slate-200',
};

const ErrorBox: React.FC<{ error: Failure | null; isVI: boolean }> = ({ error, isVI }) => error ? (
  <p role="alert" className="flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] leading-4 text-rose-700">
    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
    <span>{error.message}</span>
  </p>
) : null;

export const NavigationOpsPanel: React.FC<NavigationOpsPanelProps> = ({
  isVI, houseId, robot, map, mapBlockReason, role, tool, onToolChange, draftPose, onDraftPoseChange, onActiveGoalChange,
  layout = 'floating', clearanceField = null,
}) => {
  const robotId = robot?.robotId ?? null;
  const [collapsed, setCollapsed] = useState(false);
  const [goal, setGoal] = useState<DirectGoalView | null>(null);
  const [goalBusy, setGoalBusy] = useState<'send' | 'cancel' | null>(null);
  const [goalError, setGoalError] = useState<Failure | null>(null);
  const [otherMission, setOtherMission] = useState<MissionView | null>(null);
  const [locRequest, setLocRequest] = useState<LocalizationRequestView | null>(null);
  const [locBusy, setLocBusy] = useState(false);
  const [locError, setLocError] = useState<Failure | null>(null);
  const [saveAsStart, setSaveAsStart] = useState(false);
  const [confirmStartOverwrite, setConfirmStartOverwrite] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);

  const geometry = useMemo<(MapGeometry & { mapId: number }) | null>(() => map ? {
    mapId: map.mapId, resolution: Number(map.resolution), originX: Number(map.originX), originY: Number(map.originY),
    width: Number(map.width), height: Number(map.height), originYaw: Number(map.originYaw ?? 0),
  } : null, [map]);

  const goalActive = !!goal && !TERMINAL_GOAL_STATUSES.has(goal.goalStatus);
  const missionActive = !!otherMission;
  const robotOnline = !!robot?.online;
  const isMember = role === 'MEMBER';
  const locPending = locRequest?.status === 'SENT';

  const refreshGoal = useCallback(async (signal?: AbortSignal) => {
    if (!robotId) return;
    try {
      setGoal(await navigationApi.currentGoal(houseId, robotId, signal));
    } catch (cause) {
      if ((cause as Error)?.name !== 'AbortError') setGoalError(failure(cause));
    }
  }, [houseId, robotId]);

  const refreshMissions = useCallback(async () => {
    if (!robotId) return;
    try {
      const page = await missionApi.list(houseId, { page: 0, size: 20, robotId });
      setOtherMission(page.content.find(m => ACTIVE_MISSION_STATUSES.has(m.status) && m.id !== goal?.missionId) ?? null);
    } catch {
      setOtherMission(null);
    }
  }, [houseId, robotId, goal?.missionId]);

  useEffect(() => {
    setGoal(null);
    setLocRequest(null);
    setGoalError(null);
    setLocError(null);
    if (!robotId) return;
    const controller = new AbortController();
    navigationApi.currentGoal(houseId, robotId, controller.signal).then(setGoal).catch(cause => {
      if ((cause as Error)?.name !== 'AbortError') setGoalError(failure(cause));
    });
    return () => controller.abort();
  }, [houseId, robotId]);

  useEffect(() => {
    refreshMissions();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') refreshMissions(); }, MISSION_POLL_MS);
    return () => window.clearInterval(timer);
  }, [refreshMissions]);

  useEffect(() => {
    if (!goalActive) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') refreshGoal(controller.signal); }, POLL_MS);
    return () => { window.clearInterval(timer); controller.abort(); };
  }, [goalActive, refreshGoal]);

  useEffect(() => {
    if (!robotId || !locRequest || !locPending) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      navigationApi.getLocalizationRequest(houseId, robotId, locRequest.requestId, controller.signal).then(setLocRequest).catch(cause => {
        if ((cause as Error)?.name !== 'AbortError') setLocError(failure(cause));
      });
    }, POLL_MS);
    return () => { window.clearInterval(timer); controller.abort(); };
  }, [houseId, robotId, locRequest?.requestId, locPending]);

  useEffect(() => {
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (!detail || (detail.robotId != null && robotId != null && detail.robotId !== robotId)) return;
      if (detail.eventType?.startsWith('mission.')) { refreshGoal(); refreshMissions(); }
      if (detail.eventType === 'robot.operation.ack' && robotId && locRequest
        && (!detail.data?.requestId || detail.data.requestId === locRequest.requestId)) {
        navigationApi.getLocalizationRequest(houseId, robotId, locRequest.requestId).then(setLocRequest).catch(() => {});
      }
    };
    window.addEventListener(REALTIME_EVENT, onRealtime as EventListener);
    return () => window.removeEventListener(REALTIME_EVENT, onRealtime as EventListener);
  }, [houseId, robotId, locRequest?.requestId, refreshGoal, refreshMissions]);

  useEffect(() => {
    onActiveGoalChange(goal && goalActive ? { x: Number(goal.x), y: Number(goal.y), yaw: Number(goal.yaw) } : null);
  }, [goal?.missionId, goal?.x, goal?.y, goal?.yaw, goalActive]);

  const problem = poseProblem(geometry, draftPose);
  const goalProblem = tool === 'goal' ? goalClearanceProblem(clearanceField, geometry, draftPose, isVI) : null;
  // The Robot queues a goal until localization is READY and then drives off on its own: never send one before.
  const goalNotLocalized = !summarizeLocalization(robot?.localization).ready
    ? (isVI ? 'Cần xác nhận vị trí Robot trước khi gửi điểm đến.' : 'Confirm robot location before sending a goal.')
    : null;
  const modeBlock = navigationModeBlock(robot?.mode);
  const blockedReason = !robot ? (isVI ? 'Nhà chưa có Robot.' : 'No robot in this house.')
    : !robotOnline ? (isVI ? 'Robot đang ngoại tuyến.' : 'Robot is offline.')
    : modeBlock ? modeBlock
    : !map ? codeMessage('ACTIVE_MAP_NOT_SET')
    : mapBlockReason ? mapBlockReason
    : goalActive ? (isVI ? 'Đang có mục tiêu di chuyển chưa hoàn tất.' : 'A navigation goal is still active.')
    : missionActive ? (isVI ? `Robot đang thực hiện ${otherMission!.name ? `nhiệm vụ "${otherMission!.name}"` : 'một nhiệm vụ khác'}.` : `Robot has ${otherMission!.name ? `unfinished mission "${otherMission!.name}"` : 'an unfinished mission'}.`)
    : null;

  const selectTool = (next: PoseTool) => {
    onToolChange(tool === next ? 'none' : next);
    onDraftPoseChange(null);
    setGoalError(null);
    setLocError(null);
  };

  const sendGoal = async () => {
    if (!robotId || blockedReason || goalProblem || goalNotLocalized) return;
    setGoalError(null);
    let body;
    try { body = buildPoseBody(geometry, draftPose); } catch (cause) { setGoalError(failure(cause)); return; }
    setGoalBusy('send');
    try {
      const created = await navigationApi.createGoal(houseId, robotId, body);
      setGoal(created);
      onToolChange('none');
      onDraftPoseChange(null);
    } catch (cause) {
      setGoalError(failure(cause));
    } finally {
      setGoalBusy(null);
    }
  };

  const cancelGoal = async () => {
    if (!robotId || !goal) return;
    setGoalError(null);
    setGoalBusy('cancel');
    try {
      await navigationApi.cancelGoal(houseId, robotId, goal.missionId);
      setGoal(await navigationApi.getGoal(houseId, robotId, goal.missionId));
    } catch (cause) {
      setGoalError(failure(cause));
    } finally {
      setGoalBusy(null);
    }
  };

  const sendInitialPose = async () => {
    if (!robotId || blockedReason || isMember) return;
    setLocError(null);
    let body;
    try { body = buildPoseBody(geometry, draftPose); } catch (cause) { setLocError(failure(cause)); return; }
    setLocBusy(true);
    try {
      setLocRequest(await navigationApi.setInitialPose(houseId, robotId, { ...body, saveAsStart }));
      onToolChange('none');
      onDraftPoseChange(null);
      setSaveAsStart(false);
    } catch (cause) {
      setLocError(failure(cause));
    } finally {
      setLocBusy(false);
    }
  };

  const confirmLocalization = async () => {
    if (!robotId || blockedReason || isMember) return;
    setLocError(null);
    setLocBusy(true);
    try {
      setLocRequest(await navigationApi.confirmLocalization(houseId, robotId));
    } catch (cause) {
      setLocError(failure(cause));
    } finally {
      setLocBusy(false);
    }
  };

  const runLocalization = async (request: () => Promise<LocalizationRequestView>) => {
    if (!robotId || blockedReason || isMember) return;
    setLocError(null);
    setLocBusy(true);
    try {
      setLocRequest(await request());
    } catch (cause) {
      setLocError(failure(cause));
    } finally {
      setLocBusy(false);
    }
  };

  const autoLocalize = () => runLocalization(() => navigationApi.autoLocalize(houseId, robotId!));
  const restartGateway = async () => {
    if (!robotId || isMember || missionActive || goalActive) return;
    setConfirmRestart(false);
    setLocError(null);
    setLocBusy(true);
    try {
      setLocRequest(await navigationApi.restartGateway(houseId, robotId));
    } catch (cause) {
      setLocError(failure(cause));
    } finally {
      setLocBusy(false);
    }
  };

  const loc = summarizeLocalization(robot?.localization);
  const locDetail = robot?.localization ?? null;
  const converged = localizationConverged(loc);
  const startPose = poseForStart(robot?.pose);
  const startConfigured = locDetail?.startPose === 'CONFIGURED';
  // A seed was just accepted and AMCL is still narrowing: the Robot keeps re-weighing on its own.
  const converging = !converged && locRequest?.status === 'ACCEPTED'
    && (locRequest.operation === 'AUTO_LOCALIZE' || locRequest.operation === 'SET_INITIAL_POSE');

  const saveCurrentAsStart = () => {
    setConfirmStartOverwrite(false);
    let body: ReturnType<typeof buildPoseBody>;
    try { body = buildPoseBody(geometry, startPose); } catch (cause) { setLocError(failure(cause)); return; }
    return runLocalization(() => navigationApi.setInitialPose(houseId, robotId!, { ...body, saveAsStart: true }));
  };
  const toolButton = (key: PoseTool, icon: React.ReactNode, label: string, disabled: boolean) => (
    <button type="button" onClick={() => selectTool(key)} disabled={disabled}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
        tool === key ? 'border-sky-500 bg-sky-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'}`}>
      {icon}{label}
    </button>
  );

  const goalStatus = goal?.goalStatus;
  const goalErrorText = goal?.errorCode ? codeMessage(goal.errorCode) ?? goal.errorMessage : goal?.errorMessage;
  const sigma = (value: number, limit: number) => (
    <span className={value <= limit ? 'text-emerald-700' : 'text-rose-600'}>{value.toFixed(2)}</span>
  );

  return (
    <div
      className={layout === 'sidebar'
        ? "w-full rounded-2xl border border-slate-200 bg-white text-xs text-slate-700 shadow-xs"
        : "absolute left-4 top-4 z-30 w-80 max-h-[calc(100%-5rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white/95 text-xs text-slate-700 shadow-xl backdrop-blur-md"
      }
      onMouseDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
      <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
        <span className="flex items-center gap-1.5 font-bold text-slate-900"><Navigation className="h-4 w-4 text-sky-600" />{isVI ? 'Điều hướng & định vị' : 'Navigation & localization'}</span>
        <button type="button" onClick={() => setCollapsed(v => !v)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label={collapsed ? (isVI ? 'Mở' : 'Expand') : (isVI ? 'Thu gọn' : 'Collapse')}>
          {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="space-y-3 p-3">
          <div className="flex gap-1.5">
            {toolButton('goal', <Crosshair className="h-3.5 w-3.5" />, isVI ? 'Đi tới điểm' : 'Go to point', !geometry)}
            {toolButton('initialPose', <LocateFixed className="h-3.5 w-3.5" />, isVI ? 'Đặt vị trí ban đầu' : 'Set initial pose', !geometry || isMember)}
          </div>
          {isMember && <p className="text-[10px] text-slate-500">{isVI ? 'Chỉ chủ nhà mới có quyền đặt vị trí ban đầu và xác nhận vị trí Robot.' : 'Only the OWNER can set the initial pose or confirm localization.'}</p>}
          {blockedReason && <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">{blockedReason}</p>}

          {tool !== 'none' && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
              <p className="text-[11px] text-slate-600">{isVI ? 'Nhấp lên bản đồ để chọn vị trí, kéo chuột để chỉnh hướng (hoặc dùng thanh trượt).' : 'Click the map to pick a position, hold and drag to set the heading (or use the slider).'}</p>
              <dl className="grid grid-cols-3 gap-1 font-mono text-[11px]">
                <div><dt className="text-slate-400">x (m)</dt><dd className="font-bold">{draftPose ? draftPose.x.toFixed(3) : '—'}</dd></div>
                <div><dt className="text-slate-400">y (m)</dt><dd className="font-bold">{draftPose ? draftPose.y.toFixed(3) : '—'}</dd></div>
                <div><dt className="text-slate-400">{isVI ? 'Hướng' : 'Heading'}</dt><dd className="font-bold">{draftPose ? `${((draftPose.yaw * 180 / Math.PI + 360) % 360).toFixed(0)}°` : '—'}</dd></div>
              </dl>
              <label className="block text-[10px] text-slate-500">
                {isVI ? 'Hướng (độ)' : 'Heading (deg)'}
                <input type="range" min={-180} max={180} step={1} disabled={!draftPose}
                  value={draftPose ? Math.round(draftPose.yaw * 180 / Math.PI) : 0}
                  onChange={event => draftPose && onDraftPoseChange({ ...draftPose, yaw: Number(event.target.value) * Math.PI / 180 })}
                  className="w-full accent-sky-600" />
              </label>
              {draftPose && problem && <p className="text-[11px] font-semibold text-rose-600">{problem}</p>}
              {draftPose && !problem && goalProblem && <p className="text-[11px] font-semibold text-rose-600">{goalProblem}</p>}
              {tool === 'goal' && goalNotLocalized && <p className="text-[11px] font-semibold text-amber-700">{goalNotLocalized}</p>}

              {tool === 'goal' ? (
                <button type="button" onClick={sendGoal} disabled={!!problem || !!goalProblem || !!goalNotLocalized || !!blockedReason || goalBusy !== null}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40">
                  {goalBusy === 'send' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Navigation className="h-3.5 w-3.5" />}
                  {isVI ? 'Bắt đầu di chuyển' : 'Go — send goal'}
                </button>
              ) : (
                <>
                  <label className="flex items-start gap-2 text-[11px] text-slate-700">
                    <input type="checkbox" checked={saveAsStart} onChange={event => setSaveAsStart(event.target.checked)} className="mt-0.5 accent-violet-600" />
                    <span>{isVI ? 'Lưu làm điểm xuất phát mặc định của bản đồ' : 'Save as START pose (overwrites the START of the active robot map)'}</span>
                  </label>
                  <button type="button" onClick={sendInitialPose} disabled={!!problem || !!blockedReason || locBusy || locPending || isMember}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-40">
                    {locBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <LocateFixed className="h-3.5 w-3.5" />}
                    {isVI ? 'Gửi vị trí ban đầu' : 'Send initial pose'}
                  </button>
                </>
              )}
            </div>
          )}

          <ErrorBox error={goalError} isVI={isVI} />

          {goal && (
            <section className="space-y-1.5 rounded-lg border border-slate-200 p-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">{isVI ? 'Mục tiêu điều hướng' : 'Navigation goal'}</span>
                <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${goalTone[goal.goalStatus] ?? goalTone.PENDING}`}>
                  {isVI ? (GOAL_STATUS_LABELS[goal.goalStatus] ?? 'Đang cập nhật') : goal.goalStatus}
                </span>
              </div>
              <p className="font-mono text-[10px] text-slate-500">[{Number(goal.x).toFixed(2)}, {Number(goal.y).toFixed(2)}] · {isVI ? 'Hướng' : 'Heading'} {((Number(goal.yaw) * 180 / Math.PI + 360) % 360).toFixed(0)}°</p>
              {goalStatus === 'CANCELING' && <p className="text-[11px] text-orange-700">{isVI ? 'Đã gửi yêu cầu hủy. Chưa coi là đã dừng cho tới khi trạng thái là "Đã hủy".' : 'Cancel requested. Not stopped until the status is Canceled.'}</p>}
              {goalStatus === 'RECONCILING' && <p className="text-[11px] text-violet-700">{isVI ? 'Không rõ Robot đã dừng hay tới đích. Hãy kiểm tra Robot trực tiếp.' : 'Unknown whether the robot stopped or arrived. Check the robot.'}</p>}
              {goalErrorText && <p className="text-[11px] text-rose-700">{goalErrorText}{!isVI && goal.errorCode && <span className="ml-1 font-mono text-[10px] text-rose-500">({goal.errorCode})</span>}</p>}
              {goalActive && goalStatus !== 'CANCELING' && (
                <button type="button" onClick={cancelGoal} disabled={goalBusy !== null}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-40">
                  {goalBusy === 'cancel' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
                  {isVI ? 'Hủy mục tiêu' : 'Cancel goal'}
                </button>
              )}
            </section>
          )}

          <section className="space-y-1.5 rounded-lg border border-slate-200 p-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-bold text-slate-800"><ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />{isVI ? 'Vị trí hiện tại của Robot' : 'Robot localization'}</span>
              <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${loc.ready ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                {isVI ? (loc.ready ? 'Sẵn sàng' : loc.state === 'UNVERIFIED' ? 'Chưa xác nhận' : '—') : (loc.ready ? 'READY' : loc.state === 'UNVERIFIED' ? 'UNVERIFIED' : '—')}
              </span>
            </div>
            <p className="text-[11px] text-slate-600">{loc.label}</p>
            {locDetail && (
              <dl className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px]">
                <dt className="text-slate-400">{isVI ? 'Điểm xuất phát' : 'START pose'}</dt><dd className="font-semibold">{START_POSE_LABELS[locDetail.startPose] ?? (isVI ? 'Đang cập nhật' : locDetail.startPose)}</dd>
                <dt className="text-slate-400">{isVI ? 'Tự dò vị trí' : 'AMCL'}</dt><dd className="font-semibold">{AMCL_LABELS[locDetail.amcl] ?? (isVI ? 'Đang cập nhật' : locDetail.amcl)}</dd>
                <dt className="text-slate-400">{isVI ? 'Cập nhật' : 'Age'}</dt><dd className="font-semibold">{(locDetail.ageMs / 1000).toFixed(1)} s{locDetail.live === false ? (isVI ? ' (cũ)' : ' (stale)') : ''}</dd>
                <dt className="text-slate-400">{isVI ? 'Sai số X / Y (m)' : 'σx / σy (m)'}</dt>
                <dd className="font-mono font-semibold">{loc.covariance ? <>{sigma(loc.covariance.x, SIGMA_XY_LIMIT_M)} / {sigma(loc.covariance.y, SIGMA_XY_LIMIT_M)}</> : '—'} <span className="text-slate-400">≤ {SIGMA_XY_LIMIT_M}</span></dd>
                <dt className="text-slate-400">{isVI ? 'Độ lệch góc quay (°)' : 'σyaw (rad)'}</dt>
                <dd className="font-mono font-semibold">
                  {isVI
                    ? (loc.covariance ? <span className={loc.covariance.yaw <= SIGMA_YAW_LIMIT_RAD ? 'text-emerald-700' : 'text-rose-600'}>{(loc.covariance.yaw * 180 / Math.PI).toFixed(1)}°</span> : '—')
                    : (loc.covariance ? sigma(loc.covariance.yaw, SIGMA_YAW_LIMIT_RAD) : '—')}
                  {' '}<span className="text-slate-400">≤ {isVI ? `${Math.round(SIGMA_YAW_LIMIT_RAD * 180 / Math.PI)}°` : SIGMA_YAW_LIMIT_RAD}</span>
                </dd>
              </dl>
            )}
            {!isMember && (
              <button type="button" onClick={autoLocalize} disabled={!!blockedReason || locBusy || locPending}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-40">
                {locBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <ScanSearch className="h-3.5 w-3.5" />}
                {isVI ? 'Tự xác định vị trí' : 'Auto-localize'}
              </button>
            )}
            {converging && (
              <p className="flex items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] text-sky-800">
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                {isVI ? 'Đang tự dò vị trí… Giữ Robot đứng yên cho đến khi sai số đạt chuẩn.' : 'Converging… keep the robot still until σ is within limits.'}
              </p>
            )}
            {!converged && !converging && loc.covariance && !isMember && (
              <p className="text-[10px] leading-4 text-slate-500">
                {isVI ? 'Độ chính xác chưa đạt chuẩn. Bấm "Tự xác định vị trí" để Robot tự dò lại.' : 'σ is above the limits. Press "Auto-localize" to let the robot find itself and converge.'}
              </p>
            )}
            <p className="text-[10px] leading-4 text-slate-500">
              {isVI
                ? 'Trước khi xác nhận hoặc lưu điểm xuất phát, hãy đối chiếu vị trí và hướng của Robot trên bản đồ với Robot thực tế.'
                : 'Before confirming or saving START, compare the robot marker and heading on the map with the real robot.'}
            </p>
            {!isMember && (
              confirmStartOverwrite ? (
                <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                  <p>{isVI ? 'Thay điểm xuất phát hiện tại của bản đồ bằng vị trí Robot đang đứng?' : 'Replace the current START of this map with the robot\'s current pose?'}</p>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={saveCurrentAsStart} className="flex-1 rounded-md bg-amber-600 px-2 py-1 font-bold text-white hover:bg-amber-700">{isVI ? 'Lưu' : 'Save'}</button>
                    <button type="button" onClick={() => setConfirmStartOverwrite(false)} className="flex-1 rounded-md border border-amber-300 bg-white px-2 py-1 font-bold text-amber-800 hover:bg-amber-100">{isVI ? 'Hủy' : 'Cancel'}</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => startConfigured ? setConfirmStartOverwrite(true) : saveCurrentAsStart()}
                  disabled={!!blockedReason || locBusy || locPending || !converged || !startPose}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-800 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-40">
                  <Flag className="h-3.5 w-3.5" />
                  {isVI ? 'Lưu vị trí hiện tại làm điểm xuất phát' : 'Save current pose as START'}
                </button>
              )
            )}
            {!isMember && (
              <button type="button" onClick={confirmLocalization} disabled={!!blockedReason || locBusy || locPending || !converged}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40">
                {locBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                {isVI ? 'Xác nhận vị trí Robot' : 'Confirm localization'}
              </button>
            )}
            {locRequest && (
              <p className={`rounded-lg px-2.5 py-1.5 text-[11px] ${locRequest.status === 'ACCEPTED' ? 'bg-emerald-50 text-emerald-800' : locRequest.status === 'SENT' ? 'bg-sky-50 text-sky-800' : 'bg-rose-50 text-rose-700'}`}>
                <span className="font-bold">{locRequest.operation === 'CONFIRM_LOCALIZATION' ? (isVI ? 'Xác nhận định vị' : 'Confirm')
                  : locRequest.operation === 'AUTO_LOCALIZE' ? (isVI ? 'Tự định vị' : 'Auto-localize')
                  : locRequest.operation === 'RESTART_GATEWAY' ? (isVI ? 'Khởi động lại kết nối' : 'Restart connection')
                  : (isVI ? 'Vị trí ban đầu' : 'Initial pose')}: </span>
                {isVI ? (LOCALIZATION_REQUEST_LABELS[locRequest.status] ?? 'Đang cập nhật') : locRequest.status}
                {locRequest.code && <> — {codeMessage(locRequest.code) ?? (isVI ? 'Đã xử lý' : locRequest.code)}{!isVI && <> <span className="font-mono text-[10px] opacity-70">({locRequest.code})</span></>}</>}
              </p>
            )}
            <ErrorBox error={locError} isVI={isVI} />
            {!isMember && (
              confirmRestart ? (
                <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                  <p>{isVI
                    ? 'Robot sẽ mất kết nối vài giây rồi tự kết nối lại. Chỉ dùng khi robot đang đứng yên và không có việc đang chạy.'
                    : 'The robot will drop its connection for a few seconds, then reconnect. Use this only while it is still and idle.'}</p>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={restartGateway} disabled={locBusy || missionActive || goalActive}
                      className="flex-1 rounded-md bg-amber-600 px-2 py-1 font-bold text-white hover:bg-amber-700 disabled:opacity-40">
                      {isVI ? 'Khởi động lại' : 'Restart'}
                    </button>
                    <button type="button" onClick={() => setConfirmRestart(false)} className="flex-1 rounded-md border border-amber-300 bg-white px-2 py-1 font-bold text-amber-800 hover:bg-amber-100">{isVI ? 'Hủy' : 'Cancel'}</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmRestart(true)}
                  disabled={locBusy || locPending || missionActive || goalActive}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">
                  <RotateCcw className="h-3.5 w-3.5" />
                  {isVI ? 'Khởi động lại kết nối' : 'Restart connection'}
                </button>
              )
            )}
          </section>
        </div>
      )}
    </div>
  );
};
