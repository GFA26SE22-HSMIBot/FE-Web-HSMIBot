import { useAppTranslation } from '../../i18n';
import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Video, 
  Map, 
  Layers,
  CalendarClock, 
  UserCheck, 
  Flame, 
  ShieldAlert, 
  Activity, 
  Settings, 
  LogOut, 
  Cpu,
  Radio,
  Smartphone,
  PanelLeftClose,
  PanelLeftOpen,
  Bot,
  Mic,
  Lock,
  Navigation,
  ChevronDown,
  ClipboardList,
  History,
  FlaskConical,
  Workflow,
  Link2,
  Play,
  RadioTower,
  ShieldCheck,
  Users,
  FileClock,
  Wrench,
  LockKeyhole,
  Settings2,
  Images,
  Radar,
  PenTool,
  X
} from 'lucide-react';
import { Language, UserProfile } from '../../types';
import { translations } from '../../i18n/translations';

export type NavTabId = 'dashboard' | 'camera' | 'robot_commands' | 'navigation' | 'slam_studio' | 'mapping_studio' | 'map_management' | 'map_2d_editor' | 'mission_list' | 'mission_events' | 'mission_history' | 'mission_test' | 'mission_workflows' | 'mission_schedules' | 'family_members' | 'fire_matrix' | 'incidents' | 'settings' | 'profile' | 'system_admin';
export type AdminSection = 'accounts' | 'audit' | 'maintenance';

interface SidebarProps {
  currentTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  currentUser: UserProfile;
  onLogout: () => void;
  lang: Language;
  unresolvedIncidentsCount: number;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  hasHouses?: boolean;
  onPromptCreateHouse?: () => void;
  adminSection?: AdminSection;
  onSelectAdminSection?: (section: AdminSection) => void;
  onPrefetchTab?: (tab: NavTabId) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  currentUser,
  onLogout,
  lang,
  unresolvedIncidentsCount,
  isCollapsed: controlledIsCollapsed,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  hasHouses = true,
  onPromptCreateHouse,
  adminSection = 'accounts',
  onSelectAdminSection,
  onPrefetchTab
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  const [internalIsCollapsed, setInternalIsCollapsed] = useState<boolean>(false);
  const [isLogoHovered, setIsLogoHovered] = useState<boolean>(false);

  const isCollapsed = controlledIsCollapsed !== undefined ? controlledIsCollapsed : internalIsCollapsed;

  const isCameraActive = currentTab === 'camera';
  const [isCameraExpanded, setIsCameraExpanded] = useState<boolean>(true);
  const isMapActive = currentTab === 'navigation' || currentTab === 'slam_studio' || currentTab === 'mapping_studio' || currentTab === 'map_management' || currentTab === 'map_2d_editor';
  const [isMapExpanded, setIsMapExpanded] = useState<boolean>(true);
  const isMissionActive = currentTab === 'mission_list' || currentTab === 'mission_events' || currentTab === 'mission_history' || currentTab === 'mission_test' || currentTab === 'mission_workflows' || currentTab === 'mission_schedules';
  const [isMissionExpanded, setIsMissionExpanded] = useState<boolean>(true);

  useEffect(() => {
    if (isCameraActive) {
      setIsCameraExpanded(true);
    }
  }, [isCameraActive]);

  useEffect(() => {
    if (isMapActive) {
      setIsMapExpanded(true);
    }
  }, [isMapActive]);

  useEffect(() => {
    if (isMissionActive) setIsMissionExpanded(true);
  }, [isMissionActive]);

