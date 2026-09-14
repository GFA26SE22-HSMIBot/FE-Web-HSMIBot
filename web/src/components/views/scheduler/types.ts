import { PatrolSchedule } from '../../../types';
import { INITIAL_WORKFLOWS } from './workflow/initialData';

export const INITIAL_SCHEDULES: PatrolSchedule[] = [
  {
    id: 'sch_1',
    workflowId: 'wf_night_security',
    workflowName: 'Night Security Sweep',
    nameVI: 'Tuần Tra Ban Đêm Sentry',
    nameEN: 'Night Security Sweep',
    triggerType: 'time',
    triggerDisplayVI: '01:00 AM Hàng Ngày',
    triggerDisplayEN: '01:00 AM Daily',
    time: '01:00 AM',
    frequencyVI: 'Hằng ngày (Mon-Sun)',
    frequencyEN: 'Daily (Mon-Sun)',
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    zonesVI: ['Phòng Khách', 'Bếp', 'Cửa Chính', 'Trạm Sạc'],
    zonesEN: ['Living Room', 'Kitchen', 'Main Door', 'Dock'],
    routeNameVI: 'Tuyến Vành Đai Toàn Bộ Nhà • 4 Điểm',
    routeNameEN: 'Full Perimeter Loop • 4 Waypoints',
    waypointsCount: 4,
    active: true,
    mode: 'stealth',
    lastRun: 'Hôm nay 01:00',
    nextRun: 'Đêm nay 01:00',
    steps: INITIAL_WORKFLOWS.find(w => w.id === 'wf_night_security')?.steps || []
  },
  {
    id: 'sch_2',
    workflowId: 'wf_away_patrol',
    workflowName: 'Kịch Bản Vắng Nhà: Chống Đột Nhập',
    nameVI: 'Tuần Tra Chế Độ Vắng Nhà',
    nameEN: 'Away Mode Auto-Loop',
    triggerType: 'away_mode',
    triggerDisplayVI: 'Khi Bật Vắng Nhà (Mỗi 2h)',
    triggerDisplayEN: 'On Away Trigger (Every 2h)',
    time: 'Mỗi 2 giờ',
    frequencyVI: 'Tự động khi vắng nhà',
    frequencyEN: 'Away Mode Auto (Every 2h)',
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    zonesVI: ['Cửa Chính', 'Ban Công', 'Phòng Khách', 'Trạm Sạc'],
    zonesEN: ['Main Door', 'Balcony', 'Living Room', 'Dock'],
    routeNameVI: 'Tuyến Chống Đột Nhập Nhanh • 4 Điểm',
    routeNameEN: 'Fast Deterrent Path • 4 Waypoints',
    waypointsCount: 4,
    active: true,
    mode: 'deterrent',
    lastRun: '2 giờ trước',
    nextRun: 'Trong 42 phút',
    steps: INITIAL_WORKFLOWS.find(w => w.id === 'wf_away_patrol')?.steps || []
  },
  {
    id: 'sch_3',
    workflowId: 'wf_fire_security',
    workflowName: 'Tuần Tra Toàn Diện & Kiểm Tra Cháy Nổ',
    nameVI: 'Kiểm Tra An Toàn Bếp & Khói Chiều',
    nameEN: 'Afternoon Kitchen & Hazard Check',
    triggerType: 'time',
    triggerDisplayVI: '03:30 PM (Thứ 7, CN)',
    triggerDisplayEN: '03:30 PM (Sat, Sun)',
    time: '03:30 PM',
    frequencyVI: 'Cuối tuần (T7, CN)',
    frequencyEN: 'Weekends (Sat-Sun)',
    days: ['Sat', 'Sun'],
    zonesVI: ['Khu Bếp', 'Bàn Ăn', 'Trạm Sạc'],
    zonesEN: ['Kitchen', 'Dining', 'Dock'],
    routeNameVI: 'Tuyến Kiểm Tra Cảm Biến Khói & Gas • 3 Điểm',
    routeNameEN: 'Thermal & MQ-2 Gas Loop • 3 Waypoints',
    waypointsCount: 3,
    active: true,
    mode: 'quick',
    lastRun: 'Chủ nhật trước',
    nextRun: 'Thứ 7 tuần này 15:30',
    steps: INITIAL_WORKFLOWS.find(w => w.id === 'wf_fire_security')?.steps || []
  },
  {
    id: 'sch_4',
    workflowId: 'wf_service_delivery',
    workflowName: 'Phục Vụ: Giao Nước & Hộp Thuốc',
    nameVI: 'Giao Nước & Hộp Thuốc Cho Người Cao Tuổi',
    nameEN: 'Water & Medicine Delivery Loop',
    triggerType: 'time',
    triggerDisplayVI: '20:00 PM Hàng Đêm',
    triggerDisplayEN: '08:00 PM Daily',
    time: '08:00 PM',
    frequencyVI: 'Hằng ngày (Mon-Sun)',
    frequencyEN: 'Daily (Mon-Sun)',
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    zonesVI: ['Trạm Sạc', 'Bếp', 'Phòng Khách', 'Phòng Ngủ'],
    zonesEN: ['Dock', 'Kitchen', 'Living Room', 'Bedroom'],
    routeNameVI: 'Tuyến Phục Vụ Nhu Yếu Phẩm • 4 Điểm',
    routeNameEN: 'Service Delivery Path • 4 Waypoints',
    waypointsCount: 4,
    active: false,
    mode: 'stealth',
    lastRun: 'Hôm qua 20:00',
    nextRun: 'Tạm ngưng',
    steps: INITIAL_WORKFLOWS.find(w => w.id === 'wf_service_delivery')?.steps || []
  }
];

