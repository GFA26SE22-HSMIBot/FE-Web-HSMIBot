import React, { useEffect, useRef, useState } from 'react';
import {
  Camera, CircleDot, Maximize2, MicOff, Navigation, SlidersHorizontal, Sun, Video, Images,
} from 'lucide-react';
import type { Language } from '../../../types';
import type { HouseDetail } from '../../../services/houseApi';
import { RobotCameraFeed } from '../components/RobotCameraFeed';
import { RobotCaptureGallery } from '../components/RobotCaptureGallery';
import { TeleopPad } from '../components/TeleopPad';
import { VisitorPanel } from '../components/VisitorPanel';
import { useLiveRecognition } from '../hooks/useLiveRecognition';
import { useLiveFire } from '../hooks/useLiveFire';
import { useLiveRobotStatus } from '../../mapping/hooks/useLiveRobotStatus';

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
  const [zoom, setZoom] = useState(1);
  const [notice, setNotice] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const { status, error } = useLiveRobotStatus(houseId, houseId !== null);
  const pose = !error && status?.online && status.source === 'MQTT' ? status.pose : null;
  const heading = pose ? ((pose.yaw * 180 / Math.PI) % 360 + 360) % 360 : null;
  // Overlay tracks only; stranger/fire evidence lives in Nhật ký sự cố.
  const { tracks } = useLiveRecognition(houseId, activeSubTab === 'live');
  const { tracks: fireTracks, lifecycle: fireLifecycle } = useLiveFire(houseId, activeSubTab === 'live');

  const unavailable = vi
    ? 'Chức năng đang chờ kết nối thiết bị.'
    : 'Feature awaiting device connection.';
  const reportUnavailable = () => setNotice(unavailable);

  const fullScreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (viewport.current?.requestFullscreen) await viewport.current.requestFullscreen();
      else setNotice(vi ? 'Trình duyệt chưa hỗ trợ toàn màn hình.' : 'Fullscreen is not supported by this browser.');
    } catch {
      setNotice(vi ? 'Không thể mở toàn màn hình.' : 'Unable to open fullscreen.');
    }
  };

  const toolButton = 'flex h-9 min-w-9 items-center justify-center rounded-xl bg-white/10 px-2 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white cursor-pointer';

  // The Teleop panel only exists on the live tab, so switching tabs unmounts it and its cleanup
  // releases the session: no held direction can survive a tab change.
  const showTeleop = activeSubTab === 'live';

  return (
    <div className="mx-auto max-w-[1700px] p-4 lg:p-6 space-y-6" data-testid="camera-workspace">
      <h1 className="sr-only">{vi ? 'Camera Giám Sát & Điều Khiển Teleop' : 'Surveillance Camera & Teleop Control'}</h1>

      {/* Sub-navigation Tabs (Đồng bộ chuẩn phong cách #incidents) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center bg-slate-100 p-1.5 rounded-2xl border border-slate-200 shadow-inner">
          <button
            type="button"
            onClick={() => onSubTabChange?.('live')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'live'
                ? 'bg-white text-blue-700 shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>{vi ? 'Camera Trực Tiếp & Lái Tay' : 'Live Camera & Teleop'}</span>
            {status?.online && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSubTabChange?.('captures')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'captures'
                ? 'bg-white text-blue-700 shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Images className="w-3.5 h-3.5" />
            <span>{vi ? 'Thư Viện Bản Ghi' : 'Captures Gallery'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-800 font-semibold flex items-center space-x-2 animate-in fade-in">
          <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
          <span>{notice}</span>
        </div>
      )}

      {/* Tab 1: Live Camera Viewport & Teleop Motion Controller */}
      {showTeleop && (
      <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">

        {/* Left Column: Live Camera Viewport. Streaming is independent of Teleop and of any Mission. */}
        <section
          aria-label={vi ? 'Camera trực tiếp' : 'Live camera'}
          ref={viewport}
          className="relative overflow-hidden rounded-3xl border-2 border-slate-900 bg-slate-950 shadow-xl [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen>div:first-child]:aspect-auto [&:fullscreen>div:first-child]:min-h-0 [&:fullscreen>div:first-child]:flex-1"
        >
          <div className="relative aspect-video overflow-hidden">
            <RobotCameraFeed
              houseId={houseId}
              tracks={tracks}
              fireTracks={fireTracks}
              fireLifecycle={fireLifecycle}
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
              <button type="button" className={toolButton} aria-label={vi ? 'Chụp ảnh' : 'Take snapshot'} title={vi ? 'Chụp ảnh' : 'Take Snapshot'} onClick={reportUnavailable}><Camera className="h-4 w-4" /></button>
              <button type="button" className={toolButton} aria-label={vi ? 'Quay video' : 'Record video'} title={vi ? 'Quay video' : 'Record Video'} onClick={reportUnavailable}><CircleDot className="h-4 w-4" /></button>
              <button type="button" className={toolButton} aria-label={vi ? 'Âm thanh hai chiều' : 'Two-way audio'} title={vi ? 'Âm thanh đàm thoại' : 'Two-way Audio'} onClick={reportUnavailable}><MicOff className="h-4 w-4" /></button>
              <button type="button" className={toolButton} aria-label={vi ? 'Hồng ngoại ban đêm' : 'Infrared'} title={vi ? 'Đèn hồng ngoại' : 'Infrared'} onClick={reportUnavailable}><Sun className="h-4 w-4" /></button>
              <button type="button" className={`${toolButton} font-mono text-xs font-bold`} aria-label={vi ? 'Thu phóng hiển thị' : 'Display zoom'} title={vi ? 'Thu phóng màn hình' : 'Display Zoom'} onClick={() => setZoom(old => old >= 2.5 ? 1 : old + 0.5)}>{zoom.toFixed(1)}x</button>
              <button type="button" className={toolButton} aria-label={vi ? 'Toàn màn hình' : 'Fullscreen'} title={vi ? 'Xem toàn màn hình' : 'Toggle Fullscreen'} onClick={() => void fullScreen()}><Maximize2 className="h-4 w-4" /></button>
            </div>
          </div>
        </section>

        {/* Right Column: Teleop Motion Controller — the shared pad, identical to Mapping Studio's. */}
        <section aria-labelledby="teleop-title" className="space-y-5 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs">
          <div className="flex min-w-0 items-center gap-3 border-b border-slate-100 pb-4">
            <div className="shrink-0 rounded-2xl bg-blue-50 p-2.5 text-blue-600">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <h2 id="teleop-title" className="text-sm font-extrabold text-slate-900">
                {vi ? 'Bộ Điều Khiển Chuyển Động Robot (Teleop D-Pad)' : 'Robot Motion Controller (Teleop D-Pad)'}
              </h2>
              <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
                {vi
                  ? 'Nhấn giữ để đi, thả để dừng. Nút DỪNG là dừng mềm qua mạng (vận tốc 0), không phải E-Stop cứng; Robot vẫn có watchdog riêng.'
                  : 'Hold to drive, release to stop. STOP is a software stop over the network (zero velocity), not a hardware E-stop; the Robot keeps its own watchdog.'}
              </p>
            </div>
          </div>

          <TeleopPad
            vi={vi}
            houseId={houseId}
            robotId={status?.robotId ?? null}
            online={!!status?.online}
            limits={status?.teleop ?? null}
            density="comfortable"
          />
        </section>

      </div>
      )}

      {showTeleop && (
        <VisitorPanel
          houseId={houseId}
          isOwner={selectedHouse?.membership?.role === 'OWNER'}
          vi={vi}
        />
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
