import {
  BlueprintDocumentV1,
  BlueprintDoor,
  BlueprintLabel,
  BlueprintPoint,
  BlueprintRoom,
  BlueprintSymbol,
  BlueprintWall,
} from '../../../services/mapBlueprintApi';
import { MapGeometry, pctToWorld, worldToPct } from '../mapGeometry';
import { MapPixelBuffer } from './mapOccupancy';

/**
 * Computes centroid of a closed polygon in 0..100% SLAM coordinates.
 */
export function polygonCentroid(points: BlueprintPoint[]): BlueprintPoint {
  if (!points.length) return { x: 50, y: 50 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

/**
 * Computes real physical area (m²) from 0..100% SLAM polygon coordinates using map pixel dimensions & resolution.
 */
export function computePolygonAreaM2(
  points: BlueprintPoint[],
  mapWidthPx: number,
  mapHeightPx: number,
  resolutionMPerPx: number
): number {
  if (points.length < 3 || mapWidthPx <= 0 || mapHeightPx <= 0 || resolutionMPerPx <= 0) return 0;
  const totalW = mapWidthPx * resolutionMPerPx;
  const totalH = mapHeightPx * resolutionMPerPx;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const ax = (a.x / 100) * totalW;
    const ay = (a.y / 100) * totalH;
    const bx = (b.x / 100) * totalW;
    const by = (b.y / 100) * totalH;
    sum += ax * by - bx * ay;
  }
  return Math.abs(sum) / 2;
}

/**
 * Computes metric length (m) between two 0..100% SLAM points.
 */
export function computeSegmentLengthM(
  a: BlueprintPoint,
  b: BlueprintPoint,
  mapWidthPx: number,
  mapHeightPx: number,
  resolutionMPerPx: number
): number {
  const dxM = ((b.x - a.x) / 100) * mapWidthPx * resolutionMPerPx;
  const dyM = ((b.y - a.y) / 100) * mapHeightPx * resolutionMPerPx;
  return Math.hypot(dxM, dyM);
}

/**
 * Converts a vector offset from physical metric/square aspect space back into 0..100% SLAM space.
 * Essential for keeping doors, rectangles and symbols undistorted on non-square maps (e.g. 73x103).
 */
export function metricDeltaToPct(
  dxM: number,
  dyM: number,
  mapWidthPx: number,
  mapHeightPx: number,
  resolutionMPerPx: number
): BlueprintPoint {
  const totalW = Math.max(0.01, mapWidthPx * resolutionMPerPx);
  const totalH = Math.max(0.01, mapHeightPx * resolutionMPerPx);
  return {
    x: (dxM / totalW) * 100,
    y: (dyM / totalH) * 100,
  };
}

/**
 * Builds a screen-aligned rectangle in 0..100% SLAM coordinates even when the canvas is rotated by mapRotationDeg.
 */
export function buildScreenAlignedRectPolygon(
  startPct: BlueprintPoint,
  endPct: BlueprintPoint,
  mapRotationDeg: number,
  geometry: MapGeometry
): BlueprintPoint[] {
  const rad = (mapRotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const totalW = Math.max(0.01, geometry.width * geometry.resolution);
  const totalH = Math.max(0.01, geometry.height * geometry.resolution);

  // Convert delta into physical square aspect (meters), with screen Y down.
  const dxPhys = ((endPct.x - startPct.x) / 100) * totalW;
  const dyPhys = ((endPct.y - startPct.y) / 100) * totalH;

  // Screen delta after CSS rotate(mapRotationDeg)
  const dxScreen = dxPhys * cos - dyPhys * sin;
  const dyScreen = dxPhys * sin + dyPhys * cos;

  // Inverse rotate corners back into SLAM physical space
  const toSlamPct = (sx: number, sy: number): BlueprintPoint => {
    const px = sx * cos + sy * sin;
    const py = -sx * sin + sy * cos;
    return {
      x: clampPct(startPct.x + (px / totalW) * 100),
      y: clampPct(startPct.y + (py / totalH) * 100),
    };
  };

  return [
    { x: clampPct(startPct.x), y: clampPct(startPct.y) },
    toSlamPct(dxScreen, 0),
    toSlamPct(dxScreen, dyScreen),
    toSlamPct(0, dyScreen),
  ];
}

/**
 * Locks an end point horizontally or vertically in rotated screen space when Shift is held.
 */
export function lockScreenAxisPoint(
  startPct: BlueprintPoint,
  endPct: BlueprintPoint,
  mapRotationDeg: number,
  geometry: MapGeometry
): BlueprintPoint {
  const rad = (mapRotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const totalW = Math.max(0.01, geometry.width * geometry.resolution);
  const totalH = Math.max(0.01, geometry.height * geometry.resolution);

  const dxPhys = ((endPct.x - startPct.x) / 100) * totalW;
  const dyPhys = ((endPct.y - startPct.y) / 100) * totalH;

  const dxScreen = dxPhys * cos - dyPhys * sin;
  const dyScreen = dxPhys * sin + dyPhys * cos;

  const lockedSx = Math.abs(dxScreen) >= Math.abs(dyScreen) ? dxScreen : 0;
  const lockedSy = Math.abs(dyScreen) > Math.abs(dxScreen) ? dyScreen : 0;

  const px = lockedSx * cos + lockedSy * sin;
  const py = -lockedSx * sin + lockedSy * cos;
  return {
    x: clampPct(startPct.x + (px / totalW) * 100),
    y: clampPct(startPct.y + (py / totalH) * 100),
  };
}

/**
 * Snaps a 0..100% SLAM point to existing blueprint vertices/wall endpoints first, then metric grid.
 */
export function snapBlueprintPoint(
  pt: BlueprintPoint,
  doc: BlueprintDocumentV1,
  geometry: MapGeometry,
  options: {
    snapEnabled: boolean;
    gridStepM: number;
    gridEnabled?: boolean;
    excludeId?: string;
    vertexSnapThresholdM?: number;
  }
): { point: BlueprintPoint; snappedTo: 'vertex' | 'grid' | null } {
  if (!options.snapEnabled) {
    return { point: { x: clampPct(pt.x), y: clampPct(pt.y) }, snappedTo: null };
  }

  const thresholdM = options.vertexSnapThresholdM ?? 0.12;
  const totalW = Math.max(0.01, geometry.width * geometry.resolution);
  const totalH = Math.max(0.01, geometry.height * geometry.resolution);

  let bestDistM = thresholdM;
  let bestPt: BlueprintPoint | null = null;

  const checkCandidate = (cand: BlueprintPoint) => {
    const distM = Math.hypot(((cand.x - pt.x) / 100) * totalW, ((cand.y - pt.y) / 100) * totalH);
    if (distM < bestDistM) {
      bestDistM = distM;
      bestPt = cand;
    }
  };

  for (const room of doc.rooms) {
    if (room.id === options.excludeId || room.visible === false) continue;
    for (const v of room.points) checkCandidate(v);
  }
  for (const wall of doc.walls) {
    if (wall.id === options.excludeId || wall.visible === false) continue;
    checkCandidate({ x: wall.x1, y: wall.y1 });
    checkCandidate({ x: wall.x2, y: wall.y2 });
  }

  if (bestPt) {
    return { point: bestPt, snappedTo: 'vertex' };
  }

  const shouldSnapGrid = options.gridEnabled ?? true;
  if (!shouldSnapGrid) {
    return { point: { x: clampPct(pt.x), y: clampPct(pt.y) }, snappedTo: null };
  }

  // Fallback to metric grid relative to ROS map world origin (1:1 metric snap)
  const step = Math.max(0.05, options.gridStepM || 0.1);
  const world = pctToWorld(geometry, pt.x, pt.y);
  const snappedX = Math.round(world.x / step) * step;
  const snappedY = Math.round(world.y / step) * step;
  const snappedPct = worldToPct(geometry, snappedX, snappedY);

  return {
    point: { x: clampPct(snappedPct.x), y: clampPct(snappedPct.y) },
    snappedTo: 'grid',
  };
}

/**
 * Estimates dominant wall orientation angle (degrees in [-45, 45]) from SLAM occupancy raster pixels
 * so clicking "Căn thẳng" aligns skewed robot scans horizontally/vertically.
 */
export function estimateDominantWallAngleDeg(buffer: MapPixelBuffer | null): number {
  if (!buffer || buffer.width < 5 || buffer.height < 5) return 0;

  // Histogram across 180 buckets (0.5 deg per bin over -45..45 deg)
  const bins = new Float64Array(180);
  const { data, width, height } = buffer;

  const brightnessAt = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return (data[i] + data[i + 1] + data[i + 2]) / 3;
  };

  const step = width * height > 200000 ? 2 : 1;
  for (let y = 1; y < height - 1; y += step) {
    for (let x = 1; x < width - 1; x += step) {
      const idx = (y * width + x) * 4;
      if (data[idx + 3] < 128) continue;
      // Sobel gradient around occupied wall transitions
      const gx =
        -brightnessAt(x - 1, y - 1) +
        brightnessAt(x + 1, y - 1) -
        2 * brightnessAt(x - 1, y) +
        2 * brightnessAt(x + 1, y) -
        brightnessAt(x - 1, y + 1) +
        brightnessAt(x + 1, y + 1);
      const gy =
        -brightnessAt(x - 1, y - 1) -
        2 * brightnessAt(x, y - 1) -
        brightnessAt(x + 1, y - 1) +
        brightnessAt(x - 1, y + 1) +
        2 * brightnessAt(x, y + 1) +
        brightnessAt(x + 1, y + 1);
      const mag = Math.hypot(gx, gy);
      if (mag < 120) continue;

      let deg = (Math.atan2(gy, gx) * 180) / Math.PI;
      // Fold to [-45, 45] since architectural walls are mod 90 deg
      while (deg > 45) deg -= 90;
      while (deg <= -45) deg += 90;
      const bin = Math.max(0, Math.min(179, Math.floor(((deg + 45) / 90) * 180)));
      bins[bin] += mag;
    }
  }

  let bestBin = 90;
  let bestVal = -1;
  for (let i = 0; i < bins.length; i++) {
    // Smooth with immediate neighbors
    const smoothed = bins[i] + (bins[i - 1] ?? 0) * 0.5 + (bins[i + 1] ?? 0) * 0.5;
    if (smoothed > bestVal) {
      bestVal = smoothed;
      bestBin = i;
    }
  }

  const dominantWallTilt = -45 + (bestBin + 0.5) * 0.5;
  // Counter-rotate to align dominant walls horizontally/vertically
  const alignDeg = Number((-dominantWallTilt).toFixed(1));
  return Object.is(alignDeg, -0) ? 0 : alignDeg;
}

/**
 * Ray-casting point-in-polygon hit test.
 */
export function isPointInPolygon(pt: BlueprintPoint, polygon: BlueprintPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Distance from point P to line segment AB in normalized units.
 */
export function distanceToSegment(p: BlueprintPoint, a: BlueprintPoint, b: BlueprintPoint): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq));
  return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy));
}

