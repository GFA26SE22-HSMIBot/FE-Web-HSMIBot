import { useAppTranslation } from '../../i18n';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { WifiOff, CloudOff, RefreshCw, AlertTriangle, Save, Menu } from 'lucide-react';
import { Language, UserProfile, RobotTelemetry, SecurityIncident } from '../../types';
import { AdminSection, Sidebar, NavTabId } from './Sidebar';
import { Header, HeaderMapSelectorState } from './Header';
import { NotificationsDrawer } from './NotificationsDrawer';
import { DashboardView } from '../../features/dashboard/pages/DashboardPage';
import { useHouseRealtime } from '../../features/patrol/useHouseRealtime';
import {
  authApi,
  BackendConnectivityState,
  getBackendConnectivity,
  houseApi,
  HouseDetail,
  alertApi,
  AlertResponse,
  formatBrowserAlertNotificationContent,
  getBrowserNotificationPermission,
  isAlertSoundEnabled,
  isUrgentAlertPayload,
  playAlertTone,
  reportBackendUnavailable,
  requestBrowserNotificationPermission,
  RobotStatusResponse,
  RobotView,
  sanitizeAlertMessageForDisplay,
  setAlertSoundEnabled,
  shouldHideAlertLocation,
  showBrowserAlertNotification,
  subscribeBackendConnectivity,
  unavailableMessageForReason,
} from '../../services';
import { robotApi } from '../../services/robotApi';
import { REALTIME_EVENT, REALTIME_RESYNC, RealtimeEvent, TELEMETRY_EVENTS } from '../../services/realtimeClient';
import { incidentSeverity } from '../../services/alertSeverity';
import {
  clearAllHouseDataCaches,
  prefetchFamilyMembersData,
  prefetchFireSensorsData,
  prefetchHouseMapsData,
  prefetchHouseMissionsData,
  prefetchHouseRobotsSettingsData,
  prefetchIncidentsData,
  readCachedAlertsForHouse,
  seedIncidentsFromAlertList,
} from '../../services/houseDataCaches';
import { parseBackendDate } from '../../utils/dateTime';
import { CreateHouseModal, InvitationsModal, HouseOnboardingView, HouseSettingsModal } from '../../features/house';
import { ShimmerBlock } from '../../components/ui/SkeletonShimmer';
import { retryDynamicImport } from '../../utils/lazyWithRetry';

const loadSlamStudioPage = () => retryDynamicImport(() => import('../../features/mapping/pages/SlamStudioPage'));
const loadMapManagementPage = () => retryDynamicImport(() => import('../../features/mapping/pages/MapManagementPage'));
const loadMappingStudioPage = () => retryDynamicImport(() => import('../../features/mapping/pages/MappingStudioPage'));
const loadMap2DEditorPage = () => retryDynamicImport(() => import('../../features/mapping/pages/Map2DEditorPage'));
const loadMissionCoordinationPage = () => retryDynamicImport(() => import('../../features/patrol/pages/MissionCoordinationPage'));
const loadFamilyMembersPage = () => retryDynamicImport(() => import('../../features/family/pages/FamilyMembersPage'));
const loadFireMatrixPage = () => retryDynamicImport(() => import('../../features/fire/pages/FireMatrixPage'));
const loadLiveTeleopVoicePage = () => retryDynamicImport(() => import('../../features/camera/pages/LiveTeleopVoicePage'));
const loadAiAssistantPage = () => retryDynamicImport(() => import('../../features/ai/pages/AiAssistantPage'));
const loadIncidentsPage = () => retryDynamicImport(() => import('../../features/incidents/pages/IncidentsPage'));
const preloadIncidentsPage = loadIncidentsPage;
const loadSettingsPage = () => retryDynamicImport(() => import('../../features/settings/pages/SettingsPage'));
const loadUserProfilePage = () => retryDynamicImport(() => import('../../features/profile/pages/UserProfilePage'));
const loadSystemAdminPage = () => retryDynamicImport(() => import('../../features/admin/pages/SystemAdminPage'));

const SlamStudioView = React.lazy(() => loadSlamStudioPage().then((m) => ({ default: m.SlamStudioView })));
const MapManagementPage = React.lazy(() => loadMapManagementPage().then((m) => ({ default: m.MapManagementPage })));
const MappingStudioPage = React.lazy(() => loadMappingStudioPage().then((m) => ({ default: m.MappingStudioPage })));
const Map2DEditorPage = React.lazy(() => loadMap2DEditorPage().then((m) => ({ default: m.Map2DEditorPage })));
const MissionCoordinationView = React.lazy(() => loadMissionCoordinationPage().then((m) => ({ default: m.MissionCoordinationView })));
const FamilyMembersPage = React.lazy(() => loadFamilyMembersPage().then((m) => ({ default: m.FamilyMembersPage })));
const FireMatrixView = React.lazy(() => loadFireMatrixPage().then((m) => ({ default: m.FireMatrixView })));
const LiveTeleopVoiceView = React.lazy(() => loadLiveTeleopVoicePage().then((m) => ({ default: m.LiveTeleopVoiceView })));
const AiAssistantView = React.lazy(() => loadAiAssistantPage().then((m) => ({ default: m.AiAssistantView })));
const IncidentsView = React.lazy(() => loadIncidentsPage().then((m) => ({ default: m.IncidentsView })));
const SettingsView = React.lazy(() => loadSettingsPage().then((m) => ({ default: m.SettingsView })));
const UserProfileView = React.lazy(() => loadUserProfilePage().then((m) => ({ default: m.UserProfileView })));
const SystemAdminPage = React.lazy(() => loadSystemAdminPage().then((m) => ({ default: m.SystemAdminPage })));

