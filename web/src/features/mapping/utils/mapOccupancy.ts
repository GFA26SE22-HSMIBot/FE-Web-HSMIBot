import { MapGeometry, worldToPixel, pixelToWorld } from '../mapGeometry';

export type PointOccupancyStatus = 'VALID_WHITE' | 'OBSTACLE_WALL' | 'UNKNOWN_OUTSIDE' | 'OUT_OF_BOUNDS' | 'TOO_CLOSE_TO_WALL';

/**
 * Robot costmap inflation radius (HSMIBot nav2_params.yaml). It is not below the collision-monitor stop-zone
 * circumradius (0.223 m): an endpoint closer to a mapped wall makes the final in-place turn trip the stop zone.
 */
export const SAFE_CLEARANCE_M = 0.225;

/** Float32 clearance: a cell exactly 4.5 px (0.225 m at 5 cm) from a wall is stored as 0.2249999. */
export function isSafeClearance(metres: number): boolean {
  return metres >= SAFE_CLEARANCE_M - 1e-6;
}

export interface PointValidationResult {
  valid: boolean;
  status: PointOccupancyStatus;
  message?: string;
}

export interface MapPixelBuffer {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

/**
 * Loads a raster map image from URL into an in-memory canvas and extracts pixel data.
 */
export async function loadMapImageData(imageUrl: string): Promise<MapPixelBuffer | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, w, h);
        resolve({
          data: imgData.data,
          width: imgData.width,
          height: imgData.height
        });
      } catch (err) {
        console.warn('loadMapImageData failed:', err);
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}

function pixelStatus(buffer: MapPixelBuffer, pxCol: number, pxRow: number): PointOccupancyStatus {
  if (pxCol < 0 || pxCol >= buffer.width || pxRow < 0 || pxRow >= buffer.height) {
    return 'OUT_OF_BOUNDS';
  }
  const idx = (pxRow * buffer.width + pxCol) * 4;
  const red = buffer.data[idx];
  const green = buffer.data[idx + 1];
  const blue = buffer.data[idx + 2];
  const alpha = buffer.data[idx + 3];

  // Transparent pixel is outside
  if (alpha < 128) return 'OUT_OF_BOUNDS';

  const brightness = (red + green + blue) / 3;

  // Black obstacle / wall: brightness < 100
  if (brightness < 100) return 'OBSTACLE_WALL';

  // White area (free space): brightness >= 235 (typically 254 in ROS SLAM)
  if (brightness >= 235) return 'VALID_WHITE';

  // Unknown gray area: typically 205 in ROS SLAM
  return 'UNKNOWN_OUTSIDE';
}

/**
 * Validates whether a metric (x, y) coordinate is located in the white free area of the map,
 * and NOT on top of black walls (obstacles) or outside the black border (unknown/unmapped area).
 */
