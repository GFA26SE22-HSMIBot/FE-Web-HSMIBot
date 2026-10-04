/**
 * Workflow and Mission Data Model & Step Types
 * Fleet Management / Workflow Orchestrator (OTTO Motors Standard)
 */

export type StepType = 
  | 'NAVIGATE'
  | 'SECURITY_SCAN'
  | 'ENVIRONMENT_SENSE'
  | 'INTERACT_ALERT'
  | 'SERVICE_DELIVER'
  | 'CONDITIONAL_BRANCH'
  | 'DOCK_CHARGE';

export interface StepTypeMeta {
  type: StepType;
  labelVI: string;
  labelEN: string;
  category: 'Navigation' | 'Security' | 'Environment' | 'Interaction' | 'Service' | 'Logic' | 'Robot';
  badgeClass: string;
  descriptionVI: string;
  descriptionEN: string;
}

export const STEP_TYPE_METAS: Record<StepType, StepTypeMeta> = {
  NAVIGATE: {
    type: 'NAVIGATE',
    labelVI: 'Điều hướng',
    labelEN: 'Navigate',
    category: 'Navigation',
    badgeClass: 'bg-[#F1F5F9] text-[#334155] border border-[#CBD5E1]',
    descriptionVI: 'Di chuyển đến tọa độ đích với tốc độ và dung sai tiếp cận',
    descriptionEN: 'Navigate to target endpoint with speed limit'
  },
  SECURITY_SCAN: {
    type: 'SECURITY_SCAN',
    labelVI: 'Quét an ninh',
    labelEN: 'Security Scan',
    category: 'Security',
    badgeClass: 'bg-[#EEF2FF] text-[#4F46E5] border border-[#C7D2FE]',
    descriptionVI: 'Quét camera quan sát, nhận diện khuôn mặt và phát hiện người lạ',
    descriptionEN: 'Camera vision sweep, Face ID and stranger detection'
  },
  ENVIRONMENT_SENSE: {
    type: 'ENVIRONMENT_SENSE',
    labelVI: 'Cảm biến môi trường',
    labelEN: 'Environmental Sense',
    category: 'Environment',
    badgeClass: 'bg-[#FFF7ED] text-[#C2410C] border border-[#FFEDD5]',
    descriptionVI: 'Đo nồng độ khí gas MQ-2 và camera nhiệt FLIR',
    descriptionEN: 'Sample MQ-2 gas concentration and FLIR thermal sensor'
  },
  INTERACT_ALERT: {
    type: 'INTERACT_ALERT',
    labelVI: 'Tương tác & Cảnh báo',
    labelEN: 'Interact & Alert',
    category: 'Interaction',
    badgeClass: 'bg-[#FAF5FF] text-[#7E22CE] border border-[#F3E8FF]',
    descriptionVI: 'Phát giọng nói tổng hợp, đèn rọi hoặc còi hú báo động',
    descriptionEN: 'Voice announcement, spotlight, or alarm siren'
  },
  SERVICE_DELIVER: {
    type: 'SERVICE_DELIVER',
    labelVI: 'Dịch vụ & Giao vận',
    labelEN: 'Service & Delivery',
    category: 'Service',
    badgeClass: 'bg-[#ECFEFF] text-[#0E7490] border border-[#CFFAFE]',
    descriptionVI: 'Nhận, chuyên chở và bàn giao đồ gia dụng (nước, thuốc)',
    descriptionEN: 'Domestic load, transport and unload cargo handling'
  },
  CONDITIONAL_BRANCH: {
    type: 'CONDITIONAL_BRANCH',
    labelVI: 'Rẽ nhánh điều kiện',
    labelEN: 'Conditional Branch',
    category: 'Logic',
    badgeClass: 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]',
    descriptionVI: 'Cổng logic rẽ nhánh điều kiện: NẾU / THÌ / NGƯỢC LẠI',
    descriptionEN: 'Decision logic gate evaluating real-time sensors'
  },
  DOCK_CHARGE: {
    type: 'DOCK_CHARGE',
    labelVI: 'Cập cảng sạc pin',
    labelEN: 'Dock & Charge',
    category: 'Robot',
    badgeClass: 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]',
    descriptionVI: 'Cập cảng trạm sạc tự động, nạp pin và chẩn đoán ROS2',
    descriptionEN: 'Auto-docking, battery recharge and ROS2 diagnostics'
  }
};

export interface WaypointEndpoint {
  id: string;
  nameVI: string;
  nameEN: string;
  x: number; // percentage coordinate on 2D map
  y: number; // percentage coordinate on 2D map
}

