import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Camera, CircleDot,
  Maximize2, MicOff, Navigation, RotateCcw, RotateCw, SlidersHorizontal, Square, Sun
} from 'lucide-react';
import type { Language } from '../../../types';
import type { HouseDetail } from '../../../services/houseApi';
import { RobotCameraFeed } from '../components/RobotCameraFeed';
import { RobotCaptureGallery } from '../components/RobotCaptureGallery';
import { useLiveRobotStatus } from '../../mapping/hooks/useLiveRobotStatus';
import {
  getTeleopStatus,
  isHouseRealtimeConnected,
  REALTIME_EVENT,
  RealtimeEvent,
  sendTeleopCommand,
  TeleopError,
} from '../../../services/realtimeClient';
import {
  TeleopPhase, TeleopSource, axisFromKey, calculateTeleopVelocity, sharedTeleopQueue,
} from '../teleopControl';

interface Props {
  lang: Language;
  selectedHouse?: HouseDetail | null;
  activeSubTab?: 'live' | 'captures';
  onSubTabChange?: (tab: 'live' | 'captures') => void;
}

export const LiveTeleopVoiceView: React.FC<Props> = ({
  lang,
  selectedHouse,
  activeSubTab = 'live',
  onSubTabChange,
}) => (
  <CameraWorkspace
    key={selectedHouse?.house.houseId ?? 'no-house'}
    lang={lang}
    houseId={selectedHouse?.house.houseId ?? null}
    selectedHouse={selectedHouse}
    activeSubTab={activeSubTab}
    onSubTabChange={onSubTabChange}
  />
);

