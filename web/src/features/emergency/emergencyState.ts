/**
 * Parses `mission.context_json.emergency` from the execution API `context` string.
 * Phase labels align with BE EmergencyContexts + emergency response plan §17.2 (VI/EN).
 */

export type EmergencyPhase =
  | 'TRIGGERED'
  | 'PAUSING_MISSION'
  | 'PAUSED_EMERGENCY'
  | 'PAUSE_FAILED'
  | 'CHECKPOINT_SAVED'
  | 'SELECTING_SAFE_POINT'
  | 'RETREATING'
  | 'AT_SAFE_POINT'
  | 'NO_ELIGIBLE_SAFE_POINT'
  | 'RETREAT_FAILED'
  | 'WAITING_FOR_RESOLUTION'
  | 'RESUMING_MISSION'
  | 'RESUME_BLOCKED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface EmergencyCheckpoint {
  legIndex?: number;
  completedStops?: number;
  waypointCount?: number;
  routeLength?: number;
  loopIndex?: number;
  phase?: string;
  incompleteWaypointIndex?: number;
  action?: string;
  nextWaypointKey?: string;
}

export interface MissionEmergencyState {
  sessionId?: string;
  phase?: EmergencyPhase | string;
  pauseReason?: string;
  alertId?: number;
  alertIds?: number[];
  missionId?: number;
  robotId?: number;
  houseId?: number;
  checkpoint?: EmergencyCheckpoint;
  selectedSafeEndpointId?: number | null;
  selectedSafeEndpointKey?: string | null;
  selectedSafeEndpointName?: string | null;
  resumeBlockReason?: string | null;
  triggeredAt?: string;
  pausedAt?: string;
}

export interface ParsedMissionEmergency {
  emergency: MissionEmergencyState | null;
  active: boolean;
  firePause: boolean;
}

/** Wire phases from BE EmergencyContexts (canonical) + FE display aliases. */
const ACTIVE_PHASES = new Set<string>([
  'TRIGGERED',
  'PAUSING_MISSION',
  'PAUSED_EMERGENCY',
  'PAUSE_FAILED',
  'CHECKPOINT_SAVED',
  'SELECTING_SAFE',
  'SELECTING_SAFE_POINT',
  'RETREATING',
  'AT_SAFE_WAITING',
  'AT_SAFE_POINT',
  'NO_ELIGIBLE_SAFE_POINT',
  'RETREAT_FAILED',
  'WAITING_FOR_RESOLUTION',
  'RESUMING',
  'RESUMING_MISSION',
  'RESUME_BLOCKED',
]);

const PHASE_LABELS: Record<string, { vi: string; en: string }> = {
  TRIGGERED: { vi: 'Kích hoạt sự cố PCCC', en: 'Fire emergency triggered' },
  PAUSING_MISSION: { vi: 'Đang dừng nhiệm vụ', en: 'Stopping mission' },
  PAUSED_EMERGENCY: { vi: 'Đã dừng — đang lưu tiến độ', en: 'Stopped — saving progress' },
  PAUSE_FAILED: { vi: 'Không thể dừng an toàn', en: 'Safe stop failed' },
  CHECKPOINT_SAVED: { vi: 'Đã lưu tiến độ tuần tra', en: 'Patrol progress saved' },
  SELECTING_SAFE: { vi: 'Đang tìm điểm trú', en: 'Selecting safe point' },
  SELECTING_SAFE_POINT: { vi: 'Đang tìm điểm trú', en: 'Selecting safe point' },
  RETREATING: { vi: 'Đang di chuyển tới điểm trú', en: 'Retreating to safe point' },
  AT_SAFE_WAITING: { vi: 'Đã tới điểm trú — chờ xử lý sự cố', en: 'At safe point — waiting for resolution' },
  AT_SAFE_POINT: { vi: 'Đã tới điểm trú', en: 'At safe point' },
  NO_ELIGIBLE_SAFE_POINT: { vi: 'Không có điểm trú phù hợp', en: 'No eligible safe point' },
  RETREAT_FAILED: { vi: 'Không thể tới điểm trú', en: 'Retreat failed' },
  WAITING_FOR_RESOLUTION: { vi: 'Chờ xử lý sự cố', en: 'Waiting for incident resolution' },
  RESUMING: { vi: 'Đang khôi phục nhiệm vụ', en: 'Resuming mission' },
  RESUMING_MISSION: { vi: 'Đang khôi phục nhiệm vụ', en: 'Resuming mission' },
  RESUME_BLOCKED: { vi: 'Chưa thể khôi phục', en: 'Resume blocked' },
  COMPLETED: { vi: 'Kết thúc xử lý khẩn cấp', en: 'Emergency handling complete' },
  CANCELLED: { vi: 'Đã hủy phiên khẩn cấp', en: 'Emergency session cancelled' },
};

