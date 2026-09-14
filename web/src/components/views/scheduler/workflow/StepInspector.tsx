import React from 'react';
import { Sliders, Save, CheckCircle2, ShieldCheck, Flame, Eye, Split, BatteryCharging, Navigation, Package, Volume2 } from 'lucide-react';
import { WorkflowStepItem, StepType, STEP_TYPE_METAS, PRESET_ENDPOINTS } from './workflowTypes';

interface StepInspectorProps {
  step: WorkflowStepItem | null;
  onUpdateStep: (id: string, partial: Partial<WorkflowStepItem>) => void;
  onSaveStep?: () => void;
  lang?: 'vi' | 'en';
}

export const StepInspector: React.FC<StepInspectorProps> = ({
  step,
  onUpdateStep,
  onSaveStep,
  lang = 'vi'
}) => {
  if (!step) {
    return (
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-6 text-center text-[#64748B] space-y-2 shadow-xs">
        <Sliders className="w-6 h-6 mx-auto text-slate-300" />
        <div className="text-xs font-semibold text-[#0F172A]">
          {lang === 'vi' ? 'Chưa chọn bước nào' : 'No step selected'}
        </div>
        <p className="text-[11px] text-[#64748B]">
          {lang === 'vi'
            ? 'Chọn một bước trong sơ đồ kịch bản để xem và cấu hình chi tiết'
            : 'Select a step in Workflow Builder to inspect and configure'}
        </p>
      </div>
    );
  }

  const meta = STEP_TYPE_METAS[step.type];

  return (
    <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden">
      {/* Inspector Top Bar */}
      <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <span className="text-xs font-bold text-[#64748B] font-mono">
            {lang === 'vi' ? `BƯỚC ${String(step.order).padStart(2, '0')}` : `STEP ${String(step.order).padStart(2, '0')}`}
          </span>
          <span className="text-slate-300">/</span>
          <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${meta.badgeClass}`}>
            {lang === 'vi' ? meta.labelVI : meta.labelEN}
          </span>
        </div>

        <button
          type="button"
          onClick={onSaveStep}
          className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#0284C7] hover:bg-sky-700 text-white text-xs font-semibold transition cursor-pointer shadow-xs"
        >
          <Save className="w-3 h-3" />
          <span>{lang === 'vi' ? 'Lưu bước' : 'Save Step'}</span>
        </button>
      </div>

      {/* Properties Form Body */}
      <div className="p-4 space-y-4 text-xs">
        {/* Step Name */}
        <div>
          <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
            {lang === 'vi' ? 'Tên bước tác vụ' : 'Step Name'}
          </label>
          <input
            type="text"
            value={step.name}
            onChange={(e) => onUpdateStep(step.id, { name: e.target.value })}
            className="w-full px-3 py-1.5 font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0EA5E9] focus:ring-1 focus:ring-[#0EA5E9]"
          />
        </div>

        {/* Target Endpoint */}
        <div>
          <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
            {lang === 'vi' ? 'Điểm đến mục tiêu' : 'Target Endpoint'}
          </label>
          <select
            value={step.endpointId}
            onChange={(e) => {
              const ep = PRESET_ENDPOINTS.find(p => p.id === e.target.value);
              if (ep) {
                onUpdateStep(step.id, {
                  endpointId: ep.id,
                  endpointName: lang === 'vi' ? ep.nameVI : ep.nameEN,
                  x: ep.x,
                  y: ep.y
                });
              }
            }}
            className="w-full px-3 py-1.5 font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0EA5E9] focus:ring-1 focus:ring-[#0EA5E9] cursor-pointer"
          >
            {PRESET_ENDPOINTS.map(ep => (
              <option key={ep.id} value={ep.id}>
                {lang === 'vi' ? ep.nameVI : ep.nameEN} ({ep.x}%, {ep.y}%)
              </option>
            ))}
          </select>
        </div>

        {/* =========================================================================
            DYNAMIC CONFIGURATIONS ACCORDING TO STEP TYPE
            ========================================================================= */}

        {/* 1. SECURITY_SCAN Configuration */}
        {step.type === 'SECURITY_SCAN' && (
          <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5">
                {lang === 'vi' ? 'Góc quét camera' : 'Camera Scan Mode'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['180', '270', '360'] as const).map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdateStep(step.id, {
                      securityConfig: {
                        scanMode: mode,
                        faceRecognition: step.securityConfig?.faceRecognition ?? true,
                        logUnknownPerson: step.securityConfig?.logUnknownPerson ?? true
                      }
                    })}
                    className={`py-1.5 text-xs font-bold rounded-lg border transition cursor-pointer ${
                      step.securityConfig?.scanMode === mode
                        ? 'bg-[#EEF2FF] text-[#4F46E5] border-[#C7D2FE] ring-1 ring-[#C7D2FE]'
                        : 'bg-white text-[#64748B] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {mode}°
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center justify-between p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
                <span className="font-semibold text-[#0F172A]">
                  {lang === 'vi' ? 'Nhận diện khuôn mặt' : 'Face Recognition'}
                </span>
                <input
                  type="checkbox"
                  checked={step.securityConfig?.faceRecognition ?? true}
                  onChange={(e) => onUpdateStep(step.id, {
                    securityConfig: {
                      scanMode: step.securityConfig?.scanMode || '360',
                      faceRecognition: e.target.checked,
                      logUnknownPerson: step.securityConfig?.logUnknownPerson ?? true
                    }
                  })}
                  className="rounded text-[#0284C7] focus:ring-[#0284C7] w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
                <span className="font-semibold text-[#0F172A]">
                  {lang === 'vi' ? 'Ghi nhận người lạ vào nhật ký' : 'Log Unknown Person'}
                </span>
                <input
                  type="checkbox"
                  checked={step.securityConfig?.logUnknownPerson ?? true}
                  onChange={(e) => onUpdateStep(step.id, {
                    securityConfig: {
                      scanMode: step.securityConfig?.scanMode || '360',
                      faceRecognition: step.securityConfig?.faceRecognition ?? true,
                      logUnknownPerson: e.target.checked
                    }
                  })}
                  className="rounded text-[#0284C7] focus:ring-[#0284C7] w-4 h-4 cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}

        {/* 2. ENVIRONMENT_SENSE Configuration */}
        {step.type === 'ENVIRONMENT_SENSE' && (
          <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5">
                {lang === 'vi' ? 'Danh sách cảm biến hoạt động' : 'Active Sensors Checklist'}
              </label>
              <div className="space-y-1.5 bg-[#F8FAFC] p-2.5 rounded-lg border border-[#E2E8F0]">
                <label className="flex items-center space-x-2 text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={step.environmentConfig?.sensors.gas ?? true}
                    onChange={(e) => onUpdateStep(step.id, {
                      environmentConfig: {
                        sensors: {
                          ...step.environmentConfig?.sensors,
                          gas: e.target.checked,
                          temperature: step.environmentConfig?.sensors.temperature ?? true,
                          thermalCamera: step.environmentConfig?.sensors.thermalCamera ?? true
                        },
                        gasThresholdPpm: step.environmentConfig?.gasThresholdPpm || 400,
                        tempThresholdCelsius: step.environmentConfig?.tempThresholdCelsius || 60
                      }
                    })}
                    className="rounded text-[#0284C7] focus:ring-[#0284C7] w-4 h-4"
                  />
                  <span className="font-semibold">
                    {lang === 'vi' ? 'Cảm biến khí gas và khói' : 'Gas & Smoke Sensor'}
                  </span>
                </label>

                <label className="flex items-center space-x-2 text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={step.environmentConfig?.sensors.temperature ?? true}
                    onChange={(e) => onUpdateStep(step.id, {
                      environmentConfig: {
                        sensors: {
                          ...step.environmentConfig?.sensors,
                          gas: step.environmentConfig?.sensors.gas ?? true,
                          temperature: e.target.checked,
                          thermalCamera: step.environmentConfig?.sensors.thermalCamera ?? true
                        },
                        gasThresholdPpm: step.environmentConfig?.gasThresholdPpm || 400,
                        tempThresholdCelsius: step.environmentConfig?.tempThresholdCelsius || 60
                      }
                    })}
                    className="rounded text-[#0284C7] focus:ring-[#0284C7] w-4 h-4"
                  />
                  <span className="font-semibold">
                    {lang === 'vi' ? 'Cảm biến nhiệt độ môi trường' : 'Ambient Temperature Sensor'}
                  </span>
                </label>

                <label className="flex items-center space-x-2 text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={step.environmentConfig?.sensors.thermalCamera ?? true}
                    onChange={(e) => onUpdateStep(step.id, {
                      environmentConfig: {
                        sensors: {
                          ...step.environmentConfig?.sensors,
                          gas: step.environmentConfig?.sensors.gas ?? true,
                          temperature: step.environmentConfig?.sensors.temperature ?? true,
                          thermalCamera: e.target.checked
                        },
                        gasThresholdPpm: step.environmentConfig?.gasThresholdPpm || 400,
                        tempThresholdCelsius: step.environmentConfig?.tempThresholdCelsius || 60
                      }
                    })}
                    className="rounded text-[#0284C7] focus:ring-[#0284C7] w-4 h-4"
                  />
                  <span className="font-semibold">
                    {lang === 'vi' ? 'Camera đo bức xạ nhiệt' : 'Thermal Radiometric Camera'}
                  </span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  {lang === 'vi' ? 'Ngưỡng khí gas' : 'Gas Threshold'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    value={step.environmentConfig?.gasThresholdPpm || 400}
                    onChange={(e) => onUpdateStep(step.id, {
                      environmentConfig: {
                        sensors: step.environmentConfig?.sensors || { gas: true, temperature: true, thermalCamera: true },
                        gasThresholdPpm: parseInt(e.target.value, 10),
                        tempThresholdCelsius: step.environmentConfig?.tempThresholdCelsius || 60
                      }
                    })}
                    className="w-full px-2.5 py-1.5 font-mono font-bold text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg pr-10 focus:border-[#0EA5E9] focus:outline-none"
                  />
                  <span className="absolute right-2 top-2 text-[10px] text-[#94A3B8] font-mono">ppm</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  {lang === 'vi' ? 'Ngưỡng nhiệt độ' : 'Temp Threshold'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    value={step.environmentConfig?.tempThresholdCelsius || 60}
                    onChange={(e) => onUpdateStep(step.id, {
                      environmentConfig: {
                        sensors: step.environmentConfig?.sensors || { gas: true, temperature: true, thermalCamera: true },
                        gasThresholdPpm: step.environmentConfig?.gasThresholdPpm || 400,
                        tempThresholdCelsius: parseInt(e.target.value, 10)
                      }
                    })}
                    className="w-full px-2.5 py-1.5 font-mono font-bold text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg pr-8 focus:border-[#0EA5E9] focus:outline-none"
                  />
                  <span className="absolute right-2 top-2 text-[10px] text-[#94A3B8] font-mono">°C</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. CONDITIONAL_BRANCH Configuration */}
        {step.type === 'CONDITIONAL_BRANCH' && (
          <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
            <div className="bg-[#FFFDF5] p-3 rounded-xl border border-[#FDE68A] space-y-2.5">
              <div className="text-[11px] font-bold text-[#B45309] uppercase">
                {lang === 'vi' ? 'Cấu hình logic điều kiện' : 'Condition Logic Builder'}
              </div>

              <div>
                <span className="block text-[10.5px] font-bold text-[#92400E] mb-1">
                  {lang === 'vi' ? 'ĐIỀU KIỆN 1 (NẾU):' : 'IF Condition 1:'}
                </span>
                <input
                  type="text"
                  value={step.conditionalConfig?.ifCondition || 'Gas > 400 ppm'}
                  onChange={(e) => onUpdateStep(step.id, {
                    conditionalConfig: {
                      ifCondition: e.target.value,
                      secondCondition: step.conditionalConfig?.secondCondition || 'Temperature > 60°C',
                      thenAction: step.conditionalConfig?.thenAction || 'Trigger Fire Alert',
                      elseAction: step.conditionalConfig?.elseAction || 'Continue Workflow'
                    }
                  })}
                  className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#FCD34D] rounded-lg text-[#0F172A]"
                />
              </div>

              <div>
                <span className="block text-[10.5px] font-bold text-[#92400E] mb-1">
                  {lang === 'vi' ? 'HOẶC ĐIỀU KIỆN 2:' : 'OR Condition 2:'}
                </span>
                <input
                  type="text"
                  value={step.conditionalConfig?.secondCondition || 'Temperature > 60°C'}
                  onChange={(e) => onUpdateStep(step.id, {
                    conditionalConfig: {
                      ifCondition: step.conditionalConfig?.ifCondition || 'Gas > 400 ppm',
                      secondCondition: e.target.value,
                      thenAction: step.conditionalConfig?.thenAction || 'Trigger Fire Alert',
                      elseAction: step.conditionalConfig?.elseAction || 'Continue Workflow'
                    }
                  })}
                  className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#FCD34D] rounded-lg text-[#0F172A]"
                />
              </div>

              <div className="pt-1 space-y-2">
                <div>
                  <span className="block text-[10.5px] font-bold text-[#991B1B] mb-1">
                    {lang === 'vi' ? 'NHÁNH THÌ (Phát hiện nguy cơ):' : 'THEN Branch (Hazard Detected):'}
                  </span>
                  <input
                    type="text"
                    value={step.conditionalConfig?.thenAction || 'Trigger Fire Alert'}
                    onChange={(e) => onUpdateStep(step.id, {
                      conditionalConfig: {
                        ifCondition: step.conditionalConfig?.ifCondition || 'Gas > 400 ppm',
                        secondCondition: step.conditionalConfig?.secondCondition || 'Temperature > 60°C',
                        thenAction: e.target.value,
                        elseAction: step.conditionalConfig?.elseAction || 'Continue Workflow'
                      }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs font-semibold bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-[#991B1B]"
                  />
                </div>

                <div>
                  <span className="block text-[10.5px] font-bold text-[#065F46] mb-1">
                    {lang === 'vi' ? 'NHÁNH KHÁC (Môi trường an toàn):' : 'ELSE Branch (Safe Environment):'}
                  </span>
                  <input
                    type="text"
                    value={step.conditionalConfig?.elseAction || 'Continue Workflow'}
                    onChange={(e) => onUpdateStep(step.id, {
                      conditionalConfig: {
                        ifCondition: step.conditionalConfig?.ifCondition || 'Gas > 400 ppm',
                        secondCondition: step.conditionalConfig?.secondCondition || 'Temperature > 60°C',
                        thenAction: step.conditionalConfig?.thenAction || 'Trigger Fire Alert',
                        elseAction: e.target.value
                      }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs font-semibold bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg text-[#065F46]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 4. DOCK_CHARGE Configuration */}
        {step.type === 'DOCK_CHARGE' && (
          <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                {lang === 'vi' ? 'Điểm trạm sạc tự động' : 'Charging Station Endpoint'}
              </label>
              <input
                type="text"
                disabled
                value={lang === 'vi' ? 'Trạm sạc tự động' : 'Autonomous Home Dock'}
                className="w-full px-2.5 py-1.5 text-xs font-semibold bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#64748B]"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center justify-between p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
                <span className="font-semibold text-[#0F172A]">
                  {lang === 'vi' ? 'Tự động căn chỉnh điểm sạc' : 'Auto Dock Alignment'}
                </span>
                <input
                  type="checkbox"
                  checked={step.dockConfig?.autoDock ?? true}
                  onChange={(e) => onUpdateStep(step.id, {
                    dockConfig: {
                      stationEndpoint: lang === 'vi' ? 'Trạm sạc tự động' : 'Autonomous Home Dock',
                      autoDock: e.target.checked,
                      batteryThreshold: step.dockConfig?.batteryThreshold || 20,
                      diagnostics: step.dockConfig?.diagnostics ?? true
                    }
                  })}
                  className="rounded text-[#0284C7] focus:ring-[#0284C7] w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
                <span className="font-semibold text-[#0F172A]">
                  {lang === 'vi' ? 'Chạy chẩn đoán trạng thái hệ thống' : 'Run System Diagnostics'}
                </span>
                <input
                  type="checkbox"
                  checked={step.dockConfig?.diagnostics ?? true}
                  onChange={(e) => onUpdateStep(step.id, {
                    dockConfig: {
                      stationEndpoint: lang === 'vi' ? 'Trạm sạc tự động' : 'Autonomous Home Dock',
                      autoDock: step.dockConfig?.autoDock ?? true,
                      batteryThreshold: step.dockConfig?.batteryThreshold || 20,
                      diagnostics: e.target.checked
                    }
                  })}
                  className="rounded text-[#0284C7] focus:ring-[#0284C7] w-4 h-4"
                />
              </label>
            </div>
          </div>
        )}

        {/* 5. SERVICE_DELIVER Configuration (Domestic LOAD / TRANSPORT / UNLOAD) */}
        {step.type === 'SERVICE_DELIVER' && (
          <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5">
                {lang === 'vi' ? 'Giai đoạn vận chuyển' : 'Delivery Phase'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['LOAD', 'TRANSPORT', 'UNLOAD'] as const).map(phase => {
                  const phaseLabel = phase === 'LOAD' 
                    ? (lang === 'vi' ? 'Nạp hàng' : 'Load')
                    : phase === 'TRANSPORT'
                    ? (lang === 'vi' ? 'Vận chuyển' : 'Transport')
                    : (lang === 'vi' ? 'Dỡ hàng' : 'Unload');
                  return (
                    <button
                      key={phase}
                      type="button"
                      onClick={() => onUpdateStep(step.id, {
                        serviceConfig: {
                          phase,
                          cargoItem: step.serviceConfig?.cargoItem || 'water_tray',
                          stabilization: step.serviceConfig?.stabilization ?? true
                        }
                      })}
                      className={`py-1.5 text-xs font-bold rounded-lg border transition cursor-pointer ${
                        step.serviceConfig?.phase === phase
                          ? 'bg-[#CCFBF1] text-[#0F766E] border-[#99F6E4] ring-1 ring-[#99F6E4]'
                          : 'bg-white text-[#64748B] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {phaseLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                {lang === 'vi' ? 'Loại vật phẩm' : 'Cargo Item'}
              </label>
              <select
                value={step.serviceConfig?.cargoItem || 'water_tray'}
                onChange={(e) => onUpdateStep(step.id, {
                  serviceConfig: {
                    phase: step.serviceConfig?.phase || 'LOAD',
                    cargoItem: e.target.value as any,
                    stabilization: step.serviceConfig?.stabilization ?? true
                  }
                })}
                className="w-full px-2.5 py-1.5 font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0EA5E9]"
              >
                <option value="water_tray">
                  {lang === 'vi' ? 'Khay nước & đồ uống' : 'Beverage & Water Tray'}
                </option>
                <option value="medicine_kit">
                  {lang === 'vi' ? 'Hộp thuốc & vật tư y tế' : 'Medicine & First Aid Kit'}
                </option>
                <option value="parcel">
                  {lang === 'vi' ? 'Bưu kiện & gói hàng' : 'Parcel / Delivery Package'}
                </option>
              </select>
            </div>
          </div>
        )}

        {/* 6. Execution Parameters: Dwell Time & Max Speed */}
        <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
          <div className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
            {lang === 'vi' ? 'Thông số thực thi' : 'Execution Parameters'}
          </div>

          <div>
            <div className="flex justify-between text-[#0F172A] font-semibold mb-1">
              <span>{lang === 'vi' ? 'Thời gian dừng tại điểm' : 'Dwell Time at Endpoint'}</span>
              <span className="font-mono text-[#0284C7] font-bold">{step.dwellSeconds} s</span>
            </div>
            <input
              type="range"
              min="5"
              max="120"
              step="5"
              value={step.dwellSeconds}
              onChange={(e) => onUpdateStep(step.id, { dwellSeconds: parseInt(e.target.value, 10) })}
              className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#0284C7]"
            />
          </div>

          <div>
            <div className="flex justify-between text-[#0F172A] font-semibold mb-1">
              <span>{lang === 'vi' ? 'Tốc độ tiếp cận tối đa' : 'Max Approach Speed'}</span>
              <span className="font-mono text-[#0F172A] font-bold">{step.speedLimit} m/s</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="1.5"
              step="0.1"
              value={step.speedLimit}
              onChange={(e) => onUpdateStep(step.id, { speedLimit: parseFloat(e.target.value) })}
              className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#0284C7]"
            />
          </div>
        </div>

      </div>
    </div>
  );
};