export interface ExecutionStepItem {
  id: string;
  order: number;
  type: string;
  nameVI: string;
  nameEN: string;
  endpointVI: string;
  endpointEN: string;
  status: 'completed' | 'running' | 'paused' | 'pending' | 'failed' | 'skipped';
  dwellSeconds: number;
  speedLimit: number;
  scanMode?: string;
  injectedByOperator?: boolean;
  timestamp?: string;
  detailVI?: string;
  detailEN?: string;
  conditionEval?: {
    gasPpm?: number;
    tempCelsius?: number;
    result: 'NORMAL' | 'ALERT' | 'UNKNOWN';
  };
}

export interface RuntimeOverrideItem {
  id: string;
  executionId: string;
  stepOrder: number;
  parameter: string;
  previousValue: string;
  newValue: string;
  operatorId: string;
  timestamp: string;
}

export interface OperatorInterventionItem {
  id: string;
  executionId: string;
  type: 'PAUSE' | 'RESUME' | 'RETRY_STEP' | 'SKIP_STEP' | 'RESTART_STEP' | 'MARK_COMPLETE' | 'MARK_FAILED' | 'GO_TO_LOCATION' | 'ADD_INSPECTION' | 'BRANCH_OVERRIDE' | 'EMERGENCY_STOP';
  stepOrder?: number;
  operatorId: string;
  timestamp: string;
  status: 'APPLIED' | 'FAILED';
  descriptionVI: string;
  descriptionEN: string;
}

export interface OperatorActivityLogItem {
  id: string;
  timestamp: string;
  actionVI: string;
  actionEN: string;
  stepOrder?: number;
  previousValue?: string;
  newValue?: string;
  resultVI: string;
  resultEN: string;
  operatorId: string;
  badgeType?: 'info' | 'warning' | 'danger' | 'success';
}

export interface ExecutionState {
  missionId: string;
  scheduleId?: string;
  workflowId?: string;
  titleVI: string;
  titleEN: string;
  workflowName: string;
  robotId: string;
  robotName?: string;
  status: 'running' | 'paused' | 'returning' | 'completed' | 'failed';
  currentStepIndex: number;
  totalSteps: number;
  currentStepNameVI: string;
  currentStepNameEN: string;
  batteryPercent: number;
  speedMps: number;
  elapsedSeconds: number;
  estRemainingSeconds: number;
  mode: 'stealth' | 'deterrent' | 'quick';
  stepProgressPercent: number;
  startedAt?: string;
  steps?: ExecutionStepItem[];
  runtimeOverrides?: RuntimeOverrideItem[];
  operatorInterventions?: OperatorInterventionItem[];
  activityLogs?: OperatorActivityLogItem[];
  sensorData?: {
    gasPpm: number;
    tempCelsius: number;
    condition: 'NORMAL' | 'ALERT' | 'UNKNOWN';
    lastSampleTime: string;
  };
}

export interface ExecutionHistoryItem {
  id: string;
  scheduleId?: string;
  workflowId?: string;
  titleVI: string;
  titleEN: string;
  workflowName: string;
  robotId: string;
  startTime: string;
  duration: string;
  status: 'SUCCESS' | 'WARNING' | 'ABORTED';
  completedSteps: number;
  totalSteps: number;
  triggerType: 'schedule' | 'manual' | 'sensor_event';
  summaryVI: string;
  summaryEN: string;
}

