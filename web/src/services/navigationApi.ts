import { authApi } from './authApi';
import { ApiCodeError, readApiError } from './apiErrors';
import { MapGeometry, normalizeYaw, poseProblem } from '../features/mapping/mapGeometry';

/** Direct Goal status derived by the Backend from the internal one-step Mission status. */
export type DirectGoalStatus = 'PENDING' | 'RUNNING' | 'CANCELING' | 'RECONCILING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED';

export interface DirectGoalRequest {
  mapId: number;
  x: number;
  y: number;
  yaw: number;
  timeoutSeconds?: number;
  maxSpeed?: number;
}

export interface DirectGoalView {
  missionId: number;
  houseId: number;
  robotId: number;
  mapId: number;
  x: number;
  y: number;
  yaw: number;
  missionStatus: string;
  goalStatus: DirectGoalStatus;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface InitialPoseRequest {
  mapId: number;
  x: number;
  y: number;
  yaw: number;
  saveAsStart: boolean;
}

export type LocalizationRequestStatus = 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED';

export interface LocalizationRequestView {
  requestId: string;
  operation: 'SET_INITIAL_POSE' | 'CONFIRM_LOCALIZATION' | 'AUTO_LOCALIZE' | string;
  status: LocalizationRequestStatus;
  code: string | null;
  sentAt: string;
  observedAt: string | null;
}

export const TERMINAL_GOAL_STATUSES = new Set<DirectGoalStatus>(['SUCCEEDED', 'FAILED', 'CANCELED']);
export const TERMINAL_LOCALIZATION_STATUSES = new Set<LocalizationRequestStatus>(['ACCEPTED', 'REJECTED', 'EXPIRED']);

export const GOAL_STATUS_LABELS: Record<DirectGoalStatus, string> = {
  PENDING: 'Đang chờ gửi tới Robot',
  RUNNING: 'Robot đang di chuyển',
  CANCELING: 'Đang chờ Robot dừng',
  RECONCILING: 'Chưa rõ kết quả thực tế',
  SUCCEEDED: 'Đã tới đích',
  FAILED: 'Thất bại',
  CANCELED: 'Đã hủy',
};

export const LOCALIZATION_REQUEST_LABELS: Record<LocalizationRequestStatus, string> = {
  SENT: 'Đã gửi, chờ Robot phản hồi',
  ACCEPTED: 'Robot đã chấp nhận',
  REJECTED: 'Robot từ chối',
  EXPIRED: 'Hết hạn, Robot không phản hồi',
};

const round = (value: number, digits: number) => Number(value.toFixed(digits));

/**
 * Rounds a picked pose (mm / 1e-4 rad), normalizes yaw and re-checks it against the map so the
 * request never carries a point the Backend would reject as out of map. Throws on invalid input.
 */
export function buildPoseBody(map: (MapGeometry & { mapId: number }) | null | undefined, pose: { x: number; y: number; yaw: number } | null | undefined) {
  const rounded = pose ? { x: round(pose.x, 3), y: round(pose.y, 3), yaw: round(normalizeYaw(pose.yaw), 4) } : null;
  const problem = poseProblem(map, rounded);
  if (problem || !map || !rounded) throw new Error(problem ?? 'Vị trí không hợp lệ.');
  return { mapId: map.mapId, ...rounded };
}

const base = (houseId: number, robotId: number) => `/api/houses/${houseId}/robots/${robotId}`;
const postJson = (body?: unknown): RequestInit => body === undefined
  ? { method: 'POST' }
  : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };

async function data<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok) throw await readApiError(response, fallback);
  const body = await response.json().catch(() => null);
  return (body?.data ?? body) as T;
}

export const navigationApi = {
  async createGoal(houseId: number, robotId: number, body: DirectGoalRequest): Promise<DirectGoalView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/navigation/goals`, postJson(body));
    return data<DirectGoalView>(response, 'Không thể gửi mục tiêu điều hướng.');
  },

  /** Latest Direct Goal of the Robot, or null when it has none (404 DIRECT_GOAL_NOT_FOUND). */
  async currentGoal(houseId: number, robotId: number, signal?: AbortSignal): Promise<DirectGoalView | null> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/navigation/goals/current`, { signal });
    if (response.status === 404) {
      const error = await readApiError(response, 'Không tìm thấy mục tiêu điều hướng.');
      if (error.code === 'DIRECT_GOAL_NOT_FOUND' || !error.code) return null;
      throw error;
    }
    return data<DirectGoalView>(response, 'Không thể tải mục tiêu điều hướng.');
  },

  async getGoal(houseId: number, robotId: number, missionId: number, signal?: AbortSignal): Promise<DirectGoalView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/navigation/goals/${missionId}`, { signal });
    return data<DirectGoalView>(response, 'Không thể tải mục tiêu điều hướng.');
  },

  /** Requests a cancel. Acceptance is not a stop: follow goalStatus CANCELING -> CANCELED. */
  async cancelGoal(houseId: number, robotId: number, missionId: number): Promise<void> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/navigation/goals/${missionId}/cancel`, postJson());
    if (!response.ok) throw await readApiError(response, 'Không thể hủy mục tiêu điều hướng.');
  },

  async setInitialPose(houseId: number, robotId: number, body: InitialPoseRequest): Promise<LocalizationRequestView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/localization/initial-pose`, postJson(body));
    return data<LocalizationRequestView>(response, 'Không thể gửi vị trí ban đầu.');
  },

  /** Restarts the robot connection process when it is idle. The robot drops offline for a few seconds. */
  async restartGateway(houseId: number, robotId: number): Promise<LocalizationRequestView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/gateway/restart`, postJson());
    return data<LocalizationRequestView>(response, 'Không thể khởi động lại kết nối.');
  },

  async confirmLocalization(houseId: number, robotId: number): Promise<LocalizationRequestView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/localization/confirm`, postJson());
    return data<LocalizationRequestView>(response, 'Không thể gửi yêu cầu xác nhận định vị.');
  },

  /** Robot matches its current LiDAR scan against its map and seeds AMCL there; never writes START or confirms. */
  async autoLocalize(houseId: number, robotId: number): Promise<LocalizationRequestView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/localization/auto`, postJson());
    return data<LocalizationRequestView>(response, 'Không thể gửi yêu cầu tự định vị.');
  },

  async getLocalizationRequest(houseId: number, robotId: number, requestId: string, signal?: AbortSignal): Promise<LocalizationRequestView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/localization/requests/${encodeURIComponent(requestId)}`, { signal });
    return data<LocalizationRequestView>(response, 'Không thể tải trạng thái yêu cầu định vị.');
  },
};

export { ApiCodeError };
