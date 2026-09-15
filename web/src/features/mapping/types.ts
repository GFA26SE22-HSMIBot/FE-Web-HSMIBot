export type TopTab = 'monitor' | 'configure';

export type ZoneType = 'keepout' | 'slow_speed' | 'storage' | 'oneway' | 'workstation' | 'restricted' | 'charging' | 'custom';

export interface CustomZone {
  id: string;
  name: string;
  type: ZoneType;
  x: number;
  y: number;
  w: number;
  h: number;
  color?: string;
  speedLimit?: number;
  reason?: string;
  description?: string;
}

export interface SelectedZoneTarget {
  id: string;
  category: 'keepout' | 'speed' | 'custom' | 'wall';
}

export interface TextAnnotation {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  fontSize: number;
}

export interface KeepoutZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  reason: string;
}

export interface SpeedZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  maxSpeed: number; // m/s
}

export interface TrafficLane {
  id: string;
  name: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  direction: 'forward' | 'bidirectional';
  width: number;
}

export interface MapDoorway {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  orientation: 'horizontal' | 'vertical';
  swingAngle?: number;
}

export interface PatrolLink {
  fromId: string;
  toId: string;
}

export interface DockStation {
  id: string;
  name: string;
  x: number;
  y: number;
  heading: number;
  voltage: number;
  status: 'available' | 'occupied' | 'offline';
}

export interface Waypoint {
  id: string;
  name: string;
  x: number;
  y: number;
  dwellSec: number;
  action: string;
}

export interface WallLine {
  id: string;
  name?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness?: number;
  isVirtual?: boolean;
  color?: string;
}

export interface RayFanOrigin {
  cx: number;
  cy: number;
  startAngleDeg: number;
  endAngleDeg: number;
  rayCount: number;
  maxDistance: number;
  intensity: number;
}

export const FLOORPLAN_WALLS: WallLine[] = [
  // Top-left wing (Assembly room with door at x=22 to 27, y=50)
  { id: 'floor_wall_1a', x1: 16, y1: 50, x2: 22, y2: 50 },
  { id: 'floor_wall_1b', x1: 27, y1: 50, x2: 34, y2: 50 },
  { id: 'floor_wall_2', x1: 16, y1: 50, x2: 16, y2: 86 },
  { id: 'floor_wall_3', x1: 16, y1: 86, x2: 30, y2: 86 },
  { id: 'floor_wall_4', x1: 30, y1: 86, x2: 30, y2: 68 },
  { id: 'floor_wall_5', x1: 30, y1: 68, x2: 44, y2: 68 },
  // Cleanroom wall with door opening at y=52 to 58
  { id: 'floor_wall_6a', x1: 34, y1: 50, x2: 34, y2: 52 },
  { id: 'floor_wall_6b', x1: 34, y1: 58, x2: 34, y2: 60 },
  { id: 'floor_wall_7', x1: 30, y1: 32, x2: 44, y2: 32 },
  { id: 'floor_wall_8', x1: 30, y1: 32, x2: 30, y2: 44 },
  { id: 'floor_wall_9', x1: 30, y1: 44, x2: 44, y2: 44 },

  // Center / Upper section (Workshop room with door opening at y=46 to 50)
  { id: 'floor_wall_10', x1: 44, y1: 30, x2: 66, y2: 30 },
  { id: 'floor_wall_11', x1: 44, y1: 30, x2: 44, y2: 52 },
  { id: 'floor_wall_12', x1: 66, y1: 30, x2: 66, y2: 50 },
  { id: 'floor_wall_13', x1: 44, y1: 52, x2: 55, y2: 52 },
  { id: 'floor_wall_14a', x1: 55, y1: 52, x2: 55, y2: 50 },
  { id: 'floor_wall_14b', x1: 55, y1: 46, x2: 55, y2: 44 },
  { id: 'floor_wall_15', x1: 55, y1: 44, x2: 48, y2: 44 },
  { id: 'floor_wall_16', x1: 48, y1: 44, x2: 48, y2: 37 },
  { id: 'floor_wall_17', x1: 48, y1: 37, x2: 52, y2: 37 },

  // Upper room internal pillars / partitions
  { id: 'floor_wall_18', x1: 48, y1: 54, x2: 50, y2: 54 },
  { id: 'floor_wall_19', x1: 52, y1: 54, x2: 54, y2: 54 },
  { id: 'floor_wall_20', x1: 62, y1: 50, x2: 66, y2: 50 },
  { id: 'floor_wall_21', x1: 66, y1: 50, x2: 68, y2: 52 },
  { id: 'floor_wall_22', x1: 68, y1: 52, x2: 70, y2: 52 },

  // Right wing (Warehouse with wide entrance door at y=56 to 64)
  { id: 'floor_wall_23', x1: 70, y1: 52, x2: 86, y2: 52 },
  { id: 'floor_wall_24', x1: 86, y1: 52, x2: 86, y2: 86 },
  { id: 'floor_wall_25', x1: 86, y1: 86, x2: 70, y2: 86 },
  { id: 'floor_wall_26a', x1: 70, y1: 52, x2: 70, y2: 56 },
  { id: 'floor_wall_26b', x1: 70, y1: 64, x2: 70, y2: 86 },

  // Bottom Center rooms & vertical corridors (Charging bay with open entry)
  { id: 'floor_wall_27', x1: 44, y1: 68, x2: 44, y2: 86 },
  { id: 'floor_wall_28', x1: 44, y1: 86, x2: 54, y2: 86 },
  { id: 'floor_wall_29', x1: 54, y1: 86, x2: 54, y2: 64 },
  // Open doorway at 54-56 for charging
  { id: 'floor_wall_31', x1: 56, y1: 64, x2: 56, y2: 86 },
  { id: 'floor_wall_32', x1: 56, y1: 86, x2: 62, y2: 86 },
  { id: 'floor_wall_33', x1: 62, y1: 86, x2: 62, y2: 64 },
  { id: 'floor_wall_34', x1: 62, y1: 64, x2: 70, y2: 64 },
  { id: 'floor_wall_35', x1: 70, y1: 64, x2: 70, y2: 86 },
  
  // Outer perimeter connecting bottom
  { id: 'floor_wall_36', x1: 16, y1: 86, x2: 86, y2: 86 },

  // Inner room subdivisions
  { id: 'floor_wall_37', x1: 18, y1: 54, x2: 24, y2: 54 },
  { id: 'floor_wall_38', x1: 18, y1: 54, x2: 18, y2: 62 },
  { id: 'floor_wall_39', x1: 18, y1: 66, x2: 18, y2: 78 },
  { id: 'floor_wall_40', x1: 24, y1: 58, x2: 28, y2: 58 },
  { id: 'floor_wall_41', x1: 28, y1: 68, x2: 28, y2: 76 },
  { id: 'floor_wall_42', x1: 28, y1: 76, x2: 34, y2: 76 },

  // Right room obstacles & table
  { id: 'floor_wall_43', x1: 73, y1: 78, x2: 75, y2: 78 },
  { id: 'floor_wall_44', x1: 75, y1: 78, x2: 75, y2: 80 },
  { id: 'floor_wall_45', x1: 73, y1: 80, x2: 75, y2: 80 },
  { id: 'floor_wall_46', x1: 76, y1: 78, x2: 78, y2: 78 },
  { id: 'floor_wall_47', x1: 78, y1: 78, x2: 78, y2: 80 },
  { id: 'floor_wall_48', x1: 76, y1: 80, x2: 78, y2: 80 },
  { id: 'floor_wall_49', x1: 69, y1: 79, x2: 73, y2: 78 },
  { id: 'floor_wall_50', x1: 78, y1: 78, x2: 82, y2: 80 }
];

