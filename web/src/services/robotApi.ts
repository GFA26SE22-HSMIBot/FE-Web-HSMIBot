import { parseMultipartBoundary } from "../features/camera/utils/mjpeg";
import { authApi } from './authApi';

export interface RobotPose {
  frameId: string;
  x: number;
  y: number;
  yaw: number;
  theta?: number;
  ageMs: number | null;
}

export interface RobotNavigationState {
  armed: boolean;
  faulted: boolean;
  graphReady: boolean;
}

export interface RobotPlan {
  frameId: string;
  ageMs: number;
  points: { x: number; y: number }[];
}

/** One classified sensor from the Backend ENV-02 environment contract. */
export interface RobotSensorReading {
  status: 'LIVE' | 'STALE' | 'UNAVAILABLE';
  /** Raw value; null exactly when UNAVAILABLE. Never treat null as 0. */
  value: number | null;
  unit: 'ADC_COUNT' | 'CELSIUS' | 'PERCENT' | 'PPM' | string;
  metric: 'SMOKE' | 'AIR_QUALITY' | 'TEMPERATURE' | 'HUMIDITY' | 'SMOKE_PPM' | 'AIR_QUALITY_PPM' | string;
  ageMs: number | null;
}

/** Optional Robot-side MQ ppm estimate. ppm is set only when calibrationStatus === 'READY'. */
export interface RobotGasEstimate {
  gas: string;
  calibrationStatus:
    | 'READY'
    | 'UNCALIBRATED'
    | 'WARMING_UP'
    | 'MISSING_HARDWARE_CONFIG'
    | 'INVALID_ADC'
    | 'OUT_OF_RANGE'
    | string;
  ppm: number | null;
  rsOhm?: number | null;
  rsOverR0?: number | null;
}

/** Latest environment sample. Backends and robots that predate it simply omit it. */
export interface RobotEnvironment {
  receivedAt: string | null;
  sampleAgeMs: number | null;
  mq2RawAdc: RobotSensorReading;
  mq135RawAdc: RobotSensorReading;
  mq2Adc?: RobotSensorReading;
  mq135Adc?: RobotSensorReading;
  temperatureC: RobotSensorReading;
  humidityPct: RobotSensorReading;
  mq2?: RobotGasEstimate | null;
  mq135?: RobotGasEstimate | null;
}

/** Robot LocalizationGuard view. Display only: it never grants execution authority. */
export interface RobotLocalization {
  status: 'READY' | 'UNVERIFIED' | string;
  startPose: 'CONFIGURED' | 'UNCONFIGURED' | 'INVALID' | string;
  amcl: 'ACTIVE' | 'INACTIVE' | string;
  ageMs: number;
  /** Standard deviations (m, m, rad) from the latest /amcl_pose, or null. */
  covariance: { x: number; y: number; yaw: number } | null;
  /** Backend freshness flag for this sample. */
  live?: boolean;
}

/** Robot Mode Manager view (telemetry `mode`). Absent means an older Robot: treat as NAVIGATION. */
export interface RobotMode {
  /** Null when the Robot has a Mode Manager but no status yet. */
  mode: 'NAVIGATION' | 'MAPPING' | string | null;
  state: 'ACTIVE' | 'SWITCHING' | 'FAILED' | string | null;
  activeMap: string | null;
  /** Registry image_sha256 of activeMap (64 hex); absent on older Robots, null when unknown. */
  activeMapSha256?: string | null;
  previousMap: string | null;
  maps: string[];
  lastRequestId: string | null;
  lastResult: string | null;
  /** AUTO = Robot tự quét frontier (Teleop tay khóa); MANUAL = điều khiển tay; null khi NAVIGATION / Robot cũ. */
  driveMode?: 'AUTO' | 'MANUAL' | string | null;
  ageMs: number | null;
  /** Backend freshness flag; Backend admission ignores a stale sample (treated as NAVIGATION). */
  live?: boolean;
}

/**
 * Velocity ceilings the Robot's Gateway will actually admit (telemetry `teleop`). Display and slider
 * bounds only: the Gateway stays the enforcer, so a command above these is rejected, never clamped.
 */
export interface RobotTeleopLimits {
  /** Opt-in operating ceiling in force on the Robot; 0 means the Robot refuses Teleop. */
  maxLinearSpeed: number;
  /** Fixed, independent of whichever linear profile is in force. */
  maxAngularSpeed: number;
}

