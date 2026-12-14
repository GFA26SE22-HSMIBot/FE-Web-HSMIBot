import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Flame, 
  Thermometer, 
  Wind, 
  Droplets,
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Save, 
  RotateCcw, 
  Loader2, 
  Home, 
  Sliders, 
  Lock, 
  HelpCircle, 
  RefreshCw, 
  Check, 
  Info,
  Activity,
  Layers,
  Sparkles,
  ArrowRight,
  X,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Terminal,
  Cpu
} from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { Language } from '../../../types';
import { parseBackendDate } from '../../../utils/dateTime';
import { 
  HouseDetail, 
  SensorMetric, 
  SensorThresholdView, 
  SensorThresholdWrite, 
  houseApi,
  RobotView,
  RobotStatusResponse,
  robotApi
} from '../../../services';
import {
  getCachedFireSensors,
  invalidateCachedFireSensors,
  setCachedFireSensors,
} from '../../../services/houseDataCaches';
import { useLiveEnvironment } from '../../dashboard/useLiveEnvironment';
import { useEnvironmentMeasurement } from '../../dashboard/useEnvironmentMeasurement';
import {
  LiveEnvironmentCards,
  LiveEnvironmentStatus,
  EnvironmentMeasurementStatus,
} from '../../dashboard/components/EnvironmentSensors';
import { LiveSensorKey, SensorStatus, unitLabel } from '../../dashboard/liveEnvironment';
import { ShimmerBlock } from '../../../components/ui/SkeletonShimmer';

interface FireMatrixViewProps {
  lang: Language;
  selectedHouse?: HouseDetail | null;
  houseRobotView?: RobotView | null;
  liveRobotStatus?: RobotStatusResponse | null;
}

interface LocalSensorItem {
  metricType: string;
  nameKey: string;
  descKey: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  badgeColor: string;
  unit: string;
  sensorType: string;
  minimum: number;
  maximum: number;
  warningThreshold: number;
  criticalThreshold: number;
  hysteresis?: number;
  enabled: boolean;
  thresholdId?: number;
  isCustomFromBackend?: boolean;
}

// Active sensor metrics synchronized with the Home Dashboard units.
export const HARDWARE_METRICS = [
  'TEMPERATURE', 'SMOKE', 'HUMIDITY', 'AIR_QUALITY', 'LPG_PPM', 'AIR_QUALITY_PPM',
] as const;

const DEFAULT_STANDARD_SENSORS: LocalSensorItem[] = [
  {
    metricType: 'TEMPERATURE',
    nameKey: 'fire:sensorTempName',
    descKey: 'fire:sensorTempDesc',
    icon: Thermometer,
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-600',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
    unit: 'CELSIUS',
    sensorType: 'DHT22',
    minimum: -50,
    maximum: 150,
    warningThreshold: 35,
    criticalThreshold: 50,
    enabled: false,
  },
  {
    metricType: 'SMOKE',
    nameKey: 'fire:sensorSmokeName',
    descKey: 'fire:sensorSmokeDesc',
    icon: Flame,
    iconBg: 'bg-rose-50',
    iconColor: 'text-rose-600',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-300',
    unit: 'ADC_COUNT',
    sensorType: 'MQ2',
    minimum: 0,
    maximum: 1023,
    // Matches Backend env alerts (raw MQ ADC), not ppm estimates.
    warningThreshold: 300,
    criticalThreshold: 500,
    enabled: false,
  },
  {
    metricType: 'HUMIDITY',
    nameKey: 'fire:sensorHumidityName',
    descKey: 'fire:sensorHumidityDesc',
    icon: Droplets,
    iconBg: 'bg-blue-50',
    iconColor: 'text-blue-600',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-300',
    unit: 'PERCENT',
    sensorType: 'DHT22',
    minimum: 0,
    maximum: 100,
    warningThreshold: 70,
    criticalThreshold: 85,
    enabled: false,
  },
  {
    metricType: 'AIR_QUALITY',
    nameKey: 'fire:sensorAirQualityName',
    descKey: 'fire:sensorAirQualityDesc',
    icon: Wind,
    iconBg: 'bg-teal-50',
    iconColor: 'text-teal-600',
    badgeColor: 'bg-teal-100 text-teal-800 border-teal-300',
    unit: 'ADC_COUNT',
    sensorType: 'MQ135',
    minimum: 0,
    maximum: 1023,
    // Matches Backend env alerts (raw MQ ADC), not ppm estimates.
    warningThreshold: 300,
    criticalThreshold: 500,
    enabled: false,
  },
  {
    metricType: 'LPG_PPM',
    nameKey: 'fire:sensorLpgPpmName',
    descKey: 'fire:sensorPpmDesc',
    icon: Flame,
    iconBg: 'bg-rose-50',
    iconColor: 'text-rose-600',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-300',
    unit: 'PPM',
    sensorType: 'MQ2',
    minimum: 200,
    maximum: 10000,
    warningThreshold: NaN,
    criticalThreshold: NaN,
    hysteresis: 0,
    enabled: false,
  },
  {
    metricType: 'AIR_QUALITY_PPM',
    nameKey: 'fire:sensorCo2PpmName',
    descKey: 'fire:sensorPpmDesc',
    icon: Wind,
    iconBg: 'bg-teal-50',
    iconColor: 'text-teal-600',
    badgeColor: 'bg-teal-100 text-teal-800 border-teal-300',
    unit: 'PPM',
    sensorType: 'MQ135',
    minimum: 10,
    maximum: 10000,
    warningThreshold: NaN,
    criticalThreshold: NaN,
    hysteresis: 0,
    enabled: false,
  },
];

function buildSensorsFromRaw(
  beMetrics: Record<string, SensorMetric>,
  beThresholds: SensorThresholdView[]
): { sensors: LocalSensorItem[]; hasCatalog: boolean } {
  const metricsCount = Object.keys(beMetrics).length;
  const mergedList: LocalSensorItem[] = DEFAULT_STANDARD_SENSORS.filter(std => beMetrics[std.metricType]).map(std => {
    const beMeta = beMetrics[std.metricType];
    return {
      ...std,
      unit: beMeta?.unit || std.unit,
      sensorType: beMeta?.sensorType || std.sensorType,
      minimum: beMeta?.minimum !== undefined ? Number(beMeta.minimum) : std.minimum,
      maximum: beMeta?.maximum !== undefined ? Number(beMeta.maximum) : std.maximum,
    };
  });

  beThresholds.forEach(tView => {
    const match = mergedList.find(s => s.metricType === tView.metricType);
    if (match && tView.configuration?.unit === match.unit) {
      match.thresholdId = tView.thresholdId;
      match.warningThreshold = Number(tView.configuration.warningThreshold);
      match.criticalThreshold = Number(tView.configuration.criticalThreshold);
      match.enabled = Boolean(tView.configuration.enabled);
      if (match.unit === 'PPM') match.hysteresis = tView.configuration.hysteresis ?? 0;
    }
  });

  return {
    sensors: mergedList.filter(s => (HARDWARE_METRICS as readonly string[]).includes(s.metricType)),
    hasCatalog: metricsCount > 0,
  };
}

