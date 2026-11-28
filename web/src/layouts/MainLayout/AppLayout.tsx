import { useAppTranslation } from '../../i18n';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Language, UserProfile, RobotTelemetry, SecurityIncident } from '../../types';
import { AdminSection, Sidebar, NavTabId } from './Sidebar';
import { Header, HeaderMapSelectorState } from './Header';
import { NotificationsDrawer } from './NotificationsDrawer';
import { DashboardView } from '../../features/dashboard';
import { SlamStudioView } from '../../features/mapping';
import { MapManagementPage } from '../../features/mapping/pages/MapManagementPage';
import { MappingStudioPage } from '../../features/mapping/pages/MappingStudioPage';
import { Map2DEditorPage } from '../../features/mapping/pages/Map2DEditorPage';
import { MissionCoordinationView } from '../../features/patrol';
import { useHouseRealtime } from '../../features/patrol/useHouseRealtime';
import { FamilyMembersPage } from '../../features/family';
import { FireMatrixView } from '../../features/fire';
import { LiveTeleopVoiceView } from '../../features/camera';
import { AiAssistantView } from '../../features/ai';
import { IncidentsView } from '../../features/incidents';
import { SettingsView } from '../../features/settings';
import { UserProfileView } from '../../features/profile';
import { houseApi, HouseDetail, alertApi, RobotStatusResponse, RobotView } from '../../services';
import { robotApi } from '../../services/robotApi';
import { REALTIME_EVENT, REALTIME_RESYNC, RealtimeEvent, TELEMETRY_EVENTS } from '../../services/realtimeClient';
import { incidentSeverity } from '../../services/alertSeverity';
import { resolveFireAlertAndAwaitRealtime } from '../../features/emergency/resolveFireAlert';
import { CreateHouseModal, InvitationsModal, HouseOnboardingView, HouseSettingsModal } from '../../features/house';
import { AppLayoutSkeleton } from './AppLayoutSkeleton';

const SystemAdminPage = React.lazy(() => import('../../features/admin').then((module) => ({ default: module.SystemAdminPage })));

interface AppLayoutProps {
  currentUser: UserProfile;
  onLogout: () => void;
  lang: Language;
  onLanguageChange: (lang: Language) => void;
}

const VALID_TABS: NavTabId[] = [
  'dashboard', 'camera', 'ai_chat', 'navigation', 'slam_studio', 'mapping_studio', 'map_management', 'map_2d_editor',
  'mission_list', 'mission_events', 'mission_history', 'mission_test', 'mission_workflows', 'mission_schedules', 'family_members', 'fire_matrix', 'incidents',
  'settings', 'profile', 'system_admin'
];

const missionRouteTab = (value: string): NavTabId | null => {
  if (value === 'mission-coordination' || value.startsWith('mission-coordination/')) {
    const section = value.split('/')[1];
    if (section === 'events') return 'mission_events';
    if (section === 'history') return 'mission_history';
    if (section === 'test') return 'mission_test';
    if (section === 'workflows') return 'mission_workflows';
    if (section === 'schedules') return 'mission_schedules';
    if (section === 'bindings') return 'mission_workflows';
    if (section === 'runs') return 'mission_list';
    if (section === 'live') return 'mission_list';
    return 'mission_list';
  }
  if (value === 'history' || value.startsWith('history/')) return 'mission_history';
  if (value === 'events' || value.startsWith('events/')) return 'mission_events';
  if (value === 'scheduler' || value === 'schedules' || value.startsWith('schedules/')) return 'mission_schedules';
  if (value === 'operator' || value.startsWith('operator/') || value === 'workflows' || value.startsWith('workflows/')) return 'mission_list';
  return null;
};

const canonicalHashForInput = (value: string): string | null => {
  if (value === 'face_id') return '#family_members';
  if (value === 'camera/live' || value === 'camera/captures' || value === 'camera_captures') return '#camera';
  const routeTab = missionRouteTab(value);
  if (routeTab) return hashForTab(routeTab);
  return null;
};

const normalizeTab = (value: string): NavTabId | null => {
  if (value === 'face_id') return 'family_members';
  if (value === 'camera/live' || value === 'camera/captures' || value === 'camera_captures') return 'camera';
  const missionTab = missionRouteTab(value);
  if (missionTab) return missionTab;
  const tab = value as NavTabId;
  return VALID_TABS.includes(tab) ? tab : null;
};