export interface RobotCurrentZone {
  mapId: number;
  zoneId: number;
  zoneName: string;
  sampledAt: string;
}

/** Optional Pi host facts from telemetry `host`. Absent on older Robots. */
export interface RobotHost {
  ageMs: number | null;
  hostname: string | null;
  model: string | null;
  serial: string | null;
  cpuCount: number | null;
  cpuPercent: number | null;
  cpuTempC: number | null;
  memoryPercent: number | null;
  uptimeSeconds: number | null;
}

export interface RobotStatus {
  currentZone?: RobotCurrentZone | null;
  robotId: number;
  online: boolean;
  status?: string;
  currentMapId?: number | null;
  source: 'MQTT' | 'DATABASE';
  lastSeenAt: string | null;
  sentAt: string | null;
  pose: RobotPose | null;
  batteryMillivolts: number | null;
  batteryVoltage: number | null;
  batteryLevel: number | null;
  navigation: RobotNavigationState | null;
  // Absent on Backends that predate the Nav2 plan in telemetry.
  plan?: RobotPlan | null;
  // Absent on Backends that predate environment telemetry; null when none was ever received,
  // and always null when source is DATABASE.
  environment?: RobotEnvironment | null;
  // Absent when the Robot has no localization source (older Gateway); null when no fresh status.
  localization?: RobotLocalization | null;
  // Absent when the Robot has no Mode Manager (older Robot): NAVIGATION.
  mode?: RobotMode | null;
  // Absent on a Robot or Backend that predates reported ceilings; the Web App then keeps its default.
  teleop?: RobotTeleopLimits | null;
  // Absent on Backends that predate Pi host telemetry; null when the Robot omitted `host` or is offline.
  host?: RobotHost | null;
}

export interface RobotCameraStatus {
  robotId: number;
  status: 'AVAILABLE' | 'STREAM_UNAVAILABLE' | 'CAMERA_DISCONNECTED' | string;
  cameraConnected: boolean;
  streamAvailable: boolean;
  lastFrameAgeMs?: number | null;
}

/**
 * Server-side conditions that a retry cannot change: the viewer limit, a robot without a camera
 * configured, live view switched off on the Backend, and a Backend whose key the Robot rejects.
 */
const NON_RETRYABLE_CAMERA_CODES = [
  'CAMERA_BUSY',
  'CAMERA_NOT_CONFIGURED',
  'CAMERA_DISABLED',
  'CAMERA_UPSTREAM_UNAUTHORIZED',
];

export class RobotCameraError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
    this.name = 'RobotCameraError';
  }

  /** Camera offline/timeout and server errors may recover; auth, policy, config and busy do not. */
  get retryable(): boolean {
    return this.status >= 500 && !NON_RETRYABLE_CAMERA_CODES.includes(this.code ?? '');
  }
}

export type RobotStatusResponse = RobotStatus;

export interface RobotView {
  robotId: number;
  houseId: number;
  robotName: string;
  serialNumber: string;
  model: string | null;
  status: string;
  currentMapId: number | null;
  lastSeenAt: string | null;
}

export interface RobotCreateRequest {
  robotName: string;
  serialNumber: string;
  model?: string | null;
}

