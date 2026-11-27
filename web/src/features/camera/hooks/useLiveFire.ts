import { useEffect, useState } from 'react';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';
import { liveFireApi, LiveFireEventView } from '../../../services/liveFireApi';

export type FireLifecycle = 'NORMAL' | 'SUSPECTED' | 'CONFIRMED' | 'RESOLVED' | string;

export interface LiveFireTrack {
  trackId: string;
  label: string;
  confidence: number;
  bbox: [number, number, number, number];
  capturedAt: string;
  lifecycle?: FireLifecycle;
  episodeId?: string | null;
}

/** Overlay-only sticky TTL — must not gate alerts or confirm votes. */
const TRACK_STALE_MS = 1_000;

/** Latest live-fire tracks + confirmed events (STOMP fire.* on recognition channel + REST seed). */
export const useLiveFire = (houseId: number | null, enabled = true) => {
  const [recent, setRecent] = useState<LiveFireEventView[]>([]);
  const [tracks, setTracks] = useState<LiveFireTrack[]>([]);
  const [alertBanner, setAlertBanner] = useState<LiveFireEventView | null>(null);
  const [lifecycle, setLifecycle] = useState<FireLifecycle>('NORMAL');

  useEffect(() => {
    if (!houseId || !enabled) {
      setRecent([]);
      setTracks([]);
      setAlertBanner(null);
      setLifecycle('NORMAL');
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
      if (detail.eventType === 'fire.lifecycle') {
        const next = String(data.lifecycle || 'NORMAL');
        setLifecycle(next);
        return;
      }
      if (detail.eventType === 'fire.tracks') {
        const capturedAt = String(data.capturedAt || detail.timestamp);
        const batchLifecycle = data.lifecycle ? String(data.lifecycle) : undefined;
        if (batchLifecycle) setLifecycle(batchLifecycle);
        const next = Array.isArray(data.tracks) ? data.tracks.flatMap((raw: any) => {
          const bbox = Array.isArray(raw?.bbox) ? raw.bbox.map(Number) : [];
          const label = String(raw?.label || 'fire').toLowerCase();
          if (label !== 'fire') return [];
          if (!raw?.trackId || bbox.length !== 4 || bbox.some((v: number) => !Number.isFinite(v))) return [];
          return [{
            trackId: String(raw.trackId),
            label: 'fire',
            confidence: Number(raw.confidence || 0),
            bbox: bbox as [number, number, number, number],
            capturedAt,
            lifecycle: batchLifecycle,
            episodeId: data.episodeId == null ? null : String(data.episodeId),
          } satisfies LiveFireTrack];
        }) : [];
        if (next.length > 0) {
          tracksReceivedAt = Date.now();
          setTracks(next);
        }
        // Empty batch: keep last boxes until TRACK_STALE_MS (overlay only).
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
        detectedAt: data.detectedAt == null ? null : String(data.detectedAt),
        createdAt: detail.timestamp,
        hasEvidence: Boolean(data.hasEvidence),
        alertId: data.alertId == null ? null : Number(data.alertId),
        mediaId: data.mediaId == null ? null : Number(data.mediaId),
        thumbnailMediaId: data.thumbnailMediaId == null ? null : Number(data.thumbnailMediaId),
        episodeId: data.episodeId == null ? null : String(data.episodeId),
        lifecycle: data.lifecycle == null ? 'CONFIRMED' : String(data.lifecycle),
        frameId: data.frameId == null ? null : String(data.frameId),
      };
      if (view.lifecycle) setLifecycle(view.lifecycle);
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

  return { recent, tracks, alertBanner, lifecycle };
};
