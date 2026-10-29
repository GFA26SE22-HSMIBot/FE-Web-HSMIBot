import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, Bot, Check, CheckCircle2, Circle, Clock3, Compass, LoaderCircle, MapPin,
  Navigation, Play, Radio, RefreshCw, ShieldCheck, Square, Wifi, WifiOff,
} from 'lucide-react';
import { Language } from '../../../types';
import { EndpointView, MapView, mappingApi } from '../../../services/mappingApi';
import { MissionExecutionView, MissionView, missionApi } from '../../../services/missionApi';
import { ToastViewport, useNotice } from './WorkflowPanels';

type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';
type RunState = 'ready' | 'running' | 'completed' | 'stopped' | 'failed';
interface Pose { x: number; y: number; yaw: number; frameId: string; receivedAt: number }
interface RouteStep {
  id: number;
  taskName: string;
  sequenceNo: number;
  endpointKey: string;
  endpoint: EndpointView | null;
  timeoutSeconds: number;
  supported: boolean;
  rawType: string;
  rawAction: string;
}

const WS_DEFAULT = import.meta.env.VITE_ROSBRIDGE_URL || 'ws://localhost:9090';
const DISTANCE_TOLERANCE = 0.25;

function parseObject(value?: string | null): Record<string, any> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch { return {}; }
}

function yawFromQuaternion(q: any): number {
  return Math.atan2(2 * (q?.w * q?.z + q?.x * q?.y), 1 - 2 * (q?.y * q?.y + q?.z * q?.z));
}

function asQuaternion(yaw: number) {
  return { x: 0, y: 0, z: Math.sin(yaw / 2), w: Math.cos(yaw / 2) };
}

function formatMeters(value: number) {
  return `${value.toFixed(2)} m`;
}