function hashForTab(tab: NavTabId): string {
  if (tab === 'mission_list') return '#mission-coordination/missions';
  if (tab === 'mission_events') return '#mission-coordination/events';
  if (tab === 'mission_history') return '#mission-coordination/history';
  if (tab === 'mission_test') return '#mission-coordination/test';
  if (tab === 'mission_workflows') return '#mission-coordination/workflows';
  if (tab === 'mission_schedules') return '#mission-coordination/schedules';


  return `#${tab}`;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  currentUser,
  onLogout,
  lang,
  onLanguageChange
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  const isSystemAdmin = currentUser.systemRole === 'ADMIN';
  const [adminSection, setAdminSection] = useState<AdminSection>('accounts');
  // Navigation tab persistence across page reload (F5)
  const [currentTab, setCurrentTab] = useState<NavTabId>(() => {
    if (currentUser.systemRole === 'ADMIN') return 'system_admin';
    // 1. Check URL Hash first (e.g. #slam_studio)
    const hash = normalizeTab(window.location.hash.replace('#', ''));
    if (hash) return hash;
    // 2. Check localStorage
    const saved = normalizeTab(localStorage.getItem('hsmibot_active_tab') || '');
    if (saved) {
      return saved;
    }
    return 'dashboard';
  });

  const handleSelectTab = (tab: NavTabId) => {
    if (isSystemAdmin && tab !== 'system_admin' && tab !== 'profile') tab = 'system_admin';
    if (!isSystemAdmin && tab === 'system_admin') tab = 'dashboard';
    setCurrentTab(tab);
    localStorage.setItem('hsmibot_active_tab', tab);
    try {
      window.history.replaceState(null, '', hashForTab(tab));
    } catch (e) {
      window.location.hash = hashForTab(tab).slice(1);
    }
  };

  useEffect(() => {
    // Preserve direct links to nested mission coordination views and migrate old hash names.
    const rawHash = window.location.hash.replace(/^#\/?/, '');
    const canonicalHash = canonicalHashForInput(rawHash);
    if (isSystemAdmin && currentTab === 'system_admin') {
      window.history.replaceState(null, '', '#system_admin');
    } else if (canonicalHash) {
      window.history.replaceState(null, '', canonicalHash);
    } else if (!rawHash) {
      try {
        window.history.replaceState(null, '', hashForTab(currentTab));
      } catch (e) {
        window.location.hash = hashForTab(currentTab).slice(1);
      }
    }

    const handleHashChange = () => {
      const rawHash = window.location.hash.replace('#', '');
      let tab = normalizeTab(rawHash);
      if (isSystemAdmin && tab && tab !== 'system_admin' && tab !== 'profile') tab = 'system_admin';
      if (!isSystemAdmin && tab === 'system_admin') tab = 'dashboard';
      if (tab) {
        const canonicalHash = canonicalHashForInput(rawHash);
        if (isSystemAdmin && tab === 'system_admin') window.history.replaceState(null, '', '#system_admin');
        else if (!isSystemAdmin && rawHash === 'system_admin') window.history.replaceState(null, '', '#dashboard');
        else if (canonicalHash) window.history.replaceState(null, '', canonicalHash);
        if (tab !== currentTab) {
          setCurrentTab(tab);
          localStorage.setItem('hsmibot_active_tab', tab);
        }
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [currentTab, isSystemAdmin]);

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [targetAlertId, setTargetAlertId] = useState<number | null>(null);

  const handleNavigateToAlert = (alertId: number | string) => {
    setIsDrawerOpen(false);
    const idNum = typeof alertId === 'number' ? alertId : parseInt(String(alertId), 10);
    setTargetAlertId(Number.isFinite(idNum) ? idNum : null);
    handleSelectTab('incidents');
  };

  // Active user profile state with local update ability
  const [user, setUser] = useState<UserProfile>(currentUser);
  useEffect(() => { setUser(currentUser); }, [currentUser]);

  const handleUpdateUser = (updated: Partial<UserProfile>) => {
    setUser(prev => {
      const nextUser = { ...prev, ...updated };
      localStorage.setItem('hsmibot_user', JSON.stringify(nextUser));
      return nextUser;
    });
  };

  // House Management State - Khởi tạo từ bộ nhớ cache localStorage để không bị giật/nháy màn hình chưa tạo nhà khi vừa đăng nhập
  const [houses, setHouses] = useState<HouseDetail[]>(() => {
    if (currentUser.systemRole === 'ADMIN') return [];
    try {
      const cached = localStorage.getItem('hsmibot_houses_cache');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const [selectedHouse, setSelectedHouse] = useState<HouseDetail | null>(() => {
    if (currentUser.systemRole === 'ADMIN') return null;
    try {
      const cached = localStorage.getItem('hsmibot_houses_cache');
      const items: HouseDetail[] = cached ? JSON.parse(cached) : [];
      if (items.length > 0) {
        const savedIdStr = localStorage.getItem('hsmibot_selected_house_id');
        const savedId = savedIdStr ? parseInt(savedIdStr, 10) : null;
        return items.find(h => h.house.houseId === savedId) || items[0];
      }
      return null;
    } catch {
      return null;
    }
  });
  useHouseRealtime(currentUser.systemRole === 'ADMIN' ? null : selectedHouse?.house.houseId ?? null);

  const [isLoadingHouses, setIsLoadingHouses] = useState<boolean>(() => {
    if (currentUser.systemRole === 'ADMIN') return false;
    // A cached empty array is not proof that the account has no houses: it may
    // belong to an older session or be a stale empty result. Keep the loading
    // state until the current account's live house request finishes.
    try {
      const cached = localStorage.getItem('hsmibot_houses_cache');
      const items: unknown = cached ? JSON.parse(cached) : null;
      return !Array.isArray(items) || items.length === 0;
    } catch {
      return true;
    }
  });

  const [showCreateHouseModal, setShowCreateHouseModal] = useState<boolean>(false);
  const [showInvitationsModal, setShowInvitationsModal] = useState<boolean>(false);
  const [showHouseSettingsModal, setShowHouseSettingsModal] = useState<boolean>(false);
  const [pendingInvitationsCount, setPendingInvitationsCount] = useState<number>(0);
  const [unreadAlertsCount, setUnreadAlertsCount] = useState<number | null>(null);
  const [map2DEditorHeaderMaps, setMap2DEditorHeaderMaps] = useState<HeaderMapSelectorState['maps']>([]);
  const [map2DEditorSelectedMapId, setMap2DEditorSelectedMapId] = useState<number | null>(null);

  const handleSyncMap2DSelector = useCallback(
    (maps: HeaderMapSelectorState['maps'], selectedMapId: number | null) => {
      setMap2DEditorHeaderMaps(maps);
      setMap2DEditorSelectedMapId(selectedMapId);
    },
    []
  );

  // Tải danh sách nhà, số lời mời và cảnh báo chưa đọc từ Backend (hỗ trợ silent để không nháy loading khi poll)
  const loadHouses = async (silent = false) => {
    if (isSystemAdmin) { setHouses([]); setSelectedHouse(null); setIsLoadingHouses(false); return; }
    if (!silent && houses.length === 0) setIsLoadingHouses(true);
    try {
      const savedIdStr = localStorage.getItem('hsmibot_selected_house_id');
      const targetHouseId = selectedHouse?.house?.houseId ?? (savedIdStr ? parseInt(savedIdStr, 10) : undefined);

      const [res, invRes, alertRes] = await Promise.allSettled([
        houseApi.listMyHouses(0, 50),
        houseApi.listMyInvitations('PENDING', 0, 1),
        alertApi.getUnreadCount(),
      ]);

      if (invRes.status === 'fulfilled') {
        setPendingInvitationsCount(invRes.value.totalElements || 0);
      }

      if (alertRes.status === 'fulfilled') {
        setUnreadAlertsCount(typeof alertRes.value === 'number' ? alertRes.value : 0);
      }

      if (res.status === 'fulfilled') {
        const items = res.value.items || [];
        const serializedItems = JSON.stringify(items);
        setHouses(prev => (JSON.stringify(prev) === serializedItems ? prev : items));
        localStorage.setItem('hsmibot_houses_cache', serializedItems);

        if (items.length > 0) {
          const savedId = savedIdStr ? parseInt(savedIdStr, 10) : null;
          const found = items.find(h => h.house.houseId === savedId);
          if (found) {
            setSelectedHouse(prev =>
              prev && JSON.stringify(prev) === JSON.stringify(found) ? prev : found
            );
          } else {
            const fallback = items[0];
            setSelectedHouse(prev =>
              prev && JSON.stringify(prev) === JSON.stringify(fallback) ? prev : fallback
            );
            localStorage.setItem('hsmibot_selected_house_id', String(fallback.house.houseId));
          }
        } else {
          setSelectedHouse(null);
          localStorage.removeItem('hsmibot_selected_house_id');
          localStorage.removeItem('hsmibot_houses_cache');
        }
      }
    } catch (err) {
      console.error('Không thể tải danh sách ngôi nhà:', err);
    } finally {
      if (!silent) setIsLoadingHouses(false);
    }
  };

  useEffect(() => {
    if (isSystemAdmin) return;
    loadHouses(false);

    // Auto-polling kiểm tra nhà & lời mời mới mỗi 4 giây
    const pollInterval = setInterval(() => {
      loadHouses(true);
    }, 4000);

    const handleFocus = () => {
      loadHouses(true);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadHouses(true);
      }
    };

    const handleAlertsUpdated = () => {
      loadHouses(true);
    };

    window.addEventListener('hsmibot:alerts-updated', handleAlertsUpdated);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener('hsmibot:alerts-updated', handleAlertsUpdated);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isSystemAdmin]);

  const handleSelectHouse = (house: HouseDetail) => {
    setSelectedHouse(house);
    localStorage.setItem('hsmibot_selected_house_id', String(house.house.houseId));
    alertApi.listAlerts({ houseId: house.house.houseId, unread: true, size: 1 })
      .then(res => setUnreadAlertsCount(res.totalElements || 0))
      .catch(() => {});
  };

  const handleHouseCreated = (newHouse: HouseDetail) => {
    setHouses(prev => [newHouse, ...prev]);
    setSelectedHouse(newHouse);
    localStorage.setItem('hsmibot_selected_house_id', String(newHouse.house.houseId));
  };

  const handleHouseUpdated = (updatedHouse: HouseDetail) => {
    setHouses(prev => prev.map(h => h.house.houseId === updatedHouse.house.houseId ? updatedHouse : h));
    if (selectedHouse?.house.houseId === updatedHouse.house.houseId) {
      setSelectedHouse(updatedHouse);
    }
  };

  const handleHouseLeft = async () => {
    await loadHouses();
  };

  const handleInvitationAccepted = async () => {
    await loadHouses();
  };

  // Robot live telemetry & primary robot state with local persistence (cache theo houseId để header không nháy offline khi đổi tab/F5)
  const initialRobotCache = useMemo<{ status: RobotStatusResponse | null; robot: RobotView | null }>(() => {
    if (currentUser.systemRole === 'ADMIN') return { status: null, robot: null };
    const houseId = selectedHouse?.house?.houseId ?? (() => {
      try {
        const savedIdStr = localStorage.getItem('hsmibot_selected_house_id');
        return savedIdStr ? parseInt(savedIdStr, 10) : null;
      } catch {
        return null;
      }
    })();
    if (!houseId) return { status: null, robot: null };
    try {
      const cached = localStorage.getItem(`hsmibot_robot_status_${houseId}`);
      return cached ? JSON.parse(cached) : { status: null, robot: null };
    } catch {
      return { status: null, robot: null };
    }
  }, [currentUser.systemRole, selectedHouse?.house.houseId]);

  const [liveRobotStatus, setLiveRobotStatus] = useState<RobotStatusResponse | null>(() => initialRobotCache.status);
  const [houseRobotView, setHouseRobotView] = useState<RobotView | null>(() => initialRobotCache.robot);

  const [telemetry, setTelemetry] = useState<RobotTelemetry>(() => {
    const isOnline = Boolean(initialRobotCache.status?.online);
    let cachedBattery: number | undefined;
    const voltage = initialRobotCache.status?.batteryVoltage;
    if (typeof voltage === 'number' && Number.isFinite(voltage)) {
      if (voltage > 9.0) cachedBattery = Math.max(5, Math.min(100, Math.round(((voltage - 9.6) / (12.6 - 9.6)) * 100)));
      else if (voltage > 5.5) cachedBattery = Math.max(5, Math.min(100, Math.round(((voltage - 6.4) / (8.4 - 6.4)) * 100)));
    }
    const pose = initialRobotCache.status?.pose;
    const poseStr = pose && typeof pose.x === 'number' && typeof pose.y === 'number'
      ? `Pose (${pose.x.toFixed(2)}, ${pose.y.toFixed(2)})`
      : undefined;

    return {
      battery: cachedBattery ?? 88,
      isCharging: false,
      isDocked: false,
      ros2Connected: isOnline,
      cloudSync: true,
      mode: 'patrol',
      currentZone: poseStr ?? t('common:livingRoomZoneA'),
      speed: 0.35,
      fps: 30,
      lidarPoints: 18400,
      temperature: 34.2,
      signalStrength: 96,
      cpuUsage: 28,
      ramUsage: 45,
      activeNodeCount: 16,
      odometryDistance: 42.84
    };
  });

  // Cập nhật trạng thái robot và telemetry tập trung
  const applyRobotStatus = useCallback((houseId: number, status: RobotStatusResponse | null, robot: RobotView | null) => {
    setLiveRobotStatus(status);
    if (robot) {
      setHouseRobotView(prev =>
        prev && JSON.stringify(prev) === JSON.stringify(robot) ? prev : robot
      );
    }

    try {
      localStorage.setItem(
        `hsmibot_robot_status_${houseId}`,
        JSON.stringify({ status, robot })
      );
    } catch {
      // ignore
    }

    if (status) {
      const voltage = status.batteryVoltage;
      let batteryPct: number | undefined;
      if (typeof voltage === 'number' && Number.isFinite(voltage)) {
        if (voltage > 9.0) {
          batteryPct = Math.max(5, Math.min(100, Math.round(((voltage - 9.6) / (12.6 - 9.6)) * 100)));
        } else if (voltage > 5.5) {
          batteryPct = Math.max(5, Math.min(100, Math.round(((voltage - 6.4) / (8.4 - 6.4)) * 100)));
        }
      }
      const poseStr = status.pose && typeof status.pose.x === 'number' && typeof status.pose.y === 'number'
        ? `(${status.pose.x.toFixed(2)}, ${status.pose.y.toFixed(2)})`
        : undefined;
      setTelemetry((prev) => ({
        ...prev,
        ros2Connected: Boolean(status.online),
        cloudSync: true,
        ...(batteryPct !== undefined ? { battery: batteryPct } : {}),
        ...(poseStr ? { currentZone: `Pose ${poseStr}` } : {}),
      }));
    } else {
      setTelemetry((prev) => ({
        ...prev,
        ros2Connected: false,
      }));
    }
  }, []);

  // Global polling & sync trạng thái robot cho toàn bộ ứng dụng (chạy liên tục ở mọi tab)
  const pollRobotStatus = useCallback(async (houseId: number) => {
    try {
      const [statusesRes, robotsRes] = await Promise.allSettled([
        robotApi.listHouseRobotStatus(houseId),
        robotApi.listHouseRobots(houseId),
      ]);
      const statuses = statusesRes.status === 'fulfilled' ? statusesRes.value : null;
      const robots = robotsRes.status === 'fulfilled' ? robotsRes.value : null;

      if (statuses !== null) {
        const primaryStatus = statuses.find((r) => r.online) ?? statuses[0] ?? null;
        const primaryRobot = robots?.find((r) => r.robotId === primaryStatus?.robotId) ?? robots?.[0] ?? null;
        applyRobotStatus(houseId, primaryStatus, primaryRobot);
      }
    } catch {
      // ignore
    }
  }, [applyRobotStatus]);

  useEffect(() => {
    const houseId = selectedHouse?.house?.houseId;
    if (!houseId || isSystemAdmin) {
      setLiveRobotStatus(null);
      setHouseRobotView(null);
      setTelemetry((prev) => ({ ...prev, ros2Connected: false }));
      return;
    }

    // Đọc cache ngay khi chuyển đổi ngôi nhà
    try {
      const cachedStr = localStorage.getItem(`hsmibot_robot_status_${houseId}`);
      if (cachedStr) {
        const cached = JSON.parse(cachedStr);
        setLiveRobotStatus(cached.status);
        setHouseRobotView(cached.robot);
        if (cached.status) {
          setTelemetry((prev) => ({
            ...prev,
            ros2Connected: Boolean(cached.status.online),
          }));
        }
      }
    } catch {
      // ignore
    }

    void pollRobotStatus(houseId);

    // Poll định kỳ mỗi 3.5s để đồng bộ trạng thái online/offline thực tế
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollRobotStatus(houseId);
      }
    }, 3500);

    const handleRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (detail?.houseId !== houseId) return;
      // The whole telemetry stream arrives about once per second and already carries the robot
      // status payload, so none of it may trigger a REST poll of its own. State-change events
      // (robot.status.changed, mission.*, alert.created) and reconnect resyncs still poll, and the
      // bounded 3.5 s interval below remains the fallback.
      if (TELEMETRY_EVENTS.has(detail.eventType) || detail.eventType === 'robot.teleop.ack') return;
      void pollRobotStatus(houseId);
    };

    const handleRobotStatusUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ houseId: number; status: RobotStatusResponse | null }>).detail;
      if (detail && detail.houseId === houseId && detail.status) {
        applyRobotStatus(houseId, detail.status, null);
      }
    };

    window.addEventListener(REALTIME_EVENT, handleRealtime);
    window.addEventListener(REALTIME_RESYNC, handleRealtime);
    window.addEventListener('hsmibot:robot-status-updated', handleRobotStatusUpdated);

    return () => {
      clearInterval(interval);
      window.removeEventListener(REALTIME_EVENT, handleRealtime);
      window.removeEventListener(REALTIME_RESYNC, handleRealtime);
      window.removeEventListener('hsmibot:robot-status-updated', handleRobotStatusUpdated);
    };
  }, [selectedHouse?.house?.houseId, isSystemAdmin, pollRobotStatus, applyRobotStatus]);

  // Security Incidents state (Real data synchronized with Backend)
  const [incidents, setIncidents] = useState<SecurityIncident[]>([]);
  /** Alert/event IDs already acted on, so a replayed realtime event refreshes nothing twice. */
  const seenAlertKeys = useRef<Set<string>>(new Set());

  // Tải danh sách cảnh báo thực tế từ Backend của ngôi nhà
  const fetchHouseAlerts = useCallback(async (houseId: number) => {
    try {
      const [alertPage, unreadCount] = await Promise.allSettled([
        alertApi.listAlerts({ houseId, size: 20, sort: 'createdAt,desc' }),
        alertApi.getUnreadCount(),
      ]);
      if (unreadCount.status === 'fulfilled') {
        setUnreadAlertsCount(typeof unreadCount.value === 'number' ? unreadCount.value : 0);
      }
      if (alertPage.status === 'fulfilled' && alertPage.value?.content) {
        const mapped: SecurityIncident[] = alertPage.value.content.map(alert => {
          // HIGH is a real Backend severity (EnvironmentMonitoringService emits HIGH and CRITICAL),
          // so it must present as a warning, never as information. The stored value is untouched.
          const sev = incidentSeverity(alert.severity);
          const timeStr = alert.createdAt ? new Date(alert.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
          return {
            id: String(alert.id),
            severity: sev,
            title: alert.title,
            titleVI: alert.title,
            titleEN: alert.title,
            desc: alert.message,
            descVI: alert.message,
            descEN: alert.message,
            timestamp: timeStr,
            date: alert.createdAt?.slice(0, 10),
            zone: alert.source || 'Robot',
            zoneVI: alert.source || 'Robot',
            zoneEN: alert.source || 'Robot',
            snapshotType: alert.type?.toUpperCase().includes('FIRE') ? 'fire' : 'system',
            resolved: alert.status === 'RESOLVED',
            // Backend values kept verbatim so views can group alerts without re-deriving them.
            alertType: alert.type,
            alertStatus: alert.status,
            alertSeverity: alert.severity,
          };
        });
        setIncidents(mapped);
      }
    } catch (err) {
      console.warn('Failed to load alerts from backend', err);
    }
  }, []);

  useEffect(() => {
    if (!selectedHouse) {
      setIncidents([]);
      return;
    }
    const houseId = selectedHouse.house.houseId;
    fetchHouseAlerts(houseId);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchHouseAlerts(houseId);
      }
    }, 15000);
    /**
     * `alert.created` refreshes the list and the unread badge immediately. Each alert is handled at
     * most once per session, so a reconnect that replays an event, or a Backend dedupe that
     * re-announces the same alert, cannot double-count or re-notify. `alert.deleted` (retention)
     * always refetches so the shell list shrinks after cleanup. There is no toast on this path:
     * environment telemetry updates must never produce notifications, only Backend alerts do.
     */
    const handleAlertEvent = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (detail?.houseId !== houseId) return;
      if (detail.eventType === 'alert.deleted' || detail.eventType === 'alert.read' || detail.eventType === 'alert.read_all') {
        void fetchHouseAlerts(houseId);
        return;
      }
      if (detail.eventType === 'alert.updated') {
        void fetchHouseAlerts(houseId);
        return;
      }
      if (detail.eventType !== 'alert.created') return;
      const alertId = detail.data?.alertId;
      const key = alertId === undefined || alertId === null ? `event:${detail.eventId}` : `alert:${alertId}`;
      if (seenAlertKeys.current.has(key)) return;
      seenAlertKeys.current.add(key);
      void fetchHouseAlerts(houseId);
    };
    window.addEventListener(REALTIME_EVENT, handleAlertEvent);
    return () => {
      clearInterval(interval);
      window.removeEventListener(REALTIME_EVENT, handleAlertEvent);
    };
  }, [selectedHouse?.house.houseId, fetchHouseAlerts]);

  const hasHouses = houses.length > 0;
  // Đồng bộ số sự cố chưa đọc thực tế từ Backend của ngôi nhà được chọn, không dùng fallback mock (3)
  const unresolvedCount = hasHouses ? (unreadAlertsCount ?? 0) : 0;

  const handleResolveIncident = async (id: string) => {
    const numId = Number(id);
    if (!Number.isSafeInteger(numId) || numId <= 0) return;
    const houseId = selectedHouse?.house.houseId;
    const incident = incidents.find((item) => item.id === id);
    const isFire = incident
      ? (incident.alertType?.toUpperCase().includes('FIRE') ?? incident.snapshotType === 'fire')
      : false;
    const vi = lang === 'vi';

    if (isFire) {
      const confirmed = window.confirm(
        vi
          ? 'Tôi xác nhận đã xử lý sự cố cháy và kiểm tra khu vực an toàn. Robot có thể được khôi phục nhiệm vụ sau khi hệ thống xác nhận qua realtime (không chỉ dựa vào phản hồi HTTP).'
          : 'I confirm the fire incident is handled and the area is safe. The robot may resume only after the system confirms via realtime (not HTTP alone).',
      );
      if (!confirmed) return;
    }

    try {
      if (isFire && houseId) {
        await resolveFireAlertAndAwaitRealtime(numId, houseId);
      } else {
        await alertApi.markAlertRead(numId);
        setUnreadAlertsCount((prev) => (prev && prev > 0 ? prev - 1 : 0));
      }
      if (houseId) void fetchHouseAlerts(houseId);
      window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
    } catch (err) {
      console.warn('resolve incident error', err);
    }
  };

  const handleDispatchRobot = (_incident: SecurityIncident) => {
    handleSelectTab('mission_list');
    setIsDrawerOpen(false);
  };

  const renderActiveView = () => {
    if (isSystemAdmin) {
      if (currentTab === 'profile') return <UserProfileView lang={lang} currentUser={user} onUpdateUser={handleUpdateUser} onLogout={onLogout} />;
      return <React.Suspense fallback={<div className="p-8 text-sm text-slate-500">{lang === 'vi' ? 'Đang mở khu vực quản trị…' : 'Opening administration…'}</div>}><SystemAdminPage lang={lang} currentUser={user} adminSection={adminSection} /></React.Suspense>;
    }
    // 1. Khi đang tải thông tin nhà lần đầu và chưa có dữ liệu trong cache: Hiển thị spinner, không nháy màn hình chưa tạo nhà
    if (isLoadingHouses && houses.length === 0) {
      return (
        <div className="min-h-[calc(100vh-64px)] w-full flex flex-col items-center justify-center p-6 bg-slate-50 select-none">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-semibold text-slate-500">
              {lang === 'vi' ? 'Đang tải không gian ngôi nhà...' : 'Loading home space...'}
            </span>
          </div>
        </div>
      );
    }

    // 2. Nếu đã hoàn tất tải và tài khoản thực sự chưa có bất kỳ ngôi nhà nào: Khóa mọi màn hình thiết bị/robot, chỉ mở Onboarding và Profile
    if (!isLoadingHouses && houses.length === 0) {
      if (currentTab === 'profile') {
        return (
          <UserProfileView
            lang={lang}
            currentUser={user}
            onUpdateUser={handleUpdateUser}
            onLogout={onLogout}
          />
        );
      }
      return (
        <HouseOnboardingView
          lang={lang}
          pendingInvitationsCount={pendingInvitationsCount}
          onOpenCreateHouse={() => setShowCreateHouseModal(true)}
          onOpenInvitations={() => setShowInvitationsModal(true)}
        />
      );
    }

    switch (currentTab) {
      case 'dashboard':
        return (
          <DashboardView
            lang={lang}
            selectedHouse={selectedHouse}
            telemetry={telemetry}
            setTelemetry={setTelemetry}
            onOpenIncident={handleDispatchRobot}
            incidents={incidents}
            onNavigateTab={handleSelectTab}
            liveRobotStatus={liveRobotStatus}
            houseRobotView={houseRobotView}
          />
        );
      case 'camera':
        return (
          <LiveTeleopVoiceView
            lang={lang}
            selectedHouse={selectedHouse}
          />
        );
      case 'ai_chat':
        return <AiAssistantView lang={lang} selectedHouse={selectedHouse} />;
      case 'navigation':
        return (
          <SlamStudioView
            lang={lang}
            viewMode="navigate"
            selectedHouse={selectedHouse}
            houses={houses}
            onSelectHouse={handleSelectHouse}
            telemetry={telemetry}
            onOpenNotifications={() => setIsDrawerOpen(true)}
            pendingInvitationsCount={pendingInvitationsCount}
            onLanguageChange={onLanguageChange}
            onNavigateTab={handleSelectTab}
          />
        );
      case 'slam_studio':
        return (
          <SlamStudioView
            lang={lang}
            viewMode="configure"
            selectedHouse={selectedHouse}
            houses={houses}
            onSelectHouse={handleSelectHouse}
            telemetry={telemetry}
            onOpenNotifications={() => setIsDrawerOpen(true)}
            pendingInvitationsCount={pendingInvitationsCount}
            onLanguageChange={onLanguageChange}
            onNavigateTab={handleSelectTab}
          />
        );
      case 'mapping_studio':
        return <MappingStudioPage lang={lang} selectedHouse={selectedHouse} />;
      case 'map_2d_editor':
        return (
          <Map2DEditorPage
            lang={lang}
            selectedHouse={selectedHouse}
            externalSelectedMapId={map2DEditorSelectedMapId}
            onSyncHeaderMaps={handleSyncMap2DSelector}
            onNavigateTab={handleSelectTab}
          />
        );
      case 'map_management':
        return (
          <MapManagementPage
            lang={lang}
            selectedHouse={selectedHouse}
            houses={houses}
            onSelectHouse={handleSelectHouse}
            telemetry={telemetry}
            onOpenNotifications={() => setIsDrawerOpen(true)}
            pendingInvitationsCount={pendingInvitationsCount}
            onLanguageChange={onLanguageChange}
            onNavigateTab={handleSelectTab}
          />
        );
      case 'mission_list':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="missions" onSectionChange={(sec) => handleSelectTab(sec === 'workflows' ? 'mission_workflows' : sec === 'schedules' ? 'mission_schedules' : sec === 'events' ? 'mission_events' : sec === 'test' ? 'mission_test' : sec === 'history' ? 'mission_history' : 'mission_list')} />;
      case 'mission_events':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="events" onSectionChange={(sec) => handleSelectTab(sec === 'workflows' ? 'mission_workflows' : sec === 'schedules' ? 'mission_schedules' : sec === 'events' ? 'mission_events' : sec === 'test' ? 'mission_test' : sec === 'history' ? 'mission_history' : 'mission_list')} />;
      case 'mission_history':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="history" onSectionChange={(sec) => handleSelectTab(sec === 'workflows' ? 'mission_workflows' : sec === 'schedules' ? 'mission_schedules' : sec === 'events' ? 'mission_events' : sec === 'test' ? 'mission_test' : sec === 'history' ? 'mission_history' : 'mission_list')} />;
      case 'mission_test':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="test" onSectionChange={(sec) => handleSelectTab(sec === 'workflows' ? 'mission_workflows' : sec === 'schedules' ? 'mission_schedules' : sec === 'events' ? 'mission_events' : sec === 'test' ? 'mission_test' : sec === 'history' ? 'mission_history' : 'mission_list')} />;
      case 'mission_workflows':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="workflows" onSectionChange={(sec) => handleSelectTab(sec === 'workflows' ? 'mission_workflows' : sec === 'schedules' ? 'mission_schedules' : sec === 'events' ? 'mission_events' : sec === 'test' ? 'mission_test' : sec === 'history' ? 'mission_history' : 'mission_list')} />;
      case 'mission_schedules':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="schedules" onSectionChange={(sec) => handleSelectTab(sec === 'workflows' ? 'mission_workflows' : sec === 'schedules' ? 'mission_schedules' : sec === 'events' ? 'mission_events' : sec === 'test' ? 'mission_test' : sec === 'history' ? 'mission_history' : 'mission_list')} />;
      case 'family_members':
        return <FamilyMembersPage lang={lang} selectedHouse={selectedHouse} onHouseLeft={handleHouseLeft} onHouseUpdated={handleHouseUpdated} />;
      case 'fire_matrix':
        return (
          <FireMatrixView
            lang={lang}
            selectedHouse={selectedHouse}
            houseRobotView={houseRobotView}
            liveRobotStatus={liveRobotStatus}
          />
        );
      case 'incidents':
        return (
          <IncidentsView
            lang={lang}
            selectedHouse={selectedHouse}
            incidents={incidents}
            onResolveIncident={handleResolveIncident}
            onDispatchRobot={handleDispatchRobot}
            initialAlertId={targetAlertId}
            onClearInitialAlertId={() => setTargetAlertId(null)}
          />
        );
      case 'settings':
        return (
          <SettingsView
            lang={lang}
            onLanguageChange={onLanguageChange}
            onOpenProfile={() => handleSelectTab('profile')}
            houses={houses}
            selectedHouse={selectedHouse}
            onSelectHouse={handleSelectHouse}
            onHouseUpdated={handleHouseUpdated}
            onHouseLeft={handleHouseLeft}
            onOpenCreateHouse={() => setShowCreateHouseModal(true)}
          />
        );
      case 'profile':
        return (
          <UserProfileView
            lang={lang}
            currentUser={user}
            onUpdateUser={handleUpdateUser}
            onLogout={onLogout}
          />
        );
      default:
        return (
          <DashboardView
            lang={lang}
            telemetry={telemetry}
            setTelemetry={setTelemetry}
            onOpenIncident={handleDispatchRobot}
          />
        );
    }
  };

  // 1. YouTube / Facebook-style Full-Page Skeleton Shimmer:
  // Khi vừa đăng nhập và đang tải danh sách ngôi nhà lần đầu, hiển thị UI xám mờ toàn màn hình.
  // Triệt tiêu hoàn toàn 1-2 giây giật nháy màn hình "chưa tạo nhà" hoặc sidebar bị khóa.
  if (!isSystemAdmin && isLoadingHouses && houses.length === 0) {
    return <AppLayoutSkeleton lang={lang} />;
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 font-sans text-slate-900">
      {/* 1. Navbar cố định bên trái (Left Sidebar - W: 260px) */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        adminSection={adminSection}
        onSelectAdminSection={setAdminSection}
        currentUser={user}
        onLogout={onLogout}
        lang={lang}
        unresolvedIncidentsCount={unreadAlertsCount > 0 ? unreadAlertsCount : unresolvedCount}
        hasHouses={isSystemAdmin || houses.length > 0}
        onPromptCreateHouse={() => setShowCreateHouseModal(true)}
      />

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* 2. Header cố định phía trên (Top Header - H: 64px) - Ẩn khi ở tab Bản đồ để dùng Toolbar tích hợp của Bản đồ */}
        {currentTab !== 'navigation' && currentTab !== 'slam_studio' && (
          <Header
            currentTab={currentTab}
            telemetry={telemetry}
            lang={lang}
            onLanguageChange={onLanguageChange}
            unresolvedIncidentsCount={unresolvedCount}
            onOpenNotifications={() => setIsDrawerOpen(true)}
            houses={houses}
            selectedHouse={selectedHouse}
            onSelectHouse={handleSelectHouse}
            onOpenCreateHouse={() => setShowCreateHouseModal(true)}
            onOpenInvitations={() => setShowInvitationsModal(true)}
            onOpenHouseSettings={() => setShowHouseSettingsModal(true)}
            pendingInvitationsCount={pendingInvitationsCount}
            systemAdmin={isSystemAdmin}
            map2DEditorSelector={
              currentTab === 'map_2d_editor'
                ? {
                    maps: map2DEditorHeaderMaps,
                    selectedMapId: map2DEditorSelectedMapId,
                    onSelectMap: setMap2DEditorSelectedMapId,
                  }
                : null
            }
          />
        )}

        {/* 3. View Viewport Body */}
        <main className={`flex-1 ${(currentTab === 'navigation' || currentTab === 'slam_studio') ? 'overflow-hidden bg-[#F8FAFC]' : 'overflow-y-auto bg-[#F8FAFC]'}`}>
          {renderActiveView()}
        </main>
      </div>

      {/* 4. Notifications Drawer */}
      {!isSystemAdmin && <NotificationsDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        incidents={hasHouses ? incidents : []}
        onResolveIncident={handleResolveIncident}
        onDispatchRobot={handleDispatchRobot}
        lang={lang}
        hasHouses={hasHouses}
        selectedHouseId={selectedHouse?.house?.houseId}
        onNavigateToAlert={handleNavigateToAlert}
        onRefreshUnreadCount={() => {
          if (selectedHouse) fetchHouseAlerts(selectedHouse.house.houseId);
        }}
        onOpenCreateHouse={() => {
          setIsDrawerOpen(false);
          setShowCreateHouseModal(true);
        }}
      />}

      {/* 5. House Management Modals */}
      {!isSystemAdmin && <CreateHouseModal
        isOpen={showCreateHouseModal}
        onClose={() => setShowCreateHouseModal(false)}
        onCreatedSuccess={handleHouseCreated}
      />}

      {!isSystemAdmin && <InvitationsModal
        isOpen={showInvitationsModal}
        onClose={() => setShowInvitationsModal(false)}
        onAcceptedSuccess={handleInvitationAccepted}
      />}

      {!isSystemAdmin && <HouseSettingsModal
        isOpen={showHouseSettingsModal}
        onClose={() => setShowHouseSettingsModal(false)}
        selectedHouse={selectedHouse}
        onHouseUpdated={handleHouseUpdated}
        onHouseLeft={handleHouseLeft}
        onNavigateToFullSettings={() => {
          handleSelectTab('settings');
        }}
      />}
    </div>
  );
};