export const LIDAR_RAY_FANS: RayFanOrigin[] = [
  { cx: 16, cy: 68, startAngleDeg: 120, endAngleDeg: 240, rayCount: 50, maxDistance: 45, intensity: 0.35 },
  { cx: 20, cy: 50, startAngleDeg: 220, endAngleDeg: 330, rayCount: 40, maxDistance: 35, intensity: 0.3 },
  { cx: 34, cy: 58, startAngleDeg: 130, endAngleDeg: 270, rayCount: 45, maxDistance: 40, intensity: 0.38 },

  { cx: 45, cy: 30, startAngleDeg: 30, endAngleDeg: 150, rayCount: 40, maxDistance: 35, intensity: 0.32 },
  { cx: 45, cy: 30, startAngleDeg: 180, endAngleDeg: 310, rayCount: 45, maxDistance: 42, intensity: 0.4 },
  { cx: 65, cy: 30, startAngleDeg: 240, endAngleDeg: 350, rayCount: 55, maxDistance: 45, intensity: 0.45 },
  { cx: 66, cy: 45, startAngleDeg: 280, endAngleDeg: 360, rayCount: 35, maxDistance: 38, intensity: 0.35 },

  { cx: 44, cy: 58, startAngleDeg: 40, endAngleDeg: 200, rayCount: 60, maxDistance: 48, intensity: 0.45 },
  { cx: 44, cy: 58, startAngleDeg: 220, endAngleDeg: 360, rayCount: 50, maxDistance: 42, intensity: 0.4 },

  { cx: 55, cy: 64, startAngleDeg: 170, endAngleDeg: 330, rayCount: 40, maxDistance: 35, intensity: 0.35 },
  { cx: 60, cy: 64, startAngleDeg: 190, endAngleDeg: 350, rayCount: 40, maxDistance: 38, intensity: 0.35 },

  { cx: 75, cy: 78, startAngleDeg: 200, endAngleDeg: 340, rayCount: 65, maxDistance: 50, intensity: 0.5 },
  { cx: 75, cy: 78, startAngleDeg: 20, endAngleDeg: 160, rayCount: 40, maxDistance: 30, intensity: 0.3 },

  { cx: 2, cy: 50, startAngleDeg: 310, endAngleDeg: 410, rayCount: 30, maxDistance: 35, intensity: 0.2 },
  { cx: 86, cy: 40, startAngleDeg: 140, endAngleDeg: 260, rayCount: 45, maxDistance: 45, intensity: 0.3 },
  { cx: 74, cy: 86, startAngleDeg: 50, endAngleDeg: 130, rayCount: 35, maxDistance: 35, intensity: 0.25 },
  { cx: 34, cy: 86, startAngleDeg: 50, endAngleDeg: 130, rayCount: 35, maxDistance: 30, intensity: 0.25 }
];
