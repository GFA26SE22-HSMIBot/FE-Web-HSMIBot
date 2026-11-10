import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Square } from 'lucide-react';
import {
  getTeleopStatus,
  isHouseRealtimeConnected,
  REALTIME_EVENT,
  RealtimeEvent,
  sendTeleopCommand,
  TeleopError,
} from '../../../services/realtimeClient';
import { TeleopPhase, TeleopSource, axisFromKey, calculateTeleopVelocity, sharedTeleopQueue } from '../teleopControl';

interface Props {
  vi: boolean;
  houseId: number | null;
  robotId: number | null;
  online: boolean;
  /** Reason the pad is disabled; motion inputs are ignored while set. */
  disabledReason?: string | null;
}

/**
 * Compact hold-to-move D-pad on the same Backend TELEOP path and shared session/sequence queue as
 * the Camera page. Releasing a control or losing focus releases the session; Space and the centre
 * button always request zero.
 */
export const TeleopPad: React.FC<Props> = ({ vi, houseId, robotId, online, disabledReason = null }) => {
  const [linearSpeed, setLinearSpeed] = useState(0.10);
  const [angularSpeed, setAngularSpeed] = useState(0.30);
  const [phase, setPhase] = useState<TeleopPhase>('IDLE');
  const [notice, setNotice] = useState('');
  const sources = useRef<Set<TeleopSource>>(new Set());
  const speeds = useRef({ linear: linearSpeed, angular: angularSpeed });
  speeds.current = { linear: linearSpeed, angular: angularSpeed };
  const robot = useRef({ houseId, online, robotId });
  robot.current = { houseId, online, robotId };
  const disabled = useRef(disabledReason);
  disabled.current = disabledReason;

  const queue = sharedTeleopQueue(async command => {
    const current = robot.current;
    if (!current.houseId) throw new TeleopError(vi ? 'Vui lòng chọn một ngôi nhà để điều khiển Robot.' : 'Please select a house to control the Robot.', 0);
    if (!current.online || !current.robotId) throw new TeleopError(vi ? 'Robot đang offline; lệnh Teleop không được gửi.' : 'Robot is offline; Teleop was not sent.', 0);
    await sendTeleopCommand(current.houseId, { ...command, robotId: current.robotId });
  });

  const sync = () => {
    setPhase(queue.phase);
    if (queue.phase === 'ERROR') setNotice(queue.errorMessage);
    else if (queue.leaseOverrun) setNotice(vi
      ? 'Đường truyền chậm hơn cửa sổ 350 ms của Gateway. Lệnh không được gửi chồng.'
      : 'The link is slower than the Gateway 350 ms window. Commands are not sent in parallel.');
    else setNotice('');
  };

  const publish = () => {
    const velocity = calculateTeleopVelocity(sources.current, speeds.current.linear, speeds.current.angular);
    if (velocity.linearX === 0 && velocity.angularZ === 0) queue.release();
    else queue.hold(velocity);
    sync();
  };

  /** Lost focus or a cancelled pointer. A zero command is sent only after the Gateway accepted this session. */
  const releaseTeleop = () => {
    sources.current.clear();
    queue.release();
    sync();
  };

  /** Space and the stop button always request zero, through the same queue. */
  const emergencyStop = () => {
    sources.current.clear();
    queue.emergencyStop();
    sync();
  };

  const press = (source: TeleopSource) => {
    if (disabled.current) return;
    sources.current.add(source);
    publish();
  };
  const unpress = (source: TeleopSource) => {
    if (!sources.current.has(source)) return;
    sources.current.delete(source);
    publish();
  };

  useEffect(() => {
    if (disabledReason && sources.current.size > 0) releaseTeleop();
  }, [disabledReason]);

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
      const key = event.key.toLowerCase();
      if (key === ' ') { event.preventDefault(); emergencyStop(); return; }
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
  }, [queue, vi]);

  useEffect(() => { if (sources.current.size > 0) publish(); }, [linearSpeed, angularSpeed]);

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

  const driveButton = 'flex h-12 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800 shadow-2xs transition hover:border-blue-400 hover:bg-blue-50/60 active:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40';
  const blocked = !!disabledReason;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold text-blue-600">
          {phase === 'IDLE' && (vi ? 'Sẵn sàng (giữ nút hoặc phím W/A/S/D)' : 'Ready (hold a button or W/A/S/D)')}
          {phase === 'SENDING' && (vi ? 'Đang gửi lệnh' : 'Sending command')}
          {phase === 'WAITING_ACK' && (vi ? 'Chờ Gateway chấp nhận' : 'Waiting for the Gateway')}
          {phase === 'ACTIVE' && (vi ? 'Gateway đã chấp nhận lệnh' : 'Gateway accepted the command')}
          {phase === 'STOPPING' && (vi ? 'Đang gửi lệnh dừng' : 'Sending stop')}
          {phase === 'ERROR' && (vi ? 'Lệnh bị từ chối' : 'Command rejected')}
        </p>
        <button type="button" onClick={emergencyStop}
          className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-[11px] font-black text-white shadow-md shadow-red-500/20 hover:bg-red-700 active:scale-95">
          <Square className="h-3 w-3 fill-current" />{vi ? 'DỪNG (SPACE)' : 'STOP (SPACE)'}
        </button>
      </div>
      {disabledReason && <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">{disabledReason}</p>}
      {notice && <p className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11px] text-blue-800">{notice}</p>}
      <div role="group" aria-label="Teleop D-Pad" className="mx-auto grid max-w-[200px] grid-cols-3 gap-2">
        <span />
        <button type="button" className={driveButton} disabled={blocked} aria-label={vi ? 'Tiến (W)' : 'Forward (W)'} {...pad('pad:forward')}><ArrowUp className="h-5 w-5 text-blue-600" /></button>
        <span />
        <button type="button" className={driveButton} disabled={blocked} aria-label={vi ? 'Rẽ trái (A)' : 'Turn left (A)'} {...pad('pad:left')}><ArrowLeft className="h-5 w-5 text-blue-600" /></button>
        <button type="button" onClick={emergencyStop} aria-label={vi ? 'Dừng' : 'Stop'}
          className="flex h-12 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 active:scale-95">
          <Square className="h-4 w-4 fill-current" />
        </button>
        <button type="button" className={driveButton} disabled={blocked} aria-label={vi ? 'Rẽ phải (D)' : 'Turn right (D)'} {...pad('pad:right')}><ArrowRight className="h-5 w-5 text-blue-600" /></button>
        <span />
        <button type="button" className={driveButton} disabled={blocked} aria-label={vi ? 'Lùi (S)' : 'Backward (S)'} {...pad('pad:back')}><ArrowDown className="h-5 w-5 text-blue-600" /></button>
        <span />
      </div>
      <div className="grid grid-cols-2 gap-3 text-[10px] text-slate-500">
        <label className="space-y-1">
          <span className="flex justify-between font-bold text-slate-700"><span>{vi ? 'Tốc độ tiến' : 'Linear'}</span><span className="font-mono text-blue-600">{linearSpeed.toFixed(2)} m/s</span></span>
          <input id="mapping-teleop-linear-speed" type="range" min="0.05" max="0.20" step="0.01" value={linearSpeed}
            onChange={e => setLinearSpeed(Number(e.target.value))} className="w-full accent-blue-600" />
        </label>
        <label className="space-y-1">
          <span className="flex justify-between font-bold text-slate-700"><span>{vi ? 'Tốc độ xoay' : 'Angular'}</span><span className="font-mono text-indigo-600">{angularSpeed.toFixed(2)} rad/s</span></span>
          <input id="mapping-teleop-angular-speed" type="range" min="0.10" max="0.50" step="0.05" value={angularSpeed}
            onChange={e => setAngularSpeed(Number(e.target.value))} className="w-full accent-indigo-600" />
        </label>
      </div>
    </div>
  );
};
