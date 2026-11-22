import { useEffect, useState } from 'react';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';
import { liveFireApi, LiveFireEventView } from '../../../services/liveFireApi';

export interface LiveFireTrack {
  trackId: string;
  label: string;
  confidence: number;
  bbox: [number, number, number, number];
  capturedAt: string;
}

const TRACK_STALE_MS = 10_000;

/** Latest live-fire tracks + confirmed events (STOMP fire.* on recognition channel + REST seed). */
export const useLiveFire = (houseId: number | null, enabled = true) => {
  const [recent, setRecent] = useState<LiveFireEventView[]>([]);
  const [tracks, setTracks] = useState<LiveFireTrack[]>([]);
  const [alertBanner, setAlertBanner] = useState<LiveFireEventView | null>(null);

  useEffect(() => {
    if (!houseId || !enabled) {
      setRecent([]);
      setTracks([]);
      setAlertBanner(null);
      return;
    }
    const controller = new AbortController();
    liveFireApi.listEvents(houseId, 20, controller.signal)
      .then(events => {
        setRecent(events);
        if (events[0]) setAlertBanner(events[0]);
      })
      .catch(() => { /* house may not have live fire yet */ });

    let tracksReceivedAt = 0;
    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<RealtimeEvent>).detail;
      if (!detail || detail.houseId !== houseId || !detail.data) return;
      const data = detail.data;
      if (detail.eventType === 'fire.tracks') {
        const capturedAt = String(data.capturedAt || detail.timestamp);
        const next = Array.isArray(data.tracks) ? data.tracks.flatMap((raw: any) => {
          const bbox = Array.isArray(raw?.bbox) ? raw.bbox.map(Number) : [];
          if (!raw?.trackId || bbox.length !== 4 || bbox.some((v: number) => !Number.isFinite(v))) return [];
          return [{
            trackId: String(raw.trackId),
            label: String(raw.label || 'fire'),
            confidence: Number(raw.confidence || 0),
            bbox: bbox as [number, number, number, number],
            capturedAt,
          } satisfies LiveFireTrack];
        }) : [];
        tracksReceivedAt = Date.now();
        setTracks(next);
        return;
      }
      if (detail.eventType !== 'fire.updated') return;
      const view: LiveFireEventView = {
        eventId: Number(data.eventId),
        houseId,
        robotId: detail.robotId ?? 0,
        label: String(data.label || 'fire'),
        confidence: Number(data.confidence || 0),
        capturedAt: String(data.capturedAt || new Date().toISOString()),
        createdAt: detail.timestamp,
        hasEvidence: Boolean(data.hasEvidence),
        alertId: data.alertId == null ? null : Number(data.alertId),
        mediaId: data.mediaId == null ? null : Number(data.mediaId),
      };
      setAlertBanner(view);
      setRecent(prev => [view, ...prev.filter(e => e.eventId !== view.eventId)].slice(0, 20));
    };
    window.addEventListener(REALTIME_EVENT, onEvent);
    const expiry = window.setInterval(() => {
      if (tracksReceivedAt && Date.now() - tracksReceivedAt > TRACK_STALE_MS) {
        tracksReceivedAt = 0;
        setTracks([]);
      }
    }, 1000);
    return () => {
      controller.abort();
      window.clearInterval(expiry);
      window.removeEventListener(REALTIME_EVENT, onEvent);
    };
  }, [houseId, enabled]);

  return { recent, tracks, alertBanner };
};
