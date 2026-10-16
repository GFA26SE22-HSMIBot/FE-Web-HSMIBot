import React, { useState, useEffect, useCallback } from 'react';
import { 
  Flame, 
  Thermometer, 
  Wind, 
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
  Sparkles
} from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { Language } from '../../../types';
import { 
  HouseDetail, 
  SensorMetric, 
  SensorThresholdView, 
  SensorThresholdWrite, 
  houseApi 
} from '../../../services';

interface FireMatrixViewProps {
  lang: Language;
  selectedHouse?: HouseDetail | null;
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
  enabled: boolean;
  thresholdId?: number;
  isCustomFromBackend?: boolean;
}

// Danh mục cảm biến tiêu chuẩn khi backend chưa cung cấp hoặc dùng làm mẫu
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
    sensorType: 'THERMAL_IR',
    minimum: 0,
    maximum: 150,
    warningThreshold: 45,
    criticalThreshold: 60,
    enabled: true,
  },
  {
    metricType: 'SMOKE',
    nameKey: 'fire:sensorSmokeName',
    descKey: 'fire:sensorSmokeDesc',
    icon: Wind,
    iconBg: 'bg-sky-50',
    iconColor: 'text-sky-600',
    badgeColor: 'bg-sky-100 text-sky-800 border-sky-300',
    unit: 'PPM',
    sensorType: 'MQ2_GAS',
    minimum: 0,
    maximum: 5000,
    warningThreshold: 200,
    criticalThreshold: 500,
    enabled: true,
  },
  {
    metricType: 'FLAME',
    nameKey: 'fire:sensorFlameName',
    descKey: 'fire:sensorFlameDesc',
    icon: Flame,
    iconBg: 'bg-red-50',
    iconColor: 'text-red-600',
    badgeColor: 'bg-red-100 text-red-800 border-red-300',
    unit: 'LUX',
    sensorType: 'OPTICAL_FLAME',
    minimum: 0,
    maximum: 1000,
    warningThreshold: 100,
    criticalThreshold: 300,
    enabled: true,
  },
  {
    metricType: 'GAS_CO',
    nameKey: 'fire:sensorGasCoName',
    descKey: 'fire:sensorGasCoDesc',
    icon: AlertTriangle,
    iconBg: 'bg-purple-50',
    iconColor: 'text-purple-600',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-300',
    unit: 'PPM',
    sensorType: 'MQ7_CO',
    minimum: 0,
    maximum: 1000,
    warningThreshold: 30,
    criticalThreshold: 70,
    enabled: true,
  }
];

