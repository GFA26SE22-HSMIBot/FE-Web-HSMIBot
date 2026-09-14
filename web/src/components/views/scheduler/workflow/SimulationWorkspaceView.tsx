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
  Edit3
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
import { Language } from '../../../../types';

interface SimulationWorkspaceViewProps {
  workflow: WorkflowDefinition;
  onBack: () => void;
  onEditWorkflow: (workflowId: string) => void;
  onConfirmRealRun: (workflow: WorkflowDefinition, robotId: string) => void;
  lang: Language;
}

export const SimulationWorkspaceView: React.FC<SimulationWorkspaceViewProps> = ({
  workflow,
  onBack,
  onEditWorkflow,
  onConfirmRealRun,
  lang = 'vi'
}) => {
  // Stable random simulation ID
  const [simulationId] = useState(() => `SIM-${Math.floor(1000 + Math.random() * 9000)}`);

  // Simulation Status
  const [status, setStatus] = useState<SimulationStatus>('READY');
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0); // 0-indexed for step array
  const [stepProgress, setStepProgress] = useState<number>(0); // 0 to 100 for active step
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1); // 0.5, 1, 2, 5
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Virtual robot simulated coordinates
  const [robotPos, setRobotPos] = useState<{ x: number; y: number }>(() => {
    if (workflow.steps && workflow.steps.length > 0) {
      return { x: workflow.steps[0].x, y: workflow.steps[0].y };
    }
    return { x: 50, y: 84 };
  });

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
    return (workflow.steps || []).map(s => ({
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

  // Calculate SVG vector path
  const svgPathD = useMemo(() => {
    if (!workflow.steps || workflow.steps.length === 0) return '';
    return workflow.steps
      .filter(s => s.x !== undefined && s.y !== undefined)
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${s.x} ${s.y}`)
      .join(' ');
  }, [workflow.steps]);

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
      (workflow.steps || []).map(s => ({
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
    if (workflow.steps && workflow.steps.length > 0) {
      setRobotPos({ x: workflow.steps[0].x, y: workflow.steps[0].y });
      setInspectedStepId(workflow.steps[0].id);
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
      const allSteps = workflow.steps || [];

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

      // Update robot location to current step endpoint smoothly
      setRobotPos({ x: currentStep.x, y: currentStep.y });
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
      // Base step simulated time is roughly 2.5 seconds per step, adjusted by speed multiplier
      const increment = (100 / (25 / speedMultiplier));

      setStepProgress(prevProg => {
        const nextProg = prevProg + increment;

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
            ? (lang === 'vi' ? 'KÍCH HOẠT BÁO ĐỘNG CHÁY & CÒI HÚ KHẨN CẤP (SOS)' : 'TRIGGER FIRE ALARM & SOS SIREN')
            : (lang === 'vi' ? 'Tiếp tục quy trình tuần tra thông thường' : 'Continue regular patrol routine');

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
        'Áp dụng preset: [Môi trường bình thường] (Gas: 85 ppm, Temp: 31.5°C, Pin: 88%).',
        'Applied preset: [Normal Environment] (Gas: 85 ppm, Temp: 31.5°C, Battery: 88%).'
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
        'Áp dụng preset: [Pin yếu] (Pin: 15% < 30%). Pre-flight check sẽ từ chối chạy thực tế!',
        'Applied preset: [Low Battery] (Battery: 15% < 30%). Pre-flight check will block Real Run!'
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
      if (currentCheck >= 6) {
        clearInterval(interval);
        // If battery < 30%, fail preflight
        if (sensors.batteryPercent < 30) {
          setPreflightPassed(false);
        } else {
          setPreflightPassed(true);
        }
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
          1. TOP HEADER & BREADCRUMBS
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          {/* Breadcrumb Navigation */}
          <div className="flex items-center space-x-2 text-xs">
            <button
              type="button"
              id="btn-back-from-simulation"
              onClick={onBack}
              className="text-slate-500 hover:text-[#0284C7] font-bold transition cursor-pointer flex items-center space-x-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Quay lại điều phối kịch bản' : 'Back to Workflow Orchestrator'}</span>
            </button>
            <span className="text-slate-300">/</span>
            <span className="text-slate-400 font-mono text-[11px]">{workflow.id}</span>
            <span className="text-slate-300">/</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-black bg-amber-50 text-amber-700 border border-amber-200 uppercase tracking-wider">
              {lang === 'vi' ? 'KHÔNG GIAN MÔ PHỎNG ẢO' : 'SIMULATION WORKSPACE'}
            </span>
          </div>

          {/* Workflow Title & Badges */}
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-black text-[#0F172A] tracking-tight flex items-center space-x-2">
              <span>{lang === 'vi' ? (workflow.nameVI || workflow.name) : (workflow.nameEN || workflow.name)}</span>
            </h1>

            {/* Simulation Distinct Badge */}
            <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-mono font-black tracking-wider uppercase bg-sky-100 text-[#0284C7] border border-[#BAE6FD] flex items-center space-x-1 shadow-2xs">
              <Sparkles className="w-3 h-3 text-[#0284C7]" />
              <span>SIMULATION ID: {simulationId}</span>
            </span>

            {/* Workflow Type */}
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider uppercase border ${
              workflow.type === 'DEFAULT' 
                ? 'bg-slate-100 text-slate-700 border-slate-200' 
                : 'bg-purple-50 text-purple-700 border-purple-200'
            }`}>
              {lang === 'vi' ? (workflow.type === 'DEFAULT' ? 'MẶC ĐỊNH' : 'TÙY CHỈNH') : workflow.type}
            </span>

            {/* Total Steps */}
            <span className="text-xs text-[#64748B] font-medium">
              {workflow.steps?.length || 0} {lang === 'vi' ? 'bước quy trình' : 'workflow steps'}
            </span>
          </div>

          {/* Explicit Safety Notice */}
          <div className="flex items-center space-x-2 text-[11px] text-amber-800 bg-amber-50/80 px-3 py-1 rounded-xl border border-amber-200/80 font-medium">
            <Radio className="w-3 h-3 text-amber-600 animate-pulse shrink-0" />
            <span>
              {lang === 'vi'
                ? 'Môi trường mô phỏng độc lập: Các lệnh và dữ liệu chỉ chạy trên mô hình ảo, hoàn toàn không kết nối hay điều khiển robot vật lý thật.'
                : 'Isolated simulation sandbox: Commands and sensor readings execute virtually and will never dispatch physical robot commands.'}
            </span>
          </div>
        </div>

        {/* Header Right Status Badge */}
        <div className="flex items-center space-x-2">
          {status === 'READY' && (
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold font-mono flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              <span>{lang === 'vi' ? '● SẴN SÀNG MÔ PHỎNG' : '● SIMULATION READY'}</span>
            </span>
          )}
          {status === 'RUNNING' && (
            <span className="px-3 py-1.5 rounded-xl bg-sky-50 text-[#0284C7] border border-sky-200 text-xs font-bold font-mono flex items-center space-x-1.5 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-[#0284C7] animate-ping" />
              <span>{lang === 'vi' ? '● ĐANG MÔ PHỎNG...' : '● SIMULATION RUNNING...'}</span>
            </span>
          )}
          {status === 'PAUSED' && (
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold font-mono flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span>{lang === 'vi' ? '● TẠM DỪNG' : '● SIMULATION PAUSED'}</span>
            </span>
          )}
          {status === 'PASSED' && (
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-bold font-mono flex items-center space-x-1.5 shadow-2xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'vi' ? '✓ MÔ PHỎNG THÀNH CÔNG' : '✓ SIMULATION PASSED'}</span>
            </span>
          )}
          {status === 'FAILED' && (
            <span className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-800 border border-rose-300 text-xs font-bold font-mono flex items-center space-x-1.5 shadow-2xs">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>{lang === 'vi' ? '✕ MÔ PHỎNG THẤT BẠI' : '✕ SIMULATION FAILED'}</span>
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
                {lang === 'vi' ? 'BẢN ĐỒ MÔ PHỎNG 2D • SÀN CÔNG NGHIỆP' : '2D SIMULATION MAP • FLOORPLAN'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#E0F2FE] text-[#0284C7] font-semibold text-[10px] border border-[#BAE6FD]">
                {lang === 'vi' ? 'Tầng 1' : 'Floor 1'}
              </span>
            </div>

            <div className="flex items-center space-x-3 text-[11px] text-[#64748B] font-mono">
              <div className="flex items-center space-x-1">
                <span className="w-2 h-2 rounded-full bg-[#0284C7]" />
                <span>{lang === 'vi' ? 'Robot Ảo' : 'Virtual AMR'}</span>
              </div>
              <span>•</span>
              <div className="flex items-center space-x-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>{lang === 'vi' ? 'Đã qua' : 'Completed'}</span>
              </div>
            </div>
          </div>

          {/* 2D Canvas */}
          <div className="p-4 bg-[#F8FAFC] flex-1 flex flex-col justify-center">
            <div className="relative w-full aspect-[4/3] bg-slate-950 rounded-xl overflow-hidden border border-slate-800 shadow-inner select-none">
              {/* Grid pattern */}
              <div 
                className="absolute inset-0 opacity-20" 
                style={{ 
                  backgroundImage: 'radial-gradient(#38bdf8 1px, transparent 1px)', 
                  backgroundSize: '16px 16px' 
                }} 
              />

              {/* Room boundaries and labels */}
              <div className="absolute inset-2 border border-slate-800/80 rounded pointer-events-none">
                {/* Living Room Area */}
                <div className="absolute top-2 left-2 w-[42%] h-[45%] border border-slate-800/60 rounded bg-slate-900/40 p-2">
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                    {lang === 'vi' ? 'Phòng Khách' : 'Living Room'}
                  </span>
                </div>

                {/* Kitchen Area */}
                <div className="absolute bottom-2 left-2 w-[38%] h-[45%] border border-slate-800/60 rounded bg-slate-900/40 p-2">
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                    <span>{lang === 'vi' ? 'Khu Bếp' : 'Kitchen'}</span>
                    <Flame className="w-3 h-3 text-orange-500/60" />
                  </span>
                </div>

                {/* Master Bedroom */}
                <div className="absolute top-2 right-2 w-[45%] h-[45%] border border-slate-800/60 rounded bg-slate-900/40 p-2">
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                    {lang === 'vi' ? 'Phòng Master' : 'Master Bed'}
                  </span>
                </div>

                {/* Entrance Area */}
                <div className="absolute bottom-2 left-[44%] w-[26%] h-[38%] border border-slate-800/60 rounded bg-slate-900/40 p-2">
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                    {lang === 'vi' ? 'Cửa Chính' : 'Entrance'}
                  </span>
                </div>

                {/* Dock Area */}
                <div className="absolute bottom-2 right-2 w-[24%] h-[40%] border border-emerald-900/40 rounded bg-emerald-950/30 p-2">
                  <span className="text-[10px] font-semibold text-emerald-500 uppercase tracking-wider flex items-center justify-between">
                    <span>{lang === 'vi' ? 'Trạm Sạc' : 'Dock Base'}</span>
                    <BatteryCharging className="w-3 h-3 text-emerald-500" />
                  </span>
                </div>
              </div>

              {/* Vector SVG Path */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                {svgPathD && (
                  <>
                    {/* Background route glow */}
                    <path
                      d={svgPathD}
                      fill="none"
                      stroke="#0369A1"
                      strokeWidth="3"
                      strokeDasharray="3 2"
                      className="opacity-60"
                    />
                    {/* Foreground route line */}
                    <path
                      d={svgPathD}
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </>
                )}
              </svg>

              {/* Numbered Waypoints */}
              {(workflow.steps || []).map((step, idx) => {
                const stState = stepStates[idx];
                const isCurrent = idx === currentStepIndex && status === 'RUNNING';
                const isCompleted = stState?.status === 'COMPLETED';
                const isFailed = stState?.status === 'FAILED';
                const isInspected = inspectedStepId === step.id;

                return (
                  <button
                    key={`map_step_${step.id}`}
                    type="button"
                    onClick={() => setInspectedStepId(step.id)}
                    style={{ left: `${step.x}%`, top: `${step.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 group transition-all duration-300 cursor-pointer ${
                      isCurrent || isInspected ? 'scale-125' : 'hover:scale-110'
                    }`}
                    title={lang === 'vi' ? `Bước ${idx + 1}: ${step.name} (${step.endpointName})` : `Step ${idx + 1}: ${step.name} (${step.endpointName})`}
                  >
                    {/* Ring animation for active or inspected */}
                    {(isCurrent || isInspected) && (
                      <span className={`absolute -inset-1.5 rounded-full animate-ping ${
                        isFailed ? 'bg-rose-500/50' : isCompleted ? 'bg-emerald-500/50' : 'bg-sky-400/50'
                      }`} />
                    )}

                    <div className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[11px] font-black border shadow-lg transition ${
                      isFailed
                        ? 'bg-rose-600 text-white border-white ring-2 ring-rose-400'
                        : isCompleted
                        ? 'bg-emerald-600 text-white border-white ring-2 ring-emerald-400'
                        : isCurrent
                        ? 'bg-[#0284C7] text-white border-white ring-2 ring-sky-300'
                        : 'bg-slate-800 text-slate-300 border-slate-600 hover:border-slate-400'
                    }`}>
                      {isCompleted ? '✓' : String(idx + 1).padStart(2, '0')}
                    </div>

                    {/* Tooltip */}
                    <div className={`absolute top-full left-1/2 -translate-x-1/2 mt-1 px-2 py-0.5 rounded bg-slate-900/90 border border-slate-700 text-white text-[10px] font-medium whitespace-nowrap pointer-events-none transition ${
                      isCurrent || isInspected ? 'opacity-100 z-30' : 'opacity-0 group-hover:opacity-100'
                    }`}>
                      {step.endpointName}
                    </div>
                  </button>
                );
              })}

              {/* Animated Simulated Robot Marker */}
              {robotPos && (
                <div
                  style={{ left: `${robotPos.x}%`, top: `${robotPos.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none transition-all duration-700 ease-out"
                >
                  <div className="relative flex flex-col items-center">
                    <span className="absolute -inset-2 rounded-full bg-sky-400/40 animate-ping" />
                    <div className="w-6 h-6 rounded-full bg-[#0284C7] border-2 border-white shadow-xl flex items-center justify-center text-white">
                      <Bot className="w-3.5 h-3.5" />
                    </div>
                    <span className="mt-1 px-1.5 py-0.2 rounded bg-sky-950/90 border border-sky-600 text-[9px] font-mono text-sky-200 font-bold tracking-tight whitespace-nowrap">
                      VIRTUAL-AMR
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Map Sub-bar */}
            <div className="mt-3 flex flex-wrap items-center justify-between text-xs text-[#64748B] px-1">
              <div className="flex items-center space-x-2">
                <span className="font-bold text-[#0F172A]">
                  {lang === 'vi' ? 'Điểm đang chọn:' : 'Selected endpoint:'}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 font-medium text-slate-800">
                  {workflow.steps?.find(s => s.id === inspectedStepId)?.endpointName || 'N/A'}
                </span>
              </div>

              <div className="font-mono text-[11px] text-slate-500">
                {lang === 'vi' ? 'Tọa độ ảo:' : 'Virtual Pos:'} X: {robotPos.x}% • Y: {robotPos.y}%
              </div>
            </div>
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
                {lang === 'vi' ? 'TIẾN TRÌNH TỪNG BƯỚC (TIMELINE)' : 'STEP PIPELINE TIMELINE'}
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
                          {lang === 'vi' ? 'HOÀN THÀNH' : 'COMPLETED'}
                        </span>
                      )}
                      {isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-[#0284C7] border border-sky-300 animate-pulse">
                          {lang === 'vi' ? 'ĐANG CHẠY' : 'RUNNING'}
                        </span>
                      )}
                      {isFailed && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                          {lang === 'vi' ? 'THẤT BẠI' : 'FAILED'}
                        </span>
                      )}
                      {isSkipped && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">
                          {lang === 'vi' ? 'BỎ QUA' : 'SKIPPED'}
                        </span>
                      )}
                      {isPending && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                          {lang === 'vi' ? 'CHỜ CHẠY' : 'PENDING'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Active Step Progress Bar */}
                  {isCurrent && (
                    <div className="mt-2.5 pt-2 border-t border-sky-200 space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-[#0284C7] font-mono font-bold">
                        <span>{lang === 'vi' ? 'Tiến độ thực thi ảo' : 'Simulated execution'}</span>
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
              <span>{lang === 'vi' ? 'Bắt đầu mô phỏng' : 'Start Simulation'}</span>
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
                <span>{lang === 'vi' ? 'Tạm dừng' : 'Pause'}</span>
              </button>

              <button
                type="button"
                id="btn-simulation-stop"
                onClick={stopSimulation}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
              >
                <Square className="w-4 h-4 fill-slate-700" />
                <span>{lang === 'vi' ? 'Dừng mô phỏng' : 'Stop'}</span>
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
                <span>{lang === 'vi' ? 'Tiếp tục' : 'Resume'}</span>
              </button>

              <button
                type="button"
                id="btn-simulation-stop-paused"
                onClick={stopSimulation}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
              >
                <Square className="w-4 h-4 fill-slate-700" />
                <span>{lang === 'vi' ? 'Dừng mô phỏng' : 'Stop'}</span>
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
                <span>{lang === 'vi' ? 'Chạy lại mô phỏng' : 'Re-run Simulation'}</span>
              </button>

              {/* CRITICAL: REAL RUN BUTTON (Only shown when passed) */}
              <button
                type="button"
                id="btn-open-real-preflight"
                onClick={handleOpenPreflight}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-2 shadow-sm shadow-emerald-600/30 cursor-pointer"
              >
                <Rocket className="w-4 h-4 fill-white" />
                <span>{lang === 'vi' ? 'Chạy thực tế trên Robot' : 'Execute on Real Robot'}</span>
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
                <span>{lang === 'vi' ? 'Chạy lại mô phỏng' : 'Re-run Simulation'}</span>
              </button>

              <button
                type="button"
                id="btn-edit-workflow-from-fail"
                onClick={() => onEditWorkflow(workflow.id)}
                className="px-4 py-2.5 bg-[#0284C7] hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-xs cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
                <span>{lang === 'vi' ? 'Chỉnh sửa kịch bản' : 'Edit Workflow'}</span>
              </button>
            </>
          )}
        </div>

        {/* Right: Simulation Speed Adjuster */}
        <div className="flex items-center space-x-3 text-xs">
          <span className="font-bold text-[#64748B]">
            {lang === 'vi' ? 'Tốc độ mô phỏng:' : 'Simulation Speed:'}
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
                {lang === 'vi' ? 'MÔ PHỎNG HOÀN TẤT • ĐẠT TIÊU CHUẨN XÁC THỰC' : 'SIMULATION PASSED • WORKFLOW VALIDATED'}
              </h3>
            </div>
            <p className="text-xs text-emerald-800">
              {lang === 'vi'
                ? `Đã kiểm tra logic tuần tự, tọa độ 2D, các cổng điều kiện logic và dữ liệu cảm biến cho toàn bộ ${workflow.steps?.length} bước. Kịch bản sẵn sàng để chuyển giao sang hệ thống robot thật.`
                : `Verified sequence logic, 2D coordinates, logic gates, and sensor models across all ${workflow.steps?.length} steps. Ready for real deployment.`}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono text-emerald-700">
              <span>✓ {lang === 'vi' ? 'Chuỗi bước: HỢP LỆ' : 'Step Sequence: VALID'}</span>
              <span>•</span>
              <span>✓ {lang === 'vi' ? 'Điều kiện rẽ nhánh: HỢP LỆ' : 'Logic Branches: VALID'}</span>
              <span>•</span>
              <span>✓ {lang === 'vi' ? 'Tọa độ trạm sạc: KHẢ DỤNG' : 'Dock Coordinates: VALID'}</span>
            </div>
          </div>

          <button
            type="button"
            id="btn-result-real-run"
            onClick={handleOpenPreflight}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-2 shadow-md shadow-emerald-600/30 shrink-0 cursor-pointer"
          >
            <Rocket className="w-4 h-4 fill-white" />
            <span>{lang === 'vi' ? 'Tiến hành chạy thực tế →' : 'Proceed to Real Run →'}</span>
          </button>
        </div>
      )}

      {status === 'FAILED' && failureDetail && (
        <div className="p-5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 shadow-xs space-y-3 animate-in fade-in">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <h3 className="text-sm font-black text-rose-900 uppercase tracking-wide">
              {lang === 'vi' ? 'MÔ PHỎNG THẤT BẠI (SIMULATION FAILED)' : 'SIMULATION FAILED'}
            </h3>
          </div>

          <div className="text-xs text-rose-800 space-y-1">
            <p>
              <strong>{lang === 'vi' ? `Bước gặp lỗi: Bước ${failureDetail.stepNumber}` : `Failed Step: Step ${failureDetail.stepNumber}`}</strong>
            </p>
            <p>{lang === 'vi' ? failureDetail.reasonVI : failureDetail.reasonEN}</p>
          </div>

          <div className="flex items-center space-x-2 pt-1">
            <button
              type="button"
              onClick={resetSimulation}
              className="px-3.5 py-1.5 bg-white text-rose-800 border border-rose-300 rounded-xl text-xs font-bold hover:bg-rose-100 transition cursor-pointer"
            >
              {lang === 'vi' ? '↻ Chạy lại mô phỏng' : '↻ Re-run Simulation'}
            </button>
            <button
              type="button"
              onClick={() => onEditWorkflow(workflow.id)}
              className="px-3.5 py-1.5 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700 transition cursor-pointer flex items-center space-x-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Chỉnh sửa kịch bản này' : 'Edit this Workflow'}</span>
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
                {lang === 'vi' ? 'MÔ PHỎNG THÔNG SỐ CẢM BIẾN (SIMULATED SENSORS)' : 'SIMULATED SENSORS & PRESETS'}
              </h3>
            </div>
            <span className="text-[11px] text-[#64748B] font-mono">
              {lang === 'vi' ? 'Điều chỉnh dữ liệu tức thời' : 'Real-time tuning'}
            </span>
          </div>

          <div className="p-5 space-y-5">
            {/* Quick Preset Buttons */}
            <div>
              <label className="block text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider mb-2">
                {lang === 'vi' ? 'KỊCH BẢN MẪU DỮ LIỆU CẢM BIẾN (PRESETS)' : 'SENSOR TEST PRESETS'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  id="preset-normal"
                  onClick={() => applyPreset('normal')}
                  className="px-2.5 py-2 text-xs font-bold rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 transition cursor-pointer text-center"
                >
                  {lang === 'vi' ? 'Bình Thường' : 'Normal'}
                </button>
                <button
                  type="button"
                  id="preset-fire"
                  onClick={() => applyPreset('fire')}
                  className="px-2.5 py-2 text-xs font-bold rounded-xl border border-orange-200 bg-orange-50/70 hover:bg-orange-100 text-orange-800 transition cursor-pointer text-center"
                >
                  {lang === 'vi' ? 'Nguy Cơ Cháy' : 'Fire Risk'}
                </button>
                <button
                  type="button"
                  id="preset-battery"
                  onClick={() => applyPreset('low_battery')}
                  className="px-2.5 py-2 text-xs font-bold rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-800 transition cursor-pointer text-center"
                >
                  {lang === 'vi' ? 'Pin Yếu (15%)' : 'Low Battery'}
                </button>
                <button
                  type="button"
                  id="preset-fail"
                  onClick={() => applyPreset('sensor_fail')}
                  className="px-2.5 py-2 text-xs font-bold rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-800 transition cursor-pointer text-center"
                >
                  {lang === 'vi' ? 'Lỗi Cảm Biến' : 'Sensor Fail'}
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
                    <span>{lang === 'vi' ? 'Khí Gas MQ-2' : 'Gas Sensor (MQ-2)'}</span>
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
                    <span>{lang === 'vi' ? 'Nhiệt Độ FLIR' : 'FLIR Thermal'}</span>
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

              {/* Battery */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span className="flex items-center space-x-1.5">
                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{lang === 'vi' ? 'Mức Pin Robot' : 'Battery Level'}</span>
                  </span>
                  <span className={`font-mono px-2 py-0.5 rounded text-[11px] ${
                    sensors.batteryPercent < 30 ? 'bg-rose-100 text-rose-700 font-black' : 'bg-white text-slate-800'
                  }`}>
                    {sensors.batteryPercent}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={sensors.batteryPercent}
                  onChange={(e) => setSensors(prev => ({ ...prev, batteryPercent: Number(e.target.value) }))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>0%</span>
                  <span className="text-amber-600">Tiêu chuẩn: ≥30%</span>
                  <span>100%</span>
                </div>
              </div>

              {/* Hardware Health Status Toggle */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{lang === 'vi' ? 'Trạng Thái Cảm Biến' : 'Sensor Health Status'}</span>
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
                    <span>{lang === 'vi' ? 'ĐÁNH GIÁ CỔNG LOGIC RẼ NHÁNH' : 'CONDITIONAL BRANCH EVALUATION'}</span>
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
                {lang === 'vi' ? 'NHẬT KÝ MÔ PHỎNG (SIMULATION LOG)' : 'SIMULATION AUDIT LOG'}
              </h3>
            </div>
            <span className="text-[11px] text-[#64748B] font-mono">
              {logs.length} {lang === 'vi' ? 'bản ghi' : 'events'}
            </span>
          </div>

          {/* Log Stream */}
          <div 
            ref={logContainerRef}
            className="p-4 space-y-2 overflow-y-auto max-h-[380px] flex-1 font-mono text-[11px] bg-slate-950 text-slate-200 rounded-b-2xl"
          >
            {logs.length === 0 ? (
              <div className="text-slate-500 py-8 text-center italic">
                {lang === 'vi' ? 'Chưa có nhật ký nào...' : 'No logs recorded yet...'}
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
                    {lang === 'vi' ? 'XÁC NHẬN CHẠY ROBOT THỰC TẾ?' : 'CONFIRM REAL ROBOT EXECUTION?'}
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    {lang === 'vi' ? 'Kiểm tra hệ thống trước khi gửi lệnh ROS2' : 'Pre-flight system checks before ROS2 dispatch'}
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
                  <strong>{lang === 'vi' ? 'Lưu ý an toàn thực tế:' : 'Safety Notice:'}</strong>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    {lang === 'vi'
                      ? 'Bạn đang chuẩn bị gửi Workflow này tới robot thật (OTTO-AMR-01). Hãy đảm bảo khu vực di chuyển thông thoáng và người vận hành sẵn sàng can thiệp.'
                      : 'You are about to dispatch this workflow to the physical robot (OTTO-AMR-01). Ensure operating corridors are clear.'}
                  </p>
                </div>
              </div>

              {/* Target info */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-500 font-mono">{lang === 'vi' ? 'Kịch bản:' : 'Workflow:'}</span>{' '}
                  <strong className="text-slate-900">{workflow.nameVI || workflow.name}</strong>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">{lang === 'vi' ? 'Robot mục tiêu:' : 'Assigned AMR:'}</span>{' '}
                  <strong className="text-[#0284C7]">OTTO-AMR-01 (IP: 192.168.1.120)</strong>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">{lang === 'vi' ? 'Số điểm dừng:' : 'Waypoints:'}</span>{' '}
                  <strong className="text-slate-900">{workflow.steps?.length} {lang === 'vi' ? 'điểm' : 'nodes'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">{lang === 'vi' ? 'Mô phỏng:' : 'Simulation:'}</span>{' '}
                  <strong className="text-emerald-600 font-bold">✓ PASSED ({simulationId})</strong>
                </div>
              </div>

              {/* Progressive Checklist */}
              <div className="space-y-2">
                <label className="block text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider">
                  {lang === 'vi' ? 'TIẾN TRÌNH KIỂM TRA HỆ THỐNG (PRE-FLIGHT CHECKLIST)' : 'SYSTEM PRE-FLIGHT CHECKLIST'}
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
                    <span className="text-slate-700">3. Mức pin tối thiểu để tuần tra an toàn (≥ 30%)</span>
                    {preflightStep >= 3 ? (
                      sensors.batteryPercent >= 30 ? (
                        <span className="text-emerald-600 font-bold text-[11px] flex items-center space-x-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>{sensors.batteryPercent}% (Đạt tiêu chuẩn)</span>
                        </span>
                      ) : (
                        <span className="text-rose-600 font-bold text-[11px] flex items-center space-x-1">
                          <X className="w-3.5 h-3.5" />
                          <span>{sensors.batteryPercent}% (Không đủ năng lượng)</span>
                        </span>
                      )
                    ) : (
                      <span className="text-slate-400 text-[11px] animate-pulse">Đang kiểm tra...</span>
                    )}
                  </div>

                  {/* Item 4 */}
                  <div className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-slate-700">4. Bản đồ LiDAR 2D Tầng 1 (Floor 1 Map)</span>
                    {preflightStep >= 4 ? (
                      <span className="text-emerald-600 font-bold text-[11px] flex items-center space-x-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Đã nạp 100%</span>
                      </span>
                    ) : (
                      <span className="text-slate-400 text-[11px] animate-pulse">Đang kiểm tra...</span>
                    )}
                  </div>

                  {/* Item 5 */}
                  <div className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-slate-700">5. Toàn bộ điểm chốt và hành lang khả dụng</span>
                    {preflightStep >= 5 ? (
                      <span className="text-emerald-600 font-bold text-[11px] flex items-center space-x-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Sẵn sàng</span>
                      </span>
                    ) : (
                      <span className="text-slate-400 text-[11px] animate-pulse">Đang kiểm tra...</span>
                    )}
                  </div>

                  {/* Item 6 */}
                  <div className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-slate-700">6. Nút dừng khẩn cấp phần cứng (E-Stop)</span>
                    {preflightStep >= 6 ? (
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

              {/* Blocked message if battery too low */}
              {preflightStep >= 6 && !preflightPassed && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-bold text-xs flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    {lang === 'vi'
                      ? `NGĂN CHẶN CHẠY THỰC TẾ: Mức pin robot hiện tại (${sensors.batteryPercent}%) không đạt yêu cầu an toàn ≥ 30%. Vui lòng sạc robot trước khi chạy.`
                      : `EXECUTION BLOCKED: Robot battery (${sensors.batteryPercent}%) is below the required 30% safety threshold.`}
                  </span>
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end space-x-2">
              <button
                type="button"
                id="btn-cancel-preflight"
                onClick={() => setIsPreflightOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>

              {preflightStep >= 6 && preflightPassed ? (
                <button
                  type="button"
                  id="btn-confirm-real-run"
                  onClick={handleConfirmRealExecution}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition shadow-md shadow-emerald-600/30 flex items-center space-x-2 cursor-pointer"
                >
                  <Rocket className="w-3.5 h-3.5 fill-white" />
                  <span>{lang === 'vi' ? 'Xác nhận chạy thực tế' : 'Confirm Real Execution'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="px-5 py-2 text-xs font-bold text-slate-400 bg-slate-200 rounded-xl cursor-not-allowed flex items-center space-x-2"
                >
                  <span>{lang === 'vi' ? 'Đang kiểm tra tiền trạm...' : 'Checking pre-flight...'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
