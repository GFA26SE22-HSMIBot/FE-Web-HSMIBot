import { authApi } from './authApi';

export interface PersonDetectionConfig {
  houseId: number;
  robotId: number | null;
  version: number;
  enabled: boolean;
  sourceMode: 'AUTO' | 'RGB' | 'IR';
  samplingFps: number;
}
export interface PersonWorkerStatus {
  status: 'DISABLED' | 'STARTING' | 'RUNNING' | 'DEGRADED' | 'ERROR';
  source: 'NONE' | 'RGB' | 'IR';
  inferenceMs: number | null;
  configVersion: number;
  updatedAt: string | null;
}

async function request(houseId: number, init?: RequestInit): Promise<PersonDetectionConfig> {
  const response = await authApi.authFetch(`/api/houses/${houseId}/person-detection`, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message || 'Person detection request failed');
  return body.data as PersonDetectionConfig;
}

export const personDetectionApi = {
  get: (houseId: number) => request(houseId),
  status: async (houseId: number, robotId: number): Promise<PersonWorkerStatus> => {
    const response = await authApi.authFetch(`/api/houses/${houseId}/person-detection/robots/${robotId}/status`);
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.message || 'Person monitoring status unavailable');
    return body.data as PersonWorkerStatus;
  },
  setEnabled: (houseId: number, enabled: boolean) => request(houseId, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  }),
};
