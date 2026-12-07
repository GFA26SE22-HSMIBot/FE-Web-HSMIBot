import { 
  WallLine, 
  KeepoutZone, 
  SpeedZone, 
  TrafficLane, 
  Waypoint, 
  PatrolLink, 
  TextAnnotation, 
  DockStation, 
  CustomZone,
  FLOORPLAN_WALLS,
  WAREHOUSE_FLOORPLAN_WALLS
} from '../types';

export interface SlamMap {
  id: string;
  name: string;
  nameVI: string;
  description: string;
  descriptionVI: string;
  floor: string;
  floorVI: string;
  resolution: string;
  areaSqM: number;
  createdAt: string;
  lastUpdated: string;
  badgeType: 'industrial' | 'residential' | 'commercial';
  walls: WallLine[];
  keepoutZones: KeepoutZone[];
  speedZones: SpeedZone[];
  customZones: CustomZone[];
  trafficLanes: TrafficLane[];
  waypoints: Waypoint[];
  patrolLinks: PatrolLink[];
  annotations: TextAnnotation[];
  dockStations: DockStation[];
  robotPose: { x: number; y: number; heading: number; speed: number };
  agvPose: { x: number; y: number; heading: number };
}

// =========================================================================
// MAP 1: BIỆT THỰ MINI VILLA 8M X 5M (Mini Villa 8m x 5m Smart Floorplan)
// ĐỒNG BỘ VỚI MÀN HÌNH ĐIỀU HƯỚNG VÀ GIẢ LẬP WORKFLOW
// =========================================================================
export const MINI_VILLA_8X5_MAP: SlamMap = {
  id: 'map-mini-villa-8x5',
  name: 'Mini Villa 8m x 5m Smart Floorplan',
  nameVI: 'Mặt Bằng Biệt Thự Mini 8m × 5m',
  description: 'Synchronized residential AMR floorplan (8m x 5m) with 6 functional rooms, solid restricted restroom, charging dock, and autonomous Nav2 waypoints.',
  descriptionVI: 'Mặt bằng biệt thự mini 8m × 5m gồm 6 khu vực phòng, khu vực nhà vệ sinh hạn chế robot, trạm sạc và 5 điểm tuần tra.',
  floor: 'Ground Floor (Tầng Trệt)',
  floorVI: 'Tầng Trệt',
  resolution: '0.05m/px',
  areaSqM: 40,
  createdAt: '2026-10-04',
  lastUpdated: '10:00 Hôm nay',
  badgeType: 'residential',
  walls: [
    ...FLOORPLAN_WALLS,
    { id: 'vwall-wc', name: 'Rào chắn ảo Nhà Vệ Sinh', x1: 72, y1: 55, x2: 94, y2: 55, isVirtual: true, color: '#EF4444', thickness: 2.5 }
  ],
  keepoutZones: [
    { id: 'kz-wc', name: 'Cấm vào — Nhà vệ sinh', x: 72, y: 55, w: 22, h: 22, reason: 'Khu vực vệ sinh không cho robot đi vào' }
  ],
  speedZones: [
    { id: 'sz-entrance', name: 'Vùng giảm tốc cửa ra vào', x: 14, y: 34, w: 9, h: 12, maxSpeed: 0.25 }
  ],
  customZones: [
    { id: 'cz-garden', name: 'Sân Vườn (1m × 5m)', type: 'storage', x: 6, y: 22, w: 11, h: 55, color: '#10B981', description: 'Khu vực sân hiên trước nhà' },
    { id: 'cz-living', name: 'Phòng Khách (3m × 3m)', type: 'workstation', x: 17, y: 22, w: 33, h: 33, color: '#38BDF8', description: 'Phòng khách & Trạm sạc robot' },
    { id: 'cz-dining', name: 'Phòng Ăn (2m × 3m)', type: 'custom', x: 50, y: 22, w: 22, h: 33, color: '#94A3B8', description: 'Khu vực bàn ăn gia đình' },
    { id: 'cz-kitchen', name: 'Phòng Bếp (2m × 3m)', type: 'custom', x: 72, y: 22, w: 22, h: 33, color: '#F97316', description: 'Bếp nấu & cảm biến khí gas/nhiệt' },
    { id: 'cz-bed1', name: 'Phòng Ngủ 1 (3m × 2m)', type: 'workstation', x: 17, y: 55, w: 33, h: 22, color: '#818CF8', description: 'Phòng ngủ chính' },
    { id: 'cz-bed2', name: 'Phòng Ngủ 2 (2m × 2m)', type: 'workstation', x: 50, y: 55, w: 22, h: 22, color: '#8B5CF6', description: 'Phòng ngủ nhỏ' },
    { id: 'cz-wc', name: 'Nhà Vệ Sinh (Cấm vào)', type: 'storage', x: 72, y: 55, w: 22, h: 22, color: '#EF4444', description: 'Khu vực hạn chế robot đi vào' }
  ],
  trafficLanes: [
    { id: 'lane-main', name: 'Lối đi chính Khách – Ăn – Bếp', x1: 20, y1: 38, x2: 83, y2: 38, direction: 'bidirectional', width: 1.8 },
    { id: 'lane-bed', name: 'Lối đi xuống Phòng Ngủ', x1: 33, y1: 38, x2: 33, y2: 66, direction: 'bidirectional', width: 1.5 },
    { id: 'lane-garden', name: 'Lối ra Sân Vườn', x1: 20, y1: 38, x2: 12, y2: 38, direction: 'bidirectional', width: 1.5 }
  ],
  waypoints: [
    { id: 'wp-1', name: 'Điểm 1: Sân Vườn (Cửa Chính)', x: 12, y: 38, dwellSec: 5, action: 'Kiểm tra cửa ra vào' },
    { id: 'wp-2', name: 'Điểm 2: Phòng Khách (Khu Sofa)', x: 33, y: 38, dwellSec: 8, action: 'Quét camera toàn cảnh 360°' },
    { id: 'wp-3', name: 'Điểm 3: Phòng Bếp (Bếp Nấu)', x: 83, y: 38, dwellSec: 10, action: 'Kiểm tra cảm biến khí gas & nhiệt' },
    { id: 'wp-4', name: 'Điểm 4: Phòng Ngủ Chính', x: 33, y: 66, dwellSec: 6, action: 'Kiểm tra an ninh ban đêm' },
    { id: 'wp-5', name: 'Điểm 5: Trạm Sạc', x: 22, y: 28, dwellSec: 15, action: 'Tự động quay về trạm sạc pin' }
  ],
  patrolLinks: [
    { fromId: 'wp-1', toId: 'wp-2' },
    { fromId: 'wp-2', toId: 'wp-3' },
    { fromId: 'wp-3', toId: 'wp-4' },
    { fromId: 'wp-4', toId: 'wp-5' },
    { fromId: 'wp-5', toId: 'wp-1' }
  ],
  annotations: [],
  dockStations: [
    { id: 'dock-1', name: 'Trạm Sạc Chính (24V)', x: 22, y: 28, heading: 90, voltage: 24.8, status: 'available' }
  ],
  robotPose: { x: 22, y: 28, heading: 90, speed: 0.35 },
  agvPose: { x: 22, y: 28, heading: 90 }
};

