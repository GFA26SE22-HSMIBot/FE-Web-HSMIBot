import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Square } from 'lucide-react';
import {
  getTeleopStatus,
  isHouseRealtimeConnected,
  REALTIME_EVENT,
  RealtimeEvent,
  sendTeleopCommand,
  TeleopError,
} from '../../../services/realtimeClient';
import type { RobotTeleopLimits } from '../../../services/robotApi';
import { getTeleopControlPreflight } from '../../../services/teleopHandoffApi';
import { currentMission, useMissionStop } from '../useMissionStop';
import { MissionStopRow, MissionStopDialog } from './MissionStopDialog';
import { teleopControlStatus } from '../../../services/controlStatus';
import {
  ANGULAR_MIN, DEFAULT_ANGULAR_SPEED, DEFAULT_LINEAR_SPEED, SPEED_MIN,
  TeleopPhase, TeleopSource, TeleopState,
  axisFromKey, calculateTeleopVelocity, clampToMax, effectiveAngularMax, effectiveLinearMax,
  sharedTeleopQueue, teleopDisabledByLimit, teleopState,
} from '../teleopControl';

interface Props {
  vi: boolean;
  houseId: number | null;
  robotId: number | null;
  online: boolean;
  /** Reason the pad is disabled; motion inputs are ignored while set. */
  disabledReason?: string | null;
  /**
   * Velocity ceilings the Robot reported. Absent keeps the Gateway's own 0.20 default rather than the
   * mechanical 0.50, so the sliders never offer a speed the Gateway would reject.
   */
  limits?: RobotTeleopLimits | null;
  /** 'comfortable' is the Camera page; 'compact' is the Mapping Studio side panel. */
  density?: 'comfortable' | 'compact';
  /** Set false where the surrounding page already renders its own stop button. */
  showStopButton?: boolean;
  /** Camera offers a confirmed mission cancellation; mapping retains its software stop. */
  missionStop?: boolean;
}

const STATE_TEXT: Record<TeleopState, { vi: string; en: string; tone: string }> = {
  OFFLINE: { vi: 'Robot ngoại tuyến', en: 'Offline', tone: 'bg-slate-100 text-slate-600' },
  REJECTED: { vi: 'Bị từ chối', en: 'Rejected', tone: 'bg-rose-50 text-rose-700' },
  BUSY: { vi: 'Robot đang bận', en: 'Busy', tone: 'bg-amber-50 text-amber-800' },
  // A Gateway ACK means the Robot took the velocity command, not that the wheels turned (motor power may be off).
  MOVING: { vi: 'Robot đã nhận lệnh', en: 'Command accepted', tone: 'bg-emerald-50 text-emerald-700' },
  SENDING: { vi: 'Đang gửi tín hiệu…', en: 'Sending command…', tone: 'bg-sky-50 text-sky-700' },
  READY: { vi: 'Sẵn sàng', en: 'Ready', tone: 'bg-blue-50 text-blue-700' },
};

/**
 * The one hold-to-move D-Pad. The Camera page and the Mapping Studio panel render this component, so
 * transport, session, hold/release and motion-state logic exist once and cannot drift apart.
 *
 * Four directions and a centre stop; no diagonals, because the chassis is driven one axis at a time.
 * Releasing a control, losing focus or hiding the tab releases the session, and the Robot's own
 * watchdog zeroes velocity without the browser's help.
 */
