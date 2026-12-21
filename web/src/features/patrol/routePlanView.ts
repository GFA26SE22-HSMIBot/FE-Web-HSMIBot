import type { MissionRouteView, RouteEvidenceSource, RouteIssue, RoutePlan, RoutePolicy, RouteTarget, RouteTargetStatus } from '../../services/routePlanApi';
import type { MapGeometry } from '../mapping/mapGeometry';

/** Same colours as Mapping Studio so a Zone looks the same everywhere. */
export const RULE_COLORS: Record<string, string> = { KEEP_OUT: '#E11D48', FREE_SPEED: '#0284C7', SPEED_LIMIT: '#D97706' };

export const TARGET_STATUS_COLORS: Record<RouteTargetStatus | 'PLANNED', string> = {
  PLANNED: '#0284C7', PENDING: '#64748B', ACTIVE: '#0EA5E9', REACHED: '#16A34A', FAILED: '#DC2626',
  NOT_COMPLETED: '#F97316', CANCELLED: '#94A3B8', SKIPPED: '#A8A29E',
};

export function ruleTypeLabel(ruleType: string, vi: boolean): string {
  if (ruleType === 'KEEP_OUT') return vi ? 'Khu vực cấm vào' : 'Restricted area';
  if (ruleType === 'FREE_SPEED') return vi ? 'Không giới hạn tốc độ' : 'Normal speed';
  if (ruleType === 'SPEED_LIMIT') return vi ? 'Giới hạn tốc độ' : 'Speed limit';
  return ruleType;
}

export function dockDestinationLabel(type: string, vi: boolean): string {
  if (type === 'CHARGER') return vi ? 'Trạm sạc' : 'Charging station';
  if (type === 'PARK') return vi ? 'Điểm đỗ chờ' : 'Parking spot';
  return vi ? 'Điểm dừng' : 'Stop';
}

export function dockHint(available: boolean, vi: boolean): string {
  if (!available) return vi
    ? 'Chưa có điểm dừng khả dụng. Hãy thêm điểm đỗ chờ hoặc trạm sạc trong Cấu hình bản đồ.'
    : 'No stops are available. Add a parking spot or charging station in Map settings.';
  return vi
    ? 'Chọn điểm đỗ chờ hoặc trạm sạc. Robot sẽ báo khi đến nơi.'
    : 'Choose a parking spot or charging station. The robot will report when it arrives.';
}

export function routeActionLabel(action: string, vi: boolean): string {
  const labels: Record<string, { vi: string; en: string }> = {
    MOVE_TO_POINT: { vi: 'Đi tới điểm', en: 'Go to point' },
    PATROL_ZONE: { vi: 'Tuần tra khu vực', en: 'Patrol area' },
    DOCK: { vi: 'Về điểm dừng', en: 'Park or dock' },
    RETURN_TO_DOCK: { vi: 'Về điểm dừng', en: 'Park or dock' },
    WAIT: { vi: 'Chờ', en: 'Wait' },
  };
  return labels[action]?.[vi ? 'vi' : 'en'] ?? action;
}

export function ruleLabel(policy: Pick<RoutePolicy, 'ruleType' | 'maxLinearVelocity' | 'maxAngularVelocity'>, vi: boolean): string {
  if (policy.ruleType === 'SPEED_LIMIT') {
    const linear = policy.maxLinearVelocity != null ? `${policy.maxLinearVelocity.toFixed(2)} m/s` : '?';
    return vi ? `Giới hạn tốc độ ≤ ${linear}` : `Speed limit ≤ ${linear}`;
  }
  if (policy.ruleType === 'FREE_SPEED') return vi ? 'Không giới hạn tốc độ' : 'No speed limit';
  return vi ? 'Khu vực cấm vào' : 'Restricted area';
}

export function enforcementLabel(enforcement: string, vi: boolean): string {
  if (enforcement === 'ROBOT_SPEED_ZONE') return vi ? 'Robot giới hạn tốc độ khi vào vùng' : 'Robot caps speed inside the area';
  if (enforcement === 'PLAN_VALIDATION') return vi ? 'Hệ thống kiểm tra kế hoạch trước khi chạy' : 'System verifies the route before start';
  return vi ? 'Không áp dụng lên Robot' : 'Not enforced on the robot';
}

export function targetStatusLabel(status: RouteTargetStatus | 'PLANNED', vi: boolean): string {
  const labels: Record<RouteTargetStatus | 'PLANNED', [string, string]> = {
    PLANNED: ['Theo kế hoạch', 'Planned'], PENDING: ['Chưa tới', 'Pending'], ACTIVE: ['Đang đi tới', 'Heading here'],
    REACHED: ['Đã tới', 'Reached'], FAILED: ['Thất bại', 'Failed'], NOT_COMPLETED: ['Chưa hoàn tất', 'Not completed'],
    CANCELLED: ['Đã hủy', 'Cancelled'], SKIPPED: ['Bỏ qua', 'Skipped'],
  };
  return labels[status]?.[vi ? 0 : 1] ?? status;
}