export function validatePointInWhiteArea(
  geometry: MapGeometry,
  buffer: MapPixelBuffer | null,
  x: number,
  y: number,
  isVI = true
): PointValidationResult {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return {
      valid: false,
      status: 'OUT_OF_BOUNDS',
      message: isVI ? 'Tọa độ không hợp lệ.' : 'Invalid coordinate.'
    };
  }

  // If pixel buffer is not available, check map bounding box
  if (!buffer || buffer.width <= 0 || buffer.height <= 0) {
    const totalW = geometry.width * geometry.resolution;
    const totalH = geometry.height * geometry.resolution;
    const inBounds = x >= geometry.originX && x < geometry.originX + totalW &&
                     y >= geometry.originY && y < geometry.originY + totalH;
    return {
      valid: inBounds,
      status: inBounds ? 'VALID_WHITE' : 'OUT_OF_BOUNDS',
      message: inBounds ? undefined : (isVI ? 'Tọa độ nằm ngoài phạm vi bản đồ.' : 'Coordinates outside map.')
    };
  }

  const { col, row } = worldToPixel(geometry, x, y);
  const c = Math.floor(col);
  const r = Math.floor(row);

  if (c < 0 || c >= buffer.width || r < 0 || r >= buffer.height) {
    return {
      valid: false,
      status: 'OUT_OF_BOUNDS',
      message: isVI
        ? 'Vị trí nằm ngoài phạm vi bản đồ!'
        : 'Point is outside map boundaries!'
    };
  }

  const getPixelStatus = (pxCol: number, pxRow: number) => pixelStatus(buffer, pxCol, pxRow);

  const centerStatus = getPixelStatus(c, r);

  if (centerStatus === 'OBSTACLE_WALL') {
    return {
      valid: false,
      status: 'OBSTACLE_WALL',
      message: isVI
        ? 'Điểm không được đè lên viền đen (tường hoặc vật cản)!'
        : 'Waypoint cannot be placed on black walls or obstacles!'
    };
  }

  if (centerStatus === 'UNKNOWN_OUTSIDE' || centerStatus === 'OUT_OF_BOUNDS') {
    return {
      valid: false,
      status: 'UNKNOWN_OUTSIDE',
      message: isVI
        ? 'Điểm không được đặt ngoài viền đen (khu vực chưa quét hoặc ngoài bản đồ)!'
        : 'Waypoint cannot be placed outside walls (unmapped area)!'
    };
  }

  // Check 1-pixel neighboring borders: if touching wall directly, flag as touching obstacle
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const neighborStatus = getPixelStatus(c + dx, r + dy);
      if (neighborStatus === 'OBSTACLE_WALL') {
        return {
          valid: false,
          status: 'OBSTACLE_WALL',
          message: isVI
            ? 'Điểm quá sát hoặc chạm viền đen (tường/vật cản)! Vui lòng đặt hoàn toàn trong khu vực màu trắng.'
            : 'Waypoint is too close or touching black walls! Please place strictly inside the white area.'
        };
      }
    }
  }

  return {
    valid: true,
    status: 'VALID_WHITE'
  };
}

/**
 * Searches in a spiral from (startX, startY) to find the nearest valid white pixel.
 */
export function findNearestWhitePoint(
  geometry: MapGeometry,
  buffer: MapPixelBuffer | null,
  startX: number,
  startY: number,
  clearance: ClearanceField | null = null
): { x: number; y: number } {
  if (!buffer || buffer.width <= 0 || buffer.height <= 0) return { x: startX, y: startY };

  const centerPixel = worldToPixel(geometry, startX, startY);
  const startC = Math.floor(centerPixel.col);
  const startR = Math.floor(centerPixel.row);

  const initialCheck = validateEndpointPlacement(geometry, buffer, clearance, startX, startY);
  if (initialCheck.valid) return { x: startX, y: startY };

  // Spiral / BFS search outward up to radius 120 pixels
  const maxRadius = Math.min(120, Math.max(buffer.width, buffer.height));
  for (let rad = 1; rad <= maxRadius; rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.abs(dx) !== rad && Math.abs(dy) !== rad) continue;
        const curC = startC + dx;
        const curR = startR + dy;
        if (curC < 0 || curC >= buffer.width || curR < 0 || curR >= buffer.height) continue;

        const candidateWorld = pixelToWorld(geometry, curC + 0.5, curR + 0.5);
        const check = validateEndpointPlacement(geometry, buffer, clearance, candidateWorld.x, candidateWorld.y);
        if (check.valid) {
          return candidateWorld;
        }
      }
    }
  }

  return { x: startX, y: startY };
}

/** Per-pixel distance (metres) from a free pixel centre to the nearest wall, unknown or off-map pixel edge. */
export interface ClearanceField {
  metres: Float32Array;
  width: number;
  height: number;
}

const FAR = 1e20;

// Felzenszwalb & Huttenlocher exact 1-D squared Euclidean distance transform.
function squaredDistance1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/**
 * Unknown (grey) and off-map space count as obstacles: Nav2 never plans through them and a wall may lie there.
 * Non-free pixels get 0.
 */
export function computeClearanceField(geometry: MapGeometry, buffer: MapPixelBuffer): ClearanceField {
  const { width, height } = buffer;
  const metresPerPixel = geometry.resolution * (geometry.width / width);
  const grid = new Float64Array(width * height);
  for (let i = 0; i < width * height; i++) {
    grid[i] = pixelStatus(buffer, i % width, Math.floor(i / width)) === 'VALID_WHITE' ? FAR : 0;
  }
  const n = Math.max(width, height);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let c = 0; c < width; c++) {
    for (let r = 0; r < height; r++) f[r] = grid[r * width + c];
    squaredDistance1d(f, height, d, v, z);
    for (let r = 0; r < height; r++) grid[r * width + c] = d[r];
  }
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) f[c] = grid[r * width + c];
    squaredDistance1d(f, width, d, v, z);
    for (let c = 0; c < width; c++) grid[r * width + c] = d[c];
  }
  const metres = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    if (grid[i] === 0) continue;
    const c = i % width;
    const r = Math.floor(i / width);
    const toObstacle = Math.sqrt(grid[i]) - 0.5;
    const toEdge = Math.min(c + 0.5, width - c - 0.5, r + 0.5, height - r - 0.5);
    metres[i] = Math.min(toObstacle, toEdge) * metresPerPixel;
  }
  return { metres, width, height };
}

