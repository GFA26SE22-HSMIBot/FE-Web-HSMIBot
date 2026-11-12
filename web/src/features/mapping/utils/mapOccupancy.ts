import { MapGeometry, worldToPixel, pixelToWorld } from '../mapGeometry';

export type PointOccupancyStatus = 'VALID_WHITE' | 'OBSTACLE_WALL' | 'UNKNOWN_OUTSIDE' | 'OUT_OF_BOUNDS';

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

  const getPixelStatus = (pxCol: number, pxRow: number): PointOccupancyStatus => {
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
  };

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
  startY: number
): { x: number; y: number } {
  if (!buffer || buffer.width <= 0 || buffer.height <= 0) return { x: startX, y: startY };

  const centerPixel = worldToPixel(geometry, startX, startY);
  const startC = Math.floor(centerPixel.col);
  const startR = Math.floor(centerPixel.row);

  const initialCheck = validatePointInWhiteArea(geometry, buffer, startX, startY);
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
        const check = validatePointInWhiteArea(geometry, buffer, candidateWorld.x, candidateWorld.y);
        if (check.valid) {
          return candidateWorld;
        }
      }
    }
  }

  return { x: startX, y: startY };
}
