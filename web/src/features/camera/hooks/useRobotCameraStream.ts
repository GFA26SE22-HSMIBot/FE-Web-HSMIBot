import { RefObject, useEffect, useState } from 'react';
import { robotApi, RobotCameraError } from '../../../services/robotApi';
import { pickRobot } from '../../mapping/hooks/useLiveRobotStatus';
import { readMjpegFrames } from '../utils/mjpeg';

export interface HouseCameraRobot {
  /** undefined while loading; null when the House has no robot. */
  robotId: number | null | undefined;
  failed: boolean;
  reload: () => void;
}

/** Resolves the House robot to watch once (no polling); reload after a failed lookup. */
export const useHouseCameraRobot = (houseId: number | null): HouseCameraRobot => {
  const [robotId, setRobotId] = useState<number | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setFailed(false);
    if (!houseId) {
      setRobotId(null);
      return;
    }
    setRobotId(undefined);
    const controller = new AbortController();
    robotApi.listHouseRobotStatus(houseId, controller.signal)
      .then(robots => setRobotId(pickRobot(robots)?.robotId ?? null))
      .catch(err => {
        if (err?.name !== 'AbortError') setFailed(true);
      });
    return () => controller.abort();
  }, [houseId, attempt]);

  return { robotId, failed, reload: () => setAttempt(n => n + 1) };
};

export type CameraStreamState = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'error';

const MAX_FAILED_ATTEMPTS = 5;
const BACKOFF_MS = [1000, 2000, 4000, 8000];

export interface CameraStream {
  state: CameraStreamState;
  error: RobotCameraError | null;
  fps: number;
  retry: () => void;
}

/**
 * One Backend stream connection per mounted viewer. Frames go straight to the <img> so the page does
 * not re-render per frame. Paused while the tab is hidden; reconnects at once after a stream that
 * delivered frames ends (session limit), otherwise backs off and gives up after 5 failed attempts.
 */
export const useRobotCameraStream = (
  robotId: number | null,
  imgRef: RefObject<HTMLImageElement | null>,
  enabled: boolean = false,
): CameraStream => {
  const [state, setState] = useState<CameraStreamState>('idle');
  const [error, setError] = useState<RobotCameraError | null>(null);
  const [fps, setFps] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');

  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!robotId || !visible || !enabled) {
      setState('idle');
      setError(null);
      return;
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let objectUrl: string | null = null;
    let frames = 0;
    let failures = 0;
    const fpsTimer = setInterval(() => {
      setFps(frames);
      frames = 0;
    }, 1000);

    const show = (jpeg: Uint8Array) => {
      const url = URL.createObjectURL(new Blob([jpeg], { type: 'image/jpeg' }));
      if (imgRef.current) imgRef.current.src = url;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = url;
      frames++;
    };

    const connect = async () => {
      setState(failures === 0 ? 'connecting' : 'reconnecting');
      let received = false;
      let failure: RobotCameraError | null = null;
      try {
        const body = await robotApi.openCameraStream(robotId, controller.signal);
        await readMjpegFrames(body, jpeg => {
          if (!received) {
            received = true;
            failures = 0;
            setError(null);
            setState('live');
          }
          show(jpeg);
        });
      } catch (err: any) {
        if (controller.signal.aborted) return;
        failure = err instanceof RobotCameraError ? err : new RobotCameraError(err?.message || 'Network error', 0);
        if (err instanceof RobotCameraError && !err.retryable) {
          setError(failure);
          setState('error');
          return;
        }
      }
      if (controller.signal.aborted) return;
      if (!received) failures++;
      if (failures >= MAX_FAILED_ATTEMPTS) {
        setError(failure ?? new RobotCameraError('Camera stream ended', 0));
        setState('error');
        return;
      }
      setState('reconnecting');
      timer = setTimeout(connect, received ? 0 : BACKOFF_MS[Math.min(failures, BACKOFF_MS.length) - 1]);
    };
    connect();

    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
      clearInterval(fpsTimer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setFps(0);
    };
  }, [robotId, visible, attempt, imgRef, enabled]);

  return { state, error, fps, retry: () => setAttempt(n => n + 1) };
};
