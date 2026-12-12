/**
 * Pure Mapping Studio rules: map names, mode interpretation, preview pose projection, button
 * enablement and request/result wording. No React, no fetch, so node:test covers all of it.
 */
import { codeMessage, MODE_RESULT_MESSAGES } from '../../services/apiErrors';
import type { RobotMode } from '../../services/robotApi';
import type { MappingOperation, MappingPreviewMeta, OperationRequestView } from '../../services/mappingStudioApi';
import { isInsideMap, MapGeometry, robotMarkerRotationDeg, worldToPct } from './mapGeometry';

export const MAP_NAME_PATTERN = /^[a-z][a-z0-9_]{2,47}$/;

/** Mission statuses that still own the Robot (same set the Navigation panel uses). */
export const ACTIVE_MISSION_STATUSES = new Set(['QUEUED', 'RUNNING', 'PAUSED', 'CANCEL_REQUESTED', 'RECONCILING']);

/** Vietnamese reason why a map name is rejected, or null when valid. */
export function mapNameProblem(name: string): string | null {
  if (!name) return 'Vui lòng nhập tên bản đồ.';
  if (name.length < 3 || name.length > 48) return 'Tên bản đồ phải dài 3–48 ký tự.';
  if (!/^[a-z]/.test(name)) return 'Tên bản đồ phải bắt đầu bằng chữ thường (a-z).';
  if (!MAP_NAME_PATTERN.test(name)) return 'Tên bản đồ chỉ gồm chữ thường a-z, số 0-9 và dấu gạch dưới.';
  return null;
}

const pad2 = (value: number) => String(value).padStart(2, '0');

/** Suggested name home_YYYYMMDD_HHMM in local time (always matches MAP_NAME_PATTERN). */
export function defaultMapName(now: Date = new Date()): string {
  return `home_${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}_${pad2(now.getHours())}${pad2(now.getMinutes())}`;
}

export interface EffectiveMode {
  mode: 'NAVIGATION' | 'MAPPING' | string;
  state: 'ACTIVE' | 'SWITCHING' | 'FAILED' | string;
  /** False when the Robot never reported a mode (older Robot / no Mode Manager). */
  reported: boolean;
  /** False only when the Backend flagged the sample as stale. */
  live: boolean;
}

/**
 * Absent `mode` means an older Robot without Mode Manager: NAVIGATION, ACTIVE. A Mode Manager
 * without a status yet (mode/state null) is shown with the same defaults, like the Backend does.
 */
export function effectiveMode(mode: RobotMode | null | undefined): EffectiveMode {
  if (!mode) return { mode: 'NAVIGATION', state: 'ACTIVE', reported: false, live: true };
  return { mode: mode.mode ?? 'NAVIGATION', state: mode.state ?? 'ACTIVE', reported: mode.mode != null, live: mode.live !== false };
}

/**
 * Reason Direct Goal / Initial Pose / Mission start are blocked by the Robot mode, or null.
 * Mirrors the Backend 409 ROBOT_MODE_MAPPING gate: only a live sample with mode MAPPING or state
 * SWITCHING blocks; a stale sample is treated as NAVIGATION (the Robot still refuses out of mode).
 */
export function navigationModeBlock(mode: RobotMode | null | undefined): string | null {
  if (!mode || mode.live === false) return null;
  if (mode.state === 'SWITCHING') return 'Robot đang chuyển chế độ. Các chức năng di chuyển, định vị vị trí và chạy nhiệm vụ tạm thời bị khóa cho tới khi chuyển xong.';
  if (mode.mode === 'MAPPING') return codeMessage('ROBOT_MODE_MAPPING');
  return null;
}

export interface PreviewPose {
  /** Percent of the rendered preview (top-left origin). */
  leftPct: number;
  topPct: number;
  /** CSS rotate() for the robot marker that points up at 0deg. */
  rotationDeg: number;
}

/**
 * Projects a map-frame pose onto the live PREVIEW raster (its own resolution/origin/height, Y
 * flipped). Never use the House Map geometry here: during SLAM the two differ.
 */
export function projectPreviewPose(
  meta: MappingPreviewMeta | null | undefined,
  pose: { x: number; y: number; yaw: number } | null | undefined,
): PreviewPose | null {
  if (!meta || !pose) return null;
  const geometry: MapGeometry = {
    resolution: Number(meta.resolution), originX: Number(meta.originX), originY: Number(meta.originY),
    width: Number(meta.width), height: Number(meta.height),
  };
  if (!(geometry.resolution > 0) || !(geometry.width > 0) || !(geometry.height > 0)
    || !Number.isFinite(geometry.originX) || !Number.isFinite(geometry.originY)) return null;
  if (!Number.isFinite(pose.yaw) || !isInsideMap(geometry, pose.x, pose.y)) return null;
  const pct = worldToPct(geometry, pose.x, pose.y);
  return { leftPct: pct.x, topPct: pct.y, rotationDeg: robotMarkerRotationDeg(pose.yaw) };
}

