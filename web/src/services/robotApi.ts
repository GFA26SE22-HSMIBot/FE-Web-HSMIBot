import { authApi } from './authApi';

export interface RobotPose {
  frameId: string;
  x: number;
  y: number;
  yaw: number;
  ageMs: number | null;
}

export interface RobotNavigationState {
  armed: boolean;
  faulted: boolean;
  graphReady: boolean;
}

export interface RobotStatus {
  robotId: number;
  online: boolean;
  source: 'MQTT' | 'DATABASE';
  lastSeenAt: string | null;
  sentAt: string | null;
  pose: RobotPose | null;
  batteryMillivolts: number | null;
  batteryVoltage: number | null;
  batteryLevel: number | null;
  navigation: RobotNavigationState | null;
}

export const robotApi = {
  async listHouseRobotStatus(houseId: number, signal?: AbortSignal): Promise<RobotStatus[]> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/robots/status`, { signal });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải trạng thái robot (${res.status})`);
    }
    const json = await res.json();
    return json.data || [];
  }
};