const CameraWorkspace: React.FC<{
  lang: Language;
  houseId: number | null;
  selectedHouse?: HouseDetail | null;
  activeSubTab?: 'live' | 'captures';
  onSubTabChange?: (tab: 'live' | 'captures') => void;
}> = ({ lang, houseId, selectedHouse, activeSubTab = 'live', onSubTabChange }) => {
  const vi = lang === 'vi';
  const [linearSpeed, setLinearSpeed] = useState(0.15);
  const [angularSpeed, setAngularSpeed] = useState(0.35);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    if (activeSubTab !== 'live') {
      releaseTeleop();
    }
  }, [activeSubTab]);
  const [notice, setNotice] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const { status, error } = useLiveRobotStatus(houseId, houseId !== null);
  const pose = !error && status?.online && status.source === 'MQTT' ? status.pose : null;
  const heading = pose ? ((pose.yaw * 180 / Math.PI) % 360 + 360) % 360 : null;

  const unavailable = vi
    ? 'Chức năng đang chờ kết nối thiết bị.'
    : 'Feature awaiting device connection.';
  const reportUnavailable = () => setNotice(unavailable);

  const sources = useRef<Set<TeleopSource>>(new Set());
  const [phase, setPhase] = useState<TeleopPhase>('IDLE');
  const speeds = useRef({ linear: linearSpeed, angular: angularSpeed });
  speeds.current = { linear: linearSpeed, angular: angularSpeed };
  const robot = useRef({ houseId, online: status?.online ?? false, robotId: status?.robotId });
  robot.current = { houseId, online: status?.online ?? false, robotId: status?.robotId };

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
  };

  const publish = () => {
    const velocity = calculateTeleopVelocity(sources.current, speeds.current.linear, speeds.current.angular);
    if (velocity.linearX === 0 && velocity.angularZ === 0) queue.release();
    else queue.hold(velocity);
    sync();
  };

  const clearSources = () => { sources.current.clear(); };

  /** Lost focus or a cancelled pointer. A zero command is sent only after the Gateway accepted this session. */
  const releaseTeleop = () => {
    clearSources();
    queue.release();
    sync();
  };

  /** Space and the stop button always request zero, through the same queue. */
  const emergencyStop = () => {
    clearSources();
    queue.emergencyStop();
    sync();
  };

  const press = (source: TeleopSource) => {
    sources.current.add(source);
    publish();
  };
  const unpress = (source: TeleopSource) => {
    sources.current.delete(source);
    publish();
  };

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
        queue.noteAck({
          sequence,
          accepted: Boolean(data.accepted),
          status: typeof data.status === 'string' ? data.status : '',
        });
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
        event.defaultPrevented ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (target instanceof HTMLElement && (target.isContentEditable || target.closest('input:not([type="range"]), textarea, select, [role="dialog"]')))
      ) return;

      if (activeSubTab !== 'live') return;
      const key = event.key.toLowerCase();
      if (key === ' ') { event.preventDefault(); emergencyStop(); return; }
      const source = axisFromKey(key);
      if (!source) return;
      event.preventDefault();
      press(source);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const source = axisFromKey(event.key);
      if (!source || !sources.current.has(source)) return;
      unpress(source);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [queue, vi, activeSubTab]);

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

  const fullScreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (viewport.current?.requestFullscreen) await viewport.current.requestFullscreen();
      else setNotice(vi ? 'Trình duyệt chưa hỗ trợ toàn màn hình.' : 'Fullscreen is not supported by this browser.');
    } catch {
      setNotice(vi ? 'Không thể mở toàn màn hình.' : 'Unable to open fullscreen.');
    }
  };

  const driveButton = 'flex min-h-14 sm:min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xs transition hover:border-blue-400 hover:bg-blue-50/60 focus-visible:outline-2 focus-visible:outline-blue-600 active:bg-blue-100 cursor-pointer';
  const toolButton = 'flex h-9 min-w-9 items-center justify-center rounded-xl bg-white/10 px-2 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white cursor-pointer';

  return (
    <div className="mx-auto max-w-[1700px] p-4 lg:p-6 space-y-6" data-testid="camera-workspace">
      <h1 className="sr-only">{vi ? 'Camera Giám Sát & Điều Khiển Teleop' : 'Surveillance Camera & Teleop Control'}</h1>
      {notice && (
        <div className="px-4 py-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-800 font-semibold flex items-center space-x-2 animate-in fade-in">
          <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
          <span>{notice}</span>
        </div>
      )}

            {/* Tab 1: Live Camera Viewport & Teleop Motion Controller */}
      {activeSubTab === 'live' && (
      <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        
        {/* Left Column: Live Camera Viewport */}
        <section
          aria-label={vi ? 'Camera trực tiếp' : 'Live camera'}
          ref={viewport}
          className="relative overflow-hidden rounded-3xl border-2 border-slate-900 bg-slate-950 shadow-xl [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen>div:first-child]:aspect-auto [&:fullscreen>div:first-child]:min-h-0 [&:fullscreen>div:first-child]:flex-1"
        >
          <div className="relative aspect-video overflow-hidden">
            <RobotCameraFeed
              houseId={houseId}
              imgClassName="h-full w-full object-contain transition-transform"
              imgStyle={{ transform: `scale(${zoom})` }}
            />
            {/* Viewport Crosshair Target */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-20" aria-hidden="true">
              <div className="h-16 w-16 rounded-full border border-white/50" />
              <div className="absolute inset-x-8 top-1/2 h-px bg-white/30" />
              <div className="absolute inset-y-8 left-1/2 w-px bg-white/30" />
            </div>
          </div>

          {/* Bottom Bar overlay inside Camera */}
          <div className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-slate-950/90 backdrop-blur-md p-3 sm:p-4">
            <div className="rounded-xl border border-white/10 bg-black/60 px-3.5 py-2 font-mono text-[11px] text-slate-400" data-testid="camera-pose">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Navigation className="h-4 w-4 text-blue-400" />
                X: {pose ? pose.x.toFixed(2) : '—'} m | Y: {pose ? pose.y.toFixed(2) : '—'} m
              </div>
              <p className="mt-1">
                {vi ? 'Hướng' : 'Heading'}: {heading === null ? '—' : heading.toFixed(0)}° · {vi ? 'Nguồn' : 'Source'}: {status?.source || 'MQTT'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-black/60 p-1.5">
              <button type="button" className={toolButton} aria-label={vi ? 'Chụp ảnh' : 'Take snapshot'} title={vi ? 'Chụp ảnh (SNAPSHOT)' : 'Take Snapshot'} onClick={reportUnavailable}><Camera className="h-4 w-4" /></button>
              <button type="button" className={toolButton} aria-label={vi ? 'Quay video' : 'Record video'} title={vi ? 'Ghi video (VIDEO)' : 'Record Video'} onClick={reportUnavailable}><CircleDot className="h-4 w-4" /></button>
              <button type="button" className={toolButton} aria-label={vi ? 'Âm thanh hai chiều' : 'Two-way audio'} title={vi ? 'Âm thanh đàm thoại' : 'Two-way Audio'} onClick={reportUnavailable}><MicOff className="h-4 w-4" /></button>
              <button type="button" className={toolButton} aria-label={vi ? 'Hồng ngoại ban đêm' : 'Infrared'} title={vi ? 'Đèn hồng ngoại' : 'Infrared'} onClick={reportUnavailable}><Sun className="h-4 w-4" /></button>
              <button type="button" className={`${toolButton} font-mono text-xs font-bold`} aria-label={vi ? 'Thu phóng hiển thị' : 'Display zoom'} title={vi ? 'Thu phóng màn hình' : 'Display Zoom'} onClick={() => setZoom(old => old >= 2.5 ? 1 : old + 0.5)}>{zoom.toFixed(1)}x</button>
              <button type="button" className={toolButton} aria-label={vi ? 'Toàn màn hình' : 'Fullscreen'} title={vi ? 'Xem toàn màn hình' : 'Toggle Fullscreen'} onClick={() => void fullScreen()}><Maximize2 className="h-4 w-4" /></button>
            </div>
          </div>
        </section>

        {/* Right Column: Teleop Motion Controller */}
        <section aria-labelledby="teleop-title" className="space-y-6 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="shrink-0 rounded-2xl bg-blue-50 p-2.5 text-blue-600">
                <SlidersHorizontal className="h-5 w-5" />
              </div>
              <div>
                <h2 id="teleop-title" className="text-sm font-extrabold text-slate-900">
                  {vi ? 'Bộ Điều Khiển Chuyển Động Robot (Teleop D-Pad)' : 'Robot Motion Controller (Teleop D-Pad)'}
                </h2>
                {phase !== 'IDLE' && (
                  <p className="mt-0.5 text-xs text-blue-600 font-bold">
                    {phase === 'SENDING' && (vi ? 'Đang gửi lệnh' : 'Sending command')}
                    {phase === 'WAITING_ACK' && (vi ? 'Chờ Gateway chấp nhận' : 'Waiting for the Gateway')}
                    {phase === 'ACTIVE' && (vi ? 'Gateway đã chấp nhận lệnh' : 'Gateway accepted the command')}
                    {phase === 'STOPPING' && (vi ? 'Đang gửi lệnh dừng' : 'Sending stop')}
                    {phase === 'ERROR' && (vi ? 'Lệnh bị từ chối' : 'Command rejected')}
                  </p>
                )}
              </div>
            </div>

            {/* Emergency Stop Button */}
            <button
              type="button"
              onClick={emergencyStop}
              className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-red-500/20 hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-red-600 transition cursor-pointer active:scale-95"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>{vi ? 'DỪNG KHẨN CẤP (SPACE)' : 'EMERGENCY STOP (SPACE)'}</span>
            </button>
          </div>

          {/* D-Pad and Sliders */}
          <div className="grid items-center gap-6 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            
            {/* Directional Pad */}
            <div role="group" aria-label="Teleop D-Pad" className="rounded-3xl border border-slate-200/90 bg-slate-50/70 p-4">
              <div className="mx-auto grid max-w-[240px] grid-cols-3 gap-2.5">
                <button type="button" className={driveButton} aria-label={vi ? 'Quay camera trái' : 'Pan camera left'} onClick={reportUnavailable}>
                  <RotateCcw className="h-4 w-4 text-slate-400" />
                </button>
                <button
                  type="button"
                  className={driveButton}
                  aria-label={vi ? 'Tiến (W)' : 'Forward (W)'}
                  {...pad('pad:forward')}
                >
                  <ArrowUp className="h-5 w-5 text-blue-600" />
                  <span className="font-mono text-xs font-bold text-slate-700">W</span>
                </button>
                <button type="button" className={driveButton} aria-label={vi ? 'Quay camera phải' : 'Pan camera right'} onClick={reportUnavailable}>
                  <RotateCw className="h-4 w-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  className={driveButton}
                  aria-label={vi ? 'Rẽ trái (A)' : 'Turn left (A)'}
                  {...pad('pad:left')}
                >
                  <ArrowLeft className="h-5 w-5 text-blue-600" />
                  <span className="font-mono text-xs font-bold text-slate-700">A</span>
                </button>
                <button
                  type="button"
                  className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600 sm:min-h-16 transition cursor-pointer active:scale-95"
                  aria-label={vi ? 'Dừng' : 'Stop'}
                  title={vi ? 'Dừng chuyển động' : 'Stop motion'}
                  onClick={emergencyStop}
                >
                  <Square className="h-5 w-5 fill-current" />
                  <span className="font-mono text-xs font-bold">{vi ? 'Dừng' : 'Stop'}</span>
                </button>
                <button
                  type="button"
                  className={driveButton}
                  aria-label={vi ? 'Rẽ phải (D)' : 'Turn right (D)'}
                  {...pad('pad:right')}
                >
                  <ArrowRight className="h-5 w-5 text-blue-600" />
                  <span className="font-mono text-xs font-bold text-slate-700">D</span>
                </button>

                <button type="button" className={driveButton} aria-label={vi ? 'Hạ camera' : 'Tilt camera down'} onClick={reportUnavailable}>
                  <span className="font-mono text-xs font-bold text-slate-500">T−</span>
                </button>
                <button
                  type="button"
                  className={driveButton}
                  aria-label={vi ? 'Lùi (S)' : 'Backward (S)'}
                  {...pad('pad:back')}
                >
                  <ArrowDown className="h-5 w-5 text-blue-600" />
                  <span className="font-mono text-xs font-bold text-slate-700">S</span>
                </button>
                <button type="button" className={driveButton} aria-label={vi ? 'Nâng camera' : 'Tilt camera up'} onClick={reportUnavailable}>
                  <span className="font-mono text-xs font-bold text-slate-500">T+</span>
                </button>
              </div>
            </div>

            {/* Sliders for Velocity */}
            <div className="min-w-0 space-y-6">
              {/* Linear Speed */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
                  <label htmlFor="teleop-linear-speed">{vi ? 'Tốc Độ Tuyến Tính (Linear Speed)' : 'Linear Speed'}</label>
                  <output htmlFor="teleop-linear-speed" className="font-mono text-sm text-blue-600 font-extrabold">
                    {linearSpeed.toFixed(2)} m/s
                  </output>
                </div>
                <input
                  id="teleop-linear-speed"
                  type="range"
                  min="0.05"
                  max="0.20"
                  step="0.01"
                  value={linearSpeed}
                  onChange={e => setLinearSpeed(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-blue-600 rounded-lg bg-slate-200"
                />
                <div className="flex justify-between gap-2 font-mono text-[10px] text-slate-400">
                  <span>0.05 m/s</span>
                  <span>0.10 m/s</span>
                  <span>0.20 m/s (Max)</span>
                </div>
              </div>

              {/* Angular Speed */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
                  <label htmlFor="teleop-angular-speed">{vi ? 'Tốc Độ Góc Xoay (Angular Speed)' : 'Angular Speed'}</label>
                  <output htmlFor="teleop-angular-speed" className="font-mono text-sm text-indigo-600 font-extrabold">
                    {angularSpeed.toFixed(2)} rad/s
                  </output>
                </div>
                <input
                  id="teleop-angular-speed"
                  type="range"
                  min="0.10"
                  max="0.50"
                  step="0.05"
                  value={angularSpeed}
                  onChange={e => setAngularSpeed(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-indigo-600 rounded-lg bg-slate-200"
                />
                <div className="flex justify-between gap-2 font-mono text-[10px] text-slate-400">
                  <span>0.10 rad/s</span>
                  <span>0.30 rad/s</span>
                  <span>0.50 rad/s (Max)</span>
                </div>
              </div>
            </div>

          </div>
        </section>

      </div>
      )}

      {/* Tab 2: Robot Captures Gallery */}
      {activeSubTab === 'captures' && (
        <RobotCaptureGallery
          houseId={houseId}
          robotId={status?.robotId ?? null}
          lang={lang}
          isOwner={selectedHouse?.membership?.role === 'OWNER'}
        />
      )}
    </div>
  );
};
