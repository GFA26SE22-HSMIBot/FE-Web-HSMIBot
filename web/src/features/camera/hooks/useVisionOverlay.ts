import { useEffect, useState } from 'react';
import { authApi } from '../../../services/authApi';
import type { LiveFireTrack } from './useLiveFire';
import type { LiveRecognitionTrack } from './useLiveRecognition';

type Kind = 'FACE' | 'PERSON' | 'FIRE';
type Detection = {
  type: 'FACE' | 'PERSON' | 'FIRE' | 'SMOKE';
  trackId: string;
  status?: string;
  displayName?: string;
  confidence?: number;
  bbox: [number, number, number, number];
};
type Batch = {
  robotId: number;
  kind: Kind;
  source: 'RGB' | 'IR';
  frameId: string;
  capturedAt: string;
  detections: Detection[];
  lifecycle?: string;
};
type Latest = Partial<Record<Kind, Batch>>;
const FRESH_MS = 2_500;

function isDetection(detection: Detection): boolean {
  return !!detection && ['FACE', 'PERSON', 'FIRE', 'SMOKE'].includes(detection.type)
    && typeof detection.trackId === 'string' && Array.isArray(detection.bbox) && detection.bbox.length === 4
    && detection.bbox.every((value) => Number.isFinite(value) && value >= 0 && value <= 1)
    && detection.bbox[0] < detection.bbox[2] && detection.bbox[1] < detection.bbox[3];
}

export function useVisionOverlay(robotId: number | null, enabled: boolean) {
  const [connectedRobot, setConnectedRobot] = useState<number | null>(null);
  const [latest, setLatest] = useState<Latest>({});

  useEffect(() => {
    setLatest({});
    setConnectedRobot(null);
    if (!enabled || robotId === null) return;

    const abort = new AbortController();
    let socket: WebSocket | undefined;
    let retry: number | undefined;
    let retryDelay = 1_000;
    const retryLater = () => {
      if (abort.signal.aborted) return;
      retry = window.setTimeout(() => void connect(), retryDelay);
      retryDelay = Math.min(30_000, retryDelay * 2);
    };

    async function connect() {
      try {
        const response = await authApi.authFetch(`/api/robots/${robotId}/vision-ticket`, {
          method: 'POST', signal: abort.signal,
        });
        if (!response.ok) {
          if (response.status >= 500) retryLater();
          return;
        }
        const ticket = await response.json();
        if (abort.signal.aborted || typeof ticket.data?.token !== 'string') return;
        const url = new URL(`/ws/robots/${robotId}/vision`, window.location.origin);
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        socket = new WebSocket(url, ['hsmibot.vision.v1', ticket.data.token]);
        socket.onopen = () => {
          if (abort.signal.aborted) return;
          retryDelay = 1_000;
          setConnectedRobot(robotId);
        };
        socket.onclose = () => {
          if (abort.signal.aborted) return;
          setConnectedRobot(null);
          setLatest({});
          retryLater();
        };
        socket.onmessage = (message) => {
          if (abort.signal.aborted || typeof message.data !== 'string') return;
          try {
            const batch: Batch = JSON.parse(message.data);
            const age = Date.now() - Date.parse(batch.capturedAt);
            if (batch.robotId !== robotId || !['FACE', 'PERSON', 'FIRE'].includes(batch.kind)
                || !['RGB', 'IR'].includes(batch.source) || !Array.isArray(batch.detections)
                || !Number.isFinite(age) || age < -1_000 || age >= FRESH_MS) return;
            setLatest((old) => {
              if (old[batch.kind] && Date.parse(old[batch.kind]!.capturedAt) > Date.parse(batch.capturedAt)) return old;
              return { ...old, [batch.kind]: batch };
            });
          } catch {
            // A malformed overlay does not interrupt the camera viewer.
          }
        };
      } catch {
        retryLater();
      }
    }

    const expiry = window.setInterval(() => {
      setLatest((old) => {
        const next = { ...old };
        let changed = false;
        for (const kind of Object.keys(old) as Kind[]) {
          if (Date.now() - Date.parse(old[kind]!.capturedAt) >= FRESH_MS) {
            delete next[kind];
            changed = true;
          }
        }
        return changed ? next : old;
      });
    }, 250);
    void connect();
    return () => {
      abort.abort();
      socket?.close();
      window.clearTimeout(retry);
      window.clearInterval(expiry);
    };
  }, [robotId, enabled]);

  const connected = enabled && robotId !== null && connectedRobot === robotId;
  const face = connected && latest.FACE?.source === 'RGB' ? latest.FACE : undefined;
  const tracks: LiveRecognitionTrack[] = (face?.detections ?? []).filter(isDetection).map((item) => ({
    trackId: item.trackId, status: item.status ?? 'UNVERIFIED', displayName: item.displayName ?? '',
    bbox: item.bbox, quality: 0, capturedAt: face!.capturedAt,
  }));
  const objects: LiveFireTrack[] = [];
  for (const kind of ['PERSON', 'FIRE'] as const) {
    const batch = connected && latest[kind]?.source === 'RGB' ? latest[kind] : undefined;
    if (!batch) continue;
    for (const item of batch.detections.filter(isDetection)) {
      objects.push({
        trackId: item.trackId, label: item.type.toLowerCase(), confidence: item.confidence ?? NaN,
        bbox: item.bbox, capturedAt: batch.capturedAt, lifecycle: kind === 'FIRE' ? batch.lifecycle : undefined,
      });
    }
  }
  return { connected, tracks, objects, lifecycle: latest.FIRE?.lifecycle };
}
