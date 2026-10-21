import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, Bot, Check, Circle, Clock3, LoaderCircle, MapPin,
  Play, Radio, RefreshCw, Square, Wifi, WifiOff,
} from 'lucide-react';
import { Language } from '../../../types';
import { EndpointView, MapView, mappingApi } from '../../../services/mappingApi';
import { MissionExecutionView, MissionView, missionApi } from '../../../services/missionApi';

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

const WS_DEFAULT = 'ws://localhost:9090';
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
  const text = {
    title: vi ? 'Chạy thử với Gazebo' : 'Test with Gazebo',
    intro: vi ? 'Chạy lại các điểm điều hướng từ snapshot Mission trên Nav2 trong Gazebo.' : 'Replay navigation points from a saved Mission snapshot through Nav2 in Gazebo.',
    selectMission: vi ? 'Chọn nhiệm vụ' : 'Select mission',
    refresh: vi ? 'Tải lại' : 'Refresh',
    loading: vi ? 'Đang tải nhiệm vụ…' : 'Loading missions…',
    noMissions: vi ? 'Nhà này chưa có nhiệm vụ để chạy thử.' : 'This home has no missions to test.',
    selectHint: vi ? 'Chọn một nhiệm vụ để đọc các bước và endpoint đã lưu.' : 'Select a mission to load its saved steps and endpoints.',
    connect: vi ? 'Kết nối Gazebo' : 'Connect Gazebo',
    disconnect: vi ? 'Ngắt kết nối' : 'Disconnect',
    rosUrl: vi ? 'Địa chỉ ROSBridge WebSocket' : 'ROSBridge WebSocket URL',
    connectInfo: vi ? 'Cần ROS 2, Nav2 và rosbridge đang chạy trên cùng simulation.' : 'ROS 2, Nav2, and rosbridge must be running for this simulation.',
    safetyTitle: vi ? 'Xác nhận môi trường mô phỏng' : 'Confirm simulation environment',
    safetyBody: vi ? 'Tab này gửi mục tiêu Nav2 tới địa chỉ bên trên. Chỉ kết nối ROSBridge của Gazebo, không dùng địa chỉ robot thật.' : 'This tab publishes Nav2 goals to the URL above. Connect only to Gazebo rosbridge, never to a physical robot.',
    confirm: vi ? 'Tôi xác nhận đây là ROSBridge của Gazebo.' : 'I confirm this is the Gazebo ROSBridge.',
    clock: vi ? 'Đồng hồ simulation (/clock)' : 'Simulation clock (/clock)',
    pose: vi ? 'Vị trí trong map (/amcl_pose)' : 'Map pose (/amcl_pose)',
    steps: vi ? 'Các điểm trong nhiệm vụ' : 'Mission waypoints',
    noRoute: vi ? 'Mission này chưa có snapshot bước chạy thử.' : 'This Mission has no executable snapshot.',
    noEndpoints: vi ? 'Không tìm thấy tọa độ endpoint trong map cho các bước của nhiệm vụ.' : 'Could not resolve the Mission endpoints on this map.',
    unsupported: vi ? 'Chạy thử hiện hỗ trợ bước NAVIGATE / MOVE_TO_POINT.' : 'Test runs currently support NAVIGATE / MOVE_TO_POINT steps.',
    start: vi ? 'Bắt đầu chạy thử' : 'Start test run',
    stop: vi ? 'Dừng tại vị trí hiện tại' : 'Stop at current position',
    rerun: vi ? 'Chạy lại' : 'Run again',
    ready: vi ? 'Sẵn sàng' : 'Ready',
    running: vi ? 'Đang chạy' : 'Running',
    completed: vi ? 'Hoàn thành' : 'Completed',
    stopped: vi ? 'Đã dừng' : 'Stopped',
    failed: vi ? 'Không thể chạy' : 'Run failed',
    waiting: vi ? 'Chờ robot đến điểm' : 'Waiting for robot to reach waypoint',
    reached: vi ? 'Đã đến điểm' : 'Waypoint reached',
    step: vi ? 'Bước' : 'Step',
    map: vi ? 'Bản đồ' : 'Map',
    frame: vi ? 'Frame' : 'Frame',
    robot: vi ? 'Robot' : 'Robot',
    remaining: vi ? 'Còn lại' : 'Remaining',
    progress: vi ? 'Tiến độ chạy thử' : 'Test progress',
    resolveError: vi ? 'Không thể tải snapshot Mission hoặc map. Hãy tải lại và thử lại.' : 'Could not load the Mission snapshot or map. Refresh and try again.',
    checkClock: vi ? 'Chưa nhận được /clock từ simulation.' : 'No /clock received from the simulation.',
    checkPose: vi ? 'Chưa nhận được pose ở frame map.' : 'No pose received in the map frame.',
    frameMismatch: vi ? 'Frame của map và pose không khớp.' : 'The map and pose frames do not match.',
    goalSent: vi ? 'Đã gửi điểm đến' : 'Goal sent',
    holdSent: vi ? 'Đã yêu cầu Nav2 giữ vị trí hiện tại.' : 'Asked Nav2 to hold the current position.',
    timeout: vi ? 'Quá thời gian chờ tại điểm.' : 'Timed out while waiting for waypoint.',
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
  const [goalSentAt, setGoalSentAt] = useState(0);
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
  const simulationReady = connection === 'connected' && freshClock && freshPose && frameMatches;
  const canStart = !!selectedMission && !!execution?.snapshot && route.length > 0 && !unsupportedSteps.length && !unresolvedSteps.length && !outOfBoundsSteps.length && simulationReady && confirmedSimulation && runState !== 'running' && !dataLoading;
  const targetRoute = route.filter((step) => step.supported && step.endpoint);
  const activeStep = activeIndex >= 0 ? targetRoute[activeIndex] : null;
  const stepDistance = activeStep?.endpoint && pose ? Math.hypot(activeStep.endpoint.x - pose.x, activeStep.endpoint.y - pose.y) : null;
  const completedCount = completedIds.length;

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
        setConnectionError(vi ? `Không kết nối được ROSBridge tại ${nextUrl}.` : `Could not connect to ROSBridge at ${nextUrl}.`);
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
    publishStep(0);
  };

  const stopRun = () => {
    sendHoldGoal();
    finishRun('stopped', text.holdSent);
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
            ? (vi ? 'Có endpoint nằm ngoài phạm vi map hiện tại.' : 'Some endpoints are outside the current map bounds.')
            : '';

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm shadow-slate-900/[0.025] sm:px-5">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.13em] text-sky-700"><Radio className="h-3.5 w-3.5" />{vi ? 'ROS 2 • NAV2 • GAZEBO' : 'ROS 2 • NAV2 • GAZEBO'}</div>
          <h2 className="text-base font-bold text-slate-900">{text.title}</h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">{text.intro}</p>
        </div>
        <button type="button" onClick={() => void loadMissions()} disabled={missionLoading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"><RefreshCw className={`h-3.5 w-3.5 ${missionLoading ? 'animate-spin' : ''}`} />{text.refresh}</button>
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-900/[0.025] sm:p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><Bot className="h-4 w-4 text-sky-700" />{text.selectMission}</div>
            <div className="mt-3 flex gap-2">
              <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} disabled={missionLoading || !missions.length || runState === 'running'} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100">
                <option value="">{missionLoading ? text.loading : text.selectHint}</option>
                {missions.map((mission) => <option key={mission.id} value={mission.id}>#{mission.id} · {mission.name} · {mission.status}</option>)}
              </select>
            </div>
            {missionError && <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-xs text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{missionError}</p>}
            {!missionError && !missionLoading && missions.length === 0 && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">{text.noMissions}</p>}
            {selectedMission && <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-600"><span><strong className="text-slate-800">{text.robot}:</strong> #{selectedMission.robotId}</span><span><strong className="text-slate-800">{text.map}:</strong> {map?.mapName || '—'}</span>{map && <span><strong className="text-slate-800">{text.frame}:</strong> {map.frameId}</span>}</div>}
            {dataLoading && <div className="mt-3 flex items-center gap-2 text-xs text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />{text.loading}</div>}
            {dataError && <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-xs text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{dataError}</p>}
            {validationMessage && selectedMission && !dataLoading && <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{validationMessage}</p>}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-900/[0.025] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="text-sm font-bold text-slate-800">{text.steps}</h3><p className="mt-1 text-xs text-slate-500">{selectedMission ? `${targetRoute.length} ${vi ? 'điểm điều hướng' : 'navigation points'}` : text.selectHint}</p></div>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${connection === 'connected' ? 'bg-emerald-50 text-emerald-700' : connection === 'connecting' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'}`}><span className={`h-1.5 w-1.5 rounded-full ${connection === 'connected' ? 'bg-emerald-500' : connection === 'connecting' ? 'animate-pulse bg-amber-500' : 'bg-current'}`} />{connection === 'connected' ? 'ROSBridge' : connection === 'connecting' ? (vi ? 'Đang kết nối' : 'Connecting') : (vi ? 'Chưa kết nối' : 'Disconnected')}</span>
            </div>
            {targetRoute.length > 0 ? <ol className="mt-4 space-y-2">{targetRoute.map((step, index) => {
              const done = completedIds.includes(step.id);
              const active = runState === 'running' && activeIndex === index;
              return <li key={step.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${done ? 'border-emerald-200 bg-emerald-50/70' : active ? 'border-sky-300 bg-sky-50' : 'border-slate-100 bg-slate-50/70'}`}>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${done ? 'bg-emerald-100 text-emerald-700' : active ? 'bg-sky-100 text-sky-700' : 'bg-white text-slate-400'}`}>{done ? <Check className="h-4 w-4" /> : active ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <span className="font-mono text-[11px]">{index + 1}</span>}</span>
                <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-800">{step.endpoint?.name || step.endpointKey || step.taskName}</p><p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">{step.endpoint ? `(${step.endpoint.x.toFixed(2)}, ${step.endpoint.y.toFixed(2)}) m` : step.taskName}</p></div>
                <span className={`shrink-0 text-[10px] font-semibold ${done ? 'text-emerald-700' : active ? 'text-sky-700' : 'text-slate-400'}`}>{done ? text.reached : active ? text.waiting : ''}</span>
              </li>;
            })}</ol> : <p className="mt-4 rounded-lg bg-slate-50 px-3 py-8 text-center text-xs text-slate-500">{selectedMission ? text.noRoute : text.selectHint}</p>}
            {runState === 'running' && activeStep && <div className="mt-4"><div className="flex justify-between text-[11px] text-slate-500"><span>{text.progress}</span><span>{completedCount}/{targetRoute.length} · {stepDistance == null ? '—' : formatMeters(stepDistance)}</span></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-600 transition-all" style={{ width: `${Math.round(completedCount / targetRoute.length * 100)}%` }} /></div></div>}
            {runError && <p className={`mt-3 rounded-lg px-3 py-2.5 text-xs leading-5 ${runState === 'failed' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>{runError}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {runState === 'running' ? <button type="button" onClick={stopRun} className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-200 bg-white px-4 text-xs font-semibold text-rose-700 hover:bg-rose-50"><Square className="h-3.5 w-3.5 fill-current" />{text.stop}</button> : <button type="button" onClick={startRun} disabled={!canStart} className="inline-flex h-10 items-center gap-2 rounded-lg bg-sky-700 px-4 text-xs font-semibold text-white shadow-sm hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-45"><Play className="h-3.5 w-3.5 fill-current" />{runState === 'completed' || runState === 'stopped' || runState === 'failed' ? text.rerun : text.start}</button>}
              {(runState === 'completed' || runState === 'stopped' || runState === 'failed') && <span className={`inline-flex h-10 items-center gap-2 rounded-lg px-3 text-xs font-semibold ${runState === 'completed' ? 'bg-emerald-50 text-emerald-700' : runState === 'failed' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>{runState === 'completed' ? <Check className="h-4 w-4" /> : runState === 'failed' ? <AlertCircle className="h-4 w-4" /> : <Square className="h-3.5 w-3.5" />}{runState === 'completed' ? text.completed : runState === 'failed' ? text.failed : text.stopped}</span>}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-900/[0.025] sm:p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><Wifi className="h-4 w-4 text-sky-700" />{vi ? 'Kết nối simulation' : 'Simulation connection'}</div>
            <p className="mt-1 text-xs leading-5 text-slate-500">{text.connectInfo}</p>
            <label className="mt-3 block text-[11px] font-semibold text-slate-600">{text.rosUrl}<input value={urlDraft} onChange={(event) => setUrlDraft(event.target.value)} disabled={connection === 'connected'} spellCheck={false} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs text-slate-700 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50" placeholder={WS_DEFAULT} /></label>
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800">{text.safetyBody}</p>
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-xs text-slate-700"><input type="checkbox" checked={confirmedSimulation} onChange={(event) => setConfirmedSimulation(event.target.checked)} disabled={connection !== 'connected'} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-500" /><span>{text.confirm}</span></label>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {connection === 'connected' ? <button type="button" onClick={closeConnection} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"><WifiOff className="h-3.5 w-3.5" />{text.disconnect}</button> : <button type="button" onClick={connect} disabled={connection === 'connecting'} className="inline-flex h-9 items-center gap-2 rounded-lg bg-sky-700 px-3 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60">{connection === 'connecting' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Wifi className="h-3.5 w-3.5" />}{connection === 'connecting' ? (vi ? 'Đang kết nối…' : 'Connecting…') : text.connect}</button>}
              {connection === 'connected' && <span className="truncate font-mono text-[10px] text-slate-500">{rosUrl}</span>}
            </div>
            {(connectionError || connection === 'connected') && <p className={`mt-3 text-[11px] ${connectionError ? 'text-rose-700' : 'text-emerald-700'}`}>{connectionError || (vi ? 'Đã mở kết nối WebSocket.' : 'WebSocket is connected.')}</p>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <TelemetryPill label={text.clock} ready={freshClock} value={freshClock ? (vi ? 'Đang chạy' : 'Live') : (vi ? 'Chưa nhận' : 'Waiting')} />
              <TelemetryPill label={text.pose} ready={freshPose && frameMatches} value={pose && freshPose ? `${pose.x.toFixed(2)}, ${pose.y.toFixed(2)} m` : (vi ? 'Chưa nhận' : 'Waiting')} />
            </div>
            {connection === 'connected' && !freshClock && <p className="mt-2 text-[11px] text-amber-700">{text.checkClock}</p>}
            {connection === 'connected' && freshClock && !freshPose && <p className="mt-2 text-[11px] text-amber-700">{text.checkPose}</p>}
            {pose && map && !frameMatches && <p className="mt-2 text-[11px] text-rose-700">{text.frameMismatch} ({pose.frameId || 'unknown'} → {map.frameId})</p>}
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.025]">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"><div className="flex items-center gap-2 text-xs font-bold text-slate-800"><MapPin className="h-4 w-4 text-sky-700" />{text.map}</div>{map && <span className="truncate text-[10px] text-slate-500">{map.mapName} · {map.frameId}</span>}</div>
            {map ? <MapPreview map={map} endpoints={endpoints} pose={pose} active={activeStep?.endpoint || null} /> : <div className="flex h-56 items-center justify-center bg-slate-50 text-xs text-slate-400">{selectedMission ? text.loading : text.selectHint}</div>}
            {pose && <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500"><span className="inline-flex items-center gap-1.5"><Bot className="h-3.5 w-3.5 text-sky-700" />{pose.x.toFixed(2)}, {pose.y.toFixed(2)} m</span><span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" />{pose.frameId || '—'}</span></div>}
          </section>
          <p className="flex items-start gap-2 rounded-lg border border-sky-100 bg-sky-50/70 px-3 py-2.5 text-[11px] leading-5 text-sky-900"><Circle className="mt-1 h-2 w-2 shrink-0 fill-current" />{vi ? 'Lần chạy thử chỉ giữ trạng thái tiến độ trên trang này; không đổi trạng thái Mission hoặc ghi sự kiện vào BE.' : 'This run keeps progress in this page only; it does not change Mission status or write events to the backend.'}</p>
        </div>
      </div>
    </section>
  );
};

function TelemetryPill({ label, value, ready }: { label: string; value: string; ready: boolean }) {
  return <div className={`min-w-0 rounded-lg border px-3 py-2 ${ready ? 'border-emerald-100 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'}`}><p className="truncate text-[10px] font-medium text-slate-500">{label}</p><p className={`mt-1 truncate text-[11px] font-semibold ${ready ? 'text-emerald-700' : 'text-slate-500'}`}>{value}</p></div>;
}

function MapPreview({ map, endpoints, pose, active }: { map: MapView; endpoints: EndpointView[]; pose: Pose | null; active: EndpointView | null }) {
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
  const toPoint = (x: number, y: number) => ({ x: (x - map.originX) / map.resolution, y: height - (y - map.originY) / map.resolution });
  const robot = pose ? toPoint(pose.x, pose.y) : null;
  const target = active ? toPoint(active.x, active.y) : null;
  return <div className="relative h-56 overflow-hidden bg-slate-100">
    <svg className="h-full w-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mission map preview">
      {imageUrl ? <image href={imageUrl} x="0" y="0" width={width} height={height} preserveAspectRatio="none" /> : <rect x="0" y="0" width={width} height={height} fill="#eef2f7" />}
      {endpoints.map((endpoint) => { const p = toPoint(endpoint.x, endpoint.y); return <g key={endpoint.endpointId}><circle cx={p.x} cy={p.y} r={Math.max(width, height) * 0.009} fill="#0284c7" stroke="white" strokeWidth={Math.max(width, height) * 0.003} /><title>{endpoint.name}</title></g>; })}
      {target && <g><circle cx={target.x} cy={target.y} r={Math.max(width, height) * 0.02} fill="none" stroke="#f97316" strokeWidth={Math.max(width, height) * 0.006} /><circle cx={target.x} cy={target.y} r={Math.max(width, height) * 0.007} fill="#f97316" /></g>}
      {robot && <g transform={`translate(${robot.x} ${robot.y}) rotate(${-pose!.yaw * 180 / Math.PI})`}><circle r={Math.max(width, height) * 0.017} fill="#0ea5e9" stroke="white" strokeWidth={Math.max(width, height) * 0.004} /><path d={`M 0 ${-Math.max(width, height) * 0.027} L ${Math.max(width, height) * 0.011} ${Math.max(width, height) * 0.008} L 0 ${Math.max(width, height) * 0.002} L ${-Math.max(width, height) * 0.011} ${Math.max(width, height) * 0.008} Z`} fill="white" /></g>}
    </svg>
    <div className="absolute bottom-2 left-2 flex flex-wrap gap-1.5"><MapLegend color="bg-sky-600" label="Endpoint" /><MapLegend color="bg-orange-500" label="Goal" /><MapLegend color="bg-white ring-1 ring-sky-500" label="Robot" /></div>
    {map.width > 0 && map.resolution > 0 && <div className="absolute right-2 top-2 rounded-md bg-white/90 px-2 py-1 font-mono text-[9px] text-slate-500 shadow-sm">{(map.width * map.resolution).toFixed(1)} × {(map.height * map.resolution).toFixed(1)} m</div>}
  </div>;
}

function MapLegend({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-1 rounded bg-white/90 px-1.5 py-1 text-[9px] font-medium text-slate-600 shadow-sm"><span className={`h-2 w-2 rounded-full ${color}`} />{label}</span>;
}
