import { authApi } from './authApi';

export type RecognitionStatus = 'KNOWN' | 'VISITOR' | 'UNKNOWN' | 'UNVERIFIED';

export interface LiveRecognitionEventView {
  eventId: number;
  houseId: number;
  robotId: number;
  status: RecognitionStatus | string;
  reason?: string | null;
  subjectKind?: string | null;
  subjectId?: number | null;
  displayName?: string | null;
  similarity?: number | null;
  episodeId?: number | null;
  trackId?: string | null;
  capturedAt: string;
  createdAt: string;
  hasEvidence: boolean;
}

export type VisitorStatus = 'ACTIVE' | 'PENDING' | 'REJECTED' | 'REVOKED';

export interface FaceVisitorView {
  faceVisitorId: number;
  houseId: number;
  displayName: string;
  status: VisitorStatus | string;
  createdAt: string;
  revokedAt?: string | null;
}

export const liveRecognitionApi = {
  async listEvents(houseId: number, limit = 20, signal?: AbortSignal): Promise<LiveRecognitionEventView[]> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/live-recognition/events?limit=${limit}`, { signal });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || `Live recognition events failed (${res.status})`);
    return (json.data || []) as LiveRecognitionEventView[];
  },

  evidenceUrl(houseId: number, eventId: number): string {
    return `/api/houses/${houseId}/live-recognition/events/${eventId}/evidence`;
  },

  async fetchEvidenceBlob(houseId: number, eventId: number, signal?: AbortSignal): Promise<Blob> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/live-recognition/events/${eventId}/evidence`,
      { signal },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Evidence download failed (${res.status})`);
    }
    return res.blob();
  },

  async listVisitors(houseId: number, signal?: AbortSignal): Promise<FaceVisitorView[]> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/visitors`, { signal });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || `Visitors list failed (${res.status})`);
    return (json.data || []) as FaceVisitorView[];
  },

  async registerVisitor(
    houseId: number,
    displayName: string,
    photos: File[],
  ): Promise<FaceVisitorView> {
    if (!photos || photos.length !== 3) {
      throw new Error('Visitor needs exactly 3 photos (front, left, right).');
    }
    const form = new FormData();
    form.append('displayName', displayName);
    photos.forEach((photo, index) => form.append(`slot${index + 1}`, photo));
    const res = await authApi.authFetch(`/api/houses/${houseId}/visitors`, { method: 'POST', body: form });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || `Visitor register failed (${res.status})`);
    return json.data as FaceVisitorView;
  },

  async revokeVisitor(houseId: number, visitorId: number): Promise<FaceVisitorView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/visitors/${visitorId}/revoke`, { method: 'POST' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || `Visitor revoke failed (${res.status})`);
    return json.data as FaceVisitorView;
  },
};
