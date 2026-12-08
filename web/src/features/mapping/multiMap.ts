/**
 * Pure Multi-Map rules: selected (viewing/editing) vs Active Map (Robot), list badges, activation
 * status, delete/activate gating and workflow-map gating. No React, no fetch, so node:test covers it.
 */
import { codeMessage } from '../../services/apiErrors';
import type { HouseMapItem, MapActivationView, MapView } from '../../services/mappingApi';
import type { RobotMode } from '../../services/robotApi';

/** Per-House localStorage key of the Map selected for viewing/editing (never the Active Map). */
export const selectedMapStorageKey = (houseId: number) => `hsmibot_selected_map_${houseId}`;

export function readStoredMapId(storage: Pick<Storage, 'getItem'> | null | undefined, houseId: number): number | null {
  try {
    const raw = storage?.getItem(selectedMapStorageKey(houseId));
    const id = raw == null ? NaN : Number(raw);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export function storeMapId(storage: Pick<Storage, 'setItem' | 'removeItem'> | null | undefined, houseId: number, mapId: number | null) {
  try {
    if (mapId == null) storage?.removeItem(selectedMapStorageKey(houseId));
    else storage?.setItem(selectedMapStorageKey(houseId), String(mapId));
  } catch { /* private mode: selection simply is not persisted */ }
}

/** The Active Map ID: the activation view wins, else the list flag. */
export function activeMapIdOf(maps: HouseMapItem[], activation?: MapActivationView | null): number | null {
  if (activation && activation.activeMapId != null) return activation.activeMapId;
  return maps.find(map => map.active)?.mapId ?? null;
}

/** Selected map: the stored one if it still exists, else the Active Map, else the first map, else null. */
export function resolveSelectedMapId(maps: HouseMapItem[], storedId: number | null, activeMapId: number | null): number | null {
  if (storedId != null && maps.some(map => map.mapId === storedId)) return storedId;
  if (activeMapId != null && maps.some(map => map.mapId === activeMapId)) return activeMapId;
  return maps[0]?.mapId ?? null;
}

export type MapBadge = 'ACTIVE' | 'PREVIOUS' | 'PENDING' | 'INACTIVE' | 'HASH_UNKNOWN';

export const MAP_BADGE_LABELS: Record<MapBadge, string> = {
  ACTIVE: 'Bản đồ chính',
  PREVIOUS: 'Bản đồ trước',
  PENDING: 'Đang kích hoạt',
  INACTIVE: 'Không hoạt động',
  HASH_UNKNOWN: 'Chưa xác thực tệp',
};

// Backend MapActivationPending.status: PENDING / CONFIRMED / FAILED / EXPIRED (SENT/REJECTED tolerated).
const PENDING_STATUSES = new Set(['PENDING', 'SENT', 'ACCEPTED']);
const FAILED_STATUSES = new Set(['FAILED', 'EXPIRED', 'REJECTED']);

/** True while the Backend still waits for the Robot to confirm an activation. */
export const isActivationPending = (activation?: MapActivationView | null) =>
  !!activation?.pending && PENDING_STATUSES.has(activation.pending.status);

export function mapBadges(map: HouseMapItem, activation?: MapActivationView | null): MapBadge[] {
  const badges: MapBadge[] = [];
  const activeId = activation ? activation.activeMapId : null;
  const previousId = activation ? activation.previousActiveMapId : null;
  if (activation ? activeId === map.mapId : map.active) badges.push('ACTIVE');
  if (activation ? previousId === map.mapId : map.previousActive) badges.push('PREVIOUS');
  if (isActivationPending(activation) && activation!.pending!.mapId === map.mapId) badges.push('PENDING');
  if (map.status && map.status !== 'READY') badges.push('INACTIVE');
  if (map.imageSha256 === null) badges.push('HASH_UNKNOWN');
  return badges;
}

export interface MapRow {
  map: HouseMapItem;
  /** 1-based position shown as "Map 1..N" (stable by mapId). */
  index: number;
  badges: MapBadge[];
  selected: boolean;
}

/** List rows sorted by mapId so "Map N" stays stable when the Active Map changes. */
export function deriveMapRows(maps: HouseMapItem[], activation: MapActivationView | null | undefined, selectedMapId: number | null): MapRow[] {
  return [...maps].sort((a, b) => a.mapId - b.mapId).map((map, i) => ({
    map, index: i + 1, badges: mapBadges(map, activation), selected: map.mapId === selectedMapId,
  }));
}

/** "Đang xem Map X; Robot đang dùng Map Y" when the viewed map is not the Active Map, else null. */
export function selectedMapBanner(selected: Pick<MapView, 'mapId' | 'mapName'> | null | undefined, active: Pick<MapView, 'mapId' | 'mapName'> | null | undefined): string | null {
  if (!selected) return null;
  if (!active) return `Đang xem ${selected.mapName}; ngôi nhà chưa có bản đồ chính nên Robot chưa được gán bản đồ nào.`;
  if (active.mapId === selected.mapId) return null;
  return `Đang xem ${selected.mapName}; Robot đang dùng ${active.mapName}. Chỉnh sửa ở đây không ảnh hưởng tới bản đồ chính.`;
}

export type ActivationPhase = 'idle' | 'pending' | 'confirmed' | 'failed';

export interface ActivationStatus {
  phase: ActivationPhase;
  tone: 'pending' | 'success' | 'error' | 'neutral';
  message: string;
  code: string | null;
}

/**
 * Activation outcome for the request this page sent (or the Backend pending one). Only the Backend
 * confirms: a telemetry MAP_APPLIED is shown as progress, never as the Active Map change.
 */
export function deriveActivationStatus(
  activation: MapActivationView | null | undefined,
  tracked: { mapId: number; requestId?: string | null } | null | undefined,
  mode?: RobotMode | null,
): ActivationStatus {
  const pending = activation?.pending ?? null;
  // Without a request sent from this page, only a still-PENDING Backend request is shown (e.g. after a reload).
  const target = tracked ?? (pending && PENDING_STATUSES.has(pending.status) ? { mapId: pending.mapId, requestId: pending.requestId } : null);
  if (!target) return { phase: 'idle', tone: 'neutral', message: '', code: null };
  const samePending = !!pending && pending.mapId === target.mapId && (!target.requestId || pending.requestId === target.requestId);
  if (samePending && FAILED_STATUSES.has(pending!.status)) {
    const reason = pending!.status === 'EXPIRED'
      ? 'Robot không xác nhận trong thời hạn (180 giây).'
      : codeMessage(pending!.code) ?? 'Robot không áp dụng được bản đồ.';
    return { phase: 'failed', tone: 'error', message: `Kích hoạt thất bại: ${reason} Bản đồ chính không thay đổi.`, code: pending!.code ?? pending!.status };
  }
  const stillWaiting = samePending && PENDING_STATUSES.has(pending!.status);
  if (activation && activation.activeMapId === target.mapId && !stillWaiting) {
    return {
      phase: 'confirmed', tone: 'success', code: null,
      message: 'Hệ thống đã xác nhận bản đồ chính mới. Bạn cần đặt lại vị trí hiện tại, chọn "Lưu làm điểm xuất phát", rồi bấm "Xác nhận định vị".',
    };
  }
  if (samePending) {
    const robotResult = mode && target.requestId && mode.lastRequestId === target.requestId ? mode.lastResult : null;
    let message = 'Đã gửi yêu cầu. Đang chờ Robot khởi động lại hệ thống di chuyển với bản đồ này và xác nhận tính toàn vẹn tệp.';
    if (robotResult === 'MAP_APPLIED') message = 'Robot báo đã áp dụng bản đồ. Đang chờ hệ thống xác nhận tệp bản đồ trước khi đổi bản đồ chính.';
    else if (robotResult) message = `Robot báo: ${codeMessage(robotResult) ?? 'đã phản hồi trạng thái mới.'} Đang chờ hệ thống hoàn tất yêu cầu.`;
    if (mode?.state === 'SWITCHING') message += ' Robot đang chuyển chế độ…';
    return { phase: 'pending', tone: 'pending', message, code: pending!.code ?? null };
  }
  if (!activation) return { phase: 'pending', tone: 'pending', message: 'Đang tải trạng thái kích hoạt…', code: null };
  return { phase: 'failed', tone: 'error', message: 'Yêu cầu kích hoạt này không còn hiệu lực và bản đồ chính không thay đổi.', code: null };
}

export interface ActivateContext {
  isOwner: boolean;
  activation: MapActivationView | null | undefined;
  /** A Mission/Direct Goal still owns the Robot. */
  busyReason?: string | null;
  mode?: RobotMode | null;
}

/**
 * True when the Robot is on another map/hash than this House map — OWNER may re-Apply the
 * already-Active Map after registry drift. Prefers live `mode`; falls back to the Backend
 * activation view (same telemetry source) when the status poll has not delivered `mode` yet.
 */
export function robotNeedsResync(
  map: Pick<HouseMapItem, 'robotMapKey' | 'imageSha256'>,
  mode?: RobotMode | null,
  activation?: Pick<MapActivationView, 'consistent' | 'robotActiveMap' | 'robotActiveMapSha256'> | null,
): boolean {
  const fromMode = mode && mode.live !== false && mode.activeMap
    ? { name: mode.activeMap, sha: mode.activeMapSha256 ?? null }
    : null;
  // activation.consistent===false with a named robot map is Backend's own live-mode compare.
  const fromActivation = activation && activation.consistent === false && activation.robotActiveMap
    ? { name: activation.robotActiveMap, sha: activation.robotActiveMapSha256 ?? null }
    : null;
  const robot = fromMode ?? fromActivation;
  if (!robot) return false;
  if (robot.name !== map.robotMapKey) return true;
  return !!robot.sha && !!map.imageSha256 && robot.sha.toLowerCase() !== map.imageSha256.toLowerCase();
}

/** Vietnamese reason why "Kích hoạt" is disabled for this map, or null (Backend re-checks every gate). */
export function activateBlock(map: HouseMapItem, ctx: ActivateContext): string | null {
  if (!ctx.isOwner) return 'Chỉ chủ nhà mới được kích hoạt bản đồ.';
  const activeId = ctx.activation ? ctx.activation.activeMapId : (map.active ? map.mapId : null);
  if (activeId === map.mapId && !robotNeedsResync(map, ctx.mode, ctx.activation)) return codeMessage('MAP_ALREADY_ACTIVE');
  if (map.status && map.status !== 'READY') return codeMessage('MAP_NOT_READY');
  if (map.imageSha256 === null) return codeMessage('MAP_HASH_UNKNOWN');
  if (isActivationPending(ctx.activation)) return codeMessage('ACTIVATION_PENDING');
  if (ctx.mode && ctx.mode.live !== false && (ctx.mode.mode === 'MAPPING' || ctx.mode.state === 'SWITCHING')) return codeMessage('ROBOT_MODE_MAPPING');
  if (ctx.busyReason) return ctx.busyReason;
  return null;
}

export function rollbackBlock(ctx: ActivateContext): string | null {
  if (!ctx.isOwner) return 'Chỉ chủ nhà mới được khôi phục bản đồ chính.';
  if (!ctx.activation?.previousActiveMapId) return codeMessage('NO_PREVIOUS_MAP');
  if (isActivationPending(ctx.activation)) return codeMessage('ACTIVATION_PENDING');
  if (ctx.mode && ctx.mode.live !== false && (ctx.mode.mode === 'MAPPING' || ctx.mode.state === 'SWITCHING')) return codeMessage('ROBOT_MODE_MAPPING');
  if (ctx.busyReason) return ctx.busyReason;
  return null;
}

/** Delete is never offered for the Active Map or the map being activated. */
export function deleteBlock(map: HouseMapItem, isOwner: boolean, activation?: MapActivationView | null): string | null {
  if (!isOwner) return 'Chỉ chủ nhà mới được xóa bản đồ.';
  const activeId = activation ? activation.activeMapId : (map.active ? map.mapId : null);
  if (activeId === map.mapId) return codeMessage('MAP_ACTIVE');
  if (isActivationPending(activation) && activation!.pending!.mapId === map.mapId) return codeMessage('ACTIVATION_PENDING');
  return null;
}

/**
 * Navigation view problem with the Active Map, or null. Mirrors ROBOT_MAP_MISMATCH: only a live
 * mode sample that names a map is compared; the hash is compared only when both sides report one.
 */
export function robotMapMismatch(active: (Pick<MapView, 'robotMapKey' | 'imageSha256'> & { mapName?: string | null }) | null | undefined, mode: RobotMode | null | undefined): string | null {
  if (!active || !mode || mode.live === false || !mode.activeMap) return null;
  const nameDiffers = mode.activeMap !== active.robotMapKey;
  const hashDiffers = !!mode.activeMapSha256 && !!active.imageSha256 && mode.activeMapSha256.toLowerCase() !== active.imageSha256.toLowerCase();
  if (!nameDiffers && !hashDiffers) return null;
  const activeLabel = active.mapName || active.robotMapKey;
  return `${codeMessage('ROBOT_MAP_MISMATCH')} (Bản đồ chính: ${activeLabel} · Robot đang dùng: ${mode.activeMap})`;
}

/** Map a workflow resolves endpoints/zones on: its own mapId, else (new/legacy) the Active Map. */
export const workflowMapId = (workflow: { mapId?: number | null } | null | undefined, activeMapId: number | null): number | null =>
  workflow?.mapId ?? activeMapId;

/** Reason Start/Create Mission is blocked by the workflow's map, or null. */
export function workflowMapBlock(
  workflow: { mapId?: number | null; mapName?: string | null } | null | undefined,
  activeMap: Pick<MapView, 'mapId' | 'mapName'> | null | undefined,
  mapsLoaded = true,
): string | null {
  if (!workflow || workflow.mapId == null || !mapsLoaded) return null;
  if (!activeMap) return codeMessage('ACTIVE_MAP_NOT_SET');
  if (workflow.mapId === activeMap.mapId) return null;
  const name = workflow.mapName ? `"${workflow.mapName}"` : `#${workflow.mapId}`;
  return `${codeMessage('WORKFLOW_MAP_NOT_ACTIVE')} (Bản đồ quy trình: ${name} · Bản đồ chính: "${activeMap.mapName}")`;
}

/** Display name of a workflow's map using the House list when the DTO has no mapName. */
export function workflowMapName(workflow: { mapId?: number | null; mapName?: string | null } | null | undefined, maps: Pick<MapView, 'mapId' | 'mapName'>[]): string | null {
  if (!workflow || workflow.mapId == null) return null;
  return workflow.mapName ?? maps.find(map => map.mapId === workflow.mapId)?.mapName ?? `Bản đồ #${workflow.mapId}`;
}

/** Keeps only items of one map (items without mapId are assumed to come from a map-scoped fetch). */
export function filterByMap<T extends { mapId?: number | null }>(items: T[], mapId: number | null): T[] {
  if (mapId == null) return [];
  return items.filter(item => item.mapId == null || item.mapId === mapId);
}

/** House map registered from a Robot catalog/saved name (robotMapKey === stem), or null. */
export const houseMapByRobotKey = <T extends Pick<MapView, 'robotMapKey'>>(maps: T[], name: string | null | undefined): T | null =>
  (name ? maps.find(map => map.robotMapKey === name) : undefined) ?? null;

/** Shown in every activation/rollback confirmation (Map Management and Mapping Studio). */
export const ACTIVATION_NOTES: string[] = [
  'Chỉ gửi được khi Robot rảnh: không có nhiệm vụ di chuyển nào đang chạy và không trong quá trình điều khiển tay.',
  'Robot sẽ khởi động lại với bản đồ mới trong khoảng vài chục giây và kiểm tra dữ liệu bản đồ.',
  'Bản đồ chính của nhà chỉ đổi khi Robot xác nhận nạp bản đồ thành công. Nếu xảy ra lỗi hoặc quá 180 giây: bản đồ cũ được giữ nguyên.',
  'Vị trí xuất phát của Robot sẽ được đặt lại: cần vào mục Điều hướng để đặt lại vị trí xuất phát cho Robot.',
  'Các quy trình làm việc thuộc về bản đồ khác sẽ tạm ngừng cho tới khi bản đồ tương ứng được kích hoạt lại.',
];

export const ACTIVATION_NOTES_EN: string[] = [
  'Can only be sent when Robot is idle: no active navigation missions and no ongoing manual control.',
  'Robot will restart with this map in a few moments and verify map data.',
  'House Active Map will only switch once the Robot confirms successful loading. On error or timeout: previous map is kept.',
  'Robot starting point will be reset: please go to Navigation to re-localize and set starting point.',
  'Automated workflows assigned to other maps will be paused until their respective map is reactivated.',
];

/**
 * Request to track after activate/rollback: the activation view they return carries the requestId in
 * `pending` (202); a House without a Robot returns 200 with no pending and the Map already active.
 */
export const trackedFromView = (mapId: number, view: MapActivationView | null | undefined) =>
  ({ mapId: view?.pending?.mapId ?? mapId, requestId: view?.pending?.requestId ?? null });
