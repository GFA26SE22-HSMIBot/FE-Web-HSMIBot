import { SecurityIncident } from '../../../types';

/**
 * Data Model for Environmental & Ambient Sensors Overview
 * Ready to be mapped from Backend Telemetry / ROS2 sensor topics
 */
export interface DashboardEnvironmentData {
  temperatureC: number;
  temperatureStatus: 'optimal' | 'warning' | 'critical';
  gasMq2Ppm: number;
  gasStatus: 'safe' | 'warning' | 'critical';
  soundNoiseDb: number;
  soundStatus: 'quiet' | 'normal' | 'loud';
  airQualityAqi: number;
  airQualityStatus: 'clean' | 'moderate' | 'unhealthy';
}

/**
 * AI Bounding Box detection model from Camera Edge AI / NPU inference
 */
export interface AiDetectionBox {
  id: string;
  classType: 'person' | 'domestic_pet' | 'hazard' | 'vehicle';
  labelKey?: string;
  confidencePct: number;
  metadataTag: string;
  boxStyles: {
    top?: string;
    left?: string;
    right?: string;
    bottom?: string;
    width: string;
    height: string;
    borderColor: string;
    badgeBg: string;
    glowShadow: string;
  };
}

/**
 * Live Camera Preview telemetry and OSD metadata
 */
export interface DashboardCameraPreviewData {
  fps: number;
  codec: string;
  recordingDuration: string;
  slamPose: {
    x: number;
    y: number;
    thetaDeg: number;
  };
  lidarPointsRate: number;
  detections: AiDetectionBox[];
}

/**
 * LiDAR mini-radar overview data
 */
export interface DashboardLidarOverviewData {
  scanFrequencyHz: number;
  nearestObstacleDistanceM: number;
  safetyStatus: 'safe' | 'warning' | 'danger';
}

/**
 * Quick patrol navigation route command items
 */
export interface DashboardQuickRouteItem {
  id: string;
  labelVI: string;
  labelEN: string;
  targetZone: string;
  recommendedSpeed: number;
}

/**
 * Sensor hub summary data
 */
export interface DashboardSensorsSummaryData {
  gasMq2Ppm: number;
  gasLimitPpm: number;
  kitchenTempC: number;
  maxSafeTempC: number;
}

/**
 * Schedule widget summary data
 */
export interface DashboardScheduleSummaryData {
  nextPatrolTime: string;
  countdownMinutes: number;
  routeTitleVI: string;
  routeTitleEN: string;
  routeLocationVI: string;
  routeLocationEN: string;
  estimatedDurationMins: number;
  dispatchZoneVI: string;
  dispatchZoneEN: string;
}

// ==========================================
// DEFAULT MOCK DATA REPOSITORIES (PHASE 1)
// ==========================================

export const DEFAULT_DASHBOARD_ENVIRONMENT: DashboardEnvironmentData = {
  temperatureC: 24.8,
  temperatureStatus: 'optimal',
  gasMq2Ppm: 18,
  gasStatus: 'safe',
  soundNoiseDb: 38,
  soundStatus: 'quiet',
  airQualityAqi: 18,
  airQualityStatus: 'clean'
};

export const DEFAULT_CAMERA_PREVIEW: DashboardCameraPreviewData = {
  fps: 30,
  codec: 'H.265',
  recordingDuration: '00:42:19',
  slamPose: {
    x: 4.12,
    y: 8.94,
    thetaDeg: 124
  },
  lidarPointsRate: 18400,
  detections: [
    {
      id: '1',
      classType: 'person',
      confidencePct: 98.6,
      metadataTag: 'DIST: 2.14m • AUTH VIP',
      boxStyles: {
        top: '16%',
        left: '28%',
        width: '11rem',
        height: '18rem',
        borderColor: 'border-emerald-400',
        badgeBg: 'bg-emerald-500',
        glowShadow: 'shadow-[0_0_12px_rgba(52,211,153,0.4)]'
      }
    },
    {
      id: 'pet_01',
      classType: 'domestic_pet',
      confidencePct: 94.2,
      metadataTag: 'GOLDEN RETRIEVER',
      boxStyles: {
        bottom: '12%',
        right: '36%',
        width: '8rem',
        height: '7rem',
        borderColor: 'border-sky-400',
        badgeBg: 'bg-sky-500',
        glowShadow: 'shadow-[0_0_10px_rgba(56,189,248,0.4)]'
      }
    }
  ]
};

