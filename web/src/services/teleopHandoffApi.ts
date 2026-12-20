import { authApi } from './authApi';
import type { MissionView } from './missionApi';
import type { ControlStatus } from './controlStatus';
import { codeMessage } from './apiErrors';

export interface TeleopControlPreflight {
  status: Extract<ControlStatus, 'READY_FOR_TELEOP' | 'NEEDS_CANCELLATION_CONFIRMATION' | 'CANCELLATION_PENDING' | 'CANCELLATION_DECLINED' | 'CANCELLATION_FAILED'>;
  activeMission: MissionView | null;
  message: string;
}

async function readResult(response: Response): Promise<TeleopControlPreflight> {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message || codeMessage(body?.code, true) || 'Không thể kiểm tra trạng thái Robot.');
  if (!body?.data || typeof body.data.status !== 'string') throw new Error('Phản hồi trạng thái Robot không hợp lệ.');
  return body.data as TeleopControlPreflight;
}

export async function getTeleopControlPreflight(houseId: number, robotId: number, signal?: AbortSignal): Promise<TeleopControlPreflight> {
  const response = await authApi.authFetch(`/api/houses/${houseId}/robots/${robotId}/teleop/preflight`, { signal });
  return readResult(response);
}

export async function cancelMissionForTeleop(
  houseId: number,
  robotId: number,
  missionId: number,
  confirmed: boolean,
  signal?: AbortSignal,
): Promise<TeleopControlPreflight> {
  const response = await authApi.authFetch(`/api/houses/${houseId}/robots/${robotId}/teleop/preflight/cancel`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ missionId, confirmed }),
  });
  return readResult(response);
}
