import { useAppTranslation } from '../../i18n';
import React, { useState, useEffect } from 'react';
import { Language, UserProfile, RobotTelemetry, SecurityIncident } from '../../types';
import { AdminSection, Sidebar, NavTabId } from './Sidebar';
import { Header } from './Header';
import { NotificationsDrawer } from './NotificationsDrawer';
import { DashboardView } from '../../features/dashboard';
import { SlamStudioView } from '../../features/mapping';
import { MapManagementPage } from '../../features/mapping/pages/MapManagementPage';
import { MissionCoordinationView } from '../../features/patrol';
import { useHouseRealtime } from '../../features/patrol/useHouseRealtime';
import { FamilyMembersPage } from '../../features/family';
import { FireMatrixView } from '../../features/fire';
import { LiveTeleopVoiceView } from '../../features/camera';
import { IncidentsView } from '../../features/incidents';
import { SettingsView } from '../../features/settings';
import { UserProfileView } from '../../features/profile';
import { houseApi, HouseDetail, alertApi } from '../../services';
import { robotApi } from '../../services/robotApi';
import { CreateHouseModal, InvitationsModal, HouseOnboardingView, HouseSettingsModal } from '../../features/house';

const SystemAdminPage = React.lazy(() => import('../../features/admin').then((module) => ({ default: module.SystemAdminPage })));

interface AppLayoutProps {
  currentUser: UserProfile;
  onLogout: () => void;
  lang: Language;
  onLanguageChange: (lang: Language) => void;
}

const VALID_TABS: NavTabId[] = [
  'dashboard', 'camera', 'navigation', 'slam_studio', 'map_management', 
  'mission_list', 'mission_events', 'mission_history', 'mission_test', 'mission_workflows', 'mission_schedules', 'mission_bindings', 'mission_runs', 'mission_live', 'family_members', 'fire_matrix', 'incidents',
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
    if (section === 'bindings') return 'mission_bindings';
    if (section === 'runs') return 'mission_runs';
    if (section === 'live') return 'mission_live';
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
  const routeTab = missionRouteTab(value);
  if (routeTab) return hashForTab(routeTab);
  return null;
};