export type SelectedObjectRef =
  | { type: 'room'; id: string }
  | { type: 'wall'; id: string }
  | { type: 'door'; id: string }
  | { type: 'label'; id: string }
  | { type: 'symbol'; id: string };

export function translateRoom(room: BlueprintRoom, dx: number, dy: number): BlueprintRoom {
  return {
    ...room,
    points: room.points.map((p) => ({ x: clampPct(p.x + dx), y: clampPct(p.y + dy) })),
  };
}

export function translateWall(wall: BlueprintWall, dx: number, dy: number): BlueprintWall {
  return {
    ...wall,
    x1: clampPct(wall.x1 + dx),
    y1: clampPct(wall.y1 + dy),
    x2: clampPct(wall.x2 + dx),
    y2: clampPct(wall.y2 + dy),
  };
}

export function translateDoor(door: BlueprintDoor, dx: number, dy: number): BlueprintDoor {
  return { ...door, x: clampPct(door.x + dx), y: clampPct(door.y + dy) };
}

export function translateLabel(label: BlueprintLabel, dx: number, dy: number): BlueprintLabel {
  return { ...label, x: clampPct(label.x + dx), y: clampPct(label.y + dy) };
}

export function translateSymbol(sym: BlueprintSymbol, dx: number, dy: number): BlueprintSymbol {
  return { ...sym, x: clampPct(sym.x + dx), y: clampPct(sym.y + dy) };
}