export const FireMatrixView: React.FC<FireMatrixViewProps> = ({
  lang,
  selectedHouse,
  houseRobotView: propHouseRobotView,
  liveRobotStatus: _propLiveRobotStatus,
}) => {
  const { t, isVI } = useAppTranslation();
  const isOwner = selectedHouse?.membership.role === 'OWNER';

  const houseId = selectedHouse?.house.houseId ?? null;
  const currentHouseId = useRef(houseId);
  currentHouseId.current = houseId;
  const [houseRobotView, setHouseRobotView] = useState<RobotView | null>(propHouseRobotView ?? null);

  useEffect(() => {
    if (propHouseRobotView) { setHouseRobotView(propHouseRobotView); return; }
    if (!houseId) { setHouseRobotView(null); return; }
    let active = true;
    robotApi.listHouseRobots(houseId).then(robots => {
      if (active && robots && robots.length > 0) setHouseRobotView(robots[0]);
    }).catch(() => {});
    return () => { active = false; };
  }, [houseId, propHouseRobotView]);

  const sensorRobotId = houseRobotView?.houseId === houseId ? houseRobotView.robotId : null;
  const liveEnvironment = useLiveEnvironment(houseId, sensorRobotId);
  const environment = useEnvironmentMeasurement(houseId, sensorRobotId);

  const [showDebugPanel, setShowDebugPanel] = useState<boolean>(false);

  const getLiveSensorReading = (metricType: string): { value: number | null; unit: string; status: SensorStatus } | null => {
    const readings = liveEnvironment.view.environment?.readings;
    if (!readings) return null;
    switch (metricType) {
      case 'TEMPERATURE':
        return readings.temperatureC ? { value: readings.temperatureC.value, unit: unitLabel('CELSIUS', isVI), status: readings.temperatureC.status } : null;
      case 'SMOKE':
        return readings.mq2RawAdc ? { value: readings.mq2RawAdc.value, unit: unitLabel('ADC_COUNT', isVI), status: readings.mq2RawAdc.status } : null;
      case 'AIR_QUALITY':
        return readings.mq135RawAdc ? { value: readings.mq135RawAdc.value, unit: unitLabel('ADC_COUNT', isVI), status: readings.mq135RawAdc.status } : null;
      case 'LPG_PPM':
      case 'AIR_QUALITY_PPM': {
        const lpg = metricType === 'LPG_PPM';
        const raw = lpg ? readings.mq2RawAdc : readings.mq135RawAdc;
        const estimate = lpg ? liveEnvironment.view.environment?.mq2 : liveEnvironment.view.environment?.mq135;
        const verified = estimate?.gas === (lpg ? 'LPG' : 'CO2_EQ') && estimate.calibrationStatus === 'CALIBRATED'
          && estimate.measurementStatus === 'READY' && estimate.rsOverR0 != null && raw.value != null
          && raw.value > 0 && raw.value < 1023;
        return verified && raw.status === 'LIVE' ? { value: estimate?.ppm ?? null, unit: 'ppm', status: 'LIVE' } : null;
      }
      case 'HUMIDITY':
        return readings.humidityPct ? { value: readings.humidityPct.value, unit: unitLabel('PERCENT', isVI), status: readings.humidityPct.status } : null;
      default:
        return null;
    }
  };

  // State (warmed synchronously from shared SWR cache when available to eliminate skeletons)
  const initialFireCache = houseId ? getCachedFireSensors(houseId) : undefined;
  const initialBuilt = initialFireCache
    ? buildSensorsFromRaw(initialFireCache.metrics, initialFireCache.thresholds)
    : null;
  const [sensors, setSensors] = useState<LocalSensorItem[]>(() => initialBuilt?.sensors || []);
  const [originalSensors, setOriginalSensors] = useState<LocalSensorItem[]>(() => (
    initialBuilt?.sensors.map(item => ({ ...item })) || []
  ));
  const [comparingSensor, setComparingSensor] = useState<LocalSensorItem | null>(null);
  const [showResetModal, setShowResetModal] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(houseId) && !initialBuilt);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadedHouseId, setLoadedHouseId] = useState<number | null>(() => (initialBuilt && houseId ? houseId : null));
  const [savingMetric, setSavingMetric] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [hasHardwareCatalog, setHasHardwareCatalog] = useState<boolean>(() => Boolean(initialBuilt?.hasCatalog));
  const [showFaq, setShowFaq] = useState<boolean>(false);
  const loadGeneration = useRef(0);
  const isVIRef = useRef(isVI);
  isVIRef.current = isVI;
  const loadedHouseIdRef = useRef<number | null>(initialBuilt && houseId ? houseId : null);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  // Tải dữ liệu từ BE: Sensor Metrics & Saved Thresholds (chỉ nạp khi đổi houseId hoặc bấm Thử lại, tránh reload định kỳ)
  const loadSensorData = useCallback(async () => {
    if (!houseId) return;
    const generation = ++loadGeneration.current;
    const cached = getCachedFireSensors(houseId);
    const isSwitchingHouse = loadedHouseIdRef.current !== houseId;
    if (isSwitchingHouse) {
      if (cached) {
        const built = buildSensorsFromRaw(cached.metrics, cached.thresholds);
        setSensors(built.sensors);
        setOriginalSensors(built.sensors.map(item => ({ ...item })));
        setHasHardwareCatalog(built.hasCatalog);
        loadedHouseIdRef.current = houseId;
        setLoadedHouseId(houseId);
        setIsLoading(false);
      } else {
        setIsLoading(true);
        setSensors([]);
      }
    }
    setLoadError(null);

    try {
      // Gọi đồng thời 2 API
      const [beMetrics, beThresholds] = await Promise.all([
        houseApi.getSensorMetrics(houseId),
        houseApi.getSensorThresholds(houseId),
      ]);
      if (generation !== loadGeneration.current) return;

      setCachedFireSensors(houseId, {
        metrics: beMetrics,
        thresholds: beThresholds,
        cachedAt: Date.now(),
      });
      const built = buildSensorsFromRaw(beMetrics, beThresholds);
      setHasHardwareCatalog(built.hasCatalog);
      setSensors(built.sensors);
      setOriginalSensors(built.sensors.map(item => ({ ...item })));
      loadedHouseIdRef.current = houseId;
      setLoadedHouseId(houseId);
    } catch (err: any) {
      if (generation !== loadGeneration.current) return;
      setLoadError(err?.message || (isVIRef.current ? 'Không tải được ngưỡng cảm biến.' : 'Unable to load sensor thresholds.'));
    } finally {
      if (generation === loadGeneration.current) setIsLoading(false);
    }
  }, [houseId]);

  useEffect(() => {
    loadSensorData();
    return () => { loadGeneration.current++; };
  }, [loadSensorData]);

  // Cập nhật giá trị một trường của cảm biến trong local state
  const handleFieldChange = (
    metricType: string, 
    field: 'warningThreshold' | 'criticalThreshold' | 'hysteresis' | 'enabled',
    val: number | boolean
  ) => {
    setSensors(prev => prev.map(item => {
      if (item.metricType === metricType) {
        return { ...item, [field]: val };
      }
      return item;
    }));
  };

  // Validation kiểm tra ngưỡng hợp lệ
  const validateSensor = (item: LocalSensorItem): string | null => {
    if (!Number.isFinite(item.warningThreshold) || !Number.isFinite(item.criticalThreshold)) {
      return isVI ? 'Nhập cả hai ngưỡng trước khi lưu.' : 'Enter both thresholds before saving.';
    }
    if (item.warningThreshold >= item.criticalThreshold) {
      return t('fire:ruleCriticalMustBeHigher');
    }
    if (item.warningThreshold < item.minimum || item.criticalThreshold > item.maximum) {
      return `${t('fire:ruleMustBeWithinRange')} (${item.minimum} - ${item.maximum} ${unitLabel(item.unit, isVI)})`;
    }
    if (item.unit === 'PPM') {
      const band = item.hysteresis ?? 0;
      if (!Number.isFinite(band) || band < 0 || band > item.warningThreshold - item.minimum) {
        return t('fire:invalidPpmHysteresis');
      }
      if (item.enabled && !originalSensors.find(s => s.metricType === item.metricType)?.enabled
          && getLiveSensorReading(item.metricType)?.value == null) {
        return t('fire:ppmNeedsVerifiedSample');
      }
    }
    return null;
  };

  // Người dùng bấm Lưu thay đổi -> Mở Modal so sánh
  const handleRequestSave = (item: LocalSensorItem) => {
    if (!selectedHouse) return;
    if (!isOwner) {
      showToast(t('fire:memberPermissionNotice'), 'info');
      return;
    }
    const err = validateSensor(item);
    if (err) {
      showToast(err, 'error');
      return;
    }
    setComparingSensor(item);
  };

  // Xác nhận lưu trong Modal so sánh
  const handleConfirmSave = async () => {
    if (!comparingSensor || !selectedHouse) return;
    const item = comparingSensor;
    const error = validateSensor(item);
    if (error) {
      showToast(error, 'error');
      return;
    }
    setSavingMetric(item.metricType);

    try {
      const payload: SensorThresholdWrite = {
        warningThreshold: item.warningThreshold,
        criticalThreshold: item.criticalThreshold,
        unit: item.unit,
        enabled: item.enabled,
        ...(item.unit === 'PPM' ? { hysteresis: item.hysteresis ?? 0 } : {}),
      };

      const updated = await houseApi.updateSensorThreshold(
        selectedHouse.house.houseId, 
        item.metricType, 
        payload
      );
      if (currentHouseId.current !== selectedHouse.house.houseId) return;

      // Cập nhật lại thresholdId nếu mới tạo
      setSensors(prev => prev.map(s => {
        if (s.metricType === item.metricType) {
          return {
            ...s,
            thresholdId: updated.thresholdId,
            warningThreshold: Number(updated.configuration.warningThreshold),
            criticalThreshold: Number(updated.configuration.criticalThreshold),
            enabled: updated.configuration.enabled,
            hysteresis: updated.configuration.hysteresis ?? undefined,
          };
        }
        return s;
      }));

      // Cập nhật giá trị gốc originalSensors để ghi nhận đã lưu
      setOriginalSensors(prev => prev.map(s => {
        if (s.metricType === item.metricType) {
          return {
            ...s,
            thresholdId: updated.thresholdId,
            warningThreshold: Number(updated.configuration.warningThreshold),
            criticalThreshold: Number(updated.configuration.criticalThreshold),
            enabled: updated.configuration.enabled,
            hysteresis: updated.configuration.hysteresis ?? undefined,
          };
        }
        return s;
      }));

      invalidateCachedFireSensors(selectedHouse.house.houseId);
      showToast(t('fire:saveSuccess'), 'success');
      setComparingSensor(null);
    } catch (err: any) {
      if (currentHouseId.current !== selectedHouse.house.houseId) return;
      const msg: string = err?.message || '';
      showToast(msg || t('fire:saveFailed'), 'error');
    } finally {
      setSavingMetric(null);
    }
  };

  // Mở modal khôi phục mặc định
  const handleRequestResetDefaults = () => {
    if (!selectedHouse) return;
    if (!isOwner) {
      showToast(t('fire:memberPermissionNotice'), 'info');
      return;
    }
    setShowResetModal(true);
  };

  // Xác nhận khôi phục tất cả về giá trị an toàn chuẩn ban đầu
  const handleConfirmResetDefaults = () => {
    const resetList = sensors.map(item => {
      const defaultItem = DEFAULT_STANDARD_SENSORS.find(d => d.metricType === item.metricType);
      if (defaultItem && Number.isFinite(defaultItem.warningThreshold) && Number.isFinite(defaultItem.criticalThreshold)) {
        return {
          ...item,
          warningThreshold: defaultItem.warningThreshold,
          criticalThreshold: defaultItem.criticalThreshold,
          enabled: item.enabled,
        };
      }
      return item;
    });
    setSensors(resetList);
    setShowResetModal(false);
    showToast(t('fire:resetDefaultsSuccess'), 'info');
  };

  // Nếu chưa chọn ngôi nhà nào
  if (!selectedHouse) {
    return (
      <div className="p-8 max-w-4xl mx-auto my-12 text-center bg-white rounded-3xl border border-slate-200 shadow-sm space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 mx-auto">
          <Flame className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-black text-slate-900">{t('fire:fireHubTitle')}</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">{t('fire:selectHousePrompt')}</p>
      </div>
    );
  }

  // Đếm số lượng cảm biến đang bật
  const activeCount = sensors.filter(s => s.enabled).length;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none animate-in fade-in duration-200">
      
      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-2xl border flex items-center space-x-3 text-xs font-bold transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${
            toastMessage.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200 ring-1 ring-rose-300'
              : toastMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 ring-1 ring-emerald-300'
              : 'bg-sky-50 text-sky-800 border-sky-200 ring-1 ring-sky-300'
          }`}
        >
          {toastMessage.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-sky-600 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* KHỐI GIÁM SÁT CẢM BIẾN AN TOÀN GIA ĐÌNH (THỜI GIAN THỰC) */}
      <div className="space-y-4 bg-white p-6 rounded-3xl border border-slate-200/90 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-base font-extrabold text-slate-900 leading-tight">
                  {isVI ? 'Cảm biến an toàn & Môi trường gia đình' : 'Home Safety & Environment Sensors'}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {liveEnvironment.view.connected ? (isVI ? 'Đã kết nối' : 'Connected') : (isVI ? 'Chưa kết nối' : 'Disconnected')}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {isVI
                  ? `Chỉ số khói, gas, nhiệt độ và độ ẩm được Robot ${houseRobotView?.robotName ? `(${houseRobotView.robotName})` : ''} cập nhật liên tục.`
                  : `Real-time smoke, gas, temperature, and humidity readings from Robot ${houseRobotView?.robotName ? `(${houseRobotView.robotName})` : ''}.`}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => liveEnvironment.refresh()}
              title={isVI ? 'Cập nhật lại số đo' : 'Refresh readings'}
              className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl border border-slate-200 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowDebugPanel(prev => !prev)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-600 transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
            >
              <Sliders className="w-3.5 h-3.5 text-slate-500" />
              <span>{showDebugPanel ? (isVI ? 'Ẩn chi tiết kết nối' : 'Hide connection details') : (isVI ? 'Chi tiết kết nối' : 'Connection details')}</span>
              {showDebugPanel ? <ChevronUp className="w-3 h-3 text-slate-400" /> : <ChevronDown className="w-3 h-3 text-slate-400" />}
            </button>
          </div>
        </div>

        {/* 4 Thẻ cảm biến hiển thị trực quan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <LiveEnvironmentCards view={liveEnvironment.view} vi={isVI} />
        </div>

        {/* Thanh ghi chú thân thiện cho khách hàng */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {isVI
              ? 'Ứng dụng sẽ gửi cảnh báo ngay cho bạn khi chỉ số vượt mức đã cài trong vài giây liên tục.'
              : 'The app sends you an alert when readings stay above your saved limit for a few seconds.'}
          </span>
          {liveEnvironment.view.environment?.receivedAt && (
            <span className="text-[11px] text-slate-400 font-medium">
              {isVI ? 'Cập nhật lần cuối: ' : 'Last updated: '}
              {new Intl.DateTimeFormat(isVI ? 'vi-VN' : 'en-GB', {
                timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh',
              }).format(parseBackendDate(liveEnvironment.view.environment.receivedAt) || new Date(liveEnvironment.view.environment.receivedAt))}
            </span>
          )}
        </div>

        {/* Phần thông tin kỹ thuật gộp chung (Mặc định đóng) */}
        {showDebugPanel && (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 animate-in fade-in duration-200 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-white rounded-xl border border-slate-200/80">
                <span className="text-slate-400 text-[10px] font-bold uppercase block">{isVI ? 'Tình trạng kết nối' : 'Connection Status'}</span>
                <span className="font-bold text-slate-800">
                  {liveEnvironment.view.connected ? (isVI ? 'Kết nối trực tiếp ổn định' : 'Direct connection active') : (isVI ? 'Tạm mất kết nối' : 'Disconnected')}
                </span>
              </div>
              <div className="p-3 bg-white rounded-xl border border-slate-200/80">
                <span className="text-slate-400 text-[10px] font-bold uppercase block">{isVI ? 'Thời gian ghi nhận' : 'Recorded Time'}</span>
                <span className="font-mono text-slate-800 text-[11px]">
                  {liveEnvironment.view.environment?.receivedAt ? (parseBackendDate(liveEnvironment.view.environment.receivedAt)?.toLocaleString(isVI ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }) ?? '—') : '—'}
                </span>
              </div>
              <div className="p-3 bg-white rounded-xl border border-slate-200/80">
                <span className="text-slate-400 text-[10px] font-bold uppercase block">{isVI ? 'Thiết bị đo' : 'Measurement Device'}</span>
                <span className="font-bold text-slate-800">
                  {houseRobotView?.robotName || (isVI ? 'Robot tuần tra' : 'Patrol Robot')}
                </span>
              </div>
            </div>

            {/* Lịch sử lần kiểm tra tuần tra gần nhất */}
            {environment.view.measurement && (
              <div className="p-3 bg-white rounded-xl border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  {isVI ? 'Kết quả kiểm tra trong chuyến tuần tra gần nhất' : 'Last Patrol Inspection Snapshot'}
                </span>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700 font-mono text-[11px]">
                  {environment.view.measurement.temperature != null && <span>{isVI ? 'Nhiệt độ' : 'Temperature'}: <strong>{environment.view.measurement.temperature}{unitLabel('CELSIUS', isVI)}</strong></span>}
                  {environment.view.measurement.humidity != null && <span>{isVI ? 'Độ ẩm' : 'Humidity'}: <strong>{environment.view.measurement.humidity}{unitLabel('PERCENT', isVI)}</strong></span>}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* BANNER THÔNG BÁO CHO MEMBER */}
      {!isOwner && (
        <div className="p-4 rounded-2xl bg-purple-50/80 border border-purple-200 text-purple-900 text-xs flex items-center space-x-3">
          <Lock className="w-4 h-4 text-purple-600 shrink-0" />
          <span className="font-semibold">{t('fire:memberPermissionNotice')}</span>
        </div>
      )}

      {(isLoading || (loadedHouseId !== houseId && !loadError)) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" role="status" aria-busy="true" aria-label={isVI ? 'Đang tải danh sách cảm biến…' : 'Loading sensors…'}>
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="bg-white rounded-3xl border border-slate-200/80 p-6 space-y-4 shadow-2xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 flex-1">
                  <ShimmerBlock className="w-12 h-12 rounded-2xl shrink-0" />
                  <div className="space-y-2 flex-1">
                    <ShimmerBlock className="h-4 w-40 rounded-lg" />
                    <ShimmerBlock className="h-3 w-64 max-w-full rounded-lg" />
                  </div>
                </div>
                <ShimmerBlock className="w-10 h-5.5 rounded-full shrink-0" />
              </div>
              <ShimmerBlock className="h-9 w-full rounded-xl" />
              <ShimmerBlock className="h-3 w-full rounded-full" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <ShimmerBlock className="h-28 rounded-2xl" />
                <ShimmerBlock className="h-28 rounded-2xl" />
              </div>
            </div>
          ))}
        </div>
      )}
      {!isLoading && loadError && <div role="alert" className="p-4 rounded-2xl bg-rose-50 text-rose-800">{loadError} <button type="button" onClick={() => { setIsLoading(true); void loadSensorData(); }} className="underline cursor-pointer">{isVI ? 'Thử lại' : 'Retry'}</button></div>}
      {!isLoading && !loadError && loadedHouseId === houseId && sensors.length === 0 && <div className="p-4 rounded-2xl bg-amber-50">{isVI ? 'Chưa tải được danh sách cảm biến an toàn.' : 'No safety sensors are currently available.'}</div>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {(loadedHouseId === houseId && !isLoading && !loadError ? sensors : []).map((item) => {
          const IconComponent = item.icon;
          const hasMissingThreshold = !Number.isFinite(item.warningThreshold) || !Number.isFinite(item.criticalThreshold);
          const isWarningInvalid = !hasMissingThreshold && item.warningThreshold >= item.criticalThreshold;
          const isRangeInvalid = !hasMissingThreshold && (item.warningThreshold < item.minimum || item.criticalThreshold > item.maximum);
          const isSavingThis = savingMetric === item.metricType;

          // Tính tỉ lệ phần trăm trên thanh đo trực quan
          const totalSpan = item.maximum - item.minimum || 100;
          const warningPct = Math.min(100, Math.max(0, ((item.warningThreshold - item.minimum) / totalSpan) * 100));
          const criticalPct = Math.min(100, Math.max(0, ((item.criticalThreshold - item.minimum) / totalSpan) * 100));

          const displayName = t(item.nameKey) !== item.nameKey ? t(item.nameKey) : (isVI ? 'Cảm biến' : item.metricType);
          const displayDesc = t(item.descKey) !== item.descKey ? t(item.descKey) : '';

          const orig = originalSensors.find(s => s.metricType === item.metricType);
          const liveReading = getLiveSensorReading(item.metricType);
          const displayUnit = unitLabel(item.unit, isVI);
          const lowerBandLabel = t(item.unit === 'ADC_COUNT' || item.unit === 'PPM' ? 'fire:belowSignalThreshold' : 'fire:safeZone');
          const hasChanges = Boolean(
            orig && (
              !Object.is(orig.warningThreshold, item.warningThreshold) ||
              !Object.is(orig.criticalThreshold, item.criticalThreshold) ||
              orig.hysteresis !== item.hysteresis ||
              orig.enabled !== item.enabled
            )
          );

          return (
            <div 
              key={item.metricType}
              className="bg-white rounded-3xl border border-slate-200/90 transition-all duration-200 overflow-hidden shadow-2xs flex flex-col justify-between"
            >
              {/* Card Top: Icon, Tên, Toggle */}
              <div className="p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center space-x-3.5">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-2xs ${item.iconBg} ${item.iconColor} border-slate-100`}>
                      <IconComponent className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <h3 className="text-sm font-extrabold text-slate-900">
                          {displayName}
                        </h3>
                        {!isVI && (
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold ${item.badgeColor}`}>
                            {item.sensorType}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {displayDesc}
                      </p>
                      <p className="text-xs text-amber-700 mt-1">{!item.thresholdId ? (isVI ? 'Cảm biến đang đo — chưa lưu mức cảnh báo tự động.' : 'Sensor is active — automatic alerts not saved yet.') : hasChanges ? (isVI ? 'Có thay đổi chưa lưu; hệ thống vẫn dùng mức đã lưu.' : 'Unsaved changes; your saved limits remain active.') : ''}</p>
                      {!item.thresholdId && Number.isFinite(item.warningThreshold) && (
                        <p className="text-xs text-slate-600 mt-1">
                          {isVI ? 'Mức gợi ý tiêu chuẩn cho gia đình — bật cảnh báo và nhấn Lưu thay đổi để áp dụng.' : 'Recommended home limits — enable alerts and click Save Changes to apply.'}
                        </p>
                      )}
                      {item.metricType === 'HUMIDITY' && <p className="text-xs text-slate-600 mt-1">{isVI ? 'Cảnh báo khi độ ẩm trong phòng tăng quá cao.' : 'Alerts when indoor humidity gets too high.'}</p>}
                    </div>
                  </div>

                  {/* Toggle On/Off Switch */}
                  <label className="inline-flex flex-col items-end gap-1 cursor-pointer shrink-0 mt-0.5">
                    <div className="relative inline-flex items-center">
                      <input
                        type="checkbox"
                        disabled={!isOwner}
                        checked={item.enabled}
                        onChange={(e) => handleFieldChange(item.metricType, 'enabled', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5.5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-emerald-600 disabled:opacity-50"></div>
                    </div>
                    <span className={`text-[10px] font-bold ${item.enabled ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {item.enabled ? (isVI ? 'Cảnh báo: Bật' : 'Alerts: On') : (isVI ? 'Cảnh báo: Tắt' : 'Alerts: Off')}
                    </span>
                  </label>
                </div>

                {/* Phạm vi đo & Đơn vị */}
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-100">
                  <span>{item.unit === 'ADC_COUNT' ? t('fire:signalRange') : isVI ? 'Phạm vi đo' : t('fire:hardwareRange')} <strong className="text-slate-800 font-bold">{item.minimum} - {item.maximum} {displayUnit}</strong></span>
                  <span>{isVI ? 'Đơn vị đo:' : `${t('fire:measurementUnit')}:`} <strong className="text-slate-800 font-bold">{displayUnit}</strong></span>
                </div>

                {/* Số đo thực tế hiện tại từ Robot */}
                {liveReading && liveReading.value != null && (
                  <div className="flex items-center justify-between text-xs px-3.5 py-2 rounded-xl border bg-slate-50/80 border-slate-200">
                    <span className="flex items-center gap-1.5 text-slate-600 font-semibold">
                      <span className={`w-2 h-2 rounded-full ${liveReading.status === 'LIVE' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                      <span>{isVI ? 'Chỉ số đo hiện tại:' : 'Live current reading:'}</span>
                    </span>
                    <span className="font-mono font-black text-slate-700">
                      {liveReading.value} {liveReading.unit}
                      {liveReading.status !== 'LIVE' ? ` (${isVI ? 'Chưa cập nhật mới' : 'Stale'})` : ''}
                    </span>
                  </div>
                )}

                {/* THANH ĐO TRỰC QUAN (VISUAL GAUGE BAR) */}
                {Number.isFinite(item.warningThreshold) && Number.isFinite(item.criticalThreshold) && <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    <span className="text-emerald-700">● {lowerBandLabel} (&lt;{item.warningThreshold})</span>
                    <span className="text-amber-700">● {t('fire:warningZone')} ({item.warningThreshold} - {item.criticalThreshold})</span>
                    <span className="text-red-700">● {item.metricType === 'AIR_QUALITY_PPM' ? t('fire:highThresholdLabel') : t('fire:criticalZone')} ({item.unit === 'PPM' ? '≥' : '>'}{item.criticalThreshold})</span>
                  </div>

                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex relative shadow-inner">
                    <div 
                      style={{ width: `${warningPct}%` }}
                      className="bg-emerald-500 h-full transition-all duration-300"
                      title={`${lowerBandLabel}: < ${item.warningThreshold} ${displayUnit}`}
                    />
                    <div 
                      style={{ width: `${Math.max(0, criticalPct - warningPct)}%` }}
                      className="bg-amber-400 h-full transition-all duration-300"
                      title={`${t('fire:warningZone')}: ${item.warningThreshold} - ${item.criticalThreshold} ${displayUnit}`}
                    />
                    <div 
                      style={{ width: `${Math.max(0, 100 - criticalPct)}%` }}
                      className="bg-red-500 h-full transition-all duration-300"
                      title={`${t(item.metricType === 'AIR_QUALITY_PPM' ? 'fire:highThresholdLabel' : 'fire:criticalZone')}: ${item.unit === 'PPM' ? '≥' : '>'} ${item.criticalThreshold} ${displayUnit}`}
                    />
                  </div>
                </div>}

                {/* INPUT CẤU HÌNH NGƯỠNG */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  
                  {/* 1. Ngưỡng Cảnh Báo Sớm (Mức Vàng) */}
                  <div className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/80 flex flex-col justify-between space-y-2">
                    <div>
                      <div className="flex items-start justify-between gap-1.5 min-h-[38px]">
                        <span className="text-xs font-bold text-amber-950 leading-snug">
                          {t('fire:warningThresholdLabel')}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded shrink-0">
                          {t('fire:badgeYellow')}
                        </span>
                      </div>
                      <div className="relative mt-1">
                        <input
                          type="number"
                          disabled={!isOwner}
                          value={Number.isFinite(item.warningThreshold) ? item.warningThreshold : ''}
                          onChange={(e) => handleFieldChange(item.metricType, 'warningThreshold', e.target.value === '' ? NaN : Number(e.target.value))}
                          className="w-full pl-3.5 pr-20 py-2 bg-white rounded-xl border border-amber-300 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 text-xs font-black text-slate-900 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 select-none">
                          {displayUnit}
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] text-amber-800 leading-tight min-h-[28px] flex items-center">
                      {t('fire:warningThresholdHelp')}
                    </p>
                  </div>

                  {/* 2. Ngưỡng Báo Động Nguy Cấp (Mức Đỏ) */}
                  <div className="p-3.5 rounded-2xl bg-red-50/50 border border-red-200/80 flex flex-col justify-between space-y-2">
                    <div>
                      <div className="flex items-start justify-between gap-1.5 min-h-[38px]">
                        <span className="text-xs font-bold text-red-950 leading-snug">
                          {t(item.metricType === 'AIR_QUALITY_PPM' ? 'fire:highThresholdLabel' : 'fire:criticalThresholdLabel')}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-red-800 bg-red-100 border border-red-300 px-1.5 py-0.5 rounded shrink-0">
                          {t('fire:badgeRed')}
                        </span>
                      </div>
                      <div className="relative mt-1">
                        <input
                          type="number"
                          disabled={!isOwner}
                          value={Number.isFinite(item.criticalThreshold) ? item.criticalThreshold : ''}
                          onChange={(e) => handleFieldChange(item.metricType, 'criticalThreshold', e.target.value === '' ? NaN : Number(e.target.value))}
                          className="w-full pl-3.5 pr-20 py-2 bg-white rounded-xl border border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-200 text-xs font-black text-slate-900 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 select-none">
                          {displayUnit}
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] text-red-800 leading-tight min-h-[28px] flex items-center">
                      {t(item.metricType === 'AIR_QUALITY_PPM' ? 'fire:highThresholdHelp' : 'fire:criticalThresholdHelp')}
                    </p>
                  </div>
                </div>

                {item.unit === 'PPM' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      {t('fire:ppmHysteresisLabel')}
                      <input
                        type="number" min={0} step="any" disabled={!isOwner}
                        value={Number.isFinite(item.hysteresis) ? item.hysteresis : ''}
                        onChange={e => handleFieldChange(item.metricType, 'hysteresis', e.target.value === '' ? NaN : Number(e.target.value))}
                        className="ml-2 w-28 rounded-xl border border-slate-300 bg-white px-2 py-1"
                      />
                    </label>
                    <p className="mt-1 text-[10px] font-normal text-slate-500">{t('fire:ppmHysteresisHelp')}</p>
                  </div>
                )}

                {/* Validation Warnings */}
                {isWarningInvalid && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-[11px] font-bold flex items-center space-x-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>{t('fire:ruleCriticalMustBeHigher')}</span>
                  </div>
                )}
                {isRangeInvalid && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center space-x-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{t('fire:ruleMustBeWithinRange')} ({item.minimum} - {item.maximum} {displayUnit})</span>
                  </div>
                )}
              </div>

              {/* Card Footer: Action Save Button (Chỉ OWNER) */}
              {isOwner && (
                <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-medium">
                    {!item.thresholdId ? (isVI ? 'Chưa bật cảnh báo tự động' : 'Alerts not saved yet') : hasChanges ? (isVI ? 'Chưa lưu thay đổi' : 'Unsaved changes') : item.enabled ? (
                      <span className="text-emerald-700 font-bold flex items-center space-x-1">
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>{t('fire:monitoringEnabled')}</span>
                      </span>
                    ) : (
                      <span className="text-slate-400">{t('fire:monitoringDisabled')}</span>
                    )}
                  </span>

                  <button
                    type="button"
                    disabled={isSavingThis || hasMissingThreshold || isWarningInvalid || isRangeInvalid}
                    onClick={() => handleRequestSave(item)}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold shadow-sm transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 ${
                      hasChanges 
                        ? 'bg-blue-600 hover:bg-blue-700 text-white ring-2 ring-blue-300 ring-offset-1' 
                        : 'bg-slate-800 hover:bg-slate-900 text-white'
                    }`}
                  >
                    {isSavingThis ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{t('fire:btnSaving')}</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>{t('fire:btnSave')}</span>
                        {hasChanges && (
                          <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse ml-0.5" title={t('fire:hasUnsavedChanges')}></span>
                        )}
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 4. GUIDELINES & FAQ ACCORDION (DỄ HIỂU CHO ĐẠI ĐA SỐ NGƯỜI DÙNG) */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowFaq(!showFaq)}
          className="w-full p-5 text-left flex items-center justify-between hover:bg-slate-50 transition cursor-pointer"
        >
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-extrabold text-slate-900">
                {t('fire:guideTitle')}
              </h3>
              <p className="text-[11px] text-slate-500">
                {t('fire:guideSubtitle')}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-blue-600">
            {showFaq ? t('fire:hideDetails') : t('fire:viewDetails')}
          </span>
        </button>

        {showFaq && (
          <div className="p-6 pt-2 border-t border-slate-100 space-y-4 text-xs leading-relaxed text-slate-600 bg-slate-50/50">
            <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-1">
              <h4 className="font-bold text-amber-950 flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>
                <span>{t('fire:guideWarningTitle')}</span>
              </h4>
              <p className="text-[11px] text-amber-900 pl-4">
                {t('fire:guideWarningText')}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-red-50/60 border border-red-200/80 space-y-1">
              <h4 className="font-bold text-red-950 flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block"></span>
                <span>{t('fire:guideCriticalTitle')}</span>
              </h4>
              <p className="text-[11px] text-red-900 pl-4">
                {t('fire:guideCriticalText')}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200/80 space-y-1">
              <h4 className="font-bold text-blue-950 flex items-center space-x-1.5">
                <Info className="w-3.5 h-3.5 text-blue-600 inline" />
                <span>{t('fire:guideRuleTitle')}</span>
              </h4>
              <p className="text-[11px] text-blue-900 pl-5">
                {t('fire:guideRuleText')}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 5. MODAL SO SÁNH THAY ĐỔI CỦA 1 CẢM BIẾN (COMPARISON MODAL) */}
      {comparingSensor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header Modal */}
            <div className="p-6 pb-4 border-b border-slate-100 flex items-start justify-between">
              <div className="flex items-center space-x-3.5">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-2xs ${comparingSensor.iconBg} ${comparingSensor.iconColor} border-slate-100 shrink-0`}>
                  {React.createElement(comparingSensor.icon, { className: "w-6 h-6" })}
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {t(comparingSensor.nameKey)}
                    </h3>
                    {!isVI && (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${comparingSensor.badgeColor}`}>
                        {comparingSensor.sensorType}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium">
                    {t('fire:comparisonModalTitle')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setComparingSensor(null)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Nội dung so sánh Trước vs Sau */}
            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-500 text-[11px] leading-relaxed">
                {t('fire:comparisonModalSubtitle')}
              </p>

              {(() => {
                const orig = originalSensors.find(s => s.metricType === comparingSensor.metricType);
                const prevWarning = orig?.warningThreshold ?? comparingSensor.warningThreshold;
                const prevCritical = orig?.criticalThreshold ?? comparingSensor.criticalThreshold;
                const prevEnabled = orig?.enabled ?? comparingSensor.enabled;

                const diffWarning = comparingSensor.warningThreshold - prevWarning;
                const diffCritical = comparingSensor.criticalThreshold - prevCritical;

                // Tỉ lệ phần trăm cho thanh preview
                const modalUnit = unitLabel(comparingSensor.unit, isVI);
                const totalSpan = comparingSensor.maximum - comparingSensor.minimum || 100;
                const warningPct = Math.min(100, Math.max(0, ((comparingSensor.warningThreshold - comparingSensor.minimum) / totalSpan) * 100));
                const criticalPct = Math.min(100, Math.max(0, ((comparingSensor.criticalThreshold - comparingSensor.minimum) / totalSpan) * 100));

                return (
                  <>
                    {/* BẢNG SO SÁNH THÔNG SỐ */}
                    <div className="rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100 bg-slate-50/50">
                      
                      {/* Row 1: Trạng thái giám sát */}
                      <div className="p-3.5 flex items-center justify-between">
                        <span className="font-bold text-slate-700">
                          {t('fire:monitoringStatusParam')}
                        </span>
                        <div className="flex items-center space-x-2 font-mono">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            prevEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                          }`}>
                            {!orig?.thresholdId ? (isVI ? 'Chưa lưu' : 'Not saved') : prevEnabled ? t('fire:monitoringEnabled') : t('fire:monitoringDisabled')}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            comparingSensor.enabled ? 'bg-emerald-100 text-emerald-800 ring-2 ring-emerald-400' : 'bg-slate-200 text-slate-600'
                          }`}>
                            {comparingSensor.enabled ? t('fire:monitoringEnabled') : t('fire:monitoringDisabled')}
                          </span>
                        </div>
                      </div>

                      {/* Row 2: Ngưỡng Cảnh Báo Sớm (Vàng) */}
                      <div className="p-3.5 flex items-center justify-between">
                        <div className="flex items-center space-x-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>
                          <span className="font-bold text-slate-700">
                            {t('fire:earlyWarningParam')}
                          </span>
                        </div>
                        <div className="flex items-center space-x-2 font-mono font-bold">
                          <span className="text-slate-500">
                            {orig?.thresholdId ? `${prevWarning} ${modalUnit}` : '—'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                            {comparingSensor.warningThreshold} {modalUnit}
                          </span>
                          {!orig?.thresholdId ? null : diffWarning !== 0 ? (
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold ${
                              diffWarning > 0 ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-blue-900'
                            }`}>
                              {diffWarning > 0 ? `+${diffWarning}` : diffWarning}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-normal">
                              ({t('fire:noChange')})
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Row 3: Ngưỡng Báo Động Nguy Cấp (Đỏ) */}
                      <div className="p-3.5 flex items-center justify-between">
                        <div className="flex items-center space-x-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block"></span>
                          <span className="font-bold text-slate-700">
                            {t(comparingSensor.metricType === 'AIR_QUALITY_PPM' ? 'fire:highThresholdLabel' : 'fire:criticalAlarmParam')}
                          </span>
                        </div>
                        <div className="flex items-center space-x-2 font-mono font-bold">
                          <span className="text-slate-500">
                            {orig?.thresholdId ? `${prevCritical} ${modalUnit}` : '—'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-red-800 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                            {comparingSensor.criticalThreshold} {modalUnit}
                          </span>
                          {!orig?.thresholdId ? null : diffCritical !== 0 ? (
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold ${
                              diffCritical > 0 ? 'bg-red-100 text-red-900' : 'bg-blue-100 text-blue-900'
                            }`}>
                              {diffCritical > 0 ? `+${diffCritical}` : diffCritical}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-normal">
                              ({t('fire:noChange')})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* XEM TRƯỚC DẢI ĐO MỚI */}
                    <div className="space-y-1.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                      <span className="text-[11px] font-bold text-slate-500 block">
                        {t('fire:previewNewRange')}
                      </span>
                      <div className="h-2.5 w-full bg-slate-200 rounded-full overflow-hidden flex relative">
                        <div style={{ width: `${warningPct}%` }} className="bg-emerald-500 h-full" />
                        <div style={{ width: `${Math.max(0, criticalPct - warningPct)}%` }} className="bg-amber-400 h-full" />
                        <div style={{ width: `${Math.max(0, 100 - criticalPct)}%` }} className="bg-red-500 h-full" />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold pt-0.5">
                        <span className="text-emerald-700">&lt; {comparingSensor.warningThreshold} {modalUnit}</span>
                        <span className="text-amber-700">{comparingSensor.warningThreshold} - {comparingSensor.criticalThreshold} {modalUnit}</span>
                        <span className="text-red-700">{comparingSensor.unit === 'PPM' ? '≥' : '>'} {comparingSensor.criticalThreshold} {modalUnit}</span>
                      </div>
                    </div>

                    {/* TÓM TẮT TÁC ĐỘNG AN TOÀN */}
                    <div className="p-3.5 rounded-2xl bg-blue-50/80 border border-blue-200 text-blue-900 text-[11px] font-medium leading-relaxed flex items-start space-x-2">
                      <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <span>
                        {t('fire:safetyImpactSummary', {
                          warning: comparingSensor.warningThreshold,
                          critical: comparingSensor.criticalThreshold,
                          unit: modalUnit
                        })}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Footer Buttons */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end space-x-2.5">
              <button
                type="button"
                onClick={() => setComparingSensor(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                {t('fire:btnCancel')}
              </button>
              <button
                type="button"
                disabled={savingMetric === comparingSensor.metricType}
                onClick={handleConfirmSave}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-sm transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingMetric === comparingSensor.metricType ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('fire:btnSaving')}</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{t('fire:btnConfirmSave')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL KHÔI PHỤC CHUẨN (RESET TO DEFAULTS MODAL) */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-6 pb-4 border-b border-slate-100 flex items-start justify-between">
              <div className="flex items-center space-x-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {t('fire:resetModalTitle')}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t('fire:resetModalSubtitle')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-3 text-xs max-h-80 overflow-y-auto">
              {(() => {
                const sensorsWithResetChanges = sensors.map(curr => {
                  const def = DEFAULT_STANDARD_SENSORS.find(d => d.metricType === curr.metricType);
                  if (!def || !Number.isFinite(def.warningThreshold)) return null;
                  const hasDiff = curr.warningThreshold !== def.warningThreshold ||
                                  curr.criticalThreshold !== def.criticalThreshold ||
                                  curr.enabled !== def.enabled;
                  return hasDiff ? { curr, def } : null;
                }).filter(Boolean) as { curr: LocalSensorItem; def: LocalSensorItem }[];

                if (sensorsWithResetChanges.length === 0) {
                  return (
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-center font-bold">
                      {t('fire:resetAllAreStandard')}
                    </div>
                  );
                }

                return (
                  <>
                    <p className="text-slate-500 text-[11px] font-semibold">
                      {t('fire:sensorsWillBeReset')}
                    </p>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/50">
                      {sensorsWithResetChanges.map(({ curr, def }) => {
                        const IconComp = curr.icon;
                        return (
                          <div key={curr.metricType} className="p-3.5 flex items-center justify-between">
                            <div className="flex items-center space-x-2.5">
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${curr.iconBg} ${curr.iconColor} border-slate-200`}>
                                <IconComp className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="font-bold text-slate-900 leading-tight">
                                  {t(curr.nameKey)}
                                </p>
                                {!isVI && (
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    {curr.sensorType}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="text-right text-[11px] font-mono space-y-0.5">
                              <div className="text-slate-500">
                                <span className="text-amber-700 font-bold">{curr.warningThreshold}</span> / <span className="text-red-700 font-bold">{curr.criticalThreshold}</span> {unitLabel(curr.unit, isVI)}
                              </div>
                              <div className="text-blue-600 font-extrabold flex items-center justify-end space-x-1">
                                <ArrowRight className="w-3 h-3 inline" />
                                <span>{def.warningThreshold} / {def.criticalThreshold} {unitLabel(def.unit, isVI)}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end space-x-2.5">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                {t('fire:btnCancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmResetDefaults}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shadow-sm transition flex items-center space-x-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('fire:btnConfirmReset')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export { FireMatrixView as FireMatrixPage };
