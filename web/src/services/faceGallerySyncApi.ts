import { authApi } from './authApi';

export type GallerySyncState = 'PENDING' | 'IMAGES_READY' | 'SYNCED' | 'ERROR' | 'STALE';
export interface GallerySyncStatus {
  robotId: number;
  houseId: number;
  state: GallerySyncState;
  desiredVersion: string;
  appliedVersion: string | null;
  imageCount: number;
  modelFingerprint: string | null;
  errorCode: string | null;
  lastReportedAt: string | null;
}

export const faceGallerySyncApi = {
  async status(houseId: number): Promise<GallerySyncStatus[]> {
    const response = await authApi.authFetch(`/api/houses/${houseId}/face-gallery/sync-status`, { method: 'GET' });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.message || 'Cannot read Pi gallery sync status');
    if (!Array.isArray(body?.data) || body.data.some((row: GallerySyncStatus) => !row || row.houseId !== houseId
      || !Number.isSafeInteger(row.robotId) || !['PENDING', 'IMAGES_READY', 'SYNCED', 'ERROR', 'STALE'].includes(row.state)
      || !/^[a-f0-9]{64}$/.test(row.desiredVersion)
      || (row.appliedVersion !== null && !/^[a-f0-9]{64}$/.test(row.appliedVersion))
      || (row.state === 'SYNCED' && !/^[a-f0-9]{64}$/.test(row.modelFingerprint || '')))) {
      throw new Error('Invalid gallery sync response');
    }
    return body.data;
  },
};
