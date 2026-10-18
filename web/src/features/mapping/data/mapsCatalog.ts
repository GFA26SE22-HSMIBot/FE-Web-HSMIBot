import { ZoneView, EndpointView, MapView } from '../../../services/mappingApi';
import classroom2Vector from './classroom2VectorMap.json';
import classroom1Vector from './classroom1VectorMap.json';

export interface MapCatalogItem {
  key: string;
  name: string;
  description: string;
  robotMapKey: string;
  frameId: string;
  resolution: number;
  originX: number;
  originY: number;
  originYaw: number;
  width: number;
  height: number;
  walkableAreaM2: number;
  dimensionsText: string;
  rasterUrl: string;
  vectorData: any;
  defaultZones: ZoneView[];
  defaultEndpoints: EndpointView[];
  defaultRobotPose: { x: number; y: number; heading: number; speed: number };
}

export const MAPS_CATALOG: Record<string, MapCatalogItem> = {
  map_classroom_2: {
    key: 'map_classroom_2',
    name: 'Phòng Học Classroom 2',
    description: 'Bản đồ phòng học lớn (SLAM Thực Tế)',
    robotMapKey: 'map_classroom_2',
    frameId: 'map',
    resolution: 0.05,
    originX: -7.89,
    originY: -11.90,
    originYaw: 0.0,
    width: 373,
    height: 459,
    walkableAreaM2: 157.3,
    dimensionsText: '18.6m × 23.0m',
    rasterUrl: '/maps/map_classroom_2.png',
    vectorData: classroom2Vector,
    defaultRobotPose: { x: 1.61, y: 0.55, heading: 0.0, speed: 0.0 },
    defaultZones: [
      {
        zoneId: 1,
        zoneKey: 'ZONE_PODIUM',
        name: 'Bục Giảng & Bảng Viết',
        frameId: 'map',
        wallFollowingEnabled: false,
        polygon: [
          { x: 2.0, y: 2.5 },
          { x: 4.5, y: 2.5 },
          { x: 4.5, y: 4.5 },
          { x: 2.0, y: 4.5 }
        ]
      },
      {
        zoneId: 2,
        zoneKey: 'ZONE_STUDY_DESKS',
        name: 'Khu Vực Bàn Học Viên',
        frameId: 'map',
        wallFollowingEnabled: true,
        polygon: [
          { x: 0.5, y: -0.5 },
          { x: 3.5, y: -0.5 },
          { x: 3.5, y: 2.0 },
          { x: 0.5, y: 2.0 }
        ]
      },
      {
        zoneId: 3,
        zoneKey: 'ZONE_ENTRANCE',
        name: 'Cửa Ra Vào & Lối Đi',
        frameId: 'map',
        wallFollowingEnabled: true,
        polygon: [
          { x: -2.5, y: -4.0 },
          { x: 0.0, y: -4.0 },
          { x: 0.0, y: -1.5 },
          { x: -2.5, y: -1.5 }
        ]
      },
      {
        zoneId: 4,
        zoneKey: 'ZONE_DOCK_CHARGING',
        name: 'Trạm Sạc Robot',
        frameId: 'map',
        wallFollowingEnabled: false,
        polygon: [
          { x: -1.5, y: -1.0 },
          { x: 0.0, y: -1.0 },
          { x: 0.0, y: 0.5 },
          { x: -1.5, y: 0.5 }
        ]
      },
      {
        zoneId: 11,
        zoneKey: 'ZONE_LAB_STATION',
        name: 'Bàn Thiết Bị & Thực Hành',
        frameId: 'map',
        wallFollowingEnabled: false,
        polygon: [
          { x: 4.0, y: 0.0 },
          { x: 6.0, y: 0.0 },
          { x: 6.0, y: 2.0 },
          { x: 4.0, y: 2.0 }
        ]
      }
    ],
    defaultEndpoints: [
      { endpointId: 1, endpointKey: 'EP_PODIUM_CENTER', name: 'Điểm Bục Giảng', frameId: 'map', x: 3.25, y: 3.5, yaw: 1.57 },
      { endpointId: 2, endpointKey: 'EP_CHARGING_DOCK', name: 'Trạm Sạc Tự Động', frameId: 'map', x: -0.75, y: -0.25, yaw: 3.14 },
      { endpointId: 3, endpointKey: 'EP_CLASSROOM_DOOR', name: 'Cửa Ra Vào Lớp', frameId: 'map', x: -4.5, y: -8.25, yaw: 0.0 },
      { endpointId: 4, endpointKey: 'EP_STUDY_AISLE', name: 'Lối Đi Học Viên', frameId: 'map', x: -1.5, y: -3.0, yaw: 1.57 },
      { endpointId: 5, endpointKey: 'EP_LAB_BENCH', name: 'Bàn Thí Nghiệm', frameId: 'map', x: 6.0, y: -3.0, yaw: -1.57 }
    ]
  },

  map_classroom: {
    key: 'map_classroom',
    name: 'Phòng Học Classroom 1',
    description: 'Bản đồ phòng học tiêu chuẩn (SLAM map_classroom)',
    robotMapKey: 'map_classroom',
    frameId: 'map',
    resolution: 0.05,
    originX: -4.04,
    originY: -1.88,
    originYaw: 0.0,
    width: 248,
    height: 219,
    walkableAreaM2: 69.9,
    dimensionsText: '12.4m × 10.9m',
    rasterUrl: '/maps/map_classroom.png',
    vectorData: classroom1Vector,
    defaultRobotPose: { x: 2.50, y: 3.20, heading: 0.0, speed: 0.0 },
    defaultZones: [
      {
        zoneId: 101,
        zoneKey: 'ZONE_PODIUM_1',
        name: 'Bục Giảng Lớp 1',
        frameId: 'map',
        wallFollowingEnabled: false,
        polygon: [
          { x: 2.5, y: 5.5 },
          { x: 5.5, y: 5.5 },
          { x: 5.5, y: 8.0 },
          { x: 2.5, y: 8.0 }
        ]
      },
      {
        zoneId: 102,
        zoneKey: 'ZONE_STUDY_DESKS_1',
        name: 'Khu Bàn Học Lớp 1',
        frameId: 'map',
        wallFollowingEnabled: true,
        polygon: [
          { x: -0.5, y: 1.5 },
          { x: 5.5, y: 1.5 },
          { x: 5.5, y: 5.0 },
          { x: -0.5, y: 5.0 }
        ]
      },
      {
        zoneId: 103,
        zoneKey: 'ZONE_ENTRANCE_1',
        name: 'Cửa Ra Vào & Tiền Sảnh',
        frameId: 'map',
        wallFollowingEnabled: true,
        polygon: [
          { x: -2.0, y: -1.0 },
          { x: 1.0, y: -1.0 },
          { x: 1.0, y: 1.5 },
          { x: -2.0, y: 1.5 }
        ]
      },
      {
        zoneId: 104,
        zoneKey: 'ZONE_DOCK_CHARGING_1',
        name: 'Trạm Sạc Robot Lớp 1',
        frameId: 'map',
        wallFollowingEnabled: false,
        polygon: [
          { x: -1.8, y: 1.8 },
          { x: -0.2, y: 1.8 },
          { x: -0.2, y: 3.5 },
          { x: -1.8, y: 3.5 }
        ]
      }
    ],
    defaultEndpoints: [
      { endpointId: 101, endpointKey: 'EP_PODIUM_CENTER_1', name: 'Điểm Bục Giảng', frameId: 'map', x: 4.0, y: 6.8, yaw: 1.57 },
      { endpointId: 102, endpointKey: 'EP_STUDY_AISLE_1', name: 'Lối Đi Học Viên', frameId: 'map', x: 2.5, y: 3.2, yaw: 0.0 },
      { endpointId: 103, endpointKey: 'EP_CLASSROOM_DOOR_1', name: 'Cửa Vào Lớp', frameId: 'map', x: -0.8, y: 0.2, yaw: 3.14 },
      { endpointId: 104, endpointKey: 'EP_CHARGING_DOCK_1', name: 'Trạm Sạc Robot', frameId: 'map', x: -1.0, y: 2.5, yaw: 0.0 }
    ]
  }
};

export const DEFAULT_MAP_KEY = 'map_classroom_2';
