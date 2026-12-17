import { useAppTranslation } from '../../../i18n';
import React, { useState } from 'react';
import { 
  ExecutionState, 
  ExecutionStepItem, 
  RuntimeOverrideItem, 
  OperatorInterventionItem, 
  OperatorActivityLogItem 
} from '../types';
import { Language } from '../../../types';
import {
  ArrowLeft,
  Activity,
  Radio,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sliders,
  MapPin,
  PlusCircle,
  Anchor,
  Octagon,
  Flame,
  Clock,
  BatteryCharging,
  Gauge,
  Layers,
  ChevronRight,
  Shield,
  Eye,
  Camera,
  RefreshCw,
  Terminal,
  Check,
  X,
  Sparkles,
  Bot
} from 'lucide-react';

interface OperatorControlViewProps {
  execution: ExecutionState;
  onUpdateExecution: (updater: (prev: ExecutionState) => ExecutionState) => void;
  onBackToSchedules: () => void;
  onNavigateToWorkflow?: (workflowId?: string, workflowName?: string) => void;
  onToast?: (message: string) => void;
  lang: Language;
}

export const OperatorControlView: React.FC<OperatorControlViewProps> = ({
  execution,
  onUpdateExecution,
  onBackToSchedules,
  onNavigateToWorkflow,
  onToast,
  lang
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  // Active Step Index (1-indexed)
  const currentStep = execution.steps?.find(s => s.order === execution.currentStepIndex) || execution.steps?.[0];

  // Runtime Override Form State
  const [overrideDestination, setOverrideDestination] = useState<string>(
    currentStep ? (lang === 'vi' ? currentStep.endpointVI : currentStep.endpointEN) : 'Main Entrance Door'
  );
  const [overrideScanMode, setOverrideScanMode] = useState<string>(currentStep?.scanMode || '360°');
  const [overrideDwellSeconds, setOverrideDwellSeconds] = useState<number>(currentStep?.dwellSeconds || 10);
  const [overrideSpeedLimit, setOverrideSpeedLimit] = useState<number>(currentStep?.speedLimit || 0.35);

  // Modals and Confirmation Dialogs
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);
  const [isMarkCompleteModalOpen, setIsMarkCompleteModalOpen] = useState(false);
  const [isMarkFailedModalOpen, setIsMarkFailedModalOpen] = useState(false);
  const [isEmergencyStopModalOpen, setIsEmergencyStopModalOpen] = useState(false);
  const [isGoToLocationModalOpen, setIsGoToLocationModalOpen] = useState(false);
  const [isAddInspectionModalOpen, setIsAddInspectionModalOpen] = useState(false);
  const [isBranchOverrideModalOpen, setIsBranchOverrideModalOpen] = useState<'safe' | 'alert' | null>(null);

  // Go To Location Dialog State
  const [targetLocation, setTargetLocation] = useState('Main Entrance Door');

  // Add Inspection Dialog State
  const [inspectionLocation, setInspectionLocation] = useState('Living Room');
  const [inspectionType, setInspectionType] = useState('Camera 360° Scan');
  const [inspectionDuration, setInspectionDuration] = useState(10);

  // Sensor re-test loading state
  const [isRetryingSensor, setIsRetryingSensor] = useState(false);

  // Helper for generating formatted timestamp (HH:mm:ss)
  const getTimestamp = () => {
    const d = new Date();
    return d.toTimeString().split(' ')[0];
  };

  // -------------------------------------------------------------------------
  // 1. EXECUTION CONTROL ACTIONS
  // -------------------------------------------------------------------------
  const handlePause = () => {
    if (execution.status !== 'running') return;
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const updatedSteps = (prev.steps || []).map(s => 
        s.order === prev.currentStepIndex ? { ...s, status: 'paused' as const } : s
      );
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: 'Tạm dừng phiên thực thi',
        actionEN: 'Operator paused execution',
        stepOrder: prev.currentStepIndex,
        resultVI: 'Robot chuyển sang chế độ tạm dừng tại chỗ',
        resultEN: 'Robot entered in-place pause state',
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'warning'
      };
      return {
        ...prev,
        status: 'paused',
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    onToast?.(t('scheduler:executionPaused'));
  };

  const handleResume = () => {
    if (execution.status !== 'paused') return;
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const updatedSteps = (prev.steps || []).map(s => 
        s.order === prev.currentStepIndex ? { ...s, status: 'running' as const } : s
      );
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: 'Tiếp tục phiên thực thi',
        actionEN: 'Operator resumed execution',
        stepOrder: prev.currentStepIndex,
        resultVI: 'Robot tiếp tục lộ trình tuần tra',
        resultEN: 'Robot resumed waypoint trajectory',
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'info'
      };
      return {
        ...prev,
        status: 'running',
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    onToast?.(t('scheduler:executionResumed'));
  };

  const handleRetryCurrentStep = () => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const updatedSteps = (prev.steps || []).map(s => 
        s.order === prev.currentStepIndex 
          ? { ...s, status: 'running' as const, timestamp: ts } 
          : s
      );
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: `Thực hiện lại Bước ${prev.currentStepIndex}`,
        actionEN: `Operator retried Step ${prev.currentStepIndex}`,
        stepOrder: prev.currentStepIndex,
        resultVI: 'Đã thiết lập lại trạng thái bước hiện tại',
        resultEN: 'Reset and re-engaged current step',
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'info'
      };
      return {
        ...prev,
        status: 'running',
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    onToast?.(t('scheduler:toastRetriedStep', { step: execution.currentStepIndex }));
  };

  const handleSkipCurrentStep = () => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const total = prev.totalSteps;
      const nextIndex = prev.currentStepIndex < total ? prev.currentStepIndex + 1 : prev.currentStepIndex;
      const isFinished = prev.currentStepIndex >= total;
      const updatedSteps = (prev.steps || []).map(s => {
        if (s.order === prev.currentStepIndex) {
          return { ...s, status: 'skipped' as const, timestamp: ts };
        }
        if (s.order === nextIndex && !isFinished) {
          return { ...s, status: 'running' as const, timestamp: ts };
        }
        return s;
      });
      const nextStepObj = updatedSteps.find(s => s.order === nextIndex);
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: `Bỏ qua Bước ${prev.currentStepIndex}`,
        actionEN: `Operator skipped Step ${prev.currentStepIndex}`,
        stepOrder: prev.currentStepIndex,
        resultVI: isFinished ? 'Đã hoàn tất tất cả bước' : `Chuyển sang Bước ${nextIndex}`,
        resultEN: isFinished ? 'All steps completed' : `Advanced to Step ${nextIndex}`,
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'warning'
      };
      return {
        ...prev,
        status: isFinished ? 'completed' : prev.status,
        currentStepIndex: nextIndex,
        currentStepNameVI: nextStepObj?.nameVI || prev.currentStepNameVI,
        currentStepNameEN: nextStepObj?.nameEN || prev.currentStepNameEN,
        stepProgressPercent: Math.round((nextIndex / total) * 100),
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    onToast?.(t('scheduler:toastSkippedStep', { step: execution.currentStepIndex }));
  };

  const handleRestartCurrentStep = () => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: `Khởi động lại Bước ${prev.currentStepIndex}`,
        actionEN: `Operator restarted Step ${prev.currentStepIndex}`,
        stepOrder: prev.currentStepIndex,
        resultVI: 'Bộ đếm thời gian bước được làm mới',
        resultEN: 'Step timer and state re-initialized',
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'info'
      };
      return {
        ...prev,
        status: 'running',
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    onToast?.(t('scheduler:toastRestartedStep', { step: execution.currentStepIndex }));
  };

  // -------------------------------------------------------------------------
  // 2. RUNTIME OVERRIDE CONFIRMATION
  // -------------------------------------------------------------------------
  const handleConfirmOverride = () => {
    const ts = getTimestamp();
    const prevScan = currentStep?.scanMode || '360°';
    const prevDwell = currentStep?.dwellSeconds || 10;
    const prevSpeed = currentStep?.speedLimit || 0.35;
    const prevDest = lang === 'vi' ? (currentStep?.endpointVI || '') : (currentStep?.endpointEN || '');

    onUpdateExecution(prev => {
      const updatedSteps = (prev.steps || []).map(s => {
        if (s.order === prev.currentStepIndex) {
          return {
            ...s,
            endpointVI: overrideDestination,
            endpointEN: overrideDestination,
            scanMode: overrideScanMode,
            dwellSeconds: overrideDwellSeconds,
            speedLimit: overrideSpeedLimit,
            detailVI: `Ghi đè vận hành: ${overrideScanMode}, dừng ${overrideDwellSeconds}s, tốc độ ${overrideSpeedLimit}m/s`,
            detailEN: `Runtime override: ${overrideScanMode}, dwell ${overrideDwellSeconds}s, speed ${overrideSpeedLimit}m/s`
          };
        }
        return s;
      });

      const newOverride: RuntimeOverrideItem = {
        id: `ovr_${Date.now()}`,
        executionId: prev.missionId,
        stepOrder: prev.currentStepIndex,
        parameter: 'ScanMode & Speed & Dwell',
        previousValue: `${prevScan}, ${prevDwell}s, ${prevSpeed}m/s`,
        newValue: `${overrideScanMode}, ${overrideDwellSeconds}s, ${overrideSpeedLimit}m/s`,
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        timestamp: ts
      };

      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: `Áp dụng thay đổi thời gian thực Bước ${prev.currentStepIndex}`,
        actionEN: `Runtime override applied to Step ${prev.currentStepIndex}`,
        stepOrder: prev.currentStepIndex,
        previousValue: `${prevScan} • ${prevDwell}s`,
        newValue: `${overrideScanMode} • ${overrideDwellSeconds}s`,
        resultVI: 'Đã gửi tham số cập nhật trực tiếp tới Robot',
        resultEN: 'Streamed parameters directly to ROS2 node',
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'info'
      };

      return {
        ...prev,
        speedMps: overrideSpeedLimit,
        steps: updatedSteps,
        runtimeOverrides: [newOverride, ...(prev.runtimeOverrides || [])],
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });

    setIsOverrideModalOpen(false);
    onToast?.(t('scheduler:runtimeOverrideAppliedWorkflowDefinition'));
  };

  // -------------------------------------------------------------------------
  // 3. STEP INTERVENTION (Complete / Failed)
  // -------------------------------------------------------------------------
  const handleConfirmMarkComplete = () => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const total = prev.totalSteps;
      const nextIndex = prev.currentStepIndex < total ? prev.currentStepIndex + 1 : prev.currentStepIndex;
      const isFinished = prev.currentStepIndex >= total;
      const updatedSteps = (prev.steps || []).map(s => {
        if (s.order === prev.currentStepIndex) {
          return { ...s, status: 'completed' as const, timestamp: ts };
        }
        if (s.order === nextIndex && !isFinished) {
          return { ...s, status: 'running' as const, timestamp: ts };
        }
        return s;
      });
      const nextStepObj = updatedSteps.find(s => s.order === nextIndex);
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: `Xác nhận thủ công hoàn thành Bước ${prev.currentStepIndex}`,
        actionEN: `Manually marked Step ${prev.currentStepIndex} as Complete`,
        stepOrder: prev.currentStepIndex,
        resultVI: isFinished ? 'Hoàn thành phiên thực thi' : `Chuyển sang Bước ${nextIndex}`,
        resultEN: isFinished ? 'Execution finished' : `Moved to Step ${nextIndex}`,
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'success'
      };
      return {
        ...prev,
        status: isFinished ? 'completed' : prev.status,
        currentStepIndex: nextIndex,
        currentStepNameVI: nextStepObj?.nameVI || prev.currentStepNameVI,
        currentStepNameEN: nextStepObj?.nameEN || prev.currentStepNameEN,
        stepProgressPercent: Math.round((nextIndex / total) * 100),
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    setIsMarkCompleteModalOpen(false);
    onToast?.(t('scheduler:stepMarkedAsComplete'));
  };

  const handleConfirmMarkFailed = () => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const updatedSteps = (prev.steps || []).map(s => {
        if (s.order === prev.currentStepIndex) {
          return { ...s, status: 'failed' as const, timestamp: ts };
        }
        return s;
      });
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: `Đánh dấu Bước ${prev.currentStepIndex} thất bại`,
        actionEN: `Manually marked Step ${prev.currentStepIndex} as Failed`,
        stepOrder: prev.currentStepIndex,
        resultVI: 'Yêu cầu kiểm tra cảm biến hoặc can thiệp vật lý',
        resultEN: 'Sensor check or physical review requested',
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'danger'
      };
      return {
        ...prev,
        status: 'failed',
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    setIsMarkFailedModalOpen(false);
    onToast?.(t('scheduler:stepMarkedAsFailed'));
  };

  // -------------------------------------------------------------------------
  // 4. ROBOT INTERVENTION
  // -------------------------------------------------------------------------
  const handleSendRobotToLocation = () => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: `Điều động khẩn cấp tới: ${targetLocation}`,
        actionEN: `Dispatched to location: ${targetLocation}`,
        resultVI: 'Đã nạp mục tiêu tọa độ ưu tiên can thiệp vận hành',
        resultEN: 'Prioritized operator intervention waypoint queued',
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'warning'
      };
      return {
        ...prev,
        currentStepNameVI: `Can thiệp điều hướng: ${targetLocation}`,
        currentStepNameEN: `Intervention navigate: ${targetLocation}`,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    setIsGoToLocationModalOpen(false);
    onToast?.(t('scheduler:toastSentToLocation', { location: targetLocation }));
  };

  const handleAddInspection = () => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const insertIndex = prev.currentStepIndex + 1;
      const newStep: ExecutionStepItem = {
        id: `step_injected_${Date.now()}`,
        order: insertIndex,
        type: 'INSPECTION',
        nameVI: `Kiểm tra chèn thêm: ${inspectionType} tại ${inspectionLocation}`,
        nameEN: `Injected Inspection: ${inspectionType} at ${inspectionLocation}`,
        endpointVI: inspectionLocation,
        endpointEN: inspectionLocation,
        status: 'pending',
        dwellSeconds: inspectionDuration,
        speedLimit: 0.35,
        injectedByOperator: true,
        detailVI: `Chèn vận hành: Dừng ${inspectionDuration}s • ${inspectionType}`,
        detailEN: `Operator injected: Dwell ${inspectionDuration}s • ${inspectionType}`
      };

      // Re-index subsequent steps
      const currentSteps = prev.steps || [];
      const updatedSteps: ExecutionStepItem[] = [];
      for (const s of currentSteps) {
        if (s.order < insertIndex) {
          updatedSteps.push(s);
        } else {
          updatedSteps.push({ ...s, order: s.order + 1 });
        }
      }
      updatedSteps.splice(insertIndex - 1, 0, newStep);

      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: `Thêm kiểm tra nhanh tại ${inspectionLocation}`,
        actionEN: `Added inspection step at ${inspectionLocation}`,
        stepOrder: insertIndex,
        resultVI: `Đã bổ sung ${inspectionType} (${inspectionDuration}s) vào phiên thực thi`,
        resultEN: `Inserted ${inspectionType} (${inspectionDuration}s) to execution`,
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'info'
      };

      return {
        ...prev,
        totalSteps: prev.totalSteps + 1,
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });

    setIsAddInspectionModalOpen(false);
    onToast?.(
      t('scheduler:inspectionStepAddedToCurrent')
    );
  };

  const handleReturnToDock = () => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: 'Yêu cầu Robot quay về Trạm Sạc',
        actionEN: 'Operator ordered Return to Dock',
        resultVI: 'Hủy lộ trình thường, di chuyển thẳng về trạm sạc',
        resultEN: 'Diverted to home charging dock',
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'warning'
      };
      return {
        ...prev,
        status: 'returning',
        currentStepNameVI: 'Quay về Trạm Sạc Tự Động',
        currentStepNameEN: 'Navigating to Auto-Docking Station',
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    onToast?.(t('scheduler:returningRobotToDock'));
  };

  const handleEmergencyStop = () => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const updatedSteps = (prev.steps || []).map(s => 
        s.order === prev.currentStepIndex ? { ...s, status: 'failed' as const } : s
      );
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: 'DỪNG KHẨN CẤP',
        actionEN: 'EMERGENCY STOP ACTIVATED',
        stepOrder: prev.currentStepIndex,
        resultVI: 'Ngắt nguồn động cơ tức thì • Phanh điện từ kích hoạt',
        resultEN: 'Motors de-energized • Electromagnetic brake engaged',
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: 'danger'
      };
      return {
        ...prev,
        status: 'failed',
        speedMps: 0.0,
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    setIsEmergencyStopModalOpen(false);
    onToast?.(
      t('scheduler:emergencyStopActivatedRobotMotors')
    );
  };

  // -------------------------------------------------------------------------
  // 5. CONDITIONAL / BRANCH OVERRIDE
  // -------------------------------------------------------------------------
  const handleRetrySensor = () => {
    setIsRetryingSensor(true);
    setTimeout(() => {
      setIsRetryingSensor(false);
      const ts = getTimestamp();
      onUpdateExecution(prev => {
        const newLog: OperatorActivityLogItem = {
          id: `act_${Date.now()}`,
          timestamp: ts,
          actionVI: 'Đo lại cảm biến khí gas & nhiệt độ',
          actionEN: 'Retried MQ-2 gas & temperature sensors',
          resultVI: 'Gas: 84 ppm • Nhiệt độ: 31.4°C (Bình thường)',
          resultEN: 'Gas: 84 ppm • Temp: 31.4°C (Normal)',
          operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
          badgeType: 'info'
        };
        return {
          ...prev,
          sensorData: {
            gasPpm: 84,
            tempCelsius: 31.4,
            condition: 'NORMAL',
            lastSampleTime: ts
          },
          activityLogs: [newLog, ...(prev.activityLogs || [])]
        };
      });
      onToast?.(t('scheduler:sensorDataRefreshed'));
    }, 800);
  };

  const handleBranchOverrideConfirm = (mode: 'safe' | 'alert') => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: `Thay đổi nhánh điều kiện: ${mode === 'safe' ? 'AN TOÀN' : 'CẢNH BÁO'}`,
        actionEN: `Branch override: ${mode === 'safe' ? 'SAFE' : 'ALERT'}`,
        stepOrder: 4,
        previousValue: prev.sensorData?.condition || 'NORMAL',
        newValue: mode === 'safe' ? 'NORMAL' : 'ALERT',
        resultVI: mode === 'safe' ? 'Bỏ qua kích hoạt còi báo động' : 'Kích hoạt quy trình ứng cứu cháy nổ',
        resultEN: mode === 'safe' ? 'Bypassed alarm siren' : 'Triggered emergency alert sequence',
        operatorId: isVI ? 'Người dùng (Bảo Khang)' : 'Operator (Bảo Khang)',
        badgeType: mode === 'safe' ? 'info' : 'danger'
      };
      return {
        ...prev,
        sensorData: {
          gasPpm: prev.sensorData?.gasPpm || 85,
          tempCelsius: prev.sensorData?.tempCelsius || 31.5,
          condition: mode === 'safe' ? 'NORMAL' : 'ALERT',
          lastSampleTime: ts
        },
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    setIsBranchOverrideModalOpen(null);
    onToast?.(t('scheduler:toastBranchOverridden', { mode: mode === 'safe' ? t('scheduler:safe') : t('scheduler:alertMode') }));
  };

  const isRunning = execution.status === 'running';
  const isPaused = execution.status === 'paused';
  const isCompleted = execution.status === 'completed';
  const isFailed = execution.status === 'failed';
  const isReturning = execution.status === 'returning';

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* =========================================================================
          1. HEADER: OPERATOR CONTROL BANNER & MISSION SUMMARY (REDESIGNED)
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0284C7] via-[#06B6D4] to-[#10B981]" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Left: Mission & Robot Info */}
          <div className="space-y-2.5">
            {/* Meta Tags Row */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase tracking-wider bg-sky-50 text-[#0284C7] border border-sky-200">
                {isVI ? 'ĐIỀU KHIỂN VẬN HÀNH' : 'OPERATOR CONTROL'}
              </span>

              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200 flex items-center space-x-1.5">
                <Bot className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>{execution.robotId || 'HSMIBot Alpha'}</span>
              </span>

              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-200 flex items-center space-x-1">
                <Clock className="w-3 h-3 text-slate-400" />
                <span>{isVI ? 'Bắt đầu:' : 'Started:'} <strong>{execution.startedAt || '22:03'}</strong></span>
              </span>
            </div>

            {/* Mission Title & Status */}
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                #{execution.missionId || '1024'} — {isVI ? (execution.titleVI || execution.missionId) : (execution.titleEN || execution.missionId)}
              </h1>

              {/* Status Badge */}
              <span
                className={`px-3 py-1 rounded-full text-xs font-mono font-bold border flex items-center space-x-1.5 shadow-2xs ${
                  isRunning
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    : isPaused
                    ? 'bg-amber-50 text-amber-700 border-amber-300'
                    : isReturning
                    ? 'bg-sky-50 text-sky-700 border-sky-300'
                    : isCompleted
                    ? 'bg-blue-50 text-blue-700 border-blue-300'
                    : 'bg-rose-50 text-rose-700 border-rose-300'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${isRunning ? 'animate-pulse text-emerald-600' : ''}`} />
                <span>
                  {isRunning
                    ? (isVI ? 'Đang thực thi' : 'Running')
                    : isPaused
                    ? (isVI ? 'Tạm dừng' : 'Paused')
                    : isReturning
                    ? (isVI ? 'Đang về trạm' : 'Returning to Dock')
                    : isCompleted
                    ? (isVI ? 'Hoàn thành' : 'Completed')
                    : (isVI ? 'Sự cố / Đã dừng' : 'Failed / Halted')}
                </span>
              </span>
            </div>

            {/* Source Workflow Chip */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-400">
                {isVI ? 'Quy trình gốc:' : 'Workflow Definition:'}
              </span>
              <button
                type="button"
                onClick={() => onNavigateToWorkflow?.(execution.workflowId, execution.workflowName)}
                className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-[#0284C7] rounded-lg border border-slate-200 font-bold text-xs transition cursor-pointer shadow-2xs"
                title={isVI ? 'Xem quy trình gốc trong danh mục' : 'Inspect definition untouched by overrides'}
              >
                <Layers className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>{execution.workflowName}</span>
              </button>
              <span className="text-[11px] text-slate-400 italic">
                {isVI ? '(Tùy chỉnh chỉ tác động lên lượt chạy này)' : '(Changes affect this execution only)'}
              </span>
            </div>
          </div>

          {/* Right: Modern Responsive 3-Card Metrics Panel */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full lg:w-auto shrink-0 pt-2 lg:pt-0">
            {/* 1. Progress Card */}
            <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-3.5 min-w-[135px] flex flex-col justify-between shadow-2xs">
              <div className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                {isVI ? 'TIẾN ĐỘ' : 'PROGRESS'}
              </div>
              <div className="mt-1">
                <div className="text-base font-black text-slate-900 font-mono flex items-baseline justify-between">
                  <span>{execution.currentStepIndex} / {execution.totalSteps}</span>
                  <span className="text-xs font-bold text-[#0284C7]">{execution.stepProgressPercent}%</span>
                </div>
                <div className="w-full bg-slate-200/90 h-1.5 rounded-full overflow-hidden mt-1.5">
                  <div 
                    className="bg-[#0284C7] h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, execution.stepProgressPercent))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* 2. Speed Card */}
            <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-3.5 min-w-[125px] flex flex-col justify-between shadow-2xs">
              <div className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                {isVI ? 'TỐC ĐỘ' : 'SPEED'}
              </div>
              <div className="mt-1">
                <div className="text-base font-black text-slate-900 font-mono flex items-center space-x-1.5">
                  <Gauge className="w-4 h-4 text-[#0284C7]" />
                  <span>{execution.speedMps} m/s</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 font-medium truncate">
                  {isVI ? 'Tự hành ổn định' : 'Autonomous'}
                </div>
              </div>
            </div>

            {/* 3. Remaining Time Card */}
            <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-3.5 min-w-[125px] flex flex-col justify-between shadow-2xs">
              <div className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                {isVI ? 'CÒN LẠI' : 'REMAINING'}
              </div>
              <div className="mt-1">
                <div className="text-base font-black text-slate-900 font-mono flex items-center space-x-1.5">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  <span>{Math.floor(execution.estRemainingSeconds / 60)}m {execution.estRemainingSeconds % 60}s</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 font-medium truncate">
                  {isVI ? 'Ước tính kết thúc' : 'Estimated ETA'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          2. CURRENT EXECUTION PIPELINE (STEPS LIST)
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider font-mono flex items-center space-x-2">
              <span>{t('scheduler:currentExecution')}</span>
            </h2>
            <p className="text-xs text-slate-500">
              {t('scheduler:executionStepsPipelineTheActive')}
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-[#0284C7]">
            {t('scheduler:currentStep')} {execution.currentStepIndex}/{execution.totalSteps}
          </span>
        </div>

        {/* Steps Grid / List */}
        <div className="space-y-2.5">
          {(execution.steps || []).map((st) => {
            const isCurrent = st.order === execution.currentStepIndex;
            const isCompletedStep = st.status === 'completed';
            const isFailedStep = st.status === 'failed';
            const isSkippedStep = st.status === 'skipped';
            const isRunningStep = st.status === 'running' || (isCurrent && isRunning);
            const isPausedStep = st.status === 'paused' || (isCurrent && isPaused);

            return (
              <div
                key={st.id || st.order}
                className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  isCurrent
                    ? 'bg-sky-50/60 border-[#0284C7] shadow-sm ring-2 ring-sky-200/60'
                    : isCompletedStep
                    ? 'bg-slate-50/70 border-slate-200 text-slate-600'
                    : 'bg-white border-slate-200'
                }`}
              >
                {/* Left Step Header */}
                <div className="flex items-start space-x-3">
                  <div
                    className={`w-8 h-8 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                      isCompletedStep
                        ? 'bg-emerald-100 text-emerald-700'
                        : isCurrent
                        ? 'bg-[#0284C7] text-white animate-pulse'
                        : isFailedStep
                        ? 'bg-rose-100 text-rose-700'
                        : isSkippedStep
                        ? 'bg-slate-200 text-slate-500'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {isCompletedStep ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : isFailedStep ? (
                      <XCircle className="w-4 h-4" />
                    ) : (
                      st.order
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-mono font-bold text-slate-400">
                        {t('scheduler:stepOrderNumber', { order: st.order })}
                      </span>
                      <span className="text-slate-300">•</span>
                      <h4 className="text-xs font-extrabold text-slate-900">
                        {lang === 'vi' ? st.nameVI : st.nameEN}
                      </h4>
                      {st.injectedByOperator && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-purple-100 text-purple-700 border border-purple-200">
                          {t('scheduler:operatorInjected')}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="flex items-center space-x-1 font-semibold text-slate-700">
                        <MapPin className="w-3 h-3 text-[#0284C7]" />
                        <span>{lang === 'vi' ? st.endpointVI : st.endpointEN}</span>
                      </span>
                      <span>•</span>
                      <span>{isVI ? translateStepType(st.type) : st.type}</span>
                      {st.scanMode && (
                        <>
                          <span>•</span>
                          <span>{st.scanMode}</span>
                        </>
                      )}
                      <span>•</span>
                      <span>{st.dwellSeconds}s</span>
                      <span>•</span>
                      <span>{st.speedLimit} m/s</span>
                    </div>

                    {/* Step details or sensor snapshot */}
                    {(st.detailVI || st.detailEN) && (
                      <p className="text-[11px] font-mono text-slate-600 bg-white/70 px-2 py-1 rounded border border-slate-200/60 max-w-2xl">
                        {lang === 'vi' ? st.detailVI : st.detailEN}
                      </p>
                    )}
                  </div>
                </div>

                {/* Right Status Badge */}
                <div className="flex items-center space-x-3 shrink-0 self-end md:self-center">
                  {st.timestamp && (
                    <span className="text-[11px] font-mono text-slate-400">
                      {st.timestamp}
                    </span>
                  )}
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold uppercase tracking-wider border ${
                      isCompletedStep
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : isRunningStep
                        ? 'bg-sky-100 text-[#0284C7] border-sky-300 animate-pulse'
                        : isPausedStep
                        ? 'bg-amber-50 text-amber-700 border-amber-300'
                        : isFailedStep
                        ? 'bg-rose-50 text-rose-700 border-rose-300'
                        : isSkippedStep
                        ? 'bg-slate-100 text-slate-500 border-slate-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {isVI
                      ? translateStatus(
                          isCompletedStep
                            ? 'completed'
                            : isRunningStep
                            ? 'running'
                            : isPausedStep
                            ? 'paused'
                            : isFailedStep
                            ? 'failed'
                            : isSkippedStep
                            ? 'skipped'
                            : 'pending'
                        )
                      : (isCompletedStep
                          ? 'COMPLETED'
                          : isRunningStep
                          ? 'RUNNING'
                          : isPausedStep
                          ? 'PAUSED'
                          : isFailedStep
                          ? 'FAILED'
                          : isSkippedStep
                          ? 'SKIPPED'
                          : 'PENDING')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* =========================================================================
          3 & 4. TWO-COLUMN LAYOUT: EXECUTION CONTROL & RUNTIME OVERRIDE
          ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (6 cols): EXECUTION CONTROL & STEP INTERVENTION */}
        <div className="lg:col-span-6 space-y-6">
          {/* SECTION: EXECUTION CONTROL */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div>
              <div className="text-[11px] font-mono uppercase font-black tracking-wider text-slate-400">
                {t('scheduler:executionControl')}
              </div>
              <h3 className="text-sm font-black text-slate-900">
                {t('scheduler:missionStateControls')}
              </h3>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {/* Pause */}
              <button
                type="button"
                id="btn-operator-pause"
                onClick={handlePause}
                disabled={!isRunning}
                className={`p-3 rounded-xl text-xs font-bold transition flex flex-col items-center justify-center space-y-1.5 border cursor-pointer ${
                  isRunning
                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300 shadow-2xs'
                    : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                }`}
              >
                <Pause className="w-4 h-4 fill-current" />
                <span>{t('scheduler:pause')}</span>
              </button>

              {/* Resume */}
              <button
                type="button"
                id="btn-operator-resume"
                onClick={handleResume}
                disabled={!isPaused}
                className={`p-3 rounded-xl text-xs font-bold transition flex flex-col items-center justify-center space-y-1.5 border cursor-pointer ${
                  isPaused
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 shadow-2xs'
                    : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{t('scheduler:resume')}</span>
              </button>

              {/* Retry Current Step */}
              <button
                type="button"
                id="btn-operator-retry-current"
                onClick={handleRetryCurrentStep}
                disabled={isCompleted}
                className={`p-3 rounded-xl text-xs font-bold transition flex flex-col items-center justify-center space-y-1.5 border cursor-pointer ${
                  !isCompleted
                    ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-2xs'
                    : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                }`}
              >
                <RotateCcw className="w-4 h-4 text-[#0284C7]" />
                <span>{t('scheduler:retryStep')}</span>
              </button>

              {/* Skip Current Step */}
              <button
                type="button"
                id="btn-operator-skip-current"
                onClick={handleSkipCurrentStep}
                disabled={isCompleted}
                className={`p-3 rounded-xl text-xs font-bold transition flex flex-col items-center justify-center space-y-1.5 border cursor-pointer ${
                  !isCompleted
                    ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-2xs'
                    : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                }`}
              >
                <SkipForward className="w-4 h-4 text-amber-600" />
                <span>{t('scheduler:skipStep')}</span>
              </button>

              {/* Restart Current Step */}
              <button
                type="button"
                id="btn-operator-restart-current"
                onClick={handleRestartCurrentStep}
                disabled={isCompleted}
                className={`p-3 rounded-xl text-xs font-bold transition flex flex-col items-center justify-center space-y-1.5 border cursor-pointer ${
                  !isCompleted
                    ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-2xs'
                    : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                }`}
              >
                <RefreshCw className="w-4 h-4 text-emerald-600" />
                <span>{t('scheduler:restartStep')}</span>
              </button>

              {/* Return to Dock */}
              <button
                type="button"
                id="btn-operator-dock"
                onClick={handleReturnToDock}
                disabled={isReturning || isCompleted}
                className={`p-3 rounded-xl text-xs font-bold transition flex flex-col items-center justify-center space-y-1.5 border cursor-pointer ${
                  !isReturning && !isCompleted
                    ? 'bg-sky-50 hover:bg-sky-100 text-[#0284C7] border-sky-300 shadow-2xs'
                    : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                }`}
              >
                <Anchor className="w-4 h-4" />
                <span>{t('scheduler:returnDock')}</span>
              </button>
            </div>
          </div>

          {/* SECTION: STEP INTERVENTION */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div>
              <div className="text-[11px] font-mono uppercase font-black tracking-wider text-slate-400">
                {t('scheduler:stepIntervention')}
              </div>
              <h3 className="text-sm font-black text-slate-900">
                {t('scheduler:directStepOutcomeInterventions')}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                id="btn-mark-step-complete"
                onClick={() => setIsMarkCompleteModalOpen(true)}
                disabled={isCompleted}
                className="px-4 py-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs flex items-center justify-center space-x-2 transition cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{t('scheduler:markStepComplete')}</span>
              </button>

              <button
                type="button"
                id="btn-mark-step-failed"
                onClick={() => setIsMarkFailedModalOpen(true)}
                disabled={isCompleted}
                className="px-4 py-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-bold text-xs flex items-center justify-center space-x-2 transition cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <XCircle className="w-4 h-4 text-rose-600" />
                <span>{t('scheduler:markStepFailed')}</span>
              </button>
            </div>
          </div>

          {/* SECTION: ROBOT INTERVENTION */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div>
              <div className="text-[11px] font-mono uppercase font-black tracking-wider text-slate-400">
                {t('scheduler:robotIntervention')}
              </div>
              <h3 className="text-sm font-black text-slate-900">
                {t('scheduler:dynamicWaypointInspectionInjections')}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                id="btn-operator-goto-location"
                onClick={() => setIsGoToLocationModalOpen(true)}
                className="px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 font-bold text-xs flex items-center justify-center space-x-2 transition cursor-pointer shadow-2xs"
              >
                <MapPin className="w-4 h-4 text-[#0284C7]" />
                <span>{t('scheduler:goToLocation')}</span>
              </button>

              <button
                type="button"
                id="btn-operator-add-inspection"
                onClick={() => setIsAddInspectionModalOpen(true)}
                className="px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 font-bold text-xs flex items-center justify-center space-x-2 transition cursor-pointer shadow-2xs"
              >
                <PlusCircle className="w-4 h-4 text-purple-600" />
                <span>{t('scheduler:addInspection')}</span>
              </button>
            </div>

            {/* DANGER ZONE: Emergency Stop */}
            <div className="mt-4 pt-4 border-t border-rose-200 bg-rose-50/50 p-4 rounded-xl border">
              <div className="flex items-center space-x-2 text-rose-800 font-black text-xs uppercase tracking-wider font-mono">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>{t('scheduler:dangerZone')}</span>
              </div>
              <p className="text-[11px] text-rose-700 mt-1 mb-3">
                {t('scheduler:emergencyStopImmediatelyCutsMotor')}
              </p>
              <button
                type="button"
                id="btn-operator-emergency-stop"
                onClick={() => setIsEmergencyStopModalOpen(true)}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider shadow-sm transition flex items-center justify-center space-x-2 cursor-pointer"
              >
                <Octagon className="w-4 h-4 fill-current text-white" />
                <span>{t('scheduler:emergencyStop')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column (6 cols): RUNTIME OVERRIDE & CONDITION BRANCH */}
        <div className="lg:col-span-6 space-y-6">
          {/* SECTION: RUNTIME OVERRIDE FORM */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-mono uppercase font-black tracking-wider text-slate-400">
                  {t('scheduler:runtimeOverride')}
                </div>
                <h3 className="text-sm font-black text-slate-900">
                  {t('scheduler:overrideRunningStepParameters')}
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-sky-50 text-[#0284C7] font-mono text-[10px] font-bold border border-sky-200">
                {isVI ? 'Bước' : 'Step'} {execution.currentStepIndex}
              </span>
            </div>

            <p className="text-xs text-slate-500">
              {t('scheduler:modifyLiveExecutionParametersWithout')}
            </p>

            {/* Override Controls Form */}
            <div className="space-y-3.5 pt-2">
              {/* Destination Override */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {t('scheduler:destination')}
                </label>
                <select
                  value={overrideDestination}
                  onChange={(e) => setOverrideDestination(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                >
                  <option value="Main Entrance Door">{t('scheduler:mainEntranceDoor')}</option>
                  <option value="Living Room">{t('scheduler:livingRoom')}</option>
                  <option value="Kitchen">{t('scheduler:kitchen')}</option>
                  <option value="Master Bedroom">{t('scheduler:masterBedroom')}</option>
                  <option value="Balcony">{t('scheduler:balcony')}</option>
                  <option value="Charging Station">{t('scheduler:chargingStation')}</option>
                </select>
              </div>

              {/* Scan Mode Override */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {t('scheduler:scanMode')}
                </label>
                <select
                  value={overrideScanMode}
                  onChange={(e) => setOverrideScanMode(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                >
                  <option value="360°">{isVI ? 'Quét toàn cảnh 360°' : '360° Full Sweep (Quét Toàn Cảnh)'}</option>
                  <option value="180°">{isVI ? 'Quét vòng cung phía trước 180°' : '180° Front Arc (Quét Vòng Cung Phía Trước)'}</option>
                  <option value="90°">{isVI ? 'Quét góc hẹp 90°' : '90° Narrow Sector (Quét Trực Diện Góc Hẹp)'}</option>
                  <option value="Targeted IR">{isVI ? 'Quét cảm biến nhiệt hồng ngoại' : 'Targeted Thermal IR (Quét Cảm Biến Hồng Ngoại FLIR)'}</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Dwell Time Override */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">
                    {t('scheduler:dwellTime')}
                  </label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={overrideDwellSeconds}
                      onChange={(e) => setOverrideDwellSeconds(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                    />
                    <span className="text-xs text-slate-500 font-mono">{isVI ? 'giây' : 'sec'}</span>
                  </div>
                </div>

                {/* Speed Limit Override */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">
                    {t('scheduler:maxSpeed')}
                  </label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="number"
                      step={0.05}
                      min={0.1}
                      max={1.0}
                      value={overrideSpeedLimit}
                      onChange={(e) => setOverrideSpeedLimit(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                    />
                    <span className="text-xs text-slate-500 font-mono">m/s</span>
                  </div>
                </div>
              </div>

              {/* Apply Override Button */}
              <button
                type="button"
                id="btn-apply-runtime-override"
                onClick={() => setIsOverrideModalOpen(true)}
                disabled={isCompleted}
                className="w-full mt-2 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold text-xs shadow-xs transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Sliders className="w-4 h-4" />
                <span>{t('scheduler:applyOverride')}</span>
              </button>
            </div>
          </div>

          {/* SECTION: CONDITIONAL / BRANCH OVERRIDE */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono uppercase font-black tracking-wider text-slate-400">
                  {t('scheduler:conditionBranchOverride')}
                </div>
                <h3 className="text-sm font-black text-slate-900">
                  {t('scheduler:liveSensorReadingsBranchOverride')}
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {isVI
                  ? ({ NORMAL: 'BÌNH THƯỜNG', ALERT: 'CẢNH BÁO', UNKNOWN: 'CHƯA RÕ' }[execution.sensorData?.condition || 'NORMAL'] || execution.sensorData?.condition)
                  : (execution.sensorData?.condition || 'NORMAL')}
              </span>
            </div>

            {/* Sensor Metrics Display */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="space-y-1">
                <div className="text-[11px] text-slate-500 flex items-center space-x-1">
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t('scheduler:gasMq2')}</span>
                </div>
                <div className="text-sm font-black font-mono text-slate-900">
                  {execution.sensorData?.gasPpm || 85} ppm <span className="text-[10px] text-emerald-600 font-normal">(&lt; 300 {isVI ? 'an toàn' : 'safe'})</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-slate-500 flex items-center space-x-1">
                  <Activity className="w-3.5 h-3.5 text-sky-500" />
                  <span>{t('scheduler:flirTemp')}</span>
                </div>
                <div className="text-sm font-black font-mono text-slate-900">
                  {execution.sensorData?.tempCelsius || 31.5}°C <span className="text-[10px] text-emerald-600 font-normal">(&lt; 50° {isVI ? 'an toàn' : 'safe'})</span>
                </div>
              </div>
            </div>

            {/* Branch Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                id="btn-retry-sensor"
                onClick={handleRetrySensor}
                disabled={isRetryingSensor}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#0284C7] ${isRetryingSensor ? 'animate-spin' : ''}`} />
                <span>{t('scheduler:retrySensor')}</span>
              </button>

              <button
                type="button"
                id="btn-override-branch-safe"
                onClick={() => setIsBranchOverrideModalOpen('safe')}
                className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              >
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t('scheduler:overrideSafe')}</span>
              </button>

              <button
                type="button"
                id="btn-override-branch-alert"
                onClick={() => setIsBranchOverrideModalOpen('alert')}
                className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                <span>{t('scheduler:overrideAlert')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          5. OPERATOR ACTIVITY AUDIT LOG
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono uppercase font-black tracking-wider text-slate-400">
              {t('scheduler:operatorActivity')}
            </div>
            <h3 className="text-sm font-black text-slate-900">
              {t('scheduler:realtimeInterventionOverrideAuditTrail')}
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {execution.activityLogs?.length || 0} {t('scheduler:eventsRecorded')}
          </span>
        </div>

        {/* Logs Table / Feed */}
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {(execution.activityLogs || []).map((log) => (
            <div
              key={log.id}
              className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="flex items-start space-x-2.5">
                <span className="font-mono text-[11px] text-slate-400 font-bold shrink-0 pt-0.5">
                  {log.timestamp}
                </span>
                <span className="text-slate-300 hidden sm:inline">•</span>
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-800">
                    {lang === 'vi' ? log.actionVI : log.actionEN}
                  </div>
                  {(log.previousValue || log.newValue) && (
                    <div className="text-[11px] font-mono text-slate-500">
                      <span className="line-through text-slate-400">{log.previousValue}</span>
                      {' → '}
                      <span className="text-[#0284C7] font-semibold">{log.newValue}</span>
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    {lang === 'vi' ? log.resultVI : log.resultEN}
                  </div>
                </div>
              </div>

              <div className="shrink-0 flex items-center space-x-2 self-end sm:self-center">
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200/70 text-slate-700">
                  {log.operatorId}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* =========================================================================
          MODALS & CONFIRMATION DIALOGS
          ========================================================================= */}

      {/* 1. Runtime Override Confirmation Modal */}
      {isOverrideModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center space-x-3 text-slate-900">
              <div className="w-9 h-9 rounded-xl bg-sky-100 text-[#0284C7] flex items-center justify-center">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black">
                  {t('scheduler:applyRuntimeOverrideTitle', { missionId: execution.missionId })}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {isVI ? 'Bước' : 'Step'} {execution.currentStepIndex} • {isVI ? currentStep?.nameVI : currentStep?.nameEN}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
              {t('scheduler:theseChangesAffectTheCurrent')}
            </p>

            <div className="text-xs space-y-1.5 font-mono bg-sky-50/50 p-3 rounded-xl border border-sky-100">
              <div>{t('scheduler:scanMode')}: <strong>{overrideScanMode}</strong></div>
              <div>{t('scheduler:dwellTime')}: <strong>{overrideDwellSeconds}{isVI ? ' giây' : 's'}</strong></div>
              <div>{t('scheduler:maxSpeed')}: <strong>{overrideSpeedLimit} m/s</strong></div>
              <div>{t('scheduler:destination')}: <strong>{overrideDestination}</strong></div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsOverrideModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {t('scheduler:cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmOverride}
                className="px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {t('scheduler:confirmOverride')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Mark Step Complete Modal */}
      {isMarkCompleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center space-x-3 text-emerald-800">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black">
                  {t('scheduler:markStepComplete_1')}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {t('scheduler:step')} {execution.currentStepIndex}: {isVI ? currentStep?.nameVI : currentStep?.nameEN}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600">
              {t('scheduler:areYouSureYouWant')}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsMarkCompleteModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {t('scheduler:cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmMarkComplete}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {t('scheduler:confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Mark Step Failed Modal */}
      {isMarkFailedModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center space-x-3 text-rose-800">
              <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                <XCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black">
                  {t('scheduler:markStepFailed_1')}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {t('scheduler:step')} {execution.currentStepIndex}: {isVI ? currentStep?.nameVI : currentStep?.nameEN}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600">
              {t('scheduler:areYouSureYouWant_1')}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsMarkFailedModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {t('scheduler:cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmMarkFailed}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {t('scheduler:confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Go To Location Modal */}
      {isGoToLocationModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center space-x-3 text-slate-900">
              <div className="w-9 h-9 rounded-xl bg-sky-100 text-[#0284C7] flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black">
                  {t('scheduler:goToLocation_1')}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {t('scheduler:operatorWaypointIntervention')}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">
                {t('scheduler:selectDestination')}
              </label>
              <select
                value={targetLocation}
                onChange={(e) => setTargetLocation(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-[#0284C7]"
              >
                <option value="Main Entrance Door">{isVI ? 'Cửa Chính (8.2m • Sẵn sàng)' : 'Main Entrance Door (8.2m • Ready)'}</option>
                <option value="Living Room">{isVI ? 'Phòng Khách (3.5m • Trống)' : 'Living Room (3.5m • Clear)'}</option>
                <option value="Kitchen">{isVI ? 'Khu Bếp (12.0m • Trống)' : 'Kitchen (12.0m • Clear)'}</option>
                <option value="Balcony">{isVI ? 'Ban Công (15.4m • Sẵn sàng)' : 'Balcony (15.4m • Ready)'}</option>
                <option value="Auto-Docking Station">{isVI ? 'Trạm Sạc (18.2m)' : 'Auto-Docking Station (18.2m)'}</option>
              </select>
            </div>

            <p className="text-[11px] text-slate-500 italic">
              {t('scheduler:thisIsAnOperatorIntervention')}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsGoToLocationModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {t('scheduler:cancel')}
              </button>
              <button
                type="button"
                onClick={handleSendRobotToLocation}
                className="px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {t('scheduler:sendRobot')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Add Inspection Modal */}
      {isAddInspectionModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center space-x-3 text-purple-900">
              <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                <PlusCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black">
                  {t('scheduler:addInspection_1')}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {t('scheduler:injectTaskIntoCurrentExecution')}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {t('scheduler:selectLocation')}
                </label>
                <select
                  value={inspectionLocation}
                  onChange={(e) => setInspectionLocation(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none"
                >
                  <option value="Living Room">Phòng Khách</option>
                  <option value="Kitchen">Khu Bếp</option>
                  <option value="Balcony">Ban Công</option>
                  <option value="Main Entrance Door">Cửa Chính</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {t('scheduler:inspectionType')}
                </label>
                <select
                  value={inspectionType}
                  onChange={(e) => setInspectionType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none"
                >
                  <option value="Camera 360° Scan">{isVI ? 'Quét camera 360°' : 'Camera 360° Optical Scan'}</option>
                  <option value="FLIR Thermal Check">{isVI ? 'Kiểm tra nhiệt độ bất thường' : 'FLIR Thermal Hazard Check'}</option>
                  <option value="Gas MQ-2 Sampling">{isVI ? 'Đo nồng độ khí gas' : 'MQ-2 Gas Air Quality Sampling'}</option>
                  <option value="FaceNet Verification">{isVI ? 'Nhận diện thành viên gia đình' : 'FaceNet Homeowner Verification'}</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {t('scheduler:duration_1')}
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="number"
                    min={5}
                    max={60}
                    value={inspectionDuration}
                    onChange={(e) => setInspectionDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900"
                  />
                  <span className="text-xs text-slate-500 font-mono">sec</span>
                </div>
              </div>
            </div>

            <p className="text-[10px] text-slate-400 italic">
              {t('scheduler:runtimeInterventionCapabilityInsertedDirectly')}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddInspectionModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {t('scheduler:cancel')}
              </button>
              <button
                type="button"
                onClick={handleAddInspection}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {t('scheduler:addToCurrentExecution')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Emergency Stop Confirmation Modal */}
      {isEmergencyStopModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border-2 border-rose-600 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center space-x-3 text-rose-700">
              <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center">
                <Octagon className="w-6 h-6 fill-current text-rose-600" />
              </div>
              <div>
                <h4 className="text-sm font-black uppercase">
                  {t('scheduler:confirmEmergencyStop')}
                </h4>
                <p className="text-[11px] text-rose-600 font-mono font-bold">
                  Robot: {execution.robotId}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-700 bg-rose-50 p-3 rounded-xl border border-rose-200 leading-relaxed">
              {t('scheduler:thisWillImmediatelyDeenergizeAll')}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEmergencyStopModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {t('scheduler:cancel')}
              </button>
              <button
                type="button"
                onClick={handleEmergencyStop}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider shadow-sm transition cursor-pointer"
              >
                {t('scheduler:haltRobotNow')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Branch Override Confirmation Dialog */}
      {isBranchOverrideModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center space-x-3 text-slate-900">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isBranchOverrideModalOpen === 'safe' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
              }`}>
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black">
                  {t('scheduler:overrideBranchConditionTitle', { mode: isBranchOverrideModalOpen === 'safe' ? t('scheduler:safe') : t('scheduler:alertMode') })}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {isVI ? `Phiên chạy ${execution.missionId} • Bước 4` : `Execution ${execution.missionId} • Step 4`}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600">
              {t('scheduler:thisActionOverridesTheEvaluated')}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBranchOverrideModalOpen(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {t('scheduler:cancel')}
              </button>
              <button
                type="button"
                onClick={() => handleBranchOverrideConfirm(isBranchOverrideModalOpen)}
                className={`px-4 py-2 rounded-xl text-white font-bold text-xs shadow-xs transition cursor-pointer ${
                  isBranchOverrideModalOpen === 'safe' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {t('scheduler:confirmOverride')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
