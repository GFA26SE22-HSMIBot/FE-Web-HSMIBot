import React, { useRef, useState } from 'react';
import { Loader2, Play, RefreshCw, Square, VideoOff } from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { useHouseCameraRobot, useRobotCameraStream } from '../hooks/useRobotCameraStream';
import { LiveRecognitionTrack, useLiveRecognition } from '../hooks/useLiveRecognition';
import { LiveFireTrack, useLiveFire } from '../hooks/useLiveFire';
import { RecognitionOverlay } from './RecognitionOverlay';
import { FireOverlay } from './FireOverlay';

interface RobotCameraFeedProps {
  houseId: number | null;
  robotId?: number | null;
  imgClassName?: string;
  imgStyle?: React.CSSProperties;
  autoStart?: boolean;
  streamEnabled?: boolean;
  onToggleStream?: (active: boolean) => void;
  /** When provided by a parent that already owns useLiveRecognition, avoids a second STOMP subscription. */
  tracks?: LiveRecognitionTrack[];
  /** When provided by a parent that already owns useLiveFire, avoids a second STOMP subscription. */
  fireTracks?: LiveFireTrack[];
  fireLifecycle?: string;
}

const errorKey = (code?: string): string => {
  if (code === 'HOUSE_POLICY_DENIED' || code === 'HOUSE_ACCESS_DENIED' || code === 'ADMIN_HOUSE_ACCESS_DENIED'
    || code === 'UNAUTHORIZED') return 'cameraDenied';
  if (code === 'CAMERA_NOT_CONFIGURED' || code === 'ROBOT_NOT_FOUND' || code === 'CAMERA_DISABLED') return 'cameraNotConfigured';
  if (code === 'CAMERA_BUSY') return 'cameraBusy';
  if (code === 'CAMERA_DISCONNECTED') return 'cameraDisconnected';
  return 'cameraUnavailable';
};