/** Clearance (metres) at a world point, or null when it is off the raster. */
export function clearanceAt(field: ClearanceField, geometry: MapGeometry, x: number, y: number): number | null {
  const { col, row } = worldToPixel(geometry, x, y);
  const c = Math.floor(col * (field.width / geometry.width));
  const r = Math.floor(row * (field.height / geometry.height));
  if (!Number.isFinite(c) || !Number.isFinite(r) || c < 0 || c >= field.width || r < 0 || r >= field.height) return null;
  return field.metres[r * field.width + c];
}

/**
 * White-area check plus, when a clearance field is given (safe-area mode on), at least SAFE_CLEARANCE_M from any
 * wall or unknown space. Without a field this is exactly validatePointInWhiteArea.
 */
export function validateEndpointPlacement(
  geometry: MapGeometry,
  buffer: MapPixelBuffer | null,
  clearance: ClearanceField | null,
  x: number,
  y: number,
  isVI = true
): PointValidationResult {
  const base = validatePointInWhiteArea(geometry, buffer, x, y, isVI);
  if (!base.valid || !clearance) return base;
  const metres = clearanceAt(clearance, geometry, x, y);
  if (metres === null || isSafeClearance(metres)) return base;
  return {
    valid: false,
    status: 'TOO_CLOSE_TO_WALL',
    message: isVI
      ? `Điểm chỉ cách tường/vùng chưa quét ${metres.toFixed(2)} m, cần ≥ ${SAFE_CLEARANCE_M} m (vùng an toàn). Robot có thể bị dừng khẩn cấp khi xoay tại đây.`
      : `Point is only ${metres.toFixed(2)} m from a wall/unmapped area; the safe area needs ≥ ${SAFE_CLEARANCE_M} m. The robot may emergency-stop while turning here.`
  };
}

/** RGBA overlay at raster resolution: safe free space green, free space too close to walls red, the rest clear. */
export function safeAreaOverlayPixels(field: ClearanceField): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(field.width * field.height * 4);
  for (let i = 0; i < field.metres.length; i++) {
    const metres = field.metres[i];
    if (metres <= 0) continue;
    const safe = isSafeClearance(metres);
    pixels.set(safe ? [16, 185, 129, 70] : [244, 63, 94, 115], i * 4);
  }
  return pixels;
}

/**
 * Safe-area check of a navigation goal ("Đi tới điểm"): a goal closer to a wall/unmapped space than SAFE_CLEARANCE_M
 * puts the wall inside the collision-monitor stop zone, the robot stops short and the Mission fails.
 */
export function goalClearanceProblem(field: ClearanceField | null | undefined, geometry: MapGeometry | null | undefined,
  pose: { x: number; y: number } | null | undefined, isVI: boolean): string | null {
  if (!field || !geometry || !pose) return null;
  const metres = clearanceAt(field, geometry, pose.x, pose.y);
  if (metres === null || isSafeClearance(metres)) return null;
  return isVI
    ? `Điểm đến chỉ cách tường/vùng chưa quét ${metres.toFixed(2)} m, cần ≥ ${SAFE_CLEARANCE_M} m (vùng an toàn). Robot sẽ bị dừng khẩn cấp trước khi tới nơi.`
    : `The goal is only ${metres.toFixed(2)} m from a wall/unmapped area; the safe area needs ≥ ${SAFE_CLEARANCE_M} m. The robot would emergency-stop before arriving.`;
}

export function safeAreaOverlayUrl(field: ClearanceField): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = field.width;
  canvas.height = field.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(new ImageData(safeAreaOverlayPixels(field), field.width, field.height), 0, 0);
  return canvas.toDataURL('image/png');
}
