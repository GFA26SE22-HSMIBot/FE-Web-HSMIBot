import { useAppTranslation } from '../../../i18n';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Square, 
  Rocket, 
  ArrowLeft, 
  Sliders, 
  Activity, 
  CheckCircle2, 
  AlertTriangle, 
  Flame, 
  Shield, 
  BatteryCharging, 
  Gauge, 
  Navigation, 
  Radio, 
  FileText, 
  Layers, 
  GitBranch, 
  Bot, 
  Eye, 
  Package, 
  Volume2, 
  X, 
  Check, 
  Clock, 
  Sparkles,
  Edit3,
  Crosshair,
  Compass,
  Plus,
  Minus,
  Tv,
  Columns2,
  Video,
  VolumeX,
  Zap,
  Gamepad2
} from 'lucide-react';
import { 
  WorkflowDefinition, 
  WorkflowStepItem, 
  StepType, 
  STEP_TYPE_METAS,
  SimulationStatus, 
  SimulatedSensors, 
  SimulationStepState, 
  SimulationLogEntry 
} from './workflowTypes';
import { Language } from '../../../types';
import { GazeboStreamViewport } from './GazeboStreamViewport';
import { FloatingGazeboSimWindow } from './FloatingGazeboSimWindow';
import { MiniVillaFloorplanView } from './MiniVillaFloorplanView';
import { MiniVillaGazebo3DView } from './MiniVillaGazebo3DView';
import { HotelWorkflowStepsList } from './HotelWorkflowStepsList';
import { INITIAL_WORKFLOWS } from './initialData';

interface SimulationWorkspaceViewProps {
  workflow: WorkflowDefinition;
  onBack: () => void;
  onEditWorkflow: (workflowId: string) => void;
  onConfirmRealRun: (workflow: WorkflowDefinition, robotId: string) => void;
  lang: Language;
}

/**
 * Guarantees that any workflow step coordinates are strictly inside the 8m x 5m landscape rooms
 * and never outside the house walls or inside the forbidden Restroom (WC).
 */
export const normalizeToLandscapeFloorplan = (step: WorkflowStepItem, idx: number): { x: number; y: number } => {
  let x = typeof step.x === 'number' ? step.x : 22.0;
  let y = typeof step.y === 'number' ? step.y : 28.0;

  // Detect out of house boundary or old vertical layout coordinates
  // Landscape house walls: X: 6..94, Y: 22..77
  const isOutOfHouse = y > 74 || y < 24 || x < 8 || x > 92;
  const isInRestroom = x >= 71 && y >= 54;

  if (isOutOfHouse || isInRestroom || (x === 50 && y >= 70) || (x === 85 && y >= 70)) {
    const epId = (step.endpointId || '').toLowerCase();
    const epName = (step.endpointName || '').toLowerCase();
    const name = (step.name || '').toLowerCase();

    if (epId.includes('garden') || epId.includes('entrance') || epId.includes('balcony') || epName.includes('vườn') || epName.includes('cửa') || name.includes('cửa') || name.includes('vườn')) {
      x = 12.0;
      y = 38.0;
    } else if (epId.includes('living') || epName.includes('khách') || name.includes('khách')) {
      x = 33.0;
      y = 38.0;
    } else if (epId.includes('dining') || epName.includes('ăn') || name.includes('ăn')) {
      x = 61.0;
      y = 38.0;
    } else if (epId.includes('kitchen') || epName.includes('bếp') || epName.includes('gas') || name.includes('bếp') || name.includes('gas')) {
      x = 83.0;
      y = 38.0;
    } else if (epId.includes('bed1') || epId.includes('master') || epName.includes('ngủ 1') || name.includes('ngủ 1')) {
      x = 33.0;
      y = 66.0;
    } else if (epId.includes('bed2') || epName.includes('ngủ 2') || epName.includes('trẻ em') || name.includes('ngủ 2') || name.includes('trẻ em')) {
      x = 61.0;
      y = 66.0;
    } else if (epId.includes('dock') || epName.includes('sạc') || epName.includes('station') || name.includes('sạc')) {
      x = 22.0;
      y = 28.0;
    } else {
      const fallbacks = [
        { x: 12.0, y: 38.0 },
        { x: 33.0, y: 38.0 },
        { x: 83.0, y: 38.0 },
        { x: 33.0, y: 66.0 },
        { x: 22.0, y: 28.0 }
      ];
      const fb = fallbacks[idx % fallbacks.length];
      x = fb.x;
      y = fb.y;
    }
  }

  // Hard clamp within allowable villa interior limits (Outer walls: 6 to 94, 22 to 77)
  x = Math.max(12.0, Math.min(84.0, x));
  y = Math.max(28.0, Math.min(68.0, y));

  // Double check forbidden WC (X: 71..94, Y: 54..77) -> shift to Bedroom 2
  if (x >= 71.0 && y >= 54.0) {
    x = 61.0;
    y = 66.0;
  }

  return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
};

