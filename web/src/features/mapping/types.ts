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
  // Outer perimeter (8m x 5m, bounds X: 6..94, Y: 22..77)
  { id: 'vw_top', name: 'Tường ngoài phía Bắc', x1: 6, y1: 22, x2: 94, y2: 22, thickness: 2.5 },
  { id: 'vw_right', name: 'Tường ngoài phía Đông', x1: 94, y1: 22, x2: 94, y2: 77, thickness: 2.5 },
  { id: 'vw_bottom', name: 'Tường ngoài phía Nam', x1: 94, y1: 77, x2: 6, y2: 77, thickness: 2.5 },
  { id: 'vw_left', name: 'Tường ngoài phía Tây', x1: 6, y1: 77, x2: 6, y2: 22, thickness: 2.5 },

  // Sân Vườn dividing wall at X = 17 with Main Entrance Doorway (Y: 34 to 42)
  { id: 'vw_garden_upper', name: 'Vách ngăn Sân Vườn trên', x1: 17, y1: 22, x2: 17, y2: 34, thickness: 2 },
  { id: 'vw_garden_lower', name: 'Vách ngăn Sân Vườn dưới', x1: 17, y1: 42, x2: 17, y2: 77, thickness: 2 },

  // Main Horizontal Dividing Wall at Y = 55 (Separates Top 3m and Bottom 2m)
  { id: 'vw_h_left', name: 'Vách ngăn Khách - Ngủ 1', x1: 17, y1: 55, x2: 30, y2: 55, thickness: 2 },
  // Door into Ngủ 1 at X: 30 to 36
  { id: 'vw_h_mid', name: 'Vách ngăn Ăn - Ngủ 2', x1: 36, y1: 55, x2: 58, y2: 55, thickness: 2 },
  // Door into Ngủ 2 at X: 58 to 64
  { id: 'vw_h_wc', name: 'Tường bao Nhà Vệ Sinh phía Bắc', x1: 64, y1: 55, x2: 94, y2: 55, thickness: 2.5 },

  // Vertical Dividing Wall between Khách & Ăn (X = 50, with open archway Y: 33 to 44)
  { id: 'vw_v_living_top', name: 'Vách ngăn Khách - Ăn trên', x1: 50, y1: 22, x2: 50, y2: 33, thickness: 2 },
  { id: 'vw_v_living_bottom', name: 'Vách ngăn Khách - Ăn dưới', x1: 50, y1: 44, x2: 50, y2: 55, thickness: 2 },

  // Vertical Dividing Wall between Ngủ 1 & Ngủ 2 (X = 50, Y: 55 to 77)
  { id: 'vw_v_bed_divider', name: 'Tường ngăn Ngủ 1 - Ngủ 2', x1: 50, y1: 55, x2: 50, y2: 77, thickness: 2 },

  // Vertical Dividing Wall between Ngủ 2 & WC (X = 72, Y: 55 to 77)
  { id: 'vw_v_wc_west', name: 'Tường bao Nhà Vệ Sinh phía Tây', x1: 72, y1: 55, x2: 72, y2: 77, thickness: 2.5 },

  // Low Counter Bar between Ăn and Bếp (X = 72, Y: 22 to 44)
  { id: 'vw_v_kitchen_bar', name: 'Đảo bếp & Bar ngăn Ăn - Bếp', x1: 72, y1: 22, x2: 72, y2: 44, thickness: 1.5, color: '#F97316' }
];