/**
 * How fresh a live OccupancyGrid preview must be to count as live. The Robot aims for roughly 1-3
 * frames per second, so several seconds without a new one is a stalled scan, not a slow one.
 */
export const PREVIEW_STALE_SECONDS = 8;

/** What the Live OccupancyGrid frame is actually showing, so an old frame is never presented as live. */
export type PreviewState = 'OFFLINE' | 'ERROR' | 'IDLE' | 'WAITING' | 'STALE' | 'MAPPING';

export function previewState(input: {
  online: boolean;
  mapping: boolean;
  hasPreview: boolean;
  failed: boolean;
  ageSeconds: number | null;
}): PreviewState {
  if (input.failed) return 'ERROR';
  if (!input.online) return 'OFFLINE';
  if (!input.mapping) return 'IDLE';
  if (!input.hasPreview) return 'WAITING';
  if (input.ageSeconds !== null && input.ageSeconds > PREVIEW_STALE_SECONDS) return 'STALE';
  return 'MAPPING';
}

export const PREVIEW_STATE_LABELS: Record<PreviewState, string> = {
  OFFLINE: 'Robot ngoại tuyến',
  ERROR: 'Lỗi tải bản đồ',
  IDLE: 'Chưa ở chế độ quét',
  WAITING: 'Đang chờ khung đầu tiên',
  STALE: 'Dữ liệu cũ',
  MAPPING: 'Đang quét',
};

export const PREVIEW_STATE_LABELS_EN: Record<PreviewState, string> = {
  OFFLINE: 'Robot offline',
  ERROR: 'Map preview failed',
  IDLE: 'Not in mapping mode',
  WAITING: 'Waiting for the first frame',
  STALE: 'Stale data',
  MAPPING: 'Scanning',
};

/** Preview zoom bounds for the RViz-mini frame. */
export const PREVIEW_ZOOM_MIN = 1;
export const PREVIEW_ZOOM_MAX = 6;
export const PREVIEW_ZOOM_STEP = 1.5;

export function zoomIn(zoom: number): number {
  return Math.min(PREVIEW_ZOOM_MAX, Math.round(zoom * PREVIEW_ZOOM_STEP * 100) / 100);
}

export function zoomOut(zoom: number): number {
  return Math.max(PREVIEW_ZOOM_MIN, Math.round(zoom / PREVIEW_ZOOM_STEP * 100) / 100);
}

export interface StudioContext {
  hasRobot: boolean;
  online: boolean;
  isOwner: boolean;
  mode: RobotMode | null | undefined;
  /** A Mission (incl. a Direct Goal) still owns the Robot. */
  busyReason: string | null;
  /** A previous Mapping Studio request is still waiting for its OPERATION_ACK. */
  requestPending: boolean;
}

export type StudioAction = 'start' | 'stop' | 'save' | 'apply' | 'rollback' | 'register' | 'activate' | 'teleop';

/** Vietnamese reason why an action is disabled, or null when it may be sent. */
export function actionBlock(action: StudioAction, ctx: StudioContext, extra: { name?: string } = {}): string | null {
  const mode = effectiveMode(ctx.mode);
  if (!ctx.hasRobot) return 'Nhà chưa có Robot.';
  if (action !== 'teleop' && !ctx.isOwner) return 'Chỉ chủ nhà mới có quyền thực hiện thao tác này.';
  // Registering a saved bundle only adds a House Map on the Backend; no Robot operation.
  if (action === 'register') return null;
  if (!ctx.online) return 'Robot đang ngoại tuyến.';
  if (mode.state === 'SWITCHING') return 'Robot đang chuyển chế độ, vui lòng chờ.';
  if (action === 'teleop') {
    if (mode.mode !== 'MAPPING') return 'Điều khiển tay chỉ hoạt động khi Robot ở chế độ quét bản đồ.';
    if (ctx.mode?.driveMode === 'AUTO') {
      return 'Robot đang quét bản đồ tự động; điều khiển tay tạm khóa. Dừng quét hoặc dùng chế độ tay để lái.';
    }
    return null;
  }
  if (ctx.requestPending) return 'Đang chờ Robot phản hồi yêu cầu trước.';
  // SAVE_MAP may be sent while Teleop is driving; every other operation needs an idle Robot.
  if (action === 'save') {
    if (mode.mode !== 'MAPPING') return 'Chỉ lưu bản đồ khi Robot đang ở chế độ quét bản đồ.';
    return mapNameProblem(extra.name ?? '');
  }
  if (ctx.busyReason) return ctx.busyReason;
  switch (action) {
    case 'start':
      return mode.mode === 'NAVIGATION' ? null : 'Robot đã ở chế độ quét bản đồ.';
    case 'stop':
      return mode.mode === 'MAPPING' ? null : 'Chỉ dừng quét khi Robot đang ở chế độ quét bản đồ.';
    case 'apply':
      if (mode.mode !== 'NAVIGATION') return 'Vui lòng dừng quét bản đồ trước khi áp dụng bản đồ.';
      if (!extra.name) return 'Chưa chọn bản đồ.';
      if (ctx.mode?.activeMap && extra.name === ctx.mode.activeMap) return 'Robot đang dùng bản đồ này.';
      return null;
    case 'rollback':
      if (mode.mode !== 'NAVIGATION') return 'Vui lòng dừng quét bản đồ trước khi khôi phục bản đồ.';
      return ctx.mode?.previousMap ? null : 'Robot không có bản đồ trước đó để khôi phục.';
    case 'activate':
      // House Map activation / rollback: map-specific gates are in multiMap.activateBlock / rollbackBlock.
      return mode.mode === 'NAVIGATION' ? null : 'Vui lòng dừng quét bản đồ trước khi kích hoạt bản đồ.';
    default:
      return null;
  }
}