// =========================================================================
// MAP 2: KHO LOGISTICS & PHÒNG SẠCH TẦNG 1 (Warehouse L1)
// =========================================================================
export const WAREHOUSE_MAP: SlamMap = {
  id: 'map-warehouse-l1',
  name: 'Logistics Warehouse & Cleanroom L1',
  nameVI: 'Kho Hàng & Phòng Sạch Tầng 1',
  description: 'Industrial facility with cleanrooms, automated assembly bays, high-voltage zones and AGV staging.',
  descriptionVI: 'Khu kho tầng 1 với phòng sạch, khu đệm hàng, trạm điện và làn di chuyển tự hành cho robot.',
  floor: 'Floor 1 (Production Hub)',
  floorVI: 'Tầng 1 (Khu Sản Xuất)',
  resolution: '0.05m/px',
  areaSqM: 540,
  createdAt: '2026-08-15',
  lastUpdated: '14:20 Hôm nay',
  badgeType: 'industrial',
  walls: [
    ...WAREHOUSE_FLOORPLAN_WALLS,
    { id: 'vwall-1', name: 'Rào chắn ảo khu vực A', x1: 34, y1: 60, x2: 44, y2: 68, isVirtual: true, color: '#F43F5E', thickness: 2.5 }
  ],
  keepoutZones: [
    { id: 'kz-1', name: 'Vùng cấm 01', x: 20, y: 70, w: 8, h: 8, reason: 'Khu vực tủ điện cao áp' },
    { id: 'kz-2', name: 'Vùng cấm 02', x: 74, y: 55, w: 10, h: 6, reason: 'Khu vực cẩu hàng trên cao' }
  ],
  speedZones: [
    { id: 'sz-1', name: 'Vùng giảm tốc A', x: 30, y: 50, w: 14, h: 10, maxSpeed: 0.3 }
  ],
  customZones: [
    { id: 'cz-1', name: 'Kệ chứa hàng 1', type: 'storage', x: 74, y: 70, w: 10, h: 12, color: '#10B981', description: 'Kệ hàng tự động mật độ cao' },
    { id: 'cz-2', name: 'Khu lắp ráp 2', type: 'workstation', x: 22, y: 35, w: 16, h: 10, color: '#38BDF8', description: 'Khu vực đóng gói bằng robot' }
  ],
  trafficLanes: [
    { id: 'lane-1', name: 'Lối đi chính 1', x1: 20, y1: 58, x2: 80, y2: 58, direction: 'bidirectional', width: 1.8 },
    { id: 'lane-2', name: 'Hành lang phía Bắc', x1: 50, y1: 34, x2: 50, y2: 82, direction: 'forward', width: 1.5 }
  ],
  waypoints: [
    { id: 'wp-1', name: 'Điểm 1 (Xuất phát)', x: 22, y: 58, dwellSec: 5, action: 'Quét mã vạch' },
    { id: 'wp-2', name: 'Điểm 2 (Ngã rẽ)', x: 50, y: 58, dwellSec: 0, action: 'Chuyển hướng di chuyển' },
    { id: 'wp-3', name: 'Điểm 3 (Bốc xếp)', x: 78, y: 58, dwellSec: 15, action: 'Nhận khay hàng' },
    { id: 'wp-4', name: 'Điểm 4 (Lưu kho)', x: 50, y: 38, dwellSec: 10, action: 'Trả khay hàng' }
  ],
  patrolLinks: [
    { fromId: 'wp-1', toId: 'wp-2' },
    { fromId: 'wp-2', toId: 'wp-3' },
    { fromId: 'wp-3', toId: 'wp-4' },
    { fromId: 'wp-4', toId: 'wp-1' }
  ],
  annotations: [
    { id: 'ann-1', text: 'PHÒNG SẠCH A', x: 25, y: 52, color: '#38BDF8', fontSize: 10 },
    { id: 'ann-2', text: 'TRUNG TÂM ĐIỀU PHỐI ROBOT', x: 50, y: 28, color: '#E2E8F0', fontSize: 11 },
    { id: 'ann-3', text: 'KHU ĐỆM HÀNG HÓA', x: 78, y: 50, color: '#38BDF8', fontSize: 10 },
    { id: 'ann-4', text: 'TỦ ĐIỆN CAO ÁP', x: 24, y: 69, color: '#F87171', fontSize: 9 }
  ],
  dockStations: [
    { id: 'dock-1', name: 'Trạm sạc nhanh 01 (48V)', x: 64, y: 84, heading: 0, voltage: 48.2, status: 'available' }
  ],
  robotPose: { x: 38, y: 58, heading: 90, speed: 0.45 },
  agvPose: { x: 74, y: 64, heading: 270 }
};

