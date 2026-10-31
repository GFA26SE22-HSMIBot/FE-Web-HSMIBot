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

export interface RobotPlan {
  frameId: string;
  ageMs: number;
  points: { x: number; y: number }[];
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
  // Absent on Backends that predate the Nav2 plan in telemetry.
  plan?: RobotPlan | null;
}

export class RobotCameraError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
    this.name = 'RobotCameraError';
  }

  /** Camera offline/timeout and server errors may recover; auth, policy, config and busy do not. */
  get retryable(): boolean {
    return this.status >= 500 && this.code !== 'CAMERA_BUSY';
  }
}

export const robotApi = {
  /**
   * Opens the Backend MJPEG relay with the Bearer header (an <img src> cannot send it).
   * The browser never contacts the robot; abort the signal to close the stream.
   */
  async openCameraStream(robotId: number, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
    const res = await authApi.authFetch(`/api/robots/${robotId}/camera/stream`, {
      signal,
      headers: { Accept: 'multipart/x-mixed-replace' },
    });
    if (!res.ok || !res.body) {
      const err = await res.json().catch(() => ({}));
      throw new RobotCameraError(err.message || `Lỗi mở camera robot (${res.status})`, res.status, err.code);
    }
    return res.body;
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