export const INITIAL_EXECUTION_STATE: ExecutionState = {
  missionId: '#1024',
  scheduleId: 'sch_1',
  workflowId: 'wf_night_security',
  titleVI: 'Tuần Tra Ban Đêm Sentry',
  titleEN: 'Night Security Sweep',
  workflowName: 'Night Security Sweep',
  robotId: 'OTTO-AMR-01',
  robotName: 'OTTO-AMR-01 (Smart Autonomous Sentry)',
  status: 'running',
  currentStepIndex: 3,
  totalSteps: 5,
  currentStepNameVI: 'Điểm 3: Cửa Chính - Quét Chuyển Động PIR & Chụp Ảnh',
  currentStepNameEN: 'Waypoint 3: Main Entrance Door (PIR Scan & Snapshot)',
  batteryPercent: 88,
  speedMps: 0.35,
  elapsedSeconds: 245,
  estRemainingSeconds: 165,
  mode: 'stealth',
  stepProgressPercent: 60,
  startedAt: '22:03',
  sensorData: {
    gasPpm: 85,
    tempCelsius: 31.5,
    condition: 'NORMAL',
    lastSampleTime: '22:05:10'
  },
  steps: [
    {
      id: 'step_1',
      order: 1,
      type: 'SECURITY_SCAN',
      nameVI: 'Kiểm tra an ninh phòng ngủ & xác thực',
      nameEN: 'Security Scan',
      endpointVI: 'Phòng Ngủ',
      endpointEN: 'Master Bedroom',
      status: 'completed',
      dwellSeconds: 15,
      speedLimit: 0.4,
      scanMode: '180°',
      timestamp: '22:03:45',
      detailVI: 'Xác thực FaceNet: Gia chủ đã vào phòng, môi trường an toàn',
      detailEN: 'FaceNet verified: Homeowner resting, environment safe'
    },
    {
      id: 'step_2',
      order: 2,
      type: 'SECURITY_SCAN',
      nameVI: 'Quét toàn cảnh phòng khách 360°',
      nameEN: 'Living Room 360° Scan',
      endpointVI: 'Phòng Khách',
      endpointEN: 'Living Room',
      status: 'completed',
      dwellSeconds: 20,
      speedLimit: 0.4,
      scanMode: '360°',
      timestamp: '22:04:30',
      detailVI: 'Camera 360°: Không phát hiện chuyển động khả nghi',
      detailEN: 'Camera 360°: No suspicious movement detected'
    },
    {
      id: 'step_3',
      order: 3,
      type: 'SECURITY_SCAN',
      nameVI: 'Tuần tra an ninh Cửa Chính (Quét PIR & Cửa)',
      nameEN: 'Main Entrance Door',
      endpointVI: 'Cửa Chính',
      endpointEN: 'Main Entrance Door',
      status: 'running',
      dwellSeconds: 10,
      speedLimit: 0.35,
      scanMode: '360°',
      timestamp: '22:05:10',
      detailVI: 'Đang quét cảm biến PIR và xác thực then chốt cửa',
      detailEN: 'Scanning PIR sensors and checking deadbolt status'
    },
    {
      id: 'step_4',
      order: 4,
      type: 'CONDITIONAL_BRANCH',
      nameVI: 'Đánh giá nguy cơ rò khí gas & cháy nổ FLIR',
      nameEN: 'Fire Risk Evaluation',
      endpointVI: 'Khu Bếp',
      endpointEN: 'Kitchen',
      status: 'pending',
      dwellSeconds: 25,
      speedLimit: 0.5,
      detailVI: 'Chờ lấy mẫu khí gas MQ-2 và đo thân nhiệt FLIR',
      detailEN: 'Pending MQ-2 gas sampling and FLIR thermal sweep',
      conditionEval: {
        gasPpm: 85,
        tempCelsius: 31.5,
        result: 'NORMAL'
      }
    },
    {
      id: 'step_5',
      order: 5,
      type: 'DOCK_CHARGE',
      nameVI: 'Trở về trạm sạc tự động & chẩn đoán ROS2',
      nameEN: 'Return to Dock',
      endpointVI: 'Trạm Sạc',
      endpointEN: 'Charging Station',
      status: 'pending',
      dwellSeconds: 60,
      speedLimit: 0.5,
      detailVI: 'Tiếp cận dock sạc và chạy tự kiểm tra pin',
      detailEN: 'Approach charging station and run self-test'
    }
  ],
  runtimeOverrides: [],
  operatorInterventions: [],
  activityLogs: [
    {
      id: 'act_1',
      timestamp: '22:03:00',
      actionVI: 'Khởi chạy phiên thực thi #1024 từ Lịch tuần tra',
      actionEN: 'Dispatched execution #1024 from Patrol Schedule',
      resultVI: 'Robot OTTO-AMR-01 xuất phát từ trạm sạc',
      resultEN: 'Robot OTTO-AMR-01 departed from dock',
      operatorId: 'Auto-Scheduler',
      badgeType: 'info'
    },
    {
      id: 'act_2',
      timestamp: '22:03:45',
      actionVI: 'Hoàn thành Bước 1: Quét an ninh phòng ngủ',
      actionEN: 'Completed Step 1: Security Scan',
      stepOrder: 1,
      resultVI: 'Đạt yêu cầu an toàn',
      resultEN: 'Safety verified',
      operatorId: 'OTTO-AMR-01',
      badgeType: 'success'
    },
    {
      id: 'act_3',
      timestamp: '22:04:30',
      actionVI: 'Hoàn thành Bước 2: Quét toàn cảnh phòng khách 360°',
      actionEN: 'Completed Step 2: Living Room 360° Scan',
      stepOrder: 2,
      resultVI: 'Không có chuyển động lạ',
      resultEN: 'No abnormal motion',
      operatorId: 'OTTO-AMR-01',
      badgeType: 'success'
    },
    {
      id: 'act_4',
      timestamp: '22:05:10',
      actionVI: 'Bắt đầu Bước 3: Cửa Chính',
      actionEN: 'Started Step 3: Main Entrance Door',
      stepOrder: 3,
      resultVI: 'Đang thực thi quét cảm biến PIR',
      resultEN: 'Executing PIR sensor sweeps',
      operatorId: 'OTTO-AMR-01',
      badgeType: 'info'
    }
  ]
};