// =========================================================================
// MAP 2: BIỆT THỰ THÔNG MINH TẦNG TRỆT (Smart Villa Ground Floor)
// =========================================================================
const VILLA_WALLS: WallLine[] = [
  // Outer perimeter
  { id: 'vw_1', x1: 18, y1: 28, x2: 82, y2: 28 }, // Top
  { id: 'vw_2', x1: 82, y1: 28, x2: 82, y2: 84 }, // Right
  { id: 'vw_3', x1: 82, y1: 84, x2: 18, y2: 84 }, // Bottom
  { id: 'vw_4', x1: 18, y1: 84, x2: 18, y2: 28 }, // Left

  // Master Bedroom Divider (Top Left)
  { id: 'vw_5', x1: 18, y1: 52, x2: 40, y2: 52 },
  { id: 'vw_6', x1: 40, y1: 52, x2: 40, y2: 44 },
  { id: 'vw_7', x1: 40, y1: 36, x2: 40, y2: 28 }, // Doorway between 36 and 44

  // Guest Room / Home Office (Top Center)
  { id: 'vw_8', x1: 40, y1: 44, x2: 60, y2: 44 },
  { id: 'vw_9', x1: 60, y1: 44, x2: 60, y2: 28 },

  // Garden Patio Glass Partition (Top Right)
  { id: 'vw_10', x1: 60, y1: 52, x2: 82, y2: 52, color: '#38BDF8', thickness: 2 },

  // Foyer Entrance partition (Bottom Left)
  { id: 'vw_11', x1: 32, y1: 84, x2: 32, y2: 68 },
  { id: 'vw_12', x1: 32, y1: 68, x2: 24, y2: 68 },

  // Kitchen Island & Pantry Divider (Bottom Right)
  { id: 'vw_13', x1: 56, y1: 84, x2: 56, y2: 64 },
  { id: 'vw_14', x1: 56, y1: 64, x2: 74, y2: 64 },

  // Kitchen Island counter obstacle
  { id: 'vw_15', x1: 62, y1: 70, x2: 72, y2: 70 },
  { id: 'vw_16', x1: 72, y1: 70, x2: 72, y2: 76 },
  { id: 'vw_17', x1: 72, y1: 76, x2: 62, y2: 76 },
  { id: 'vw_18', x1: 62, y1: 76, x2: 62, y2: 70 },

  // Staircase structure
  { id: 'vw_19', x1: 42, y1: 56, x2: 48, y2: 56 },
  { id: 'vw_20', x1: 48, y1: 56, x2: 48, y2: 64 },
  { id: 'vw_21', x1: 48, y1: 64, x2: 42, y2: 64 },
  { id: 'vw_22', x1: 42, y1: 64, x2: 42, y2: 56 }
];