export const DEFAULT_LIDAR_OVERVIEW: DashboardLidarOverviewData = {
  scanFrequencyHz: 25,
  nearestObstacleDistanceM: 0.82,
  safetyStatus: 'safe'
};

export const DEFAULT_QUICK_ROUTES: DashboardQuickRouteItem[] = [
  {
    id: 'living_room',
    labelVI: 'Phòng khách (Khu A)',
    labelEN: 'Living Room (Zone A)',
    targetZone: 'Living Room (Zone A)',
    recommendedSpeed: 0.35
  },
  {
    id: 'kitchen',
    labelVI: 'Bếp ăn & Ban công',
    labelEN: 'Kitchen & Balcony',
    targetZone: 'Kitchen & Balcony',
    recommendedSpeed: 0.35
  },
  {
    id: 'perimeter',
    labelVI: 'Tuần tra toàn bộ chu vi',
    labelEN: 'Full Perimeter Sweep',
    targetZone: 'Full Perimeter Sweep',
    recommendedSpeed: 0.4
  }
];

export const DEFAULT_SENSORS_OVERVIEW: DashboardSensorsSummaryData = {
  gasMq2Ppm: 18,
  gasLimitPpm: 250,
  kitchenTempC: 24.8,
  maxSafeTempC: 45
};

export const DEFAULT_SCHEDULE_OVERVIEW: DashboardScheduleSummaryData = {
  nextPatrolTime: '22:00',
  countdownMinutes: 45,
  routeTitleVI: 'Tuần tra An ninh Ban đêm (Night Security Sweep)',
  routeTitleEN: 'Night Guard Security Sweep',
  routeLocationVI: 'Phòng khách, Bếp, Cửa chính',
  routeLocationEN: 'Living Room, Kitchen, Main Entrance',
  estimatedDurationMins: 12,
  dispatchZoneVI: 'Tuyến Vành Đai Ban Đêm',
  dispatchZoneEN: 'Night Perimeter Sweep'
};

export const DEFAULT_DASHBOARD_INCIDENTS: SecurityIncident[] = [
  {
    id: 'inc_demo_1',
    severity: 'danger',
    titleVI: 'Phát hiện Chuyển động Lạ tại Cửa Ban Công',
    titleEN: 'Unauthorized Motion Detected at Balcony Door',
    descVI: 'AI phát hiện hình thể người lạ đứng gần cửa sổ ban công lúc 02:14 sáng.',
    descEN: 'Neural vision identified unknown humanoid figure lingering near balcony door.',
    timestamp: '10 mins ago',
    zoneVI: 'Ban Công Tầng 1',
    zoneEN: 'Balcony 1st Floor',
    snapshotType: 'person',
    resolved: false
  },
  {
    id: 'inc_demo_2',
    severity: 'warning',
    titleVI: 'Cảnh Báo Nhiệt Độ Cục Bộ Khu Vực Bếp',
    titleEN: 'Thermal Anomaly Detected in Kitchen Zone',
    descVI: 'Cảm biến hồng ngoại ghi nhận nhiệt độ tăng đột biến 48°C gần bếp nấu.',
    descEN: 'Infrared sensor flagged sudden 48°C heat plume near cooktop.',
    timestamp: '25 mins ago',
    zoneVI: 'Khu Vực Bếp Ăn',
    zoneEN: 'Kitchen Cooking Island',
    snapshotType: 'fire',
    resolved: false
  },
  {
    id: 'inc_demo_3',
    severity: 'safe',
    titleVI: 'Hoàn Thành Tuần Tra Chu Vi Ban Đêm',
    titleEN: 'Night Security Sweep Patrol Completed',
    descVI: 'Robot hoàn tất lộ trình 4 điểm kiểm tra, không có bất thường.',
    descEN: 'AMR successfully patrolled all 4 perimeter checkpoints with 0 hazards.',
    timestamp: '1 hour ago',
    zoneVI: 'Toàn Bộ Mặt Bằng',
    zoneEN: 'Full Ground Perimeter',
    snapshotType: 'system',
    resolved: true
  }
];
