import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Cpu,
  Battery,
  Compass,
  ShieldCheck,
  Home,
  Users,
  Bell,
  Sliders,
  Flame,
  User,
  Save,
  Check,
  AlertTriangle,
  Search,
  Mail,
  Plus,
  Trash2,
  Clock,
  RefreshCw,
  Sparkles,
  ExternalLink,
  ShieldAlert,
  LoaderCircle,
  Eye,
  Lock,
  ArrowLeft,
  ChevronRight,
  ArrowRight,
  X,
} from 'lucide-react';
import { Language } from '../../../types';
import { useAppTranslation } from '../../../i18n';
import { SettingsRobotSkeleton, SettingsRowsSkeleton, ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import { formatDateOnly, formatTimeOnly } from '../../../utils/dateTime';
import { liveRobotText, liveRobotValue } from '../robotSettingsDisplay';
import { personDetectionApi, type PersonDetectionConfig, type PersonWorkerStatus } from '../../../services/personDetectionApi';
import { navigationSpeedApi, type NavigationSpeedConfig } from '../../../services/navigationSpeedApi';
import {
  DEFAULT_NAVIGATION_SPEED,
  draftFromConfig,
  formatActiveMissionSpeedLockCopy,
  hasNavigationSpeedChanges,
  isMissionLockingSpeed,
  navigationSpeedChanges,
  navigationSpeedErrors,
  parseSpeed,
  type NavigationSpeedChange,
  type NavigationSpeedDraft,
  type NavigationSpeedField,
} from '../navigationSpeed';
import {
  getCachedFamilyMembers,
  getCachedFireSensors,
  getCachedHouseRobotsSettings,
  getCachedMissionFirstPage,
  invalidateCachedFamilyMembers,
  prefetchFamilyMembersData,
  prefetchFireSensorsData,
  prefetchHouseRobotsSettingsData,
  setCachedFamilyMembers,
  setCachedFireSensors,
  setCachedHouseRobotsSettings,
} from '../../../services/houseDataCaches';
import { missionApi, type MissionView } from '../../../services/missionApi';
import { REALTIME_EVENT, REALTIME_RESYNC } from '../../../services/realtimeClient';
import {
  HouseDetail,
  houseApi,
  MemberView,
  HouseInvitationView,
  SensorThresholdView,
  SensorMetric,
  SensorThresholdWrite,
  RobotView,
  RobotStatus,
  robotApi,
} from '../../../services';

interface SettingsViewProps {
  lang: Language;
  onLanguageChange?: (lang: Language) => void;
  onOpenProfile?: () => void;
  onOpenMissions?: () => void;
  houses?: HouseDetail[];
  selectedHouse?: HouseDetail | null;
  onSelectHouse?: (house: HouseDetail) => void;
  onHouseUpdated?: (updatedHouse: HouseDetail) => void;
  onHouseLeft?: () => void;
  onOpenCreateHouse?: () => void;
  defaultSubTab?: string;
}

type SettingsCategory = 'robot' | 'house' | 'sensors' | 'members' | 'language' | 'account' | null;

const SENSOR_METRIC_LABELS_VI: Record<string, string> = {
  TEMPERATURE: 'Cảm biến Nhiệt độ',
  HUMIDITY: 'Cảm biến Độ ẩm',
  LPG_PPM: 'Khí gas LPG',
  AIR_QUALITY_PPM: 'CO₂ tương đương',
  GAS: 'Cảm biến Khí Ga',
  GAS_LPG: 'Cảm biến Khí Ga',
  CO: 'Cảm biến Khí CO',
  FLAME: 'Cảm biến Ngọn lửa',
};

const formatSensorMetricLabel = (metricType: string, vi: boolean): string =>
  vi ? (SENSOR_METRIC_LABELS_VI[metricType] || metricType)
    : ({ LPG_PPM: 'LPG gas', AIR_QUALITY_PPM: 'CO₂ equivalent' }[metricType] || metricType);

const formatSensorUnitLabel = (unit: string, vi: boolean): string => {
  if (!vi) return unit;
  if (unit === 'CELSIUS') return '°C';
  if (unit === 'PERCENT') return '%';
  if (unit === 'PPM') return 'ppm';
  if (unit === 'ADC_COUNT') return 'chỉ số cảm biến';
  return unit;
};

const supportedThresholds = (list: SensorThresholdView[]) =>
  list.filter(({ metricType }) => !['SMOKE', 'SMOKE_PPM', 'AIR_QUALITY'].includes(metricType));

const buildThresholdEdits = (list: SensorThresholdView[]): Record<string, SensorThresholdWrite> => {
  const initialEdits: Record<string, SensorThresholdWrite> = {};
  supportedThresholds(list).forEach(t => {
    initialEdits[t.metricType] = {
      warningThreshold: t.configuration.warningThreshold,
      criticalThreshold: t.configuration.criticalThreshold,
      unit: t.configuration.unit,
      enabled: t.configuration.enabled,
    };
  });
  return initialEdits;
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  lang,
  onLanguageChange,
  onOpenProfile,
  onOpenMissions,
  houses = [],
  selectedHouse = null,
  onSelectHouse = (_house: HouseDetail) => {},
  onHouseUpdated = (_updated: HouseDetail) => {},
  onHouseLeft = () => {},
  onOpenCreateHouse = () => {},
  defaultSubTab,
}) => {
  const { isVI, setLanguage, currentLang } = useAppTranslation();
  const vi = isVI;

  const houseId = selectedHouse?.house?.houseId ?? (selectedHouse as any)?.houseId ?? null;
  const isOwner =
    selectedHouse?.membership?.role?.toUpperCase() === 'OWNER' ||
    (selectedHouse as any)?.userRole?.toUpperCase() === 'OWNER' ||
    (selectedHouse as any)?.role?.toUpperCase() === 'OWNER' ||
    Boolean(!selectedHouse?.membership);

  // Active category: null shows Overview Directory (Windows 11 horizontal cards),
  // a string value shows the dedicated sub-page for that category.
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>(
    defaultSubTab && ['robot', 'house', 'sensors', 'members', 'language', 'account'].includes(defaultSubTab)
      ? (defaultSubTab as SettingsCategory)
      : null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const showToast = (text: string, ok = true) => {
    setToastMessage({ text, ok });
    setTimeout(() => setToastMessage(null), 3000);
  };

  // =========================================================================
  // 1. ROBOT & TELEMETRY STATE (REAL)
  // =========================================================================
  const cachedRobots = houseId ? getCachedHouseRobotsSettings(houseId) : undefined;
  const [robots, setRobots] = useState<RobotView[]>(() => cachedRobots?.robots || []);
  const [robotStatuses, setRobotStatuses] = useState<RobotStatus[]>(() => cachedRobots?.statuses || []);
  const [isLoadingRobots, setIsLoadingRobots] = useState(() => Boolean(houseId && !cachedRobots));
  const [personConfig, setPersonConfig] = useState<PersonDetectionConfig | null>(() => cachedRobots?.personConfig ?? null);
  const [personLoading, setPersonLoading] = useState(() => Boolean(houseId && !cachedRobots));
  const [personSaving, setPersonSaving] = useState(false);
  const [personWorker, setPersonWorker] = useState<PersonWorkerStatus | null>(null);
  const [savedSpeed, setSavedSpeed] = useState<NavigationSpeedDraft>(DEFAULT_NAVIGATION_SPEED);
  const [speedDraft, setSpeedDraft] = useState<NavigationSpeedDraft>(DEFAULT_NAVIGATION_SPEED);
  const [speedLoading, setSpeedLoading] = useState(() => Boolean(houseId));
  const [speedSaving, setSpeedSaving] = useState(false);
  const [speedErrors, setSpeedErrors] = useState<Partial<Record<NavigationSpeedField, string>>>({});
  const [pendingSpeedChanges, setPendingSpeedChanges] = useState<NavigationSpeedChange[] | null>(null);
  const [speedModalError, setSpeedModalError] = useState<string | null>(null);
  const [activeMission, setActiveMission] = useState<Pick<MissionView, 'id' | 'name' | 'status' | 'robotId'> | null>(null);
  const latestRobotsRef = useRef<RobotView[]>(robots);
  latestRobotsRef.current = robots;
  const latestStatusesRef = useRef<RobotStatus[]>(robotStatuses);
  latestStatusesRef.current = robotStatuses;
  const latestPersonConfigRef = useRef<PersonDetectionConfig | null>(personConfig);
  latestPersonConfigRef.current = personConfig;
  const primaryRobot = robots[0] || null;
  const primaryStatus = robotStatuses.find(s => s.robotId === primaryRobot?.robotId) || robotStatuses[0] || null;
  const robotOnline = Boolean(primaryStatus?.online);
  const liveHost = liveRobotValue(robotOnline, primaryStatus?.host ?? null);
  const liveBatteryLevel = liveRobotValue(robotOnline, primaryStatus?.batteryLevel ?? null);
  const livePose = liveRobotValue(robotOnline, primaryStatus?.pose ?? null);

  useEffect(() => {
    if (!houseId) {
      setPersonConfig(null);
      setPersonLoading(false);
      return;
    }
    const entry = getCachedHouseRobotsSettings(houseId);
    if (entry) {
      setPersonConfig(entry.personConfig);
      setPersonLoading(false);
    } else {
      setPersonConfig(null);
      setPersonLoading(true);
    }
    let active = true;
    personDetectionApi.get(houseId).then(value => {
      if (!active) return;
      setPersonConfig(value);
      setCachedHouseRobotsSettings(houseId, {
        robots: latestRobotsRef.current,
        statuses: latestStatusesRef.current,
        personConfig: value,
        cachedAt: Date.now(),
      });
    }).catch(() => {
      if (active) showToast(vi ? 'Không thể tải trạng thái giám sát người.' : 'Could not load person monitoring status.', false);
    }).finally(() => { if (active) setPersonLoading(false); });
    return () => { active = false; };
  }, [houseId]);

  useEffect(() => {
    if (!houseId) {
      setSavedSpeed(DEFAULT_NAVIGATION_SPEED);
      setSpeedDraft(DEFAULT_NAVIGATION_SPEED);
      setSpeedLoading(false);
      setSpeedErrors({});
      setPendingSpeedChanges(null);
      setSpeedModalError(null);
      return;
    }
    let active = true;
    setSpeedLoading(true);
    navigationSpeedApi.get(houseId).then(value => {
      if (!active) return;
      const draft = draftFromConfig(value);
      setSavedSpeed(draft);
      setSpeedDraft(draft);
      setSpeedErrors({});
      setPendingSpeedChanges(null);
      setSpeedModalError(null);
    }).catch(() => {
      if (active) showToast(vi ? 'Không thể tải tốc độ nhiệm vụ.' : 'Could not load mission speeds.', false);
    }).finally(() => { if (active) setSpeedLoading(false); });
    return () => { active = false; };
  }, [houseId]);

  const activeRobotId = primaryRobot?.robotId ?? primaryStatus?.robotId ?? null;
  const pickLockingMission = useCallback((rows: MissionView[]) => {
    return rows.find(m =>
      isMissionLockingSpeed(m.status)
      && (activeRobotId == null || m.robotId === activeRobotId),
    ) ?? null;
  }, [activeRobotId]);

  const syncActiveMission = useCallback(async () => {
    if (!houseId) {
      setActiveMission(null);
      return;
    }
    try {
      const page = await missionApi.list(houseId, { page: 0, size: 10 });
      const match = pickLockingMission(page.content || []);
      setActiveMission(match ? { id: match.id, name: match.name, status: match.status, robotId: match.robotId } : null);
    } catch {
      // Keep last known active mission state on transient fetch error
    }
  }, [houseId, pickLockingMission]);

  useEffect(() => {
    if (!houseId) {
      setActiveMission(null);
      return;
    }
    const cached = getCachedMissionFirstPage(`${houseId}_missions_0_____`);
    if (cached?.data?.content) {
      const match = pickLockingMission(cached.data.content);
      setActiveMission(match ? { id: match.id, name: match.name, status: match.status, robotId: match.robotId } : null);
    }
    let alive = true;
    let inflight = false;
    const refresh = () => {
      if (!alive || inflight) return;
      inflight = true;
      void missionApi.list(houseId, { page: 0, size: 10 })
        .then(page => {
          if (!alive) return;
          const match = pickLockingMission(page.content || []);
          setActiveMission(match ? { id: match.id, name: match.name, status: match.status, robotId: match.robotId } : null);
        })
        .catch(() => undefined)
        .finally(() => { inflight = false; });
    };
    refresh();
    if (typeof window === 'undefined') {
      return () => { alive = false; };
    }
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<{ eventType?: string }>).detail;
      if (detail?.eventType?.startsWith('mission.')) {
        refresh();
      }
    };
    const onResync = () => refresh();
    window.addEventListener(REALTIME_EVENT, onRealtime);
    window.addEventListener(REALTIME_RESYNC, onResync);
    return () => {
      alive = false;
      window.removeEventListener(REALTIME_EVENT, onRealtime);
      window.removeEventListener(REALTIME_RESYNC, onResync);
    };
  }, [houseId, pickLockingMission]);

  useEffect(() => {
    if (houseId && robotOnline && primaryStatus?.navigation?.armed && !activeMission) {
      void syncActiveMission();
    }
  }, [houseId, robotOnline, primaryStatus?.navigation?.armed, activeMission, syncActiveMission]);

  useEffect(() => {
    if (!pendingSpeedChanges || speedSaving || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPendingSpeedChanges(null);
        setSpeedModalError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingSpeedChanges, speedSaving]);

  const isRobotRunningMission = Boolean(activeMission) || Boolean(robotOnline && primaryStatus?.navigation?.armed);
  const hasSpeedChanges = useMemo(
    () => !speedLoading && hasNavigationSpeedChanges(savedSpeed, speedDraft),
    [speedLoading, savedSpeed, speedDraft],
  );
  const speedChangeMap = useMemo(
    () => new Map(navigationSpeedChanges(savedSpeed, speedDraft, vi).map(item => [item.field, item])),
    [savedSpeed, speedDraft, vi],
  );
  const speedLockCopy = useMemo(
    () => formatActiveMissionSpeedLockCopy(activeMission, vi),
    [activeMission, vi],
  );
  const speedInputsDisabled = !isOwner || isRobotRunningMission || speedSaving;

  useEffect(() => {
    if (!houseId || !primaryRobot?.robotId || !personConfig?.enabled) {
      setPersonWorker(null);
      return;
    }
    let active = true;
    const refresh = () => personDetectionApi.status(houseId, primaryRobot.robotId)
      .then(value => { if (active) setPersonWorker(value); })
      .catch(() => { if (active) setPersonWorker(null); });
    void refresh();
    const timer = setInterval(refresh, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [houseId, primaryRobot?.robotId, personConfig?.enabled]);

  const updateSpeedField = (field: NavigationSpeedField, value: string) => {
    if (speedInputsDisabled) return;
    setSpeedDraft(current => ({ ...current, [field]: value }));
    setSpeedErrors(current => ({ ...current, [field]: undefined }));
  };

  const handleRequestSaveNavigationSpeed = () => {
    if (!houseId || !isOwner || speedSaving || isRobotRunningMission) return;
    const errors = navigationSpeedErrors(speedDraft, vi);
    setSpeedErrors(errors);
    if (Object.keys(errors).length > 0) return;
    const changes = navigationSpeedChanges(savedSpeed, speedDraft, vi);
    if (changes.length === 0) return;
    setSpeedModalError(null);
    setPendingSpeedChanges(changes);
  };

  const handleResetNavigationSpeed = () => {
    setSpeedDraft(savedSpeed);
    setSpeedErrors({});
    setPendingSpeedChanges(null);
    setSpeedModalError(null);
  };

  const confirmSaveNavigationSpeed = async () => {
    if (!houseId || !isOwner || speedSaving) return;
    if (isRobotRunningMission) {
      setSpeedModalError(speedLockCopy.title);
      return;
    }
    const errors = navigationSpeedErrors(speedDraft, vi);
    setSpeedErrors(errors);
    if (Object.keys(errors).length > 0) return;
    const payload = {
      normalMaxLinear: parseSpeed(speedDraft.normalMaxLinear) as number,
      normalMaxAngular: parseSpeed(speedDraft.normalMaxAngular) as number,
      restrictedMaxLinear: parseSpeed(speedDraft.restrictedMaxLinear) as number,
      restrictedMaxAngular: parseSpeed(speedDraft.restrictedMaxAngular) as number,
    };
    const changesSnapshot = pendingSpeedChanges ?? navigationSpeedChanges(savedSpeed, speedDraft, vi);
    setSpeedSaving(true);
    setSpeedModalError(null);
    try {
      const saved: NavigationSpeedConfig = await navigationSpeedApi.save(houseId, payload);
      const normalized = draftFromConfig(saved);
      setSavedSpeed(normalized);
      setSpeedDraft(normalized);
      setSpeedErrors({});
      setPendingSpeedChanges(null);
      if (changesSnapshot.length === 1) {
        const c = changesSnapshot[0];
        showToast(
          vi
            ? `Đã lưu: ${c.areaLabel} · ${c.metricLabel} (${c.oldDisplay} → ${c.newDisplay})`
            : `Saved: ${c.areaLabel} · ${c.metricLabel} (${c.oldDisplay} → ${c.newDisplay})`,
        );
      } else if (changesSnapshot.length > 1) {
        showToast(
          vi
            ? `Đã lưu ${changesSnapshot.length} thay đổi tốc độ nhiệm vụ.`
            : `Saved ${changesSnapshot.length} mission speed changes.`,
        );
      } else {
        showToast(vi ? 'Đã lưu tốc độ nhiệm vụ.' : 'Mission speeds saved.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : (vi ? 'Không thể lưu tốc độ nhiệm vụ.' : 'Could not save mission speeds.');
      setSpeedModalError(msg);
      showToast(msg, false);
    } finally {
      setSpeedSaving(false);
    }
  };

  const togglePerson = async () => {
    if (!houseId || !isOwner || !personConfig || personSaving) return;
    setPersonSaving(true);
    try {
      const updatedConfig = await personDetectionApi.setEnabled(houseId, !personConfig.enabled);
      setPersonConfig(updatedConfig);
      setCachedHouseRobotsSettings(houseId, {
        robots: latestRobotsRef.current,
        statuses: latestStatusesRef.current,
        personConfig: updatedConfig,
        cachedAt: Date.now(),
      });
      showToast(vi ? 'Đã cập nhật giám sát người.' : 'Person monitoring updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : (vi ? 'Không thể cập nhật giám sát người.' : 'Could not update person monitoring.'), false);
    } finally { setPersonSaving(false); }
  };

  const loadRobots = useCallback(async () => {
    if (!houseId) return;
    const entry = getCachedHouseRobotsSettings(houseId);
    if (entry) {
      setRobots(entry.robots);
      setRobotStatuses(entry.statuses);
      setIsLoadingRobots(false);
    } else {
      setIsLoadingRobots(true);
    }
    try {
      const [robotList, statusList] = await Promise.all([
        robotApi.listHouseRobots(houseId).catch(() => []),
        robotApi.listHouseRobotStatus(houseId).catch(() => []),
      ]);
      setRobots(robotList);
      setRobotStatuses(statusList);
      setCachedHouseRobotsSettings(houseId, {
        robots: robotList,
        statuses: statusList,
        personConfig: latestPersonConfigRef.current,
        cachedAt: Date.now(),
      });
    } catch {
      // ignore
    } finally {
      setIsLoadingRobots(false);
    }
  }, [houseId]);

  // =========================================================================
  // 2. HOUSE PROFILE STATE (REAL)
  // =========================================================================
  const [houseName, setHouseName] = useState(selectedHouse?.house?.houseName || '');
  const [address, setAddress] = useState(selectedHouse?.house?.address || '');
  const [description, setDescription] = useState(selectedHouse?.house?.description || '');
  const [isSavingHouse, setIsSavingHouse] = useState(false);

  useEffect(() => {
    if (selectedHouse) {
      setHouseName(selectedHouse.house.houseName || '');
      setAddress(selectedHouse.house.address || '');
      setDescription(selectedHouse.house.description || '');
    }
  }, [selectedHouse]);

  const handleSaveHouse = async () => {
    if (!houseId || !isOwner) return;
    if (!houseName.trim()) {
      showToast(vi ? 'Tên ngôi nhà không được để trống.' : 'House name cannot be empty.', false);
      return;
    }
    setIsSavingHouse(true);
    try {
      const updated = await houseApi.updateHouse(houseId, {
        houseName: houseName.trim(),
        address: address.trim() || null,
        description: description.trim() || null,
      });
      if (selectedHouse) {
        const fullUpdated: HouseDetail = {
          ...selectedHouse,
          house: { ...selectedHouse.house, ...updated },
        };
        onHouseUpdated(fullUpdated);
      }
      showToast(vi ? 'Đã lưu thông tin ngôi nhà thành công!' : 'House profile updated successfully!');
    } catch (err: any) {
      showToast(err.message || (vi ? 'Không thể lưu thông tin nhà.' : 'Failed to update house.'), false);
    } finally {
      setIsSavingHouse(false);
    }
  };

  // =========================================================================
  // 4. SENSOR THRESHOLDS STATE (REAL)
  // =========================================================================
  const cachedSensors = houseId ? getCachedFireSensors(houseId) : undefined;
  const [thresholds, setThresholds] = useState<SensorThresholdView[]>(() => supportedThresholds(cachedSensors?.thresholds || []));
  const [metrics, setMetrics] = useState<Record<string, SensorMetric>>(() => cachedSensors?.metrics || {});
  const [isLoadingSensors, setIsLoadingSensors] = useState(() => Boolean(houseId && !cachedSensors));
  const [savingMetric, setSavingMetric] = useState<string | null>(null);
  const [thresholdEdits, setThresholdEdits] = useState<Record<string, SensorThresholdWrite>>(() =>
    buildThresholdEdits(cachedSensors?.thresholds || [])
  );
  const latestMetricsRef = useRef<Record<string, SensorMetric>>(metrics);
  latestMetricsRef.current = metrics;

  const loadSensors = useCallback(async () => {
    if (!houseId) return;
    const entry = getCachedFireSensors(houseId);
    if (entry) {
      setMetrics(entry.metrics);
      setThresholds(supportedThresholds(entry.thresholds));
      setThresholdEdits(buildThresholdEdits(entry.thresholds));
      setIsLoadingSensors(false);
    } else {
      setIsLoadingSensors(true);
    }
    try {
      const [metricData, threshData] = await Promise.all([
        houseApi.getSensorMetrics(houseId).catch(() => ({})),
        houseApi.getSensorThresholds(houseId).catch(() => []),
      ]);
      setMetrics(metricData);
      setThresholds(supportedThresholds(threshData));
      setThresholdEdits(buildThresholdEdits(threshData));
      setCachedFireSensors(houseId, {
        metrics: metricData,
        thresholds: threshData,
        cachedAt: Date.now(),
      });
    } catch {
      // ignore
    } finally {
      setIsLoadingSensors(false);
    }
  }, [houseId]);

  const handleSaveThreshold = async (metricType: string) => {
    if (!houseId || !isOwner || !thresholdEdits[metricType]) return;
    setSavingMetric(metricType);
    try {
      const saved = await houseApi.updateSensorThreshold(houseId, metricType, thresholdEdits[metricType]);
      setThresholds(prev => {
        const next = prev.map(t => (t.metricType === metricType ? saved : t));
        setCachedFireSensors(houseId, {
          metrics: latestMetricsRef.current,
          thresholds: next,
          cachedAt: Date.now(),
        });
        return next;
      });
      showToast(vi ? `Đã lưu ngưỡng ${formatSensorMetricLabel(metricType, true)}!` : `Threshold for ${metricType} saved!`);
    } catch (err: any) {
      showToast(err.message || (vi ? 'Lỗi lưu ngưỡng cảm biến.' : 'Failed to save threshold.'), false);
    } finally {
      setSavingMetric(null);
    }
  };

  const [isSavingAllSensors, setIsSavingAllSensors] = useState(false);

  const handleSaveAllSensors = async () => {
    if (!houseId || !isOwner) return;
    setIsSavingAllSensors(true);
    try {
      const metricKeys = Object.keys(thresholdEdits);
      const updatedMap = new Map<string, SensorThresholdView>();
      for (const m of metricKeys) {
        const saved = await houseApi.updateSensorThreshold(houseId, m, thresholdEdits[m]);
        updatedMap.set(m, saved);
      }
      setThresholds(prev => {
        const next = prev.map(t => updatedMap.get(t.metricType) || t);
        setCachedFireSensors(houseId, {
          metrics: latestMetricsRef.current,
          thresholds: next,
          cachedAt: Date.now(),
        });
        return next;
      });
      showToast(vi ? 'Đã lưu toàn bộ ngưỡng cảm biến!' : 'All sensor thresholds saved!');
    } catch (err: any) {
      showToast(err.message || (vi ? 'Lỗi lưu ngưỡng cảm biến.' : 'Failed to save thresholds.'), false);
    } finally {
      setIsSavingAllSensors(false);
    }
  };

  // =========================================================================
  // 5. MEMBERS & INVITATIONS STATE (REAL)
  // =========================================================================
  const cachedMembers = houseId ? getCachedFamilyMembers(houseId) : undefined;
  const [members, setMembers] = useState<MemberView[]>(() => cachedMembers?.members || []);
  const [invitations, setInvitations] = useState<HouseInvitationView[]>(() => cachedMembers?.invitations || []);
  const [inviteEmail, setInviteEmail] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [isLoadingMembers, setIsLoadingMembers] = useState(() => Boolean(houseId && !cachedMembers));

  const loadMembers = useCallback(async () => {
    if (!houseId) return;
    const entry = getCachedFamilyMembers(houseId);
    if (entry) {
      setMembers(entry.members);
      setInvitations(entry.invitations);
      setIsLoadingMembers(false);
    } else {
      setIsLoadingMembers(true);
    }
    try {
      const [memPage, invPage] = await Promise.all([
        houseApi.listHouseMembers(houseId, 'ACTIVE', 0, 100).catch(() => ({ items: [] as MemberView[] })),
        isOwner
          ? houseApi.listHouseInvitations(houseId, 'PENDING', 0, 100).catch(() => ({ items: [] as HouseInvitationView[] }))
          : Promise.resolve({ items: [] as HouseInvitationView[] }),
      ]);
      const activeMembers = (memPage.items || []).filter(m => m.status === 'ACTIVE');
      const pendingInvites = invPage.items || [];
      setMembers(activeMembers);
      setInvitations(pendingInvites);
      setCachedFamilyMembers(houseId, {
        members: activeMembers,
        invitations: pendingInvites,
        cachedAt: Date.now(),
      });
    } catch {
      // ignore
    } finally {
      setIsLoadingMembers(false);
    }
  }, [houseId, isOwner]);

  const handleInviteMember = async () => {
    if (!houseId || !isOwner || !inviteEmail.trim()) return;
    setIsInviting(true);
    try {
      await houseApi.inviteMember(houseId, { email: inviteEmail.trim() });
      setInviteEmail('');
      invalidateCachedFamilyMembers(houseId);
      showToast(vi ? 'Đã gửi lời mời tham gia qua email!' : 'Invitation sent via email!');
      await loadMembers();
    } catch (err: any) {
      showToast(err.message || (vi ? 'Không thể gửi lời mời.' : 'Failed to send invitation.'), false);
    } finally {
      setIsInviting(false);
    }
  };

  const handleRevokeInvite = async (invitationId: number) => {
    if (!houseId || !isOwner) return;
    try {
      await houseApi.revokeInvitation(houseId, invitationId);
      invalidateCachedFamilyMembers(houseId);
      showToast(vi ? 'Đã thu hồi lời mời thành công.' : 'Invitation revoked.');
      await loadMembers();
    } catch (err: any) {
      showToast(err.message || (vi ? 'Không thể thu hồi lời mời.' : 'Failed to revoke invite.'), false);
    }
  };

  // Load all data on mount or when houseId changes
  useEffect(() => {
    void loadRobots();
    void loadSensors();
    void loadMembers();
  }, [loadRobots, loadSensors, loadMembers]);

  // Periodic poll for robot status (every 4 seconds while on Settings tab)
  useEffect(() => {
    if (!houseId) return;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        robotApi.listHouseRobotStatus(houseId).then(setRobotStatuses).catch(() => {});
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [houseId]);

  // Search filter for Left Navigation items
  const filteredCategories = useMemo(() => {
    const list: { id: SettingsCategory; label: string; icon: string; badge?: string; desc: string }[] = [
      {
        id: 'robot',
        label: vi ? 'Robot & Phần cứng' : 'Robot & Hardware',
        icon: '🤖',
        badge: primaryStatus?.online ? (vi ? 'Trực tuyến' : 'Online') : (vi ? 'Ngoại tuyến' : 'Offline'),
        desc: vi ? 'Trạng thái kết nối, pin, vị trí trên bản đồ' : 'Connection status, battery, location, sync',
      },
      {
        id: 'house',
        label: vi ? 'Hồ sơ Ngôi nhà' : 'House Profile',
        icon: '🏡',
        badge: isOwner ? (vi ? 'Chủ nhà' : 'Owner') : (vi ? 'Thành viên' : 'Member'),
        desc: vi ? 'Tên nhà, địa chỉ, chuyển đổi không gian' : 'House name, address, switch spaces',
      },
      {
        id: 'sensors',
        label: vi ? 'Ngưỡng Cảm Biến' : 'Sensor Thresholds',
        icon: '⚠️',
        badge: `${thresholds.length} ${vi ? 'cảm biến' : 'sensors'}`,
        desc: vi ? 'Khí gas, khói, CO, nhiệt độ, độ ẩm' : 'Gas, smoke, CO, temp, humidity',
      },
      {
        id: 'members',
        label: vi ? 'Thành viên & Lời mời' : 'Members & Invites',
        icon: '👥',
        badge: `${members.length} ${vi ? 'người' : 'members'}`,
        desc: vi ? 'Quản lý người trong nhà và gửi lời mời' : 'Manage family members & invitations',
      },
      {
        id: 'language',
        label: vi ? 'Ngôn ngữ hiển thị' : 'Display Language',
        icon: '🌐',
        badge: (lang || currentLang) === 'vi' ? '🇻🇳 Tiếng Việt' : '🇺🇸 English',
        desc: vi ? 'Lựa chọn ngôn ngữ giao diện (Tiếng Việt hoặc English)' : 'Interface language (Vietnamese or English)',
      },
      {
        id: 'account',
        label: vi ? 'Tài khoản & Bảo mật' : 'Account & Security',
        icon: '👤',
        desc: vi ? 'Hồ sơ cá nhân, mật khẩu, xác thực' : 'User profile, password, security',
      },
    ];

    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(item => item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q));
  }, [vi, primaryStatus?.online, isOwner, thresholds.length, members.length, lang, currentLang, searchQuery]);

  const handleSelectLanguage = (newLang: Language) => {
    setLanguage(newLang);
    onLanguageChange?.(newLang);
    showToast(newLang === 'vi' ? 'Đã đổi ngôn ngữ sang Tiếng Việt' : 'Switched language to English');
  };

  const currentCategoryItem = useMemo(() => {
    return filteredCategories.find(c => c.id === activeCategory) || null;
  }, [filteredCategories, activeCategory]);

  return (
    <div className="flex-1 min-h-screen bg-slate-50 text-slate-800 antialiased p-4 sm:p-6 pb-24">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-2xl border flex items-center space-x-2.5 text-xs font-bold transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${
            toastMessage.ok
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 ring-1 ring-emerald-300'
              : 'bg-rose-50 text-rose-800 border-rose-200 ring-1 ring-rose-300'
          }`}
        >
          {toastMessage.ok ? (
            <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-600 flex items-center justify-center font-bold">✓</span>
          ) : (
            <span className="w-5 h-5 rounded-full bg-rose-500/20 text-rose-600 flex items-center justify-center font-bold">✕</span>
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-6">
        {activeCategory === null && (
          <h1 className="sr-only">{vi ? 'Cài Đặt Hệ Thống & Không Gian Nhà' : 'System & House Settings'}</h1>
        )}

        {activeCategory === null ? (
          /* ========================================================= */
          /* WINDOWS 11 OVERVIEW DIRECTORY (HORIZONTAL CARDS)          */
          /* ========================================================= */
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Top Search Bar & Info */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-xl">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder={vi ? 'Tìm kiếm danh mục cài đặt (vd: Robot, Cảm biến, Thành viên...)' : 'Find a setting (e.g. Robot, Sensors, Members...)'}
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200/90 rounded-2xl text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition shadow-2xs"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              </div>

              {!isOwner && (
                <div className="px-3.5 py-2 bg-amber-50 rounded-xl border border-amber-200/80 text-[11px] text-amber-800 font-medium flex items-center space-x-2 self-start sm:self-auto">
                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>{vi ? 'Chế độ xem Thành viên (chỉ đọc)' : 'Member view (read-only)'}</span>
                </div>
              )}
            </div>

            {/* List of Horizontal Bars / Rows (Windows 11 List Style) */}
            <div className="space-y-2.5">
              {filteredCategories.map(item => {
                const prefetchCategory = () => {
                  if (!houseId) return;
                  if (item.id === 'robot') void prefetchHouseRobotsSettingsData(houseId);
                  else if (item.id === 'sensors') void prefetchFireSensorsData(houseId);
                  else if (item.id === 'members') void prefetchFamilyMembersData(houseId, isOwner);
                };
                return (
                <div
                  key={item.id}
                  onClick={() => setActiveCategory(item.id as SettingsCategory)}
                  onMouseEnter={prefetchCategory}
                  onFocus={prefetchCategory}
                  className="w-full bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-blue-400/80 rounded-2xl p-4 sm:p-5 flex items-center justify-between transition cursor-pointer shadow-2xs group"
                >
                  <div className="flex items-center space-x-4 min-w-0">
                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0 transition group-hover:scale-105 bg-slate-100 border border-slate-200">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2.5">
                        <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-600 transition truncate">
                          {item.label}
                        </h3>
                        {item.badge && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1 truncate">
                        {item.desc}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 pl-3 shrink-0">
                    <span className="text-xs font-bold text-slate-400 group-hover:text-blue-600 transition hidden sm:inline">
                      {vi ? 'Xem chi tiết' : 'Details'}
                    </span>
                    <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-1 transition" />
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* ========================================================= */
          /* DEDICATED SUB-PAGE (PAGE RIÊNG CHO TỪNG MỤC)               */
          /* ========================================================= */
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Sub-page Navigation Header (Windows 11 Drill-down Back Bar) */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <div className="flex items-center space-x-3.5">
                <button
                  type="button"
                  onClick={() => setActiveCategory(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-extrabold flex items-center space-x-1.5 transition cursor-pointer border border-slate-200 hover:border-blue-200 shadow-2xs"
                  title={vi ? 'Quay lại danh sách Cài đặt' : 'Back to Settings list'}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{vi ? 'Cài đặt' : 'Settings'}</span>
                </button>

                <span className="text-slate-300 font-bold text-sm">/</span>

                <div>
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center space-x-2">
                    <span>{currentCategoryItem?.icon}</span>
                    <span>{currentCategoryItem?.label}</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {currentCategoryItem?.desc}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeCategory === 'house' && isOwner && (
                  <button
                    type="button"
                    onClick={handleSaveHouse}
                    disabled={isSavingHouse}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSavingHouse ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{isSavingHouse ? (vi ? 'Đang lưu...' : 'Saving...') : (vi ? 'Lưu Thông Tin Nhà' : 'Save House')}</span>
                  </button>
                )}

                {activeCategory === 'sensors' && isOwner && (
                  <button
                    type="button"
                    onClick={handleSaveAllSensors}
                    disabled={isSavingAllSensors}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSavingAllSensors ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{isSavingAllSensors ? (vi ? 'Đang lưu...' : 'Saving...') : (vi ? 'Lưu Toàn Bộ Ngưỡng' : 'Save All Thresholds')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    void loadRobots();
                    void loadSensors();
                    void loadMembers();
                    void syncActiveMission();
                    showToast(vi ? 'Đã làm mới dữ liệu!' : 'Refreshed!');
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center space-x-1.5 transition shadow-2xs cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{vi ? 'Làm mới' : 'Refresh'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveCategory(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  {vi ? 'Xong & Quay lại' : 'Done & Return'}
                </button>
              </div>
            </div>

            {/* Dedicated Content in 100% Full Width */}
            <main className="space-y-6">

            {/* --------------------------------------------------------- */}
            {/* 1. ROBOT & HARDWARE PARAMETERS (REAL)                     */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'robot' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <section className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{vi ? 'Giám sát sự xuất hiện của người' : 'Person monitoring'}</h3>
                    <p className="text-xs text-slate-500 mt-1">{vi ? 'Phát hiện người qua camera robot khi bạn bật giám sát.' : 'Detect people through the robot camera when monitoring is enabled.'}</p>
                    {personLoading ? (
                      <ShimmerBlock className="h-4 w-32 rounded mt-2" />
                    ) : (
                      <p className="text-xs text-slate-600 mt-2">
                        {personConfig ? (personConfig.enabled ? (vi ? 'Đã bật' : 'Enabled') : (vi ? 'Đã tắt' : 'Disabled')) : (vi ? 'Chưa xác định trạng thái' : 'Status unavailable')}
                      </p>
                    )}
                    {personConfig?.enabled && <p className="text-xs text-slate-600 mt-1">
                      {personWorker?.status === 'RUNNING' ? (vi ? 'Đang quét camera' : 'Scanning camera')
                        : personWorker?.status === 'DEGRADED' ? (vi ? 'Hoạt động hạn chế' : 'Limited operation')
                        : personWorker?.status === 'STARTING' ? (vi ? 'Đang khởi động' : 'Starting')
                        : (vi ? 'Chưa kết nối' : 'Not connected')}
                      {personWorker?.status === 'RUNNING' || personWorker?.status === 'DEGRADED'
                        ? ` · ${personWorker.source === 'IR' ? (vi ? 'Ảnh hồng ngoại' : 'Infrared image') : (vi ? 'Ảnh thường' : 'Color image')}` : ''}
                    </p>}
                    {personConfig?.enabled && personWorker?.status === 'RUNNING' && (
                      <p className="text-xs text-slate-500 mt-1">
                        {vi ? 'Cảnh báo sẽ xuất hiện trong Sự cố khi camera phát hiện người.' : 'An alert will appear in Incidents when the camera detects a person.'}
                      </p>
                    )}
                  </div>
                  <button type="button" onClick={togglePerson} disabled={!isOwner || !personConfig || personSaving}
                    aria-pressed={personConfig?.enabled ?? false}
                    className="rounded-xl px-4 py-2 bg-blue-600 text-white text-xs font-semibold disabled:opacity-50">
                    {personSaving ? (vi ? 'Đang lưu…' : 'Saving…') : personConfig?.enabled ? (vi ? 'Tắt' : 'Turn off') : (vi ? 'Bật' : 'Turn on')}
                  </button>
                </section>
                <section className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{vi ? 'Tốc độ khi làm nhiệm vụ' : 'Mission travel speeds'}</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        {vi
                          ? 'Áp dụng khi robot đi theo nhiệm vụ. Điều khiển tay không đổi. Tốc độ di chuyển từ 0.05 đến 0.25 m/s, tốc độ xoay từ 0.10 đến 0.50 rad/s.'
                          : 'Used while the robot follows a mission. Manual driving is unchanged. Travel speed is 0.05 to 0.25 m/s; turning speed is 0.10 to 0.50 rad/s.'}
                      </p>
                    </div>
                    {isRobotRunningMission && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800">
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                        <span>{vi ? 'Đang khóa khi có nhiệm vụ' : 'Locked during mission'}</span>
                      </span>
                    )}
                  </div>
                  {speedLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4" role="status" aria-label={vi ? 'Đang tải tốc độ nhiệm vụ...' : 'Loading mission speeds...'}>
                      {Array.from({ length: 2 }).map((_, idx) => (
                        <div key={idx} className="rounded-2xl border border-slate-200/80 bg-slate-50 p-4 space-y-3">
                          <ShimmerBlock className="h-4 w-40 rounded-md" />
                          <ShimmerBlock className="h-10 rounded-xl" />
                          <ShimmerBlock className="h-10 rounded-xl" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <>
                      {isRobotRunningMission && (
                        <div
                          role="status"
                          className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                              <Lock className="w-4 h-4" />
                            </div>
                            <div className="space-y-0.5">
                              <p className="text-xs font-bold text-amber-950">{speedLockCopy.title}</p>
                              <p className="text-xs text-amber-800/90 leading-relaxed">{speedLockCopy.description}</p>
                            </div>
                          </div>
                          {onOpenMissions && (
                            <button
                              type="button"
                              onClick={onOpenMissions}
                              className="shrink-0 self-start sm:self-center inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white hover:bg-amber-100/70 px-3.5 py-2 text-xs font-semibold text-amber-900 transition cursor-pointer"
                            >
                              <span>{vi ? 'Xem nhiệm vụ' : 'View mission'}</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                      <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 transition-opacity ${isRobotRunningMission ? 'opacity-75' : ''}`}>
                        {([
                          {
                            title: vi ? 'Khu vực không giới hạn tốc độ' : 'Unrestricted areas',
                            linear: 'normalMaxLinear' as const,
                            angular: 'normalMaxAngular' as const,
                          },
                          {
                            title: vi ? 'Khu vực giới hạn tốc độ' : 'Speed-limited areas',
                            linear: 'restrictedMaxLinear' as const,
                            angular: 'restrictedMaxAngular' as const,
                          },
                        ]).map(group => {
                          const linearChange = !isRobotRunningMission ? speedChangeMap.get(group.linear) : undefined;
                          const angularChange = !isRobotRunningMission ? speedChangeMap.get(group.angular) : undefined;
                          return (
                            <div key={group.linear} className="rounded-2xl border border-slate-200/80 bg-slate-50 p-4 space-y-3">
                              <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">{group.title}</h4>
                              <label className="block text-xs text-slate-600">
                                <span className="flex items-center justify-between gap-2">
                                  <span>{vi ? 'Tốc độ di chuyển (m/s)' : 'Travel speed (m/s)'}</span>
                                  {linearChange && (
                                    <span className="inline-flex items-center rounded-md bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 font-mono">
                                      {linearChange.oldValue.toFixed(2)} → {linearChange.newValue.toFixed(2)} m/s
                                    </span>
                                  )}
                                </span>
                                <input
                                  type="number"
                                  min={0.05}
                                  max={0.25}
                                  step={0.01}
                                  value={speedDraft[group.linear]}
                                  disabled={speedInputsDisabled}
                                  onChange={event => updateSpeedField(group.linear, event.target.value)}
                                  className={`mt-1 w-full rounded-xl border bg-white px-3 py-2 text-sm font-mono text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed transition ${
                                    linearChange ? 'border-blue-400 ring-2 ring-blue-100' : 'border-slate-200'
                                  }`}
                                />
                                {speedErrors[group.linear] && <span className="mt-1 block text-[11px] text-rose-600">{speedErrors[group.linear]}</span>}
                              </label>
                              <label className="block text-xs text-slate-600">
                                <span className="flex items-center justify-between gap-2">
                                  <span>{vi ? 'Tốc độ xoay (rad/s)' : 'Turning speed (rad/s)'}</span>
                                  {angularChange && (
                                    <span className="inline-flex items-center rounded-md bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 font-mono">
                                      {angularChange.oldValue.toFixed(2)} → {angularChange.newValue.toFixed(2)} rad/s
                                    </span>
                                  )}
                                </span>
                                <input
                                  type="number"
                                  min={0.10}
                                  max={0.50}
                                  step={0.01}
                                  value={speedDraft[group.angular]}
                                  disabled={speedInputsDisabled}
                                  onChange={event => updateSpeedField(group.angular, event.target.value)}
                                  className={`mt-1 w-full rounded-xl border bg-white px-3 py-2 text-sm font-mono text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed transition ${
                                    angularChange ? 'border-blue-400 ring-2 ring-blue-100' : 'border-slate-200'
                                  }`}
                                />
                                {speedErrors[group.angular] && <span className="mt-1 block text-[11px] text-rose-600">{speedErrors[group.angular]}</span>}
                              </label>
                            </div>
                          );
                        })}
                      </div>
                      {!isOwner ? (
                        <p className="text-xs text-slate-500">{vi ? 'Chỉ chủ nhà được thay đổi tốc độ nhiệm vụ.' : 'Only the house owner can change mission speeds.'}</p>
                      ) : !isRobotRunningMission && hasSpeedChanges ? (
                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={handleRequestSaveNavigationSpeed}
                            disabled={speedSaving}
                            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
                          >
                            {speedSaving ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            <span>{vi ? 'Lưu thay đổi' : 'Save changes'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleResetNavigationSpeed}
                            disabled={speedSaving}
                            className="rounded-xl px-3.5 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            {vi ? 'Hoàn tác' : 'Reset'}
                          </button>
                          {speedChangeMap.size > 0 && (
                            <span className="text-xs text-slate-500">
                              {vi ? `Đã thay đổi ${speedChangeMap.size} chỉ số` : `${speedChangeMap.size} setting${speedChangeMap.size > 1 ? 's' : ''} modified`}
                            </span>
                          )}
                        </div>
                      ) : null}
                    </>
                  )}
                </section>
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  {isLoadingRobots && robots.length === 0 ? (
                    <SettingsRobotSkeleton ariaLabel={vi ? 'Đang tải thông tin Robot...' : 'Loading robot details...'} />
                  ) : !primaryRobot ? (
                    <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                      {vi ? 'Chưa có Robot nào được gán cho ngôi nhà này.' : 'No robot currently assigned to this house.'}
                    </div>
                  ) : (
                    <>
                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                        <div className="flex items-center space-x-2">
                          <Cpu className="w-4 h-4 text-blue-600" />
                          <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                            {vi ? 'Máy tính trên Robot' : 'On-board computer'}
                          </h3>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Tên máy' : 'Hostname'}</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block truncate">
                              {liveRobotText(robotOnline, liveHost?.hostname)}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Model' : 'Model'}</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block truncate">
                              {liveRobotText(robotOnline, liveHost?.model)}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Serial bo mạch' : 'Board serial'}</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block truncate">
                              {liveRobotText(robotOnline, liveHost?.serial)}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Số nhân CPU' : 'CPU cores'}</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block">
                              {liveRobotText(robotOnline, liveHost?.cpuCount)}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Mức dùng CPU' : 'CPU usage'}</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block">
                              {liveHost?.cpuPercent != null ? liveRobotText(robotOnline, liveHost.cpuPercent, '%') : '—'}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Nhiệt độ CPU' : 'CPU temperature'}</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block">
                              {liveHost?.cpuTempC != null ? liveRobotText(robotOnline, liveHost.cpuTempC, ' °C') : '—'}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Bộ nhớ đã dùng' : 'Memory used'}</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block">
                              {liveHost?.memoryPercent != null ? liveRobotText(robotOnline, liveHost.memoryPercent, '%') : '—'}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Thời gian chạy' : 'Uptime'}</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block">
                              {liveHost?.uptimeSeconds != null
                                ? liveRobotText(robotOnline, vi
                                  ? `${Math.floor(liveHost.uptimeSeconds / 3600)} giờ ${Math.floor((liveHost.uptimeSeconds % 3600) / 60)} phút`
                                  : `${Math.floor(liveHost.uptimeSeconds / 3600)}h ${Math.floor((liveHost.uptimeSeconds % 3600) / 60)}m`)
                                : '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Battery & Power Readings */}
                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <Battery className="w-4 h-4 text-blue-600" />
                            <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                              {vi ? 'Tình Trạng Pin & Nguồn Điện' : 'Battery and power'}
                            </h3>
                          </div>
                          <span className="font-mono text-sm font-extrabold text-blue-600 bg-white px-2.5 py-0.5 rounded-lg border border-slate-200 shadow-2xs">
                            {liveBatteryLevel != null ? `${liveBatteryLevel}%` : '—'}
                          </span>
                        </div>

                        {/* Battery Progress Visualizer */}
                        <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden p-0.5">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              (liveBatteryLevel ?? 0) > 50
                                ? 'bg-emerald-500'
                                : (liveBatteryLevel ?? 0) > 20
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, liveBatteryLevel ?? 0))}%` }}
                          />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-1">
                          <div>
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Điện áp pin' : 'Voltage'}</span>
                            <span className="font-bold font-mono text-slate-800">
                              {liveRobotText(robotOnline, primaryStatus?.batteryVoltage, ' V')}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Điện áp chi tiết (mV)' : 'Raw Millivolts'}</span>
                            <span className="font-bold font-mono text-slate-800">
                              {liveRobotText(robotOnline, primaryStatus?.batteryMillivolts, ' mV')}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Tín hiệu gần nhất' : 'Last Reported'}</span>
                            <span className="font-bold font-mono text-slate-800 truncate block">
                              {primaryStatus?.lastSeenAt
                                ? formatTimeOnly(primaryStatus.lastSeenAt, vi)
                                : '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Localization & Floor Map Status */}
                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                        <div className="flex items-center space-x-2">
                          <Compass className="w-4 h-4 text-indigo-600" />
                          <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                            {vi ? 'Vị Trí Hiện Tại Trên Bản Đồ' : 'Current Map Location'}
                          </h3>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Khu vực hiện tại' : 'Current Area'}</span>
                            <span className="font-extrabold text-slate-900 mt-0.5 block truncate">
                              {(robotOnline && primaryStatus?.currentZone?.zoneName) || '—'}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Định vị bản đồ' : 'Map Localization'}</span>
                            <span className="font-extrabold text-slate-900 mt-0.5 block">
                              {robotOnline && primaryStatus?.localization?.status === 'READY'
                                ? (vi ? 'Đã định vị' : 'Verified')
                                : robotOnline && primaryStatus?.localization?.status === 'UNVERIFIED'
                                  ? (vi ? 'Đang xác minh' : 'Verifying')
                                  : '—'}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Hướng quay' : 'Heading'}</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block">
                              {livePose?.yaw != null
                                ? (vi
                                    ? `${Math.round((livePose.yaw * 180) / Math.PI) || 0}°`
                                    : `${(livePose.yaw * (180 / Math.PI)).toFixed(1)}°`)
                                : '—'}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Cập nhật vị trí' : 'Signal Freshness'}</span>
                            <span className="font-extrabold text-slate-900 mt-0.5 block">
                              {livePose?.ageMs != null
                                ? (livePose.ageMs < 1000
                                    ? (vi ? 'Vừa xong' : 'Just now')
                                    : (vi ? `${Math.round(livePose.ageMs / 1000)} giây trước` : `${Math.round(livePose.ageMs / 1000)}s ago`))
                                : '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                    </>
                  )}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 2. HOUSE PROFILE (REAL)                                   */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'house' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1.5">
                        {vi ? 'Tên ngôi nhà *' : 'House Name *'}
                      </label>
                      <input
                        type="text"
                        value={houseName}
                        disabled={!isOwner}
                        onChange={e => setHouseName(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1.5">
                        {vi ? 'Địa chỉ' : 'Address'}
                      </label>
                      <input
                        type="text"
                        value={address}
                        disabled={!isOwner}
                        onChange={e => setAddress(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1.5">
                        {vi ? 'Mô tả không gian' : 'Description'}
                      </label>
                      <textarea
                        rows={3}
                        value={description}
                        disabled={!isOwner}
                        onChange={e => setDescription(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {/* Switch House Spaces */}
                  {houses.length > 0 && (
                    <div className="pt-4 border-t border-slate-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">
                          {vi ? `Danh sách các ngôi nhà bạn tham gia (${houses.length})` : `Your Houses (${houses.length})`}
                        </span>
                        <button
                          type="button"
                          onClick={onOpenCreateHouse}
                          className="px-3 py-1.5 rounded-lg border border-blue-200 text-blue-700 bg-blue-50 hover:bg-blue-100 text-xs font-bold transition flex items-center space-x-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{vi ? 'Tạo nhà mới' : 'New House'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {houses.map(h => (
                          <div
                            key={h.house.houseId}
                            onClick={() => onSelectHouse(h)}
                            className={`p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                              h.house.houseId === houseId
                                ? 'bg-blue-50 border-blue-400 shadow-2xs'
                                : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <div className="flex items-center space-x-2.5 min-w-0">
                              <span className="text-base">🏡</span>
                              <div className="min-w-0">
                                <h4 className="text-xs font-bold text-slate-900 truncate">{h.house.houseName}</h4>
                                <p className="text-[10px] text-slate-500 truncate">{h.house.address || (vi ? 'Chưa có địa chỉ' : 'No address')}</p>
                              </div>
                            </div>
                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                              h.membership?.role === 'OWNER' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-700'
                            }`}>
                              {h.membership?.role === 'OWNER' ? (vi ? 'Chủ nhà' : 'Owner') : (vi ? 'Thành viên' : 'Member')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 4. SENSOR THRESHOLDS (REAL)                                */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'sensors' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  {isLoadingSensors && thresholds.length === 0 ? (
                    <SettingsRowsSkeleton rows={4} ariaLabel={vi ? 'Đang tải ngưỡng cảm biến...' : 'Loading sensor thresholds...'} />
                  ) : thresholds.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                      {vi ? 'Chưa có cấu hình ngưỡng cảm biến nào.' : 'No sensor thresholds configured.'}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {thresholds.map(thresh => {
                        const m = thresh.metricType;
                        const edit = thresholdEdits[m] || thresh.configuration;
                        const isSavingThis = savingMetric === m;

                        return (
                          <div
                            key={thresh.thresholdId}
                            className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-2.5">
                                <span className="text-lg">
                                  {m.includes('GAS') ? '⛽' : m.includes('SMOKE') ? '💨' : m.includes('CO') ? '☣️' : m.includes('TEMP') ? '🌡️' : '💧'}
                                </span>
                                <div>
                                  <h3 className="text-xs font-extrabold text-slate-900">{formatSensorMetricLabel(m, vi)}</h3>
                                  <span className="text-[10px] text-slate-500">{vi ? 'Đơn vị đo:' : 'Unit:'} {formatSensorUnitLabel(edit.unit, vi)}</span>
                                </div>
                              </div>

                              <div className="flex items-center space-x-3">
                                <label className="flex items-center space-x-1.5 text-xs text-slate-600 font-semibold cursor-pointer">
                                  <span>{vi ? 'Kích hoạt' : 'Enabled'}</span>
                                  <input
                                    type="checkbox"
                                    checked={edit.enabled}
                                    disabled={!isOwner}
                                    onChange={e => {
                                      setThresholdEdits(prev => ({
                                        ...prev,
                                        [m]: { ...edit, enabled: e.target.checked },
                                      }));
                                    }}
                                    className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                                  />
                                </label>

                                {isOwner && (
                                  <button
                                    type="button"
                                    onClick={() => handleSaveThreshold(m)}
                                    disabled={isSavingThis}
                                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition flex items-center space-x-1 shadow-2xs cursor-pointer disabled:opacity-50"
                                  >
                                    {isSavingThis ? <LoaderCircle className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                                    <span>{vi ? 'Lưu' : 'Save'}</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                              <div>
                                <label className="block text-[11px] font-semibold text-amber-700 mb-1">
                                  {vi ? 'Ngưỡng cảnh báo sớm' : 'Warning Threshold'}
                                </label>
                                <div className="flex items-center space-x-2">
                                  <input
                                    type="number"
                                    value={edit.warningThreshold}
                                    disabled={!isOwner}
                                    onChange={e => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setThresholdEdits(prev => ({
                                        ...prev,
                                        [m]: { ...edit, warningThreshold: val },
                                      }));
                                    }}
                                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                  <span className="font-mono text-xs text-slate-500 font-bold shrink-0">{formatSensorUnitLabel(edit.unit, vi)}</span>
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-rose-700 mb-1">
                                  {vi ? 'Ngưỡng báo động khẩn cấp' : 'Critical Threshold'}
                                </label>
                                <div className="flex items-center space-x-2">
                                  <input
                                    type="number"
                                    value={edit.criticalThreshold}
                                    disabled={!isOwner}
                                    onChange={e => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setThresholdEdits(prev => ({
                                        ...prev,
                                        [m]: { ...edit, criticalThreshold: val },
                                      }));
                                    }}
                                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                  <span className="font-mono text-xs text-slate-500 font-bold shrink-0">{formatSensorUnitLabel(edit.unit, vi)}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 5. MEMBERS & INVITATIONS (REAL)                           */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'members' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  {/* Invite Form (Owner Only) */}
                  {isOwner && (
                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                      <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                        {vi ? 'Mời Thành Viên Mới' : 'Invite New Member'}
                      </h3>
                      <div className="flex flex-wrap sm:flex-nowrap gap-2">
                        <input
                          type="email"
                          value={inviteEmail}
                          onChange={e => setInviteEmail(e.target.value)}
                          placeholder={vi ? 'Nhập email người cần mời...' : 'Enter member email...'}
                          className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={handleInviteMember}
                          disabled={isInviting || !inviteEmail.trim()}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {isInviting ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                          <span>{vi ? 'Gửi Lời Mời' : 'Send Invite'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Active Members List */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      {vi ? `Thành Viên Hiện Tại (${members.length})` : `Active Members (${members.length})`}
                    </h3>
                    {isLoadingMembers && members.length === 0 ? (
                      <SettingsRowsSkeleton rows={3} ariaLabel={vi ? 'Đang tải danh sách thành viên...' : 'Loading members list...'} />
                    ) : (
                    <div className="space-y-2">
                      {members.map(mem => (
                        <div
                          key={mem.houseMemberId}
                          className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between"
                        >
                          <div className="flex items-center space-x-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-extrabold text-xs">
                              {mem.displayName ? mem.displayName.charAt(0).toUpperCase() : 'U'}
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-slate-900 truncate">{mem.displayName}</h4>
                              <p className="text-[10px] text-slate-500 font-mono">
                                {vi ? 'Gia nhập:' : 'Joined:'} {formatDateOnly(mem.joinedAt, vi)}
                              </p>
                            </div>
                          </div>

                          <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold ${
                            mem.role === 'OWNER' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {mem.role === 'OWNER' ? (vi ? 'Chủ nhà' : 'Owner') : (vi ? 'Thành viên' : 'Member')}
                          </span>
                        </div>
                      ))}
                    </div>
                    )}
                  </div>

                  {/* Pending Invitations */}
                  {invitations.length > 0 && (
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider text-amber-700">
                        {vi ? `Lời Mời Đang Chờ (${invitations.length})` : `Pending Invitations (${invitations.length})`}
                      </h3>
                      <div className="space-y-2">
                        {invitations.map(inv => (
                          <div
                            key={inv.invitationId}
                            className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/70 flex items-center justify-between"
                          >
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-slate-800 block truncate">{inv.invitedEmail}</span>
                              <span className="text-[10px] text-slate-400 block font-mono">
                                {vi ? 'Hết hạn:' : 'Expires:'} {formatDateOnly(inv.expiresAt, vi)}
                              </span>
                            </div>

                            {isOwner && (
                              <button
                                type="button"
                                onClick={() => handleRevokeInvite(inv.invitationId)}
                                className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold transition cursor-pointer"
                              >
                                {vi ? 'Thu hồi' : 'Revoke'}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 6. DISPLAY LANGUAGE (I18N)                                */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'language' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {vi ? 'Chọn Ngôn Ngữ Hệ Thống' : 'Select System Language'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {vi
                        ? 'Ngôn ngữ được lưu và áp dụng ngay lập tức cho toàn bộ giao diện điều khiển HSMIBot OS'
                        : 'Language preferences are applied immediately across the entire dashboard'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Option 1: Tiếng Việt */}
                    <div
                      onClick={() => handleSelectLanguage('vi')}
                      className={`p-5 rounded-2xl border-2 transition cursor-pointer flex items-center justify-between shadow-2xs ${
                        (lang || currentLang) === 'vi'
                          ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center space-x-4 min-w-0">
                        <span className="text-3xl shrink-0 select-none">🇻🇳</span>
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2">
                            <h4 className="text-sm font-extrabold text-slate-900">Tiếng Việt</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-100 text-blue-700 font-mono">
                              VI
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {vi ? 'Giao diện hiển thị toàn bộ bằng Tiếng Việt (mặc định)' : 'Vietnamese interface (default)'}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 pl-3">
                        {(lang || currentLang) === 'vi' ? (
                          <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shadow-xs">
                            <Check className="w-4 h-4" />
                          </div>
                        ) : (
                          <div className="w-6 h-6 rounded-full border-2 border-slate-300" />
                        )}
                      </div>
                    </div>

                    {/* Option 2: English */}
                    <div
                      onClick={() => handleSelectLanguage('en')}
                      className={`p-5 rounded-2xl border-2 transition cursor-pointer flex items-center justify-between shadow-2xs ${
                        (lang || currentLang) === 'en'
                          ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center space-x-4 min-w-0">
                        <span className="text-3xl shrink-0 select-none">🇺🇸</span>
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2">
                            <h4 className="text-sm font-extrabold text-slate-900">English</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-100 text-blue-700 font-mono">
                              EN
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {vi ? 'Giao diện hệ thống hiển thị bằng Tiếng Anh' : 'System interface displayed in English'}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 pl-3">
                        {(lang || currentLang) === 'en' ? (
                          <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shadow-xs">
                            <Check className="w-4 h-4" />
                          </div>
                        ) : (
                          <div className="w-6 h-6 rounded-full border-2 border-slate-300" />
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-500 flex items-start space-x-2.5">
                    <span className="text-base shrink-0">💡</span>
                    <p className="leading-relaxed">
                      {vi
                        ? 'Cài đặt ngôn ngữ được lưu tự động trên trình duyệt và áp dụng ngay cho thanh điều hướng, bản đồ ngôi nhà, các sự kiện và thông báo.'
                        : 'Language preference is stored in local storage and applied across sidebar, floor maps, events and notifications.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 7. ACCOUNT & SECURITY SHORTCUTS                           */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'account' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">

                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-xs font-extrabold text-slate-900">
                          {vi ? 'Hồ sơ người dùng cá nhân' : 'User Profile Details'}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {vi ? 'Cập nhật họ tên, số điện thoại, avatar và đổi mật khẩu' : 'Update name, phone, avatar and password'}
                        </p>
                      </div>

                      {onOpenProfile && (
                        <button
                          type="button"
                          onClick={onOpenProfile}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{vi ? 'Mở Hồ Sơ Cá Nhân' : 'Open Profile'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2 text-xs text-slate-600">
                    <h4 className="font-extrabold text-slate-800">{vi ? 'Thông tin phiên làm việc' : 'Session & System Info'}</h4>
                    <p className="text-[11px] leading-relaxed">
                      {vi
                        ? 'Quyền truy cập được kiểm soát chặt chẽ theo từng ngôi nhà. Mọi thao tác của bạn đều được xác thực và bảo vệ an toàn.'
                        : 'Authenticated via scoped House tokens with zero client-side mock persistence.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

          </main>

        </div>
      )}
    </div>

    {pendingSpeedChanges && pendingSpeedChanges.length > 0 && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="speed-confirm-modal-title"
      >
        <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-slate-100">
            <div>
              <h3 id="speed-confirm-modal-title" className="text-base font-extrabold text-slate-900">
                {vi ? 'Xác nhận thay đổi tốc độ nhiệm vụ' : 'Confirm mission speed changes'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {vi
                  ? 'Các thay đổi bên dưới sẽ được áp dụng cho những nhiệm vụ tiếp theo của robot.'
                  : 'The changes below will apply to the robot’s upcoming missions.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => { if (!speedSaving) { setPendingSpeedChanges(null); setSpeedModalError(null); } }}
              disabled={speedSaving}
              aria-label={vi ? 'Đóng' : 'Close'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-6 py-4 space-y-3 max-h-[60vh] overflow-y-auto">
            {pendingSpeedChanges.map(item => (
              <div
                key={item.field}
                className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-4 py-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {item.areaLabel}
                  </span>
                  <span className="text-xs font-extrabold text-slate-900">{item.metricLabel}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-slate-600 line-through decoration-slate-400">
                      {item.oldDisplay}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1 font-extrabold text-blue-700">
                      {item.newDisplay}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      item.direction === 'increase'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-sky-50 text-sky-700 border border-sky-200'
                    }`}
                  >
                    {item.deltaDisplay}
                  </span>
                </div>
              </div>
            ))}

            {isRobotRunningMission && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-900">
                <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{speedLockCopy.title}. {speedLockCopy.description}</span>
              </div>
            )}

            {speedModalError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-700">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{speedModalError}</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 px-6 py-4 bg-slate-50 border-t border-slate-100">
            <button
              type="button"
              onClick={() => { setPendingSpeedChanges(null); setSpeedModalError(null); }}
              disabled={speedSaving}
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50"
            >
              {vi ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={confirmSaveNavigationSpeed}
              disabled={speedSaving || isRobotRunningMission}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {speedSaving ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>{speedSaving ? (vi ? 'Đang lưu…' : 'Saving…') : (vi ? 'Xác nhận lưu' : 'Confirm & save')}</span>
            </button>
          </div>
        </div>
      </div>
    )}
  </div>
);
};

export { SettingsView as SettingsPage };
