/**
 * Pure map-frame geometry shared by the map viewer and the navigation tools.
 *
 * World coordinates are metres in the ROS `map` frame (+x right, +y up). Raster pixels follow
 * the image convention: column 0 is the left edge and row 0 is the TOP edge, i.e. world
 * y = originY + height * resolution. Rotated rasters (originYaw != 0) are not supported because
 * neither the FE nor the Backend rotates them.
 */
export interface MapGeometry {
  resolution: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  originYaw?: number | null;
}

export interface WorldPoint { x: number; y: number }

const YAW_EPSILON = 1e-4;

export function isRotatedMap(map: Pick<MapGeometry, 'originYaw'>): boolean {
  return !!map.originYaw && Math.abs(Number(map.originYaw)) > YAW_EPSILON;
}

export function mapSizeMetres(map: MapGeometry): { widthM: number; heightM: number } {
  return { widthM: map.width * map.resolution, heightM: map.height * map.resolution };
}

/** World -> continuous pixel (col, row); row grows downwards from the top edge. */
export function worldToPixel(map: MapGeometry, x: number, y: number): { col: number; row: number } {
  return { col: (x - map.originX) / map.resolution, row: map.height - (y - map.originY) / map.resolution };
}

/** Continuous pixel (col, row) -> world. */
export function pixelToWorld(map: MapGeometry, col: number, row: number): WorldPoint {
  return { x: map.originX + col * map.resolution, y: map.originY + (map.height - row) * map.resolution };
}

/** World -> percentage of the rendered raster (0..100, top-left origin). */
export function worldToPct(map: MapGeometry, x: number, y: number): WorldPoint {
  const { widthM, heightM } = mapSizeMetres(map);
  return { x: ((x - map.originX) / widthM) * 100, y: ((map.originY + heightM - y) / heightM) * 100 };
}

/** Percentage of the rendered raster (0..100, top-left origin) -> world. */
export function pctToWorld(map: MapGeometry, pctX: number, pctY: number): WorldPoint {
  const { widthM, heightM } = mapSizeMetres(map);
  return { x: map.originX + (pctX / 100) * widthM, y: map.originY + heightM - (pctY / 100) * heightM };
}

/** Same rule as the Backend: originX <= x < originX + width*resolution (and likewise for y). */
export function isInsideMap(map: MapGeometry, x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const { widthM, heightM } = mapSizeMetres(map);
  return x >= map.originX && x < map.originX + widthM && y >= map.originY && y < map.originY + heightM;
}

/** Normalizes an angle in radians to [-pi, pi]. */
export function normalizeYaw(yaw: number): number {
  if (!Number.isFinite(yaw)) return 0;
  const wrapped = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

/**
 * Yaw (rad, map frame, 0 = +x, counter-clockwise positive) of a drag vector given in WORLD
 * coordinates. Returns null when the vector is shorter than minLength metres.
 */
export function yawFromWorldVector(dx: number, dy: number, minLength = 0): number | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) <= minLength) return null;
  return normalizeYaw(Math.atan2(dy, dx));
}

/** CSS rotate() degrees for the robot marker icon that points up at 0deg (existing marker convention). */
export function robotMarkerRotationDeg(yaw: number): number {
  return 90 - yaw * (180 / Math.PI);
}

/** CSS rotate() degrees for an arrow drawn pointing right (+x) at 0deg. Screen y is flipped. */
export function arrowRotationDeg(yaw: number): number {
  return -yaw * (180 / Math.PI);
}

/** Validates a pose for the Backend Direct Goal / Initial Pose contract; returns a Vietnamese reason or null. */
export function poseProblem(map: MapGeometry | null | undefined, pose: { x: number; y: number; yaw: number } | null | undefined): string | null {
  if (!map) return 'Ngôi nhà này chưa có bản đồ sẵn sàng sử dụng.';
  if (isRotatedMap(map)) return 'Bản đồ này bị xoay góc gốc nên chưa hỗ trợ chọn điểm.';
  if (!pose) return 'Chưa chọn vị trí trên bản đồ.';
  if (!Number.isFinite(pose.yaw) || Math.abs(pose.yaw) > Math.PI) return 'Hướng quay của robot không hợp lệ.';
  if (!isInsideMap(map, pose.x, pose.y)) return 'Vị trí nằm ngoài phạm vi bản đồ.';
  return null;
}