export const TeleopPad: React.FC<Props> = ({
  vi, houseId, robotId, online, disabledReason = null, limits = null,
  density = 'compact', showStopButton = true, missionStop = false,
}) => {
  const linearMax = effectiveLinearMax(limits);
  const angularMax = effectiveAngularMax(limits);
  const refusedByRobot = teleopDisabledByLimit(limits);
  const [linearSpeed, setLinearSpeed] = useState(DEFAULT_LINEAR_SPEED);
  const [angularSpeed, setAngularSpeed] = useState(DEFAULT_ANGULAR_SPEED);
  const [phase, setPhase] = useState<TeleopPhase>('IDLE');
  const [notice, setNotice] = useState('');
  const stop = useMissionStop(houseId, robotId, missionStop, vi);
  const { dialog: handoffMission, busy: handoffBusy } = stop;
  const mission = missionStop ? stop.active : null;
  const locked = !!(mission || stop.checking);
  const handoffCheckInFlight = useRef(false);
  const sources = useRef<Set<TeleopSource>>(new Set());
  const [activeAxes, setActiveAxes] = useState<{ forward: boolean; back: boolean; left: boolean; right: boolean }>({
    forward: false,
    back: false,
    left: false,
    right: false,
  });

  const syncActiveAxes = () => {
    const s = sources.current;
    setActiveAxes({
      forward: s.has('key:forward') || s.has('pad:forward'),
      back: s.has('key:back') || s.has('pad:back'),
      left: s.has('key:left') || s.has('pad:left'),
      right: s.has('key:right') || s.has('pad:right'),
    });
  };

  // A Robot that lowers its profile must not leave a higher speed selected behind it.
  const linear = clampToMax(linearSpeed, linearMax, SPEED_MIN);
  const angular = clampToMax(angularSpeed, angularMax, ANGULAR_MIN);

  const block = refusedByRobot
    ? (vi ? 'Robot hiện không cho phép điều khiển di chuyển (tốc độ tối đa đang là 0).'
          : 'The Robot admits no Teleop (its configured ceiling is 0).')
    : disabledReason;

  const speeds = useRef({ linear, angular });
  speeds.current = { linear, angular };
  const robot = useRef({ houseId, online, robotId });
  robot.current = { houseId, online, robotId };
  const disabled = useRef(false);
  disabled.current = !!block || locked;

  const promptMissionHandoff = async (ask = !missionStop) => {
    if (handoffCheckInFlight.current) return;
    const current = robot.current;
    if (!current.houseId || !current.robotId) return;
    handoffCheckInFlight.current = true;
    try {
      const result = await getTeleopControlPreflight(current.houseId, current.robotId);
      if (robot.current.houseId !== current.houseId || robot.current.robotId !== current.robotId) return;
      const mission = currentMission(result, current.houseId, current.robotId);
      if (mission) {
        stop.show(mission, ask);
      } else {
        setNotice(vi
          ? 'Trạng thái Robot vừa thay đổi. Lệnh điều khiển chưa được gửi; hãy thử lại khi Robot sẵn sàng.'
          : 'The Robot state changed. No control command was sent; try again when it is ready.');
      }
    } catch {
      setNotice(vi ? 'Robot đang bận nhưng chưa lấy được thông tin nhiệm vụ. Chưa gửi lệnh điều khiển.' : 'Robot is busy and its current task could not be checked. No control command was sent.');
    } finally {
      handoffCheckInFlight.current = false;
    }
  };

  const queue = sharedTeleopQueue(async command => {
    const current = robot.current;
    if (!current.houseId) throw new TeleopError(vi ? 'Vui lòng chọn một ngôi nhà để điều khiển Robot.' : 'Please select a house to control the Robot.', 0);
    if (!current.online || !current.robotId) throw new TeleopError(vi ? 'Robot đang ngoại tuyến; chưa thể gửi lệnh điều khiển.' : 'Robot is offline; Teleop was not sent.', 0);
    try {
      await sendTeleopCommand(current.houseId, { ...command, robotId: current.robotId });
    } catch (error) {
      if (error instanceof TeleopError && error.code === 'ROBOT_BUSY') void promptMissionHandoff();
      throw error;
    }
  });

  const sync = () => {
    setPhase(queue.phase);
    if (queue.phase === 'ERROR') setNotice(queue.errorMessage);
    else if (queue.leaseOverrun) setNotice(vi
      ? 'Đường truyền mạng bị chậm. Hệ thống đang đồng bộ lệnh điều khiển…'
      : 'Network connection is slow. Synchronizing commands…');
    else setNotice('');
  };

  const publish = (preflightPassed = false) => {
    if (disabled.current) return;
    const velocity = calculateTeleopVelocity(sources.current, speeds.current.linear, speeds.current.angular);
    // Releasing one of two held keys or changing speed must not bypass the task check.
    if ((velocity.linearX === 0 && velocity.angularZ === 0) || (handoffCheckInFlight.current && !preflightPassed)) queue.release();
    else queue.hold(velocity);
    sync();
  };

  /** Lost focus or a cancelled pointer. A zero command is sent only after the Gateway accepted this session. */
  const releaseTeleop = () => {
    sources.current.clear();
    syncActiveAxes();
    queue.release();
    sync();
  };

  // During manual driving, stop immediately. An idle zero-velocity command could
  // interrupt an autonomous task, so on Camera check the task before taking action.
  const emergencyStop = () => {
    sources.current.clear();
    syncActiveAxes();
    if (mission) {
      if (mission.status !== 'CANCEL_REQUESTED') stop.show(mission);
      return;
    }
    if (!missionStop || queue.accepted || ['SENDING', 'WAITING_ACK', 'ACTIVE', 'STOPPING'].includes(queue.phase)) {
      queue.emergencyStop();
      sync();
      return;
    }
    if (online && !stop.checking) void promptMissionHandoff(true);
  };

  const press = (source: TeleopSource) => {
    if (disabled.current || handoffMission || handoffBusy || sources.current.has(source)) return;
    sources.current.add(source);
    syncActiveAxes();
    if (handoffCheckInFlight.current) return;
    handoffCheckInFlight.current = true;
    const current = robot.current;
    setNotice(vi ? 'Đang kiểm tra hoạt động hiện tại của Robot…' : 'Checking the Robot’s current activity…');
    if (!current.houseId || !current.robotId || !current.online) {
      sources.current.clear();
      syncActiveAxes();
      setNotice(vi ? 'Robot chưa sẵn sàng; chưa gửi lệnh điều khiển.' : 'The Robot is not ready; no control command was sent.');
      handoffCheckInFlight.current = false;
      return;
    }
    const { houseId: targetHouse, robotId: targetRobot } = current;
    void getTeleopControlPreflight(targetHouse, targetRobot).then(result => {
      if (disabled.current || robot.current.houseId !== targetHouse || robot.current.robotId !== targetRobot) return;
      const mission = currentMission(result, targetHouse, targetRobot);
      if (mission) {
        sources.current.clear();
        syncActiveAxes();
        stop.show(mission, !missionStop);
        setNotice('');
        return;
      }
      if (result.status !== 'READY_FOR_TELEOP') {
        sources.current.clear();
        syncActiveAxes();
        setNotice(result.message || (vi ? 'Chưa thể điều khiển Robot.' : 'Manual control is not ready.'));
        return;
      }
      setNotice('');
      // Keep only inputs that are still physically held while the asynchronous preflight ran.
      if (sources.current.size > 0) publish(true);
    }).catch(error => {
      sources.current.clear();
      syncActiveAxes();
      setNotice(error instanceof Error ? error.message : (vi ? 'Không kiểm tra được hoạt động Robot; chưa gửi lệnh.' : 'Could not check Robot activity; no command was sent.'));
    }).finally(() => {
      handoffCheckInFlight.current = false;
    });
  };
  const unpress = (source: TeleopSource) => {
    if (!sources.current.has(source)) return;
    sources.current.delete(source);
    syncActiveAxes();
    publish();
  };

  const missionId = mission?.id;
  useLayoutEffect(() => {
    if (missionId) {
      sources.current.clear();
      syncActiveAxes();
      queue.yieldToMission();
      sync();
    } else if ((block || locked) && sources.current.size > 0) {
      releaseTeleop();
    }
  }, [block, locked, missionId, queue]);

  useEffect(() => {
    const timer = window.setInterval(() => { queue.tick(); sync(); }, 100);
    const hidden = () => { if (document.visibilityState !== 'visible') releaseTeleop(); };
    window.addEventListener('blur', releaseTeleop);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('blur', releaseTeleop);
      document.removeEventListener('visibilitychange', hidden);
      releaseTeleop();
    };
  }, [queue]);

  useEffect(() => {
    if (!houseId) return;
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (detail?.houseId !== houseId || detail.eventType !== 'robot.teleop.ack') return;
      const data = detail.data;
      if (!data || data.sessionId !== queue.session.sessionId) return;
      const sequence = Number(data.sequence ?? -1);
      if (!Number.isFinite(sequence) || sequence < 0) return;
      const errorCode = typeof data.errorCode === 'string' ? data.errorCode : '';
      if (errorCode) {
        queue.noteError(sequence, errorCode, typeof data.message === 'string' ? data.message : '');
        if (errorCode === 'ROBOT_BUSY') {
          void promptMissionHandoff();
        }
      } else {
        queue.noteAck({ sequence, accepted: Boolean(data.accepted), status: typeof data.status === 'string' ? data.status : '' });
      }
      sync();
    };
    window.addEventListener(REALTIME_EVENT, onRealtime);
    return () => window.removeEventListener(REALTIME_EVENT, onRealtime);
  }, [houseId, queue]);

  useEffect(() => {
    if (!houseId || phase !== 'WAITING_ACK') return;
    let stopped = false;
    const poll = () => {
      if (isHouseRealtimeConnected(houseId)) return;
      getTeleopStatus(houseId, queue.session.sessionId)
        .then(ack => { if (!stopped) { queue.noteAck(ack); sync(); } })
        .catch(() => { /* status can lag the first queued command */ });
    };
    poll();
    const timer = window.setInterval(poll, 200);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [houseId, phase, queue]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        (target instanceof HTMLElement && (target.isContentEditable || target.closest('input:not([type="range"]), textarea, select, [role="dialog"]')))
      ) return;
      if (handoffMission || handoffBusy) return;
      const key = event.key.toLowerCase();
      if (key === ' ') { event.preventDefault(); emergencyStop(); return; }
      if (locked) return;
      const source = axisFromKey(key);
      if (!source) return;
      event.preventDefault();
      press(source);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const source = axisFromKey(event.key);
      if (source) unpress(source);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [queue, vi, handoffMission, handoffBusy, missionStop, mission, locked, houseId, robotId, online]);

  useEffect(() => { if (sources.current.size > 0) publish(); }, [linear, angular]);

  const pad = (source: TeleopSource) => ({
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      press(source);
    },
    onPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      unpress(source);
    },
    onPointerCancel: () => unpress(source),
    onLostPointerCapture: () => unpress(source),
  });

  const roomy = density === 'comfortable';
  const driveButtonClass = (pressed: boolean) =>
    `flex ${roomy ? 'min-h-14 sm:min-h-16 gap-1 rounded-2xl' : 'h-11 gap-0.5 rounded-xl'} flex-col items-center justify-center border transition-all duration-75 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer select-none ${
      pressed
        ? 'border-slate-400 bg-slate-200 text-slate-900 shadow-inner ring-2 ring-blue-500/40 scale-[0.97]'
        : 'border-slate-200 bg-white text-slate-800 shadow-2xs hover:border-blue-400 hover:bg-slate-100 active:bg-slate-200'
    }`;
  const blocked = !!block;
  const state = teleopState({ online, robotId, houseId, phase, blockedReason: block });
  const controlStatus = teleopControlStatus(phase === 'ACTIVE');
  const label = STATE_TEXT[state];
  const stopLabel = vi ? 'DỪNG (SPACE)' : 'STOP (SPACE)';

  const dialog = handoffMission && (
    <MissionStopDialog mission={handoffMission} vi={vi} busy={handoffBusy} error={stop.error}
      dismiss={stop.dismiss} confirm={stop.confirm} />
  );
  const feedback = stop.feedback && <p role="status" className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">{stop.feedback}</p>;
  if (locked) {
    return (
      <div className="space-y-3" data-testid="teleop-pad">
        {dialog}
        {mission && <MissionStopRow mission={mission} vi={vi} show={stop.show} />}
        {stop.checking && (
          <p role="status" className="text-xs leading-5 text-slate-600">
            {stop.checking === 'loading'
              ? (vi ? 'Đang kiểm tra nhiệm vụ…' : 'Checking for a task…')
              : (vi ? 'Chưa cập nhật được trạng thái robot. Hệ thống sẽ tự thử lại.' : 'Unable to update the robot’s status. Retrying automatically.')}
          </p>
        )}
        {feedback}
      </div>
    );
  }

  return (
    <div className={roomy ? 'space-y-3' : 'space-y-2.5'} data-testid="teleop-pad">
      {dialog}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span data-testid="teleop-state" data-control-status={controlStatus} className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${label.tone}`}>
          {vi ? label.vi : label.en}
        </span>
        {!missionStop && showStopButton && (
          <button type="button" onClick={emergencyStop}
            title={vi
              ? 'Dừng tạm thời từ ứng dụng (đưa tốc độ về 0). Để ngắt ngay lập tức, hãy dùng nút dừng trực tiếp trên thân robot.'
              : 'Software stop over the network: requests zero velocity. Not a hardware E-stop.'}
            className="flex items-center gap-1.5 rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-black text-white shadow-sm shadow-red-500/20 hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-red-600 active:scale-95 cursor-pointer">
            <Square className="h-3 w-3 fill-current" />{stopLabel}
          </button>
        )}
      </div>
      {(missionStop || roomy) && state === 'READY' && (
        <p className="text-[10px] leading-4 text-slate-500">
          {vi ? 'Giữ nút hoặc phím W, A, S, D để lái. Thả tay để dừng.' : 'Hold a direction or W, A, S, D to drive. Release to stop.'}
        </p>
      )}
      {block && <p role="status" className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">{block}</p>}
      {feedback}
      {notice && !handoffMission && !stop.feedback && <p className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11px] text-blue-800">{notice}</p>}

      <div role="group" aria-label={vi ? 'Bảng điều khiển hướng di chuyển' : 'Teleop D-Pad'}
        className={`mx-auto grid ${roomy ? 'max-w-[240px] gap-2.5' : 'max-w-[180px] gap-1.5'} grid-cols-3`}>
        <span />
        <button type="button" className={driveButtonClass(activeAxes.forward)} data-active={activeAxes.forward ? 'true' : 'false'} disabled={blocked} aria-pressed={activeAxes.forward} aria-label={vi ? 'Tiến (W)' : 'Forward (W)'} {...pad('pad:forward')}>
          <ArrowUp className={`${roomy ? 'h-5 w-5' : 'h-4 w-4'} ${activeAxes.forward ? 'text-blue-700' : 'text-blue-600'}`} />
          <span className={`font-mono ${roomy ? 'text-xs' : 'text-[10px] leading-none'} font-bold ${activeAxes.forward ? 'text-slate-900' : 'text-slate-600'}`}>W</span>
        </button>
        <span />
        <button type="button" className={driveButtonClass(activeAxes.left)} data-active={activeAxes.left ? 'true' : 'false'} disabled={blocked} aria-pressed={activeAxes.left} aria-label={vi ? 'Rẽ trái (A)' : 'Turn left (A)'} {...pad('pad:left')}>
          <ArrowLeft className={`${roomy ? 'h-5 w-5' : 'h-4 w-4'} ${activeAxes.left ? 'text-blue-700' : 'text-blue-600'}`} />
          <span className={`font-mono ${roomy ? 'text-xs' : 'text-[10px] leading-none'} font-bold ${activeAxes.left ? 'text-slate-900' : 'text-slate-600'}`}>A</span>
        </button>
        <button type="button" onClick={emergencyStop} aria-label={vi ? 'Dừng' : 'Stop'}
          title={vi ? 'Dừng di chuyển' : 'Stop driving'}
          className={`flex ${roomy ? 'min-h-14 sm:min-h-16 flex-col gap-1 rounded-2xl' : 'h-11 rounded-xl'} items-center justify-center border border-blue-200 bg-blue-50 text-blue-600 transition hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600 active:scale-95 cursor-pointer`}>
          <Square className={`${roomy ? 'h-5 w-5' : 'h-4 w-4'} fill-current`} />
          {roomy && <span className="font-mono text-xs font-bold">{vi ? 'Dừng' : 'Stop'}</span>}
        </button>
        <button type="button" className={driveButtonClass(activeAxes.right)} data-active={activeAxes.right ? 'true' : 'false'} disabled={blocked} aria-pressed={activeAxes.right} aria-label={vi ? 'Rẽ phải (D)' : 'Turn right (D)'} {...pad('pad:right')}>
          <ArrowRight className={`${roomy ? 'h-5 w-5' : 'h-4 w-4'} ${activeAxes.right ? 'text-blue-700' : 'text-blue-600'}`} />
          <span className={`font-mono ${roomy ? 'text-xs' : 'text-[10px] leading-none'} font-bold ${activeAxes.right ? 'text-slate-900' : 'text-slate-600'}`}>D</span>
        </button>
        <span />
        <button type="button" className={driveButtonClass(activeAxes.back)} data-active={activeAxes.back ? 'true' : 'false'} disabled={blocked} aria-pressed={activeAxes.back} aria-label={vi ? 'Lùi (S)' : 'Backward (S)'} {...pad('pad:back')}>
          <ArrowDown className={`${roomy ? 'h-5 w-5' : 'h-4 w-4'} ${activeAxes.back ? 'text-blue-700' : 'text-blue-600'}`} />
          <span className={`font-mono ${roomy ? 'text-xs' : 'text-[10px] leading-none'} font-bold ${activeAxes.back ? 'text-slate-900' : 'text-slate-600'}`}>S</span>
        </button>
        <span />
      </div>

      <div className={`grid ${roomy ? 'gap-3 sm:grid-cols-2' : 'gap-2.5 grid-cols-2'} text-[10px] text-slate-500`}>
        <label className="space-y-1">
          <span className="flex justify-between font-bold text-slate-700">
            <span>{vi ? 'Tốc độ di chuyển' : 'Move Speed'}</span>
            <span className="font-mono text-blue-600">{linear.toFixed(2)} m/s</span>
          </span>
          <input id="teleop-linear-speed" type="range" min={SPEED_MIN} max={linearMax} step="0.01" value={linear}
            disabled={linearMax <= 0}
            onChange={e => setLinearSpeed(Number(e.target.value))} className="w-full accent-blue-600 disabled:opacity-40" />
          <span className="flex justify-between font-mono text-[10px] text-slate-400">
            <span>{SPEED_MIN.toFixed(2)}</span>
            <span data-testid="teleop-linear-max">{linearMax.toFixed(2)} m/s {vi ? '(tối đa)' : '(Robot ceiling)'}</span>
          </span>
        </label>
        <label className="space-y-1">
          <span className="flex justify-between font-bold text-slate-700">
            <span>{vi ? 'Tốc độ quay' : 'Turn Speed'}</span>
            <span className="font-mono text-indigo-600">
              {vi ? `${Math.round(angular * 180 / Math.PI)}°/giây` : `${Math.round(angular * 180 / Math.PI)}°/s`}
            </span>
          </span>
          <input id="teleop-angular-speed" type="range" min={ANGULAR_MIN} max={angularMax} step="0.05" value={angular}
            onChange={e => setAngularSpeed(Number(e.target.value))} className="w-full accent-indigo-600" />
          <span className="flex justify-between font-mono text-[10px] text-slate-400">
            <span>{vi ? `${Math.round(ANGULAR_MIN * 180 / Math.PI)}°/giây` : `${Math.round(ANGULAR_MIN * 180 / Math.PI)}°/s`}</span>
            <span>{vi ? `${Math.round(angularMax * 180 / Math.PI)}°/giây` : `${Math.round(angularMax * 180 / Math.PI)}°/s`}</span>
          </span>
        </label>
      </div>
    </div>
  );
};
