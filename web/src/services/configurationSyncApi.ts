import { authApi } from './authApi';

export type SyncPhase = 'PENDING_SYNC' | 'SYNCING' | 'DEFERRED' | 'APPLIED' | 'SYNC_FAILED' | 'MAP_MISMATCH';
export interface ConfigurationStatus {
  robotId: number;
  mapId: number;
  mapName: string;
  desiredVersion: number;
  appliedVersion: number | null;
  status: SyncPhase | 'ROBOT_OFFLINE';
  requestId: string | null;
  pendingRequestId: string | null;
  requestStatus: SyncPhase | null;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  robotOnline: boolean;
}

async function call(houseId: number, robotId: number, action: 'status' | 'sync', signal: AbortSignal): Promise<ConfigurationStatus> {
  const res = await authApi.authFetch(`/api/houses/${houseId}/robots/${robotId}/configuration/${action}`, {
    method: action === 'sync' ? 'POST' : 'GET', signal,
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || (res.status === 403 ? 'Chỉ OWNER được yêu cầu đồng bộ.' : `Không tải được cấu hình (${res.status}).`));
  }
  return (await res.json()).data;
}
export const configurationSyncApi = {
  status: (house: number, robot: number, signal: AbortSignal) => call(house, robot, 'status', signal),
  sync: (house: number, robot: number, signal: AbortSignal) => call(house, robot, 'sync', signal),
};