export const VILLA_MAP: SlamMap = {
  id: 'map-villa-ground',
  name: 'Smart Villa Ground Floor & Patio',
  nameVI: 'Biệt Thự Thông Minh Tầng Trệt & Sân Vườn',
  description: 'Luxury residential home with open-plan living, kitchen island, patio deck and stair drop-off protection.',
  descriptionVI: 'Nhà phố biệt thự cao cấp với phòng khách mở, đảo bếp, ban công hiên và cảm biến chống rơi cầu thang.',
  floor: 'Ground Floor (Living & Garden)',
  floorVI: 'Tầng Trệt (Phòng Khách & Vườn)',
  resolution: '0.04m/px',
  areaSqM: 320,
  createdAt: '2026-08-28',
  lastUpdated: '09:15 Hôm nay',
  badgeType: 'residential',
  walls: VILLA_WALLS,
  keepoutZones: [
    { id: 'vkz-1', name: 'Chắn an toàn cầu thang', x: 42, y: 56, w: 7, h: 9, reason: 'Nguy cơ rơi bậc cầu thang' },
    { id: 'vkz-2', name: 'Giới hạn mép hồ bơi', x: 68, y: 32, w: 11, h: 14, reason: 'Mép hồ bơi / Khu vực có nước' }
  ],
  speedZones: [
    { id: 'vsz-1', name: 'Chế độ đi chậm Phòng khách', x: 34, y: 64, w: 20, h: 16, maxSpeed: 0.25 }
  ],
  customZones: [
    { id: 'vcz-1', name: 'Phòng khách chính', type: 'workstation', x: 34, y: 66, w: 18, h: 14, color: '#38BDF8', description: 'Khu vực sinh hoạt chung gia đình' },
    { id: 'vcz-2', name: 'Khu bếp & Đảo bếp', type: 'custom', x: 60, y: 66, w: 18, h: 14, color: '#10B981', description: 'Khu vực nấu ăn và bếp từ' },
    { id: 'vcz-3', name: 'Hiên sân vườn', type: 'storage', x: 64, y: 32, w: 15, h: 16, color: '#F59E0B', description: 'Khu vực thư giãn ngoài trời' }
  ],
  trafficLanes: [
    { id: 'vlane-1', name: 'Lối sảnh vào Phòng khách', x1: 26, y1: 76, x2: 44, y2: 76, direction: 'bidirectional', width: 1.6 },
    { id: 'vlane-2', name: 'Lối Phòng khách ra Hiên vườn', x1: 44, y1: 76, x2: 68, y2: 48, direction: 'forward', width: 1.4 }
  ],
  waypoints: [
    { id: 'vwp-1', name: 'Điểm 1: Cửa chính', x: 26, y: 78, dwellSec: 5, action: 'Kiểm tra cửa ra vào' },
    { id: 'vwp-2', name: 'Điểm 2: Phòng khách', x: 44, y: 72, dwellSec: 8, action: 'Quan sát 360° phòng khách' },
    { id: 'vwp-3', name: 'Điểm 3: Bếp nấu', x: 66, y: 72, dwellSec: 12, action: 'Kiểm tra an toàn khí gas & nhiệt' },
    { id: 'vwp-4', name: 'Điểm 4: Cửa kính sân vườn', x: 70, y: 48, dwellSec: 6, action: 'Kiểm tra chốt cửa sân vườn' }
  ],
  patrolLinks: [
    { fromId: 'vwp-1', toId: 'vwp-2' },
    { fromId: 'vwp-2', toId: 'vwp-3' },
    { fromId: 'vwp-3', toId: 'vwp-4' },
    { fromId: 'vwp-4', toId: 'vwp-1' }
  ],
  annotations: [
    { id: 'vann-1', text: 'PHÒNG NGỦ CHÍNH', x: 28, y: 38, color: '#A855F7', fontSize: 10 },
    { id: 'vann-2', text: 'PHÒNG KHÁCH', x: 40, y: 76, color: '#38BDF8', fontSize: 11 },
    { id: 'vann-3', text: 'KHU BẾP', x: 64, y: 62, color: '#10B981', fontSize: 10 },
    { id: 'vann-4', text: 'SÂN VƯỜN', x: 68, y: 30, color: '#F59E0B', fontSize: 10 }
  ],
  dockStations: [
    { id: 'vdock-1', name: 'Trạm sạc thông minh (24V)', x: 22, y: 80, heading: 90, voltage: 24.8, status: 'available' }
  ],
  robotPose: { x: 44, y: 72, heading: 180, speed: 0.35 },
  agvPose: { x: 26, y: 74, heading: 0 }
};