export const MissionGazeboTestPanel: React.FC<{ houseId: number; lang: Language }> = ({ houseId, lang }) => {
  const vi = lang === 'vi';
  const { toasts, dismiss, setNotice } = useNotice();

  const text = {
    title: vi ? 'Chạy thử mô phỏng với Gazebo (ROS 2 / Nav2)' : 'Test with Gazebo Simulation (ROS 2 / Nav2)',
    intro: vi ? 'Phát lại lộ trình điểm điều hướng từ snapshot Nhiệm vụ trực tiếp qua Nav2 trong môi trường mô phỏng Gazebo.' : 'Replay navigation waypoints from a saved Mission snapshot through Nav2 in Gazebo.',
    selectMission: vi ? '1. Chọn nhiệm vụ chạy thử' : '1. Select mission to test',
    refresh: vi ? 'Làm mới danh sách' : 'Refresh',
    loading: vi ? 'Đang tải nhiệm vụ…' : 'Loading missions…',
    noMissions: vi ? 'Nhà này chưa có nhiệm vụ nào để chạy thử.' : 'This home has no missions to test.',
    selectHint: vi ? '— Chọn một nhiệm vụ để nạp các điểm điều hướng đã lưu —' : '— Select a mission to load its saved waypoints —',
    connect: vi ? 'Kết nối ROSBridge' : 'Connect Gazebo',
    disconnect: vi ? 'Ngắt kết nối' : 'Disconnect',
    rosUrl: vi ? 'Địa chỉ ROSBridge WebSocket' : 'ROSBridge WebSocket URL',
    connectInfo: vi ? 'Yêu cầu ROS 2, Nav2 và rosbridge_server đang hoạt động trên máy chạy mô phỏng Gazebo.' : 'ROS 2, Nav2, and rosbridge_server must be running for this simulation.',
    safetyTitle: vi ? 'Xác nhận an toàn mô phỏng' : 'Confirm simulation safety',
    safetyBody: vi ? 'Công cụ này phát lệnh điều hướng (/goal_pose) trực tiếp tới địa chỉ bên trên. Chỉ kết nối tới ROSBridge của Gazebo, tuyệt đối không trỏ vào robot vật lý đang vận hành thật.' : 'This tool publishes Nav2 goals to the URL above. Connect only to Gazebo rosbridge, never to a physical robot.',
    confirm: vi ? 'Tôi xác nhận địa chỉ trên là môi trường mô phỏng Gazebo.' : 'I confirm this is the Gazebo simulation ROSBridge.',
    clock: vi ? 'Đồng hồ mô phỏng (/clock)' : 'Simulation clock (/clock)',
    pose: vi ? 'Vị trí định vị (/amcl_pose)' : 'Map pose (/amcl_pose)',
    steps: vi ? 'Lộ trình các điểm điều hướng (Waypoints)' : 'Mission waypoints',
    noRoute: vi ? 'Nhiệm vụ này chưa có snapshot bước chạy thử.' : 'This Mission has no executable snapshot.',
    noEndpoints: vi ? 'Không tìm thấy tọa độ endpoint trên bản đồ cho các bước của nhiệm vụ.' : 'Could not resolve the Mission endpoints on this map.',
    unsupported: vi ? 'Chế độ chạy thử hiện chỉ hỗ trợ các bước NAVIGATE / MOVE_TO_POINT.' : 'Test runs currently support NAVIGATE / MOVE_TO_POINT steps.',
    start: vi ? 'Bắt đầu chạy thử' : 'Start test run',
    stop: vi ? 'Dừng tại vị trí hiện tại' : 'Stop at current position',
    rerun: vi ? 'Chạy thử lại từ đầu' : 'Run again',
    ready: vi ? 'Sẵn sàng' : 'Ready',
    running: vi ? 'Đang di chuyển' : 'Running',
    completed: vi ? 'Hoàn thành lộ trình' : 'Completed',
    stopped: vi ? 'Đã dừng chủ động' : 'Stopped',
    failed: vi ? 'Không thể hoàn tất' : 'Run failed',
    waiting: vi ? 'Đang di chuyển tới điểm...' : 'Navigating to waypoint...',
    reached: vi ? 'Đã đến điểm' : 'Reached',
    step: vi ? 'Bước' : 'Step',
    map: vi ? 'Bản đồ trực quan & Vị trí Robot' : 'Live Map & Robot Pose',
    frame: vi ? 'Hệ quy chiếu (Frame)' : 'Frame',
    robot: vi ? 'Robot' : 'Robot',
    remaining: vi ? 'Khoảng cách còn lại' : 'Distance remaining',
    progress: vi ? 'Tiến độ hoàn thành lộ trình' : 'Waypoint progress',
    resolveError: vi ? 'Không thể tải snapshot Nhiệm vụ hoặc bản đồ. Hãy làm mới và thử lại.' : 'Could not load the Mission snapshot or map. Refresh and try again.',
    checkClock: vi ? 'Chưa nhận được tín hiệu /clock từ Gazebo.' : 'No /clock received from the simulation.',
    checkPose: vi ? 'Chưa nhận được vị trí /amcl_pose ở frame bản đồ.' : 'No pose received in the map frame.',
    frameMismatch: vi ? 'Hệ quy chiếu (frame) của bản đồ và vị trí robot không khớp.' : 'The map and pose frames do not match.',
    goalSent: vi ? 'Đã gửi điểm đến' : 'Goal sent',
    holdSent: vi ? 'Đã gửi lệnh yêu cầu Nav2 giữ nguyên vị trí hiện tại.' : 'Asked Nav2 to hold the current position.',
    timeout: vi ? 'Quá thời gian chờ (timeout) khi di chuyển tới điểm.' : 'Timed out while waiting for waypoint.',
    statusError: vi ? 'ROSBridge báo lỗi khi xử lý yêu cầu.' : 'ROSBridge reported an error.',
  };

  const [missions, setMissions] = useState<MissionView[]>([]);
  const [missionLoading, setMissionLoading] = useState(false);
  const [missionError, setMissionError] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [execution, setExecution] = useState<MissionExecutionView | null>(null);
  const [map, setMap] = useState<MapView | null>(null);
  const [endpoints, setEndpoints] = useState<EndpointView[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');
  const [rosUrl, setRosUrl] = useState(() => localStorage.getItem('hsmibot_gazebo_rosbridge_url') || WS_DEFAULT);
  const [urlDraft, setUrlDraft] = useState(rosUrl);
  const [confirmedSimulation, setConfirmedSimulation] = useState(false);
  const [connection, setConnection] = useState<ConnectionState>('disconnected');
  const [connectionError, setConnectionError] = useState('');
  const [lastClockAt, setLastClockAt] = useState(0);
  const [pose, setPose] = useState<Pose | null>(null);
  const [now, setNow] = useState(Date.now());
  const [runState, setRunState] = useState<RunState>('ready');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [completedIds, setCompletedIds] = useState<number[]>([]);
  const [runError, setRunError] = useState('');
  const [, setGoalSentAt] = useState(0);
  const socketRef = useRef<WebSocket | null>(null);
  const poseRef = useRef<Pose | null>(null);
  const clockRef = useRef(0);
  const stepTimerRef = useRef<number | null>(null);
  const runRef = useRef<RunState>('ready');
  const sendHoldGoalRef = useRef<() => void>(() => {});
  const missionListRequestRef = useRef(0);

  const selectedMission = missions.find((mission) => String(mission.id) === selectedId) || null;

  const loadMissions = useCallback(async () => {
    const requestVersion = ++missionListRequestRef.current;
    setMissionLoading(true);
    setMissionError('');
    try {
      const result = await missionApi.list(houseId, { page: 0, size: 100 });
      if (missionListRequestRef.current !== requestVersion) return;
      setMissions(result.content);
      setSelectedId((current) => current && result.content.some((item) => String(item.id) === current) ? current : '');
    } catch (error) {
      if (missionListRequestRef.current === requestVersion) setMissionError(error instanceof Error ? error.message : text.resolveError);
    } finally {
      if (missionListRequestRef.current === requestVersion) setMissionLoading(false);
    }
  }, [houseId, text.resolveError]);

  useEffect(() => {
    void loadMissions();
    return () => { missionListRequestRef.current += 1; };
  }, [loadMissions]);

  useEffect(() => {
    if (!selectedId) {
      setExecution(null);
      setMap(null);
      setEndpoints([]);
      setDataError('');
      setRunState('ready');
      setActiveIndex(-1);
      setCompletedIds([]);
      return;
    }
    let current = true;
    setDataLoading(true);
    setDataError('');
    setExecution(null);
    setMap(null);
    setEndpoints([]);
    setRunState('ready');
    setActiveIndex(-1);
    setCompletedIds([]);
    Promise.all([
      missionApi.execution(Number(selectedId)),
      mappingApi.getMap(houseId),
    ]).then(async ([detail, savedMap]) => {
      const savedEndpoints = await mappingApi.listEndpoints(savedMap.mapId);
      if (!current) return;
      setExecution(detail);
      setMap(savedMap);
      setEndpoints(savedEndpoints);
    }).catch((error: unknown) => {
      if (current) setDataError(error instanceof Error ? error.message : text.resolveError);
    }).finally(() => { if (current) setDataLoading(false); });
    return () => { current = false; };
  }, [selectedId, houseId, text.resolveError]);

  const route = useMemo<RouteStep[]>(() => {
    if (!execution) return [];
    const taskOrder = new Map<number, number>(execution.tasks.map((task) => [task.id, task.sequenceNo] as [number, number]));
    const ordered = [...execution.steps].sort((a, b) => (taskOrder.get(a.taskId) ?? 0) - (taskOrder.get(b.taskId) ?? 0) || a.sequenceNo - b.sequenceNo);
    return ordered.filter((step) => step.status !== 'SKIPPED').map((step) => {
      const input = parseObject(step.inputData);
      const definition = input.definition && typeof input.definition === 'object' ? input.definition : {};
      const params = input.params && typeof input.params === 'object' ? input.params : {};
      const config = definition.staticConfig && typeof definition.staticConfig === 'object' ? definition.staticConfig : {};
      const endpointKey = String(params.endpoint_id || config.endpointKey || '');
      const endpoint = endpoints.find((item) => item.endpointKey.toLowerCase() === endpointKey.toLowerCase()) || null;
      const timeout = Number(params.timeout_seconds || definition.timeoutSeconds || 120);
      return {
        id: step.id,
        taskName: execution.tasks.find((task) => task.id === step.taskId)?.name || `${text.step} ${step.sequenceNo}`,
        sequenceNo: step.sequenceNo,
        endpointKey,
        endpoint,
        timeoutSeconds: Number.isFinite(timeout) && timeout > 0 ? timeout : 120,
        supported: step.type === 'NAVIGATE' && step.action === 'MOVE_TO_POINT',
        rawType: step.type,
        rawAction: step.action,
      };
    });
  }, [execution, endpoints, text.step]);

  const unsupportedSteps = route.filter((step) => !step.supported);
  const unresolvedSteps = route.filter((step) => step.supported && !step.endpoint);
  const outOfBoundsSteps = route.filter((step) => step.endpoint && map && (
    step.endpoint.x < map.originX || step.endpoint.y < map.originY ||
    step.endpoint.x > map.originX + map.width * map.resolution ||
    step.endpoint.y > map.originY + map.height * map.resolution
  ));
  const freshClock = !!lastClockAt && now - lastClockAt < 5000;
  const freshPose = !!pose && now - pose.receivedAt < 10000;
  const frameMatches = !!map && !!pose && (!pose.frameId || pose.frameId === map.frameId || (pose.frameId === 'map' && map.frameId === 'map'));
  const routeReady = !!selectedMission && !!execution?.snapshot && route.length > 0 && !unsupportedSteps.length && !unresolvedSteps.length && !outOfBoundsSteps.length && !dataLoading;
  const simulationReady = connection === 'connected' && freshClock && freshPose && frameMatches;
  const canStart = routeReady && simulationReady && confirmedSimulation && runState !== 'running';
  const targetRoute = route.filter((step) => step.supported && step.endpoint);
  const activeStep = activeIndex >= 0 ? targetRoute[activeIndex] : null;
  const stepDistance = activeStep?.endpoint && pose ? Math.hypot(activeStep.endpoint.x - pose.x, activeStep.endpoint.y - pose.y) : null;
  const completedCount = completedIds.length;
  const progressPercent = targetRoute.length ? Math.round((completedCount / targetRoute.length) * 100) : 0;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    runRef.current = runState;
  }, [runState]);

  const sendHoldGoal = useCallback(() => {
    const latestPose = poseRef.current;
    const socket = socketRef.current;
    if (!latestPose || !socket || socket.readyState !== WebSocket.OPEN) return;
    const simTime = clockRef.current;
    socket.send(JSON.stringify({
      op: 'publish', topic: '/goal_pose', type: 'geometry_msgs/msg/PoseStamped',
      msg: {
        header: { stamp: { sec: Math.floor(simTime / 1_000_000_000), nanosec: simTime % 1_000_000_000 }, frame_id: latestPose.frameId || map?.frameId || 'map' },
        pose: { position: { x: latestPose.x, y: latestPose.y, z: 0 }, orientation: asQuaternion(latestPose.yaw) },
      },
    }));
  }, [map?.frameId]);
  sendHoldGoalRef.current = sendHoldGoal;

  const closeConnection = useCallback(() => {
    if (runRef.current === 'running') {
      sendHoldGoal();
      if (stepTimerRef.current) window.clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
      runRef.current = 'stopped';
      setRunState('stopped');
      setRunError(text.holdSent);
    }
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    setConnection('disconnected');
    setConfirmedSimulation(false);
  }, [sendHoldGoal, text.holdSent]);

  useEffect(() => () => {
    if (stepTimerRef.current) window.clearTimeout(stepTimerRef.current);
    if (runRef.current === 'running') sendHoldGoalRef.current();
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
  }, []);

  const publishGoal = useCallback((point: EndpointView) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    const simTime = clockRef.current;
    socket.send(JSON.stringify({
      op: 'publish', topic: '/goal_pose', type: 'geometry_msgs/msg/PoseStamped',
      msg: {
        header: { stamp: { sec: Math.floor(simTime / 1_000_000_000), nanosec: simTime % 1_000_000_000 }, frame_id: point.frameId || map?.frameId || 'map' },
        pose: { position: { x: point.x, y: point.y, z: 0 }, orientation: asQuaternion(point.yaw || 0) },
      },
    }));
    setGoalSentAt(Date.now());
    return true;
  }, [map?.frameId]);

  const connect = () => {
    const nextUrl = urlDraft.trim();
    if (!/^wss?:\/\//i.test(nextUrl)) {
      setConnectionError(vi ? 'Địa chỉ phải bắt đầu bằng ws:// hoặc wss://.' : 'URL must start with ws:// or wss://.');
      return;
    }
    if (window.location.protocol === 'https:' && nextUrl.startsWith('ws://')) {
      setConnectionError(vi ? 'Trang HTTPS cần ROSBridge dùng wss://.' : 'An HTTPS page requires ROSBridge to use wss://.');
      return;
    }
    closeConnection();
    localStorage.setItem('hsmibot_gazebo_rosbridge_url', nextUrl);
    setRosUrl(nextUrl);
    setConnectionError('');
    setLastClockAt(0);
    clockRef.current = 0;
    setPose(null);
    poseRef.current = null;
    setConnection('connecting');
    try {
      const socket = new WebSocket(nextUrl);
      socketRef.current = socket;
      socket.onopen = () => {
        setConnection('connected');
        setConnectionError('');
        setNotice({ ok: true, text: vi ? `Đã kết nối ROSBridge tại ${nextUrl}` : `Connected to ROSBridge at ${nextUrl}` });
        socket.send(JSON.stringify({ op: 'subscribe', id: 'mission-test-clock', topic: '/clock', type: 'rosgraph_msgs/msg/Clock', throttle_rate: 250 }));
        socket.send(JSON.stringify({ op: 'subscribe', id: 'mission-test-pose', topic: '/amcl_pose', type: 'geometry_msgs/msg/PoseWithCovarianceStamped', throttle_rate: 200 }));
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.op === 'status' && message.level === 'error') setConnectionError(message.msg || text.statusError);
          if (message.topic === '/clock') {
            const clock = message.msg?.clock;
            if (clock) {
              clockRef.current = Number(clock.sec || 0) * 1_000_000_000 + Number(clock.nanosec || 0);
              setLastClockAt(Date.now());
            }
          }
          if (message.topic === '/amcl_pose') {
            const poseValue = message.msg?.pose?.pose;
            const position = poseValue?.position;
            if (position && Number.isFinite(Number(position.x)) && Number.isFinite(Number(position.y))) {
              const nextPose = {
                x: Number(position.x), y: Number(position.y), yaw: yawFromQuaternion(poseValue.orientation),
                frameId: String(message.msg?.header?.frame_id || '').replace(/^\//, ''), receivedAt: Date.now(),
              };
              poseRef.current = nextPose;
              setPose(nextPose);
            }
          }
        } catch { /* Ignore non-JSON status frames. */ }
      };
      socket.onerror = () => {
        setConnection('error');
        const msg = vi ? `Không kết nối được ROSBridge tại ${nextUrl}.` : `Could not connect to ROSBridge at ${nextUrl}.`;
        setConnectionError(msg);
        setNotice({ ok: false, text: msg });
      };
      socket.onclose = () => {
        if (socketRef.current === socket) {
          socketRef.current = null;
          setConnection('disconnected');
          setConfirmedSimulation(false);
        }
      };
    } catch (error) {
      setConnection('error');
      setConnectionError(error instanceof Error ? error.message : text.statusError);
    }
  };

  const finishRun = (state: RunState, error = '') => {
    if (state === 'failed') sendHoldGoal();
    if (stepTimerRef.current) window.clearTimeout(stepTimerRef.current);
    stepTimerRef.current = null;
    runRef.current = state;
    setRunState(state);
    setRunError(error);
    if (state === 'completed') {
      setNotice({ ok: true, text: vi ? 'Đã hoàn thành toàn bộ các điểm chạy thử trên Gazebo!' : 'Completed all test waypoints in Gazebo!' });
    } else if (state === 'failed' && error) {
      setNotice({ ok: false, text: error });
    }
  };

  const publishStep = (index: number) => {
    const step = targetRoute[index];
    if (!step?.endpoint || !publishGoal(step.endpoint)) {
      finishRun('failed', vi ? 'Mất kết nối ROSBridge trước khi gửi mục tiêu.' : 'ROSBridge disconnected before the goal could be sent.');
      return;
    }
    setActiveIndex(index);
    stepTimerRef.current = window.setTimeout(() => finishRun('failed', text.timeout), step.timeoutSeconds * 1000);
  };

  const startRun = () => {
    if (!canStart) return;
    setCompletedIds([]);
    setRunError('');
    setActiveIndex(0);
    runRef.current = 'running';
    setRunState('running');
    setNotice({ ok: true, text: vi ? 'Đã bắt đầu gửi lộ trình chạy thử sang Nav2!' : 'Started publishing test route to Nav2!' });
    publishStep(0);
  };

  const stopRun = () => {
    sendHoldGoal();
    finishRun('stopped', text.holdSent);
    setNotice({ ok: true, text: text.holdSent });
  };

  useEffect(() => {
    if (runState !== 'running' || !activeStep?.endpoint || !pose || !freshPose) return;
    const distance = Math.hypot(activeStep.endpoint.x - pose.x, activeStep.endpoint.y - pose.y);
    if (distance > DISTANCE_TOLERANCE) return;
    if (stepTimerRef.current) window.clearTimeout(stepTimerRef.current);
    stepTimerRef.current = null;
    setCompletedIds((current) => current.includes(activeStep.id) ? current : [...current, activeStep.id]);
    const nextIndex = activeIndex + 1;
    if (nextIndex >= targetRoute.length) {
      finishRun('completed');
      return;
    }
    publishStep(nextIndex);
    // Intentionally react only to the active route index and fresh map pose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runState, activeIndex, pose?.x, pose?.y, pose?.receivedAt]);

  const validationMessage = !execution?.snapshot
    ? text.noRoute
    : !route.length
      ? text.noRoute
      : unsupportedSteps.length
        ? `${text.unsupported} (${unsupportedSteps.map((step) => `${step.rawType}/${step.rawAction}`).join(', ')})`
        : unresolvedSteps.length
          ? `${text.noEndpoints} (${unresolvedSteps.map((step) => step.endpointKey || `#${step.id}`).join(', ')})`
          : outOfBoundsSteps.length
            ? (vi ? 'Có endpoint nằm ngoài phạm vi bản đồ hiện tại.' : 'Some endpoints are outside the current map bounds.')
            : '';

  const checklistItems = [
    {
      label: vi ? '1. Nhiệm vụ & Điểm đến hợp lệ' : '1. Valid Mission & Waypoints',
      done: routeReady,
      hint: routeReady
        ? `${targetRoute.length} ${vi ? 'điểm sẵn sàng' : 'waypoints ready'}`
        : (vi ? 'Chọn nhiệm vụ có bước MOVE_TO_POINT' : 'Select mission with MOVE_TO_POINT'),
    },
    {
      label: vi ? '2. Kết nối ROSBridge WebSocket' : '2. ROSBridge WebSocket',
      done: connection === 'connected',
      hint: connection === 'connected' ? rosUrl : (vi ? 'Chưa kết nối ws://...' : 'Not connected'),
    },
    {
      label: vi ? '3. Đồng hồ /clock & Vị trí /amcl_pose' : '3. Live /clock & /amcl_pose',
      done: freshClock && freshPose && frameMatches,
      hint: freshClock && freshPose && frameMatches
        ? (vi ? 'Đang nhận tín hiệu chuẩn' : 'Telemetry active')
        : (vi ? 'Đang chờ dữ liệu từ Nav2' : 'Waiting for Nav2 telemetry'),
    },
    {
      label: vi ? '4. Xác nhận an toàn Gazebo' : '4. Safety Confirmation',
      done: confirmedSimulation,
      hint: confirmedSimulation ? (vi ? 'Đã xác nhận môi trường' : 'Confirmed') : (vi ? 'Cần tích chọn xác nhận' : 'Check confirmation box'),
    },
  ];

  return (
    <section className="space-y-5">
      <ToastViewport toasts={toasts} onDismiss={dismiss} vi={vi} />

      {/* HEADER BANNER */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white px-5 py-4 shadow-2xs">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700">
            <Radio className="h-3.5 w-3.5" />
            ROS 2 • NAV2 • GAZEBO SIMULATION
          </div>
          <h2 className="text-base font-bold text-slate-900">{text.title}</h2>
          <p className="mt-0.5 max-w-2xl text-xs leading-5 text-slate-500">{text.intro}</p>
        </div>
        <button
          type="button"
          onClick={() => void loadMissions()}
          disabled={missionLoading}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${missionLoading ? 'animate-spin' : ''}`} />
          {text.refresh}
        </button>
      </header>

      {/* PRE-FLIGHT READINESS CHECKLIST */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {checklistItems.map((item, idx) => (
          <div
            key={idx}
            className={`flex items-start gap-3 rounded-2xl border p-3.5 transition ${
              item.done
                ? 'border-emerald-200/90 bg-emerald-50/40'
                : 'border-slate-200/90 bg-white'
            }`}
          >
            <span
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                item.done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'
              }`}
            >
              {item.done ? <Check className="h-3.5 w-3.5" /> : <span className="font-mono text-[11px] font-bold">{idx + 1}</span>}
            </span>
            <div className="min-w-0">
              <p className={`text-xs font-bold ${item.done ? 'text-emerald-900' : 'text-slate-800'}`}>{item.label}</p>
              <p className={`mt-0.5 truncate text-[11px] ${item.done ? 'text-emerald-700' : 'text-slate-400'}`}>{item.hint}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.92fr)] items-start">
        {/* CỘT TRÁI: CHỌN NHIỆM VỤ & DANH SÁCH WAYPOINTS */}
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
            <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-200/70">
                <Bot className="h-4 w-4" />
              </span>
              {text.selectMission}
            </div>

            <div className="mt-3.5">
              <select
                value={selectedId}
                onChange={(event) => setSelectedId(event.target.value)}
                disabled={missionLoading || !missions.length || runState === 'running'}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10"
              >
                <option value="">{missionLoading ? text.loading : text.selectHint}</option>
                {missions.map((mission) => (
                  <option key={mission.id} value={mission.id}>
                    #{mission.id} · {mission.name} · ({mission.status})
                  </option>
                ))}
              </select>
            </div>

            {missionError && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {missionError}
              </p>
            )}
            {!missionError && !missionLoading && missions.length === 0 && (
              <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-500">{text.noMissions}</p>
            )}
            {selectedMission && (
              <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-600">
                <span><strong className="text-slate-800">{text.robot}:</strong> #{selectedMission.robotId}</span>
                <span>·</span>
                <span><strong className="text-slate-800">{text.map}:</strong> {map?.mapName || '—'}</span>
                {map && (
                  <>
                    <span>·</span>
                    <span><strong className="text-slate-800">{text.frame}:</strong> <code className="font-mono text-sky-700">{map.frameId}</code></span>
                  </>
                )}
              </div>
            )}
            {dataLoading && (
              <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                <LoaderCircle className="h-4 w-4 animate-spin" />
                {text.loading}
              </div>
            )}
            {dataError && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {dataError}
              </p>
            )}
            {validationMessage && selectedMission && !dataLoading && (
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                {validationMessage}
              </p>
            )}
          </section>

          {/* WAYPOINTS TIMELINE & EXECUTION CONTROLS */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{text.steps}</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selectedMission
                    ? `${targetRoute.length} ${vi ? 'điểm điều hướng tuần tự' : 'sequential navigation waypoints'}`
                    : text.selectHint}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {runState === 'running' ? (
                  <button
                    type="button"
                    onClick={stopRun}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    {text.stop}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startRun}
                    disabled={!canStart}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white shadow-sm shadow-sky-600/15 transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    {runState === 'completed' || runState === 'stopped' || runState === 'failed' ? text.rerun : text.start}
                  </button>
                )}
              </div>
            </div>

            {targetRoute.length > 0 && (
              <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700">{text.progress}</span>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="font-bold text-slate-900">{completedCount}/{targetRoute.length} ({progressPercent}%)</span>
                    {runState === 'running' && stepDistance != null && (
                      <span className="rounded bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                        {text.remaining}: {formatMeters(stepDistance)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className="h-full rounded-full bg-sky-600 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}

            {targetRoute.length > 0 ? (
              <ol className="mt-4 space-y-2.5">
                {targetRoute.map((step, index) => {
                  const done = completedIds.includes(step.id);
                  const active = runState === 'running' && activeIndex === index;
                  return (
                    <li
                      key={step.id}
                      className={`flex items-center gap-3.5 rounded-xl border px-3.5 py-3 transition ${
                        done
                          ? 'border-emerald-200 bg-emerald-50/50'
                          : active
                            ? 'border-sky-300 bg-sky-50/80 ring-1 ring-sky-200/70'
                            : 'border-slate-200/80 bg-white'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-bold ${
                          done
                            ? 'bg-emerald-100 text-emerald-700'
                            : active
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {done ? (
                          <Check className="h-4 w-4" />
                        ) : active ? (
                          <LoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          <span className="font-mono text-xs">{index + 1}</span>
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {step.endpoint?.name || step.endpointKey || step.taskName}
                          </p>
                          {step.endpointKey && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                              {step.endpointKey}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                          <span className="font-mono">
                            {step.endpoint ? `(${step.endpoint.x.toFixed(2)}, ${step.endpoint.y.toFixed(2)}) m` : step.taskName}
                          </span>
                          <span>·</span>
                          <span>Timeout: {step.timeoutSeconds}s</span>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          done
                            ? 'bg-emerald-100 text-emerald-800'
                            : active
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {done ? text.reached : active ? text.waiting : (vi ? 'Chờ lượt' : 'Pending')}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/40 px-4 py-10 text-center">
                <Navigation className="h-8 w-8 text-slate-300" />
                <p className="mt-2 text-xs font-medium text-slate-500">
                  {selectedMission ? text.noRoute : text.selectHint}
                </p>
              </div>
            )}

            {runError && (
              <p className={`mt-4 rounded-xl px-3.5 py-2.5 text-xs leading-5 ${runState === 'failed' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>
                {runError}
              </p>
            )}
          </section>
        </div>

        {/* CỘT PHẢI: KẾT NỐI SIMULATION & BẢN ĐỒ TRỰC QUAN */}
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-200/70">
                  <Wifi className="h-4 w-4" />
                </span>
                {vi ? '2. Kết nối ROSBridge & Xác nhận' : '2. Simulation Connection'}
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  connection === 'connected'
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                    : connection === 'connecting'
                      ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200'
                      : 'bg-slate-100 text-slate-500'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${connection === 'connected' ? 'bg-emerald-500' : connection === 'connecting' ? 'animate-pulse bg-amber-500' : 'bg-current'}`} />
                {connection === 'connected' ? (vi ? 'Đã kết nối' : 'Connected') : connection === 'connecting' ? (vi ? 'Đang kết nối' : 'Connecting') : (vi ? 'Chưa kết nối' : 'Disconnected')}
              </span>
            </div>

            <p className="mt-1.5 text-xs leading-5 text-slate-500">{text.connectInfo}</p>

            <div className="mt-3.5">
              <label className="block text-xs font-semibold text-slate-700">
                {text.rosUrl}
                <div className="mt-1.5 flex gap-2">
                  <input
                    value={urlDraft}
                    onChange={(event) => setUrlDraft(event.target.value)}
                    disabled={connection === 'connected'}
                    spellCheck={false}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 font-mono text-xs text-slate-800 outline-none focus:border-sky-500 disabled:bg-slate-50"
                    placeholder={WS_DEFAULT}
                  />
                  {connection === 'connected' ? (
                    <button
                      type="button"
                      onClick={closeConnection}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <WifiOff className="h-3.5 w-3.5" />
                      {text.disconnect}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={connect}
                      disabled={connection === 'connecting'}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white shadow-2xs hover:bg-sky-700 disabled:opacity-60"
                    >
                      {connection === 'connecting' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Wifi className="h-3.5 w-3.5" />}
                      {connection === 'connecting' ? (vi ? 'Đang mở…' : 'Connecting…') : text.connect}
                    </button>
                  )}
                </div>
              </label>
            </div>

            <div className="mt-3.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3">
              <p className="text-[11px] leading-relaxed text-amber-900">{text.safetyBody}</p>
              <label className="mt-2.5 flex cursor-pointer items-center gap-2.5 rounded-lg bg-white/80 px-3 py-2 text-xs font-semibold text-slate-800 ring-1 ring-amber-200/80">
                <input
                  type="checkbox"
                  checked={confirmedSimulation}
                  onChange={(event) => setConfirmedSimulation(event.target.checked)}
                  disabled={connection !== 'connected'}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <span>{text.confirm}</span>
              </label>
            </div>

            {connectionError && (
              <p className="mt-3 text-xs font-medium text-rose-700">{connectionError}</p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <TelemetryPill
                label={text.clock}
                ready={freshClock}
                value={freshClock ? (vi ? 'Đang đồng bộ (/clock)' : 'Live (/clock)') : (vi ? 'Chưa nhận tín hiệu' : 'Waiting')}
              />
              <TelemetryPill
                label={text.pose}
                ready={freshPose && frameMatches}
                value={pose && freshPose ? `(${pose.x.toFixed(2)}, ${pose.y.toFixed(2)}) m` : (vi ? 'Chưa nhận vị trí' : 'Waiting')}
              />
            </div>

            {connection === 'connected' && !freshClock && <p className="mt-2.5 text-[11px] text-amber-700">{text.checkClock}</p>}
            {connection === 'connected' && freshClock && !freshPose && <p className="mt-2.5 text-[11px] text-amber-700">{text.checkPose}</p>}
            {pose && map && !frameMatches && (
              <p className="mt-2.5 text-[11px] text-rose-700">
                {text.frameMismatch} ({pose.frameId || 'unknown'} → {map.frameId})
              </p>
            )}
          </section>

          {/* LIVE MAP PREVIEW CARD */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <MapPin className="h-4 w-4 text-sky-600" />
                {text.map}
              </div>
              {map && (
                <span className="truncate rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                  {map.mapName} · {map.frameId}
                </span>
              )}
            </div>

            {map ? (
              <MapPreview
                map={map}
                endpoints={endpoints}
                routeEndpoints={targetRoute.map((r) => r.endpoint).filter((e): e is EndpointView => Boolean(e))}
                pose={pose}
                active={activeStep?.endpoint || null}
              />
            ) : (
              <div className="flex h-64 flex-col items-center justify-center bg-slate-50/70 text-xs text-slate-400">
                <Compass className="mb-2 h-8 w-8 text-slate-300" />
                {selectedMission ? text.loading : text.selectHint}
              </div>
            )}

            {pose && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-800">
                  <Bot className="h-3.5 w-3.5 text-sky-600" />
                  x: {pose.x.toFixed(2)}m, y: {pose.y.toFixed(2)}m, yaw: {((pose.yaw * 180) / Math.PI).toFixed(0)}°
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                  <Clock3 className="h-3 w-3" />
                  frame: {pose.frameId || 'map'}
                </span>
              </div>
            )}
          </section>

          <p className="flex items-start gap-2 rounded-xl border border-sky-200/70 bg-sky-50/60 px-3.5 py-2.5 text-[11px] leading-5 text-sky-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
            {vi
              ? 'Chế độ chạy thử hoạt động độc lập trên trình duyệt để kiểm thử lộ trình trong Gazebo; không làm thay đổi trạng thái Nhiệm vụ hoặc ghi dữ liệu ảo vào Backend.'
              : 'This simulation test runs locally in your browser against Gazebo and does not mutate backend Mission state.'}
          </p>
        </div>
      </div>
    </section>
  );
};

function TelemetryPill({ label, value, ready }: { label: string; value: string; ready: boolean }) {
  return (
    <div className={`min-w-0 rounded-xl border px-3.5 py-2.5 ${ready ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-slate-50/80'}`}>
      <p className="truncate text-[10px] font-semibold text-slate-500">{label}</p>
      <p className={`mt-1 truncate font-mono text-xs font-bold ${ready ? 'text-emerald-700' : 'text-slate-500'}`}>{value}</p>
    </div>
  );
}

function MapPreview({
  map,
  endpoints,
  routeEndpoints,
  pose,
  active,
}: {
  map: MapView;
  endpoints: EndpointView[];
  routeEndpoints: EndpointView[];
  pose: Pose | null;
  active: EndpointView | null;
}) {
  const [imageUrl, setImageUrl] = useState('');
  useEffect(() => {
    let current = true;
    let objectUrl = '';
    mappingApi.getMapImageBlobUrl(map.mapId).then((url) => {
      objectUrl = url;
      if (current) setImageUrl(url);
      else URL.revokeObjectURL(url);
    }).catch(() => setImageUrl(''));
    return () => { current = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [map.mapId]);

  const width = Math.max(map.width, 1);
  const height = Math.max(map.height, 1);
  const toPoint = (x: number, y: number) => ({
    x: (x - map.originX) / map.resolution,
    y: height - (y - map.originY) / map.resolution,
  });
  const robot = pose ? toPoint(pose.x, pose.y) : null;
  const target = active ? toPoint(active.x, active.y) : null;
  const polylinePoints = routeEndpoints
    .map((ep) => {
      const p = toPoint(ep.x, ep.y);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  return (
    <div className="relative h-64 overflow-hidden bg-slate-100">
      <svg className="h-full w-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mission map preview">
        {imageUrl ? (
          <image href={imageUrl} x="0" y="0" width={width} height={height} preserveAspectRatio="none" />
        ) : (
          <rect x="0" y="0" width={width} height={height} fill="#eef2f7" />
        )}
        {routeEndpoints.length > 1 && (
          <polyline
            fill="none"
            stroke="#0284c7"
            strokeWidth={Math.max(width, height) * 0.004}
            strokeDasharray={`${Math.max(width, height) * 0.012} ${Math.max(width, height) * 0.008}`}
            points={polylinePoints}
            opacity="0.75"
          />
        )}
        {endpoints.map((endpoint) => {
          const p = toPoint(endpoint.x, endpoint.y);
          return (
            <g key={endpoint.endpointId}>
              <circle
                cx={p.x}
                cy={p.y}
                r={Math.max(width, height) * 0.009}
                fill="#0284c7"
                stroke="white"
                strokeWidth={Math.max(width, height) * 0.003}
              />
              <title>{endpoint.name}</title>
            </g>
          );
        })}
        {target && (
          <g>
            <circle
              cx={target.x}
              cy={target.y}
              r={Math.max(width, height) * 0.022}
              fill="none"
              stroke="#f97316"
              strokeWidth={Math.max(width, height) * 0.006}
            />
            <circle cx={target.x} cy={target.y} r={Math.max(width, height) * 0.008} fill="#f97316" />
          </g>
        )}
        {robot && (
          <g transform={`translate(${robot.x} ${robot.y}) rotate(${-pose!.yaw * 180 / Math.PI})`}>
            <circle
              r={Math.max(width, height) * 0.017}
              fill="#0ea5e9"
              stroke="white"
              strokeWidth={Math.max(width, height) * 0.004}
            />
            <path
              d={`M 0 ${-Math.max(width, height) * 0.027} L ${Math.max(width, height) * 0.011} ${Math.max(width, height) * 0.008} L 0 ${Math.max(width, height) * 0.002} L ${-Math.max(width, height) * 0.011} ${Math.max(width, height) * 0.008} Z`}
              fill="white"
            />
          </g>
        )}
      </svg>
      <div className="absolute bottom-2.5 left-2.5 flex flex-wrap gap-1.5">
        <MapLegend color="bg-sky-600" label="Endpoint" />
        <MapLegend color="bg-orange-500" label="Mục tiêu (Goal)" />
        <MapLegend color="bg-sky-400 ring-1 ring-white" label="Robot" />
      </div>
      {map.width > 0 && map.resolution > 0 && (
        <div className="absolute right-2.5 top-2.5 rounded-lg bg-white/90 px-2 py-1 font-mono text-[10px] font-semibold text-slate-600 shadow-2xs">
          {(map.width * map.resolution).toFixed(1)} × {(map.height * map.resolution).toFixed(1)} m
        </div>
      )}
    </div>
  );
}

function MapLegend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-2 py-1 text-[10px] font-semibold text-slate-700 shadow-2xs">
      <span className={`h-2 w-2 rounded-full ${color}`} />
      {label}
    </span>
  );
}
