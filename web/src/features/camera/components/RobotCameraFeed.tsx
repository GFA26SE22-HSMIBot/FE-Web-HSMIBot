import React, { useRef } from 'react';
import { Loader2, RefreshCw, VideoOff } from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { useHouseCameraRobot, useRobotCameraStream } from '../hooks/useRobotCameraStream';

interface RobotCameraFeedProps {
  houseId: number | null;
  imgClassName?: string;
  imgStyle?: React.CSSProperties;
}

const errorKey = (code?: string): string => {
  if (code === 'HOUSE_POLICY_DENIED' || code === 'HOUSE_ACCESS_DENIED' || code === 'ADMIN_HOUSE_ACCESS_DENIED') return 'cameraDenied';
  if (code === 'CAMERA_NOT_CONFIGURED' || code === 'ROBOT_NOT_FOUND') return 'cameraNotConfigured';
  if (code === 'CAMERA_BUSY') return 'cameraBusy';
  return 'cameraUnavailable';
};

/** Live camera of the House robot through the Backend relay, with connecting/reconnecting/error overlays. */
export const RobotCameraFeed: React.FC<RobotCameraFeedProps> = ({ houseId, imgClassName, imgStyle }) => {
  const { t } = useAppTranslation();
  const imgRef = useRef<HTMLImageElement>(null);
  const robot = useHouseCameraRobot(houseId);
  const { state, error, fps, retry } = useRobotCameraStream(robot.robotId ?? null, imgRef);
  const live = state === 'live';

  const failure = robot.failed
    ? { message: t.cameraUnavailable, onRetry: robot.reload }
    : state === 'error'
      ? { message: t[errorKey(error?.code)], onRetry: retry }
      : null;

  return (
    <>
      <img ref={imgRef} alt="Robot camera" className={`${imgClassName ?? ''} ${live ? '' : 'opacity-40'}`} style={imgStyle} />

      <div className="absolute top-3 left-4 flex items-center space-x-2 text-xs font-mono select-none z-30">
        {live ? (
          <span className="px-2.5 py-1 rounded-lg bg-red-600/90 text-white font-black text-[10px] flex items-center space-x-1.5 shadow-md">
            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            <span>{t.streamBadgeLive}</span>
          </span>
        ) : (
          <span className="px-2.5 py-1 rounded-lg bg-slate-700/90 text-slate-200 font-black text-[10px] shadow-md">OFFLINE</span>
        )}
        {live && (
          <span className="px-2 py-1 rounded-lg bg-black/60 backdrop-blur-md text-slate-300 border border-white/10 text-[11px]">
            MJPEG • {fps} fps
          </span>
        )}
      </div>

      {!live && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center text-slate-200 bg-slate-950/60 space-y-3 px-6">
          {failure ? (
            <>
              <VideoOff className="w-8 h-8 text-rose-400" />
              <p className="text-sm font-semibold">{failure.message}</p>
              <button
                type="button"
                onClick={failure.onRetry}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t.cameraRetry}</span>
              </button>
            </>
          ) : robot.robotId === null ? (
            <>
              <VideoOff className="w-8 h-8 text-slate-400" />
              <p className="text-sm font-semibold">{t.cameraNoRobot}</p>
            </>
          ) : (
            <>
              <Loader2 className="w-8 h-8 animate-spin text-slate-300" />
              <p className="text-sm font-semibold">{state === 'reconnecting' ? t.cameraReconnecting : t.cameraConnecting}</p>
            </>
          )}
        </div>
      )}
    </>
  );
};