export function evidenceLabel(source: RouteEvidenceSource, vi: boolean): string {
  const labels: Record<RouteEvidenceSource, [string, string]> = {
    STEP_RESULT: ['kết quả Robot', 'robot result'], STEP_STATUS: ['trạng thái bước', 'step status'],
    TELEMETRY_PLAN_GOAL: ['điểm đến hiện tại của robot', 'current robot destination'], ORDER_INFERRED: ['suy ra theo thứ tự', 'inferred from order'],
    NONE: ['chưa có bằng chứng', 'no evidence yet'],
  };
  return labels[source]?.[vi ? 0 : 1] ?? source;
}

export function targetLabel(target: RouteTarget, vi: boolean): string {
  const name = target.endpointName || target.endpointKey || (vi ? `Điểm #${target.seq}` : `Stop #${target.seq}`);
  if (target.kind === 'PATROL_RETURN') return vi ? `Quay lại ${name}` : `Back to ${name}`;
  if (target.kind === 'DOCK') return vi ? `Điểm đỗ ${name}` : `Dock ${name}`;
  if (target.kind === 'MAP_TARGET') return vi ? `Điểm chọn trên bản đồ ${name}` : `Map point ${name}`;
  return name;
}

/** Status of each planned target; a preview (no Mission yet) has no progress, so every target is only PLANNED. */
export function targetStatuses(view: Pick<MissionRouteView, 'progress'> | null | undefined, plan: RoutePlan): Map<number, { status: RouteTargetStatus | 'PLANNED'; source: RouteEvidenceSource | null }> {
  const bySeq = new Map((view?.progress?.targets ?? []).map(t => [t.seq, t]));
  return new Map(plan.targets.map(t => {
    const p = bySeq.get(t.seq);
    return [t.seq, p ? { status: p.status, source: p.source } : { status: 'PLANNED' as const, source: null }];
  }));
}

export interface StepRouteSummary {
  workflowStepId: number;
  name: string;
  action: string;
  zoneKey: string | null;
  conditional: boolean;
  returnToStart: boolean | null;
  targets: RouteTarget[];
  reached: number;
  status: string | null;
}

/** Groups planned targets under their Workflow step (zone-step progress) and counts the ones the Robot reached. */
export function stepSummaries(plan: RoutePlan, view?: Pick<MissionRouteView, 'progress'> | null): StepRouteSummary[] {
  const statuses = targetStatuses(view, plan);
  const stepStatus = new Map((view?.progress?.steps ?? []).map(s => [s.workflowStepId, s.status]));
  const bySeq = new Map(plan.targets.map(t => [t.seq, t]));
  return plan.steps.filter(s => s.targetSeqs.length).map(step => {
    const targets = step.targetSeqs.map(seq => bySeq.get(seq)).filter((t): t is RouteTarget => !!t);
    return {
      workflowStepId: step.workflowStepId, name: step.name, action: step.action, zoneKey: step.zoneKey,
      conditional: step.conditional, returnToStart: step.returnToStart, targets,
      reached: targets.filter(t => statuses.get(t.seq)?.status === 'REACHED').length,
      status: stepStatus.get(step.workflowStepId) ?? null,
    };
  });
}

/** Warnings and blocking issues worded by the Backend, deduplicated by code + message. */
export function uniqueIssues(...lists: (RouteIssue[] | null | undefined)[]): RouteIssue[] {
  const seen = new Set<string>();
  return lists.flatMap(list => list ?? []).filter(issue => {
    const key = `${issue.code}|${issue.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface RouteFrame { minX: number; minY: number; width: number; height: number; fromMap: boolean }

/**
 * Drawing frame in metres. With the map metadata the frame is the whole raster, so the map image lines up;
 * without it the frame only wraps the plan geometry (no background is drawn then).
 */
export function routeFrame(plan: RoutePlan, map: MapGeometry | null | undefined, extra: number[][] = []): RouteFrame {
  if (map && map.resolution > 0 && map.width > 0 && map.height > 0) {
    return { minX: map.originX, minY: map.originY, width: map.width * map.resolution, height: map.height * map.resolution, fromMap: true };
  }
  const points = [
    ...plan.targets.map(t => [t.x, t.y]),
    ...plan.policies.flatMap(p => p.polygon),
    ...extra,
  ].filter(p => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (!points.length) return { minX: -1, minY: -1, width: 2, height: 2, fromMap: false };
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const pad = 0.5;
  const minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad;
  return { minX, minY, width: Math.max(...xs) + pad - minX, height: Math.max(...ys) + pad - minY, fromMap: false };
}

/** World (map frame, +y up) to SVG user units (metres, +y down). */
export function toSvg(frame: RouteFrame, x: number, y: number): { x: number; y: number } {
  return { x: x - frame.minX, y: frame.minY + frame.height - y };
}

export function svgPoints(frame: RouteFrame, points: number[][]): string {
  return points.map(([x, y]) => { const p = toSvg(frame, x, y); return `${p.x.toFixed(3)},${p.y.toFixed(3)}`; }).join(' ');
}