export function parseMissionEmergencyContext(contextJson: string | null | undefined): ParsedMissionEmergency {
  if (!contextJson || !contextJson.trim()) {
    return { emergency: null, active: false, firePause: false };
  }
  try {
    const root = JSON.parse(contextJson) as Record<string, unknown>;
    const raw = root.emergency;
    if (!raw || typeof raw !== 'object') {
      return { emergency: null, active: false, firePause: false };
    }
    const emergency = raw as MissionEmergencyState;
    const phase = typeof emergency.phase === 'string' ? emergency.phase : undefined;
    const active = !!phase && ACTIVE_PHASES.has(phase);
    const firePause = active && (emergency.pauseReason === 'FIRE_DETECTED' || !emergency.pauseReason);
    return { emergency, active, firePause };
  } catch {
    return { emergency: null, active: false, firePause: false };
  }
}

export function emergencyPhaseLabel(phase: string | undefined, vi: boolean): string {
  if (!phase) return vi ? 'Khẩn cấp PCCC' : 'Fire emergency';
  const row = PHASE_LABELS[phase];
  if (row) return vi ? row.vi : row.en;
  return phase;
}

export function isFireEmergencyActive(parsed: ParsedMissionEmergency | null | undefined): boolean {
  return !!parsed?.active && !!parsed.firePause;
}

/** Blocks teleop, new missions, and manual pause/resume — not hardware E-Stop. */
export function emergencyBlocksOperatorMotion(parsed: ParsedMissionEmergency | null | undefined): boolean {
  if (!parsed?.active) return false;
  const phase = parsed.emergency?.phase;
  if (phase === 'COMPLETED' || phase === 'CANCELLED') return false;
  return true;
}

export function patrolCheckpointProgress(checkpoint: EmergencyCheckpoint | undefined | null): {
  done: number;
  total: number;
  label: string;
} | null {
  if (!checkpoint) return null;
  const total = typeof checkpoint.waypointCount === 'number' && checkpoint.waypointCount > 0
    ? checkpoint.waypointCount
    : typeof checkpoint.routeLength === 'number' && checkpoint.routeLength > 0
      ? checkpoint.routeLength
      : 0;
  const done = typeof checkpoint.completedStops === 'number'
    ? checkpoint.completedStops
    : typeof checkpoint.legIndex === 'number'
      ? checkpoint.legIndex
      : 0;
  if (total <= 0) return null;
  return { done: Math.min(done, total), total, label: `${Math.min(done, total)}/${total}` };
}

/** Mission is PAUSED due to fire vs unsupported manual pause API. */
export function missionPausedByFire(
  missionStatus: string | undefined,
  parsed: ParsedMissionEmergency | null | undefined,
): boolean {
  return missionStatus === 'PAUSED' && isFireEmergencyActive(parsed);
}

export function teleopDisabledMessage(vi: boolean, parsed?: ParsedMissionEmergency | null): string {
  const phase = parsed?.emergency?.phase;
  const detail = phase ? emergencyPhaseLabel(phase, vi) : (vi ? 'Robot đang xử lý sự cố PCCC.' : 'Robot is handling a fire emergency.');
  return vi
    ? `Teleop bị khóa trong khẩn cấp (${detail}). Chỉ dùng Dừng khẩn cấp (E-Stop) nếu cần.`
    : `Teleop is locked during emergency (${detail}). Use Emergency Stop only if needed.`;
}

export function isFireSafetyAlert(alert: { category?: string | null; type?: string }): boolean {
  if (alert.category === 'FIRE_SAFETY') return true;
  const type = (alert.type || '').toUpperCase();
  return type === 'FIRE_DETECTED' || type === 'FIRE';
}