export const WAREHOUSE_FLOORPLAN_WALLS: WallLine[] = [
  { id: 'floor_wall_1a', x1: 16, y1: 50, x2: 22, y2: 50 },
  { id: 'floor_wall_1b', x1: 27, y1: 50, x2: 34, y2: 50 },
  { id: 'floor_wall_2', x1: 16, y1: 50, x2: 16, y2: 86 },
  { id: 'floor_wall_3', x1: 16, y1: 86, x2: 30, y2: 86 },
  { id: 'floor_wall_4', x1: 30, y1: 86, x2: 30, y2: 68 },
  { id: 'floor_wall_5', x1: 30, y1: 68, x2: 44, y2: 68 },
  { id: 'floor_wall_6a', x1: 34, y1: 50, x2: 34, y2: 52 },
  { id: 'floor_wall_6b', x1: 34, y1: 58, x2: 34, y2: 60 },
  { id: 'floor_wall_7', x1: 30, y1: 32, x2: 44, y2: 32 },
  { id: 'floor_wall_8', x1: 30, y1: 32, x2: 30, y2: 44 },
  { id: 'floor_wall_9', x1: 30, y1: 44, x2: 44, y2: 44 },
  { id: 'floor_wall_10', x1: 44, y1: 30, x2: 66, y2: 30 },
  { id: 'floor_wall_11', x1: 44, y1: 30, x2: 44, y2: 52 },
  { id: 'floor_wall_12', x1: 66, y1: 30, x2: 66, y2: 50 },
  { id: 'floor_wall_13', x1: 44, y1: 52, x2: 55, y2: 52 },
  { id: 'floor_wall_14a', x1: 55, y1: 52, x2: 55, y2: 50 },
  { id: 'floor_wall_14b', x1: 55, y1: 46, x2: 55, y2: 44 },
  { id: 'floor_wall_15', x1: 55, y1: 44, x2: 48, y2: 44 },
  { id: 'floor_wall_16', x1: 48, y1: 44, x2: 48, y2: 37 },
  { id: 'floor_wall_17', x1: 48, y1: 37, x2: 52, y2: 37 },
  { id: 'floor_wall_18', x1: 48, y1: 54, x2: 50, y2: 54 },
  { id: 'floor_wall_19', x1: 52, y1: 54, x2: 54, y2: 54 },
  { id: 'floor_wall_20', x1: 62, y1: 50, x2: 66, y2: 50 },
  { id: 'floor_wall_21', x1: 66, y1: 50, x2: 68, y2: 52 },
  { id: 'floor_wall_22', x1: 68, y1: 52, x2: 70, y2: 52 },
  { id: 'floor_wall_23', x1: 70, y1: 52, x2: 86, y2: 52 },
  { id: 'floor_wall_24', x1: 86, y1: 52, x2: 86, y2: 86 },
  { id: 'floor_wall_25', x1: 86, y1: 86, x2: 70, y2: 86 },
  { id: 'floor_wall_26a', x1: 70, y1: 52, x2: 70, y2: 56 },
  { id: 'floor_wall_26b', x1: 70, y1: 64, x2: 70, y2: 86 },
  { id: 'floor_wall_27', x1: 44, y1: 68, x2: 44, y2: 86 },
  { id: 'floor_wall_28', x1: 44, y1: 86, x2: 54, y2: 86 },
  { id: 'floor_wall_29', x1: 54, y1: 86, x2: 54, y2: 64 },
  { id: 'floor_wall_31', x1: 56, y1: 64, x2: 56, y2: 86 },
  { id: 'floor_wall_32', x1: 56, y1: 86, x2: 62, y2: 86 },
  { id: 'floor_wall_33', x1: 62, y1: 86, x2: 62, y2: 64 },
  { id: 'floor_wall_34', x1: 62, y1: 64, x2: 70, y2: 64 },
  { id: 'floor_wall_35', x1: 70, y1: 64, x2: 70, y2: 86 },
  { id: 'floor_wall_36', x1: 16, y1: 86, x2: 86, y2: 86 }
];

export const LIDAR_RAY_FANS: RayFanOrigin[] = [
  // Sân Vườn LiDAR fan
  { cx: 12, cy: 38, startAngleDeg: 120, endAngleDeg: 240, rayCount: 35, maxDistance: 16, intensity: 0.35 },
  { cx: 12, cy: 62, startAngleDeg: 140, endAngleDeg: 220, rayCount: 25, maxDistance: 14, intensity: 0.3 },

  // Phòng Khách 360° LiDAR scan
  { cx: 33, cy: 38, startAngleDeg: 0, endAngleDeg: 360, rayCount: 65, maxDistance: 24, intensity: 0.4 },
  { cx: 22, cy: 28, startAngleDeg: 45, endAngleDeg: 225, rayCount: 35, maxDistance: 16, intensity: 0.35 },

  // Phòng Ăn LiDAR scan
  { cx: 61, cy: 38, startAngleDeg: 0, endAngleDeg: 360, rayCount: 50, maxDistance: 22, intensity: 0.35 },

  // Phòng Bếp LiDAR scan
  { cx: 83, cy: 38, startAngleDeg: 60, endAngleDeg: 300, rayCount: 50, maxDistance: 22, intensity: 0.4 },

  // Phòng Ngủ 1 LiDAR scan
  { cx: 33, cy: 66, startAngleDeg: 0, endAngleDeg: 360, rayCount: 50, maxDistance: 20, intensity: 0.35 },

  // Phòng Ngủ 2 LiDAR scan
  { cx: 61, cy: 66, startAngleDeg: 0, endAngleDeg: 360, rayCount: 45, maxDistance: 18, intensity: 0.35 }
];