// =========================================================================
// MAP 3: TÒA NHÀ VĂN PHÒNG CÔNG NGHỆ TẦNG 2 (Tech Corporate Office L2)
// =========================================================================
const OFFICE_WALLS: WallLine[] = [
  // Outer boundary
  { id: 'ow_1', x1: 16, y1: 26, x2: 84, y2: 26 },
  { id: 'ow_2', x1: 84, y1: 26, x2: 84, y2: 84 },
  { id: 'ow_3', x1: 84, y1: 84, x2: 16, y2: 84 },
  { id: 'ow_4', x1: 16, y1: 84, x2: 16, y2: 26 },

  // Server Room (Top-Left - Restricted)
  { id: 'ow_5', x1: 16, y1: 46, x2: 34, y2: 46 },
  { id: 'ow_6', x1: 34, y1: 46, x2: 34, y2: 26 },

  // Executive Boardroom (Top Center)
  { id: 'ow_7', x1: 38, y1: 46, x2: 62, y2: 46 },
  { id: 'ow_8', x1: 38, y1: 46, x2: 38, y2: 26 },
  { id: 'ow_9', x1: 62, y1: 46, x2: 62, y2: 26 },

  // Pantry & Coffee Bar (Top Right)
  { id: 'ow_10', x1: 66, y1: 48, x2: 84, y2: 48 },
  { id: 'ow_11', x1: 66, y1: 48, x2: 66, y2: 26 },

  // Main Reception area divider (Bottom Left)
  { id: 'ow_12', x1: 16, y1: 66, x2: 36, y2: 66 },
  { id: 'ow_13', x1: 36, y1: 66, x2: 36, y2: 84 },

  // Focus Meeting Pod (Bottom Right)
  { id: 'ow_14', x1: 68, y1: 66, x2: 84, y2: 66 },
  { id: 'ow_15', x1: 68, y1: 66, x2: 68, y2: 84 },

  // Central Open Desks Partition Lines (Low acoustic dividers)
  { id: 'ow_16', x1: 42, y1: 62, x2: 62, y2: 62, thickness: 1.5, color: '#64748B' },
  { id: 'ow_17', x1: 42, y1: 72, x2: 62, y2: 72, thickness: 1.5, color: '#64748B' }
];

