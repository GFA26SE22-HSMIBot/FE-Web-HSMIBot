import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Camera, CircleDot,
  Maximize2, MicOff, Navigation, RotateCcw, RotateCw, SlidersHorizontal, Square, Sun, Video
} from 'lucide-react';
import type { Language } from '../../../types';
import type { HouseDetail } from '../../../services/houseApi';
import { RobotCameraFeed } from '../components/RobotCameraFeed';
import { useLiveRobotStatus } from '../../mapping/hooks/useLiveRobotStatus';
import { sendTeleopCommand, TeleopError } from '../../../services/realtimeClient';

interface Props {
  lang: Language;
  selectedHouse?: HouseDetail | null;
}

export const LiveTeleopVoiceView: React.FC<Props> = ({ lang, selectedHouse }) => (
  <CameraWorkspace key={selectedHouse?.house.houseId ?? 'no-house'} lang={lang} houseId={selectedHouse?.house.houseId ?? null} selectedHouse={selectedHouse} />
);

const CameraWorkspace: React.FC<{ lang: Language; houseId: number | null; selectedHouse?: HouseDetail | null }> = ({ lang, houseId, selectedHouse }) => {
  const vi = lang === 'vi';
  const [linearSpeed, setLinearSpeed] = useState(0.15);
  const [angularSpeed, setAngularSpeed] = useState(0.35);
  const [zoom, setZoom] = useState(1);
  const [notice, setNotice] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const { status, error } = useLiveRobotStatus(houseId, houseId !== null);
  const pose = !error && status?.online && status.source === 'MQTT' ? status.pose : null;
  const heading = pose ? ((pose.yaw * 180 / Math.PI) % 360 + 360) % 360 : null;

  const unavailable = vi
    ? 'Chức năng đang chờ kết nối thiết bị.'
    : 'Feature awaiting device connection.';
  const reportUnavailable = () => setNotice(unavailable);

  const keysPressed = useRef<Set<string>>(new Set());
  const desiredVelocity = useRef({ linear: 0, angular: 0 });
  // A zero command is an unconditional STOP that also cancels a running Mission. Only send one when
  // this page really holds Teleop, or when the operator explicitly asks for an emergency STOP.
  const holdsTeleop = useRef(false);
  const teleopSession = useRef(`web-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`);
  const teleopSequence = useRef(0);
  const [driving, setDriving] = useState(false);

  const dispatchTeleop = (linear: number, angular: number) => {
    if (!houseId) {
      setNotice(vi ? 'Vui lòng chọn một ngôi nhà để điều khiển Robot.' : 'Please select a house to control the Robot.');
      return;
    }
    if (!status?.online || !status.robotId) {
      setDriving(false);
      setNotice(vi ? 'Robot đang offline; lệnh Teleop không được gửi.' : 'Robot is offline; Teleop was not sent.');
      return;
    }
    const lx = Number(linear.toFixed(2));
    const az = Number(angular.toFixed(2));
    sendTeleopCommand(houseId, { linearX: lx, angularZ: az, robotId: status.robotId,
      sessionId: teleopSession.current, sequence: ++teleopSequence.current })
      .then(() => { holdsTeleop.current = lx !== 0 || az !== 0; })
      .catch(error => {
        // One sample that lost its race with the 10 Hz stream is already superseded; the next
        // sample carries a higher sequence. Anything else means control is gone: fail safe.
        if (error instanceof TeleopError && error.code === 'TELEOP_SEQUENCE_REPLAY') return;
        holdsTeleop.current = false;
        desiredVelocity.current = { linear: 0, angular: 0 };
        setDriving(false);
        setNotice(error instanceof Error ? error.message : (vi ? 'Teleop không khả dụng.' : 'Teleop unavailable.'));
      });
    if (lx !== 0 || az !== 0) {
      setDriving(true);
      setNotice(vi ? `Đang lái Robot: Vận tốc tuyến tính ${lx} m/s, Góc xoay ${az} rad/s` : `Driving Robot: Linear ${lx} m/s, Angular ${az} rad/s`);
    } else {
      setDriving(false);
      setNotice(vi ? 'Robot đã dừng di chuyển.' : 'Robot stopped.');
    }
  };

  /** Holding a control: the Robot keeps this sample only while the 10 Hz stream renews it. */
  const transmitTeleop = (linear: number, angular: number) => {
    desiredVelocity.current = { linear, angular };
    dispatchTeleop(linear, angular);
  };

  /** Releasing a control, leaving the page or losing focus: stop only what this page is driving. */
  const releaseTeleop = () => {
    desiredVelocity.current = { linear: 0, angular: 0 };
    if (!holdsTeleop.current) {
      setDriving(false);
      return;
    }
    dispatchTeleop(0, 0);
  };

  /** The operator asked for an emergency STOP: always sent, Mission running or not. */
  const emergencyStop = () => {
    keysPressed.current.clear();
    desiredVelocity.current = { linear: 0, angular: 0 };
    dispatchTeleop(0, 0);
  };

  useEffect(() => {
    // The Robot's authority window is 350 ms: a held control must be renewed or motion stops.
    const timer = window.setInterval(() => {
      const command = desiredVelocity.current;
      if (command.linear !== 0 || command.angular !== 0) dispatchTeleop(command.linear, command.angular);
    }, 100);
    const stop = () => {
      keysPressed.current.clear();
      releaseTeleop();
    };
    const hidden = () => { if (document.visibilityState !== 'visible') stop(); };
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', hidden);
      stop();
    };
  }, [houseId, status?.online, status?.robotId, vi]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, button, a, [role="dialog"]')))
      ) return;

      const key = event.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
        if (key === ' ') {
          emergencyStop();
          return;
        }
        keysPressed.current.add(key);
        let lin = 0;
        let ang = 0;
        if (keysPressed.current.has('w') || keysPressed.current.has('arrowup')) lin += linearSpeed;
        if (keysPressed.current.has('s') || keysPressed.current.has('arrowdown')) lin -= linearSpeed;
        if (keysPressed.current.has('a') || keysPressed.current.has('arrowleft')) ang += angularSpeed;
        if (keysPressed.current.has('d') || keysPressed.current.has('arrowright')) ang -= angularSpeed;
        transmitTeleop(lin, ang);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (keysPressed.current.has(key)) {
        keysPressed.current.delete(key);
        if (keysPressed.current.size === 0) {
          releaseTeleop();
        } else {
          let lin = 0;
          let ang = 0;
          if (keysPressed.current.has('w') || keysPressed.current.has('arrowup')) lin += linearSpeed;
          if (keysPressed.current.has('s') || keysPressed.current.has('arrowdown')) lin -= linearSpeed;
          if (keysPressed.current.has('a') || keysPressed.current.has('arrowleft')) ang += angularSpeed;
          if (keysPressed.current.has('d') || keysPressed.current.has('arrowright')) ang -= angularSpeed;
          transmitTeleop(lin, ang);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [houseId, linearSpeed, angularSpeed, vi]);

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
      {/* Top Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-xs text-xl">
            <Video className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2.5">
              <h1 className="text-base font-extrabold text-slate-900">
                {vi ? 'Camera Giám Sát & Điều Khiển Teleop' : 'Surveillance Camera & Teleop Control'}
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                status?.online ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}>
                {status?.online ? 'ROBOT ONLINE' : 'ROBOT OFFLINE'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              {selectedHouse ? selectedHouse.house.houseName : (vi ? 'Chọn ngôi nhà' : 'Select house')} · {vi ? 'Luồng video thời gian thực (Step: STREAM) và điều khiển chuyển động thủ công' : 'Realtime camera stream and manual motion control'}
            </p>
          </div>
        </div>

        {/* Right Info / Notice Badge */}
        {notice && (
          <div className="px-3.5 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 font-semibold flex items-center space-x-2 animate-in fade-in">
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
            <span>{notice}</span>
          </div>
        )}
      </div>

      {/* Main Two-Column Layout */}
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
                {driving && (
                  <p className="mt-0.5 text-xs text-blue-600 font-bold animate-pulse">
                    ⚡ {vi ? 'Đang truyền lệnh di chuyển...' : 'Transmitting movement commands...'}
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
                  onMouseDown={() => transmitTeleop(linearSpeed, 0)}
                  onMouseUp={releaseTeleop}
                  onMouseLeave={releaseTeleop}
                  onTouchStart={() => transmitTeleop(linearSpeed, 0)}
                  onTouchEnd={releaseTeleop}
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
                  onMouseDown={() => transmitTeleop(0, angularSpeed)}
                  onMouseUp={releaseTeleop}
                  onMouseLeave={releaseTeleop}
                  onTouchStart={() => transmitTeleop(0, angularSpeed)}
                  onTouchEnd={releaseTeleop}
                >
                  <ArrowLeft className="h-5 w-5 text-blue-600" />
                  <span className="font-mono text-xs font-bold text-slate-700">A</span>
                </button>
                <button
                  type="button"
                  className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600 sm:min-h-16 transition cursor-pointer active:scale-95"
                  aria-label={vi ? 'Xoay tại chỗ (giữ để quay)' : 'Rotate in place (hold to turn)'}
                  title={vi ? 'Giữ để quay tại chỗ; nhả ra là dừng' : 'Hold to rotate in place; release to stop'}
                  onMouseDown={() => transmitTeleop(0, angularSpeed)}
                  onMouseUp={releaseTeleop}
                  onMouseLeave={releaseTeleop}
                  onTouchStart={() => transmitTeleop(0, angularSpeed)}
                  onTouchEnd={releaseTeleop}
                >
                  <RotateCw className="h-5 w-5" />
                  <span className="font-mono text-xs font-bold">360°</span>
                </button>
                <button
                  type="button"
                  className={driveButton}
                  aria-label={vi ? 'Rẽ phải (D)' : 'Turn right (D)'}
                  onMouseDown={() => transmitTeleop(0, -angularSpeed)}
                  onMouseUp={releaseTeleop}
                  onMouseLeave={releaseTeleop}
                  onTouchStart={() => transmitTeleop(0, -angularSpeed)}
                  onTouchEnd={releaseTeleop}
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
                  onMouseDown={() => transmitTeleop(-linearSpeed, 0)}
                  onMouseUp={releaseTeleop}
                  onMouseLeave={releaseTeleop}
                  onTouchStart={() => transmitTeleop(-linearSpeed, 0)}
                  onTouchEnd={releaseTeleop}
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
    </div>
  );
};
