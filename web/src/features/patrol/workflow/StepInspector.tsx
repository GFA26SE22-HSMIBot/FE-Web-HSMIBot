import { useAppTranslation } from '../../../i18n';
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
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  if (!step) {
    return (
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-6 text-center text-[#64748B] space-y-2 shadow-xs">
        <Sliders className="w-6 h-6 mx-auto text-slate-300" />
        <div className="text-xs font-semibold text-[#0F172A]">
          {t('workflow:noStepSelected')}
        </div>
        <p className="text-[11px] text-[#64748B]">
          {t('workflow:selectAStepInWorkflow')}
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
            {t('workflow:stepOrderPadded', { order: String(step.order).padStart(2, '0') })}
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
          <span>{t('workflow:saveStep')}</span>
        </button>
      </div>

      {/* Properties Form Body */}
      <div className="p-4 space-y-4 text-xs">
        {/* Step Name */}
        <div>
          <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
            {t('workflow:stepName')}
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
            {t('workflow:targetEndpoint')}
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
                {t('workflow:cameraScanMode')}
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
                  {t('workflow:faceRecognition')}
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
                  {t('workflow:logUnknownPerson')}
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
                {t('workflow:activeSensorsChecklist')}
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
                    {t('workflow:gasSmokeSensor')}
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
                    {t('workflow:ambientTemperatureSensor')}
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
                    {t('workflow:thermalRadiometricCamera')}
                  </span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  {t('workflow:gasThreshold')}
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
                  {t('workflow:tempThreshold')}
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
                {t('workflow:conditionLogicBuilder')}
              </div>

              <div>
                <span className="block text-[10.5px] font-bold text-[#92400E] mb-1">
                  {t('workflow:ifCondition1')}
                </span>
                <input
                  type="text"
                  value={step.conditionalConfig?.ifCondition || 'Khí gas > 400 ppm'}
                  onChange={(e) => onUpdateStep(step.id, {
                    conditionalConfig: {
                      ifCondition: e.target.value,
                      secondCondition: step.conditionalConfig?.secondCondition || 'Nhiệt độ > 60°C',
                      thenAction: step.conditionalConfig?.thenAction || 'Bật báo cháy khẩn cấp',
                      elseAction: step.conditionalConfig?.elseAction || 'Tiếp tục lộ trình'
                    }
                  })}
                  className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#FCD34D] rounded-lg text-[#0F172A]"
                />
              </div>

              <div>
                <span className="block text-[10.5px] font-bold text-[#92400E] mb-1">
                  {t('workflow:orCondition2')}
                </span>
                <input
                  type="text"
                  value={step.conditionalConfig?.secondCondition || 'Nhiệt độ > 60°C'}
                  onChange={(e) => onUpdateStep(step.id, {
                    conditionalConfig: {
                      ifCondition: step.conditionalConfig?.ifCondition || 'Khí gas > 400 ppm',
                      secondCondition: e.target.value,
                      thenAction: step.conditionalConfig?.thenAction || 'Bật báo cháy khẩn cấp',
                      elseAction: step.conditionalConfig?.elseAction || 'Tiếp tục lộ trình'
                    }
                  })}
                  className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#FCD34D] rounded-lg text-[#0F172A]"
                />
              </div>

              <div className="pt-1 space-y-2">
                <div>
                  <span className="block text-[10.5px] font-bold text-[#991B1B] mb-1">
                    {t('workflow:thenBranchHazardDetected')}
                  </span>
                  <input
                    type="text"
                    value={step.conditionalConfig?.thenAction || 'Bật báo cháy khẩn cấp'}
                    onChange={(e) => onUpdateStep(step.id, {
                      conditionalConfig: {
                        ifCondition: step.conditionalConfig?.ifCondition || 'Khí gas > 400 ppm',
                        secondCondition: step.conditionalConfig?.secondCondition || 'Nhiệt độ > 60°C',
                        thenAction: e.target.value,
                        elseAction: step.conditionalConfig?.elseAction || 'Tiếp tục lộ trình'
                      }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs font-semibold bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-[#991B1B]"
                  />
                </div>

                <div>
                  <span className="block text-[10.5px] font-bold text-[#065F46] mb-1">
                    {t('workflow:elseBranchSafeEnvironment')}
                  </span>
                  <input
                    type="text"
                    value={step.conditionalConfig?.elseAction || 'Tiếp tục lộ trình'}
                    onChange={(e) => onUpdateStep(step.id, {
                      conditionalConfig: {
                        ifCondition: step.conditionalConfig?.ifCondition || 'Khí gas > 400 ppm',
                        secondCondition: step.conditionalConfig?.secondCondition || 'Nhiệt độ > 60°C',
                        thenAction: step.conditionalConfig?.thenAction || 'Bật báo cháy khẩn cấp',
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
                {t('workflow:chargingStationEndpoint')}
              </label>
              <input
                type="text"
                disabled
                value={t('workflow:autonomousHomeDock')}
                className="w-full px-2.5 py-1.5 text-xs font-semibold bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#64748B]"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center justify-between p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
                <span className="font-semibold text-[#0F172A]">
                  {t('workflow:autoDockAlignment')}
                </span>
                <input
                  type="checkbox"
                  checked={step.dockConfig?.autoDock ?? true}
                  onChange={(e) => onUpdateStep(step.id, {
                    dockConfig: {
                      stationEndpoint: t('workflow:autonomousHomeDock'),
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
                  {t('workflow:runSystemDiagnostics')}
                </span>
                <input
                  type="checkbox"
                  checked={step.dockConfig?.diagnostics ?? true}
                  onChange={(e) => onUpdateStep(step.id, {
                    dockConfig: {
                      stationEndpoint: t('workflow:autonomousHomeDock'),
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
                {t('workflow:deliveryPhase')}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['LOAD', 'TRANSPORT', 'UNLOAD'] as const).map(phase => {
                  const phaseLabel = phase === 'LOAD' 
                    ? (t('workflow:load'))
                    : phase === 'TRANSPORT'
                    ? (t('workflow:transport'))
                    : (t('workflow:unload'));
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
                {t('workflow:cargoItem')}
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
                  {t('workflow:beverageWaterTray')}
                </option>
                <option value="medicine_kit">
                  {t('workflow:medicineFirstAidKit')}
                </option>
                <option value="parcel">
                  {t('workflow:parcelDeliveryPackage')}
                </option>
              </select>
            </div>
          </div>
        )}

        {/* 6. Execution Parameters: Dwell Time & Max Speed */}
        <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
          <div className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
            {t('workflow:executionParameters')}
          </div>

          <div>
            <div className="flex justify-between text-[#0F172A] font-semibold mb-1">
              <span>{t('workflow:dwellTimeAtEndpoint')}</span>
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
              <span>{t('workflow:maxApproachSpeed')}</span>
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