const preloadedTabLoaders = new Set<() => Promise<unknown>>();

function resolveTabLoader(tab: NavTabId): (() => Promise<unknown>) | null {
  switch (tab) {
    case 'camera':
      return loadLiveTeleopVoicePage;
    case 'robot_commands':
      return loadAiAssistantPage;
    case 'navigation':
    case 'slam_studio':
      return loadSlamStudioPage;
    case 'mapping_studio':
      return loadMappingStudioPage;
    case 'map_management':
      return loadMapManagementPage;
    case 'map_2d_editor':
      return loadMap2DEditorPage;
    case 'mission_list':
    case 'mission_events':
    case 'mission_history':
    case 'mission_test':
    case 'mission_workflows':
    case 'mission_schedules':
      return loadMissionCoordinationPage;
    case 'family_members':
      return loadFamilyMembersPage;
    case 'fire_matrix':
      return loadFireMatrixPage;
    case 'incidents':
      return loadIncidentsPage;
    case 'settings':
      return loadSettingsPage;
    case 'profile':
      return loadUserProfilePage;
    case 'system_admin':
      return loadSystemAdminPage;
    default:
      return null;
  }
}

const inFlightTabPreloads = new Map<() => Promise<unknown>, Promise<void>>();

export function preloadTabChunk(tab: NavTabId): Promise<void> {
  const loader = resolveTabLoader(tab);
  if (!loader || preloadedTabLoaders.has(loader)) return Promise.resolve();
  const existing = inFlightTabPreloads.get(loader);
  if (existing) return existing;
  const task = loader()
    .then(() => {
      preloadedTabLoaders.add(loader);
    })
    .catch(() => {
      preloadedTabLoaders.delete(loader);
    })
    .finally(() => {
      if (inFlightTabPreloads.get(loader) === task) {
        inFlightTabPreloads.delete(loader);
      }
    });
  inFlightTabPreloads.set(loader, task);
  return task;
}

/**
 * Renders the generic route shimmer immediately (0ms) whenever a lazy tab chunk is still fetching,
 * so clicking a tab navigates into it right away without freezing on the previous view.
 */
const RouteViewFallback: React.FC<{ lang: Language }> = ({ lang }) => {
  return (
    <div className="p-6 space-y-5 animate-in fade-in duration-150" aria-busy="true" aria-label={lang === 'vi' ? 'Đang tải màn hình...' : 'Loading view...'}>
      <div className="flex items-center justify-between gap-4">
        <ShimmerBlock className="h-7 w-52 rounded-xl" />
        <ShimmerBlock className="h-8 w-32 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ShimmerBlock className="h-28 rounded-2xl" />
        <ShimmerBlock className="h-28 rounded-2xl" />
        <ShimmerBlock className="h-28 rounded-2xl" />
      </div>
      <ShimmerBlock className="h-80 rounded-2xl" />
    </div>
  );
};

function mapAlertResponseToSecurityIncident(alert: AlertResponse): SecurityIncident {
  // HIGH is a real Backend severity (EnvironmentMonitoringService emits HIGH and CRITICAL),
  // so it must present as a warning, never as information. The stored value is untouched.
  const sev = incidentSeverity(alert.severity);
  const parsedCreated = parseBackendDate(alert.createdAt);
  const timeStr = parsedCreated
    ? parsedCreated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';
  const rawZone = (alert.zoneNameSnapshot || alert.location?.zoneName || '').trim();
  const realZone = shouldHideAlertLocation(alert) ? '' : rawZone;
  const displayMessage = sanitizeAlertMessageForDisplay(alert);
  const evidenceList = alert.evidence || [];
  const imageEv = evidenceList.find(ev => {
    if (ev.mediaType !== 'IMAGE') return false;
    const st = (ev.uploadStatus || '').toUpperCase();
    return st === 'AVAILABLE' || !st;
  });
  const videoEv = evidenceList.find(ev => ev.mediaType === 'VIDEO');
  const thumbnailPath = imageEv
    ? (imageEv.thumbnailUrl || (imageEv.mediaId ? `/api/media/${imageEv.mediaId}/thumbnail` : null))
    : null;
  return {
    id: String(alert.id),
    severity: sev,
    title: alert.title,
    titleVI: alert.title,
    titleEN: alert.title,
    desc: displayMessage,
    descVI: displayMessage,
    descEN: displayMessage,
    timestamp: timeStr,
    date: alert.createdAt?.slice(0, 10),
    createdAt: alert.createdAt ?? null,
    readAt: alert.readAt ?? null,
    source: alert.source ?? null,
    zone: realZone,
    zoneVI: realZone,
    zoneEN: realZone,
    thumbnailPath,
    hasMedia: evidenceList.length > 0,
    mediaType: imageEv ? 'IMAGE' : (videoEv ? 'VIDEO' : null),
    mediaId: imageEv?.mediaId ?? videoEv?.mediaId ?? null,
    snapshotType: imageEv || videoEv ? 'person' : 'system',
    resolved: alert.status === 'RESOLVED' || alert.readAt !== null,
    // Backend values kept verbatim so views can group alerts without re-deriving them.
    alertType: alert.type,
    alertStatus: alert.status,
    alertSeverity: alert.severity,
  };
}

interface AppLayoutProps {
  currentUser: UserProfile;
  onLogout: () => void;
  lang: Language;
  onLanguageChange: (lang: Language) => void;
}

