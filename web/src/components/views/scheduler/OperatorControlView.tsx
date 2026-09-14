import React, { useState } from 'react';
import { 
  ExecutionState, 
  ExecutionStepItem, 
  RuntimeOverrideItem, 
  OperatorInterventionItem, 
  OperatorActivityLogItem 
} from './types';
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
  Sparkles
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
        operatorId: 'Operator (Bảo Khang)',
        badgeType: 'warning'
      };
      return {
        ...prev,
        status: 'paused',
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    onToast?.(lang === 'vi' ? 'Đã tạm dừng phiên thực thi.' : 'Execution paused.');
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
        operatorId: 'Operator (Bảo Khang)',
        badgeType: 'info'
      };
      return {
        ...prev,
        status: 'running',
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    onToast?.(lang === 'vi' ? 'Đã tiếp tục phiên thực thi.' : 'Execution resumed.');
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
        operatorId: 'Operator (Bảo Khang)',
        badgeType: 'info'
      };
      return {
        ...prev,
        status: 'running',
        steps: updatedSteps,
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    onToast?.(lang === 'vi' ? `Đã thực hiện lại Bước ${execution.currentStepIndex}.` : `Retried Step ${execution.currentStepIndex}.`);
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
        operatorId: 'Operator (Bảo Khang)',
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
    onToast?.(lang === 'vi' ? `Đã bỏ qua Bước ${execution.currentStepIndex}.` : `Skipped Step ${execution.currentStepIndex}.`);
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
        operatorId: 'Operator (Bảo Khang)',
        badgeType: 'info'
      };
      return {
        ...prev,
        status: 'running',
        activityLogs: [newLog, ...(prev.activityLogs || [])]
      };
    });
    onToast?.(lang === 'vi' ? `Đã khởi động lại Bước ${execution.currentStepIndex}.` : `Restarted Step ${execution.currentStepIndex}.`);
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
        operatorId: 'Operator (Bảo Khang)',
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
        resultVI: 'Đã gửi tham số ghi đè trực tiếp tới ROS2',
        resultEN: 'Streamed parameters directly to ROS2 node',
        operatorId: 'Operator (Bảo Khang)',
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
    onToast?.(lang === 'vi' ? 'Runtime override applied. Không thay đổi Workflow gốc.' : 'Runtime override applied. Workflow definition untouched.');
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
        operatorId: 'Operator (Bảo Khang)',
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
    onToast?.(lang === 'vi' ? 'Đã đánh dấu bước hoàn thành.' : 'Step marked as complete.');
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
        operatorId: 'Operator (Bảo Khang)',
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
    onToast?.(lang === 'vi' ? 'Đã đánh dấu bước thất bại.' : 'Step marked as failed.');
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
        operatorId: 'Operator (Bảo Khang)',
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
    onToast?.(
      lang === 'vi'
        ? `Đã phát lệnh di chuyển tới ${targetLocation} (Can thiệp tức thì).`
        : `Sent robot to ${targetLocation} (Immediate intervention).`
    );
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
        operatorId: 'Operator (Bảo Khang)',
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
      lang === 'vi'
        ? 'Đã chèn thêm bước kiểm tra vào phiên thực thi hiện tại.'
        : 'Inspection step added to current execution pipeline.'
    );
  };

  const handleReturnToDock = () => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: 'Yêu cầu Robot quay về Trạm Sạc (Docking)',
        actionEN: 'Operator ordered Return to Dock',
        resultVI: 'Hủy lộ trình thường, di chuyển thẳng về dock sạc',
        resultEN: 'Diverted to home charging dock',
        operatorId: 'Operator (Bảo Khang)',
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
    onToast?.(lang === 'vi' ? 'Đang điều hướng robot về trạm sạc.' : 'Returning robot to dock.');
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
        actionVI: 'DỪNG KHẨN CẤP (EMERGENCY STOP)',
        actionEN: 'EMERGENCY STOP ACTIVATED',
        stepOrder: prev.currentStepIndex,
        resultVI: 'Ngắt nguồn động cơ tức thì • Phanh điện từ kích hoạt',
        resultEN: 'Motors de-energized • Electromagnetic brake engaged',
        operatorId: 'Operator (Bảo Khang)',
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
      lang === 'vi' 
        ? 'DỪNG KHẨN CẤP ĐÃ ĐƯỢC KÍCH HOẠT! Robot đã ngắt động cơ.' 
        : 'EMERGENCY STOP ACTIVATED! Robot motors halted.'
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
          actionVI: 'Lấy mẫu lại cảm biến khí gas MQ-2 & nhiệt độ',
          actionEN: 'Retried MQ-2 gas & temperature sensors',
          resultVI: 'Gas: 84 ppm • Nhiệt độ: 31.4°C (Bình thường)',
          resultEN: 'Gas: 84 ppm • Temp: 31.4°C (Normal)',
          operatorId: 'Operator (Bảo Khang)',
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
      onToast?.(lang === 'vi' ? 'Đã cập nhật dữ liệu cảm biến mới.' : 'Sensor data refreshed.');
    }, 800);
  };

  const handleBranchOverrideConfirm = (mode: 'safe' | 'alert') => {
    const ts = getTimestamp();
    onUpdateExecution(prev => {
      const newLog: OperatorActivityLogItem = {
        id: `act_${Date.now()}`,
        timestamp: ts,
        actionVI: `Ghi đè rẽ nhánh điều kiện: ${mode === 'safe' ? 'AN TOÀN (SAFE)' : 'CẢNH BÁO (ALERT)'}`,
        actionEN: `Branch override: ${mode === 'safe' ? 'SAFE' : 'ALERT'}`,
        stepOrder: 4,
        previousValue: prev.sensorData?.condition || 'NORMAL',
        newValue: mode === 'safe' ? 'NORMAL' : 'ALERT',
        resultVI: mode === 'safe' ? 'Bỏ qua kích hoạt còi báo động' : 'Kích hoạt kịch bản ứng cứu cháy nổ',
        resultEN: mode === 'safe' ? 'Bypassed alarm siren' : 'Triggered emergency alert sequence',
        operatorId: 'Operator (Bảo Khang)',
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
    onToast?.(
      lang === 'vi'
        ? `Đã ghi đè điều kiện rẽ nhánh thành ${mode === 'safe' ? 'AN TOÀN' : 'CẢNH BÁO'}.`
        : `Branch condition overridden to ${mode === 'safe' ? 'SAFE' : 'ALERT'}.`
    );
  };

  const isRunning = execution.status === 'running';
  const isPaused = execution.status === 'paused';
  const isCompleted = execution.status === 'completed';
  const isFailed = execution.status === 'failed';
  const isReturning = execution.status === 'returning';

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* =========================================================================
          TOP BREADCRUMB & BACK BUTTON
          ========================================================================= */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            id="btn-back-to-schedules"
            onClick={onBackToSchedules}
            className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs shadow-2xs transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Quay lại Lịch tuần tra' : 'Back to Active Schedules'}</span>
          </button>
          <span className="text-slate-300">/</span>
          <div className="flex items-center space-x-2">
            <span className="px-2 py-0.5 rounded-md bg-sky-100 text-[#0284C7] font-mono font-black text-xs">
              {execution.missionId}
            </span>
            <span className="text-xs font-bold text-slate-800">
              {lang === 'vi' ? execution.titleVI : execution.titleEN}
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          <span className="text-xs text-slate-500 font-mono">
            {lang === 'vi' ? 'Robot điều phối:' : 'Dispatched AMR:'}
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 text-xs font-mono font-bold flex items-center space-x-1.5">
            <Activity className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>{execution.robotId}</span>
          </span>
        </div>
      </div>

      {/* =========================================================================
          1. HEADER: OPERATOR CONTROL BANNER & MISSION SUMMARY
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0284C7] via-[#06B6D4] to-[#10B981]" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left info */}
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase tracking-wider bg-sky-50 text-[#0284C7] border border-sky-200">
                {lang === 'vi' ? 'BẢNG ĐIỀU KHIỂN VẬN HÀNH THỜI GIAN THỰC' : 'OPERATOR CONTROL'}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs font-mono text-slate-500">
                {lang === 'vi' ? 'Khởi chạy lúc:' : 'Started:'} <strong className="text-slate-800">{execution.startedAt || '22:03'}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                {execution.missionId} — {lang === 'vi' ? execution.titleVI : execution.titleEN}
              </h1>

              {/* Status Badge */}
              <span
                className={`px-3 py-1 rounded-full text-xs font-mono font-bold border flex items-center space-x-1.5 ${
                  isRunning
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : isPaused
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : isReturning
                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : isCompleted
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${isRunning ? 'animate-pulse' : ''}`} />
                <span>
                  {isRunning
                    ? lang === 'vi' ? 'ĐANG CHẠY' : 'RUNNING'
                    : isPaused
                    ? lang === 'vi' ? 'TẠM DỪNG' : 'PAUSED'
                    : isReturning
                    ? lang === 'vi' ? 'VỀ TRẠM SẠC' : 'RETURNING'
                    : isCompleted
                    ? lang === 'vi' ? 'HOÀN TẤT' : 'COMPLETED'
                    : lang === 'vi' ? 'LỖI / DỪNG' : 'FAILED / HALTED'}
                </span>
              </span>
            </div>

            {/* Source Workflow Chip */}
            <div className="flex items-center space-x-2 text-xs">
              <span className="text-slate-400 text-[11px]">
                {lang === 'vi' ? 'Định nghĩa kịch bản:' : 'Workflow Definition:'}
              </span>
              <button
                type="button"
                onClick={() => onNavigateToWorkflow?.(execution.workflowId, execution.workflowName)}
                className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 font-bold text-[11px] transition cursor-pointer"
                title={lang === 'vi' ? 'Xem định nghĩa gốc (Không chỉnh sửa khi override)' : 'Inspect definition (Untouched by overrides)'}
              >
                <Layers className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>{execution.workflowName}</span>
              </button>
              <span className="text-slate-400 text-[11px] italic">
                {lang === 'vi' ? '(Mọi can thiệp chỉ ảnh hưởng phiên thực thi này)' : '(Changes affect this execution only)'}
              </span>
            </div>
          </div>

          {/* Right Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div>
              <div className="text-[10px] font-mono text-slate-400 uppercase font-bold">
                {lang === 'vi' ? 'Tiến trình' : 'Progress'}
              </div>
              <div className="text-sm font-black text-slate-900 font-mono">
                {execution.currentStepIndex} / {execution.totalSteps} — {execution.stepProgressPercent}%
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-slate-400 uppercase font-bold">
                {lang === 'vi' ? 'Pin robot' : 'Battery'}
              </div>
              <div className="text-sm font-black text-emerald-600 font-mono flex items-center space-x-1">
                <BatteryCharging className="w-3.5 h-3.5" />
                <span>{execution.batteryPercent}%</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-slate-400 uppercase font-bold">
                {lang === 'vi' ? 'Tốc độ' : 'Speed'}
              </div>
              <div className="text-sm font-black text-slate-900 font-mono flex items-center space-x-1">
                <Gauge className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>{execution.speedMps} m/s</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-slate-400 uppercase font-bold">
                {lang === 'vi' ? 'Dự kiến còn' : 'Remaining'}
              </div>
              <div className="text-sm font-black text-slate-900 font-mono">
                {Math.floor(execution.estRemainingSeconds / 60)}m {execution.estRemainingSeconds % 60}s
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
              <span>{lang === 'vi' ? 'TIẾN TRÌNH THỰC THI HIỆN TẠI' : 'CURRENT EXECUTION'}</span>
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'vi' 
                ? 'Lộ trình các bước trong phiên thực thi. Bước đang chạy được làm nổi bật.' 
                : 'Execution steps pipeline. The active step is prominently highlighted.'}
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-[#0284C7]">
            {lang === 'vi' ? 'Bước hiện tại:' : 'Current Step:'} {execution.currentStepIndex}/{execution.totalSteps}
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
                        {lang === 'vi' ? `Bước ${st.order}` : `Step ${st.order}`}
                      </span>
                      <span className="text-slate-300">•</span>
                      <h4 className="text-xs font-extrabold text-slate-900">
                        {lang === 'vi' ? st.nameVI : st.nameEN}
                      </h4>
                      {st.injectedByOperator && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-purple-100 text-purple-700 border border-purple-200">
                          {lang === 'vi' ? 'Can thiệp thêm' : 'Operator Injected'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="flex items-center space-x-1 font-semibold text-slate-700">
                        <MapPin className="w-3 h-3 text-[#0284C7]" />
                        <span>{lang === 'vi' ? st.endpointVI : st.endpointEN}</span>
                      </span>
                      <span>•</span>
                      <span>{st.type}</span>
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
                    {isCompletedStep
                      ? 'COMPLETED'
                      : isRunningStep
                      ? 'RUNNING'
                      : isPausedStep
                      ? 'PAUSED'
                      : isFailedStep
                      ? 'FAILED'
                      : isSkippedStep
                      ? 'SKIPPED'
                      : 'PENDING'}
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
                {lang === 'vi' ? 'ĐIỀU KHIỂN PHIÊN' : 'EXECUTION CONTROL'}
              </div>
              <h3 className="text-sm font-black text-slate-900">
                {lang === 'vi' ? 'Thao tác trạng thái phiên thực thi' : 'Mission State Controls'}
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
                <span>{lang === 'vi' ? 'Tạm Dừng' : 'Pause'}</span>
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
                <span>{lang === 'vi' ? 'Tiếp Tục' : 'Resume'}</span>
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
                <span>{lang === 'vi' ? 'Thử Lại Bước' : 'Retry Step'}</span>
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
                <span>{lang === 'vi' ? 'Bỏ Qua Bước' : 'Skip Step'}</span>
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
                <span>{lang === 'vi' ? 'Khởi Động Lại Bước' : 'Restart Step'}</span>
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
                <span>{lang === 'vi' ? 'Về Dock Sạc' : 'Return Dock'}</span>
              </button>
            </div>
          </div>

          {/* SECTION: STEP INTERVENTION */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div>
              <div className="text-[11px] font-mono uppercase font-black tracking-wider text-slate-400">
                {lang === 'vi' ? 'CAN THIỆP BƯỚC THỰC THI' : 'STEP INTERVENTION'}
              </div>
              <h3 className="text-sm font-black text-slate-900">
                {lang === 'vi' ? 'Can thiệp trực tiếp vào kết quả bước' : 'Direct Step Outcome Interventions'}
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
                <span>{lang === 'vi' ? 'Đánh dấu bước: HOÀN THÀNH' : 'Mark Step Complete'}</span>
              </button>

              <button
                type="button"
                id="btn-mark-step-failed"
                onClick={() => setIsMarkFailedModalOpen(true)}
                disabled={isCompleted}
                className="px-4 py-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-bold text-xs flex items-center justify-center space-x-2 transition cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <XCircle className="w-4 h-4 text-rose-600" />
                <span>{lang === 'vi' ? 'Đánh dấu bước: THẤT BÀI' : 'Mark Step Failed'}</span>
              </button>
            </div>
          </div>

          {/* SECTION: ROBOT INTERVENTION */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div>
              <div className="text-[11px] font-mono uppercase font-black tracking-wider text-slate-400">
                {lang === 'vi' ? 'CAN THIỆP ROBOT' : 'ROBOT INTERVENTION'}
              </div>
              <h3 className="text-sm font-black text-slate-900">
                {lang === 'vi' ? 'Điều hướng mục tiêu và chèn bước nhiệm vụ' : 'Dynamic Waypoint & Inspection Injections'}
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
                <span>{lang === 'vi' ? 'Điều Xe Tới Vị Trí' : 'Go To Location'}</span>
              </button>

              <button
                type="button"
                id="btn-operator-add-inspection"
                onClick={() => setIsAddInspectionModalOpen(true)}
                className="px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 font-bold text-xs flex items-center justify-center space-x-2 transition cursor-pointer shadow-2xs"
              >
                <PlusCircle className="w-4 h-4 text-purple-600" />
                <span>{lang === 'vi' ? 'Chèn Thêm Kiểm Tra' : 'Add Inspection'}</span>
              </button>
            </div>

            {/* DANGER ZONE: Emergency Stop */}
            <div className="mt-4 pt-4 border-t border-rose-200 bg-rose-50/50 p-4 rounded-xl border">
              <div className="flex items-center space-x-2 text-rose-800 font-black text-xs uppercase tracking-wider font-mono">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>{lang === 'vi' ? 'KHU VỰC NGUY HIỂM (DANGER ZONE)' : 'DANGER ZONE'}</span>
              </div>
              <p className="text-[11px] text-rose-700 mt-1 mb-3">
                {lang === 'vi'
                  ? 'Dừng khẩn cấp ngắt toàn bộ động cơ lái và khóa bánh tức thì. Phải có xác nhận người vận hành.'
                  : 'Emergency Stop immediately cuts motor torque and engages physical brakes.'}
              </p>
              <button
                type="button"
                id="btn-operator-emergency-stop"
                onClick={() => setIsEmergencyStopModalOpen(true)}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider shadow-sm transition flex items-center justify-center space-x-2 cursor-pointer"
              >
                <Octagon className="w-4 h-4 fill-current text-white" />
                <span>{lang === 'vi' ? 'DỪNG KHẨN CẤP ROBOT (EMERGENCY STOP)' : 'EMERGENCY STOP'}</span>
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
                  {lang === 'vi' ? 'THAY ĐỔI THỜI GIAN THỰC' : 'RUNTIME OVERRIDE'}
                </div>
                <h3 className="text-sm font-black text-slate-900">
                  {lang === 'vi' ? 'Điều chỉnh tham số bước đang chạy' : 'Override Running Step Parameters'}
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-sky-50 text-[#0284C7] font-mono text-[10px] font-bold border border-sky-200">
                Step {execution.currentStepIndex}
              </span>
            </div>

            <p className="text-xs text-slate-500">
              {lang === 'vi'
                ? 'Cho phép can thiệp thông số bước hiện tại của Robot ROS2. Không thay đổi định nghĩa Workflow gốc.'
                : 'Modify live execution parameters without altering the original Workflow Definition.'}
            </p>

            {/* Override Controls Form */}
            <div className="space-y-3.5 pt-2">
              {/* Destination Override */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {lang === 'vi' ? 'Điểm đến (Destination)' : 'Destination'}
                </label>
                <select
                  value={overrideDestination}
                  onChange={(e) => setOverrideDestination(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                >
                  <option value="Main Entrance Door">{lang === 'vi' ? 'Cửa Chính' : 'Main Entrance Door'}</option>
                  <option value="Living Room">{lang === 'vi' ? 'Phòng Khách' : 'Living Room'}</option>
                  <option value="Kitchen">{lang === 'vi' ? 'Khu Bếp' : 'Kitchen'}</option>
                  <option value="Master Bedroom">{lang === 'vi' ? 'Phòng Ngủ Gia Chủ' : 'Master Bedroom'}</option>
                  <option value="Balcony">{lang === 'vi' ? 'Ban Công' : 'Balcony'}</option>
                  <option value="Charging Station">{lang === 'vi' ? 'Trạm Sạc Tự Động' : 'Charging Station'}</option>
                </select>
              </div>

              {/* Scan Mode Override */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {lang === 'vi' ? 'Chế độ quét (Scan Mode)' : 'Scan Mode'}
                </label>
                <select
                  value={overrideScanMode}
                  onChange={(e) => setOverrideScanMode(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                >
                  <option value="360°">360° Full Sweep (Quét Toàn Cảnh)</option>
                  <option value="180°">180° Front Arc (Quét Vòng Cung Phía Trước)</option>
                  <option value="90°">90° Narrow Sector (Quét Trực Diện Góc Hẹp)</option>
                  <option value="Targeted IR">Targeted Thermal IR (Quét Cảm Biến Hồng Ngoại FLIR)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Dwell Time Override */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">
                    {lang === 'vi' ? 'Thời gian dừng (Dwell)' : 'Dwell Time'}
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
                    <span className="text-xs text-slate-500 font-mono">sec</span>
                  </div>
                </div>

                {/* Speed Limit Override */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">
                    {lang === 'vi' ? 'Tốc độ tối đa' : 'Max Speed'}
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
                <span>{lang === 'vi' ? 'Áp Dụng Thay Đổi Thời Gian Thực' : 'Apply Override'}</span>
              </button>
            </div>
          </div>

          {/* SECTION: CONDITIONAL / BRANCH OVERRIDE */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono uppercase font-black tracking-wider text-slate-400">
                  {lang === 'vi' ? 'ĐIỀU KIỆN & RẼ NHÁNH SỰ KIỆN' : 'CONDITION / BRANCH OVERRIDE'}
                </div>
                <h3 className="text-sm font-black text-slate-900">
                  {lang === 'vi' ? 'Cảm biến nồng độ gas & nhiệt độ' : 'Live Sensor Readings & Branch Override'}
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {execution.sensorData?.condition || 'NORMAL'}
              </span>
            </div>

            {/* Sensor Metrics Display */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="space-y-1">
                <div className="text-[11px] text-slate-500 flex items-center space-x-1">
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  <span>{lang === 'vi' ? 'Nồng độ gas (MQ-2):' : 'Gas (MQ-2):'}</span>
                </div>
                <div className="text-sm font-black font-mono text-slate-900">
                  {execution.sensorData?.gasPpm || 85} ppm <span className="text-[10px] text-emerald-600 font-normal">(&lt; 300 safe)</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-slate-500 flex items-center space-x-1">
                  <Activity className="w-3.5 h-3.5 text-sky-500" />
                  <span>{lang === 'vi' ? 'Nhiệt độ FLIR:' : 'FLIR Temp:'}</span>
                </div>
                <div className="text-sm font-black font-mono text-slate-900">
                  {execution.sensorData?.tempCelsius || 31.5}°C <span className="text-[10px] text-emerald-600 font-normal">(&lt; 50° safe)</span>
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
                <span>{lang === 'vi' ? 'Đo lại cảm biến' : 'Retry Sensor'}</span>
              </button>

              <button
                type="button"
                id="btn-override-branch-safe"
                onClick={() => setIsBranchOverrideModalOpen('safe')}
                className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              >
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>{lang === 'vi' ? 'Ghi đè → An Toàn' : 'Override → Safe'}</span>
              </button>

              <button
                type="button"
                id="btn-override-branch-alert"
                onClick={() => setIsBranchOverrideModalOpen('alert')}
                className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                <span>{lang === 'vi' ? 'Ghi đè → Báo Động' : 'Override → Alert'}</span>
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
              {lang === 'vi' ? 'NHẬT KÝ VẬN HÀNH' : 'OPERATOR ACTIVITY'}
            </div>
            <h3 className="text-sm font-black text-slate-900">
              {lang === 'vi' ? 'Lịch sử can thiệp và biến đổi tham số thời gian thực' : 'Real-time Intervention & Override Audit Trail'}
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {execution.activityLogs?.length || 0} {lang === 'vi' ? 'sự kiện' : 'events recorded'}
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
                  {lang === 'vi' 
                    ? `Áp dụng thay đổi cho Phiên ${execution.missionId}?` 
                    : `Apply runtime override to Execution ${execution.missionId}?`}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Step {execution.currentStepIndex} • {currentStep?.nameEN}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
              {lang === 'vi'
                ? 'Các thay đổi này chỉ áp dụng cho phiên thực thi hiện tại và TUYỆT ĐỐI KHÔNG làm thay đổi định nghĩa Kịch bản (Workflow Definition).'
                : 'These changes affect the current execution only and will not modify the Workflow Definition.'}
            </p>

            <div className="text-xs space-y-1.5 font-mono bg-sky-50/50 p-3 rounded-xl border border-sky-100">
              <div>Scan Mode: <strong>{overrideScanMode}</strong></div>
              <div>Dwell Time: <strong>{overrideDwellSeconds}s</strong></div>
              <div>Max Speed: <strong>{overrideSpeedLimit} m/s</strong></div>
              <div>Destination: <strong>{overrideDestination}</strong></div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsOverrideModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmOverride}
                className="px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Xác Nhận Thay Đổi' : 'Confirm Override'}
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
                  {lang === 'vi' ? 'Xác nhận hoàn thành bước thủ công?' : 'Mark Step Complete?'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {lang === 'vi' ? 'Bước' : 'Step'} {execution.currentStepIndex}: {currentStep?.nameEN}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600">
              {lang === 'vi'
                ? 'Bạn có chắc chắn muốn xác nhận bước này đã hoàn thành? Robot sẽ lập tức chuyển sang thực hiện bước kế tiếp.'
                : 'Are you sure you want to manually complete this step? The robot will proceed to the next step immediately.'}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsMarkCompleteModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmMarkComplete}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Xác Nhận Hoàn Thành' : 'Confirm'}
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
                  {lang === 'vi' ? 'Đánh dấu bước thất bại?' : 'Mark Step Failed?'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {lang === 'vi' ? 'Bước' : 'Step'} {execution.currentStepIndex}: {currentStep?.nameEN}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600">
              {lang === 'vi'
                ? 'Bạn có chắc chắn muốn đánh dấu bước này bị lỗi? Phiên thực thi sẽ tạm ngưng để kiểm tra.'
                : 'Are you sure you want to manually mark this step as failed? The mission will pause for inspection.'}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsMarkFailedModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmMarkFailed}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Xác Nhận Thất Bại' : 'Confirm'}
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
                  {lang === 'vi' ? 'ĐIỀU ROBOT TỚI VỊ TRÍ' : 'GO TO LOCATION'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {lang === 'vi' ? 'Can thiệp lộ trình thời gian thực' : 'Operator Waypoint Intervention'}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">
                {lang === 'vi' ? 'Chọn điểm đích đến:' : 'Select destination:'}
              </label>
              <select
                value={targetLocation}
                onChange={(e) => setTargetLocation(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-[#0284C7]"
              >
                <option value="Main Entrance Door">Cửa Chính (Main Entrance Door • 8.2m • Sẵn sàng)</option>
                <option value="Living Room">Phòng Khách (Living Room • 3.5m • Trống)</option>
                <option value="Kitchen">Khu Bếp (Kitchen • 12.0m • Trống)</option>
                <option value="Balcony">Ban Công (Balcony • 15.4m • Sẵn sàng)</option>
                <option value="Auto-Docking Station">Trạm Sạc (Auto-Docking Station • 18.2m)</option>
              </select>
            </div>

            <p className="text-[11px] text-slate-500 italic">
              {lang === 'vi' 
                ? 'Thao tác này là can thiệp vận hành đối với phiên chạy hiện tại. Không tạo Workflow mới.'
                : 'This is an operator intervention on the current execution. Does not create a new Workflow.'}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsGoToLocationModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleSendRobotToLocation}
                className="px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Điều Xe Đi' : 'Send Robot'}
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
                  {lang === 'vi' ? 'CHÈN BƯỚC KIỂM TRA MỚI' : 'ADD INSPECTION'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {lang === 'vi' ? 'Bổ sung bước ngắn vào phiên hiện tại' : 'Inject task into current execution'}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {lang === 'vi' ? 'Vị trí kiểm tra:' : 'Select location:'}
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
                  {lang === 'vi' ? 'Loại kiểm tra:' : 'Inspection type:'}
                </label>
                <select
                  value={inspectionType}
                  onChange={(e) => setInspectionType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none"
                >
                  <option value="Camera 360° Scan">Camera 360° Optical Scan</option>
                  <option value="FLIR Thermal Check">FLIR Thermal Hazard Check</option>
                  <option value="Gas MQ-2 Sampling">MQ-2 Gas Air Quality Sampling</option>
                  <option value="FaceNet Verification">FaceNet Homeowner Verification</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {lang === 'vi' ? 'Thời lượng (Duration):' : 'Duration:'}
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
              {lang === 'vi'
                ? '* Chức năng can thiệp thời gian thực (Runtime intervention) chèn bước ngay sau bước hiện tại.'
                : '* Runtime intervention capability inserted directly after active step in pipeline.'}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddInspectionModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleAddInspection}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Thêm Vào Phiên Chạy' : 'Add to Current Execution'}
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
                  {lang === 'vi' ? 'XÁC NHẬN DỪNG KHẨN CẤP?' : 'CONFIRM EMERGENCY STOP?'}
                </h4>
                <p className="text-[11px] text-rose-600 font-mono font-bold">
                  Robot: {execution.robotId}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-700 bg-rose-50 p-3 rounded-xl border border-rose-200 leading-relaxed">
              {lang === 'vi'
                ? 'Lệnh này sẽ ngắt toàn bộ nguồn cung cấp động cơ điều hướng của Robot ngay tức thì. Robot sẽ dừng tại chỗ và bật còi cảnh báo.'
                : 'This will immediately de-energize all drive motors and lock the brakes. Manual or software reset will be required.'}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEmergencyStopModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy Bỏ' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleEmergencyStop}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider shadow-sm transition cursor-pointer"
              >
                {lang === 'vi' ? 'DỪNG KHẨN CẤP NGAY' : 'HALT ROBOT NOW'}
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
                  {lang === 'vi'
                    ? `Ghi đè rẽ nhánh thành ${isBranchOverrideModalOpen === 'safe' ? 'AN TOÀN' : 'BÁO ĐỘNG'}?`
                    : `Override condition to ${isBranchOverrideModalOpen === 'safe' ? 'SAFE' : 'ALERT'}?`}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Execution {execution.missionId} • Step 4
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600">
              {lang === 'vi'
                ? 'Thao tác này ghi đè kết quả phân tích cảm biến gas/nhiệt của phiên chạy hiện tại. Không sửa đổi logic trong Workflow Definition.'
                : 'This action overrides the evaluated sensor condition for the current execution only. Workflow Definition remains unchanged.'}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBranchOverrideModalOpen(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleBranchOverrideConfirm(isBranchOverrideModalOpen)}
                className={`px-4 py-2 rounded-xl text-white font-bold text-xs shadow-xs transition cursor-pointer ${
                  isBranchOverrideModalOpen === 'safe' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {lang === 'vi' ? 'Xác Nhận Ghi Đè' : 'Confirm Override'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
