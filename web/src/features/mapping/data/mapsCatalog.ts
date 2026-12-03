import { ZoneView, EndpointView, MapView } from '../../../services/mappingApi';
import classroom2Vector from './classroom2VectorMap.json';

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
        zoneType: 'KEEP_OUT',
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
        zoneType: 'SPEED',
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
        zoneType: 'FREE_SPEED',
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
        zoneType: 'KEEP_OUT',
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
        zoneType: 'SPEED',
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
      { endpointId: 1, endpointKey: 'EP_PODIUM_CENTER', name: 'Điểm Bục Giảng', endpointType: 'WAYPOINT', frameId: 'map', x: 3.25, y: 3.5, yaw: 1.57 },
      { endpointId: 2, endpointKey: 'EP_CHARGING_DOCK', name: 'Trạm Sạc Tự Động', endpointType: 'CHARGER', frameId: 'map', x: -0.75, y: -0.25, yaw: 3.14 },
      { endpointId: 3, endpointKey: 'EP_CLASSROOM_DOOR', name: 'Cửa Ra Vào Lớp', endpointType: 'PARK', frameId: 'map', x: -4.5, y: -8.25, yaw: 0.0 },
      { endpointId: 4, endpointKey: 'EP_STUDY_AISLE', name: 'Lối Đi Học Viên', endpointType: 'WAYPOINT', frameId: 'map', x: -1.5, y: -3.0, yaw: 1.57 },
      { endpointId: 5, endpointKey: 'EP_LAB_BENCH', name: 'Bàn Thí Nghiệm', endpointType: 'PARK', frameId: 'map', x: 6.0, y: -3.0, yaw: -1.57 }
    ]
  }
};

export const DEFAULT_MAP_KEY = 'map_classroom_2';
