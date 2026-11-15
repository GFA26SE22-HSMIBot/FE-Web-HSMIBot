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