export const OPERATION_LABELS: Record<MappingOperation, string> = {
  START_MAPPING: 'Bắt đầu quét bản đồ',
  STOP_MAPPING: 'Dừng quét bản đồ',
  SAVE_MAP: 'Lưu bản đồ',
  APPLY_MAP: 'Kích hoạt bản đồ',
  ROLLBACK_MAP: 'Khôi phục bản đồ trước',
};

export const OPERATION_LABELS_EN: Record<MappingOperation, string> = {
  START_MAPPING: 'Start Mapping',
  STOP_MAPPING: 'Stop Mapping',
  SAVE_MAP: 'Save Map',
  APPLY_MAP: 'Activate Map',
  ROLLBACK_MAP: 'Restore Previous Map',
};

export type OutcomeTone = 'pending' | 'success' | 'error';

export interface RequestOutcome {
  tone: OutcomeTone;
  message: string;
  code: string | null;
  /** True only once telemetry mode reported the final result of this exact request. */
  final: boolean;
}

/**
 * Describes a Mapping Studio request honestly: SENT -> ACK (accepted is not completion) -> the
 * final result from telemetry `mode.lastResult` for the same requestId.
 */
export function describeRequest(request: OperationRequestView | null | undefined, mode: RobotMode | null | undefined): RequestOutcome | null {
  if (!request) return null;
  if (request.status === 'SENT') return { tone: 'pending', message: 'Đã gửi yêu cầu, đang chờ Robot phản hồi…', code: null, final: false };
  if (request.status === 'EXPIRED') {
    return { tone: 'error', message: 'Hết thời gian chờ, Robot không phản hồi. Trạng thái Robot không thay đổi theo yêu cầu này.', code: request.code ?? null, final: true };
  }
  if (request.status === 'REJECTED') {
    return { tone: 'error', message: `Robot từ chối: ${codeMessage(request.code) ?? 'không rõ lý do'}`, code: request.code ?? null, final: true };
  }
  if (mode && mode.lastRequestId === request.requestId && mode.lastResult) {
    const ok = mode.lastResult in MODE_RESULT_MESSAGES;
    return {
      tone: ok ? 'success' : 'error',
      message: codeMessage(mode.lastResult) ?? (ok ? 'Robot đã hoàn tất yêu cầu.' : 'Không thể hoàn tất yêu cầu trên Robot.'),
      code: mode.lastResult,
      final: true,
    };
  }
  const ack = codeMessage(request.code) ?? 'Robot đã nhận yêu cầu. Đang chờ Robot báo kết quả cuối cùng.';
  const switching = mode?.state === 'SWITCHING' ? ' Robot đang chuyển chế độ…' : '';
  return { tone: 'pending', message: `${ack}${switching}`, code: request.code ?? null, final: false };
}

/** Human wording for a telemetry lastResult code without a tracked request. */
export function resultMessage(result: string | null | undefined): { tone: 'success' | 'error'; message: string } | null {
  if (!result) return null;
  const ok = result in MODE_RESULT_MESSAGES;
  return { tone: ok ? 'success' : 'error', message: codeMessage(result) ?? (ok ? 'Robot đã hoàn tất thao tác.' : 'Robot báo thao tác chưa thành công.') };
}

export const MODE_LABELS: Record<string, string> = {
  NAVIGATION: 'Chế độ di chuyển',
  MAPPING: 'Chế độ quét bản đồ',
};

export const MODE_LABELS_EN: Record<string, string> = {
  NAVIGATION: 'Navigation Mode',
  MAPPING: 'Mapping Mode',
};

export const MODE_STATE_LABELS: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  SWITCHING: 'Đang chuyển chế độ',
  FAILED: 'Lỗi chuyển chế độ',
};

export const MODE_STATE_LABELS_EN: Record<string, string> = {
  ACTIVE: 'Active',
  SWITCHING: 'Switching mode',
  FAILED: 'Mode switch error',
};
