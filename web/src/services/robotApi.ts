import { authApi } from './authApi';

export interface RobotPose {
  frameId: string;
  x: number;
  y: number;
  yaw: number;
  theta?: number;
  ageMs: number | null;
}

export interface RobotNavigationState {
  armed: boolean;
  faulted: boolean;
  graphReady: boolean;
}

export interface RobotPlan {
  frameId: string;
  ageMs: number;
  points: { x: number; y: number }[];
}

export interface RobotStatus {
  robotId: number;
  online: boolean;
  status?: string;
  currentMapId?: number | null;
  source: 'MQTT' | 'DATABASE';
  lastSeenAt: string | null;
  sentAt: string | null;
  pose: RobotPose | null;
  batteryMillivolts: number | null;
  batteryVoltage: number | null;
  batteryLevel: number | null;
  navigation: RobotNavigationState | null;
  // Absent on Backends that predate the Nav2 plan in telemetry.
  plan?: RobotPlan | null;
}

export type RobotStatusResponse = RobotStatus;

export interface RobotView {
  robotId: number;
  houseId: number;
  robotName: string;
  serialNumber: string;
  model: string | null;
  status: string;
  currentMapId: number | null;
  lastSeenAt: string | null;
}

export interface RobotCreateRequest {
  robotName: string;
  serialNumber: string;
  model?: string | null;
}

export const robotApi = {
  async listHouseRobots(houseId: number, signal?: AbortSignal): Promise<RobotView[]> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/robots`, { signal });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải danh sách robot (${res.status})`);
    }
    const json = await res.json();
    return json.data || [];
  },

  async createHouseRobot(houseId: number, body: RobotCreateRequest): Promise<RobotView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/robots`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Không thể đăng ký robot (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async getRobotStatus(robotId: number, signal?: AbortSignal): Promise<RobotStatus> {
    const res = await authApi.authFetch(`/api/robots/${robotId}/status`, { signal });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải trạng thái robot #${robotId} (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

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