export const FireMatrixView: React.FC<FireMatrixViewProps> = ({ lang, selectedHouse }) => {
  const { t } = useAppTranslation();
  const isOwner = selectedHouse?.membership.role === 'OWNER';

  // State
  const [sensors, setSensors] = useState<LocalSensorItem[]>(DEFAULT_STANDARD_SENSORS);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [savingMetric, setSavingMetric] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [hasHardwareCatalog, setHasHardwareCatalog] = useState<boolean>(false);
  const [showFaq, setShowFaq] = useState<boolean>(false);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  // Tải dữ liệu từ BE: Sensor Metrics & Saved Thresholds
  const loadSensorData = useCallback(async () => {
    if (!selectedHouse) return;
    setIsLoading(true);

    try {
      const houseId = selectedHouse.house.houseId;

      // Gọi đồng thời 2 API
      const [metricsRes, thresholdsRes] = await Promise.allSettled([
        houseApi.getSensorMetrics(houseId),
        houseApi.getSensorThresholds(houseId),
      ]);

      const beMetrics: Record<string, SensorMetric> = 
        metricsRes.status === 'fulfilled' ? metricsRes.value : {};
      const beThresholds: SensorThresholdView[] = 
        thresholdsRes.status === 'fulfilled' ? thresholdsRes.value : [];

      const metricsCount = Object.keys(beMetrics).length;
      setHasHardwareCatalog(metricsCount > 0);

      // Xây dựng danh sách cảm biến hiển thị
      // 1. Khởi tạo từ danh mục tiêu chuẩn
      let mergedList: LocalSensorItem[] = DEFAULT_STANDARD_SENSORS.map(std => {
        const beMeta = beMetrics[std.metricType];
        return {
          ...std,
          unit: beMeta?.unit || std.unit,
          sensorType: beMeta?.sensorType || std.sensorType,
          minimum: beMeta?.minimum !== undefined ? Number(beMeta.minimum) : std.minimum,
          maximum: beMeta?.maximum !== undefined ? Number(beMeta.maximum) : std.maximum,
        };
      });

      // 2. Nếu BE có thêm các metric khác không nằm trong danh mục mặc định
      Object.entries(beMetrics).forEach(([key, meta]) => {
        const found = mergedList.find(s => s.metricType === key);
        if (!found) {
          mergedList.push({
            metricType: key,
            nameKey: key,
            descKey: 'fire:sensorDefaultDesc',
            icon: Activity,
            iconBg: 'bg-slate-50',
            iconColor: 'text-slate-600',
            badgeColor: 'bg-slate-100 text-slate-800 border-slate-300',
            unit: meta.unit,
            sensorType: meta.sensorType,
            minimum: Number(meta.minimum),
            maximum: Number(meta.maximum),
            warningThreshold: Math.round(Number(meta.minimum) + (Number(meta.maximum) - Number(meta.minimum)) * 0.4),
            criticalThreshold: Math.round(Number(meta.minimum) + (Number(meta.maximum) - Number(meta.minimum)) * 0.7),
            enabled: true,
            isCustomFromBackend: true,
          });
        }
      });

      // 3. Gắn các ngưỡng đã lưu từ backend (nếu có)
      beThresholds.forEach(tView => {
        const match = mergedList.find(s => s.metricType === tView.metricType);
        if (match && tView.configuration) {
          match.thresholdId = tView.thresholdId;
          match.warningThreshold = Number(tView.configuration.warningThreshold);
          match.criticalThreshold = Number(tView.configuration.criticalThreshold);
          match.unit = tView.configuration.unit || match.unit;
          match.enabled = Boolean(tView.configuration.enabled);
        }
      });

      // 4. Nạp cấu hình lưu thử nghiệm (drafts) nếu có
      try {
        const draftStr = localStorage.getItem(`hsmibot_sensor_drafts_${selectedHouse.house.houseId}`);
        if (draftStr) {
          const drafts: Record<string, { warningThreshold: number; criticalThreshold: number; enabled: boolean }> = JSON.parse(draftStr);
          mergedList.forEach(item => {
            if (drafts[item.metricType] && !item.thresholdId) {
              item.warningThreshold = drafts[item.metricType].warningThreshold;
              item.criticalThreshold = drafts[item.metricType].criticalThreshold;
              item.enabled = drafts[item.metricType].enabled;
            }
          });
        }
      } catch (e) {
        // ignore
      }

      setSensors(mergedList);
    } catch (err: any) {
      console.warn('Lỗi tải dữ liệu cảm biến:', err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedHouse]);

  useEffect(() => {
    loadSensorData();
  }, [loadSensorData]);

  // Cập nhật giá trị một trường của cảm biến trong local state
  const handleFieldChange = (
    metricType: string, 
    field: 'warningThreshold' | 'criticalThreshold' | 'enabled', 
    val: number | boolean
  ) => {
    setSensors(prev => prev.map(item => {
      if (item.metricType === metricType) {
        return { ...item, [field]: val };
      }
      return item;
    }));
  };

  // Lưu cấu hình một cảm biến lên BE
  const handleSaveSensor = async (item: LocalSensorItem) => {
    if (!selectedHouse) return;
    if (!isOwner) {
      showToast(t('fire:memberPermissionNotice'), 'info');
      return;
    }

    // Validation cơ bản phía client
    if (item.warningThreshold >= item.criticalThreshold) {
      showToast(t('fire:ruleCriticalMustBeHigher'), 'error');
      return;
    }

    if (item.warningThreshold < item.minimum || item.criticalThreshold > item.maximum) {
      showToast(`${t('fire:ruleMustBeWithinRange')} (${item.minimum} - ${item.maximum} ${item.unit})`, 'error');
      return;
    }

    setSavingMetric(item.metricType);
    try {
      const payload: SensorThresholdWrite = {
        warningThreshold: item.warningThreshold,
        criticalThreshold: item.criticalThreshold,
        unit: item.unit,
        enabled: item.enabled,
      };

      const updated = await houseApi.updateSensorThreshold(
        selectedHouse.house.houseId, 
        item.metricType, 
        payload
      );

      // Cập nhật lại thresholdId nếu mới tạo
      setSensors(prev => prev.map(s => {
        if (s.metricType === item.metricType) {
          return {
            ...s,
            thresholdId: updated.thresholdId,
            warningThreshold: Number(updated.configuration.warningThreshold),
            criticalThreshold: Number(updated.configuration.criticalThreshold),
            enabled: updated.configuration.enabled,
          };
        }
        return s;
      }));

      // Xóa draft nếu đã lưu thành công lên BE
      try {
        const draftKey = `hsmibot_sensor_drafts_${selectedHouse.house.houseId}`;
        const currentDrafts = JSON.parse(localStorage.getItem(draftKey) || '{}');
        delete currentDrafts[item.metricType];
        localStorage.setItem(draftKey, JSON.stringify(currentDrafts));
      } catch (e) {
        // ignore
      }

      showToast(t('fire:saveSuccess'), 'success');
    } catch (err: any) {
      const msg: string = err?.message || '';
      if (msg.includes('SENSOR_METRIC_NOT_CONFIGURED')) {
        // Lưu tạm vào localStorage để người dùng không bị mất giá trị vừa nhập khi robot chưa chốt phần cứng
        try {
          const draftKey = `hsmibot_sensor_drafts_${selectedHouse.house.houseId}`;
          const currentDrafts = JSON.parse(localStorage.getItem(draftKey) || '{}');
          currentDrafts[item.metricType] = {
            warningThreshold: item.warningThreshold,
            criticalThreshold: item.criticalThreshold,
            enabled: item.enabled,
          };
          localStorage.setItem(draftKey, JSON.stringify(currentDrafts));
        } catch (e) {
          // ignore
        }
        showToast(t('fire:notConfiguredNotice'), 'info');
      } else {
        showToast(msg || t('fire:saveFailed'), 'error');
      }
    } finally {
      setSavingMetric(null);
    }
  };

  // Khôi phục tất cả về giá trị an toàn chuẩn ban đầu
  const handleResetDefaults = () => {
    if (selectedHouse) {
      try {
        localStorage.removeItem(`hsmibot_sensor_drafts_${selectedHouse.house.houseId}`);
      } catch (e) {
        // ignore
      }
    }
    setSensors(prev => prev.map(item => {
      const defaultItem = DEFAULT_STANDARD_SENSORS.find(d => d.metricType === item.metricType);
      if (defaultItem) {
        return {
          ...item,
          warningThreshold: defaultItem.warningThreshold,
          criticalThreshold: defaultItem.criticalThreshold,
          enabled: true,
        };
      }
      return item;
    }));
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
      
      {/* TOAST NOTIFICATION - Đặt ở góc dưới bên phải để không bao giờ bị đè lên các nút ở Header */}
      {toastMessage && (
        <div className={`fixed bottom-8 right-8 z-50 px-4 py-3 rounded-2xl shadow-2xl border flex items-center space-x-3 text-xs font-bold animate-in fade-in slide-in-from-bottom-3 duration-200 ${
          toastMessage.type === 'success' 
            ? 'bg-slate-900 text-white border-emerald-500/50' 
            : toastMessage.type === 'error'
            ? 'bg-red-950 text-white border-red-500/50'
            : 'bg-slate-900 text-white border-blue-500/50'
        }`}>
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : toastMessage.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-blue-400 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* 1. HEADER BAR */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-2xs">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-md shadow-orange-500/20">
            <Flame className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2.5">
              <h1 className="text-lg font-black text-slate-900 tracking-tight">
                {t('fire:fireHubTitle')}
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                isOwner 
                  ? 'bg-blue-50 text-blue-700 border-blue-200' 
                  : 'bg-purple-50 text-purple-700 border-purple-200'
              }`}>
                {isOwner ? t('fire:roleOwnerBadge') : t('fire:roleMemberBadge')}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl font-medium">
              {t('fire:fireHubSubtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            type="button"
            onClick={loadSensorData}
            disabled={isLoading}
            title={t('fire:btnReload')}
            className="p-2.5 bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition flex items-center space-x-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('fire:btnResetDefaults')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. STATS & STATUS SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        
        {/* Card 1: Safe Status */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              {t('fire:monitoringStatus')}
            </span>
            <span className="text-base font-black text-slate-900 block leading-tight">
              {t('fire:systemStatusNormal')}
            </span>
            <span className="text-[11px] text-emerald-600 font-semibold mt-0.5 block">
              {t('fire:systemStatusNormalDesc')}
            </span>
          </div>
        </div>

        {/* Card 2: Active Sensors */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
            <Sliders className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              {t('fire:activeSensors')}
            </span>
            <span className="text-base font-black text-slate-900 block leading-tight">
              {activeCount} / {sensors.length} {t('fire:totalSensors').toLowerCase()}
            </span>
            <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
              {activeCount === sensors.length 
                ? t('fire:allSensorsActive') 
                : t('fire:sensorsInactiveCount', { count: sensors.length - activeCount })}
            </span>
          </div>
        </div>

        {/* Card 3: Hardware Catalog Status */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              {t('fire:hardwareCatalog')}
            </span>
            <span className="text-base font-black text-slate-900 block leading-tight">
              {hasHardwareCatalog ? t('fire:hardwareConfirmed') : t('fire:hardwareUnconfirmed')}
            </span>
            <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
              {hasHardwareCatalog ? t('fire:hardwareLinkedDesc') : t('fire:standardCatalogDesc')}
            </span>
          </div>
        </div>
      </div>

      {/* BANNER THÔNG BÁO CHO MEMBER */}
      {!isOwner && (
        <div className="p-4 rounded-2xl bg-purple-50/80 border border-purple-200 text-purple-900 text-xs flex items-center space-x-3">
          <Lock className="w-4 h-4 text-purple-600 shrink-0" />
          <span className="font-semibold">{t('fire:memberPermissionNotice')}</span>
        </div>
      )}

      {/* 3. SENSOR THRESHOLD CONFIGURATION CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {sensors.map((item) => {
          const IconComponent = item.icon;
          const isWarningInvalid = item.warningThreshold >= item.criticalThreshold;
          const isRangeInvalid = item.warningThreshold < item.minimum || item.criticalThreshold > item.maximum;
          const isSavingThis = savingMetric === item.metricType;

          // Tính tỉ lệ phần trăm trên thanh đo trực quan
          const totalSpan = item.maximum - item.minimum || 100;
          const warningPct = Math.min(100, Math.max(0, ((item.warningThreshold - item.minimum) / totalSpan) * 100));
          const criticalPct = Math.min(100, Math.max(0, ((item.criticalThreshold - item.minimum) / totalSpan) * 100));

          const displayName = t(item.nameKey) !== item.nameKey ? t(item.nameKey) : item.metricType;
          const displayDesc = t(item.descKey) !== item.descKey ? t(item.descKey) : '';

          return (
            <div 
              key={item.metricType}
              className={`bg-white rounded-3xl border transition-all duration-200 overflow-hidden shadow-2xs flex flex-col justify-between ${
                item.enabled ? 'border-slate-200/90' : 'border-slate-200/60 opacity-80'
              }`}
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
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold ${item.badgeColor}`}>
                          {item.sensorType}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {displayDesc}
                      </p>
                    </div>
                  </div>

                  {/* Toggle On/Off Switch */}
                  <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                    <input
                      type="checkbox"
                      disabled={!isOwner}
                      checked={item.enabled}
                      onChange={(e) => handleFieldChange(item.metricType, 'enabled', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5.5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-emerald-600 disabled:opacity-50"></div>
                  </label>
                </div>

                {/* Dải đo phần cứng & Đơn vị */}
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-100">
                  <span>{t('fire:hardwareRange')}: <strong className="text-slate-800 font-bold">{item.minimum} - {item.maximum} {item.unit}</strong></span>
                  <span>{t('fire:measurementUnit')}: <strong className="text-slate-800 font-bold">{item.unit}</strong></span>
                </div>

                {/* THANH ĐO TRỰC QUAN (VISUAL GAUGE BAR) */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    <span className="text-emerald-700">● {t('fire:safeZone')} (&lt;{item.warningThreshold})</span>
                    <span className="text-amber-700">● {t('fire:warningZone')} ({item.warningThreshold} - {item.criticalThreshold})</span>
                    <span className="text-red-700">● {t('fire:criticalZone')} (&gt;{item.criticalThreshold})</span>
                  </div>

                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex relative shadow-inner">
                    <div 
                      style={{ width: `${warningPct}%` }}
                      className="bg-emerald-500 h-full transition-all duration-300"
                      title={`${t('fire:safeZone')}: < ${item.warningThreshold} ${item.unit}`}
                    />
                    <div 
                      style={{ width: `${Math.max(0, criticalPct - warningPct)}%` }}
                      className="bg-amber-400 h-full transition-all duration-300"
                      title={`${t('fire:warningZone')}: ${item.warningThreshold} - ${item.criticalThreshold} ${item.unit}`}
                    />
                    <div 
                      style={{ width: `${Math.max(0, 100 - criticalPct)}%` }}
                      className="bg-red-500 h-full transition-all duration-300"
                      title={`${t('fire:criticalZone')}: > ${item.criticalThreshold} ${item.unit}`}
                    />
                  </div>
                </div>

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
                          value={item.warningThreshold}
                          onChange={(e) => handleFieldChange(item.metricType, 'warningThreshold', Number(e.target.value))}
                          className="w-full pl-3.5 pr-20 py-2 bg-white rounded-xl border border-amber-300 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 text-xs font-black text-slate-900 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 select-none">
                          {item.unit}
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
                          {t('fire:criticalThresholdLabel')}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-red-800 bg-red-100 border border-red-300 px-1.5 py-0.5 rounded shrink-0">
                          {t('fire:badgeRed')}
                        </span>
                      </div>
                      <div className="relative mt-1">
                        <input
                          type="number"
                          disabled={!isOwner}
                          value={item.criticalThreshold}
                          onChange={(e) => handleFieldChange(item.metricType, 'criticalThreshold', Number(e.target.value))}
                          className="w-full pl-3.5 pr-20 py-2 bg-white rounded-xl border border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-200 text-xs font-black text-slate-900 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 select-none">
                          {item.unit}
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] text-red-800 leading-tight min-h-[28px] flex items-center">
                      {t('fire:criticalThresholdHelp')}
                    </p>
                  </div>
                </div>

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
                    <span>{t('fire:ruleMustBeWithinRange')} ({item.minimum} - {item.maximum} {item.unit})</span>
                  </div>
                )}
              </div>

              {/* Card Footer: Action Save Button (Chỉ OWNER) */}
              {isOwner && (
                <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-medium">
                    {item.enabled ? (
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
                    disabled={isSavingThis || isWarningInvalid || isRangeInvalid}
                    onClick={() => handleSaveSensor(item)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-extrabold shadow-sm transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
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

    </div>
  );
};

export { FireMatrixView as FireMatrixPage };
