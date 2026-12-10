import React, { useRef, useState } from 'react';
import {
  Maximize2, Navigation, SlidersHorizontal,
} from 'lucide-react';
import type { Language } from '../../../types';
import type { HouseDetail } from '../../../services/houseApi';
import { RobotCameraFeed } from '../components/RobotCameraFeed';
import { CameraMiniMapPip } from '../components/CameraMiniMapPip';
import { TeleopPad } from '../components/TeleopPad';
import { useLiveRecognition } from '../hooks/useLiveRecognition';
import { useLiveFire } from '../hooks/useLiveFire';
import { useLiveRobotStatus } from '../../mapping/hooks/useLiveRobotStatus';
import { robotPositionFreshness } from '../../../services/robotLocation';

interface Props {
  lang: Language;
  selectedHouse?: HouseDetail | null;
}

export const LiveTeleopVoiceView: React.FC<Props> = ({
  lang,
  selectedHouse,
}) => (
  <CameraWorkspace
    key={selectedHouse?.house.houseId ?? 'no-house'}
    lang={lang}
    houseId={selectedHouse?.house.houseId ?? null}
    selectedHouse={selectedHouse}
  />
);

const CameraWorkspace: React.FC<{
  lang: Language;
  houseId: number | null;
  selectedHouse?: HouseDetail | null;
}> = ({ lang, houseId, selectedHouse }) => {
  const vi = lang === 'vi';
  const [zoom, setZoom] = useState(1);
  const [notice, setNotice] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const { status, error } = useLiveRobotStatus(houseId, houseId !== null);
  const pose = !error ? status?.pose ?? null : null;
  const poseFresh = !error && robotPositionFreshness(status) === 'CURRENT';
  const poseObservedAt = status?.lastSeenAt ? new Date(status.lastSeenAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB') : null;
  const heading = pose ? ((pose.yaw * 180 / Math.PI) % 360 + 360) % 360 : null;
  // Overlay tracks only; stranger/fire evidence lives in Nhật ký sự cố.
  const { tracks } = useLiveRecognition(houseId, true);
  const { tracks: fireTracks, lifecycle: fireLifecycle } = useLiveFire(houseId, true);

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

  return (
    <div className="mx-auto max-w-[1700px] p-4 lg:p-6 space-y-6" data-testid="camera-workspace">
      <h1 className="sr-only">{vi ? 'Camera Giám Sát & Điều Khiển Robot' : 'Surveillance Camera & Teleop Control'}</h1>

      {notice && (
        <div className="px-4 py-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-800 font-semibold flex items-center space-x-2 animate-in fade-in">
          <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
          <span>{notice}</span>
        </div>
      )}

      {/* Live Camera Viewport & Right Control Column (Compact Teleop + External 2D Map) */}
      <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.95fr)]">

        {/* Left Column: Live Camera Viewport (unobstructed). Streaming is independent of Teleop and of any Mission. */}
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
                {vi
                  ? `${poseFresh ? 'Vị trí hiện tại' : pose ? 'Vị trí gần nhất (cũ)' : 'Chưa có dữ liệu vị trí'}: ${pose ? `(${pose.x.toFixed(2)}, ${pose.y.toFixed(2)}) m` : '—'}`
                  : `${poseFresh ? 'Current position' : pose ? 'Last known position (stale)' : 'Position unavailable'}: ${pose ? `(${pose.x.toFixed(2)}, ${pose.y.toFixed(2)}) m` : '—'}`}
              </div>
              <p className="mt-1">
                {vi ? 'Hướng' : 'Heading'}: {heading === null ? '—' : heading.toFixed(0)}°
                {poseObservedAt && <span> · {vi ? 'telemetry' : 'telemetry'} {poseObservedAt}</span>}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-black/60 p-1.5">
              <button type="button" className={`${toolButton} font-mono text-xs font-bold`} aria-label={vi ? 'Thu phóng hiển thị' : 'Display zoom'} title={vi ? 'Thu phóng màn hình' : 'Display Zoom'} onClick={() => setZoom(old => old >= 2.5 ? 1 : old + 0.5)}>{zoom.toFixed(1)}x</button>
              <button type="button" className={toolButton} aria-label={vi ? 'Toàn màn hình' : 'Fullscreen'} title={vi ? 'Xem toàn màn hình' : 'Toggle Fullscreen'} onClick={() => void fullScreen()}><Maximize2 className="h-4 w-4" /></button>
            </div>
          </div>
        </section>

        {/* Right Column: Compact Teleop Motion Controller + Standalone 2D Map */}
        <div className="space-y-4 min-w-0">
          <section aria-labelledby="teleop-title" className="space-y-3 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <div className="flex min-w-0 items-center gap-2.5 border-b border-slate-100 pb-2.5">
              <div className="shrink-0 rounded-xl bg-blue-50 p-2 text-blue-600">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 id="teleop-title" className="text-xs sm:text-sm font-extrabold text-slate-900">
                  {vi ? 'Điều khiển hướng di chuyển robot' : 'Robot Motion Controller (Teleop D-Pad)'}
                </h2>
                <p className="mt-0.5 text-[10px] leading-3.5 text-slate-500">
                  {vi
                    ? 'Nhấn giữ để di chuyển, thả tay để dừng. Nút DỪNG sẽ tạm dừng robot từ ứng dụng; để ngắt ngay lập tức, hãy dùng nút dừng trên thân robot.'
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
              density="compact"
            />
          </section>

          <CameraMiniMapPip
            houseId={houseId}
            pose={pose}
            online={Boolean(status?.online)}
            lang={lang}
            variant="card"
          />
        </div>

      </div>
    </div>
  );
};