export function clampPct(v: number): number {
  return Math.max(0, Math.min(100, Number(v.toFixed(3))));
}

export function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return Number(d.toFixed(1));
}

/**
 * Returns physical width/height (m) and centroid (% SLAM) for a room polygon.
 */
export function getRoomRectMetrics(
  room: BlueprintRoom,
  geometry: MapGeometry
): { widthM: number; heightM: number; centerX: number; centerY: number } {
  const pts = room.points;
  const center = polygonCentroid(pts);
  if (pts.length === 4) {
    const widthM = computeSegmentLengthM(pts[0], pts[1], geometry.width, geometry.height, geometry.resolution);
    const heightM = computeSegmentLengthM(pts[1], pts[2], geometry.width, geometry.height, geometry.resolution);
    return {
      widthM: Number(widthM.toFixed(2)),
      heightM: Number(heightM.toFixed(2)),
      centerX: Number(center.x.toFixed(2)),
      centerY: Number(center.y.toFixed(2)),
    };
  }
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const totalW = Math.max(0.01, geometry.width * geometry.resolution);
  const totalH = Math.max(0.01, geometry.height * geometry.resolution);
  const widthM = ((Math.max(...xs) - Math.min(...xs)) / 100) * totalW;
  const heightM = ((Math.max(...ys) - Math.min(...ys)) / 100) * totalH;
  return {
    widthM: Number(widthM.toFixed(2)),
    heightM: Number(heightM.toFixed(2)),
    centerX: Number(center.x.toFixed(2)),
    centerY: Number(center.y.toFixed(2)),
  };
}

/**
 * Rebuilds a 4-point rectangle centered on its existing centroid using screen-aligned width & height (m).
 */