  const handleToggle = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
    } else {
      setInternalIsCollapsed(prev => !prev);
    }
  };

  const dashboardItem = {
    id: 'dashboard' as NavTabId,
    label: t.navDashboard,
    icon: LayoutDashboard,
    badge: null
  };

  const commandCenterItem = {
    id: 'robot_commands' as NavTabId,
    label: isVI ? 'Ra Lệnh Robot' : 'Robot Commands',
    icon: Mic,
    badge: isVI ? 'GIỌNG NÓI' : 'VOICE',
    badgeColor: 'bg-purple-100 text-purple-800'
  };

  const mapSubItems = [
    {
      id: 'navigation' as NavTabId,
      label: isVI ? 'Điều hướng' : 'Navigation',
      icon: Navigation,
      badge: null,
      desc: isVI ? 'Giám sát & điều hướng robot' : 'Live monitor & navigation'
    },
    {
      id: 'slam_studio' as NavTabId,
      label: isVI ? 'Cấu hình bản đồ' : 'Map Studio',
      icon: Layers,
      badge: null,
      desc: isVI ? 'Quản lý phân vùng & điểm đến' : 'Zoning & endpoints'
    },
    {
      id: 'mapping_studio' as NavTabId,
      label: isVI ? 'Quét bản đồ' : 'Mapping Studio',
      icon: Radar,
      badge: null,
      desc: isVI ? 'Quét, lưu & áp dụng bản đồ' : 'Scan, save & apply maps'
    },
    {
      id: 'map_management' as NavTabId,
      label: isVI ? 'Quản lý bản đồ' : 'Map Management',
      icon: Settings2,
      badge: null,
      desc: isVI ? 'Quản lý các bản đồ của ngôi nhà' : 'House maps lifecycle'
    },
    {
      id: 'map_2d_editor' as NavTabId,
      label: isVI ? 'Vẽ sơ đồ 2D' : '2D Floorplan Editor',
      icon: PenTool,
      badge: '2D',
      desc: isVI ? 'Vẽ tay sơ đồ 2D khớp bản đồ Robot' : 'Draw 1:1 manual 2D floorplan'
    }
  ];

  const bottomNavItems = [
    {
      id: 'family_members' as NavTabId,
      label: t.navFamilyMembers,
      icon: UserCheck,
      badge: null
    },
    {
      id: 'fire_matrix' as NavTabId,
      label: t.navFireHazard,
      icon: Flame,
      badge: isVI ? '4 CẢM BIẾN' : '4 SENSORS',
      badgeColor: 'bg-orange-100 text-orange-800'
    },
    {
      id: 'incidents' as NavTabId,
      label: t.navIncidents,
      icon: ShieldAlert,
      badge: unresolvedIncidentsCount > 0 ? `${unresolvedIncidentsCount}` : null,
      badgeColor: 'bg-red-500 text-white'
    },
    {
      id: 'settings' as NavTabId,
      label: t.navSettings,
      icon: Settings,
      badge: null
    }
  ];

  const adminNavItems: { id: AdminSection; label: string; description: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'accounts', label: isVI ? 'Tài khoản' : 'Accounts', description: isVI ? 'Trạng thái và quyền hệ thống' : 'Account status and system roles', icon: Users },
    { id: 'audit', label: isVI ? 'Nhật ký bảo mật' : 'Security audit', description: isVI ? 'Theo dõi thao tác quản trị' : 'Review administration activity', icon: FileClock },
    { id: 'maintenance', label: isVI ? 'Thông báo bảo trì' : 'Maintenance message', description: isVI ? 'Nội dung hiển thị khi bảo trì' : 'Message shown during maintenance', icon: Wrench },

  ];

  const selectTabAndClose = (tab: NavTabId) => {
    onSelectTab(tab);
    onCloseMobile?.();
  };

  const renderSingleNavItem = (item: {
    id: NavTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | null;
    badgeColor?: string;
  }, collapsedFlag = isCollapsed) => {
    const Icon = item.icon;
    const isActive = currentTab === item.id;
    const isLocked = !hasHouses && item.id !== 'system_admin';

    return (
      <div key={item.id} className="relative group/item">
        <button
          onClick={() => {
            if (isLocked) {
              onCloseMobile?.();
              onPromptCreateHouse?.();
            } else {
              selectTabAndClose(item.id);
            }
          }}
          onMouseEnter={() => {
            if (!isLocked) onPrefetchTab?.(item.id);
          }}
          onFocus={() => {
            if (!isLocked) onPrefetchTab?.(item.id);
          }}
          className={`w-full flex items-center rounded-xl transition-all cursor-pointer ${
            collapsedFlag 
              ? 'justify-center p-2.5 h-10' 
              : 'justify-between px-3 py-2.5 text-xs font-semibold'
          } ${
            isLocked
              ? 'text-slate-400 hover:text-slate-600 hover:bg-slate-50 opacity-60'
              : isActive
                ? 'bg-[#0284C7] text-white shadow-sm shadow-sky-600/30 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
          }`}
          title={isLocked ? `${item.label} (Cần tạo hoặc tham gia nhà trước)` : item.label}
        >
          <div className={`flex items-center ${collapsedFlag ? 'justify-center' : 'space-x-2.5 truncate'}`}>
            <div className="relative flex items-center justify-center">
              <Icon
                className={`w-4 h-4 shrink-0 transition-transform ${!isLocked && 'group-hover/item:scale-110'} ${
                  isActive && !isLocked ? 'text-white' : 'text-slate-400'
                }`}
              />
              {/* Lock dot in collapsed mode when 0 houses */}
              {collapsedFlag && isLocked && (
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400 ring-1 ring-white" />
              )}
              {/* Tiny badge dot in collapsed mode */}
              {collapsedFlag && !isLocked && item.badge && (
                <span className="absolute -top-1.5 -right-1.5 w-2 h-2 rounded-full bg-red-500 border border-white ring-1 ring-red-300" />
              )}
            </div>

            {!collapsedFlag && (
              <span className="truncate whitespace-nowrap">{item.label}</span>
            )}
          </div>

          {!collapsedFlag && (
            isLocked ? (
              <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            ) : item.badge ? (
              <span
                className={`ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded-md shrink-0 ${
                  item.badgeColor ||
                  (isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600 border border-slate-200')
                }`}
              >
                {item.badge}
              </span>
            ) : null
          )}
        </button>

        {/* Floating Tooltip on Collapsed Navigation Item */}
        {collapsedFlag && (
          <div className="fixed left-[76px] hidden group-hover/item:flex items-center space-x-2 z-50 bg-slate-900 text-white px-3 py-1.5 rounded-lg text-xs font-medium shadow-xl whitespace-nowrap pointer-events-none -translate-y-8 animate-in fade-in slide-in-from-left-1 duration-150">
            <span>{item.label}</span>
            {isLocked ? (
              <span className="px-1.5 py-0.2 text-[9px] font-bold bg-amber-500 text-white rounded">
                Cần có nhà
              </span>
            ) : item.badge ? (
              <span className="px-1.5 py-0.2 text-[9px] font-bold bg-blue-500 text-white rounded">
                {item.badge}
              </span>
            ) : null}
          </div>
        )}
      </div>
    );
  };

  const renderAsideContent = (isDrawer: boolean) => {
    const collapsed = isDrawer ? false : isCollapsed;
    return (
      <>
      {/* 1. Phía trên: Nút Robot Icon chuyển đổi thu gọn / mở rộng hoặc nút đóng trên mobile drawer */}
      <div className={`h-16 border-b border-slate-200 flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
        <div className="relative flex items-center">
          <button
            type="button"
            onClick={isDrawer ? onCloseMobile : handleToggle}
            onMouseEnter={() => !isDrawer && setIsLogoHovered(true)}
            onMouseLeave={() => !isDrawer && setIsLogoHovered(false)}
            title={isDrawer ? t.brandName : (collapsed ? t('common:openSidebar') : t('common:collapseSidebar'))}
            className={`relative flex items-center justify-center transition-all duration-200 cursor-pointer rounded-xl group ${
              !isDrawer && isLogoHovered
                ? 'bg-slate-900 text-white shadow-md w-10 h-10 ring-2 ring-slate-800/20'
                : collapsed
                ? 'w-10 h-10 bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-sm'
                : 'w-10 h-10 bg-blue-600 text-white shadow-sm hover:bg-slate-900'
            }`}
          >
            {!isDrawer && isLogoHovered ? (
              collapsed ? (
                <div className="relative flex items-center justify-center">
                  <svg 
                    className="w-5 h-5 text-white transition-transform duration-150 group-hover:scale-110" 
                    viewBox="0 0 24 24" 
                    fill="none" 
                    stroke="currentColor" 
                    strokeWidth="2" 
                    strokeLinecap="round" 
                    strokeLinejoin="round"
                  >
                    <rect width="18" height="18" x="3" y="3" rx="4" />
                    <line x1="9" x2="9" y1="3" y2="21" />
                    <path d="m13 10 2.5 2-2.5 2" />
                  </svg>
                </div>
              ) : (
                <div className="relative flex items-center justify-center">
                  <svg 
                    className="w-5 h-5 text-white transition-transform duration-150 group-hover:scale-110" 
                    viewBox="0 0 24 24" 
                    fill="none" 
                    stroke="currentColor" 
                    strokeWidth="2" 
                    strokeLinecap="round" 
                    strokeLinejoin="round"
                  >
                    <rect width="18" height="18" x="3" y="3" rx="4" />
                    <line x1="9" x2="9" y1="3" y2="21" />
                    <path d="m15 10-2.5 2 2.5 2" />
                  </svg>
                </div>
              )
            ) : (
              <div className="relative flex items-center justify-center">
                <Bot className="w-5 h-5 text-white" />
              </div>
            )}
          </button>

          {/* Floating Tooltip khi Hover vào Icon Robot ở chế độ Thu Gọn */}
          {!isDrawer && collapsed && isLogoHovered && (
            <div className="fixed left-[78px] top-3.5 z-50 bg-[#E8EAED] text-slate-900 px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-xl border border-slate-300/80 whitespace-nowrap animate-in fade-in slide-in-from-left-2 duration-150 pointer-events-none flex items-center space-x-1.5">
              <span>{t('common:openSidebar')}</span>
            </div>
          )}

          {/* Khi mở rộng: Hiển thị Tên thương hiệu bên cạnh icon Robot */}
          {!collapsed && (
            <div className="ml-3 overflow-hidden">
              <div className="flex items-center space-x-1.5">
                <span className="font-extrabold text-base text-slate-900 tracking-tight whitespace-nowrap">
                  {t.brandName}
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              </div>
              <p className="text-[10px] font-semibold text-slate-500 truncate">
                {isVI ? 'Robot Quản Gia Thông Minh' : 'Autonomous Sentinel'}
              </p>
            </div>
          )}
        </div>

        {isDrawer && onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={isVI ? 'Đóng menu điều hướng' : 'Close navigation menu'}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        )}
      </div>

      {/* 2. Ở giữa: Menu điều hướng các màn hình chức năng */}
      <div className={`flex-1 py-3 space-y-1 overflow-y-auto ${collapsed ? 'px-2' : 'px-3'}`}>
        {currentUser.systemRole === 'ADMIN' ? (
          <div className="space-y-3">
            {!collapsed && <div className="mx-1 rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-sky-50 p-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-violet-700 shadow-sm ring-1 ring-violet-100"><ShieldCheck className="h-4.5 w-4.5" /></span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900">{isVI ? 'Quản trị hệ thống' : 'System administration'}</p>
                  <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[.12em] text-violet-700">{isVI ? 'Quản trị hệ thống' : 'System ADMIN'}</p>
                </div>
              </div>
              <p className="mt-3 text-[11px] leading-4 text-slate-500">{isVI ? 'Quản lý tài khoản và cấu hình cấp hệ thống.' : 'Manage accounts and system-level settings.'}</p>
            </div>}
            <nav aria-label={isVI ? 'Điều hướng quản trị' : 'Administration navigation'} className="space-y-1">
              {adminNavItems.map(({ id, label, description, icon: Icon }) => {
                const active = adminSection === id;
                return <button key={id} type="button" onClick={() => { selectTabAndClose('system_admin'); onSelectAdminSection?.(id); }} aria-current={active ? 'page' : undefined} title={collapsed ? label : undefined}
                  className={`group flex w-full items-center gap-3 rounded-xl text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${collapsed ? 'justify-center px-2 py-3' : 'px-3 py-2.5'} ${active ? 'bg-sky-700 text-white shadow-sm shadow-sky-900/10' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition ${active ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-sky-700'}`}><Icon className="h-4 w-4" /></span>
                  {!collapsed && <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">{label}</span>
                    <span className={`mt-0.5 block truncate text-[10px] ${active ? 'text-sky-100' : 'text-slate-400'}`}>{description}</span>
                  </span>}
                  {!collapsed && active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white" />}
                </button>;
              })}
            </nav>
            {!collapsed && <div className="mx-1 mt-4 border-t border-slate-200/80 pt-4">
              <div className="flex items-center justify-between px-2 text-[10px] text-slate-500"><span>{isVI ? 'Phạm vi quyền' : 'Access scope'}</span><span className="rounded-md bg-violet-50 px-1.5 py-0.5 font-bold tracking-wide text-violet-700">{isVI ? 'Quản trị viên' : 'ADMIN'}</span></div>
              <p className="px-2 pt-1.5 text-[10px] leading-4 text-slate-400">{isVI ? 'Quyền quản trị độc lập với quyền quản lý từng ngôi nhà.' : 'System administration is separate from house access.'}</p>
            </div>}
          </div>
        ) : <>
        {/* 1. Dashboard */}
        {renderSingleNavItem(dashboardItem, collapsed)}

        {/* 2. Camera Section (đã có Sub-tabs trên đầu trang) */}
        {renderSingleNavItem({
          id: 'camera',
          label: t.navCamera,
          icon: Video,
          badge: isVI ? 'TRỰC TIẾP' : 'MJPEG',
          badgeColor: 'bg-emerald-100 text-emerald-800',
        }, collapsed)}

        {/* 3. Robot Commands */}
        {renderSingleNavItem(commandCenterItem, collapsed)}

        {/* Map Section: 2 Sub-tabs (Navigation & Map Studio) */}
        {collapsed ? (
          // In collapsed mode: Direct icon buttons for Navigation & Map Studio
          mapSubItems.map(item => renderSingleNavItem(item, collapsed))
        ) : (
          // In expanded mode: Group header with collapsible tree sub-items
          <div className="pt-0.5">
            <button
              onMouseEnter={() => {
                if (hasHouses) onPrefetchTab?.('navigation');
              }}
              onClick={() => {
                if (!hasHouses) {
                  onPromptCreateHouse?.();
                } else {
                  if (!isMapExpanded) {
                    setIsMapExpanded(true);
                    if (!isMapActive) selectTabAndClose('navigation');
                  } else {
                    setIsMapExpanded(false);
                  }
                }
              }}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-bold rounded-xl transition cursor-pointer ${
                !hasHouses
                  ? 'text-slate-400 opacity-60'
                  : isMapActive
                  ? 'text-sky-700 bg-sky-50/80 font-bold border border-sky-100 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
              }`}
              title={!hasHouses ? "Bản đồ (Cần tạo hoặc tham gia nhà trước)" : (isVI ? "Bản đồ & Không gian" : "Map & Space")}
            >
              <div className="flex items-center space-x-2.5">
                <Map className={`w-4 h-4 ${isMapActive ? 'text-sky-600' : 'text-slate-400'}`} />
                <span className="truncate whitespace-nowrap">{isVI ? 'Bản đồ không gian' : 'Map & Space'}</span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                  isMapExpanded ? 'rotate-0' : '-rotate-90'
                }`}
              />
            </button>

            {/* 2 Sub-tabs under Map Area */}
            {isMapExpanded && (
              <div className="mt-1 ml-3.5 pl-2.5 border-l-2 border-slate-200 space-y-1">
                {/* Sub-tab 1: Điều hướng */}
                <button
                  onMouseEnter={() => { if (hasHouses) onPrefetchTab?.('navigation'); }}
                  onFocus={() => { if (hasHouses) onPrefetchTab?.('navigation'); }}
                  onClick={() => {
                    if (!hasHouses) { onCloseMobile?.(); onPromptCreateHouse?.(); }
                    else { onSelectTab('navigation'); onCloseMobile?.(); }
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    !hasHouses
                      ? 'text-slate-400 opacity-60'
                      : currentTab === 'navigation'
                      ? 'bg-[#0284C7] text-white shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                  title={isVI ? 'Giám sát & điều hướng robot' : 'Live monitor & navigation'}
                >
                  <div className="flex items-center space-x-2 truncate">
                    <Navigation className={`w-3.5 h-3.5 shrink-0 ${currentTab === 'navigation' ? 'text-white' : 'text-slate-400'}`} />
                    <span className="truncate">{isVI ? 'Điều hướng' : 'Navigation'}</span>
                  </div>
                  {currentTab === 'navigation' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                  )}
                </button>

                {/* Sub-tab 2: Cấu hình bản đồ */}
                <button
                  onMouseEnter={() => { if (hasHouses) onPrefetchTab?.('slam_studio'); }}
                  onFocus={() => { if (hasHouses) onPrefetchTab?.('slam_studio'); }}
                  onClick={() => {
                    if (!hasHouses) { onCloseMobile?.(); onPromptCreateHouse?.(); }
                    else { onSelectTab('slam_studio'); onCloseMobile?.(); }
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    !hasHouses
                      ? 'text-slate-400 opacity-60'
                      : currentTab === 'slam_studio'
                      ? 'bg-[#0284C7] text-white shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                  title={isVI ? 'Thiết lập khu vực và điểm đến trên bản đồ' : 'Map Studio, Zones & Endpoints'}
                >
                  <div className="flex items-center space-x-2 truncate">
                    <Layers className={`w-3.5 h-3.5 shrink-0 ${currentTab === 'slam_studio' ? 'text-white' : 'text-slate-400'}`} />
                    <span className="truncate">{isVI ? 'Cấu hình bản đồ' : 'Map Studio'}</span>
                  </div>
                  {currentTab === 'slam_studio' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                  )}
                </button>

                {/* Sub-tab: Quét bản đồ (Mapping Studio) */}
                <button
                  onMouseEnter={() => { if (hasHouses) onPrefetchTab?.('mapping_studio'); }}
                  onFocus={() => { if (hasHouses) onPrefetchTab?.('mapping_studio'); }}
                  onClick={() => {
                    if (!hasHouses) { onCloseMobile?.(); onPromptCreateHouse?.(); }
                    else { onSelectTab('mapping_studio'); onCloseMobile?.(); }
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    !hasHouses
                      ? 'text-slate-400 opacity-60'
                      : currentTab === 'mapping_studio'
                      ? 'bg-[#0284C7] text-white shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                  title={isVI ? 'Quét bản đồ mới bằng Robot, lưu và chọn sử dụng' : 'SLAM scan, save & apply maps'}
                >
                  <div className="flex items-center space-x-2 truncate">
                    <Radar className={`w-3.5 h-3.5 shrink-0 ${currentTab === 'mapping_studio' ? 'text-white' : 'text-slate-400'}`} />
                    <span className="truncate">{isVI ? 'Quét bản đồ' : 'Mapping Studio'}</span>
                  </div>
                  {currentTab === 'mapping_studio' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                  )}
                </button>

                {/* Sub-tab 3: Quản lý bản đồ */}
                <button
                  onMouseEnter={() => { if (hasHouses) onPrefetchTab?.('map_management'); }}
                  onFocus={() => { if (hasHouses) onPrefetchTab?.('map_management'); }}
                  onClick={() => {
                    if (!hasHouses) { onCloseMobile?.(); onPromptCreateHouse?.(); }
                    else { onSelectTab('map_management'); onCloseMobile?.(); }
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    !hasHouses
                      ? 'text-slate-400 opacity-60'
                      : currentTab === 'map_management'
                      ? 'bg-[#0284C7] text-white shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                  title={isVI ? 'Xem thông tin chi tiết và quản lý bản đồ của nhà' : 'Map details, dependencies & lifecycle'}
                >
                  <div className="flex items-center space-x-2 truncate">
                    <Settings2 className={`w-3.5 h-3.5 shrink-0 ${currentTab === 'map_management' ? 'text-white' : 'text-slate-400'}`} />
                    <span className="truncate">{isVI ? 'Quản lý bản đồ' : 'Map Management'}</span>
                  </div>
                  {currentTab === 'map_management' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                  )}
                </button>

                {/* Sub-tab 4: Chỉnh giao diện 2D */}
                <button
                  onMouseEnter={() => { if (hasHouses) onPrefetchTab?.('map_2d_editor'); }}
                  onFocus={() => { if (hasHouses) onPrefetchTab?.('map_2d_editor'); }}
                  onClick={() => {
                    if (!hasHouses) { onCloseMobile?.(); onPromptCreateHouse?.(); }
                    else { onSelectTab('map_2d_editor'); onCloseMobile?.(); }
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    !hasHouses
                      ? 'text-slate-400 opacity-60'
                      : currentTab === 'map_2d_editor'
                      ? 'bg-[#0284C7] text-white shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                  title={isVI ? 'Vẽ tay sơ đồ 2D rõ nét khớp với bản đồ Robot' : 'Draw 1:1 manual 2D floorplan from SLAM map'}
                >
                  <div className="flex items-center space-x-2 truncate">
                    <PenTool className={`w-3.5 h-3.5 shrink-0 ${currentTab === 'map_2d_editor' ? 'text-white' : 'text-slate-400'}`} />
                    <span className="truncate">{isVI ? 'Vẽ sơ đồ 2D' : '2D Floorplan Editor'}</span>
                  </div>
                  {currentTab === 'map_2d_editor' ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 text-[9px] font-bold shrink-0">2D</span>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Mission single navigation item (đã chuyển 6 tab con thành Sub-Tabs trên đầu trang) */}
        {renderSingleNavItem({
          id: 'mission_list',
          label: t.navMissionCoordination,
          icon: CalendarClock,
          badge: null,
        }, collapsed)}

        {/* Bottom items: Family Members, Fire Matrix, Incidents, Settings */}
        {bottomNavItems.map(item => renderSingleNavItem(item, collapsed))}
        </>}
      </div>

      {/* 3. Dưới đáy Sidebar: Tài khoản người dùng + Nút đăng xuất */}
      <div className={`border-t border-slate-200 bg-slate-50/50 ${collapsed ? 'p-2' : 'p-3'}`}>
        {collapsed ? (
          <div className="flex flex-col items-center space-y-2">
            <div
              onClick={() => selectTabAndClose('profile')}
              className="w-9 h-9 rounded-full overflow-hidden border border-slate-300 hover:ring-2 hover:ring-blue-500 cursor-pointer shadow-xs bg-slate-100"
              title={currentUser.name}
            >
              <img
                src={currentUser.avatar || '/avatars/robot-blue.jpg'}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/avatars/robot-blue.jpg';
                }}
                className="w-full h-full object-cover"
              />
            </div>
            <button
              onMouseEnter={() => {
                if (hasHouses) onPrefetchTab?.('navigation');
              }}
              onClick={() => {
                onCloseMobile?.();
                onLogout();
              }}
              title={t.logout}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className={`flex items-center justify-between p-2 rounded-xl border transition shadow-2xs ${
            currentTab === 'profile'
              ? 'bg-blue-50 border-blue-200 ring-2 ring-blue-500/20'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}>
            {/* Avatar + Username only (no Role) - Clickable to open Profile View */}
            <div 
              onMouseEnter={() => onPrefetchTab?.('profile')}
              onClick={() => selectTabAndClose('profile')}
              className="flex items-center space-x-2.5 min-w-0 pr-2 flex-1 cursor-pointer"
              title={t('common:viewUserProfile')}
            >
              <img
                src={currentUser.avatar || '/avatars/robot-blue.jpg'}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/avatars/robot-blue.jpg';
                }}
                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100"
              />
              <span
                className={`text-xs font-bold truncate ${currentTab === 'profile' ? 'text-blue-700' : 'text-slate-900'}`}
                title={currentUser.name}
              >
                {currentUser.name}
              </span>
            </div>

            {/* Logout button located on the right side of username */}
            <button
              onMouseEnter={() => {
                if (hasHouses) onPrefetchTab?.('navigation');
              }}
              onClick={() => {
                onCloseMobile?.();
                onLogout();
              }}
              title={t.logout}
              className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
      </>
    );
  };

  return (
    <>
      <aside
        className={`relative h-screen bg-white border-r border-slate-200 hidden md:flex flex-col justify-between shrink-0 z-30 select-none transition-all duration-300 ease-in-out ${
          isCollapsed ? 'w-[70px] min-w-[70px] max-w-[70px]' : 'w-[260px] min-w-[260px] max-w-[260px]'
        }`}
      >
        {renderAsideContent(false)}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          data-testid="mobile-sidebar-drawer"
          role="dialog"
          aria-modal="true"
          aria-label={isVI ? 'Menu điều hướng' : 'Navigation menu'}
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => onCloseMobile?.()}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col justify-between shadow-2xl select-none">
            {renderAsideContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};