export const robotApi = {
  /**
   * Opens the Backend MJPEG relay with the Bearer header (an <img src> cannot send it).
   * The browser never contacts the robot; abort the signal to close the stream.
   */
  async openCameraStream(robotId: number, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
    const res = await authApi.authFetch(`/api/robots/${robotId}/camera/stream`, {
      signal,
      headers: { Accept: 'multipart/x-mixed-replace' },
    });
    if (!res.ok || !res.body) {
      const err = await res.json().catch(() => ({}));
      throw new RobotCameraError(err.message || `Lỗi mở camera robot (${res.status})`, res.status, err.code);
    }
    return res.body;
  },

  /**
   * Connects to the Backend MJPEG camera relay and returns stream body with parsed multipart boundary.
   */
  async connectRobotCameraStream(robotId: number, signal?: AbortSignal): Promise<{ body: ReadableStream<Uint8Array>; boundary: string | null }> {
    const res = await authApi.authFetch(`/api/robots/${robotId}/camera/stream`, {
      signal,
      headers: { Accept: 'multipart/x-mixed-replace' },
    });
    if (!res.ok || !res.body) {
      const err = await res.json().catch(() => ({}));
      throw new RobotCameraError(err.message || `Lỗi mở camera robot (${res.status})`, res.status, err.code);
    }
    const contentType = res.headers.get('content-type');
    const boundary = parseMultipartBoundary(contentType);
    return { body: res.body, boundary };
  },

  /**
   * Reads health and connection status of the Robot's camera. Every failure is surfaced as a
   * RobotCameraError: a 404 (ROBOT_NOT_FOUND / CAMERA_NOT_CONFIGURED) is never reported as an
   * available camera, so the UI cannot show a camera the Backend does not have.
   */
  async getRobotCameraStatus(robotId: number, signal?: AbortSignal): Promise<RobotCameraStatus> {
    const res = await authApi.authFetch(`/api/robots/${robotId}/camera/status`, { signal });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new RobotCameraError(err.message || `Lỗi tải trạng thái camera (${res.status})`, res.status, err.code);
    }
    const json = await res.json();
    return (json?.data || json) as RobotCameraStatus;
  },

  /**
   * The robot list rarely changes while the layout, pages and panels all poll it every few seconds; the
   * Backend answers from a three-connection database pool. Callers for one House share the request in
   * flight and reuse an answer younger than HOUSE_ROBOTS_FRESH_MS. Live online state comes from
   * listHouseRobotStatus, not from here.
   */
  listHouseRobots(houseId: number, signal?: AbortSignal): Promise<RobotView[]> {
    const recent = houseRobotsRecent.get(houseId);
    if (recent && Date.now() - recent.at < HOUSE_ROBOTS_FRESH_MS) return Promise.resolve(recent.robots);
    let shared = houseRobotsInFlight.get(houseId);
    if (!shared) {
      shared = fetchHouseRobots(houseId)
        .then(robots => { houseRobotsRecent.set(houseId, { robots, at: Date.now() }); return robots; })
        .finally(() => houseRobotsInFlight.delete(houseId));
      houseRobotsInFlight.set(houseId, shared);
    }
    return signal ? abortable(shared, signal) : shared;
  },

  async createHouseRobot(houseId: number, body: RobotCreateRequest): Promise<RobotView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/robots`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Không thể đăng ký robot (${res.status})`);
    }
    houseRobotsRecent.delete(houseId);
    const json = await res.json();
    return json.data;
  },

  async getRobotStatus(robotId: number, signal?: AbortSignal): Promise<RobotStatus> {
    const res = await authApi.authFetch(`/api/robots/${robotId}/status`, { signal });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Không thể tải trạng thái robot lúc này.');
    }
    const json = await res.json();
    return json.data;
  },

  /**
   * Every page, header and panel polls this; callers for the same House share one request in flight, so
   * the Backend's small database pool is not asked the same question several times at once. A caller's
   * abort only stops its own wait.
   */
  listHouseRobotStatus(houseId: number, signal?: AbortSignal): Promise<RobotStatus[]> {
    let shared = houseStatusInFlight.get(houseId);
    if (!shared) {
      shared = fetchHouseRobotStatus(houseId).finally(() => houseStatusInFlight.delete(houseId));
      houseStatusInFlight.set(houseId, shared);
    }
    return signal ? abortable(shared, signal) : shared;
  }
};

const houseStatusInFlight = new Map<number, Promise<RobotStatus[]>>();
const HOUSE_ROBOTS_FRESH_MS = 10_000;
const houseRobotsInFlight = new Map<number, Promise<RobotView[]>>();
const houseRobotsRecent = new Map<number, { robots: RobotView[]; at: number }>();

async function fetchHouseRobots(houseId: number): Promise<RobotView[]> {
  const res = await authApi.authFetch(`/api/houses/${houseId}/robots`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Lỗi tải danh sách robot (${res.status})`);
  }
  const json = await res.json();
  return json.data || [];
}

async function fetchHouseRobotStatus(houseId: number): Promise<RobotStatus[]> {
  const res = await authApi.authFetch(`/api/houses/${houseId}/robots/status`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Lỗi tải trạng thái robot (${res.status})`);
  }
  const json = await res.json();
  return json.data || [];
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}