export const OFFICE_MAP: SlamMap = {
  id: 'map-office-l2',
  name: 'Tech Office & Executive Boardroom L2',
  nameVI: 'Văn Phòng & Phòng Họp Tầng 2',
  description: 'Modern corporate workspace featuring open workstation clusters, glass meeting rooms, and secure server core.',
  descriptionVI: 'Không gian văn phòng với cụm bàn làm việc, phòng họp kính và phòng máy chủ bảo mật.',
  floor: 'Floor 2 (Corporate HQ)',
  floorVI: 'Tầng 2 (Khu Văn Phòng)',
  resolution: '0.05m/px',
  areaSqM: 680,
  createdAt: '2026-08-20',
  lastUpdated: '11:00 Hôm nay',
  badgeType: 'commercial',
  walls: OFFICE_WALLS,
  keepoutZones: [
    { id: 'okz-1', name: 'Phòng máy chủ (Cấm vào)', x: 18, y: 28, w: 14, h: 16, reason: 'Khu vực máy chủ bảo mật cao' }
  ],
  speedZones: [
    { id: 'osz-1', name: 'Khu làm việc yên tĩnh', x: 40, y: 56, w: 24, h: 22, maxSpeed: 0.25 }
  ],
  customZones: [
    { id: 'ocz-1', name: 'Cụm bàn làm việc mở', type: 'workstation', x: 40, y: 58, w: 24, h: 20, color: '#6366F1', description: 'Khu vực bàn làm việc nhân viên' },
    { id: 'ocz-2', name: 'Phòng họp lớn', type: 'custom', x: 40, y: 28, w: 20, h: 16, color: '#EC4899', description: 'Phòng họp trực tuyến' },
    { id: 'ocz-3', name: 'Quầy trà & Thư giãn', type: 'storage', x: 68, y: 28, w: 14, h: 18, color: '#10B981', description: 'Khu vực nghỉ ngơi và pha cà phê' }
  ],
  trafficLanes: [
    { id: 'olane-1', name: 'Hành lang trục chính', x1: 20, y1: 54, x2: 80, y2: 54, direction: 'bidirectional', width: 2.0 },
    { id: 'olane-2', name: 'Lối sảnh vào Phòng họp', x1: 36, y1: 74, x2: 50, y2: 48, direction: 'forward', width: 1.5 }
  ],
  waypoints: [
    { id: 'owp-1', name: 'Điểm 1: Quầy lễ tân', x: 26, y: 74, dwellSec: 5, action: 'Chào đón khách đến' },
    { id: 'owp-2', name: 'Điểm 2: Khu làm việc mở', x: 50, y: 66, dwellSec: 10, action: 'Kiểm tra môi trường làm việc' },
    { id: 'owp-3', name: 'Điểm 3: Cửa phòng họp', x: 50, y: 44, dwellSec: 6, action: 'Kiểm tra trạng thái phòng họp' },
    { id: 'owp-4', name: 'Điểm 4: Góc pha cà phê', x: 74, y: 38, dwellSec: 8, action: 'Kiểm tra vệ sinh quầy trà' }
  ],
  patrolLinks: [
    { fromId: 'owp-1', toId: 'owp-2' },
    { fromId: 'owp-2', toId: 'owp-3' },
    { fromId: 'owp-3', toId: 'owp-4' },
    { fromId: 'owp-4', toId: 'owp-1' }
  ],
  annotations: [
    { id: 'oann-1', text: 'PHÒNG MÁY CHỦ (CẤM VÀO)', x: 18, y: 36, color: '#EF4444', fontSize: 9 },
    { id: 'oann-2', text: 'PHÒNG HỌP LỚN', x: 42, y: 36, color: '#EC4899', fontSize: 10 },
    { id: 'oann-3', text: 'KHU LÀM VIỆC MỞ', x: 42, y: 66, color: '#6366F1', fontSize: 11 },
    { id: 'oann-4', text: 'QUẦY TRÀ & THƯ GIÃN', x: 70, y: 34, color: '#10B981', fontSize: 10 }
  ],
  dockStations: [
    { id: 'odock-1', name: 'Trạm sạc nhanh văn phòng', x: 24, y: 68, heading: 0, voltage: 48.0, status: 'available' }
  ],
  robotPose: { x: 50, y: 66, heading: 90, speed: 0.4 },
  agvPose: { x: 74, y: 54, heading: 180 }
};

export const INITIAL_SLAM_MAPS: SlamMap[] = [
  MINI_VILLA_8X5_MAP,
  WAREHOUSE_MAP,
  VILLA_MAP,
  OFFICE_MAP
];

