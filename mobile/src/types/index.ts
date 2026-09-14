export type MobileLanguage = 'vi' | 'en';
export type MobileUserRole = 'admin' | 'member'; // 'admin' = Homeowner / Gia chủ, 'member' = Family member

export interface MobileUserProfile {
  id: string;
  name: string;
  email: string;
  role: MobileUserRole;
  avatar: string;
  phone: string;
  robotId: string;
  robotName: string;
  memberSince: string;
  twoFactorEnabled: boolean;
  relationship?: string; // e.g. "Vợ / Spouse", "Con trai / Son", "Bà / Grandmother"
  accessLevel?: 'full' | 'view_only' | 'standard';
  lastActive?: string;
}

export type MobileTabId = 
  | 'home' 
  | 'camera' 
  | 'map' 
  | 'map_edit'
  | 'incidents' 
  | 'incident_detail'
  | 'settings' 
  | 'fire_matrix'
  | 'profile' 
  | 'change_password' 
  | 'language_select'
  | 'members_list'
  | 'member_detail';

export interface IncidentRecord {
  id: string;
  type: 'security' | 'fire' | 'system' | 'patrol';
  titleVI: string;
  titleEN: string;
  timeVI: string;
  timeEN: string;
  zoneVI: string;
  zoneEN: string;
  level: 'critical' | 'warning' | 'info';
  thumbnail: string;
  videoClipUrl?: string;
  confidence?: string;
  detectionTypeVI?: string;
  detectionTypeEN?: string;
  faceMatchVI?: string;
  faceMatchEN?: string;
  poseX?: number;
  poseY?: number;
  speed?: number;
  temp?: number;
  battery?: number;
  timeline?: {
    time: string;
    titleVI: string;
    titleEN: string;
    descVI: string;
    descEN: string;
    color: string;
  }[];
}

export interface MapZone {
  id: string;
  name: string;
  type: 'patrol_allowed' | 'restricted' | 'dock';
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  width: number; // percentage
  height: number; // percentage
  color?: string;
}

export interface MapWall {
  id: string;
  name: string;
  type: 'scanned' | 'custom'; // 'scanned' (LiDAR mapped) vs 'custom' (User created)
  x: number; // percentage left 0-100
  y: number; // percentage top 0-100
  width: number; // percentage width 0-100
  height: number; // percentage height 0-100
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}

export interface Waypoint {
  id: string;
  nameVI: string;
  nameEN: string;
  x: number;
  y: number;
  zoneId?: string;
  status: 'visited' | 'target' | 'pending';
}

export interface RobotPosition {
  x: number;
  y: number;
  heading: number;
  state: 'idle' | 'navigating' | 'charging' | 'patrolling';
}

export interface MobileNotificationItem {
  id: string;
  titleVI: string;
  titleEN: string;
  descVI: string;
  descEN: string;
  timestamp: string;
  zoneVI: string;
  zoneEN: string;
  type: 'security' | 'fire' | 'system' | 'patrol';
  read: boolean;
}
