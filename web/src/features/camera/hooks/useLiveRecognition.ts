import { useEffect, useState } from 'react';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';
import { liveRecognitionApi, LiveRecognitionEventView, RecognitionStatus } from '../../../services/liveRecognitionApi';

export interface LiveRecognitionLabel {
  status: RecognitionStatus | string;
  displayName: string;
  eventId?: number;
  hasEvidence: boolean;
  capturedAt?: string;
}

export interface LiveRecognitionTrack {
  trackId: string;
  status: RecognitionStatus | string;
  reason?: string;
  subjectKind?: string;
  subjectId?: number;
  displayName: string;
  similarity?: number | null;
  bbox: [number, number, number, number];
  quality: number;
  capturedAt: string;
}

/** Overlay-only sticky TTL — independent of UNKNOWN confirm_votes / ingest. */
const TRACK_STALE_MS = 20_000;

const labelFor = (event: LiveRecognitionEventView): LiveRecognitionLabel => {
  if (event.status === 'KNOWN') {
    return {
      status: 'KNOWN',
      displayName: event.displayName || 'Member',
      eventId: event.eventId,
      hasEvidence: event.hasEvidence,
      capturedAt: event.capturedAt,
    };
  }
  if (event.status === 'VISITOR') {
    return {
      status: 'VISITOR',
      displayName: event.displayName || 'Visitor',
      eventId: event.eventId,
      hasEvidence: event.hasEvidence,
      capturedAt: event.capturedAt,
    };
  }
  if (event.status === 'UNKNOWN') {
    return {
      status: 'UNKNOWN',
      displayName: 'UNKNOWN',
      eventId: event.eventId,
      hasEvidence: event.hasEvidence,
      capturedAt: event.capturedAt,
    };
  }
  return {
    status: 'UNVERIFIED',
    displayName: 'UNVERIFIED',
    eventId: event.eventId,
    hasEvidence: event.hasEvidence,
    capturedAt: event.capturedAt,
  };
};

/** Latest continuous recognition label for the House (STOMP + REST seed). Not Mission events. */
export const useLiveRecognition = (houseId: number | null, enabled = true) => {
  const [label, setLabel] = useState<LiveRecognitionLabel | null>(null);
  const [recent, setRecent] = useState<LiveRecognitionEventView[]>([]);
  const [tracks, setTracks] = useState<LiveRecognitionTrack[]>([]);

  useEffect(() => {
    if (!houseId || !enabled) {
      setLabel(null);
      setRecent([]);
      setTracks([]);
      return;
    }
    const controller = new AbortController();
    liveRecognitionApi.listEvents(houseId, 20, controller.signal)
      .then(events => {
        setRecent(events);
        if (events[0]) setLabel(labelFor(events[0]));
      })
      .catch(() => { /* house may not have live recognition yet */ });

    let tracksReceivedAt = 0;
    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<RealtimeEvent>).detail;
      if (!detail || detail.houseId !== houseId) return;
      if (!detail.data) return;
      const data = detail.data;
      if (detail.eventType === 'recognition.tracks') {
        const capturedAt = String(data.capturedAt || detail.timestamp);
        const next = Array.isArray(data.tracks) ? data.tracks.flatMap((raw: any) => {
          const bbox = Array.isArray(raw?.bbox) ? raw.bbox.map(Number) : [];
          if (!raw?.trackId || bbox.length !== 4 || bbox.some((v: number) => !Number.isFinite(v))) return [];
          return [{
            trackId: String(raw.trackId), status: String(raw.status || 'UNVERIFIED'),
            reason: raw.reason == null ? undefined : String(raw.reason),
            subjectKind: raw.subjectKind == null ? undefined : String(raw.subjectKind),
            subjectId: raw.subjectId == null ? undefined : Number(raw.subjectId),
            displayName: String(raw.displayName || ''),
            similarity: raw.similarity == null ? null : Number(raw.similarity),
            bbox: bbox as [number, number, number, number], quality: Number(raw.quality || 0), capturedAt,
          } satisfies LiveRecognitionTrack];
        }) : [];
        if (next.length > 0) {
          tracksReceivedAt = Date.now();
          setTracks(next);
        }
        // Empty batch: keep last face boxes until TRACK_STALE_MS (display only).
        return;
      }
      if (detail.eventType !== 'recognition.updated') return;
      const view: LiveRecognitionEventView = {
        eventId: Number(data.eventId),
        houseId,
        robotId: detail.robotId ?? 0,
        status: String(data.status || 'UNVERIFIED'),
        reason: data.reason == null ? null : String(data.reason),
        subjectKind: data.subjectKind == null ? null : String(data.subjectKind),
        subjectId: data.subjectId == null ? null : Number(data.subjectId),
        displayName: data.displayName == null ? null : String(data.displayName),
        similarity: data.similarity == null ? null : Number(data.similarity),
        episodeId: data.episodeId == null ? null : Number(data.episodeId),
        trackId: data.trackId == null ? null : String(data.trackId),
        capturedAt: String(data.capturedAt || new Date().toISOString()),
        createdAt: detail.timestamp,
        hasEvidence: Boolean(data.hasEvidence),
      };
      setLabel(labelFor(view));
      setRecent(prev => [view, ...prev.filter(e => e.eventId !== view.eventId)].slice(0, 20));
    };
    window.addEventListener(REALTIME_EVENT, onEvent);
    // Each tracks event replaces the whole set (empty when no face), so this only
    // clears boxes after the AI stream stalls. Uses the browser clock, not capturedAt.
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

  return { label, recent, tracks };
};
