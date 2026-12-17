import { authApi } from './authApi';

export interface NavigationSpeedConfig {
  houseId: number;
  normalMaxLinear: number;
  normalMaxAngular: number;
  restrictedMaxLinear: number;
  restrictedMaxAngular: number;
}

export type NavigationSpeedWrite = Omit<NavigationSpeedConfig, 'houseId'>;

async function request(houseId: number, init?: RequestInit): Promise<NavigationSpeedConfig> {
  const response = await authApi.authFetch(`/api/houses/${houseId}/navigation-speed`, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message || 'Navigation speed request failed');
  return body.data as NavigationSpeedConfig;
}

export const navigationSpeedApi = {
  get: (houseId: number) => request(houseId),
  save: (houseId: number, value: NavigationSpeedWrite) => request(houseId, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  }),
};
