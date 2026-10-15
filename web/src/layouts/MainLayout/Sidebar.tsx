import { useAppTranslation } from '../../i18n';
import React, { useState } from 'react';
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
  Sparkles,
  Lock
} from 'lucide-react';
import { Language, UserProfile } from '../../types';
import { translations } from '../../i18n/translations';

export type NavTabId = 'dashboard' | 'camera' | 'navigation' | 'slam_studio' | 'scheduler' | 'face_id' | 'fire_matrix' | 'incidents' | 'telemetry' | 'settings' | 'profile';

interface SidebarProps {
  currentTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  currentUser: UserProfile;
  onLogout: () => void;
  lang: Language;
  unresolvedIncidentsCount: number;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  hasHouses?: boolean;
  onPromptCreateHouse?: () => void;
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
  hasHouses = true,
  onPromptCreateHouse
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  const [internalIsCollapsed, setInternalIsCollapsed] = useState<boolean>(false);
  const [isLogoHovered, setIsLogoHovered] = useState<boolean>(false);

  const isCollapsed = controlledIsCollapsed !== undefined ? controlledIsCollapsed : internalIsCollapsed;

  const handleToggle = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
    } else {
      setInternalIsCollapsed(prev => !prev);
    }
  };


  const navItems = [
    {
      id: 'dashboard' as NavTabId,
      label: t.navDashboard,
      icon: LayoutDashboard,
      badge: null
    },
    {
      id: 'camera' as NavTabId,
      label: t.navCamera,
      icon: Video,
      badge: '4K AI',
      badgeColor: 'bg-emerald-100 text-emerald-800'
    },
    {
      id: 'navigation' as NavTabId,
      label: t.navNavigation,
      icon: Map,
      badge: null
    },
    {
      id: 'scheduler' as NavTabId,
      label: t.navScheduler,
      icon: CalendarClock,
      badge: null
    },
    {
      id: 'face_id' as NavTabId,
      label: t.navFaceId,
      icon: UserCheck,
      badge: '1 NEW',
      badgeColor: 'bg-red-500 text-white'
    },
    {
      id: 'fire_matrix' as NavTabId,
      label: t.navFireHazard,
      icon: Flame,
      badge: '4 SENSORS',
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
      id: 'slam_studio' as NavTabId,
      label: t.navSlamStudio,
      icon: Layers,
      badge: 'v1.4',
      badgeColor: 'bg-sky-100 text-sky-700'
    },
    {
      id: 'telemetry' as NavTabId,
      label: t.navTelemetry,
      icon: Activity,
      badge: 'ROS2'
    },
    {
      id: 'settings' as NavTabId,
      label: t.navSettings,
      icon: Settings,
      badge: null
    }
  ];

  return (
    <aside 
      className={`relative h-screen bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 z-30 select-none transition-all duration-300 ease-in-out ${
        isCollapsed ? 'w-[70px] min-w-[70px] max-w-[70px]' : 'w-[260px] min-w-[260px] max-w-[260px]'
      }`}
    >
      {/* 1. Phía trên: Nút Robot Icon chuyển đổi thu gọn / mở rộng với hiệu ứng hover Gemini */}
      <div className={`h-16 border-b border-slate-200 flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
        <div className="relative flex items-center">
          <button
            onClick={handleToggle}
            onMouseEnter={() => setIsLogoHovered(true)}
            onMouseLeave={() => setIsLogoHovered(false)}
            title={isCollapsed ? (t('common:openSidebar')) : (t('common:collapseSidebar'))}
            className={`relative flex items-center justify-center transition-all duration-200 cursor-pointer rounded-xl group ${
              isLogoHovered
                ? 'bg-slate-900 text-white shadow-md w-10 h-10 ring-2 ring-slate-800/20'
                : isCollapsed 
                ? 'w-10 h-10 bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-sm'
                : 'w-10 h-10 bg-blue-600 text-white shadow-sm hover:bg-slate-900'
            }`}
          >
            {isLogoHovered ? (
              // Khi hover: Hiển thị icon Sidebar Toggle theo phong cách Gemini (như ảnh 2)
              isCollapsed ? (
                <div className="relative flex items-center justify-center">
                  {/* Gemini Sidebar Open Icon: Rectangle with vertical line and right arrowhead */}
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
                  {/* Gemini Sidebar Collapse Icon */}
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
              // Khi không hover: Giữ nguyên Robot / CPU icon của ứng dụng
              <div className="relative flex items-center justify-center">
                <Bot className="w-5 h-5 text-white" />
              </div>
            )}
          </button>

          {/* Floating Tooltip khi Hover vào Icon Robot ở chế độ Thu Gọn (Chuẩn như Ảnh 2 của Gemini) */}
          {isCollapsed && isLogoHovered && (
            <div className="fixed left-[78px] top-3.5 z-50 bg-[#E8EAED] text-slate-900 px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-xl border border-slate-300/80 whitespace-nowrap animate-in fade-in slide-in-from-left-2 duration-150 pointer-events-none flex items-center space-x-1.5">
              <span>{t('common:openSidebar')}</span>
            </div>
          )}

          {/* Khi mở rộng: Hiển thị Tên thương hiệu bên cạnh icon Robot */}
          {!isCollapsed && (
            <div className="ml-3 overflow-hidden">
              <div className="flex items-center space-x-1.5">
                <span className="font-extrabold text-base text-slate-900 tracking-tight whitespace-nowrap">
                  {t.brandName}
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              </div>
              <p className="text-[10px] font-semibold text-slate-500 truncate">
                Autonomous Sentinel
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 2. Ở giữa: Menu điều hướng các màn hình chức năng */}
      <div className={`flex-1 py-3 space-y-1 overflow-y-auto ${isCollapsed ? 'px-2' : 'px-3'}`}>
        {!isCollapsed && (
          <div className="px-3 pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            {t('common:systemNavigation')}
          </div>
        )}

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          const isLocked = !hasHouses;

          return (
            <div key={item.id} className="relative group/item">
              <button
                onClick={() => {
                  if (isLocked) {
                    onPromptCreateHouse?.();
                  } else {
                    onSelectTab(item.id);
                  }
                }}
                className={`w-full flex items-center rounded-xl transition-all cursor-pointer ${
                  isCollapsed 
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
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'space-x-2.5 truncate'}`}>
                  <div className="relative flex items-center justify-center">
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform ${!isLocked && 'group-hover/item:scale-110'} ${
                        isActive && !isLocked ? 'text-white' : 'text-slate-400'
                      }`}
                    />
                    {/* Lock dot in collapsed mode when 0 houses */}
                    {isCollapsed && isLocked && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400 ring-1 ring-white" />
                    )}
                    {/* Tiny badge dot in collapsed mode */}
                    {isCollapsed && !isLocked && item.badge && (
                      <span className="absolute -top-1.5 -right-1.5 w-2 h-2 rounded-full bg-red-500 border border-white ring-1 ring-red-300" />
                    )}
                  </div>

                  {!isCollapsed && (
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  )}
                </div>

                {!isCollapsed && (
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
              {isCollapsed && (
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
        })}

        {/* Live Patrol Mini Status Card inside Sidebar (Expanded only & Chỉ hiện khi ĐÃ CÓ NHÀ) */}
        {!isCollapsed && hasHouses && (
          <div className="pt-3 px-1">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/90 text-slate-700">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-900">
                  <Radio className="w-3.5 h-3.5 text-blue-600 animate-pulse" />
                  <span>{currentUser.robotName}</span>
                </div>
                <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded">
                  DDS
                </span>
              </div>
              <div className="text-[11px] text-slate-600 flex justify-between items-center">
                <span>{t('common:deviceId')}</span>
                <span className="font-mono text-[10px] font-semibold text-slate-800">
                  {currentUser.robotId}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Dưới đáy Sidebar: Tài khoản người dùng + Nút đăng xuất */}
      <div className={`border-t border-slate-200 bg-slate-50/50 ${isCollapsed ? 'p-2' : 'p-3'}`}>
        {isCollapsed ? (
          <div className="flex flex-col items-center space-y-2">
            <div
              onClick={() => onSelectTab('profile')}
              className="w-9 h-9 rounded-full overflow-hidden border border-slate-300 hover:ring-2 hover:ring-blue-500 cursor-pointer shadow-xs"
              title={currentUser.name}
            >
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="w-full h-full object-cover"
              />
            </div>
            <button
              onClick={onLogout}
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
              onClick={() => onSelectTab('profile')}
              className="flex items-center space-x-2.5 min-w-0 pr-2 flex-1 cursor-pointer"
              title={t('common:viewUserProfile')}
            >
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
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
              onClick={onLogout}
              title={t.logout}
              className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