/** Live camera of the House robot through the Backend relay, with on-demand streaming toggle. */
export const RobotCameraFeed: React.FC<RobotCameraFeedProps> = ({
  houseId,
  robotId: robotIdProp,
  imgClassName,
  imgStyle,
  autoStart = false,
  streamEnabled,
  onToggleStream,
  tracks: tracksProp,
  fireTracks: fireTracksProp,
  fireLifecycle: fireLifecycleProp,
}) => {
  const { t, isVI } = useAppTranslation();
  const imgRef = useRef<HTMLImageElement>(null);
  const [internalActive, setInternalActive] = useState(autoStart);
  const isStreamActive = streamEnabled !== undefined ? streamEnabled : internalActive;

  const handleToggleStream = (nextState: boolean) => {
    setInternalActive(nextState);
    onToggleStream?.(nextState);
  };

  const shouldLookupRobot = robotIdProp === undefined && isStreamActive;
  const robot = useHouseCameraRobot(houseId, shouldLookupRobot);
  const resolvedRobotId = robotIdProp !== undefined ? robotIdProp : (robot.robotId ?? null);
  const { state, error, fps, retry } = useRobotCameraStream(resolvedRobotId, imgRef, isStreamActive);
  const owned = useLiveRecognition(houseId, tracksProp === undefined && isStreamActive);
  const tracks = tracksProp ?? owned.tracks;
  const ownedFire = useLiveFire(houseId, fireTracksProp === undefined && isStreamActive);
  const fireTracks = fireTracksProp ?? ownedFire.tracks;
  const fireLifecycle = fireLifecycleProp ?? ownedFire.lifecycle;
  const live = isStreamActive && state === 'live';

  const failure = shouldLookupRobot && robot.failed
    ? { message: t.cameraUnavailable, onRetry: robot.reload }
    : state === 'error'
      ? { message: t[errorKey(error?.code)], onRetry: retry }
      : null;

  return (
    <>
      <img ref={imgRef} alt="Robot camera" className={`${imgClassName ?? ''} ${live ? '' : 'opacity-30'}`} style={imgStyle} />
      {live && <RecognitionOverlay tracks={tracks} imageRef={imgRef} vi={isVI} />}
      {live && <FireOverlay tracks={fireTracks} imageRef={imgRef} vi={isVI} lifecycle={fireLifecycle} />}

      {/* Top Left Live/Offline Badge */}
      <div className="absolute top-3 left-4 flex items-center space-x-2 text-xs font-mono select-none z-30">
        {live ? (
          <span className="px-2.5 py-1 rounded-lg bg-red-600/90 text-white font-black text-[10px] flex items-center space-x-1.5 shadow-md">
            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            <span>{t.streamBadgeLive}</span>
          </span>
        ) : (
          <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 text-slate-300 font-bold text-[10px] shadow-md border border-slate-700/60">
            {isStreamActive ? (isVI ? 'Đang kết nối' : 'CONNECTING') : (isVI ? 'Đang chờ' : 'STANDBY')}
          </span>
        )}
        {live && (
          <span className="px-2 py-1 rounded-lg bg-black/60 backdrop-blur-md text-slate-300 border border-white/10 text-[11px]">
            {isVI ? 'Đang phát trực tiếp' : `MJPEG • ${fps} fps`}
          </span>
        )}
        {live && fireTracks.some((tr) => tr.label.toLowerCase() === 'fire') && (
          <span className="px-2.5 py-1 rounded-lg bg-orange-600/95 text-white font-black text-[10px] shadow-md border border-orange-400/40">
            {isVI ? 'LỬA' : 'FIRE'}
          </span>
        )}
      </div>

      {/* Top Right Stop Stream Button when Live or Connecting */}
      {isStreamActive && (
        <div className="absolute top-3 right-4 z-30">
          <button
            type="button"
            onClick={() => handleToggleStream(false)}
            className="px-3 py-1 rounded-lg bg-slate-900/80 hover:bg-rose-900/60 text-slate-200 hover:text-rose-200 border border-slate-700/80 hover:border-rose-500/50 text-[11px] font-bold flex items-center space-x-1.5 transition cursor-pointer backdrop-blur-md shadow-md"
            title={isVI ? 'Tắt camera' : 'Stop stream'}
          >
            <Square className="w-3 h-3 fill-current text-rose-400" />
            <span>{isVI ? 'Tắt camera' : 'Stop Stream'}</span>
          </button>
        </div>
      )}

      {/* Standby View: Display only the start stream button */}
      {!isStreamActive && (
        <div className="absolute inset-0 z-20 flex items-center justify-center text-center text-slate-200 bg-gradient-to-b from-slate-900/95 via-slate-950/95 to-slate-950 px-6 select-none">
          <button
            type="button"
            onClick={() => handleToggleStream(true)}
            className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold transition shadow-lg shadow-blue-600/30 flex items-center space-x-2.5 cursor-pointer active:scale-95"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{isVI ? 'Xem camera trực tiếp' : 'Start Camera Stream'}</span>
          </button>
        </div>
      )}

      {/* Connecting / Error Overlays when isStreamActive is true */}
      {isStreamActive && !live && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center text-slate-200 bg-slate-950/80 space-y-3 px-6">
          {failure ? (
            <>
              <VideoOff className="w-8 h-8 text-rose-400" />
              <p className="text-sm font-semibold">{failure.message}</p>
              <div className="flex items-center space-x-2 pt-1">
                <button
                  type="button"
                  onClick={failure.onRetry}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t.cameraRetry}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleStream(false)}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Square className="w-3 h-3" />
                  <span>{isVI ? 'Đóng camera' : 'Close Stream'}</span>
                </button>
              </div>
            </>
          ) : robot.robotId === null ? (
            <>
              <VideoOff className="w-8 h-8 text-slate-400" />
              <p className="text-sm font-semibold">{t.cameraNoRobot}</p>
              <button
                type="button"
                onClick={() => handleToggleStream(false)}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-bold cursor-pointer"
              >
                {isVI ? 'Đóng' : 'Close'}
              </button>
            </>
          ) : (
            <>
              <Loader2 className="w-8 h-8 animate-spin text-blue-400" />
              <p className="text-sm font-semibold">{state === 'reconnecting' ? t.cameraReconnecting : t.cameraConnecting}</p>
              <p className="text-xs text-slate-400 max-w-xs">{isVI ? 'Đang kết nối tới camera của robot...' : 'Establishing STREAM connection with robot...'}</p>
            </>
          )}
        </div>
      )}
    </>
  );
};
