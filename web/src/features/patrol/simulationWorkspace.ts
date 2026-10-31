import { RobotStatus } from '../../services/robotApi';

export type WorkstationMode = 'SIMULATION' | 'REAL_ROBOT';

export const WORKSTATION_MODE_KEY = 'hsmibot_workstation_mode';
export const ACTIVE_MISSION_STATUSES = 'QUEUED,RUNNING,CANCEL_REQUESTED,RECONCILING';

export function readWorkstationMode(): WorkstationMode {
  return localStorage.getItem(WORKSTATION_MODE_KEY) === 'REAL_ROBOT' ? 'REAL_ROBOT' : 'SIMULATION';
}

export function writeWorkstationMode(mode: WorkstationMode): void {
  localStorage.setItem(WORKSTATION_MODE_KEY, mode);
}

export function formatBatteryPercent(level: number | null | undefined): string {
  if (level == null || Number.isNaN(Number(level))) return '—';
  return `${Math.round(Number(level))}%`;
}

/** MQTT telemetry is fresh enough to accept a Backend Mission (same gate for SIM and REAL). */
export function gatewayReady(status: RobotStatus | null): boolean {
  return !!status?.online
    && status.source === 'MQTT'
    && !!status.navigation?.graphReady
    && !status.navigation.faulted;
}

export function canvasPose(status: RobotStatus | null): { x: number; y: number; heading: number; speed: number } | null {
  const pose = status?.pose;
  if (!pose || pose.frameId !== 'map') return null;
  return { x: pose.x, y: pose.y, heading: pose.yaw, speed: 0 };
}

export function canvasPlan(status: RobotStatus | null): { x: number; y: number }[] | null {
  const points = status?.plan?.points;
  if (!points?.length) return null;
  return points.map((point) => ({ x: point.x, y: point.y }));
}

export function robotStateLabel(status: RobotStatus | null, missionStatus?: string | null): string {
  if (!status) return 'UNKNOWN';
  if (!status.online || status.source !== 'MQTT') return 'OFFLINE';
  if (status.navigation?.faulted) return 'FAULTED';
  if (!status.navigation?.graphReady) return 'NOT_READY';
  if (!status.pose) return 'UNLOCALIZED';
  if (missionStatus === 'RUNNING' || missionStatus === 'CANCEL_REQUESTED' || missionStatus === 'RECONCILING') {
    return status.navigation.armed ? 'NAVIGATING' : 'BUSY';
  }
  return status.navigation.armed ? 'ARMED' : 'IDLE';
}
