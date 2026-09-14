import { MapZone, MapWall, Waypoint, RobotPosition } from '../types';

export const INITIAL_MAP_ZONES: MapZone[] = [
  {
    id: 'zone_dock',
    name: 'Trạm Sạc Mặc Định (Dock Station)',
    type: 'dock',
    x: 10,
    y: 68,
    width: 24,
    height: 22,
    color: '#0284c7'
  },
  {
    id: 'zone_living',
    name: 'Khu Vực Phòng Khách',
    type: 'patrol_allowed',
    x: 40,
    y: 16,
    width: 46,
    height: 38,
    color: '#10b981' // Green dashed line
  },
  {
    id: 'zone_kitchen',
    name: 'Khu Bếp Nấu Ăn',
    type: 'patrol_allowed',
    x: 10,
    y: 16,
    width: 24,
    height: 34,
    color: '#10b981' // Green dashed line
  },
  {
    id: 'zone_restricted_stairs',
    name: 'Khu Vực Cấm: Cầu Thang Tầng 2',
    type: 'restricted',
    x: 68,
    y: 64,
    width: 24,
    height: 26,
    color: '#ef4444' // Red dashed line
  }
];

export const INITIAL_MAP_WALLS: MapWall[] = [
  // LiDAR-Scanned Walls (Tường quét được từ LiDAR - màu Cyan/Laser/Slate)
  {
    id: 'wall_lidar_1',
    name: '[LiDAR] Tường Kết Cấu Ngoài',
    type: 'scanned',
    x: 6,
    y: 8,
    width: 88,
    height: 3
  },
  {
    id: 'wall_lidar_2',
    name: '[LiDAR] Vách Ngăn Cố Định',
    type: 'scanned',
    x: 36,
    y: 14,
    width: 3,
    height: 38
  },
  {
    id: 'wall_lidar_3',
    name: '[LiDAR] Khung Cửa Trực Tuyến',
    type: 'scanned',
    x: 92,
    y: 12,
    width: 3,
    height: 76
  },
  // Custom User Obstacle Walls (Tường chúng ta tự tạo - màu Hổ phách/Amber với tên chỉnh sửa được)
  {
    id: 'wall_custom_1',
    name: 'Vách Kính Ban Công (Vật Cản Ảo)',
    type: 'custom',
    x: 65,
    y: 18,
    width: 3,
    height: 32
  }
];

export const INITIAL_WAYPOINTS: Waypoint[] = [
  {
    id: 'wp_dock',
    nameVI: 'Trạm Sạc (Dock Station)',
    nameEN: 'Charging Dock Station',
    x: 22,
    y: 78,
    zoneId: 'zone_dock',
    status: 'visited'
  },
  {
    id: 'wp_living',
    nameVI: 'Khu Vực Phòng Khách',
    nameEN: 'Living Room Zone',
    x: 63,
    y: 35,
    zoneId: 'zone_living',
    status: 'target'
  },
  {
    id: 'wp_kitchen',
    nameVI: 'Khu Bếp Nấu Ăn',
    nameEN: 'Kitchen Area',
    x: 22,
    y: 33,
    zoneId: 'zone_kitchen',
    status: 'pending'
  }
];

export const INITIAL_ROBOT_POSITION: RobotPosition = {
  x: 22,
  y: 78,
  heading: 45,
  state: 'idle'
};
