import type { RobotStatus } from './robotApi';

export type RobotPositionFreshness = 'CURRENT' | 'STALE' | 'UNKNOWN';

export function robotPositionFreshness(status: RobotStatus | null | undefined): RobotPositionFreshness {
  if (!status?.pose) return 'UNKNOWN';
  return status.source === 'MQTT' && status.online ? 'CURRENT' : 'STALE';
}

export function formatRobotPosition(status: RobotStatus | null | undefined, vi: boolean): string {
  const freshness = robotPositionFreshness(status);
  if (freshness === 'UNKNOWN') return vi ? 'Chưa có dữ liệu vị trí Robot.' : 'Robot position is not available yet.';
  const observed = status?.lastSeenAt ? new Date(status.lastSeenAt).toLocaleString(vi ? 'vi-VN' : 'en-GB') : null;
  if (freshness === 'CURRENT') return vi
    ? `Vị trí Robot hiện tại đã được cập nhật trên bản đồ${observed ? ` (lúc ${observed})` : ''}.`
    : `Current Robot position is updated on the map${observed ? ` (${observed})` : ''}.`;
  return vi
    ? `Vị trí Robot gần nhất trên bản đồ (dữ liệu cũ${observed ? `, cập nhật ${observed}` : ''}).`
    : `Last known Robot position on the map (outdated${observed ? `, updated ${observed}` : ''}).`;
}