export const INITIAL_EXECUTION_HISTORY: ExecutionHistoryItem[] = [
  {
    id: 'hist_01',
    scheduleId: 'sch_3',
    workflowId: 'wf_away_security',
    titleVI: 'Tuần Tra Vắng Nhà',
    titleEN: 'Away Mode Sweep',
    workflowName: 'Kịch Bản Vắng Nhà',
    robotId: 'OTTO-AMR-01',
    startTime: 'Hôm nay, 08:30',
    duration: '6m 12s',
    status: 'SUCCESS',
    completedSteps: 4,
    totalSteps: 4,
    triggerType: 'schedule',
    summaryVI: 'Hoàn tất 4/4 điểm dừng. Không phát hiện chuyển động bất thường.',
    summaryEN: 'Completed 4/4 waypoints. No abnormal motions detected.'
  },
  {
    id: 'hist_02',
    scheduleId: 'sch_2',
    workflowId: 'wf_fire_security',
    titleVI: 'Kiểm Tra Bếp Trưa & Cảm Biến Gas',
    titleEN: 'Kitchen Gas & Smoke Inspection',
    workflowName: 'Tuần Tra Toàn Diện & Kiểm Tra Cháy Nổ',
    robotId: 'OTTO-AMR-01',
    startTime: 'Hôm nay, 12:00',
    duration: '4m 50s',
    status: 'SUCCESS',
    completedSteps: 3,
    totalSteps: 3,
    triggerType: 'schedule',
    summaryVI: 'Nhiệt độ bếp 28.4°C, nồng độ gas 110 ppm (trong ngưỡng an toàn).',
    summaryEN: 'Kitchen temp 28.4°C, gas 110 ppm (within safe limits).'
  },
  {
    id: 'hist_03',
    scheduleId: 'sch_1',
    workflowId: 'wf_night_security',
    titleVI: 'Tuần Tra Ban Đêm Sentry (Thủ công)',
    titleEN: 'Night Security Sweep (Manual)',
    workflowName: 'Night Security Sweep',
    robotId: 'OTTO-AMR-01',
    startTime: 'Hôm qua, 23:45',
    duration: '7m 05s',
    status: 'SUCCESS',
    completedSteps: 5,
    totalSteps: 5,
    triggerType: 'manual',
    summaryVI: 'Đã kích hoạt bằng nút Chạy Ngay. Tất cả các cửa đóng an toàn.',
    summaryEN: 'Triggered via Run Now. All doors secured.'
  }
];