const normalizeTab = (value: string): NavTabId | null => {
  if (value === 'face_id') return 'family_members';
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
  if (tab === 'mission_bindings') return '#mission-coordination/bindings';
  if (tab === 'mission_runs') return '#mission-coordination/runs';
  if (tab === 'mission_live') return '#mission-coordination/live';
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
        alertApi.listAlerts({ houseId: targetHouseId, unread: true, size: 1 }),
      ]);

      if (invRes.status === 'fulfilled') {
        setPendingInvitationsCount(invRes.value.totalElements || 0);
      }

      if (alertRes.status === 'fulfilled') {
        setUnreadAlertsCount(alertRes.value.totalElements || 0);
      }

      if (res.status === 'fulfilled') {
        const items = res.value.items || [];
        setHouses(items);
        localStorage.setItem('hsmibot_houses_cache', JSON.stringify(items));

        if (items.length > 0) {
          const savedId = savedIdStr ? parseInt(savedIdStr, 10) : null;
          const found = items.find(h => h.house.houseId === savedId);
          if (found) {
            setSelectedHouse(found);
          } else {
            setSelectedHouse(items[0]);
            localStorage.setItem('hsmibot_selected_house_id', String(items[0].house.houseId));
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

  // Robot live telemetry state
  const [telemetry, setTelemetry] = useState<RobotTelemetry>({
    battery: 88,
    isCharging: false,
    isDocked: false,
    ros2Connected: false,
    cloudSync: true,
    mode: 'patrol',
    currentZone: t('common:livingRoomZoneA'),
    speed: 0.35,
    fps: 30,
    lidarPoints: 18400,
    temperature: 34.2,
    signalStrength: 96,
    cpuUsage: 28,
    ramUsage: 45,
    activeNodeCount: 16,
    odometryDistance: 42.84
  });

  // Security Incidents state
  const [incidents, setIncidents] = useState<SecurityIncident[]>([
    {
      id: 'inc_1',
      severity: 'danger',
      titleVI: 'Phát hiện Chuyển động Lạ tại Cửa Ban Công',
      titleEN: 'Unauthorized Motion Detected at Balcony Door',
      descVI: 'AI phát hiện hình thể người lạ đứng gần cửa sổ ban công lúc 02:14 sáng vượt ngưỡng cảnh báo.',
      descEN: 'Neural vision identified unknown humanoid figure lingering near balcony door at 02:14 AM.',
      timestamp: '10 mins ago',
      zoneVI: 'Ban Công Tầng 1',
      zoneEN: 'Balcony 1st Floor',
      snapshotType: 'person',
      resolved: false
    },
    {
      id: 'inc_2',
      severity: 'warning',
      titleVI: 'Cảnh Báo Nhiệt Độ Cục Bộ Khu Vực Bếp',
      titleEN: 'Thermal Anomaly Detected in Kitchen Zone',
      descVI: 'Cảm biến hồng ngoại ghi nhận nhiệt độ tăng đột biến 48°C gần bếp nấu trong khi không có người.',
      descEN: 'Infrared sensor flagged sudden 48°C heat plume near cooktop while zone is vacant.',
      timestamp: '25 mins ago',
      zoneVI: 'Khu Vực Bếp Ăn',
      zoneEN: 'Kitchen Cooking Island',
      snapshotType: 'fire',
      resolved: false
    },
    {
      id: 'inc_3',
      severity: 'warning',
      titleVI: 'Cửa Chính Chưa Đóng Hoàn Toàn',
      titleEN: 'Front Entrance Door Ajar / Unlatched',
      descVI: 'Cảm biến từ trường và camera xác nhận chốt khóa cửa chính chưa được gài sau 5 phút.',
      descEN: 'Magnetic contact & SLAM camera confirm main foyer door is unlatched for over 5 minutes.',
      timestamp: '1 hour ago',
      zoneVI: 'Sảnh Đón Chính',
      zoneEN: 'Main Entrance Foyer',
      snapshotType: 'door',
      resolved: false
    },
    {
      id: 'inc_4',
      severity: 'safe',
      titleVI: 'Thú Cưng Di Chuyển Bình Thường',
      titleEN: 'Pet Activity Verified Safe',
      descVI: 'Nhận diện chó Golden Retriever di chuyển trong phòng khách, trạng thái bình thường.',
      descEN: 'Golden Retriever roaming in living room, classified as safe domestic activity.',
      timestamp: '3 hours ago',
      zoneVI: 'Phòng Khách',
      zoneEN: 'Living Room',
      snapshotType: 'pet',
      resolved: true
    }
  ]);

  const hasHouses = houses.length > 0;
  // Đồng bộ số sự cố chưa đọc thực tế từ Backend của ngôi nhà được chọn, không dùng fallback mock (3)
  const unresolvedCount = hasHouses ? (unreadAlertsCount ?? 0) : 0;

  const handleResolveIncident = (id: string) => {
    setIncidents(prev => prev.map(item => item.id === id ? { ...item, resolved: true } : item));
  };

  const handleDispatchRobot = (incident: SecurityIncident) => {
    setTelemetry(prev => ({
      ...prev,
      mode: 'patrol',
      currentZone: lang === 'vi' ? incident.zoneVI : incident.zoneEN,
      isDocked: false,
      isCharging: false
    }));
    handleSelectTab('dashboard');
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
          />
        );
      case 'camera':
        return <LiveTeleopVoiceView lang={lang} selectedHouse={selectedHouse} />;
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
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="missions" />;
      case 'mission_events':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="events" />;
      case 'mission_history':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="history" />;
      case 'mission_test':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="test" />;
      case 'mission_workflows':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="workflows" />;
      case 'mission_schedules':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="schedules" />;
      case 'mission_bindings':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="bindings" />;
      case 'mission_runs':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="runs" />;
      case 'mission_live':
        return <MissionCoordinationView lang={lang} selectedHouse={selectedHouse} activeSection="live" />;
      case 'family_members':
        return <FamilyMembersPage lang={lang} selectedHouse={selectedHouse} onHouseLeft={handleHouseLeft} />;
      case 'fire_matrix':
        return <FireMatrixView lang={lang} selectedHouse={selectedHouse} />;
      case 'incidents':
        return (
          <IncidentsView
            lang={lang}
            selectedHouse={selectedHouse}
            incidents={incidents}
            onResolveIncident={handleResolveIncident}
            onDispatchRobot={handleDispatchRobot}
          />
        );
      case 'settings':
        return (
          <SettingsView
            lang={lang}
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
      {/* 1. Navbar cố định bên trái (Left Sidebar - W: 260px) */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        adminSection={adminSection}
        onSelectAdminSection={setAdminSection}
        currentUser={user}
        onLogout={onLogout}
        lang={lang}
        unresolvedIncidentsCount={unresolvedCount}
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