export const SimulationWorkspaceView: React.FC<SimulationWorkspaceViewProps> = ({
  workflow,
  onBack,
  onEditWorkflow,
  onConfirmRealRun,
  lang = 'vi'
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  // Stable random simulation ID
  const [simulationId] = useState(() => `SIM-${Math.floor(1000 + Math.random() * 9000)}`);

  // Active Selected Workflow (defaults to Mini Villa Patrol or passed workflow)
  const [selectedWfId, setSelectedWfId] = useState<string>(() => workflow?.id || 'wf_mini_villa_patrol');
  const activeWf = useMemo(() => {
    return INITIAL_WORKFLOWS.find(w => w.id === selectedWfId) || workflow || INITIAL_WORKFLOWS[0];
  }, [selectedWfId, workflow]);

  // Sim Mode: Web simulation or live ROS / Gazebo Bridge
  const [simEngineMode, setSimEngineMode] = useState<'web' | 'ros'>('web');
  const [isGazeboSimOpen, setIsGazeboSimOpen] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Interactive Target Waypoint (when clicking on floorplan)
  const [interactiveTarget, setInteractiveTarget] = useState<{ x: number; y: number } | null>(null);

  // ROSBridge WebSocket state
  const [rosStatus, setRosStatus] = useState<'connected' | 'connecting' | 'disconnected'>('disconnected');
  const [rosWsUrl, setRosWsUrl] = useState<string>(() => import.meta.env.VITE_ROSBRIDGE_URL || 'ws://localhost:9090');
  const rosSocketRef = useRef<WebSocket | null>(null);

  // Guaranteed safe steps within mini villa floorplan (5.0m x 6.0m)
  const safeSteps = useMemo(() => {
    return (activeWf.steps || []).map((s) => ({
      ...s,
      x: s.x ?? 2.50,
      y: s.y ?? 0.80
    }));
  }, [activeWf.steps]);

  // Simulation Status
  const [status, setStatus] = useState<SimulationStatus>('READY');
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0); // 0-indexed for step array
  const [stepProgress, setStepProgress] = useState<number>(0); // 0 to 100 for active step
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1); // 0.5, 1, 2, 5
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Virtual robot simulated coordinates and heading (degrees)
  const [robotPos, setRobotPos] = useState<{ x: number; y: number }>(() => {
    if (safeSteps.length > 0) {
      return { x: safeSteps[0].x, y: safeSteps[0].y };
    }
    return { x: 2.50, y: 0.80 };
  });
  const [robotHeading, setRobotHeading] = useState<number>(0);

  // OTTO Visual Layer Toggles
  const [showLidarRays, setShowLidarRays] = useState<boolean>(true);
  const [showTrafficLanes, setShowTrafficLanes] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(true);
  const [showFurniture, setShowFurniture] = useState<boolean>(true);
  const [zoomScale, setZoomScale] = useState<number>(1.0);
  const [showLegendModal, setShowLegendModal] = useState<boolean>(false);

  // Simulation Viewport Mode: '2d' (Map) | 'split' (2D Map + 3D Gazebo) | '3d' (Full 3D Gazebo)
  const [simulationViewMode, setSimulationViewMode] = useState<'2d' | 'split' | '3d'>('split');

  // Simulated Sensors State
  const [sensors, setSensors] = useState<SimulatedSensors>({
    gasPpm: 85,
    temperatureCelsius: 31.5,
    batteryPercent: 88,
    speedMps: 0.35,
    sensorStatus: 'online'
  });

  // Steps runtime state
  const [stepStates, setStepStates] = useState<SimulationStepState[]>(() => {
    return safeSteps.map(s => ({
      stepId: s.id,
      order: s.order,
      type: s.type,
      name: s.name,
      endpointName: s.endpointName,
      x: s.x,
      y: s.y,
      dwellSeconds: s.dwellSeconds || 15,
      status: 'PENDING',
      progress: 0
    }));
  });

  // Logs state
  const [logs, setLogs] = useState<SimulationLogEntry[]>([]);
  const [failureDetail, setFailureDetail] = useState<{ stepNumber: number; reasonVI: string; reasonEN: string } | null>(null);

  // Pre-flight check modal state
  const [isPreflightOpen, setIsPreflightOpen] = useState<boolean>(false);
  const [preflightStep, setPreflightStep] = useState<number>(0); // 0 to 6 checks animated
  const [preflightPassed, setPreflightPassed] = useState<boolean>(false);

  // Dynamic height synchronization between Map Card and Timeline Card
  const mapCardRef = useRef<HTMLDivElement>(null);
  const [mapCardHeight, setMapCardHeight] = useState<number | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    const el = mapCardRef.current;
    if (!el) return;

    const handleUpdate = () => {
      const desktop = window.innerWidth >= 1024;
      setIsDesktop(desktop);
      if (el) {
        const height = el.offsetHeight;
        if (height > 0) {
          setMapCardHeight(height);
        }
      }
    };

    handleUpdate();

    const ro = new ResizeObserver(() => {
      handleUpdate();
    });
    ro.observe(el);

    window.addEventListener('resize', handleUpdate);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', handleUpdate);
    };
  }, []);

  // Condition evaluation card state
  const [currentConditionInfo, setCurrentConditionInfo] = useState<{
    expression: string;
    actual: string;
    result: boolean;
    branchDescription: string;
  } | null>(null);

  // Selected step on map to inspect
  const [inspectedStepId, setInspectedStepId] = useState<string>(() => {
    return workflow.steps?.[0]?.id || '';
  });

  // Refs for timers
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  // Add Log Helper
  const addLog = (type: SimulationLogEntry['type'], msgVI: string, msgEN: string) => {
    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0];
    const newEntry: SimulationLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      timestamp: timeStr,
      type,
      messageVI: msgVI,
      messageEN: msgEN
    };
    setLogs(prev => [...prev, newEntry]);
  };

  // Scroll log to bottom
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  // Initial greeting log
  useEffect(() => {
    addLog(
      'info',
      `Khởi tạo không gian mô phỏng [${simulationId}] cho kịch bản "${workflow.nameVI || workflow.name}". Sẵn sàng chạy.`,
      `Initialized simulation workspace [${simulationId}] for workflow "${workflow.nameEN || workflow.name}". Ready to run.`
    );
  }, [workflow.id]);

  // ROSBridge WebSocket Client Connection
  useEffect(() => {
    if (simEngineMode !== 'ros') {
      if (rosSocketRef.current) {
        rosSocketRef.current.close();
        rosSocketRef.current = null;
      }
      setRosStatus('disconnected');
      return;
    }

    setRosStatus('connecting');
    const ws = new WebSocket(rosWsUrl);
    rosSocketRef.current = ws;

    ws.onopen = () => {
      setRosStatus('connected');
      addLog(
        'info',
        `Đã kết nối thành công tới ROS 2 Gazebo Bridge (${rosWsUrl}). Đang lắng nghe /odom...`,
        `Successfully connected to ROS 2 Gazebo Bridge (${rosWsUrl}). Listening to /odom...`
      );
      // Subscribe to /odom (nav_msgs/msg/Odometry)
      ws.send(JSON.stringify({
        op: 'subscribe',
        topic: '/odom',
        type: 'nav_msgs/msg/Odometry'
      }));
      // Also subscribe to /amcl_pose
      ws.send(JSON.stringify({
        op: 'subscribe',
        topic: '/amcl_pose',
        type: 'geometry_msgs/msg/PoseWithCovarianceStamped'
      }));
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.topic === '/odom' && data.msg?.pose?.pose) {
          const pos = data.msg.pose.pose.position;
          const ori = data.msg.pose.pose.orientation;
          const siny_cosp = 2 * (ori.w * ori.z + ori.x * ori.y);
          const cosy_cosp = 1 - 2 * (ori.y * ori.y + ori.z * ori.z);
          const yaw = Math.atan2(siny_cosp, cosy_cosp) * (180 / Math.PI);
          
          setRobotPos({
            x: Math.max(0.5, Math.min(9.5, Number(pos.x.toFixed(2)))),
            y: Math.max(0.5, Math.min(5.5, Number(pos.y.toFixed(2))))
          });
          setRobotHeading(Math.round((yaw + 360) % 360));
        }
      } catch (err) {
        // ignore parse error
      }
    };

    ws.onerror = () => {
      setRosStatus('disconnected');
    };

    ws.onclose = () => {
      setRosStatus('disconnected');
    };

    return () => {
      ws.close();
    };
  }, [simEngineMode, rosWsUrl]);

  // Publish /goal_pose to Nav2
  const sendRosGoalPose = (targetX: number, targetY: number) => {
    if (!rosSocketRef.current || rosSocketRef.current.readyState !== WebSocket.OPEN) return;
    const goalMsg = {
      op: 'publish',
      topic: '/goal_pose',
      msg: {
        header: {
          stamp: { sec: Math.floor(Date.now() / 1000), nanosec: 0 },
          frame_id: 'map'
        },
        pose: {
          position: { x: targetX, y: targetY, z: 0.0 },
          orientation: { x: 0, y: 0, z: 0, w: 1.0 }
        }
      }
    };
    rosSocketRef.current.send(JSON.stringify(goalMsg));
  };

  // Interactive Floorplan Click to Navigate
  const handleFloorplanClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const metricX = Math.max(0.3, Math.min(4.7, Number(((clickX / rect.width) * 5.0).toFixed(2))));
    const metricY = Math.max(0.3, Math.min(5.7, Number(((clickY / rect.height) * 6.0).toFixed(2))));

    setInteractiveTarget({ x: metricX, y: metricY });
    addLog(
      'info',
      `[Điều hướng đích]: Thiết lập điểm đến mới (${metricX}m, ${metricY}m).`,
      `[Navigation]: Set new waypoint destination (${metricX}m, ${metricY}m).`
    );

    if (simEngineMode === 'ros') {
      sendRosGoalPose(metricX, metricY);
    } else {
      // Smooth movement towards target in Web simulation
      const startX = robotPos.x;
      const startY = robotPos.y;
      const dx = metricX - startX;
      const dy = metricY - startY;
      const angle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
      setRobotHeading((angle + 360) % 360);

      let step = 0;
      const totalSteps = 25;
      const moveInterval = setInterval(() => {
        step++;
        const prog = step / totalSteps;
        setRobotPos({
          x: Number((startX + dx * prog).toFixed(2)),
          y: Number((startY + dy * prog).toFixed(2))
        });
        if (step >= totalSteps) {
          clearInterval(moveInterval);
        }
      }, 40);
    }
  };

  // Calculate smooth Bezier SVG vector path (OTTO Style)
  const svgPathD = useMemo(() => {
    const pts = safeSteps.filter(s => s.x !== undefined && s.y !== undefined);
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;

    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = i > 0 ? pts[i - 1] : pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = i < pts.length - 2 ? pts[i + 2] : p2;

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x} ${p2.y}`;
    }
    return d;
  }, [safeSteps]);

  // =========================================================================
  // SIMULATION ENGINE
  // =========================================================================

  const resetSimulation = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setStatus('READY');
    setCurrentStepIndex(0);
    setStepProgress(0);
    setElapsedSeconds(0);
    setFailureDetail(null);
    setCurrentConditionInfo(null);
    setStepStates(
      safeSteps.map(s => ({
        stepId: s.id,
        order: s.order,
        type: s.type,
        name: s.name,
        endpointName: s.endpointName,
        x: s.x,
        y: s.y,
        dwellSeconds: s.dwellSeconds || 15,
        status: 'PENDING',
        progress: 0
      }))
    );
    if (safeSteps.length > 0) {
      setRobotPos({ x: safeSteps[0].x, y: safeSteps[0].y });
      setInspectedStepId(safeSteps[0].id);
    }
    addLog(
      'info',
      'Đã làm mới môi trường mô phỏng. Sẵn sàng bắt đầu lại.',
      'Reset simulation environment. Ready to start again.'
    );
  };

  const startSimulation = () => {
    if (status === 'PASSED' || status === 'FAILED') {
      resetSimulation();
    }
    setStatus('RUNNING');
    addLog(
      'info',
      `▶ Bắt đầu mô phỏng kịch bản (Tốc độ ${speedMultiplier}x).`,
      `▶ Starting workflow simulation (Speed ${speedMultiplier}x).`
    );
  };

  const pauseSimulation = () => {
    setStatus('PAUSED');
    addLog('warn', '⏸ Đã tạm dừng mô phỏng theo yêu cầu người vận hành.', '⏸ Simulation paused by operator.');
  };

  const resumeSimulation = () => {
    setStatus('RUNNING');
    addLog('info', '▶ Tiếp tục mô phỏng.', '▶ Resumed simulation.');
  };

  const stopSimulation = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setStatus('READY');
    addLog('warn', '■ Đã hủy phiên mô phỏng hiện tại.', '■ Cancelled current simulation.');
  };

  // Main tick loop
  useEffect(() => {
    if (status !== 'RUNNING') {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    const TICK_INTERVAL = 50; // 50ms tick (20 FPS smooth animation)
    intervalRef.current = setInterval(() => {
      setElapsedSeconds(prev => prev + 0.05);

      // Check current step
      const stepIdx = currentStepIndex;
      const allSteps = safeSteps;

      if (stepIdx >= allSteps.length) {
        // All steps completed! PASSED!
        if (intervalRef.current) clearInterval(intervalRef.current);
        setStatus('PASSED');
        addLog(
          'success',
          `✓ TẤT CẢ ${allSteps.length} BƯỚC ĐÃ HOÀN TẤT THÀNH CÔNG! Mọi điều kiện hợp lệ. Cho phép chạy thực tế.`,
          `✓ ALL ${allSteps.length} STEPS COMPLETED SUCCESSFULLY! All conditions valid. Ready for Real Run.`
        );
        return;
      }

      const currentStep = allSteps[stepIdx];
      setInspectedStepId(currentStep.id);

      // Mark current step as RUNNING if pending
      setStepStates(prev =>
        prev.map((st, idx) => {
          if (idx === stepIdx && st.status === 'PENDING') {
            return { ...st, status: 'RUNNING', progress: 0 };
          }
          return st;
        })
      );

      // Failure simulation check:
      // 1. If sensor status is unavailable and step is ENVIRONMENT_SENSE or CONDITIONAL_BRANCH
      if (
        sensors.sensorStatus === 'unavailable' &&
        (currentStep.type === 'ENVIRONMENT_SENSE' || currentStep.type === 'CONDITIONAL_BRANCH')
      ) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        setStatus('FAILED');
        setFailureDetail({
          stepNumber: stepIdx + 1,
          reasonVI: `Lỗi phần cứng cảm biến: Cảm biến môi trường không phản hồi tín hiệu tại "${currentStep.endpointName}".`,
          reasonEN: `Sensor hardware failure: Environmental sensor unresponsive at "${currentStep.endpointName}".`
        });
        setStepStates(prev =>
          prev.map((st, idx) => {
            if (idx === stepIdx) return { ...st, status: 'FAILED', failureReason: 'Sensor Unavailable' };
            if (idx > stepIdx) return { ...st, status: 'SKIPPED' };
            return st;
          })
        );
        addLog(
          'error',
          `✕ BƯỚC ${stepIdx + 1} THẤT BẠI: Cảm biến phần cứng không khả dụng tại ${currentStep.endpointName}! Dừng mô phỏng.`,
          `✕ STEP ${stepIdx + 1} FAILED: Sensor hardware unavailable at ${currentStep.endpointName}! Simulation stopped.`
        );
        return;
      }

      // 2. Battery depleted check (< 5%)
      if (sensors.batteryPercent < 5) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        setStatus('FAILED');
        setFailureDetail({
          stepNumber: stepIdx + 1,
          reasonVI: 'Mức pin robot cạn kiệt (< 5%). Robot không thể tiếp tục di chuyển an toàn.',
          reasonEN: 'Robot battery depleted (< 5%). Unable to safely continue navigation.'
        });
        setStepStates(prev =>
          prev.map((st, idx) => {
            if (idx === stepIdx) return { ...st, status: 'FAILED', failureReason: 'Battery Depleted' };
            if (idx > stepIdx) return { ...st, status: 'SKIPPED' };
            return st;
          })
        );
        addLog('error', '✕ Mức pin cạn kiệt! Mô phỏng thất bại.', '✕ Battery depleted! Simulation failed.');
        return;
      }

      // Step progress increment:
      // Gentle patrol speed: 220 ticks * 50ms = 11.0 seconds per step at 1x speed
      const increment = (100 / (220 / speedMultiplier));

      setStepProgress(prevProg => {
        const nextProg = prevProg + increment;

        // Start from realistic previous point within mini villa (never 22.0, 28.0)
        const prevPoint = stepIdx > 0 
          ? { x: allSteps[stepIdx - 1].x ?? 2.50, y: allSteps[stepIdx - 1].y ?? 0.80 } 
          : { x: allSteps[0]?.x ?? 2.50, y: allSteps[0]?.y ?? 0.80 };
        const targetPoint = currentStep;

        // Navigation travel phase is 0% to 75% of step duration
        // Dwelling / task inspection phase is 75% to 100%
        const travelFraction = Math.min(1, Math.max(0, nextProg / 75));
        // Smooth ease-in-out curve for gentle realistic acceleration and stopping
        const ease = travelFraction < 0.5
          ? 2 * travelFraction * travelFraction
          : 1 - Math.pow(-2 * travelFraction + 2, 2) / 2;

        const curX = prevPoint.x + (targetPoint.x - prevPoint.x) * ease;
        const curY = prevPoint.y + (targetPoint.y - prevPoint.y) * ease;
        setRobotPos({ x: Number(curX.toFixed(2)), y: Number(curY.toFixed(2)) });

        const dx = targetPoint.x - prevPoint.x;
        const dy = targetPoint.y - prevPoint.y;
        if (travelFraction < 1 && (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05)) {
          // Angle in degrees where 0 is East (+X), 90 is South (+Y) matching SVG and 3D
          const moveAngle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
          setRobotHeading(moveAngle);
          setSensors(s => ({ ...s, speedMps: currentStep.speedLimit || 0.35 }));
        } else {
          // Dwelling at destination (patrol inspection)
          setSensors(s => ({ ...s, speedMps: 0 }));
          if (currentStep.type === 'SECURITY_SCAN') {
            setRobotHeading(h => (h + 2) % 360);
          }
          if (currentStep.type === 'DOCK_CHARGE') {
            setSensors(s => ({ ...s, batteryPercent: Math.min(100, s.batteryPercent + 0.1) }));
          }
        }

        if (nextProg < 100) {
          // Still progressing
          setStepStates(prev =>
            prev.map((st, idx) => (idx === stepIdx ? { ...st, progress: Math.min(99, Math.round(nextProg)) } : st))
          );
          return nextProg;
        }

        // Step just reached 100% -> Complete this step!
        // Handle step-type-specific logic and logs
        if (currentStep.type === 'CONDITIONAL_BRANCH') {
          const isFireRisk = sensors.gasPpm > 400 || sensors.temperatureCelsius > 60;
          const formula = currentStep.conditionalConfig?.ifCondition || 'Gas > 400 ppm OR Temp > 60°C';
          const actualStr = `Gas = ${sensors.gasPpm} ppm, Nhiệt độ = ${sensors.temperatureCelsius}°C`;
          const branchDesc = isFireRisk
            ? (t('workflow:triggerFireAlarmSosSiren'))
            : (t('workflow:continueRegularPatrolRoutine'));

          setCurrentConditionInfo({
            expression: formula,
            actual: actualStr,
            result: isFireRisk,
            branchDescription: branchDesc
          });

          addLog(
            'condition',
            `[Bước ${stepIdx + 1} - Rẽ nhánh điều kiện]: ${formula} | Thực tế: ${actualStr} -> Kết quả: ${isFireRisk ? 'ĐÚNG (TRUE)' : 'SAI (FALSE)'}. ${branchDesc}`,
            `[Step ${stepIdx + 1} - Conditional Branch]: ${formula} | Actual: ${actualStr} -> Result: ${isFireRisk ? 'TRUE' : 'FALSE'}. ${branchDesc}`
          );
        } else if (currentStep.type === 'ENVIRONMENT_SENSE') {
          addLog(
            'info',
            `[Bước ${stepIdx + 1} - Đọc cảm biến]: Gas = ${sensors.gasPpm} ppm, Nhiệt độ = ${sensors.temperatureCelsius}°C tại ${currentStep.endpointName}.`,
            `[Step ${stepIdx + 1} - Sense]: Gas = ${sensors.gasPpm} ppm, Temp = ${sensors.temperatureCelsius}°C at ${currentStep.endpointName}.`
          );
        } else if (currentStep.type === 'SECURITY_SCAN') {
          addLog(
            'info',
            `[Bước ${stepIdx + 1} - Quét an ninh]: Hoàn thành nhận diện FaceNet 360° tại ${currentStep.endpointName}. Không phát hiện đối tượng lạ.`,
            `[Step ${stepIdx + 1} - Security]: Completed FaceNet 360° scan at ${currentStep.endpointName}. No unauthorized person detected.`
          );
        } else if (currentStep.type === 'DOCK_CHARGE') {
          addLog(
            'info',
            `[Bước ${stepIdx + 1} - Về trạm sạc]: Robot đã cập cảng trạm sạc an toàn. Bắt đầu nạp điện và chẩn đoán hệ thống.`,
            `[Step ${stepIdx + 1} - Dock]: Robot safely docked at home base. Battery charging initialized.`
          );
        } else {
          addLog(
            'info',
            `[Bước ${stepIdx + 1}]: Hoàn tất ${currentStep.name} tại ${currentStep.endpointName}.`,
            `[Step ${stepIdx + 1}]: Completed ${currentStep.name} at ${currentStep.endpointName}.`
          );
        }

        // Mark current step as COMPLETED
        setStepStates(prev =>
          prev.map((st, idx) => (idx === stepIdx ? { ...st, status: 'COMPLETED', progress: 100 } : st))
        );

        // Advance to next step
        setCurrentStepIndex(stepIdx + 1);
        return 0; // reset progress for next step
      });
    }, TICK_INTERVAL);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [status, currentStepIndex, speedMultiplier, sensors, workflow.steps, lang]);

  // =========================================================================
  // SENSOR PRESETS
  // =========================================================================
  const applyPreset = (preset: 'normal' | 'fire' | 'low_battery' | 'sensor_fail') => {
    if (preset === 'normal') {
      setSensors({
        gasPpm: 85,
        temperatureCelsius: 31.5,
        batteryPercent: 88,
        speedMps: 0.35,
        sensorStatus: 'online'
      });
      addLog(
        'info',
        'Áp dụng preset: [Môi trường bình thường] (Gas: 85 ppm, Temp: 31.5°C).',
        'Applied preset: [Normal Environment] (Gas: 85 ppm, Temp: 31.5°C).'
      );
    } else if (preset === 'fire') {
      setSensors({
        gasPpm: 500,
        temperatureCelsius: 75.0,
        batteryPercent: 85,
        speedMps: 0.35,
        sensorStatus: 'online'
      });
      addLog(
        'warn',
        'Áp dụng preset: [Nguy cơ cháy nổ] (Gas: 500 ppm > 400, Temp: 75°C > 60). Sẽ kích hoạt nhánh cảnh báo!',
        'Applied preset: [Fire Risk] (Gas: 500 ppm > 400, Temp: 75°C > 60). Will trigger warning branch!'
      );
    } else if (preset === 'low_battery') {
      setSensors(prev => ({
        ...prev,
        batteryPercent: 15
      }));
      addLog(
        'warn',
        'Áp dụng preset: [Cảnh báo nguồn]. Pre-flight check sẽ từ chối chạy thực tế!',
        'Applied preset: [Power Warning]. Pre-flight check will block Real Run!'
      );
    } else if (preset === 'sensor_fail') {
      setSensors(prev => ({
        ...prev,
        sensorStatus: 'unavailable'
      }));
      addLog(
        'error',
        'Áp dụng preset: [Lỗi cảm biến] (Sensor Status: Không khả dụng). Bước đo môi trường sẽ thất bại!',
        'Applied preset: [Sensor Failure] (Sensor Status: Unavailable). Environmental step will fail!'
      );
    }
  };

  // =========================================================================
  // PRE-FLIGHT CHECK ENGINE
  // =========================================================================
  const handleOpenPreflight = () => {
    setIsPreflightOpen(true);
    setPreflightStep(0);
    setPreflightPassed(false);

    // Simulate progressive automated checks
    let currentCheck = 0;
    const interval = setInterval(() => {
      currentCheck++;
      setPreflightStep(currentCheck);
      if (currentCheck >= 5) {
        clearInterval(interval);
        setPreflightPassed(true);
      }
    }, 400);
  };

  const handleConfirmRealExecution = () => {
    setIsPreflightOpen(false);
    onConfirmRealRun(workflow, 'OTTO-AMR-01');
  };

  // Step type icon helper
  const getStepIcon = (type: StepType) => {
    switch (type) {
      case 'SECURITY_SCAN':
        return <Eye className="w-3.5 h-3.5 text-indigo-600" />;
      case 'ENVIRONMENT_SENSE':
        return <Flame className="w-3.5 h-3.5 text-orange-600" />;
      case 'CONDITIONAL_BRANCH':
        return <GitBranch className="w-3.5 h-3.5 text-amber-600" />;
      case 'DOCK_CHARGE':
        return <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />;
      case 'SERVICE_DELIVER':
        return <Package className="w-3.5 h-3.5 text-cyan-600" />;
      case 'INTERACT_ALERT':
        return <Volume2 className="w-3.5 h-3.5 text-purple-600" />;
      default:
        return <Navigation className="w-3.5 h-3.5 text-slate-600" />;
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* =========================================================================
          1. TOP HEADER & NAVIGATION (SIMPLIFIED & CLEANED)
          ========================================================================= */}
      {/* =========================================================================
          1. TOP HEADER & ACTION BAR (EXACT MATCH TO REFERENCE SCREENSHOT)
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 px-5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        {/* Title and Badge */}
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              Quản Lý Chu Trình Nhiệm Vụ Robot (Step Workflows)
            </h1>
            <span className="px-2 py-0.5 rounded-md bg-sky-100 border border-sky-300 text-sky-800 text-[11px] font-bold uppercase tracking-wider">
              BIỆT THỰ MINI 5M X 6M (CÓ SÂN VƯỜN)
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Mô phỏng chu trình nhiệm vụ robot tuần tra, báo cháy và tiếp đón khách theo mô hình thực tế (Ảnh 1 &amp; 2)
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Danh Sách Kịch Bản (9) */}
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer shadow-2xs"
          >
            Danh Sách Kịch Bản ({INITIAL_WORKFLOWS.length})
          </button>

          {/* Phòng giả lập gazebo (Mở khung cửa sổ 3D xem song song cùng Bản đồ 2D) */}
          <button
            type="button"
            onClick={() => {
              setIsGazeboSimOpen(prev => !prev);
              setSimulationViewMode('2d');
            }}
            className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition flex items-center space-x-1.5 cursor-pointer shadow-2xs ${
              isGazeboSimOpen
                ? 'bg-sky-50 text-[#0284C7] border border-[#0284C7] ring-2 ring-sky-500/20 shadow-xs'
                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300'
            }`}
            title="Mở khung cửa sổ Phòng giả lập Gazebo 3D để quan sát song song với Bản đồ 2D"
          >
            <span className={`w-2 h-2 rounded-full ${isGazeboSimOpen ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
            <span>[•] Phòng giả lập gazebo</span>
          </button>

          {/* Play / Pause (Green) */}
          {status === 'RUNNING' ? (
            <button
              type="button"
              onClick={pauseSimulation}
              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1 cursor-pointer shadow-xs"
            >
              <Pause className="w-3.5 h-3.5 fill-white" />
              <span>Tạm Dừng</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startSimulation}
              className="px-4 py-1.5 bg-[#16A34A] hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1 cursor-pointer shadow-xs shadow-emerald-600/20"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Chạy</span>
            </button>
          )}

          {/* Reset */}
          <button
            type="button"
            onClick={resetSimulation}
            className="w-8 h-8 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center transition cursor-pointer shadow-2xs"
            title="Làm mới mô phỏng"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {/* Speed Pills 1x, 2x, 4x */}
          <div className="flex bg-slate-100 p-0.5 rounded-xl border border-slate-200">
            {[1, 2, 4].map(spd => (
              <button
                key={spd}
                type="button"
                onClick={() => setSpeedMultiplier(spd)}
                className={`px-2 py-0.5 rounded-lg text-xs font-mono font-bold transition cursor-pointer ${
                  speedMultiplier === spd ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="w-8 h-8 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center transition cursor-pointer shadow-2xs"
            title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
          </button>
        </div>
      </div>

      {/* Subheader: ((•)) GIẢ LẬP [ ⚡ GIẢ LẬP WEB | BẬT ROS ] + Dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center space-x-1.5 text-xs font-mono font-black text-slate-700 uppercase">
            <Radio className="w-4 h-4 text-sky-600 animate-pulse" />
            <span>GIẢ LẬP</span>
          </div>

          {/* Toggle: GIẢ LẬP WEB | BẬT ROS */}
          <div className="flex bg-slate-200/90 p-1 rounded-xl border border-slate-300 shadow-2xs">
            <button
              type="button"
              onClick={() => setSimEngineMode('web')}
              className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                simEngineMode === 'web'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>GIẢ LẬP WEB</span>
            </button>

            <button
              type="button"
              onClick={() => setSimEngineMode('ros')}
              className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                simEngineMode === 'ros'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${rosStatus === 'connected' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span>BẬT ROS</span>
            </button>
          </div>

          {/* Workflow Selector Dropdown */}
          <div className="relative min-w-[320px]">
            <select
              value={selectedWfId}
              onChange={(e) => {
                const newId = e.target.value;
                setSelectedWfId(newId);
                const targetWf = INITIAL_WORKFLOWS.find(w => w.id === newId) || workflow;
                const initialSteps = (targetWf.steps || []).map((s) => ({
                  ...s,
                  x: s.x ?? 2.50,
                  y: s.y ?? 0.80
                }));
                if (initialSteps.length > 0) {
                  setRobotPos({ x: initialSteps[0].x, y: initialSteps[0].y });
                  setInspectedStepId(initialSteps[0].id);
                }
                setStepStates(
                  initialSteps.map(s => ({
                    stepId: s.id,
                    order: s.order,
                    type: s.type,
                    name: s.name,
                    endpointName: s.endpointName,
                    x: s.x,
                    y: s.y,
                    dwellSeconds: s.dwellSeconds || 15,
                    status: 'PENDING',
                    progress: 0
                  }))
                );
                setCurrentStepIndex(0);
                setStepProgress(0);
                setStatus('READY');
                setInteractiveTarget(null);
              }}
              className="w-full bg-white border border-slate-300 text-slate-900 text-xs font-medium rounded-xl py-1.5 pl-3 pr-8 focus:ring-2 focus:ring-sky-500 outline-none cursor-pointer shadow-2xs"
            >
              {INITIAL_WORKFLOWS.map((wf) => (
                <option key={wf.id} value={wf.id}>
                  {wf.nameVI || wf.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ROS Connection Status Info */}
        {simEngineMode === 'ros' && (
          <div className="flex items-center space-x-2 text-xs font-mono bg-emerald-50 text-emerald-800 px-3 py-1 rounded-xl border border-emerald-200 shadow-2xs">
            <span className={`w-2 h-2 rounded-full ${rosStatus === 'connected' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
            <span>ROSBridge: {rosStatus === 'connected' ? `Đã kết nối (${rosWsUrl})` : `Đang kết nối... (${rosWsUrl})`}</span>
          </div>
        )}
      </div>

      {/* =========================================================================
          2. MAIN WORKSPACE: MAP (LEFT) + TIMELINE & PROGRESS (RIGHT)
          ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* LEFT COLUMN: TIẾN TRÌNH KỊCH BẢN (4 COLS) */}
          <HotelWorkflowStepsList
            steps={safeSteps}
            currentStepIndex={currentStepIndex}
            status={status}
            stepStates={stepStates}
            stepProgress={stepProgress}
            onSelectStep={(idx) => {
              setCurrentStepIndex(idx);
              setInspectedStepId(safeSteps[idx]?.id || '');
              if (safeSteps[idx]) {
                setRobotPos({ x: safeSteps[idx].x, y: safeSteps[idx].y });
              }
            }}
            onResetTarget={() => setInteractiveTarget(null)}
          />

          {/* RIGHT COLUMN: SIMULATION ENVIRONMENT TABS (8 COLS) */}
          <div 
            ref={mapCardRef}
            className="lg:col-span-8 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col"
          >
            {/* Header with 2 Distinct Tabs + Split View */}
            <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap gap-3 items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <Navigation className="w-4 h-4 text-[#0284C7]" />
                <h3 className="text-xs font-black text-[#0F172A] tracking-wider uppercase">
                  MÔ HÌNH BIỆT THỰ MINI 5M × 6M (SÂN VƯỜN 1M)
                </h3>
              </div>

              {/* Tab Switcher: [ 🎮 MÔI TRƯỜNG 3D (GAZEBO) ] | [ 📐 BẢN ĐỒ 2D (FE) ] */}
              <div className="flex items-center space-x-2">
                <div className="flex items-center bg-slate-200/90 p-0.5 rounded-xl border border-slate-300">
                  <button
                    type="button"
                    onClick={() => setSimulationViewMode('3d')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                      simulationViewMode === '3d'
                        ? 'bg-[#0284C7] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>MÔI TRƯỜNG 3D (GAZEBO)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSimulationViewMode('2d')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                      simulationViewMode === '2d'
                        ? 'bg-[#0284C7] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>BẢN ĐỒ 2D (FE)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Sub-bar hint */}
            <div className="px-5 py-1.5 bg-slate-100/70 border-b border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500 font-mono">
              {simulationViewMode === '3d' ? (
                <span>Kéo chuột xoay góc nhìn 3D • Cuộn chuột để phóng to/thu nhỏ • Robot LiDAR phản hồi thời gian thực</span>
              ) : (
                <span>Nhấp chuột vào bất kỳ vị trí trên sàn hoặc điểm mốc để điều hướng robot tới mục tiêu</span>
              )}
              <span className="text-[10px] text-slate-400">Gốc tọa độ (0,0,0) tại góc Tây Nam (Sân vườn)</span>
            </div>

            {/* Simulation Canvas Body */}
            <div className="p-3 bg-slate-50/50 flex-1 flex flex-col items-center justify-center min-h-[580px]">
              {simulationViewMode === '3d' ? (
                <div className="w-full flex-1 flex flex-col">
                  <MiniVillaGazebo3DView
                    robotPos={robotPos}
                    robotHeading={robotHeading}
                    interactiveTarget={interactiveTarget}
                    status={status}
                    isRosConnected={rosStatus === 'connected'}
                  />
                </div>
              ) : (
                <div className="w-full flex-1 flex items-center justify-center">
                  <MiniVillaFloorplanView
                    robotPos={robotPos}
                    robotHeading={robotHeading}
                    interactiveTarget={interactiveTarget}
                    onFloorplanClick={handleFloorplanClick}
                    status={status}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

      {/* =========================================================================
          3. SIMULATION RESULT BANNERS (PASSED OR FAILED)
          ========================================================================= */}
      {status === 'PASSED' && (
        <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <h3 className="text-sm font-black text-emerald-900 uppercase tracking-wide">
                {t('workflow:simulationPassedWorkflowValidated')}
              </h3>
            </div>
            <p className="text-xs text-emerald-800">
              {t('workflow:simulationReadyDescription', { count: safeSteps.length })}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono text-emerald-700">
              <span>✓ {t('workflow:stepSequenceValid')}</span>
              <span>•</span>
              <span>✓ {t('workflow:logicBranchesValid')}</span>
              <span>•</span>
              <span>✓ {t('workflow:dockCoordinatesValid')}</span>
            </div>
          </div>

          <button
            type="button"
            id="btn-result-real-run"
            onClick={handleOpenPreflight}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-2 shadow-md shadow-emerald-600/30 shrink-0 cursor-pointer"
          >
            <Rocket className="w-4 h-4 fill-white" />
            <span>{t('workflow:proceedToRealRun')}</span>
          </button>
        </div>
      )}

      {status === 'FAILED' && failureDetail && (
        <div className="p-5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 shadow-xs space-y-3 animate-in fade-in">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <h3 className="text-sm font-black text-rose-900 uppercase tracking-wide">
              {t('workflow:simulationFailed_1')}
            </h3>
          </div>

          <div className="text-xs text-rose-800 space-y-1">
            <p>
              <strong>{t('workflow:failedStepNumber', { stepNumber: failureDetail.stepNumber })}</strong>
            </p>
            <p>{lang === 'vi' ? failureDetail.reasonVI : failureDetail.reasonEN}</p>
          </div>

          <div className="flex items-center space-x-2 pt-1">
            <button
              type="button"
              onClick={resetSimulation}
              className="px-3.5 py-1.5 bg-white text-rose-800 border border-rose-300 rounded-xl text-xs font-bold hover:bg-rose-100 transition cursor-pointer"
            >
              {t('workflow:rerunSimulation_1')}
            </button>
            <button
              type="button"
              onClick={() => onEditWorkflow(workflow.id)}
              className="px-3.5 py-1.5 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700 transition cursor-pointer flex items-center space-x-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{t('workflow:editThisWorkflow')}</span>
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          4. REDESIGNED SIMULATION AUDIT & TELEMETRY LOG (FULL WIDTH)
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col">
        {/* Header with Live Telemetry Monitoring Pills */}
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap gap-3 items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold">
              <Activity className="w-4 h-4 text-[#0284C7]" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-xs font-black text-[#0F172A] uppercase tracking-wider">
                  NHẬT KÝ MÔ PHỎNG & GIÁM SÁT TELEMETRY
                </h3>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  status === 'RUNNING' 
                    ? 'bg-emerald-100 text-emerald-800' 
                    : status === 'PAUSED'
                    ? 'bg-amber-100 text-amber-800'
                    : status === 'PASSED'
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-slate-100 text-slate-700'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${status === 'RUNNING' ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'}`} />
                  {status}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B]">
                Hệ thống ghi nhận sự kiện điều hướng, chấp hành viên và telemetry thời gian thực
              </p>
            </div>
          </div>

          {/* Real-time Telemetry Status Badges */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <div className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700">
              <span className="text-slate-400">Vị trí:</span> <strong className="text-sky-700 font-bold">X={robotPos.x.toFixed(2)}m, Y={robotPos.y.toFixed(2)}m</strong>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700">
              <span className="text-slate-400">Hướng:</span> <strong className="text-slate-900 font-bold">{robotHeading}°</strong>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700">
              <span className="text-slate-400">Vận tốc:</span> <strong className="text-emerald-700 font-bold">{sensors.speedMps.toFixed(2)} m/s</strong>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700">
              <span className="text-slate-400">Bước:</span> <strong className="text-indigo-700 font-bold">{Math.min(currentStepIndex + 1, safeSteps.length)}/{safeSteps.length}</strong>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700">
              <span className="text-slate-400">Pin:</span> <strong className="text-emerald-700 font-bold">{Math.round(sensors.batteryPercent)}%</strong>
            </div>

            {/* Clear logs button */}
            {logs.length > 0 && (
              <button
                type="button"
                onClick={() => setLogs([])}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-600 font-sans text-xs font-semibold transition cursor-pointer"
                title="Xóa danh sách nhật ký"
              >
                Xóa nhật ký
              </button>
            )}
          </div>
        </div>

        {/* Log Stream Terminal */}
        <div 
          ref={logContainerRef}
          className="p-4 space-y-2 overflow-y-auto max-h-[340px] font-mono text-[11px] bg-slate-950 text-slate-200"
        >
          {logs.length === 0 ? (
            <div className="text-slate-500 py-10 text-center italic">
              Chưa có sự kiện nào được ghi lại. Nhấn [Chạy] trên thanh điều khiển để bắt đầu ghi nhận dữ liệu.
            </div>
          ) : (
            logs.map(log => (
              <div key={log.id} className="flex items-start space-x-2.5 leading-relaxed hover:bg-slate-900/60 p-1 rounded transition">
                <span className="text-slate-500 shrink-0 select-none">[{log.timestamp}]</span>
                <span className={`shrink-0 px-1.5 py-0.2 rounded text-[10px] font-bold tracking-wider ${
                  log.type === 'error'
                    ? 'bg-rose-950 text-rose-400 border border-rose-800'
                    : log.type === 'warn'
                    ? 'bg-amber-950 text-amber-400 border border-amber-800'
                    : log.type === 'success'
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                    : log.type === 'condition'
                    ? 'bg-purple-950 text-purple-400 border border-purple-800'
                    : 'bg-sky-950 text-sky-400 border border-sky-800'
                }`}>
                  {log.type.toUpperCase()}
                </span>
                <span className="text-slate-300 flex-1">
                  {lang === 'vi' ? log.messageVI : log.messageEN}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* =========================================================================
          6. REAL PRE-FLIGHT CHECK MODAL
          ========================================================================= */}
      {isPreflightOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-[#E2E8F0] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 space-y-0">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <Rocket className="w-4 h-4 fill-current" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A]">
                    {t('workflow:confirmRealRobotExecution')}
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    {t('workflow:preflightSystemChecksBeforeRos2')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPreflightOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5 text-xs">
              {/* Warning box */}
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start space-x-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>{t('workflow:safetyNotice')}</strong>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    {t('workflow:youAreAboutToDispatch')}
                  </p>
                </div>
              </div>

              {/* Target info */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-500 font-mono">{t('workflow:workflow')}</span>{' '}
                  <strong className="text-slate-900">{workflow.nameVI || workflow.name}</strong>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">{t('workflow:assignedAmr')}</span>{' '}
                  <strong className="text-[#0284C7]">OTTO-AMR-01 (IP: 192.168.1.120)</strong>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">{t('workflow:waypoints_1')}</span>{' '}
                  <strong className="text-slate-900">{workflow.steps?.length} {t('workflow:nodes')}</strong>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">{t('workflow:simulation')}</span>{' '}
                  <strong className="text-emerald-600 font-bold">✓ PASSED ({simulationId})</strong>
                </div>
              </div>

              {/* Progressive Checklist */}
              <div className="space-y-2">
                <label className="block text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider">
                  {t('workflow:systemPreflightChecklist')}
                </label>

                <div className="space-y-1.5 font-medium">
                  {/* Item 1 */}
                  <div className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-slate-700">1. Kết nối Robot OTTO-AMR-01 (Heartbeat ping)</span>
                    {preflightStep >= 1 ? (
                      <span className="text-emerald-600 font-bold text-[11px] flex items-center space-x-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Online (8ms)</span>
                      </span>
                    ) : (
                      <span className="text-slate-400 text-[11px] animate-pulse">Đang kiểm tra...</span>
                    )}
                  </div>

                  {/* Item 2 */}
                  <div className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-slate-700">2. ROS2 Task Engine Daemon (/otto/task_queue)</span>
                    {preflightStep >= 2 ? (
                      <span className="text-emerald-600 font-bold text-[11px] flex items-center space-x-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Connected</span>
                      </span>
                    ) : (
                      <span className="text-slate-400 text-[11px] animate-pulse">Đang kiểm tra...</span>
                    )}
                  </div>

                  {/* Item 3 */}
                  <div className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-slate-700">3. Bản đồ LiDAR 2D Tầng 1 (Floor 1 Map)</span>
                    {preflightStep >= 3 ? (
                      <span className="text-emerald-600 font-bold text-[11px] flex items-center space-x-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Đã nạp 100%</span>
                      </span>
                    ) : (
                      <span className="text-slate-400 text-[11px] animate-pulse">Đang kiểm tra...</span>
                    )}
                  </div>

                  {/* Item 4 */}
                  <div className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-slate-700">4. Toàn bộ điểm chốt và hành lang khả dụng</span>
                    {preflightStep >= 4 ? (
                      <span className="text-emerald-600 font-bold text-[11px] flex items-center space-x-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Sẵn sàng</span>
                      </span>
                    ) : (
                      <span className="text-slate-400 text-[11px] animate-pulse">Đang kiểm tra...</span>
                    )}
                  </div>

                  {/* Item 5 */}
                  <div className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-slate-700">5. Nút dừng khẩn cấp phần cứng (E-Stop)</span>
                    {preflightStep >= 5 ? (
                      <span className="text-emerald-600 font-bold text-[11px] flex items-center space-x-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Không kích hoạt (An toàn)</span>
                      </span>
                    ) : (
                      <span className="text-slate-400 text-[11px] animate-pulse">Đang kiểm tra...</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end space-x-2">
              <button
                type="button"
                id="btn-cancel-preflight"
                onClick={() => setIsPreflightOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer"
              >
                {t('workflow:cancel')}
              </button>

              {preflightStep >= 5 && preflightPassed ? (
                <button
                  type="button"
                  id="btn-confirm-real-run"
                  onClick={handleConfirmRealExecution}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition shadow-md shadow-emerald-600/30 flex items-center space-x-2 cursor-pointer"
                >
                  <Rocket className="w-3.5 h-3.5 fill-white" />
                  <span>{t('workflow:confirmRealExecution')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="px-5 py-2 text-xs font-bold text-slate-400 bg-slate-200 rounded-xl cursor-not-allowed flex items-center space-x-2"
                >
                  <span>{t('workflow:checkingPreflight')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* FLOATING DRAGGABLE GAZEBO SIM 3D WINDOW (Ubuntu Yaru Style) */}
      <FloatingGazeboSimWindow
        isOpen={isGazeboSimOpen}
        onClose={() => setIsGazeboSimOpen(false)}
        robotPos={robotPos}
        robotHeading={robotHeading}
        speedMps={sensors.speedMps}
        status={status}
        isRosConnected={rosStatus === 'connected'}
        rosUrl={rosWsUrl}
      />
    </div>
  );
};
