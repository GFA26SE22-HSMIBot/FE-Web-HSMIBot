import { GAZEBO_SIM_MAP } from './simulationWorkspace';

export const GAZEBO_WALL_HEIGHT = 2.4;
export const GAZEBO_FLOOR_THICKNESS = 0.05;

export interface WallBox {
  x: number;
  y: number;
  sizeX: number;
  sizeY: number;
}

export interface ClassroomBounds {
  sizeX: number;
  sizeY: number;
  centerX: number;
  centerY: number;
  floorX: number;
  floorY: number;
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