export function resizeRoomRectangle(
  room: BlueprintRoom,
  nextWidthM: number,
  nextHeightM: number,
  mapRotationDeg: number,
  geometry: MapGeometry
): BlueprintPoint[] {
  const w = Math.max(0.2, nextWidthM);
  const h = Math.max(0.2, nextHeightM);
  const center = polygonCentroid(room.points);
  const totalW = Math.max(0.01, geometry.width * geometry.resolution);
  const totalH = Math.max(0.01, geometry.height * geometry.resolution);

  const rad = (mapRotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const cxPhys = (center.x / 100) * totalW;
  const cyPhys = (center.y / 100) * totalH;
  const halfW = w / 2;
  const halfH = h / 2;

  const localOffsets = [
    [-halfW, -halfH],
    [halfW, -halfH],
    [halfW, halfH],
    [-halfW, halfH],
  ] as const;

  return localOffsets.map(([sx, sy]) => {
    const px = sx * cos + sy * sin;
    const py = -sx * sin + sy * cos;
    return {
      x: clampPct(((cxPhys + px) / totalW) * 100),
      y: clampPct(((cyPhys + py) / totalH) * 100),
    };
  });
}

/**
 * Translates a single edge (two adjacent vertices) perpendicular to itself so a rectangular room stretches smoothly.
 */
export function moveRoomEdge(
  points: BlueprintPoint[],
  edgeIdx: number,
  targetPt: BlueprintPoint,
  geometry: MapGeometry
): BlueprintPoint[] {
  if (points.length !== 4) return points;
  const totalW = Math.max(0.01, geometry.width * geometry.resolution);
  const totalH = Math.max(0.01, geometry.height * geometry.resolution);
  const toM = (p: BlueprintPoint) => ({ x: (p.x / 100) * totalW, y: (p.y / 100) * totalH });

  const i0 = ((edgeIdx % 4) + 4) % 4;
  const i1 = (i0 + 1) % 4;
  const opp0 = toM(points[(i0 + 2) % 4]);
  const opp1 = toM(points[(i0 + 3) % 4]);
  const p0 = toM(points[i0]);
  const p1 = toM(points[i1]);

  const ex = p1.x - p0.x;
  const ey = p1.y - p0.y;
  const elen = Math.hypot(ex, ey);
  if (elen < 1e-6) return points;

  const nx = -ey / elen;
  const ny = ex / elen;

  const mx = (p0.x + p1.x) / 2;
  const my = (p0.y + p1.y) / 2;
  const omx = (opp0.x + opp1.x) / 2;
  const omy = (opp0.y + opp1.y) / 2;

  const curSep = (mx - omx) * nx + (my - omy) * ny;
  const dirSign = curSep >= 0 ? 1 : -1;
  const targetM = toM(targetPt);
  const rawSep = ((targetM.x - omx) * nx + (targetM.y - omy) * ny) * dirSign;
  const clampedSep = Math.max(0.2, rawSep);
  const deltaN = clampedSep * dirSign - curSep;

  const dxM = nx * deltaN;
  const dyM = ny * deltaN;
  const dxPct = (dxM / totalW) * 100;
  const dyPct = (dyM / totalH) * 100;

  return points.map((p, idx) =>
    idx === i0 || idx === i1
      ? { x: clampPct(p.x + dxPct), y: clampPct(p.y + dyPct) }
      : p
  );
}

/**
 * Cleans exterior black LiDAR obstacle artifacts (floating outside the building walls in unknown space),
 * squares off the 1:1 outer perimeter into closed 90-degree rectangular walls, straightens orthogonal
 * internal partition walls, and dims interior non-structural black obstacle blobs by `interiorObstacleOpacity`.
 */
export interface SlamWallSegment {
  id: string;
  orientation: 'h' | 'v';
  x1Px: number;
  y1Px: number;
  x2Px: number;
  y2Px: number;
  x1Pct: number;
  y1Pct: number;
  x2Pct: number;
  y2Pct: number;
  lengthPx: number;
  isSpur: boolean;
}

/**
 * Cleans exterior black LiDAR obstacle artifacts (floating outside the building walls in unknown space),
 * squares off the 1:1 outer perimeter into closed 90-degree rectangular walls, straightens orthogonal
 * internal partition walls, dims interior non-structural black obstacle blobs by `interiorObstacleOpacity`,
 * and optionally strips protruding dead-end LiDAR spurs (`spurTrimPx`) or user-clicked wall segments (`hiddenWallIds`).
 */
export function cleanAndStraightenSlamRaster(
  buffer: MapPixelBuffer | null,
  options?: {
    interiorObstacleOpacity?: number;
    hiddenWallIds?: readonly string[];
    spurTrimPx?: number;
    erasedPixels?: readonly string[];
  }
): {
  dataUrl: string;
  cleanedBuffer: MapPixelBuffer | null;
  wallSegments: SlamWallSegment[];
  trimmedSpurCount: number;
} {
  if (!buffer || buffer.width < 4 || buffer.height < 4) {
    return { dataUrl: '', cleanedBuffer: null, wallSegments: [], trimmedSpurCount: 0 };
  }

  const interiorObstacleOpacity = Math.max(0, Math.min(100, options?.interiorObstacleOpacity ?? 20));
  const obsAlpha = interiorObstacleOpacity / 100;
  const hiddenWallSet = new Set(
    (options?.hiddenWallIds ?? []).filter((id): id is string => typeof id === 'string' && id.length > 0)
  );
  const spurTrimPx = Math.max(0, Math.min(12, Math.round(options?.spurTrimPx ?? 0)));
  const totalPixels = buffer.width * buffer.height;
  const erasedMask = new Uint8Array(totalPixels);
  let erasedCount = 0;
  for (const key of options?.erasedPixels ?? []) {
    if (typeof key !== 'string') continue;
    const parts = key.split(',');
    if (parts.length !== 2) continue;
    const ex = Number.parseInt(parts[0], 10);
    const ey = Number.parseInt(parts[1], 10);
    if (Number.isInteger(ex) && Number.isInteger(ey) && ex >= 0 && ex < buffer.width && ey >= 0 && ey < buffer.height) {
      const idx = ey * buffer.width + ex;
      if (!erasedMask[idx]) {
        erasedMask[idx] = 1;
        erasedCount++;
      }
    }
  }

  const { data, width, height } = buffer;
  const total = width * height;
  const rawFree = new Uint8Array(total);
  const rawOcc = new Uint8Array(total);
  let rawFreeCount = 0;

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (data[p + 3] < 128) continue;
    const lum = (data[p] + data[p + 1] + data[p + 2]) / 3;
    if (lum >= 225) {
      rawFree[i] = 1;
      rawFreeCount++;
    } else if (lum <= 105) {
      rawOcc[i] = 1;
    }
  }

  const interiorFree = new Uint8Array(total);
  if (rawFreeCount >= 4) {
    // Extract connected components of free floor space (4-connected) to ignore exterior ray leaks/specks
    const compId = new Int32Array(total);
    compId.fill(-1);
    const compSizes: number[] = [];
    const queue = new Int32Array(total);
    let largestComp = 0;

    for (let start = 0; start < total; start++) {
      if (!rawFree[start] || compId[start] !== -1) continue;
      const cid = compSizes.length;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      compId[start] = cid;
      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % width;
        const cy = (cur - cx) / width;
        if (cx > 0) {
          const n = cur - 1;
          if (rawFree[n] && compId[n] === -1) {
            compId[n] = cid;
            queue[tail++] = n;
          }
        }
        if (cx + 1 < width) {
          const n = cur + 1;
          if (rawFree[n] && compId[n] === -1) {
            compId[n] = cid;
            queue[tail++] = n;
          }
        }
        if (cy > 0) {
          const n = cur - width;
          if (rawFree[n] && compId[n] === -1) {
            compId[n] = cid;
            queue[tail++] = n;
          }
        }
        if (cy + 1 < height) {
          const n = cur + width;
          if (rawFree[n] && compId[n] === -1) {
            compId[n] = cid;
            queue[tail++] = n;
          }
        }
      }
      compSizes.push(tail);
      if (tail > largestComp) largestComp = tail;
    }

    const minKeepSize = Math.max(8, Math.floor(largestComp * 0.04));
    for (let i = 0; i < total; i++) {
      const cid = compId[i];
      if (cid !== -1 && compSizes[cid] >= minKeepSize) {
        interiorFree[i] = 1;
      }
    }

    // Fill 1px unknown holes inside interior floor (never overwrite occupied pixels)
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (interiorFree[i] || rawOcc[i]) continue;
        const n4 =
          interiorFree[i - 1] + interiorFree[i + 1] + interiorFree[i - width] + interiorFree[i + width];
        if (n4 >= 3) interiorFree[i] = 1;
      }
    }
  }

  // Filter occupied pixels: keep walls/obstacles bordering interiorFree (depth 1 & 2 into occ only).
  // Any black LiDAR blob floating beyond a gray unknown gap outside the walls is stripped out.
  const wall = new Uint8Array(total);
  if (rawFreeCount >= 4) {
    const layer1 = new Uint8Array(total);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!rawOcc[i]) continue;
        let touchesFree = false;
        for (let dy = -1; dy <= 1 && !touchesFree; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            if (interiorFree[ny * width + nx]) {
              touchesFree = true;
              break;
            }
          }
        }
        if (touchesFree) layer1[i] = 1;
      }
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!rawOcc[i]) continue;
        if (layer1[i]) {
          wall[i] = 1;
          continue;
        }
        if (
          (x > 0 && layer1[i - 1]) ||
          (x + 1 < width && layer1[i + 1]) ||
          (y > 0 && layer1[i - width]) ||
          (y + 1 < height && layer1[i + width])
        ) {
          wall[i] = 1;
        }
      }
    }
  } else {
    for (let i = 0; i < total; i++) wall[i] = rawOcc[i];
  }

  // Remove isolated 1-pixel speckles
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (!wall[i]) continue;
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (wall[(y + dy) * width + (x + dx)]) neighbors++;
        }
      }
      if (neighbors === 0) wall[i] = 0;
    }
  }

  // Pass 1: Close 1px orthogonal pinholes inside straight wall runs
  const bridged = new Uint8Array(wall);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (wall[i]) continue;
      const horizBridge =
        wall[i - 1] && wall[i + 1] && (interiorFree[i - width] || interiorFree[i + width]);
      const vertBridge =
        wall[i - width] && wall[i + width] && (interiorFree[i - 1] || interiorFree[i + 1]);
      if (horizBridge || vertBridge) {
        bridged[i] = 1;
      }
    }
  }
  wall.set(bridged);

  // Pass 2: Prune 1px single-pixel teeth sticking orthogonally out of straight walls (2 iterations)
  for (let iter = 0; iter < 2; iter++) {
    const pruned = new Uint8Array(wall);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (!wall[i]) continue;
        const l = wall[i - 1];
        const r = wall[i + 1];
        const u = wall[i - width];
        const d = wall[i + width];
        const topTooth = !l && !r && !u && d && (wall[i + width - 1] || wall[i + width + 1]);
        const botTooth = !l && !r && u && !d && (wall[i - width - 1] || wall[i - width + 1]);
        const leftTooth = !u && !d && !l && r && (wall[i - width + 1] || wall[i + width + 1]);
        const rightTooth = !u && !d && l && !r && (wall[i - width - 1] || wall[i + width - 1]);
        if (topTooth || botTooth || leftTooth || rightTooth) {
          pruned[i] = 0;
        }
      }
    }
    wall.set(pruned);
  }

  // Pass 3: Snap 1px staggered wobbles back onto straight horizontal/vertical wall lines
  if (width >= 6 && height >= 6) {
    const snapped = new Uint8Array(wall);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 2; x < width - 2; x++) {
        const i = y * width + x;
        if (wall[i] || !wall[i - 1] || !wall[i + 1]) continue;
        if (wall[i + width] && !wall[i + width - 1] && !wall[i + width + 1]) {
          snapped[i] = 1;
          snapped[i + width] = 0;
        } else if (wall[i - width] && !wall[i - width - 1] && !wall[i - width + 1]) {
          snapped[i] = 1;
          snapped[i - width] = 0;
        }
      }
    }
    for (let y = 2; y < height - 2; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (snapped[i] || !snapped[i - width] || !snapped[i + width]) continue;
        if (snapped[i + 1] && !snapped[i - width + 1] && !snapped[i + width + 1]) {
          snapped[i] = 1;
          snapped[i + 1] = 0;
        } else if (snapped[i - 1] && !snapped[i - width - 1] && !snapped[i + width - 1]) {
          snapped[i] = 1;
          snapped[i - 1] = 0;
        }
      }
    }
    wall.set(snapped);
  }

  // 1. Extract Horizontal Wall Runs (length >= 3)
  const hRuns: { y: number; x0: number; x1: number }[] = [];
  for (let y = 0; y < height; y++) {
    let x = 0;
    while (x < width) {
      if (!wall[y * width + x]) {
        x++;
        continue;
      }
      const x0 = x;
      while (x < width && wall[y * width + x]) x++;
      if (x - x0 >= 3) {
        hRuns.push({ y, x0, x1: x - 1 });
      }
    }
  }

  // Group overlapping horizontal runs into continuous horizontal wall segments
  const hVisited = new Uint8Array(hRuns.length);
  const hClusters: { minX: number; maxX: number; avgY: number; spanX: number; spanY: number }[] = [];
  for (let i = 0; i < hRuns.length; i++) {
    if (hVisited[i]) continue;
    const cluster: { y: number; x0: number; x1: number }[] = [];
    const q: number[] = [i];
    hVisited[i] = 1;
    while (q.length > 0) {
      const idx = q.pop()!;
      const cur = hRuns[idx];
      cluster.push(cur);
      for (let j = 0; j < hRuns.length; j++) {
        if (hVisited[j]) continue;
        const other = hRuns[j];
        if (Math.abs(cur.y - other.y) <= 2) {
          const overlap = Math.min(cur.x1, other.x1) - Math.max(cur.x0, other.x0) + 1;
          if (overlap >= 2) {
            hVisited[j] = 1;
            q.push(j);
          }
        }
      }
    }
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let sumY = 0;
    let totalPx = 0;
    for (const r of cluster) {
      if (r.x0 < minX) minX = r.x0;
      if (r.x1 > maxX) maxX = r.x1;
      if (r.y < minY) minY = r.y;
      if (r.y > maxY) maxY = r.y;
      const len = r.x1 - r.x0 + 1;
      sumY += r.y * len;
      totalPx += len;
    }
    const avgY = Math.round(sumY / totalPx);
    const spanX = maxX - minX + 1;
    const spanY = maxY - minY + 1;
    if (spanX >= 3 && spanX >= spanY + 1) {
      hClusters.push({ minX, maxX, avgY, spanX, spanY });
    }
  }

  // 2. Extract Vertical Wall Runs (length >= 3)
  const vRuns: { x: number; y0: number; y1: number }[] = [];
  for (let x = 0; x < width; x++) {
    let y = 0;
    while (y < height) {
      if (!wall[y * width + x]) {
        y++;
        continue;
      }
      const y0 = y;
      while (y < height && wall[y * width + x]) y++;
      if (y - y0 >= 3) {
        vRuns.push({ x, y0, y1: y - 1 });
      }
    }
  }

  // Group overlapping vertical runs into continuous vertical wall segments
  const vVisited = new Uint8Array(vRuns.length);
  const vClusters: { avgX: number; minY: number; maxY: number; spanX: number; spanY: number }[] = [];
  for (let i = 0; i < vRuns.length; i++) {
    if (vVisited[i]) continue;
    const cluster: { x: number; y0: number; y1: number }[] = [];
    const q: number[] = [i];
    vVisited[i] = 1;
    while (q.length > 0) {
      const idx = q.pop()!;
      const cur = vRuns[idx];
      cluster.push(cur);
      for (let j = 0; j < vRuns.length; j++) {
        if (vVisited[j]) continue;
        const other = vRuns[j];
        if (Math.abs(cur.x - other.x) <= 2) {
          const overlap = Math.min(cur.y1, other.y1) - Math.max(cur.y0, other.y0) + 1;
          if (overlap >= 2) {
            vVisited[j] = 1;
            q.push(j);
          }
        }
      }
    }
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let sumX = 0;
    let totalPx = 0;
    for (const r of cluster) {
      if (r.x < minX) minX = r.x;
      if (r.x > maxX) maxX = r.x;
      if (r.y0 < minY) minY = r.y0;
      if (r.y1 > maxY) maxY = r.y1;
      const len = r.y1 - r.y0 + 1;
      sumX += r.x * len;
      totalPx += len;
    }
    const avgX = Math.round(sumX / totalPx);
    const spanX = maxX - minX + 1;
    const spanY = maxY - minY + 1;
    if (spanY >= 3 && spanY >= spanX + 1) {
      vClusters.push({ avgX, minY, maxY, spanX, spanY });
    }
  }

  // 2b. Collinear wall alignment: eliminate 1-2px LiDAR step-offs/jogs along straight perimeter/partition walls
  // while keeping genuine >= 3px alcoves and >= 2px doorways untouched.
  interface AxisCluster {
    pos: number;
    start: number;
    end: number;
    thickness: number;
  }
  const alignCollinear = (
    items: AxisCluster[]
  ): { aligned: AxisCluster[]; bridges: { posMin: number; posMax: number; atStart: number; atEnd: number }[] } => {
    const visited = new Uint8Array(items.length);
    const aligned: AxisCluster[] = [];
    const bridges: { posMin: number; posMax: number; atStart: number; atEnd: number }[] = [];

    for (let i = 0; i < items.length; i++) {
      if (visited[i]) continue;
      const group: AxisCluster[] = [];
      const q = [i];
      visited[i] = 1;
      while (q.length > 0) {
        const cur = items[q.pop()!];
        group.push(cur);
        for (let j = 0; j < items.length; j++) {
          if (visited[j]) continue;
          const other = items[j];
          const posDiff = Math.abs(cur.pos - other.pos);
          const axisGap = Math.max(0, Math.max(cur.start, other.start) - Math.min(cur.end, other.end));
          if (posDiff <= 2 && axisGap <= 3) {
            visited[j] = 1;
            q.push(j);
          }
        }
      }

      if (group.length === 1) {
        aligned.push(group[0]);
        continue;
      }

      let weightedPos = 0;
      let totalLen = 0;
      let minPos = Infinity;
      let maxPos = -Infinity;
      for (const g of group) {
        const len = Math.max(1, g.end - g.start + 1);
        weightedPos += g.pos * len;
        totalLen += len;
        if (g.pos < minPos) minPos = g.pos;
        if (g.pos > maxPos) maxPos = g.pos;
      }
      const dominantPos = Math.round(weightedPos / totalLen);
      const sorted = [...group].sort((a, b) => a.start - b.start);

      let cur: AxisCluster = { ...sorted[0], pos: dominantPos };
      for (let k = 1; k < sorted.length; k++) {
        const next = sorted[k];
        if (next.start <= cur.end + 1) {
          if (minPos < maxPos) {
            bridges.push({
              posMin: minPos,
              posMax: maxPos,
              atStart: Math.min(cur.end, next.start) - 2,
              atEnd: Math.max(cur.end, next.start) + 2,
            });
          }
          cur.end = Math.max(cur.end, next.end);
          cur.thickness = Math.max(cur.thickness, next.thickness);
        } else {
          aligned.push(cur);
          cur = { ...next, pos: dominantPos };
        }
      }
      aligned.push(cur);
    }

    return { aligned, bridges };
  };

  const hResult = alignCollinear(
    hClusters.map((c) => ({ pos: c.avgY, start: c.minX, end: c.maxX, thickness: c.spanY }))
  );
  hClusters.length = 0;
  for (const c of hResult.aligned) {
    hClusters.push({ avgY: c.pos, minX: c.start, maxX: c.end, spanX: c.end - c.start + 1, spanY: c.thickness });
  }
  const filteredV = vClusters.filter(
    (v) =>
      !(
        v.maxY - v.minY + 1 <= 3 &&
        hResult.bridges.some(
          (b) => v.minY >= b.posMin - 1 && v.maxY <= b.posMax + 1 && v.avgX >= b.atStart && v.avgX <= b.atEnd
        )
      )
  );
  vClusters.length = 0;
  for (const v of filteredV) vClusters.push(v);

  const vResult = alignCollinear(
    vClusters.map((c) => ({ pos: c.avgX, start: c.minY, end: c.maxY, thickness: c.spanX }))
  );
  vClusters.length = 0;
  for (const c of vResult.aligned) {
    vClusters.push({ avgX: c.pos, minY: c.start, maxY: c.end, spanX: c.thickness, spanY: c.end - c.start + 1 });
  }
  const filteredH = hClusters.filter(
    (h) =>
      !(
        h.maxX - h.minX + 1 <= 3 &&
        vResult.bridges.some(
          (b) => h.minX >= b.posMin - 1 && h.maxX <= b.posMax + 1 && h.avgY >= b.atStart && h.avgY <= b.atEnd
        )
      )
  );
  hClusters.length = 0;
  for (const h of filteredH) hClusters.push(h);

  // 3. Snap corners: where horizontal and vertical wall segments meet within 3px, bridge to exact 90-degree corner
  for (const hSeg of hClusters) {
    for (const vSeg of vClusters) {
      if (Math.abs(hSeg.minX - vSeg.avgX) <= 3 && hSeg.avgY >= vSeg.minY - 2 && hSeg.avgY <= vSeg.maxY + 2) {
        hSeg.minX = vSeg.avgX;
        if (hSeg.avgY < vSeg.minY) vSeg.minY = hSeg.avgY;
        if (hSeg.avgY > vSeg.maxY) vSeg.maxY = hSeg.avgY;
      }
      if (Math.abs(hSeg.maxX - vSeg.avgX) <= 3 && hSeg.avgY >= vSeg.minY - 2 && hSeg.avgY <= vSeg.maxY + 2) {
        hSeg.maxX = vSeg.avgX;
        if (hSeg.avgY < vSeg.minY) vSeg.minY = hSeg.avgY;
        if (hSeg.avgY > vSeg.maxY) vSeg.maxY = hSeg.avgY;
      }
    }
  }

  // 3b. Auto-trim tiny 1-2px dead-end ears protruding past 90-degree L-corners
  for (const hSeg of hClusters) {
    for (const vSeg of vClusters) {
      if (hSeg.minX === vSeg.avgX || hSeg.maxX === vSeg.avgX) {
        if (vSeg.minY < hSeg.avgY && hSeg.avgY - vSeg.minY <= 2) {
          const hasHAbove = hClusters.some(
            (other) =>
              other !== hSeg &&
              other.avgY < hSeg.avgY &&
              vSeg.avgX >= other.minX - 2 &&
              vSeg.avgX <= other.maxX + 2
          );
          if (!hasHAbove) vSeg.minY = hSeg.avgY;
        }
        if (vSeg.maxY > hSeg.avgY && vSeg.maxY - hSeg.avgY <= 2) {
          const hasHBelow = hClusters.some(
            (other) =>
              other !== hSeg &&
              other.avgY > hSeg.avgY &&
              vSeg.avgX >= other.minX - 2 &&
              vSeg.avgX <= other.maxX + 2
          );
          if (!hasHBelow) vSeg.maxY = hSeg.avgY;
        }
      }
      if (vSeg.minY === hSeg.avgY || vSeg.maxY === hSeg.avgY) {
        if (hSeg.minX < vSeg.avgX && vSeg.avgX - hSeg.minX <= 2) {
          const hasVLeft = vClusters.some(
            (other) =>
              other !== vSeg &&
              other.avgX < vSeg.avgX &&
              hSeg.avgY >= other.minY - 2 &&
              hSeg.avgY <= other.maxY + 2
          );
          if (!hasVLeft) hSeg.minX = vSeg.avgX;
        }
        if (hSeg.maxX > vSeg.avgX && hSeg.maxX - vSeg.avgX <= 2) {
          const hasVRight = vClusters.some(
            (other) =>
              other !== vSeg &&
              other.avgX > vSeg.avgX &&
              hSeg.avgY >= other.minY - 2 &&
              hSeg.avgY <= other.maxY + 2
          );
          if (!hasVRight) hSeg.maxX = vSeg.avgX;
        }
      }
    }
  }

  // 4. Split walls at T-junctions / crossings into atomic clickable segments, filter hidden/spurs, then render
  const wallThick = width >= 48 && height >= 48 ? 2 : 1;

  interface AtomicSegment {
    id: string;
    orientation: 'h' | 'v';
    x1Px: number;
    y1Px: number;
    x2Px: number;
    y2Px: number;
    lengthPx: number;
    isSpur: boolean;
  }

  const rawSegments: AtomicSegment[] = [];

  for (const hSeg of hClusters) {
    const splitSet = new Set<number>([hSeg.minX, hSeg.maxX]);
    for (const vSeg of vClusters) {
      if (
        vSeg.avgX > hSeg.minX + 1 &&
        vSeg.avgX < hSeg.maxX - (wallThick - 1) &&
        hSeg.avgY >= vSeg.minY - 2 &&
        hSeg.avgY <= vSeg.maxY + 2
      ) {
        splitSet.add(vSeg.avgX);
      }
    }
    const pts = Array.from(splitSet).sort((a, b) => a - b);
    for (let k = 0; k < pts.length - 1; k++) {
      const x1 = pts[k];
      const x2 = pts[k + 1];
      if (x2 <= x1) continue;
      rawSegments.push({
        id: `h:${hSeg.avgY}:${x1}-${x2}`,
        orientation: 'h',
        x1Px: x1,
        y1Px: hSeg.avgY,
        x2Px: x2,
        y2Px: hSeg.avgY,
        lengthPx: x2 - x1 + 1,
        isSpur: false,
      });
    }
  }

  for (const vSeg of vClusters) {
    const splitSet = new Set<number>([vSeg.minY, vSeg.maxY]);
    for (const hSeg of hClusters) {
      if (
        hSeg.avgY > vSeg.minY + 1 &&
        hSeg.avgY < vSeg.maxY - (wallThick - 1) &&
        vSeg.avgX >= hSeg.minX - 2 &&
        vSeg.avgX <= hSeg.maxX + 2
      ) {
        splitSet.add(hSeg.avgY);
      }
    }
    const pts = Array.from(splitSet).sort((a, b) => a - b);
    for (let k = 0; k < pts.length - 1; k++) {
      const y1 = pts[k];
      const y2 = pts[k + 1];
      if (y2 <= y1) continue;
      rawSegments.push({
        id: `v:${vSeg.avgX}:${y1}-${y2}`,
        orientation: 'v',
        x1Px: vSeg.avgX,
        y1Px: y1,
        x2Px: vSeg.avgX,
        y2Px: y2,
        lengthPx: y2 - y1 + 1,
        isSpur: false,
      });
    }
  }

  const endpointHasNeighbor = (px: number, py: number, selfId: string, list: readonly AtomicSegment[]): boolean => {
    for (const other of list) {
      if (other.id === selfId) continue;
      if (
        px >= other.x1Px - 2 &&
        px <= other.x2Px + 2 &&
        py >= other.y1Px - 2 &&
        py <= other.y2Px + 2
      ) {
        return true;
      }
    }
    return false;
  };

  const flagSpurs = (list: AtomicSegment[]): AtomicSegment[] =>
    list.map((seg) => {
      const c1 = endpointHasNeighbor(seg.x1Px, seg.y1Px, seg.id, list);
      const c2 = endpointHasNeighbor(seg.x2Px, seg.y2Px, seg.id, list);
      return { ...seg, isSpur: !c1 || !c2 };
    });

  // Track all pre-filter straightened wall pixels so erased segments never fall back to obstacle noise
  const allStraightWall = new Uint8Array(total);
  const paintSegment = (mask: Uint8Array, seg: AtomicSegment) => {
    if (seg.orientation === 'h') {
      const xEnd = Math.min(width - 1, seg.x2Px + wallThick - 1);
      for (let x = seg.x1Px; x <= xEnd; x++) {
        for (let t = 0; t < wallThick; t++) {
          const y = seg.y1Px + t;
          if (y >= 0 && y < height) mask[y * width + x] = 1;
        }
      }
    } else {
      const yEnd = Math.min(height - 1, seg.y2Px + wallThick - 1);
      for (let y = seg.y1Px; y <= yEnd; y++) {
        for (let t = 0; t < wallThick; t++) {
          const x = seg.x1Px + t;
          if (x >= 0 && x < width) mask[y * width + x] = 1;
        }
      }
    }
  };
  for (const seg of rawSegments) paintSegment(allStraightWall, seg);

  let activeSegments = flagSpurs(rawSegments.filter((seg) => !hiddenWallSet.has(seg.id)));
  let trimmedSpurCount = 0;
  if (spurTrimPx > 0) {
    for (let pass = 0; pass < 4; pass++) {
      const next: AtomicSegment[] = [];
      let removedInPass = 0;
      for (const seg of activeSegments) {
        if (seg.isSpur && seg.lengthPx <= spurTrimPx) {
          removedInPass++;
        } else {
          next.push(seg);
        }
      }
      trimmedSpurCount += removedInPass;
      activeSegments = flagSpurs(next);
      if (removedInPass === 0) break;
    }
  }

  const wallSegments: SlamWallSegment[] = activeSegments.map((seg) => {
    if (seg.orientation === 'h') {
      const yPct = clampPct(((seg.y1Px + wallThick * 0.5) / height) * 100);
      return {
        ...seg,
        x1Pct: clampPct(((seg.x1Px + 0.5) / width) * 100),
        y1Pct: yPct,
        x2Pct: clampPct(((seg.x2Px + 0.5) / width) * 100),
        y2Pct: yPct,
      };
    }
    const xPct = clampPct(((seg.x1Px + wallThick * 0.5) / width) * 100);
    return {
      ...seg,
      x1Pct: xPct,
      y1Pct: clampPct(((seg.y1Px + 0.5) / height) * 100),
      x2Pct: xPct,
      y2Pct: clampPct(((seg.y2Px + 0.5) / height) * 100),
    };
  });

  // Render surviving straightened walls, then apply pinpoint pixel erasures
  const structuralWall = new Uint8Array(total);
  for (const seg of activeSegments) paintSegment(structuralWall, seg);
  if (erasedCount > 0) {
    for (let i = 0; i < total; i++) {
      if (erasedMask[i]) structuralWall[i] = 0;
    }
  }

  // 5. Build floor: start from interiorFree and expand up to the straightened walls (never into raw occupied)
  const rectFloor = new Uint8Array(interiorFree);
  for (let pass = 0; pass < 3; pass++) {
    const nextFloor = new Uint8Array(rectFloor);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (rectFloor[i] || structuralWall[i] || rawOcc[i]) continue;
        if (rectFloor[i - 1] || rectFloor[i + 1] || rectFloor[i - width] || rectFloor[i + width]) {
          let nearOrig = false;
          for (let dy = -2; dy <= 2 && !nearOrig; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              if (interiorFree[(y + dy) * width + (x + dx)]) {
                nearOrig = true;
                break;
              }
            }
          }
          if (nearOrig) nextFloor[i] = 1;
        }
      }
    }
    rectFloor.set(nextFloor);
  }

  // Fill removed interior wall stubs / erased pixels cleanly with white floor when bordered by interior floor
  if (hiddenWallSet.size > 0 || trimmedSpurCount > 0 || erasedCount > 0) {
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if ((!allStraightWall[i] && !erasedMask[i]) || structuralWall[i] || rectFloor[i]) continue;
        let floorNeighbors = 0;
        for (let dy = -2; dy <= 2; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx >= 0 && nx < width && rectFloor[ny * width + nx]) {
              floorNeighbors++;
            }
          }
        }
        if (floorNeighbors >= 4) rectFloor[i] = 1;
      }
    }
  }

  // 6. Identify interior obstacles (furniture/non-structural objects) inside the floor area
  const interiorObstacle = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (wall[i] && !allStraightWall[i] && !erasedMask[i]) {
      const x = i % width;
      const y = (i - x) / width;
      let nearStraight = false;
      for (let dy = -2; dy <= 2 && !nearStraight; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          if (nx >= 0 && nx < width && allStraightWall[ny * width + nx]) {
            nearStraight = true;
            break;
          }
        }
      }
      if (!nearStraight) {
        interiorObstacle[i] = 1;
      }
    }
  }

  // Build cleanedBuffer (for gradient analysis) and transparent-exterior PNG dataUrl (for visual floorplan)
  const bufData = new Uint8ClampedArray(total * 4);
  const pngData = new Uint8ClampedArray(total * 4);
  const obsR = Math.round(255 * (1 - obsAlpha) + 30 * obsAlpha);
  const obsG = Math.round(255 * (1 - obsAlpha) + 41 * obsAlpha);
  const obsB = Math.round(255 * (1 - obsAlpha) + 59 * obsAlpha);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (structuralWall[i]) {
      // Crisp architectural slate wall (#1e293b)
      bufData[p] = 30;
      bufData[p + 1] = 41;
      bufData[p + 2] = 59;
      bufData[p + 3] = 255;

      pngData[p] = 30;
      pngData[p + 1] = 41;
      pngData[p + 2] = 59;
      pngData[p + 3] = 255;
    } else if (interiorObstacle[i]) {
      // Dimmed interior black obstacle blended over white (#ffffff)
      bufData[p] = obsR;
      bufData[p + 1] = obsG;
      bufData[p + 2] = obsB;
      bufData[p + 3] = 255;

      pngData[p] = obsR;
      pngData[p + 1] = obsG;
      pngData[p + 2] = obsB;
      pngData[p + 3] = 255;
    } else if (rectFloor[i]) {
      // Pure white interior floor
      bufData[p] = 255;
      bufData[p + 1] = 255;
      bufData[p + 2] = 255;
      bufData[p + 3] = 255;

      pngData[p] = 255;
      pngData[p + 1] = 255;
      pngData[p + 2] = 255;
      pngData[p + 3] = 255;
    } else {
      // Exterior unknown: neutral white-slate in buffer, transparent in visual PNG so canvas stays clean
      bufData[p] = 244;
      bufData[p + 1] = 247;
      bufData[p + 2] = 250;
      bufData[p + 3] = 255;

      pngData[p] = 255;
      pngData[p + 1] = 255;
      pngData[p + 2] = 255;
      pngData[p + 3] = 0;
    }
  }

  let dataUrl = '';
  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const imgData = new ImageData(pngData, width, height);
        ctx.putImageData(imgData, 0, 0);
        dataUrl = canvas.toDataURL('image/png');
      }
    } catch {
      dataUrl = '';
    }
  }

  return {
    dataUrl,
    cleanedBuffer: { data: bufData, width, height },
    wallSegments,
    trimmedSpurCount,
  };
}
