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

  useEffect(() => {
    if (!houseId || !enabled) {
      setLabel(null);
      setRecent([]);
      return;
    }
    const controller = new AbortController();
    liveRecognitionApi.listEvents(houseId, 10, controller.signal)
      .then(events => {
        setRecent(events);
        if (events[0]) setLabel(labelFor(events[0]));
      })
      .catch(() => { /* house may not have live recognition yet */ });

    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<RealtimeEvent>).detail;
      if (!detail || detail.houseId !== houseId) return;
      if (detail.eventType !== 'recognition.updated' || !detail.data) return;
      const data = detail.data;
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
        capturedAt: String(data.capturedAt || new Date().toISOString()),
        createdAt: detail.timestamp,
        hasEvidence: Boolean(data.hasEvidence),
      };
      setLabel(labelFor(view));
      setRecent(prev => [view, ...prev.filter(e => e.eventId !== view.eventId)].slice(0, 20));
    };
    window.addEventListener(REALTIME_EVENT, onEvent);
    return () => {
      controller.abort();
      window.removeEventListener(REALTIME_EVENT, onEvent);
    };
  }, [houseId, enabled]);

  return { label, recent };
};