/**
 * Creates a new SlamMap instance based on a chosen template or empty
 */
export function createNewSlamMapInstance(
  name: string,
  floor: string,
  template: 'blank' | 'warehouse' | 'villa' | 'office' = 'villa',
  areaSqM: number = 40
): SlamMap {
  const timestamp = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' Hôm nay';
  const id = `map-custom-${Date.now()}`;

  if (template === 'villa') {
    return {
      ...MINI_VILLA_8X5_MAP,
      id,
      name,
      nameVI: name,
      floor,
      floorVI: floor,
      createdAt: new Date().toISOString().slice(0, 10),
      lastUpdated: timestamp,
      areaSqM
    };
  }

  if (template === 'office') {
    return {
      ...OFFICE_MAP,
      id,
      name,
      nameVI: name,
      floor,
      floorVI: floor,
      createdAt: new Date().toISOString().slice(0, 10),
      lastUpdated: timestamp,
      areaSqM
    };
  }

  if (template === 'warehouse') {
    return {
      ...WAREHOUSE_MAP,
      id,
      name,
      nameVI: name,
      floor,
      floorVI: floor,
      createdAt: new Date().toISOString().slice(0, 10),
      lastUpdated: timestamp,
      areaSqM
    };
  }

  // Blank Map with basic outer boundary
  const blankWalls: WallLine[] = [
    { id: `bw_1_${id}`, x1: 20, y1: 30, x2: 80, y2: 30 },
    { id: `bw_2_${id}`, x1: 80, y1: 30, x2: 80, y2: 80 },
    { id: `bw_3_${id}`, x1: 80, y1: 80, x2: 20, y2: 80 },
    { id: `bw_4_${id}`, x1: 20, y1: 80, x2: 20, y2: 30 }
  ];

  return {
    id,
    name,
    nameVI: name,
    description: 'Fresh SLAM mapping environment ready for real-time Cartographer 2D LiDAR exploration.',
    descriptionVI: 'Bản đồ trống mới khởi tạo, sẵn sàng để robot di chuyển và tự động quét mặt bằng.',
    floor,
    floorVI: floor,
    resolution: '0.05m/px',
    areaSqM,
    createdAt: new Date().toISOString().slice(0, 10),
    lastUpdated: timestamp,
    badgeType: 'industrial',
    walls: blankWalls,
    keepoutZones: [],
    speedZones: [],
    customZones: [
      { id: `bcz_1_${id}`, name: 'Khu vực thăm dò', type: 'workstation', x: 24, y: 34, w: 52, h: 42, color: '#38BDF8', description: 'Vùng robot đang quét bản đồ' }
    ],
    trafficLanes: [
      { id: `blane_1_${id}`, name: 'Lối đi mặc định', x1: 25, y1: 55, x2: 75, y2: 55, direction: 'bidirectional', width: 1.8 }
    ],
    waypoints: [
      { id: `bwp_1_${id}`, name: 'Điểm 1 (Xuất phát)', x: 30, y: 55, dwellSec: 5, action: 'Hiệu chỉnh ban đầu' },
      { id: `bwp_2_${id}`, name: 'Điểm 2 (Trung tâm)', x: 50, y: 55, dwellSec: 5, action: 'Quan sát 360°' },
      { id: `bwp_3_${id}`, name: 'Điểm 3 (Góc xa)', x: 70, y: 55, dwellSec: 5, action: 'Kiểm tra chu vi' }
    ],
    patrolLinks: [
      { fromId: `bwp_1_${id}`, toId: `bwp_2_${id}` },
      { fromId: `bwp_2_${id}`, toId: `bwp_3_${id}` },
      { fromId: `bwp_3_${id}`, toId: `bwp_1_${id}` }
    ],
    annotations: [
      { id: `bann_1_${id}`, text: 'KHU VỰC QUÉT BẢN ĐỒ MỚI', x: 38, y: 35, color: '#38BDF8', fontSize: 11 }
    ],
    dockStations: [
      { id: `bdock_1_${id}`, name: 'Trạm sạc gốc', x: 26, y: 76, heading: 0, voltage: 48.0, status: 'available' }
    ],
    robotPose: { x: 30, y: 55, heading: 90, speed: 0.35 },
    agvPose: { x: 60, y: 55, heading: 270 }
  };
}
