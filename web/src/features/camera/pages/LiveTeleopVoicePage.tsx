import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bot, Camera, CircleDot,
  DoorClosed, Flame, Maximize2, Mic, MicOff, Navigation, Plus,
  RotateCcw, RotateCw, Send, ShieldCheck, SlidersHorizontal, Sparkles, Square, Sun, User,
} from 'lucide-react';
import type { Language } from '../../../types';
import type { HouseDetail } from '../../../services/houseApi';
import { RobotCameraFeed } from '../components/RobotCameraFeed';
import { useLiveRobotStatus } from '../../mapping/hooks/useLiveRobotStatus';
import { sendTeleopCommand, TeleopError } from '../../../services/realtimeClient';

interface Props { lang: Language; selectedHouse?: HouseDetail | null; }
type DraftMessage = { id: number; text: string; time: string };

// Remote command APIs are unavailable. UI actions must not send velocity, create a
// Mission, or invent a Robot/AI response. Remount local drafts when the House changes.
export const LiveTeleopVoiceView: React.FC<Props> = ({ lang, selectedHouse }) => (
  <CameraWorkspace key={selectedHouse?.house.houseId ?? 'no-house'} lang={lang} houseId={selectedHouse?.house.houseId ?? null} />
);

const CameraWorkspace: React.FC<{ lang: Language; houseId: number | null }> = ({ lang, houseId }) => {
  const vi = lang === 'vi';
  const [linearSpeed, setLinearSpeed] = useState(0.10);
  const [angularSpeed, setAngularSpeed] = useState(0.35);
  const [zoom, setZoom] = useState(1);
  const [notice, setNotice] = useState('');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<DraftMessage[]>([]);
  const viewport = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const messageId = useRef(0);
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
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
          (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, button, a, [role="dialog"]')))) return;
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

  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [messages]);

  const prepareCommand = (text: string) => { setInput(text); composer.current?.focus(); };
  const sendDraft = () => {
    const text = input.trim();
    if (!text) return;
    setMessages(previous => [...previous, {
      id: ++messageId.current, text,
      time: new Date().toLocaleTimeString(vi ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' }),
    }].slice(-50));
    setInput('');
  };
  const fullScreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (viewport.current?.requestFullscreen) await viewport.current.requestFullscreen();
      else setNotice(vi ? 'Trình duyệt chưa hỗ trợ toàn màn hình.' : 'Fullscreen is not supported by this browser.');
    } catch { setNotice(vi ? 'Không thể mở toàn màn hình.' : 'Unable to open fullscreen.'); }
  };
  const driveButton = 'flex min-h-14 sm:min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white text-slate-800 shadow-sm transition hover:border-blue-400 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 active:bg-blue-100';
  const toolButton = 'flex h-9 min-w-9 items-center justify-center rounded-xl bg-white/10 px-2 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white';
  const quickTargets = [
    { Icon: Flame, label: vi ? 'Kiểm tra bếp ga' : 'Inspect kitchen stove', text: vi ? 'Kiểm tra bếp ga và chụp ảnh.' : 'Inspect the kitchen stove and take a photo.', style: 'border-amber-200 bg-amber-50 text-amber-900' },
    { Icon: DoorClosed, label: vi ? 'Quan sát cửa chính' : 'Inspect front door', text: vi ? 'Kiểm tra cửa chính đã đóng chưa.' : 'Check whether the front door is closed.', style: 'border-blue-200 bg-blue-50 text-blue-800' },
    { Icon: ShieldCheck, label: vi ? 'Tuần tra phòng khách' : 'Patrol living room', text: vi ? 'Tuần tra phòng khách.' : 'Patrol the living room.', style: 'border-emerald-200 bg-emerald-50 text-emerald-900' },
    { Icon: ShieldCheck, label: vi ? 'Kiểm tra ban công BBQ' : 'Inspect BBQ balcony', text: vi ? 'Kiểm tra khu vực ban công BBQ.' : 'Inspect the BBQ balcony.', style: 'border-orange-200 bg-orange-50 text-orange-900' },
  ];

  return <div className="mx-auto max-w-[1800px] p-4 lg:p-6" data-testid="camera-workspace">
    <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-5">
        <section aria-label={vi ? 'Camera trực tiếp' : 'Live camera'} ref={viewport} className="relative overflow-hidden rounded-3xl border-2 border-slate-800 bg-slate-950 shadow-lg [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen>div:first-child]:aspect-auto [&:fullscreen>div:first-child]:min-h-0 [&:fullscreen>div:first-child]:flex-1">
          <div className="relative aspect-video overflow-hidden">
            <RobotCameraFeed houseId={houseId} imgClassName="h-full w-full object-contain transition-transform" imgStyle={{ transform: `scale(${zoom})` }} />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-20" aria-hidden="true">
              <div className="h-16 w-16 rounded-full border border-white/50" />
              <div className="absolute inset-x-8 top-1/2 h-px bg-white/30" /><div className="absolute inset-y-8 left-1/2 w-px bg-white/30" />
            </div>
          </div>
          <div className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 bg-slate-950 p-3 sm:p-4">
            <div className="rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-[11px] text-slate-400" data-testid="camera-pose">
              <div className="flex items-center gap-2 text-xs font-bold text-white"><Navigation className="h-4 w-4 text-blue-400" />X: {pose ? pose.x.toFixed(2) : '—'} m | Y: {pose ? pose.y.toFixed(2) : '—'} m</div>
              <p className="mt-1">{vi ? 'Hướng' : 'Heading'}: {heading === null ? '—' : heading.toFixed(0)}° · {vi ? 'Tốc độ thực' : 'Actual speed'}: — m/s</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-black/60 p-1.5">
              <button type="button" className={toolButton} aria-label={vi ? 'Chụp ảnh' : 'Take snapshot'} title={vi ? 'Chụp ảnh — chưa kết nối' : 'Snapshot — not connected'} onClick={reportUnavailable}><Camera className="h-4 w-4" /></button>
              <button type="button" className={toolButton} aria-label={vi ? 'Quay video' : 'Record video'} title={vi ? 'Quay video — chưa kết nối' : 'Video — not connected'} onClick={reportUnavailable}><CircleDot className="h-4 w-4" /></button>
              <button type="button" className={toolButton} aria-label={vi ? 'Âm thanh hai chiều' : 'Two-way audio'} title={vi ? 'Âm thanh hai chiều — chưa kết nối' : 'Two-way audio — not connected'} onClick={reportUnavailable}><MicOff className="h-4 w-4" /></button>
              <button type="button" className={toolButton} aria-label={vi ? 'Hồng ngoại' : 'Infrared'} title={vi ? 'Hồng ngoại — chưa kết nối' : 'Infrared — not connected'} onClick={reportUnavailable}><Sun className="h-4 w-4" /></button>
              <button type="button" className={`${toolButton} font-mono text-xs font-bold`} aria-label={vi ? 'Thu phóng hiển thị' : 'Display zoom'} title={vi ? 'Thu phóng hình ảnh trên màn hình' : 'Zoom the image on this screen'} onClick={() => setZoom(old => old === 3 ? 1 : old + 0.5)}>{zoom.toFixed(1)}x</button>
              <button type="button" className={toolButton} aria-label={vi ? 'Toàn màn hình' : 'Fullscreen'} onClick={() => void fullScreen()}><Maximize2 className="h-4 w-4" /></button>
            </div>
          </div>
        </section>

        <section aria-labelledby="teleop-title" className="space-y-5 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
              <div className="shrink-0 rounded-2xl bg-blue-50 p-2.5 text-blue-600"><SlidersHorizontal className="h-5 w-5" /></div>
              <div><h1 id="teleop-title" className="text-sm font-extrabold text-slate-900">{vi ? 'Bộ Điều Khiển Chuyển Động Robot (Teleop D-Pad)' : 'Robot Motion Controller (Teleop D-Pad)'}</h1><p className="mt-1 text-xs text-slate-400">{vi ? (driving ? '⚡ Đang lái Robot...' : 'Sẵn sàng điều khiển · WASD / Phím mũi tên') : (driving ? '⚡ Driving Robot...' : 'Ready to drive · WASD / Arrow Keys')}</p></div>
            </div>
            <button type="button" onClick={emergencyStop} className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-red-500/20 hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"><Square className="h-3.5 w-3.5 fill-current" />{vi ? 'DỪNG KHẨN CẤP (SPACE)' : 'EMERGENCY STOP (SPACE)'}</button>
          </div>
          <div className="grid items-center gap-5 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <div role="group" aria-label="Teleop D-Pad" className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="mx-auto grid max-w-[230px] grid-cols-3 gap-2.5">
                <button type="button" className={driveButton} aria-label={vi ? 'Quay camera trái' : 'Pan camera left'} onClick={reportUnavailable}><RotateCcw className="h-4 w-4 text-slate-400" /></button>
                <button type="button" className={driveButton} aria-label={vi ? 'Tiến (W)' : 'Forward (W)'} onMouseDown={() => transmitTeleop(linearSpeed, 0)} onMouseUp={releaseTeleop} onMouseLeave={releaseTeleop} onTouchStart={() => transmitTeleop(linearSpeed, 0)} onTouchEnd={releaseTeleop}><ArrowUp className="h-5 w-5 text-blue-600" /><span className="font-mono text-xs font-bold">W</span></button>
                <button type="button" className={driveButton} aria-label={vi ? 'Quay camera phải' : 'Pan camera right'} onClick={reportUnavailable}><RotateCw className="h-4 w-4 text-slate-400" /></button>
                <button type="button" className={driveButton} aria-label={vi ? 'Rẽ trái (A)' : 'Turn left (A)'} onMouseDown={() => transmitTeleop(0, angularSpeed)} onMouseUp={releaseTeleop} onMouseLeave={releaseTeleop} onTouchStart={() => transmitTeleop(0, angularSpeed)} onTouchEnd={releaseTeleop}><ArrowLeft className="h-5 w-5 text-blue-600" /><span className="font-mono text-xs font-bold">A</span></button>
                <button type="button" className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600 sm:min-h-16" aria-label={vi ? 'Xoay 360 độ' : 'Rotate 360 degrees'} onClick={() => transmitTeleop(0, angularSpeed)}><RotateCw className="h-5 w-5" /><span className="font-mono text-xs font-bold">360°</span></button>
                <button type="button" className={driveButton} aria-label={vi ? 'Rẽ phải (D)' : 'Turn right (D)'} onMouseDown={() => transmitTeleop(0, -angularSpeed)} onMouseUp={releaseTeleop} onMouseLeave={releaseTeleop} onTouchStart={() => transmitTeleop(0, -angularSpeed)} onTouchEnd={releaseTeleop}><ArrowRight className="h-5 w-5 text-blue-600" /><span className="font-mono text-xs font-bold">D</span></button>
                <button type="button" className={driveButton} aria-label={vi ? 'Hạ camera' : 'Tilt camera down'} onClick={reportUnavailable}><span className="font-mono text-xs font-bold">T−</span></button>
                <button type="button" className={driveButton} aria-label={vi ? 'Lùi (S)' : 'Backward (S)'} onMouseDown={() => transmitTeleop(-linearSpeed, 0)} onMouseUp={releaseTeleop} onMouseLeave={releaseTeleop} onTouchStart={() => transmitTeleop(-linearSpeed, 0)} onTouchEnd={releaseTeleop}><ArrowDown className="h-5 w-5 text-blue-600" /><span className="font-mono text-xs font-bold">S</span></button>
                <button type="button" className={driveButton} aria-label={vi ? 'Nâng camera' : 'Tilt camera up'} onClick={reportUnavailable}><span className="font-mono text-xs font-bold">T+</span></button>
              </div>
            </div>
            <div className="min-w-0 space-y-7">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700"><label htmlFor="teleop-linear-speed">{vi ? 'Tốc Độ Tuyến Tính (Linear Speed)' : 'Linear Speed'}</label><output htmlFor="teleop-linear-speed" className="font-mono text-sm text-blue-600">{linearSpeed.toFixed(2)} m/s</output></div>
                <input id="teleop-linear-speed" type="range" min="0.05" max="0.20" step="0.01" value={linearSpeed} onChange={e => setLinearSpeed(Number(e.target.value))} className="h-2 w-full cursor-pointer accent-blue-600" />
                <div className="flex justify-between gap-2 font-mono text-[10px] text-slate-400"><span>0.05 m/s</span><span>0.10 m/s</span><span>0.20 m/s (Max)</span></div>
              </div>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700"><label htmlFor="teleop-angular-speed">{vi ? 'Tốc Độ Góc Xoay (Angular Speed)' : 'Angular Speed'}</label><output htmlFor="teleop-angular-speed" className="font-mono text-sm text-indigo-600">{angularSpeed.toFixed(2)} rad/s</output></div>
                <input id="teleop-angular-speed" type="range" min="0.10" max="0.50" step="0.05" value={angularSpeed} onChange={e => setAngularSpeed(Number(e.target.value))} className="h-2 w-full cursor-pointer accent-indigo-600" />
                <div className="flex justify-between gap-2 font-mono text-[10px] text-slate-400"><span>0.10 rad/s</span><span>0.30 rad/s</span><span>0.50 rad/s (Max)</span></div>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">{vi ? 'Giữ phím để duy trì deadman 10 Hz. Trần vận hành là 0,20 m/s; trần cơ khí 0,50 m/s chỉ mở sau khi kiểm thử phần cứng. Nên bắt đầu ở 0,10 m/s.' : 'Hold a control to maintain the 10 Hz deadman. The operating ceiling is 0.20 m/s; the 0.50 m/s mechanical ceiling stays closed until hardware testing. Start at 0.10 m/s.'}</p>
            </div>
          </div>
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <h2 className="flex items-center gap-2 text-xs font-bold text-slate-600"><Navigation className="h-4 w-4 text-blue-600" />{vi ? 'Lối Tắt Kiểm Tra Nhanh Phòng & Vị Trí:' : 'Quick Room & Location Inspection:'}</h2>
            <div className="flex flex-wrap gap-2">{quickTargets.map(({ Icon, label, text, style }) => <button key={label} type="button" onClick={() => prepareCommand(text)} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition hover:brightness-95 ${style}`}><Icon className="h-4 w-4 shrink-0" />{label}</button>)}</div>
          </div>
          <p role="status" aria-live="polite" className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${notice ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-500'}`}>{notice || (vi ? 'Teleop, PTZ, chụp/quay và âm thanh đang chờ kết nối điều khiển.' : 'Teleop, PTZ, capture and audio are awaiting a control connection.')}</p>
        </section>
      </div>

      <aside aria-labelledby="camera-chat-title" className="flex h-[740px] min-w-0 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm xl:sticky xl:top-6 xl:h-[calc(100dvh-140px)] xl:min-h-[680px]">
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div className="flex min-w-0 items-start gap-3"><div className="rounded-2xl bg-blue-50 p-2.5 text-blue-600"><Sparkles className="h-5 w-5" /></div><div><h2 id="camera-chat-title" className="text-sm font-extrabold text-slate-900">{vi ? 'Trung Tâm Lệnh & Hội Thoại AI' : 'AI Command & Conversation Center'}</h2><p className="mt-1 text-xs text-slate-400">{vi ? 'Giọng nói · Văn bản · Điều khiển Robot' : 'Voice · Text · Robot control'}</p><span className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />{vi ? 'AI chưa kết nối' : 'AI not connected'}</span></div></div>
          <button type="button" aria-label={vi ? 'Đoạn chat mới' : 'New conversation'} title={vi ? 'Đoạn chat mới' : 'New conversation'} onClick={() => { setMessages([]); setInput(''); composer.current?.focus(); }} className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><Plus className="h-4 w-4" /></button>
        </header>
        <div ref={feed} role="log" aria-label={vi ? 'Hội thoại AI' : 'AI conversation'} aria-live="polite" className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-slate-50/40 p-4 sm:p-5">
          <div className="flex items-start gap-3"><div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-emerald-600"><Bot className="h-4 w-4" /></div><div className="min-w-0 flex-1 rounded-2xl rounded-tl-none border border-slate-200 bg-white p-4"><p className="text-xs font-bold text-slate-600">{vi ? 'Robot Quản Gia HSMIBot' : 'HSMIBot Assistant'}</p><p className="mt-2 text-sm leading-relaxed text-slate-600">{vi ? 'Nhập yêu cầu hoặc chọn lối tắt để soạn lệnh cho Robot. Hội thoại AI và điều khiển giọng nói đang chờ kết nối.' : 'Type a request or choose a shortcut to compose a Robot command. AI conversation and voice control are awaiting connection.'}</p></div></div>
          <div className="flex items-start gap-3"><div className="rounded-xl border border-purple-200 bg-purple-50 p-2 text-purple-600"><Sparkles className="h-4 w-4" /></div><div className="min-w-0 flex-1 rounded-2xl rounded-tl-none border border-purple-200 bg-purple-50/50 p-4"><p className="font-mono text-[11px] font-bold text-purple-700">AI NLU INTENT PARSER</p><div className="mt-3 space-y-2 text-xs text-purple-900"><p>Intent: <span className="rounded bg-purple-100 px-2 py-0.5 font-mono">—</span></p><p>Target: —</p></div><div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-purple-100 pt-3 font-mono text-[10px] text-purple-600"><span>Confidence: —</span><span>{vi ? 'Chờ kết nối' : 'Awaiting connection'}</span></div></div></div>
          {messages.map(message => <div key={message.id} className="ml-5 flex items-start justify-end gap-3"><div className="min-w-0 max-w-full rounded-2xl rounded-tr-none bg-blue-600 p-4 text-white shadow-sm"><div className="mb-2 flex items-center justify-between gap-3 text-[10px] text-blue-100"><span>{vi ? 'Bạn' : 'You'}</span><time>{message.time}</time></div><p className="whitespace-pre-wrap break-words text-sm leading-relaxed [overflow-wrap:anywhere]">{message.text}</p><p className="mt-3 border-t border-white/20 pt-2 text-[11px] text-blue-100">{vi ? 'Chưa gửi · AI chưa kết nối. Robot chưa nhận lệnh.' : 'Not sent · AI is not connected. The Robot has not received this command.'}</p></div><div className="rounded-xl bg-blue-50 p-2 text-blue-600"><User className="h-4 w-4" /></div></div>)}
        </div>
        <div className="space-y-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{vi ? 'Gợi ý lệnh nhanh:' : 'Quick command suggestions:'}</p><div className="grid grid-cols-3 gap-2">{(vi ? ['Vị trí?', 'Tuần tra', 'Về dock'] : ['Location?', 'Patrol', 'Return to dock']).map(text => <button key={text} type="button" onClick={() => prepareCommand(text)} className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-bold text-slate-600 hover:border-blue-300 hover:text-blue-600">“{text}”</button>)}</div></div>
        <form className="flex items-end gap-2 border-t border-slate-100 p-4" onSubmit={event => { event.preventDefault(); sendDraft(); }}>
          <button type="button" aria-label={vi ? 'Lệnh giọng nói' : 'Voice command'} onClick={reportUnavailable} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-600 text-white hover:bg-sky-700"><Mic className="h-5 w-5" /></button>
          <label htmlFor="camera-chat-input" className="sr-only">{vi ? 'Nhập lệnh cho Robot' : 'Enter a Robot command'}</label>
          <textarea id="camera-chat-input" ref={composer} value={input} maxLength={2000} rows={2} onChange={event => setInput(event.target.value)} placeholder={vi ? 'Nhập lệnh bằng tiếng Việt hoặc English…' : 'Type a command in Vietnamese or English…'} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); sendDraft(); } }} className="min-w-0 flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
          <button type="submit" aria-label={vi ? 'Gửi lệnh' : 'Send command'} disabled={!input.trim()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-600 text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-35"><Send className="h-5 w-5" /></button>
        </form>
        <p className="px-4 pb-3 text-center text-[10px] text-slate-400">{vi ? 'Tin nhắn hiện chỉ là bản nháp trong phiên này, chưa gửi tới Robot.' : 'Messages are drafts in this session; they are not sent to the Robot.'}</p>
      </aside>
    </div>
  </div>;
};
