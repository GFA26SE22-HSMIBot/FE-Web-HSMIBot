import { GAZEBO_SIM_MAP } from './simulationWorkspace';

export const GAZEBO_WALL_HEIGHT = 1.45;
export const GAZEBO_FLOOR_THICKNESS = 0.06;

export interface WallBox {
  x: number;
  y: number;
  sizeX: number;
  sizeY: number;
  height?: number;
  color?: string;
}

export interface ClassroomBounds {
  sizeX: number;
  sizeY: number;
  centerX: number;
  centerY: number;
  floorX: number;
  floorY: number;
}

/**
 * Architectural 9m x 14m house layout matching the user's scaled floorplan:
 * - Grid u in [0..9] (width = 9m, West to East)
 * - Grid v in [0..14] (length = 14m, North/Top to South/Bottom)
 * - World (0, 0) is placed at grid (ORIGIN_U, ORIGIN_V) in the central corridor
 *   so GAZEBO_SPAWN_POSE (0.005, 0.005) spawns cleanly inside the main hallway.
 */
export const HOUSE_GRID_WIDTH = 9;
export const HOUSE_GRID_LENGTH = 14;
export const HOUSE_ORIGIN_U = 4.2;
export const HOUSE_ORIGIN_V = 6.5;
export const HOUSE_WALL_THICKNESS = 0.16;

export function gridToWorldX(u: number): number {
  return u - HOUSE_ORIGIN_U;
}

export function gridToWorldZ(v: number): number {
  return v - HOUSE_ORIGIN_V;
}

export function gridBox(
  u1: number,
  v1: number,
  u2: number,
  v2: number,
  height = GAZEBO_WALL_HEIGHT,
  color?: string,
): WallBox {
  const minU = Math.min(u1, u2);
  const maxU = Math.max(u1, u2);
  const minV = Math.min(v1, v2);
  const maxV = Math.max(v1, v2);
  return {
    x: gridToWorldX((minU + maxU) / 2),
    y: gridToWorldZ((minV + maxV) / 2),
    sizeX: maxU - minU,
    sizeY: maxV - minV,
    height,
    color,
  };
}

/**
 * Generates straight, orthogonal 90-degree architectural walls for the 9m x 14m house:
 * - Top-Left: WC (3m x 2m, u: 0..3, v: 0..2) with doorway
 * - Middle-Left: Bedroom 1 (3m x 5m, u: 0..3, v: 2..7) with doorway & bed
 * - Bottom-Left: Bedroom 2 (3m x 5m, u: 0..3, v: 7..12) with doorway & bed
 * - Top-Right: Kitchen / Bếp (u: 5..9, v: 0..5) with L-counter & partition wall
 * - Center/Bottom-Right: Living Room (u: 3..9, v: 5..12) with Table & 2 Sofas
 * - Bottom: Front Yard / Sân (9m x 2m, u: 0..9, v: 12..14) with main entrance
 */
export function architecturalHouseWalls(): WallBox[] {
  const t = HOUSE_WALL_THICKNESS;
  const half = t / 2;
  const h = GAZEBO_WALL_HEIGHT;

  return [
    // --- OUTER PERIMETER WALLS (9m x 14m) ---
    // Top wall (v = 0, u: 0..9)
    gridBox(-half, -half, 9 + half, half, h),
    // Left wall (u = 0, v: 0..14)
    gridBox(-half, half, half, 14 + half, h),
    // Right wall (u = 9, v: 0..14)
    gridBox(9 - half, half, 9 + half, 14 + half, h),
    // Bottom yard outer wall (v = 14, closed completely across u: 0..9)
    gridBox(-half, 14 - half, 9 + half, 14 + half, h),

    // --- LEFT WING: WC (2x3) & 2 BEDROOMS ---
    // Horizontal divider between WC and Bedroom 1 (v = 2, u: 0..3)
    gridBox(half, 2 - half, 3 + half, 2 + half, h),
    // WC right wall (u = 3, v: 0.95..2) leaving doorway at v: 0.1..0.95
    gridBox(3 - half, 0.95, 3 + half, 2 - half, h),

    // Horizontal divider between Bedroom 1 and Bedroom 2 (v = 7, u: 0..3)
    gridBox(half, 7 - half, 3 + half, 7 + half, h),
    // Bedroom 1 right wall (u = 3, v: 3.1..7) leaving doorway at v: 2.0..3.1
    gridBox(3 - half, 3.1, 3 + half, 7 - half, h),

    // Bedroom 2 right wall (u = 3, v: 8.1..12) leaving doorway at v: 7.0..8.1
    gridBox(3 - half, 8.1, 3 + half, 12 - half, h),

    // --- RIGHT WING: KITCHEN (Bếp) & LIVING ROOM ---
    // Partition wall between Kitchen and Living Room (v = 5, u: 6.2..9)
    gridBox(6.2, 5 - half, 9 - half, 5 + half, h),

    // --- WALL BETWEEN INTERIOR AND FRONT YARD (Sân 2x14 at v = 12) ---
    // Left section under Bedroom 2 (flush 90-degree corner at u = 3)
    gridBox(half, 12 - half, 3 + half, 12 + half, h),
    // Right section under Living Room (u: 4.9..9), leaving main entrance at u: 3.3..4.9
    gridBox(4.9, 12 - half, 9 - half, 12 + half, h),
  ];
}

/** Same extents as occupancy_world.world_sdf for the Gazebo classroom. */
export function classroomBounds(): ClassroomBounds {
  const sizeX = GAZEBO_SIM_MAP.width * GAZEBO_SIM_MAP.resolution;
  const sizeY = GAZEBO_SIM_MAP.height * GAZEBO_SIM_MAP.resolution;
  return {
    sizeX,
    sizeY,
    centerX: GAZEBO_SIM_MAP.originX + sizeX / 2,
    centerY: GAZEBO_SIM_MAP.originY + sizeY / 2,
    floorX: sizeX + 1,
    floorY: sizeY + 1,
  };
}

/**
 * Occupied cells are value 0, matching occupancy_world.occupied_runs.
 * Image row 0 is the top of the PGM. channels is 1 for raw gray, 4 for canvas RGBA.
 */
export function wallsFromPixels(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  resolution: number,
  originX: number,
  originY: number,
  channels = 1,
): WallBox[] {
  const walls: WallBox[] = [];
  for (let row = 0; row < height; row += 1) {
    let col = 0;
    while (col < width) {
      if (pixels[(row * width + col) * channels] !== 0) {
        col += 1;
        continue;
      }
      const start = col;
      while (col < width && pixels[(row * width + col) * channels] === 0) col += 1;
      const sizeX = (col - start) * resolution;
      walls.push({
        x: originX + (start + col) * 0.5 * resolution,
        y: originY + (height - 1 - row + 0.5) * resolution,
        sizeX,
        sizeY: resolution,
      });
    }
  }
  return walls;
}