export const PRESET_ENDPOINTS: WaypointEndpoint[] = [
  { id: 'ep_garden', nameVI: 'Sân Vườn & Cửa Trước (1m x 5m)', nameEN: 'Outdoor Garden & Entrance (1m x 5m)', x: 12.0, y: 38.0 },
  { id: 'ep_living', nameVI: 'Phòng Khách & Bàn Trà (3m x 3m)', nameEN: 'Living Room & Coffee Table (3m x 3m)', x: 33.0, y: 38.0 },
  { id: 'ep_dining', nameVI: 'Phòng Ăn Gia Đình (2m x 3m)', nameEN: 'Dining Area (2m x 3m)', x: 61.0, y: 38.0 },
  { id: 'ep_kitchen', nameVI: 'Phòng Bếp & Cảm Biến Gas (2m x 3m)', nameEN: 'Kitchen & Gas Range (2m x 3m)', x: 83.0, y: 38.0 },
  { id: 'ep_bed1', nameVI: 'Phòng Ngủ 1 Master (3m x 2m)', nameEN: 'Master Bedroom 1 (3m x 2m)', x: 33.0, y: 66.0 },
  { id: 'ep_bed2', nameVI: 'Phòng Ngủ 2 (2m x 2m)', nameEN: 'Bedroom 2 (2m x 2m)', x: 61.0, y: 66.0 },
  { id: 'ep_dock', nameVI: 'Trạm Sạc Tự Động (Dock Base)', nameEN: 'Smart Charging Dock', x: 22.0, y: 28.0 },
  // Legacy aliases
  { id: 'ep_entrance', nameVI: 'Cửa Chính Ra Vào', nameEN: 'Main Entrance Door', x: 12.0, y: 38.0 },
  { id: 'ep_balcony', nameVI: 'Ban Công / Sân Vườn', nameEN: 'Garden & Balcony', x: 12.0, y: 38.0 },
  { id: 'ep_master', nameVI: 'Phòng Ngủ Master', nameEN: 'Master Bedroom', x: 33.0, y: 66.0 }
];

export interface WorkflowStepItem {
  id: string;
  order: number;
  type: StepType;
  name: string;
  endpointId: string;
  endpointName: string;
  x: number;
  y: number;
  dwellSeconds: number;
  speedLimit: number;
  configSummary: string;

  // Configurations specific to each step type
  securityConfig?: {
    scanMode: '180' | '270' | '360';
    faceRecognition: boolean;
    logUnknownPerson: boolean;
  };
  environmentConfig?: {
    sensors: {
      gas: boolean;
      temperature: boolean;
      thermalCamera: boolean;
    };
    gasThresholdPpm: number;
    tempThresholdCelsius: number;
  };
  conditionalConfig?: {
    ifCondition: string;
    secondCondition?: string;
    thenAction: string;
    elseAction: string;
  };
  dockConfig?: {
    stationEndpoint: string;
    autoDock: boolean;
    batteryThreshold: number;
    diagnostics: boolean;
  };
  navigateConfig?: {
    maxSpeed: number;
    obstacleStrategy: 'dynamic_reroute' | 'yield_and_wait';
    headingTolerance: string;
  };
  serviceConfig?: {
    phase: 'LOAD' | 'TRANSPORT' | 'UNLOAD';
    cargoItem: 'water_tray' | 'medicine_kit' | 'parcel';
    stabilization: boolean;
  };
  interactConfig?: {
    mode: 'greeting' | 'spotlight' | 'siren' | 'sos';
    speechMessage: string;
    volumeDb: number;
  };
}

export type WorkflowKind = 'DEFAULT' | 'CUSTOM';
export type WorkflowStatusType = 'ACTIVE' | 'INACTIVE' | 'DRAFT' | 'active' | 'inactive' | 'draft';

export interface WorkflowDefinition {
  id: string;
  name: string;
  nameVI?: string;
  nameEN?: string;
  description?: string;
  descriptionVI?: string;
  descriptionEN?: string;
  type: WorkflowKind;
  status: WorkflowStatusType;
  trigger: 'time' | 'away_mode' | 'sensor_event' | 'manual';
  schedule: string; // e.g. "Every day, 22:00"
  scheduleVI?: string;
  scheduleEN?: string;
  steps: WorkflowStepItem[];
  updatedAt: string;
  updatedAtVI?: string;
  updatedAtEN?: string;
}

export interface CreateWorkflowPayload {
  name: string;
  description?: string;
  trigger?: 'time' | 'away_mode' | 'sensor_event' | 'manual';
  schedule?: string;
  steps?: WorkflowStepItem[];
}

export interface MissionStepProgress {
  order: number;
  type: StepType;
  name: string;
  endpoint: string;
  status: 'completed' | 'running' | 'pending' | 'alert';
  timestamp?: string;
  detail?: string;
}

export interface MissionInstance {
  id: string;
  workflowId: string;
  workflowName: string;
  robotId: string;
  robotName: string;
  status: 'RUNNING' | 'QUEUED' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'PAUSED';
  progress: number; // 0 to 100
  currentStepIndex: number;
  currentStepType: StepType;
  currentEndpoint: string;
  startedAt: string;
  eta: string;
  stepProgress: MissionStepProgress[];
}

// =========================================================================
// SIMULATION WORKSPACE DATA TYPES
// =========================================================================

export type SimulationStatus = 'READY' | 'RUNNING' | 'PAUSED' | 'PASSED' | 'FAILED';

export interface SimulatedSensors {
  gasPpm: number;
  temperatureCelsius: number;
  batteryPercent: number;
  speedMps: number;
  sensorStatus: 'online' | 'unavailable';
}

export interface SimulationStepState {
  stepId: string;
  order: number;
  type: StepType;
  name: string;
  endpointName: string;
  x: number;
  y: number;
  dwellSeconds: number;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';
  progress: number; // 0 - 100
  failureReason?: string;
  conditionResult?: {
    expression: string;
    actualValues: string;
    result: boolean;
    branchTaken: string;
  };
}

export interface SimulationLogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'success' | 'warn' | 'error' | 'condition';
  messageVI: string;
  messageEN: string;
}

export interface SimulationExecutionState {
  simulationId: string;
  workflowId: string;
  workflowName: string;
  status: SimulationStatus;
  currentStepIndex: number; // 1-indexed
  progressPercent: number;
  speedMultiplier: number;
  sensors: SimulatedSensors;
  steps: SimulationStepState[];
  logs: SimulationLogEntry[];
  elapsedSeconds: number;
  failureReason?: string;
}

