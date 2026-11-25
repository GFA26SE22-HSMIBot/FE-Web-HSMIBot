import { authApi } from './authApi';

export interface LiveFireEventView {
  eventId: number;
  houseId: number;
  robotId: number;
  label: string;
  confidence: number;
  capturedAt: string;
  detectedAt?: string | null;
  createdAt: string;
  hasEvidence: boolean;
  alertId?: number | null;
  mediaId?: number | null;
  thumbnailMediaId?: number | null;
  episodeId?: string | null;
  lifecycle?: string | null;
  frameId?: string | null;
}

export const liveFireApi = {
  async listEvents(houseId: number, limit = 20, signal?: AbortSignal): Promise<LiveFireEventView[]> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/live-fire/events?limit=${limit}`, { signal });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || `Live fire events failed (${res.status})`);
    return (json.data || []) as LiveFireEventView[];
  },

  async fetchEvidenceBlob(houseId: number, eventId: number, signal?: AbortSignal): Promise<Blob> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/live-fire/events/${eventId}/evidence`,
      { signal },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Fire evidence download failed (${res.status})`);
    }
    return res.blob();
  },
};
