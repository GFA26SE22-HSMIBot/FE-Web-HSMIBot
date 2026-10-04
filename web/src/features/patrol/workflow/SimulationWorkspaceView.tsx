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
  Minus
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

  // Guaranteed safe normalized steps within horizontal floorplan
  const safeSteps = useMemo(() => {
    return (workflow.steps || []).map((s, idx) => {
      const { x, y } = normalizeToLandscapeFloorplan(s, idx);
      return { ...s, x, y };
    });
  }, [workflow.steps]);

  // Simulation Status
  const [status, setStatus] = useState<SimulationStatus>('READY');
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0); // 0-indexed for step array
  const [stepProgress, setStepProgress] = useState<number>(0); // 0 to 100 for active step
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1); // 0.5, 1, 2, 5
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Virtual robot simulated coordinates and heading (degrees)
  const [robotPos, setRobotPos] = useState<{ x: number; y: number }>(() => {
    if (workflow.steps && workflow.steps.length > 0) {
      const { x, y } = normalizeToLandscapeFloorplan(workflow.steps[0], 0);
      return { x, y };
    }
    return { x: 22.0, y: 28.0 };
  });
  const [robotHeading, setRobotHeading] = useState<number>(0);

  // OTTO Visual Layer Toggles
  const [showLidarRays, setShowLidarRays] = useState<boolean>(true);
  const [showTrafficLanes, setShowTrafficLanes] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(true);
  const [showFurniture, setShowFurniture] = useState<boolean>(true);
  const [zoomScale, setZoomScale] = useState<number>(1.0);
  const [showLegendModal, setShowLegendModal] = useState<boolean>(false);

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
    return (workflow.steps || []).map((s, idx) => {
      const { x, y } = normalizeToLandscapeFloorplan(s, idx);
      return {
        stepId: s.id,
        order: s.order,
        type: s.type,
        name: s.name,
        endpointName: s.endpointName,
        x,
        y,
        dwellSeconds: s.dwellSeconds || 15,
        status: 'PENDING',
        progress: 0
      };
    });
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

    const TICK_INTERVAL = 100; // 100ms tick
    intervalRef.current = setInterval(() => {
      setElapsedSeconds(prev => prev + 0.1);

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
      // Base step simulated time is roughly 8.0 seconds per step, adjusted by speed multiplier
      const increment = (100 / (80 / speedMultiplier));

      setStepProgress(prevProg => {
        const nextProg = prevProg + increment;

        // Smoothly interpolate robot position and heading between previous point and target
        const prevPoint = stepIdx > 0 ? allSteps[stepIdx - 1] : { x: 22.0, y: 28.0 };
        const targetPoint = currentStep;

        // Navigation travel phase is 0% to 65% of the step duration
        // Dwelling / task inspection phase is 65% to 100%
        const travelFraction = Math.min(1, Math.max(0, nextProg / 65));
        const curX = prevPoint.x + (targetPoint.x - prevPoint.x) * travelFraction;
        const curY = prevPoint.y + (targetPoint.y - prevPoint.y) * travelFraction;
        setRobotPos({ x: Number(curX.toFixed(2)), y: Number(curY.toFixed(2)) });

        const dx = targetPoint.x - prevPoint.x;
        const dy = targetPoint.y - prevPoint.y;
        if (travelFraction < 1 && (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3)) {
          const moveAngle = Math.round(Math.atan2(dy, dx) * 180 / Math.PI);
          setRobotHeading(moveAngle);
          setSensors(s => ({ ...s, speedMps: currentStep.speedLimit || 0.65 }));
        } else {
          // Dwelling at destination
          setSensors(s => ({ ...s, speedMps: 0 }));
          if (currentStep.type === 'SECURITY_SCAN') {
            setRobotHeading(h => (h + 10) % 360);
          }
          if (currentStep.type === 'DOCK_CHARGE') {
            setSensors(s => ({ ...s, batteryPercent: Math.min(100, s.batteryPercent + 0.3) }));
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
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 px-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Back Button */}
          <button
            type="button"
            id="btn-back-from-simulation"
            onClick={onBack}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-sky-600 font-semibold text-xs transition cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Quay lại Điều phối kịch bản' : 'Back to Workflow Orchestrator'}</span>
          </button>

          <div className="h-4 w-px bg-slate-200 hidden sm:block" />

          {/* Workflow Title */}
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            {lang === 'vi' ? (workflow.nameVI || workflow.name) : (workflow.nameEN || workflow.name)}
          </h1>

          {/* Steps Count */}
          <span className="text-xs text-slate-500 font-medium bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
            {safeSteps.length} {lang === 'vi' ? 'bước' : 'steps'}
          </span>
        </div>

        {/* Status Badge */}
        <div className="flex items-center space-x-2">
          {status === 'READY' && (
            <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              <span>{lang === 'vi' ? 'Sẵn sàng' : 'Ready'}</span>
            </span>
          )}
          {status === 'RUNNING' && (
            <span className="px-3 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-xs font-bold flex items-center space-x-1.5 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-sky-500 animate-ping" />
              <span>{lang === 'vi' ? 'Đang chạy giả lập' : 'Simulating'}</span>
            </span>
          )}
          {status === 'PAUSED' && (
            <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span>{lang === 'vi' ? 'Tạm dừng' : 'Paused'}</span>
            </span>
          )}
          {status === 'PASSED' && (
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-bold flex items-center space-x-1.5 shadow-2xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>{lang === 'vi' ? 'Mô phỏng hoàn thành' : 'Simulation Completed'}</span>
            </span>
          )}
          {status === 'FAILED' && (
            <span className="px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold flex items-center space-x-1.5 shadow-2xs">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
              <span>{lang === 'vi' ? 'Lỗi mô phỏng' : 'Simulation Failed'}</span>
            </span>
          )}
        </div>
      </div>

      {/* =========================================================================
          2. MAIN WORKSPACE: MAP (LEFT) + TIMELINE & PROGRESS (RIGHT)
          ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT COLUMN: SIMULATION MAP (7 COLS) */}
        <div 
          ref={mapCardRef}
          className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col"
        >
          {/* Map Header */}
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
            <div className="flex items-center space-x-2">
              <Navigation className="w-4 h-4 text-[#0284C7]" />
              <span className="text-xs font-bold text-[#0F172A]">
                {t('workflow:2dSimulationMapFloorplan')}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#E0F2FE] text-[#0284C7] font-semibold text-[10px] border border-[#BAE6FD]">
                {t('workflow:floor1')}
              </span>
            </div>

            <div className="flex items-center space-x-3 text-[11px] text-[#64748B] font-mono">
              <div className="flex items-center space-x-1">
                <span className="w-2 h-2 rounded-full bg-[#0284C7]" />
                <span>{t('workflow:virtualAmr')}</span>
              </div>
              <span>•</span>
              <div className="flex items-center space-x-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>{t('workflow:completed')}</span>
              </div>
            </div>
          </div>

          {/* 2D Canvas - OTTO Motors High-Tech Dark Map */}
          <div className="p-4 bg-[#080C14] flex-1 flex flex-col justify-center relative overflow-hidden">
            {/* Top-Left Real-time HUD Telemetry */}
            <div className="absolute top-6 left-6 z-20 flex items-center space-x-2 bg-[#0F172A]/90 border border-cyan-500/50 px-3 py-1.5 rounded-xl backdrop-blur text-xs font-mono shadow-2xl text-slate-200">
              <Crosshair className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>
                X: <strong className="text-cyan-300 font-bold">{Math.max(0, Math.min(8, ((robotPos.x - 6) / 88) * 8.0)).toFixed(2)}m</strong>
              </span>
              <span className="text-slate-600">|</span>
              <span>
                Y: <strong className="text-cyan-300 font-bold">{Math.max(0, Math.min(5, ((robotPos.y - 22) / 55) * 5.0)).toFixed(2)}m</strong>
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-amber-400 font-bold">θ: {robotHeading}°</span>
              <span className="text-slate-600">|</span>
              <span className="text-emerald-400 font-bold">{sensors.speedMps.toFixed(2)} m/s</span>
            </div>

            {/* Top-Right Floating Toolbars: Layers, Center, Zoom */}
            <div className="absolute top-6 right-6 z-20 flex flex-col space-y-2">
              {/* Layers Toggle Dropdown Button */}
              <div className="flex bg-[#0F172A]/90 border border-slate-700/80 rounded-xl overflow-hidden shadow-xl p-1 space-x-1 text-slate-300">
                <button
                  type="button"
                  onClick={() => setShowLidarRays(!showLidarRays)}
                  className={`px-2 py-1 text-[10px] font-mono font-bold rounded-lg transition cursor-pointer ${
                    showLidarRays ? 'bg-cyan-600 text-white' : 'hover:bg-slate-800 text-slate-400'
                  }`}
                  title="LiDAR Rays"
                >
                  LiDAR
                </button>
                <button
                  type="button"
                  onClick={() => setShowTrafficLanes(!showTrafficLanes)}
                  className={`px-2 py-1 text-[10px] font-mono font-bold rounded-lg transition cursor-pointer ${
                    showTrafficLanes ? 'bg-blue-600 text-white' : 'hover:bg-slate-800 text-slate-400'
                  }`}
                  title="Traffic Lanes"
                >
                  Lanes
                </button>
                <button
                  type="button"
                  onClick={() => setShowZones(!showZones)}
                  className={`px-2 py-1 text-[10px] font-mono font-bold rounded-lg transition cursor-pointer ${
                    showZones ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800 text-slate-400'
                  }`}
                  title="Functional Zones"
                >
                  Zones
                </button>
                <button
                  type="button"
                  onClick={() => setShowFurniture(!showFurniture)}
                  className={`px-2 py-1 text-[10px] font-mono font-bold rounded-lg transition cursor-pointer ${
                    showFurniture ? 'bg-emerald-600 text-white' : 'hover:bg-slate-800 text-slate-400'
                  }`}
                  title="Furniture Fixtures"
                >
                  Fixtures
                </button>
              </div>

              {/* Zoom In & Out */}
              <div className="flex flex-col rounded-xl bg-[#0F172A]/90 border border-slate-700/80 overflow-hidden shadow-xl self-end">
                <button
                  type="button"
                  onClick={() => setZoomScale(prev => Math.min(prev + 0.15, 1.6))}
                  className="w-8 h-8 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center transition border-b border-slate-800 cursor-pointer"
                  title="Zoom In"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomScale(prev => Math.max(prev - 0.15, 0.85))}
                  className="w-8 h-8 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
                  title="Zoom Out"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Bottom-Center OTTO Signature Badge */}
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex items-center space-x-2 bg-[#022c22]/90 border border-emerald-500/80 px-3.5 py-1 rounded-full shadow-2xl backdrop-blur pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[11px] font-mono font-black text-emerald-300 tracking-wider">
                Live &gt; v10: latest
              </span>
            </div>

            {/* Bottom-Right Shortcuts & Map Legend */}
            <div className="absolute bottom-6 right-6 z-20 flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setShowLegendModal(!showLegendModal)}
                className="px-2.5 py-1 rounded-lg bg-[#0F172A]/90 hover:bg-[#1E293B] border border-slate-700 text-slate-300 hover:text-white text-[10px] font-mono font-bold transition shadow-xl cursor-pointer"
              >
                Map Legend
              </button>
            </div>

            {/* Map Canvas Frame */}
            <div 
              className="relative w-full aspect-[4/3] bg-[#080C14] rounded-xl overflow-hidden border border-slate-800 shadow-inner select-none transition-transform duration-300"
              style={{ transform: `scale(${zoomScale})` }}
            >
              {/* Subtle Tech Grid pattern */}
              <div 
                className="absolute inset-0 opacity-20" 
                style={{ 
                  backgroundImage: 'radial-gradient(#38bdf8 1px, transparent 1px)', 
                  backgroundSize: '16px 16px' 
                }} 
              />

              {/* 2D SVG MAP VIEW (0 0 100 100) */}
              <svg className="absolute inset-0 w-full h-full select-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                <defs>
                  {/* AMR Safety Halo Gradient */}
                  <radialGradient id="ottoAmrHalo" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#00F0FF" stopOpacity="0.4" />
                    <stop offset="70%" stopColor="#0284C7" stopOpacity="0.15" />
                    <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* 1. SLAM OCCUPANCY GRID & DENSE 360° LIDAR RAYS (Horizontal) */}
                {showLidarRays && (
                  <g opacity="0.65" stroke="#334155" strokeWidth="0.15">
                    {/* LiDAR Fan Lines through Rooms & Doorways */}
                    <path d="M 12 38 L 6 25 M 12 38 L 6 50 M 12 38 L 6 70 M 12 38 L 17 25 M 12 38 L 17 60" />
                    <path d="M 33 38 L 17 25 M 33 38 L 17 38 M 33 38 L 22 22 M 33 38 L 40 22 M 33 38 L 50 25 M 33 38 L 50 35" />
                    <path d="M 33 38 L 22 55 M 33 38 L 33 66 M 33 38 L 42 55 M 33 66 L 20 75 M 33 66 L 45 75" />
                    <path d="M 61 38 L 50 25 M 61 38 L 50 38 M 61 38 L 55 22 M 61 38 L 68 22 M 61 38 L 72 25 M 61 38 L 72 38" />
                    <path d="M 61 38 L 55 55 M 61 38 L 61 66 M 61 38 L 68 55 M 61 66 L 52 75 M 61 66 L 70 75" />
                    <path d="M 83 38 L 72 25 M 83 38 L 72 38 M 83 38 L 78 22 M 83 38 L 88 22 M 83 38 L 94 25 M 83 38 L 94 38 M 83 38 L 94 50" />
                    {/* Point Cloud Dots on Walls */}
                    <g fill="#38BDF8" opacity="0.7">
                      <circle cx="6" cy="25" r="0.3" /><circle cx="6" cy="45" r="0.3" /><circle cx="6" cy="65" r="0.3" />
                      <circle cx="94" cy="25" r="0.3" /><circle cx="94" cy="40" r="0.3" /><circle cx="94" cy="55" r="0.3" /><circle cx="94" cy="70" r="0.3" />
                      <circle cx="25" cy="22" r="0.3" /><circle cx="45" cy="22" r="0.3" /><circle cx="65" cy="22" r="0.3" /><circle cx="85" cy="22" r="0.3" />
                      <circle cx="25" cy="77" r="0.3" /><circle cx="45" cy="77" r="0.3" /><circle cx="65" cy="77" r="0.3" /><circle cx="85" cy="77" r="0.3" />
                      <circle cx="50" cy="28" r="0.3" /><circle cx="72" cy="28" r="0.3" /><circle cx="50" cy="65" r="0.3" /><circle cx="72" cy="65" r="0.3" />
                    </g>
                  </g>
                )}

                {/* 2. MINI VILLA STRUCTURAL WALLS (Horizontal 8m x 5m: 88% x 55%) */}
                <g stroke="#64748B" strokeWidth="0.7" fill="#0A0F1D">
                  {/* Outer Boundary Wall (8m x 5m) */}
                  <rect x="6" y="22" width="88" height="55" rx="0.5" />

                  {/* Sân Vườn Wall at X = 17 with Main Entrance Door */}
                  <line x1="17" y1="22" x2="17" y2="34" stroke="#64748B" strokeWidth="0.8" />
                  <line x1="17" y1="42" x2="17" y2="77" stroke="#64748B" strokeWidth="0.8" />
                  {/* Main Entrance Door Swing Arc */}
                  <path d="M 17 34 A 8 8 0 0 1 25 42" stroke="#38BDF8" strokeWidth="0.3" strokeDasharray="0.8,0.8" fill="none" />

                  {/* Main Horizontal Dividing Wall (Separates Top 3m and Bottom 2m at Y = 55) */}
                  <line x1="17" y1="55" x2="30" y2="55" stroke="#64748B" strokeWidth="0.8" />
                  {/* Door into Ngủ 1 (X: 30 to 36) */}
                  <path d="M 30 55 A 6 6 0 0 1 36 61" stroke="#818CF8" strokeWidth="0.3" strokeDasharray="0.8,0.8" fill="none" />
                  <line x1="36" y1="55" x2="58" y2="55" stroke="#64748B" strokeWidth="0.8" />
                  {/* Door into Ngủ 2 (X: 58 to 64) */}
                  <path d="M 58 55 A 6 6 0 0 1 64 61" stroke="#818CF8" strokeWidth="0.3" strokeDasharray="0.8,0.8" fill="none" />
                  {/* Closed Wall along WC (X: 64 to 94) */}
                  <line x1="64" y1="55" x2="94" y2="55" stroke="#64748B" strokeWidth="0.8" />

                  {/* Vertical Dividing Wall between Khách & Ăn (X = 50, with open archway Y: 33 to 44) */}
                  <line x1="50" y1="22" x2="50" y2="33" stroke="#64748B" strokeWidth="0.8" />
                  <line x1="50" y1="44" x2="50" y2="55" stroke="#64748B" strokeWidth="0.8" />

                  {/* Vertical Dividing Wall between Ngủ 1 & Ngủ 2 (X = 50, Y: 55 to 77) */}
                  <line x1="50" y1="55" x2="50" y2="77" stroke="#64748B" strokeWidth="0.8" />

                  {/* Vertical Dividing Wall between Ngủ 2 & WC (X = 72, Y: 55 to 77) */}
                  <line x1="72" y1="55" x2="72" y2="77" stroke="#64748B" strokeWidth="0.8" />

                  {/* Low Counter partition between Ăn and Bếp (X = 72, Y: 22 to 44) */}
                  <line x1="72" y1="22" x2="72" y2="44" stroke="#F97316" strokeWidth="0.4" strokeDasharray="1,1" opacity="0.7" />

                  {/* Windows */}
                  <line x1="30" y1="22" x2="42" y2="22" stroke="#38BDF8" strokeWidth="0.6" />
                  <line x1="56" y1="22" x2="66" y2="22" stroke="#38BDF8" strokeWidth="0.6" />
                  <line x1="94" y1="28" x2="94" y2="38" stroke="#38BDF8" strokeWidth="0.6" />
                  <line x1="28" y1="77" x2="38" y2="77" stroke="#38BDF8" strokeWidth="0.6" />
                  <line x1="56" y1="77" x2="66" y2="77" stroke="#38BDF8" strokeWidth="0.6" />
                </g>

                {/* 3. OTTO FUNCTIONAL ZONES WITH ACCENT FILLS (Horizontal) */}
                {showZones && (
                  <g>
                    {/* Sân Vườn Zone */}
                    <rect x="6" y="22" width="11" height="55" fill="#064E3B" fillOpacity="0.18" stroke="#10B981" strokeWidth="0.3" strokeDasharray="1,1" />

                    {/* Phòng Khách Zone */}
                    <rect x="17" y="22" width="33" height="33" fill="#0284C7" fillOpacity="0.12" stroke="#0284C7" strokeWidth="0.3" strokeDasharray="1,1" />

                    {/* Charging Dock Station Zone */}
                    <rect x="19" y="24" width="7" height="7" fill="#713F12" fillOpacity="0.3" stroke="#EAB308" strokeWidth="0.4" strokeDasharray="0.8,0.8" />

                    {/* Phòng Ăn Zone */}
                    <rect x="50" y="22" width="22" height="33" fill="#334155" fillOpacity="0.15" stroke="#64748B" strokeWidth="0.3" strokeDasharray="1,1" />

                    {/* Phòng Bếp Zone */}
                    <rect x="72" y="22" width="22" height="33" fill="#7C2D12" fillOpacity="0.15" stroke="#EA580C" strokeWidth="0.3" strokeDasharray="1,1" />

                    {/* Phòng Ngủ 1 Zone */}
                    <rect x="17" y="55" width="33" height="22" fill="#312E81" fillOpacity="0.15" stroke="#6366F1" strokeWidth="0.3" strokeDasharray="1,1" />

                    {/* Phòng Ngủ 2 Zone */}
                    <rect x="50" y="55" width="22" height="22" fill="#2E1065" fillOpacity="0.15" stroke="#8B5CF6" strokeWidth="0.3" strokeDasharray="1,1" />

                    {/* Nhà Vệ Sinh Zone - KHỐI ĐẶC CẤM VÀO (NO DETAILS) */}
                    <rect x="72" y="55" width="22" height="22" fill="#0B132B" stroke="#475569" strokeWidth="0.5" />
                    <rect x="74" y="57" width="18" height="18" fill="#1E293B" fillOpacity="0.5" stroke="#EF4444" strokeWidth="0.3" strokeDasharray="1,1" />
                  </g>
                )}

                {/* 4. ARCHITECTURAL FURNITURE FIXTURES (No WC fixtures!) */}
                {showFurniture && (
                  <g fill="#1E293B" stroke="#475569" strokeWidth="0.25">
                    {/* Sofa & Coffee Table in Living Room */}
                    <rect x="25" y="32" width="14" height="4" rx="0.5" />
                    <rect x="28" y="38" width="8" height="4" rx="0.4" fill="#0F172A" stroke="#38BDF8" strokeWidth="0.25" />
                    {/* TV Stand */}
                    <rect x="46" y="24" width="2" height="14" rx="0.3" />
                    {/* Dining Table & Chairs in Dining Room */}
                    <rect x="57" y="32" width="8" height="10" rx="0.5" fill="#0F172A" />
                    <rect x="55" y="34" width="1.5" height="2" rx="0.2" />
                    <rect x="55" y="38" width="1.5" height="2" rx="0.2" />
                    <rect x="65.5" y="34" width="1.5" height="2" rx="0.2" />
                    <rect x="65.5" y="38" width="1.5" height="2" rx="0.2" />
                    {/* Kitchen Counters & Gas Stove */}
                    <rect x="74" y="24" width="18" height="4" rx="0.5" fill="#1E1B4B" stroke="#F97316" strokeWidth="0.3" />
                    <circle cx="81" cy="26" r="0.8" fill="#F97316" stroke="#F97316" />
                    <circle cx="85" cy="26" r="0.8" fill="#F97316" stroke="#F97316" />
                    <rect x="88" y="29" width="4" height="8" rx="0.3" fill="#0F172A" stroke="#38BDF8" strokeWidth="0.2" />
                    {/* Beds in Bedrooms */}
                    <rect x="23" y="60" width="12" height="13" rx="0.5" stroke="#818CF8" strokeWidth="0.3" />
                    <rect x="55" y="60" width="9" height="12" rx="0.5" stroke="#6366F1" strokeWidth="0.3" />
                    {/* NOTE: Restroom has NO furniture fixtures as requested */}
                  </g>
                )}

                {/* 5. OTTO BLUE HIGHWAY TRAFFIC LANES & CHEVRONS (Horizontal) */}
                {showTrafficLanes && (
                  <g>
                    {/* Central East-West Corridor */}
                    <rect x="17" y="35" width="70" height="6" fill="#0284C7" fillOpacity="0.18" rx="0.5" />
                    {/* Branch corridor to Bedrooms */}
                    <rect x="31" y="41" width="4" height="25" fill="#0284C7" fillOpacity="0.12" rx="0.5" />
                    <rect x="59" y="41" width="4" height="25" fill="#0284C7" fillOpacity="0.12" rx="0.5" />
                    {/* Flow Chevrons */}
                    <g fill="#0284C7" fillOpacity="0.8">
                      <path d="M 28 37 L 30 38 L 28 39 Z" />
                      <path d="M 45 37 L 47 38 L 45 39 Z" />
                      <path d="M 68 37 L 70 38 L 68 39 Z" />
                      <path d="M 32 48 L 33 50 L 34 48 Z" />
                      <path d="M 60 48 L 61 50 L 62 48 Z" />
                    </g>
                  </g>
                )}

                {/* 6. SMOOTH NAV2 BEZIER CURVED TRAJECTORY PATH */}
                {svgPathD && (
                  <g>
                    {/* Outer Glow */}
                    <path
                      d={svgPathD}
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth="1.2"
                      strokeDasharray="2,1.5"
                      className="opacity-75"
                    />
                    {/* Glowing Cyan Centerline */}
                    <path
                      d={svgPathD}
                      fill="none"
                      stroke="#00F0FF"
                      strokeWidth="0.6"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {/* 6b. PROMINENT ROOM LABELS (Rendered ON TOP of Furniture, Zones & Lanes with High Contrast) */}
                {showZones && (
                  <g className="pointer-events-none select-none">
                    {/* Sân Vườn */}
                    <g transform="translate(11.5, 49.5) rotate(-90)">
                      <rect x="-18" y="-2.2" width="36" height="4.4" rx="1" fill="#064E3B" fillOpacity="0.9" stroke="#10B981" strokeWidth="0.25" />
                      <text x="0" y="0.8" fill="#6EE7B7" fontSize="1.7" fontFamily="monospace" fontWeight="bold" textAnchor="middle">SÂN VƯỜN (1m x 5m)</text>
                    </g>

                    {/* Phòng Khách */}
                    <g transform="translate(36, 27.5)">
                      <rect x="-17" y="-2.2" width="34" height="4.4" rx="1" fill="#0F172A" fillOpacity="0.9" stroke="#38BDF8" strokeWidth="0.25" />
                      <text x="0" y="0.8" fill="#7DD3FC" fontSize="1.8" fontFamily="monospace" fontWeight="bold" textAnchor="middle">PHÒNG KHÁCH (3m x 3m)</text>
                    </g>

                    {/* Charging Dock Station Badge */}
                    <g transform="translate(22.5, 27.5)">
                      <rect x="-4.5" y="-1.8" width="9" height="3.6" rx="0.8" fill="#713F12" fillOpacity="0.95" stroke="#EAB308" strokeWidth="0.25" />
                      <text x="0" y="0.7" fill="#FDE047" fontSize="1.3" fontFamily="monospace" fontWeight="bold" textAnchor="middle">⚡ DOCK</text>
                    </g>

                    {/* Phòng Ăn */}
                    <g transform="translate(61, 27.5)">
                      <rect x="-15" y="-2.2" width="30" height="4.4" rx="1" fill="#0F172A" fillOpacity="0.9" stroke="#94A3B8" strokeWidth="0.25" />
                      <text x="0" y="0.8" fill="#E2E8F0" fontSize="1.8" fontFamily="monospace" fontWeight="bold" textAnchor="middle">PHÒNG ĂN (2m x 3m)</text>
                    </g>

                    {/* Phòng Bếp (Placed in open lower area of kitchen, clear of top counter) */}
                    <g transform="translate(83, 47.0)">
                      <rect x="-15" y="-2.2" width="30" height="4.4" rx="1" fill="#1E1B4B" fillOpacity="0.9" stroke="#F97316" strokeWidth="0.25" />
                      <text x="0" y="0.8" fill="#FDBA74" fontSize="1.8" fontFamily="monospace" fontWeight="bold" textAnchor="middle">PHÒNG BẾP (2m x 3m)</text>
                    </g>

                    {/* Phòng Ngủ 1 (Placed at top entrance of bedroom, clear of bed) */}
                    <g transform="translate(33.5, 58.5)">
                      <rect x="-16" y="-2.2" width="32" height="4.4" rx="1" fill="#1E1B4B" fillOpacity="0.9" stroke="#818CF8" strokeWidth="0.25" />
                      <text x="0" y="0.8" fill="#C7D2FE" fontSize="1.7" fontFamily="monospace" fontWeight="bold" textAnchor="middle">PHÒNG NGỦ 1 (3m x 2m)</text>
                    </g>

                    {/* Phòng Ngủ 2 (Placed at top entrance of bedroom, clear of bed) */}
                    <g transform="translate(61, 58.5)">
                      <rect x="-15" y="-2.2" width="30" height="4.4" rx="1" fill="#1E1B4B" fillOpacity="0.9" stroke="#8B5CF6" strokeWidth="0.25" />
                      <text x="0" y="0.8" fill="#DDD6FE" fontSize="1.7" fontFamily="monospace" fontWeight="bold" textAnchor="middle">PHÒNG NGỦ 2 (2m x 2m)</text>
                    </g>

                    {/* Nhà Vệ Sinh (Cấm vào) */}
                    <g transform="translate(83, 64.0)">
                      <rect x="-12" y="-2.2" width="24" height="4.4" rx="1" fill="#0B132B" fillOpacity="0.95" stroke="#EF4444" strokeWidth="0.25" />
                      <text x="0" y="0.8" fill="#F87171" fontSize="1.6" fontFamily="monospace" fontWeight="bold" textAnchor="middle">NHÀ VỆ SINH</text>
                      <text x="0" y="4.5" fill="#EF4444" fontSize="1.1" fontFamily="monospace" fontWeight="bold" textAnchor="middle">⛔ CẤM VÀO (NO ENTRY)</text>
                    </g>
                  </g>
                )}

                {/* 7. NUMBERED STATION WAYPOINT PINS */}
                {safeSteps.map((step, idx) => {
                  const stState = stepStates[idx];
                  const isCurrent = idx === currentStepIndex && status === 'RUNNING';
                  const isCompleted = stState?.status === 'COMPLETED';
                  const isFailed = stState?.status === 'FAILED';

                  return (
                    <g 
                      key={`station_${step.id}`}
                      transform={`translate(${step.x}, ${step.y})`}
                      className="cursor-pointer"
                      onClick={() => setInspectedStepId(step.id)}
                    >
                      {/* Active Ring Animation */}
                      {(isCurrent) && (
                        <circle cx="0" cy="0" r="3.5" fill="none" stroke="#00F0FF" strokeWidth="0.4" strokeDasharray="1,1" className="animate-spin" />
                      )}
                      {/* Waypoint Station Circle */}
                      <circle 
                        cx="0" 
                        cy="0" 
                        r="2.2" 
                        fill={isFailed ? '#E11D48' : isCompleted ? '#10B981' : isCurrent ? '#0284C7' : '#1E293B'} 
                        stroke="#FFFFFF" 
                        strokeWidth="0.3" 
                      />
                      <text 
                        x="0" 
                        y="0.7" 
                        fill="#FFFFFF" 
                        fontSize="1.6" 
                        fontFamily="monospace" 
                        fontWeight="bold" 
                        textAnchor="middle"
                      >
                        {isCompleted ? '✓' : String(idx + 1).padStart(2, '0')}
                      </text>
                    </g>
                  );
                })}

                {/* 8. AUTHENTIC INDUSTRIAL OTTO AMR ROBOT AVATAR */}
                {robotPos && (
                  <g 
                    transform={`translate(${robotPos.x}, ${robotPos.y}) rotate(${robotHeading})`}
                    className="transition-transform duration-100 ease-linear pointer-events-none"
                  >
                    {/* Safety Field Halo Glow */}
                    <circle cx="0" cy="0" r="7" fill="url(#ottoAmrHalo)" />
                    <circle 
                      cx="0" 
                      cy="0" 
                      r="5.5" 
                      fill="none" 
                      stroke={status === 'FAILED' ? '#EF4444' : currentStepIndex === workflow.steps.length - 1 ? '#10B981' : '#00F0FF'} 
                      strokeWidth="0.3" 
                      strokeDasharray="0.8,0.8" 
                      className="animate-spin" 
                    />

                    {/* Forward LED Light Cone */}
                    <path d="M 3.5 -2.2 L 9 -5 A 10 10 0 0 1 9 5 L 3.5 2.2 Z" fill="#38BDF8" fillOpacity="0.25" />

                    {/* AMR Industrial Chassis (Rectangular Body, 5.5 x 3.6 units) */}
                    <rect x="-3" y="-2" width="6" height="4" rx="0.8" fill="#0F172A" stroke="#38BDF8" strokeWidth="0.35" />

                    {/* Dual Drive Wheels */}
                    <rect x="-1.8" y="-2.5" width="3.6" height="0.6" rx="0.2" fill="#0284C7" />
                    <rect x="-1.8" y="1.9" width="3.6" height="0.6" rx="0.2" fill="#0284C7" />

                    {/* Dual LiDAR Scanners on Diagonals */}
                    <circle cx="2" cy="-1.2" r="0.5" fill="#00F0FF" />
                    <circle cx="-2" cy="1.2" r="0.5" fill="#00F0FF" />

                    {/* Forward Heading Pointer */}
                    <polygon points="3,0 1.6,-1.2 1.6,1.2" fill="#38BDF8" />

                    {/* Center Core Beacon */}
                    <circle cx="0" cy="0" r="0.9" fill="#10B981" stroke="#FFFFFF" strokeWidth="0.2" />

                    {/* AMR Label Tag */}
                    <text x="0" y="-3.2" fill="#38BDF8" fontSize="1.1" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                      OTTO-AMR
                    </text>
                  </g>
                )}
              </svg>
            </div>

            {/* Map Sub-bar: Real-time Endpoint Details */}
            <div className="mt-3 flex flex-wrap items-center justify-between text-xs text-slate-400 px-1 font-mono">
              <div className="flex items-center space-x-2">
                <span className="font-bold text-slate-200">
                  {t('workflow:selectedEndpoint')}:
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-semibold border border-slate-700">
                  {workflow.steps?.find(s => s.id === inspectedStepId)?.endpointName || 'N/A'}
                </span>
              </div>

              <div className="text-[11px] text-slate-400">
                Virtual Pose: X: {(((robotPos.x - 6) / 88) * 8.0).toFixed(2)}m • Y: {(((robotPos.y - 22) / 55) * 5.0).toFixed(2)}m • θ: {robotHeading}°
              </div>
            </div>

            {/* Modal: Map Legend */}
            {showLegendModal && (
              <div className="absolute inset-0 z-40 bg-black/80 backdrop-blur-sm p-6 flex items-center justify-center">
                <div className="bg-[#111827] border border-slate-700 rounded-2xl p-5 max-w-md w-full text-slate-200 font-sans shadow-2xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <h4 className="text-sm font-bold text-white font-mono uppercase">OTTO Simulation Legend</h4>
                    <button type="button" onClick={() => setShowLegendModal(false)} className="text-slate-400 hover:text-white cursor-pointer font-bold">✕</button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="flex items-center space-x-2">
                      <span className="w-3 h-3 rounded bg-blue-600/40 border border-blue-400" />
                      <span>Traffic Highway Lane</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="w-3 h-3 rounded bg-emerald-600/40 border border-emerald-400" />
                      <span>Sân Vườn (Garden)</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="w-3 h-3 rounded bg-sky-600/40 border border-sky-400" />
                      <span>Phòng Khách (Living)</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="w-3 h-3 rounded bg-orange-600/40 border border-orange-400" />
                      <span>Phòng Bếp (Kitchen)</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="w-3 h-3 rounded bg-amber-600/40 border border-amber-400" />
                      <span>Charging Dock Base</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="w-3 h-3 rounded bg-indigo-600/40 border border-indigo-400" />
                      <span>Phòng Ngủ 1 & 2</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: SIMULATION TIMELINE & STEP PROGRESS (5 COLS) */}
        <div 
          style={isDesktop && mapCardHeight ? { height: `${mapCardHeight}px` } : undefined}
          className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col min-h-0"
        >
          {/* Header */}
          <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
            <div className="flex items-center space-x-2">
              <Activity className="w-4 h-4 text-[#0284C7]" />
              <h3 className="text-xs font-black text-[#0F172A] uppercase tracking-wider">
                {t('workflow:stepPipelineTimeline')}
              </h3>
            </div>

            <span className="text-xs font-mono font-bold text-[#64748B]">
              {status === 'PASSED'
                ? `${workflow.steps?.length}/${workflow.steps?.length} (100%)`
                : `${Math.min(currentStepIndex, workflow.steps?.length || 0)}/${workflow.steps?.length || 0}`}
            </span>
          </div>

          {/* Timeline List */}
          <div className="p-4 space-y-3 overflow-y-auto flex-1 min-h-0">
            {(workflow.steps || []).map((step, idx) => {
              const stState = stepStates[idx];
              const isCurrent = idx === currentStepIndex && status === 'RUNNING';
              const isCompleted = stState?.status === 'COMPLETED';
              const isFailed = stState?.status === 'FAILED';
              const isSkipped = stState?.status === 'SKIPPED';
              const isPending = stState?.status === 'PENDING';
              const meta = STEP_TYPE_METAS[step.type];

              return (
                <div
                  key={`timeline_step_${step.id}`}
                  className={`p-3.5 rounded-xl border transition duration-200 ${
                    isFailed
                      ? 'bg-rose-50/70 border-rose-300'
                      : isCurrent
                      ? 'bg-[#F0F9FF] border-[#0284C7] ring-1 ring-[#0284C7]/20 shadow-xs'
                      : isCompleted
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : isSkipped
                      ? 'bg-slate-50 border-slate-200 opacity-50'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start space-x-2.5 min-w-0">
                      {/* Step Number Badge */}
                      <div className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono text-[11px] font-black shrink-0 ${
                        isFailed
                          ? 'bg-rose-600 text-white'
                          : isCompleted
                          ? 'bg-emerald-600 text-white'
                          : isCurrent
                          ? 'bg-[#0284C7] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}>
                        {isCompleted ? '✓' : idx + 1}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {/* Step Type Chip */}
                          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider flex items-center space-x-1 ${meta?.badgeClass || 'bg-slate-100 text-slate-700'}`}>
                            {getStepIcon(step.type)}
                            <span>{lang === 'vi' ? meta?.labelVI : meta?.labelEN}</span>
                          </span>

                          {/* Endpoint location */}
                          <span className="text-[11px] text-[#64748B] font-medium truncate">
                            @ {step.endpointName}
                          </span>
                        </div>

                        {/* Step Name */}
                        <div className="text-xs font-bold text-[#0F172A] truncate">
                          {step.name}
                        </div>

                        {/* Summary details */}
                        <div className="text-[10px] text-[#64748B] font-mono">
                          {step.configSummary}
                        </div>
                      </div>
                    </div>

                    {/* Step Status Badge */}
                    <div className="shrink-0 text-right">
                      {isCompleted && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          {t('workflow:completed_1')}
                        </span>
                      )}
                      {isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-[#0284C7] border border-sky-300 animate-pulse">
                          {t('workflow:running')}
                        </span>
                      )}
                      {isFailed && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                          {t('workflow:failed')}
                        </span>
                      )}
                      {isSkipped && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">
                          {t('workflow:skipped')}
                        </span>
                      )}
                      {isPending && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                          {t('workflow:pending')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Active Step Progress Bar */}
                  {isCurrent && (
                    <div className="mt-2.5 pt-2 border-t border-sky-200 space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-[#0284C7] font-mono font-bold">
                        <span>{t('workflow:simulatedExecution')}</span>
                        <span>{Math.round(stepProgress)}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-sky-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0284C7] rounded-full transition-all duration-100"
                          style={{ width: `${stepProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Failure reason explanation */}
                  {isFailed && stState?.failureReason && (
                    <div className="mt-2 text-[11px] text-rose-700 bg-rose-100/60 p-2 rounded-lg font-medium flex items-center space-x-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>{stState.failureReason}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* =========================================================================
          3. SIMULATION CONTROLS & SPEED BAR
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        {/* Left: Execution Action Buttons */}
        <div className="flex items-center space-x-2">
          {status === 'READY' && (
            <button
              type="button"
              id="btn-simulation-start"
              onClick={startSimulation}
              className="px-5 py-2.5 bg-[#0284C7] hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-2 shadow-xs shadow-sky-500/20 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>{t('workflow:startSimulation')}</span>
            </button>
          )}

          {status === 'RUNNING' && (
            <>
              <button
                type="button"
                id="btn-simulation-pause"
                onClick={pauseSimulation}
                className="px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
              >
                <Pause className="w-4 h-4 fill-amber-700" />
                <span>{t('workflow:simulationPause')}</span>
              </button>

              <button
                type="button"
                id="btn-simulation-stop"
                onClick={stopSimulation}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
              >
                <Square className="w-4 h-4 fill-slate-700" />
                <span>{t('workflow:stop')}</span>
              </button>
            </>
          )}

          {status === 'PAUSED' && (
            <>
              <button
                type="button"
                id="btn-simulation-resume"
                onClick={resumeSimulation}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-xs cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>{t('workflow:resume')}</span>
              </button>

              <button
                type="button"
                id="btn-simulation-stop-paused"
                onClick={stopSimulation}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
              >
                <Square className="w-4 h-4 fill-slate-700" />
                <span>{t('workflow:stop')}</span>
              </button>
            </>
          )}

          {status === 'PASSED' && (
            <>
              <button
                type="button"
                id="btn-simulation-rerun"
                onClick={resetSimulation}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t('workflow:rerunSimulation')}</span>
              </button>

              {/* CRITICAL: REAL RUN BUTTON (Only shown when passed) */}
              <button
                type="button"
                id="btn-open-real-preflight"
                onClick={handleOpenPreflight}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-2 shadow-sm shadow-emerald-600/30 cursor-pointer"
              >
                <Rocket className="w-4 h-4 fill-white" />
                <span>{t('workflow:executeOnRealRobot')}</span>
              </button>
            </>
          )}

          {status === 'FAILED' && (
            <>
              <button
                type="button"
                id="btn-simulation-rerun-fail"
                onClick={resetSimulation}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t('workflow:rerunSimulation')}</span>
              </button>

              <button
                type="button"
                id="btn-edit-workflow-from-fail"
                onClick={() => onEditWorkflow(workflow.id)}
                className="px-4 py-2.5 bg-[#0284C7] hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-xs cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
                <span>{t('workflow:editWorkflow')}</span>
              </button>
            </>
          )}
        </div>

        {/* Right: Simulation Speed Adjuster */}
        <div className="flex items-center space-x-3 text-xs">
          <span className="font-bold text-[#64748B]">
            {t('workflow:simulationSpeed_1')}
          </span>
          <div className="flex items-center space-x-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
            {[0.5, 1, 2, 5].map(spd => (
              <button
                key={`spd_${spd}`}
                type="button"
                onClick={() => setSpeedMultiplier(spd)}
                className={`px-2.5 py-1 text-xs font-mono font-bold rounded-lg transition cursor-pointer ${
                  speedMultiplier === spd
                    ? 'bg-white text-[#0284C7] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <span className="text-[11px] font-mono text-slate-500">
            {Math.floor(elapsedSeconds / 60).toString().padStart(2, '0')}:
            {Math.floor(elapsedSeconds % 60).toString().padStart(2, '0')}
          </span>
        </div>
      </div>

      {/* =========================================================================
          4. SIMULATION RESULT BANNERS (PASSED OR FAILED)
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
              {t('workflow:simulationReadyDescription', { count: workflow.steps?.length || 0 })}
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
          5. LOWER SECTION: SENSORS & PRESETS (LEFT) + SIMULATION LOG (RIGHT)
          ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* SENSOR SIMULATION & PRESETS (7 COLS) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col">
          {/* Header */}
          <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Sliders className="w-4 h-4 text-[#0284C7]" />
              <h3 className="text-xs font-black text-[#0F172A] uppercase tracking-wider">
                {t('workflow:simulatedSensorsPresets')}
              </h3>
            </div>
            <span className="text-[11px] text-[#64748B] font-mono">
              {t('workflow:realtimeTuning')}
            </span>
          </div>

          <div className="p-5 space-y-5">
            {/* Quick Preset Buttons */}
            <div>
              <label className="block text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider mb-2">
                {t('workflow:sensorTestPresets')}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  id="preset-normal"
                  onClick={() => applyPreset('normal')}
                  className="px-2.5 py-2 text-xs font-bold rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 transition cursor-pointer text-center"
                >
                  {t('workflow:normal')}
                </button>
                <button
                  type="button"
                  id="preset-fire"
                  onClick={() => applyPreset('fire')}
                  className="px-2.5 py-2 text-xs font-bold rounded-xl border border-orange-200 bg-orange-50/70 hover:bg-orange-100 text-orange-800 transition cursor-pointer text-center"
                >
                  {t('workflow:fireRisk')}
                </button>

                <button
                  type="button"
                  id="preset-fail"
                  onClick={() => applyPreset('sensor_fail')}
                  className="px-2.5 py-2 text-xs font-bold rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-800 transition cursor-pointer text-center"
                >
                  {t('workflow:sensorFail')}
                </button>
              </div>
            </div>

            {/* Slider Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Gas Sensor */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span className="flex items-center space-x-1.5">
                    <Flame className="w-3.5 h-3.5 text-orange-600" />
                    <span>{t('workflow:gasSensorMq2')}</span>
                  </span>
                  <span className={`font-mono px-2 py-0.5 rounded text-[11px] ${
                    sensors.gasPpm > 400 ? 'bg-rose-100 text-rose-700 font-black' : 'bg-white text-slate-800'
                  }`}>
                    {sensors.gasPpm} ppm
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1000"
                  value={sensors.gasPpm}
                  onChange={(e) => setSensors(prev => ({ ...prev, gasPpm: Number(e.target.value) }))}
                  className="w-full accent-orange-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>0 ppm (Sạch)</span>
                  <span className="text-orange-600">Ngưỡng: 400 ppm</span>
                  <span>1000 ppm</span>
                </div>
              </div>

              {/* Temperature */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span className="flex items-center space-x-1.5">
                    <Flame className="w-3.5 h-3.5 text-rose-600" />
                    <span>{t('workflow:flirThermal')}</span>
                  </span>
                  <span className={`font-mono px-2 py-0.5 rounded text-[11px] ${
                    sensors.temperatureCelsius > 60 ? 'bg-rose-100 text-rose-700 font-black' : 'bg-white text-slate-800'
                  }`}>
                    {sensors.temperatureCelsius.toFixed(1)} °C
                  </span>
                </div>
                <input
                  type="range"
                  min="15"
                  max="100"
                  step="0.5"
                  value={sensors.temperatureCelsius}
                  onChange={(e) => setSensors(prev => ({ ...prev, temperatureCelsius: Number(e.target.value) }))}
                  className="w-full accent-rose-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>15 °C</span>
                  <span className="text-rose-600">Ngưỡng: 60 °C</span>
                  <span>100 °C</span>
                </div>
              </div>



              {/* Hardware Health Status Toggle */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{t('workflow:sensorHealthStatus')}</span>
                  <span className={`font-mono px-2 py-0.5 rounded text-[10px] font-bold ${
                    sensors.sensorStatus === 'online'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}>
                    {sensors.sensorStatus.toUpperCase()}
                  </span>
                </div>
                <div className="flex items-center space-x-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSensors(prev => ({ ...prev, sensorStatus: 'online' }))}
                    className={`flex-1 py-1 text-xs font-bold rounded-lg border transition cursor-pointer ${
                      sensors.sensorStatus === 'online'
                        ? 'bg-[#0284C7] text-white border-[#0284C7]'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    Online
                  </button>
                  <button
                    type="button"
                    onClick={() => setSensors(prev => ({ ...prev, sensorStatus: 'unavailable' }))}
                    className={`flex-1 py-1 text-xs font-bold rounded-lg border transition cursor-pointer ${
                      sensors.sensorStatus === 'unavailable'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    Unavailable
                  </button>
                </div>
              </div>
            </div>

            {/* Condition Evaluation Card (if currentConditionInfo exists) */}
            {currentConditionInfo && (
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 space-y-2 animate-in fade-in">
                <div className="flex items-center justify-between font-bold">
                  <span className="flex items-center space-x-1.5">
                    <GitBranch className="w-4 h-4 text-amber-600" />
                    <span>{t('workflow:conditionalBranchEvaluation')}</span>
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-black ${
                    currentConditionInfo.result ? 'bg-orange-200 text-orange-900' : 'bg-emerald-200 text-emerald-900'
                  }`}>
                    {currentConditionInfo.result ? 'RESULT: TRUE' : 'RESULT: FALSE'}
                  </span>
                </div>
                <div className="text-[11px] font-mono bg-white/80 p-2 rounded border border-amber-200/60 space-y-1">
                  <div><strong>Condition:</strong> {currentConditionInfo.expression}</div>
                  <div><strong>Actual:</strong> {currentConditionInfo.actual}</div>
                  <div><strong>Branch Executed:</strong> {currentConditionInfo.branchDescription}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* SIMULATION LOG (5 COLS) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col">
          {/* Header */}
          <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <FileText className="w-4 h-4 text-[#0284C7]" />
              <h3 className="text-xs font-black text-[#0F172A] uppercase tracking-wider">
                {t('workflow:simulationAuditLog')}
              </h3>
            </div>
            <span className="text-[11px] text-[#64748B] font-mono">
              {logs.length} {t('workflow:events')}
            </span>
          </div>

          {/* Log Stream */}
          <div 
            ref={logContainerRef}
            className="p-4 space-y-2 overflow-y-auto max-h-[380px] flex-1 font-mono text-[11px] bg-slate-950 text-slate-200 rounded-b-2xl"
          >
            {logs.length === 0 ? (
              <div className="text-slate-500 py-8 text-center italic">
                {t('workflow:noLogsRecordedYet')}
              </div>
            ) : (
              logs.map(log => (
                <div key={log.id} className="flex items-start space-x-2 leading-relaxed">
                  <span className="text-slate-500 shrink-0 select-none">[{log.timestamp}]</span>
                  <span className={`shrink-0 font-bold ${
                    log.type === 'error'
                      ? 'text-rose-400'
                      : log.type === 'warn'
                      ? 'text-amber-400'
                      : log.type === 'success'
                      ? 'text-emerald-400'
                      : log.type === 'condition'
                      ? 'text-purple-400'
                      : 'text-sky-400'
                  }`}>
                    {log.type.toUpperCase()}:
                  </span>
                  <span className="text-slate-300">
                    {lang === 'vi' ? log.messageVI : log.messageEN}
                  </span>
                </div>
              ))
            )}
          </div>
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
    </div>
  );
};