const VALID_TABS: NavTabId[] = [
  'dashboard', 'camera', 'robot_commands', 'navigation', 'slam_studio', 'mapping_studio', 'map_management', 'map_2d_editor',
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
  if (value === 'ai_chat' || value === 'ai-chat' || value === 'robot-commands') return '#robot_commands';
  if (value === 'camera/live' || value === 'camera/captures' || value === 'camera_captures') return '#camera';
  const routeTab = missionRouteTab(value);
  if (routeTab) return hashForTab(routeTab);
  return null;
};

const normalizeTab = (value: string): NavTabId | null => {
  if (value === 'face_id') return 'family_members';
  if (value === 'ai_chat' || value === 'ai-chat' || value === 'robot-commands') return 'robot_commands';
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

  const [alertSoundEnabled, setAlertSoundState] = useState<boolean>(() => isAlertSoundEnabled());
  const alertSoundEnabledRef = useRef(alertSoundEnabled);
  alertSoundEnabledRef.current = alertSoundEnabled;

  const handleToggleAlertSound = useCallback(() => {
    setAlertSoundState((prev) => {
      const next = !prev;
      setAlertSoundEnabled(next);
      if (next) {
        void requestBrowserNotificationPermission();
        playAlertTone('HIGH');
      }
      return next;
    });
  }, []);

  const isVIRef = useRef(isVI);
  isVIRef.current = isVI;

  useEffect(() => {
    if (isSystemAdmin || !alertSoundEnabled) return;
    if (getBrowserNotificationPermission() !== 'default') return;

    let promptInFlight = false;
    const cleanup = () => {
      window.removeEventListener('click', triggerPermissionRequest);
      window.removeEventListener('keydown', triggerPermissionRequest);
    };

    const triggerPermissionRequest = () => {
      if (promptInFlight) return;
      if (!alertSoundEnabledRef.current) return;
      if (getBrowserNotificationPermission() !== 'default') {
        cleanup();
        return;
      }
      promptInFlight = true;
      void requestBrowserNotificationPermission()
        .then((perm) => {
          if (perm !== 'default') {
            cleanup();
          }
        })
        .finally(() => {
          promptInFlight = false;
        });
    };

    window.addEventListener('click', triggerPermissionRequest, { passive: true });
    window.addEventListener('keydown', triggerPermissionRequest);
    return cleanup;
  }, [isSystemAdmin, alertSoundEnabled]);

  const map2DDirtyRef = useRef(false);
  const map2DSaveDraftRef = useRef<(() => Promise<boolean>) | null>(null);
  const [pendingTabAfterLeave, setPendingTabAfterLeave] = useState<NavTabId | null>(null);
  const [savingBeforeLeave, setSavingBeforeLeave] = useState(false);

  const handleMap2DDirtyChange = useCallback((dirty: boolean, saveDraft?: () => Promise<boolean>) => {
    map2DDirtyRef.current = dirty;
    map2DSaveDraftRef.current = saveDraft ?? null;
  }, []);

  const commitTabChange = useCallback((tab: NavTabId) => {
    setMobileNavOpen(false);
    if (isSystemAdmin && tab !== 'system_admin' && tab !== 'profile') tab = 'system_admin';
    if (!isSystemAdmin && tab === 'system_admin') tab = 'dashboard';
    preloadTabChunk(tab);
    setCurrentTab(tab);
    localStorage.setItem('hsmibot_active_tab', tab);
    try {
      window.history.replaceState(null, '', hashForTab(tab));
    } catch (e) {
      window.location.hash = hashForTab(tab).slice(1);
    }
  }, [isSystemAdmin]);

  const handleSelectTab = (tab: NavTabId) => {
    setMobileNavOpen(false);
    if (currentTab === 'map_2d_editor' && tab !== 'map_2d_editor' && map2DDirtyRef.current) {
      setPendingTabAfterLeave(tab);
      return;
    }
    commitTabChange(tab);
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [targetAlertId, setTargetAlertId] = useState<number | null>(null);
  const [targetAlertSnapshot, setTargetAlertSnapshot] = useState<AlertResponse | null>(null);
  const latestAlertsByIdRef = useRef<Map<number, AlertResponse>>(new Map());

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  const handleNavigateToAlert = (alertId: number | string, snapshot?: AlertResponse | null) => {
    setIsDrawerOpen(false);
    const idNum = typeof alertId === 'number' ? alertId : parseInt(String(alertId), 10);
    const validId = Number.isFinite(idNum) ? idNum : null;
    const resolvedSnapshot = snapshot ?? (validId !== null ? latestAlertsByIdRef.current.get(validId) ?? null : null);
    setTargetAlertId(validId);
    setTargetAlertSnapshot(resolvedSnapshot);
    handleSelectTab('incidents');
  };
  const navigateToAlertRef = useRef(handleNavigateToAlert);
  navigateToAlertRef.current = handleNavigateToAlert;
  const selectTabRef = useRef(handleSelectTab);
  selectTabRef.current = handleSelectTab;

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

  // House Management State - Khởi tạo từ bộ nhớ cache theo user.id để đăng nhập lại mở ngay lập tức ở 0ms và không nhầm giữa các tài khoản
  const userHousesCacheKey = `hsmibot_houses_cache_u_${currentUser.id}`;
  const userSelectedHouseKey = `hsmibot_selected_house_id_u_${currentUser.id}`;

  const [houses, setHouses] = useState<HouseDetail[]>(() => {
    if (currentUser.systemRole === 'ADMIN') return [];
    try {
      const cached = localStorage.getItem(userHousesCacheKey) ?? localStorage.getItem('hsmibot_houses_cache');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const [selectedHouse, setSelectedHouse] = useState<HouseDetail | null>(() => {
    if (currentUser.systemRole === 'ADMIN') return null;
    try {
      const cached = localStorage.getItem(userHousesCacheKey) ?? localStorage.getItem('hsmibot_houses_cache');
      const items: HouseDetail[] = cached ? JSON.parse(cached) : [];
      if (items.length > 0) {
        const savedIdStr = localStorage.getItem(userSelectedHouseKey) ?? localStorage.getItem('hsmibot_selected_house_id');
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
      const cached = localStorage.getItem(userHousesCacheKey) ?? localStorage.getItem('hsmibot_houses_cache');
      const items: unknown = cached ? JSON.parse(cached) : null;
      return !Array.isArray(items) || items.length === 0;
    } catch {
      return true;
    }
  });

  // Preload frequent lazy tab chunks + house API data politely on idle / hover
  const handlePrefetchTab = useCallback(async (tab: NavTabId): Promise<void> => {
    const chunkPromise = preloadTabChunk(tab);
    if (isSystemAdmin) {
      await chunkPromise;
      return;
    }
    const houseId = selectedHouse?.house?.houseId;
    if (!houseId) {
      await chunkPromise;
      return;
    }
    const isOwner = selectedHouse?.membership?.role === 'OWNER';

    let dataPromise: Promise<unknown> = Promise.resolve();
    switch (tab) {
      case 'family_members':
        dataPromise = prefetchFamilyMembersData(houseId, Boolean(isOwner));
        break;
      case 'fire_matrix':
        dataPromise = prefetchFireSensorsData(houseId);
        break;
      case 'navigation':
      case 'slam_studio':
      case 'mapping_studio':
      case 'map_management':
      case 'map_2d_editor':
        dataPromise = prefetchHouseMapsData(houseId);
        break;
      case 'mission_list':
      case 'mission_history':
      case 'mission_workflows':
      case 'mission_schedules':
        dataPromise = prefetchHouseMissionsData(houseId);
        break;
      case 'incidents':
        dataPromise = prefetchIncidentsData(houseId);
        break;
      case 'settings':
        dataPromise = prefetchHouseRobotsSettingsData(houseId);
        break;
      default:
        break;
    }
    await Promise.allSettled([chunkPromise, dataPromise]);
  }, [isSystemAdmin, selectedHouse?.house?.houseId, selectedHouse?.membership?.role]);

  useEffect(() => {
    if (!isSystemAdmin && isLoadingHouses) return;
    let cancelled = false;
    const queue: NavTabId[] = isSystemAdmin
      ? ['system_admin', 'profile']
      : [
          'incidents',
          'navigation',
          'mapping_studio',
          'mission_list',
          'family_members',
          'fire_matrix',
          'camera',
          'robot_commands',
          'map_management',
          'map_2d_editor',
          'settings',
        ];
    const timers = new Set<number>();
    const waitMs = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(() => {
          timers.delete(id);
          resolve();
        }, ms);
        timers.add(id);
      });

    const runSequentialWarmup = async () => {
      for (const tab of queue) {
        if (cancelled) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          await waitMs(800);
          if (cancelled) return;
        }
        await handlePrefetchTab(tab);
        if (cancelled) return;
        await waitMs(250);
      }
    };

    const winWithIdle = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (cancelled) return;
      if (typeof winWithIdle.requestIdleCallback === 'function') {
        idleId = winWithIdle.requestIdleCallback(() => {
          void runSequentialWarmup();
        }, { timeout: 2000 });
      } else {
        void runSequentialWarmup();
      }
    }, 2000);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      if (idleId !== null && typeof winWithIdle.cancelIdleCallback === 'function') {
        winWithIdle.cancelIdleCallback(idleId);
      }
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, [isSystemAdmin, isLoadingHouses, handlePrefetchTab]);

  const [showCreateHouseModal, setShowCreateHouseModal] = useState<boolean>(false);
  const [showInvitationsModal, setShowInvitationsModal] = useState<boolean>(false);
  const [showHouseSettingsModal, setShowHouseSettingsModal] = useState<boolean>(false);
  const [pendingInvitationsCount, setPendingInvitationsCount] = useState<number>(0);
  const [unreadAlertsCount, setUnreadAlertsCount] = useState<number | null>(null);
  const [map2DEditorHeaderMaps, setMap2DEditorHeaderMaps] = useState<HeaderMapSelectorState['maps']>([]);
  const [map2DEditorSelectedMapId, setMap2DEditorSelectedMapId] = useState<number | null>(null);
  const [backendConn, setBackendConn] = useState<BackendConnectivityState>(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { unavailable: true, reason: 'offline', statusCode: null, updatedAt: Date.now() };
    }
    return getBackendConnectivity();
  });
  const [reconnectingBackend, setReconnectingBackend] = useState(false);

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
      const savedIdStr = localStorage.getItem(userSelectedHouseKey) ?? localStorage.getItem('hsmibot_selected_house_id');
      void houseApi
        .listMyInvitations('PENDING', 0, 1)
        .then((invRes) => setPendingInvitationsCount(invRes.totalElements || 0))
        .catch(() => undefined);
      if (!selectedHouse) {
        void alertApi
          .getUnreadCount()
          .then((unread) => setUnreadAlertsCount(typeof unread === 'number' ? unread : 0))
          .catch(() => undefined);
      }

      const res = await houseApi.listMyHouses(0, 50);
      const items = res.items || [];
      const hasOwner = items.some((h) => h.membership?.role === 'OWNER');
      const hasMember = items.some((h) => h.membership?.role === 'MEMBER');
      if (hasMember && !hasOwner) {
        try {
          sessionStorage.setItem(
            'hsmibot_login_notice',
            isVI
              ? 'Tài khoản thành viên chỉ được đăng nhập trên ứng dụng điện thoại.'
              : 'Member accounts can only sign in on the Mobile app.'
          );
        } catch {
          /* ignore storage errors */
        }
        localStorage.removeItem('hsmibot_houses_cache');
        localStorage.removeItem(userHousesCacheKey);
        localStorage.removeItem('hsmibot_selected_house_id');
        localStorage.removeItem(userSelectedHouseKey);
        clearAllHouseDataCaches();
        onLogout();
        return;
      }
      const serializedItems = JSON.stringify(items);
      setHouses(prev => (JSON.stringify(prev) === serializedItems ? prev : items));
      localStorage.setItem('hsmibot_houses_cache', serializedItems);
      localStorage.setItem(userHousesCacheKey, serializedItems);

      if (items.length > 0) {
        const savedId = savedIdStr ? parseInt(savedIdStr, 10) : null;
        const found = items.find(h => h.house.houseId === savedId);
        if (found) {
          setSelectedHouse(prev =>
            prev && JSON.stringify(prev) === JSON.stringify(found) ? prev : found
          );
          localStorage.setItem('hsmibot_selected_house_id', String(found.house.houseId));
          localStorage.setItem(userSelectedHouseKey, String(found.house.houseId));
        } else {
          const fallback = items[0];
          setSelectedHouse(prev =>
            prev && JSON.stringify(prev) === JSON.stringify(fallback) ? prev : fallback
          );
          localStorage.setItem('hsmibot_selected_house_id', String(fallback.house.houseId));
          localStorage.setItem(userSelectedHouseKey, String(fallback.house.houseId));
        }
      } else {
        setSelectedHouse(null);
        localStorage.removeItem('hsmibot_selected_house_id');
        localStorage.removeItem(userSelectedHouseKey);
        localStorage.removeItem('hsmibot_houses_cache');
        localStorage.removeItem(userHousesCacheKey);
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

    // Auto-polling kiểm tra nhà & lời mời mới mỗi 15 giây (đã có focus/visibility/event cập nhật tức thì)
    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible') loadHouses(true);
    }, 15000);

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

  const handleRetryConnection = async () => {
    if (reconnectingBackend) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      reportBackendUnavailable('offline', null);
      return;
    }
    setReconnectingBackend(true);
    try {
      await authApi.getMe();
      if (!isSystemAdmin) {
        await loadHouses(true);
      }
      window.dispatchEvent(new CustomEvent(REALTIME_RESYNC));
    } catch {
      // authApi.authFetch updates backend connectivity state automatically
    } finally {
      setReconnectingBackend(false);
    }
  };

  const handleRetryRef = useRef(handleRetryConnection);
  handleRetryRef.current = handleRetryConnection;

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      reportBackendUnavailable('offline', null);
    }
    setBackendConn(getBackendConnectivity());

    const unsubscribe = subscribeBackendConnectivity((nextState) => {
      setBackendConn(nextState);
    });

    const handleOffline = () => {
      reportBackendUnavailable('offline', null);
    };

    const handleOnline = () => {
      if (getBackendConnectivity().unavailable) {
        void handleRetryRef.current();
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      unsubscribe();
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const handleSelectHouse = (house: HouseDetail) => {
    setSelectedHouse(house);
    localStorage.setItem('hsmibot_selected_house_id', String(house.house.houseId));
    localStorage.setItem(userSelectedHouseKey, String(house.house.houseId));
    alertApi.listAlerts({ houseId: house.house.houseId, unread: true, size: 1 })
      .then(res => setUnreadAlertsCount(res.totalElements || 0))
      .catch(() => {});
  };

  const handleHouseCreated = (newHouse: HouseDetail) => {
    setHouses(prev => [newHouse, ...prev]);
    setSelectedHouse(newHouse);
    localStorage.setItem('hsmibot_selected_house_id', String(newHouse.house.houseId));
    localStorage.setItem(userSelectedHouseKey, String(newHouse.house.houseId));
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
    const level = initialRobotCache.status?.batteryLevel;
    const cachedBattery = isOnline && typeof level === 'number' && Number.isFinite(level)
      ? Math.max(0, Math.min(100, Math.round(level))) : null;
    return {
      battery: cachedBattery,
      isCharging: false,
      isDocked: false,
      ros2Connected: isOnline,
      cloudSync: true,
      mode: 'patrol',
      currentZone: isOnline ? initialRobotCache.status?.currentZone?.zoneName ?? '' : '',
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
    setLiveRobotStatus(current => current && status && current.robotId === status.robotId
      && Date.parse(current.lastSeenAt ?? '') > Date.parse(status.lastSeenAt ?? '') ? current : status);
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
      const level = status.batteryLevel;
      const batteryPct = status.online && typeof level === 'number' && Number.isFinite(level)
        ? Math.max(0, Math.min(100, Math.round(level))) : null;
      setTelemetry((prev) => ({
        ...prev,
        ros2Connected: Boolean(status.online),
        cloudSync: true,
        battery: batteryPct,
        currentZone: status.online ? status.currentZone?.zoneName ?? '' : '',
      }));
    } else {
      setTelemetry((prev) => ({
        ...prev,
        ros2Connected: false,
        currentZone: '',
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

    // Poll định kỳ mỗi 6s làm dự phòng khi kết nối STOMP WebSocket gián đoạn
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollRobotStatus(houseId);
      }
    }, 6000);

    const handleRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (detail?.houseId !== houseId) return;
      // The whole telemetry stream arrives about once per second and already carries the robot
      // status payload, so none of it may trigger a REST poll of its own. State-change events
      // (robot.status.changed, mission.*, alert.created) and reconnect resyncs still poll, and the
      // bounded 3.5 s interval below remains the fallback.
      if (detail.eventType === 'robot.telemetry.updated' || detail.eventType === 'robot.position.updated') {
        const data = detail.data;
        if (data && typeof data.lastSeenAt === 'string' && Object.hasOwn(data, 'currentZone')) {
          const lastSeenAt = data.lastSeenAt;
          setLiveRobotStatus(current => {
            if (!current || current.robotId !== detail.robotId
                || Date.parse(current.lastSeenAt ?? '') > Date.parse(lastSeenAt)) return current;
            return {
              ...current,
              lastSeenAt,
              pose: (data.pose ?? null) as RobotStatusResponse['pose'],
              currentZone: data.currentZone as RobotStatusResponse['currentZone'],
            };
          });
        }
      }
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
  const [incidents, setIncidents] = useState<SecurityIncident[]>(() => {
    const hId = selectedHouse?.house.houseId;
    const cached = readCachedAlertsForHouse(hId);
    if (cached) {
      for (const rawAlert of cached) {
        latestAlertsByIdRef.current.set(rawAlert.id, rawAlert);
      }
      return cached.map(mapAlertResponseToSecurityIncident);
    }
    return [];
  });
  const [incidentsLoading, setIncidentsLoading] = useState<boolean>(() => {
    const hId = selectedHouse?.house.houseId;
    return Boolean(hId && readCachedAlertsForHouse(hId) === null);
  });
  const activeAlertsHouseIdRef = useRef<number | null>(selectedHouse?.house.houseId ?? null);
  activeAlertsHouseIdRef.current = selectedHouse?.house.houseId ?? null;
  const alertsRequestSeqRef = useRef<number>(0);
  const seededAlertsHouseIdRef = useRef<number | null>(null);
  const prevTabForAlertsRef = useRef<NavTabId>(currentTab);
  /** Alert/event IDs already acted on, so a replayed realtime event or REST poll never double-notifies. */
  const seenAlertKeys = useRef<Set<string>>(new Set());

  const notifyUrgentAlertIfNew = useCallback(
    (key: string, alertData: Record<string, unknown> | null, alertId?: unknown) => {
      if (seenAlertKeys.current.has(key)) return false;
      seenAlertKeys.current.add(key);
      const urgent = isUrgentAlertPayload(alertData) && alertSoundEnabledRef.current;
      if (urgent) playAlertTone(typeof alertData?.severity === 'string' ? alertData.severity : null);
      if (urgent || alertData?.type === 'PERSON_DETECTED') {
        const { title: alertTitle, body: alertBody } = formatBrowserAlertNotificationContent(
          alertData,
          isVIRef.current
        );
        showBrowserAlertNotification({
          title: alertTitle,
          body: alertBody,
          tag: key,
          allowWhenFocused: true,
          onClick: () => {
            if (alertId !== undefined && alertId !== null) {
              navigateToAlertRef.current(String(alertId));
            } else {
              selectTabRef.current('incidents');
            }
          },
        });
      }
      return true;
    },
    []
  );

  // Tải danh sách cảnh báo thực tế từ Backend của ngôi nhà
  const fetchHouseAlerts = useCallback(async (houseId: number) => {
    const reqSeq = ++alertsRequestSeqRef.current;
    try {
      const [alertPage, unreadCount] = await Promise.allSettled([
        alertApi.listAlerts({ houseId, size: 20, sort: 'createdAt,desc' }),
        alertApi.getUnreadCount(),
      ]);
      if (activeAlertsHouseIdRef.current !== houseId || alertsRequestSeqRef.current !== reqSeq) return;
      const pageAlerts =
        alertPage.status === 'fulfilled' && Array.isArray(alertPage.value?.content)
          ? alertPage.value.content
          : null;
      const pageUnreadCount = pageAlerts ? pageAlerts.filter((rawAlert) => !rawAlert.readAt).length : null;
      if (unreadCount.status === 'fulfilled' && typeof unreadCount.value === 'number') {
        setUnreadAlertsCount(Math.max(unreadCount.value, pageUnreadCount ?? 0));
      } else if (pageUnreadCount !== null) {
        setUnreadAlertsCount(pageUnreadCount);
      }
      if (pageAlerts) {
        const nextMap = new Map<number, AlertResponse>();
        for (const rawAlert of pageAlerts) {
          nextMap.set(rawAlert.id, rawAlert);
        }
        latestAlertsByIdRef.current = nextMap;
        seedIncidentsFromAlertList(
          houseId,
          pageAlerts,
          alertPage.status === 'fulfilled' ? (alertPage.value.totalElements ?? pageAlerts.length) : pageAlerts.length
        );
        if (pageAlerts.length > 0) {
          void preloadIncidentsPage();
        }
        setIncidents(pageAlerts.map(mapAlertResponseToSecurityIncident));

        if (seededAlertsHouseIdRef.current !== houseId) {
          for (const rawAlert of pageAlerts) {
            seenAlertKeys.current.add(`alert:${rawAlert.id}`);
          }
          seededAlertsHouseIdRef.current = houseId;
        } else {
          for (const rawAlert of pageAlerts) {
            if (!rawAlert.readAt) {
              notifyUrgentAlertIfNew(
                `alert:${rawAlert.id}`,
                rawAlert as unknown as Record<string, unknown>,
                rawAlert.id
              );
            }
          }
        }
      }
    } catch (err) {
      console.warn('Failed to load alerts from backend', err);
    } finally {
      if (activeAlertsHouseIdRef.current === houseId && alertsRequestSeqRef.current === reqSeq) {
        setIncidentsLoading(false);
      }
    }
  }, [notifyUrgentAlertIfNew]);

  useEffect(() => {
    seededAlertsHouseIdRef.current = null;
    if (!selectedHouse) {
      alertsRequestSeqRef.current += 1;
      setIncidents([]);
      setIncidentsLoading(false);
      return;
    }
    const houseId = selectedHouse.house.houseId;
    const cached = readCachedAlertsForHouse(houseId);
    if (cached !== null) {
      const nextMap = new Map<number, AlertResponse>();
      for (const rawAlert of cached) {
        nextMap.set(rawAlert.id, rawAlert);
      }
      latestAlertsByIdRef.current = nextMap;
      setIncidents(cached.map(mapAlertResponseToSecurityIncident));
      setIncidentsLoading(false);
    } else {
      latestAlertsByIdRef.current = new Map();
      setIncidents([]);
      setIncidentsLoading(true);
    }
    void fetchHouseAlerts(houseId);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchHouseAlerts(houseId);
      }
    }, 15000);
    // Confirmed alerts and escalations can notify directly from STOMP; REST refreshes the journal.
    const handleAlertEvent = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (detail?.houseId !== houseId) return;
      if (detail.eventType === 'alert.deleted' || detail.eventType === 'alert.read' || detail.eventType === 'alert.read_all') {
        void fetchHouseAlerts(houseId);
        return;
      }
      if (detail.eventType === 'recognition.updated') {
        const recStatus = typeof detail.data?.status === 'string' ? detail.data.status.toUpperCase() : '';
        if (recStatus === 'UNKNOWN' || detail.data?.alertId != null) {
          void fetchHouseAlerts(houseId);
        }
        return;
      }
      const alertData = (detail.data && typeof detail.data === 'object' ? detail.data : null) as Record<string, unknown> | null;
      const escalated = detail.eventType === 'alert.updated' && alertData?.reason === 'ESCALATED';
      if (detail.eventType !== 'alert.created' && !escalated) {
        if (detail.eventType === 'alert.updated') void fetchHouseAlerts(houseId);
        return;
      }
      const alertId = alertData?.alertId;
      const key = alertId === undefined || alertId === null
        ? `event:${detail.eventId}`
        : `alert:${alertId}${escalated ? `:severity:${alertData?.newSeverity}` : ''}`;
      if (!notifyUrgentAlertIfNew(key, alertData, alertId)) return;
      void fetchHouseAlerts(houseId);
    };
    const handleAlertsRefresh = () => {
      void fetchHouseAlerts(houseId);
    };
    const handleAlertsVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchHouseAlerts(houseId);
      }
    };
    window.addEventListener(REALTIME_EVENT, handleAlertEvent);
    window.addEventListener(REALTIME_RESYNC, handleAlertsRefresh);
    window.addEventListener('hsmibot:alerts-updated', handleAlertsRefresh);
    window.addEventListener('focus', handleAlertsRefresh);
    document.addEventListener('visibilitychange', handleAlertsVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener(REALTIME_EVENT, handleAlertEvent);
      window.removeEventListener(REALTIME_RESYNC, handleAlertsRefresh);
      window.removeEventListener('hsmibot:alerts-updated', handleAlertsRefresh);
      window.removeEventListener('focus', handleAlertsRefresh);
      document.removeEventListener('visibilitychange', handleAlertsVisibility);
    };
  }, [selectedHouse?.house.houseId, fetchHouseAlerts]);

  useEffect(() => {
    const prevTab = prevTabForAlertsRef.current;
    prevTabForAlertsRef.current = currentTab;
    const houseId = selectedHouse?.house.houseId;
    if (prevTab !== 'dashboard' && currentTab === 'dashboard' && houseId) {
      void fetchHouseAlerts(houseId);
    }
  }, [currentTab, selectedHouse?.house.houseId, fetchHouseAlerts]);

  const hasHouses = houses.length > 0;
  // Đồng bộ số sự cố chưa đọc thực tế từ Backend của ngôi nhà được chọn, không dùng fallback mock (3)
  const unresolvedCount = hasHouses ? (unreadAlertsCount ?? 0) : 0;

  const handleResolveIncident = async (id: string) => {
    const numId = Number(id);
    if (Number.isSafeInteger(numId) && numId > 0) {
      try {
        const updated = await alertApi.markAlertRead(numId);
        const readTimestamp = updated?.readAt || new Date().toISOString();
        setIncidents(prev => prev.map(item => (
          item.id === id
            ? { ...item, resolved: true, readAt: item.readAt || readTimestamp }
            : item
        )));
        setUnreadAlertsCount(prev => (prev && prev > 0 ? prev - 1 : 0));
        window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      } catch (err) {
        console.warn('markRead error', err);
      }
      return;
    }
    const readTimestamp = new Date().toISOString();
    setIncidents(prev => prev.map(item => (
      item.id === id
        ? { ...item, resolved: true, readAt: item.readAt || readTimestamp }
        : item
    )));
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
            onInspectIncident={(incident) => handleNavigateToAlert(incident.id)}
            onMarkIncidentRead={handleResolveIncident}
            incidents={incidents}
            incidentsLoading={incidentsLoading}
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
      case 'robot_commands':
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
            onDirtyStateChange={handleMap2DDirtyChange}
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
            initialAlert={targetAlertSnapshot}
            onClearInitialAlertId={() => {
              setTargetAlertId(null);
              setTargetAlertSnapshot(null);
            }}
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

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 font-sans text-slate-900">
      {/* 1. Navbar cố định bên trái (Desktop Sidebar) + Mobile Slide-Out Drawer */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        adminSection={adminSection}
        onSelectAdminSection={setAdminSection}
        currentUser={user}
        onLogout={() => {
          clearAllHouseDataCaches();
          onLogout();
        }}
        lang={lang}
        unresolvedIncidentsCount={unreadAlertsCount > 0 ? unreadAlertsCount : unresolvedCount}
        hasHouses={isSystemAdmin || houses.length > 0}
        onPromptCreateHouse={() => setShowCreateHouseModal(true)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onPrefetchTab={handlePrefetchTab}
      />

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative">
        {/* 2. Header cố định phía trên (Top Header - H: 64px) - Ẩn khi ở tab Bản đồ để dùng Toolbar tích hợp của Bản đồ */}
        {currentTab !== 'navigation' && currentTab !== 'slam_studio' ? (
          <Header
            currentTab={currentTab}
            telemetry={telemetry}
            lang={lang}
            onLanguageChange={onLanguageChange}
            unresolvedIncidentsCount={unresolvedCount}
            onOpenNotifications={() => {
              if (!isSystemAdmin && alertSoundEnabledRef.current && getBrowserNotificationPermission() === 'default') {
                void requestBrowserNotificationPermission();
              }
              setIsDrawerOpen(true);
            }}
            houses={houses}
            selectedHouse={selectedHouse}
            onSelectHouse={handleSelectHouse}
            onOpenCreateHouse={() => setShowCreateHouseModal(true)}
            onOpenInvitations={() => setShowInvitationsModal(true)}
            onOpenHouseSettings={() => setShowHouseSettingsModal(true)}
            pendingInvitationsCount={pendingInvitationsCount}
            systemAdmin={isSystemAdmin}
            alertSoundEnabled={alertSoundEnabled}
            onToggleAlertSound={handleToggleAlertSound}
            onOpenMobileMenu={() => setMobileNavOpen(true)}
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
        ) : (
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            data-testid="floating-mobile-menu-btn"
            aria-label={isVI ? 'Mở menu điều hướng' : 'Open navigation menu'}
            className="md:hidden fixed top-3 left-3 z-30 p-2.5 rounded-xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-lg text-slate-700 hover:bg-white transition cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        {/* Global Backend / Network Outage Banner */}
        {backendConn.unavailable && (
          <div
            role="status"
            aria-live="polite"
            className="shrink-0 bg-amber-50/95 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {backendConn.reason === 'offline' ? (
                <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <CloudOff className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span className="font-medium leading-relaxed">
                {unavailableMessageForReason(backendConn.reason, isVI)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleRetryConnection}
              disabled={reconnectingBackend}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100/70 disabled:opacity-60 disabled:cursor-not-allowed transition shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reconnectingBackend ? 'animate-spin' : ''}`} />
              <span>
                {reconnectingBackend
                  ? (isVI ? 'Đang thử lại...' : 'Reconnecting...')
                  : (isVI ? 'Thử kết nối lại' : 'Reconnect')}
              </span>
            </button>
          </div>
        )}

        {/* 3. View Viewport Body */}
        <main className={`flex-1 relative ${(currentTab === 'navigation' || currentTab === 'slam_studio' || currentTab === 'robot_commands') ? 'overflow-hidden bg-[#F8FAFC]' : 'overflow-y-auto bg-[#F8FAFC]'}`}>
          <React.Suspense fallback={<RouteViewFallback lang={lang} />}>
            {renderActiveView()}
          </React.Suspense>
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

      {/* Unsaved 2D Floorplan Guard Modal */}
      {pendingTabAfterLeave && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
          onClick={() => !savingBeforeLeave && setPendingTabAfterLeave(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isVI ? 'Bạn có thay đổi chưa lưu trên sơ đồ 2D' : 'Unsaved 2D floorplan changes'}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isVI ? 'Bạn có thay đổi chưa lưu trên sơ đồ 2D' : 'Unsaved changes on 2D floorplan'}
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {isVI
                    ? 'Nếu chuyển sang mục khác ngay bây giờ, các chỉnh sửa vẽ phòng hoặc gọn tường chưa lưu sẽ bị mất.'
                    : 'If you leave now, your unsaved room edits and wall cleanups will be lost.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={savingBeforeLeave}
                onClick={() => setPendingTabAfterLeave(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                {isVI ? 'Ở lại chỉnh tiếp' : 'Stay'}
              </button>
              <button
                type="button"
                disabled={savingBeforeLeave}
                onClick={() => {
                  const target = pendingTabAfterLeave;
                  map2DDirtyRef.current = false;
                  setPendingTabAfterLeave(null);
                  commitTabChange(target);
                }}
                className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer disabled:opacity-50"
              >
                {isVI ? 'Bỏ thay đổi' : 'Discard'}
              </button>
              <button
                type="button"
                disabled={savingBeforeLeave}
                onClick={async () => {
                  const target = pendingTabAfterLeave;
                  setSavingBeforeLeave(true);
                  const ok = await (map2DSaveDraftRef.current?.() ?? Promise.resolve(false));
                  setSavingBeforeLeave(false);
                  if (ok) {
                    map2DDirtyRef.current = false;
                    setPendingTabAfterLeave(null);
                    commitTabChange(target);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingBeforeLeave
                  ? (isVI ? 'Đang lưu...' : 'Saving...')
                  : (isVI ? 'Lưu nháp & Chuyển' : 'Save Draft & Leave')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
