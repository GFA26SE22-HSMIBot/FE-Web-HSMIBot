import type { RobotStatus } from './robotApi';

export type RobotPositionFreshness = 'CURRENT' | 'STALE' | 'UNKNOWN';

export function robotPositionFreshness(status: RobotStatus | null | undefined): RobotPositionFreshness {
  if (!status?.pose) return 'UNKNOWN';
  return status.source === 'MQTT' && status.online ? 'CURRENT' : 'STALE';
}

export function formatRobotPosition(status: RobotStatus | null | undefined, vi: boolean): string {
  const freshness = robotPositionFreshness(status);
  if (freshness === 'UNKNOWN') return vi ? 'Chưa có dữ liệu vị trí Robot.' : 'Robot position is not available yet.';
  const pose = status!.pose!;
  const coords = `(${pose.x.toFixed(2)}, ${pose.y.toFixed(2)}) m`;
  const observed = status?.lastSeenAt ? new Date(status.lastSeenAt).toLocaleString(vi ? 'vi-VN' : 'en-GB') : null;
  if (freshness === 'CURRENT') return vi
    ? `Vị trí Robot hiện tại: ${coords}${observed ? ` · cập nhật ${observed}` : ''}.`
    : `Current Robot position: ${coords}${observed ? ` · updated ${observed}` : ''}.`;
  return vi
    ? `Vị trí Robot gần nhất (dữ liệu cũ): ${coords}${observed ? ` · cập nhật ${observed}` : ''}.`
    : `Last known Robot position (stale): ${coords}${observed ? ` · updated ${observed}` : ''}.`;
}
