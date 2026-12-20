import React from 'react';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import {
  Radio,
  WifiOff,
  Bell,
  ShieldAlert,
  ShieldCheck,
  LayoutDashboard,
  Video,
  Images,
  Mic,
  Navigation,
  Layers,
  Map as MapIcon,
  GitBranch,
  CalendarClock,
  ClipboardList,
  History,
  Users,
  Flame,
  Settings,
  UserCheck,
  Mail,
  Volume2,
  VolumeX,
  Menu,
} from 'lucide-react';
import { Language, RobotTelemetry } from '../../types';
import { NavTabId } from './Sidebar';
import { HouseDetail } from '../../services';

export interface HeaderMapSelectorState {
  maps: {
    mapId: number;
    mapName: string;
    width: number;
    height: number;
    active: boolean;
  }[];
  selectedMapId: number | null;
  onSelectMap: (mapId: number) => void;
}

interface HeaderProps {
  currentTab: NavTabId;
  telemetry: RobotTelemetry;
  lang: Language;
  onLanguageChange: (lang: Language) => void;
  unresolvedIncidentsCount: number;
  onOpenNotifications: () => void;
  // House props
  houses: HouseDetail[];
  selectedHouse: HouseDetail | null;
  onSelectHouse: (house: HouseDetail) => void;
  onOpenCreateHouse: () => void;
  onOpenInvitations: () => void;
  onOpenHouseSettings?: () => void;
  pendingInvitationsCount?: number;
  systemAdmin?: boolean;
  map2DEditorSelector?: HeaderMapSelectorState | null;
  alertSoundEnabled?: boolean;
  onToggleAlertSound?: () => void;
  onOpenMobileMenu?: () => void;
}

interface TabHeaderMeta {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  badgeClass: string;
}

function getTabHeaderMeta(
  currentTab: NavTabId,
  vi: boolean,
  systemAdmin: boolean
): TabHeaderMeta {
  if (systemAdmin) {
    return {
      title: vi ? 'Khu vực quản trị hệ thống' : 'System Administration',
      subtitle: vi
        ? 'Giám sát và cấu hình các thông số máy chủ toàn hệ thống.'
        : 'Monitor and configure system-wide server parameters.',
      icon: <Settings className="w-5 h-5" />,
      badgeClass: 'bg-amber-50 border-amber-200/80 text-amber-600',
    };
  }

  switch (currentTab) {
    case 'dashboard':
      return {
        title: vi ? 'Tổng quan hệ thống' : 'System Dashboard',
        subtitle: vi
          ? 'Giám sát trạng thái Robot, cảm biến môi trường và hoạt động thời gian thực.'
          : 'Realtime robot status, environmental sensors, and live activity.',
        icon: <LayoutDashboard className="w-5 h-5" />,
        badgeClass: 'bg-sky-50 border-sky-200/80 text-sky-600',
      };
    case 'camera':
      return {
        title: vi ? 'Camera trực tiếp & Điều khiển' : 'Live Camera & Teleop',
        subtitle: vi
          ? 'Quan sát luồng video trực tiếp từ Robot và điều khiển chuyển động thủ công.'
          : 'Watch live video stream from the robot and control manual movement.',
        icon: <Video className="w-5 h-5" />,
        badgeClass: 'bg-indigo-50 border-indigo-200/80 text-indigo-600',
      };
    case 'robot_commands':
      return {
        title: vi ? 'Trung tâm Ra lệnh Robot' : 'Robot Command Center',
        subtitle: vi
          ? 'Gửi lệnh tuần tra, kiểm tra, di chuyển hoặc phát loa cho Robot bằng giọng nói và văn bản.'
          : 'Send patrol, inspection, navigation, or speaker commands to the robot via voice and text.',
        icon: <Mic className="w-5 h-5" />,
        badgeClass: 'bg-purple-50 border-purple-200/80 text-purple-600',
      };
    case 'navigation':
      return {
        title: vi ? 'Điều hướng bản đồ' : 'Map Navigation',
        subtitle: vi
          ? 'Theo dõi vị trí trực tiếp của Robot và điều hướng trên bản đồ không gian.'
          : 'Track live robot pose and navigate across the spatial map.',
        icon: <Navigation className="w-5 h-5" />,
        badgeClass: 'bg-sky-50 border-sky-200/80 text-sky-600',
      };
    case 'slam_studio':
      return {
        title: vi ? 'Cấu hình bản đồ' : 'Map Configuration',
        subtitle: vi
          ? 'Thiết lập khu vực, điểm đến và trạm sạc trên bản đồ.'
          : 'Configure spatial zones, navigation Endpoints, and charging docks on the map.',
        icon: <Layers className="w-5 h-5" />,
        badgeClass: 'bg-indigo-50 border-indigo-200/80 text-indigo-600',
      };
    case 'mapping_studio':
      return {
        title: vi ? 'Quét bản đồ' : 'Mapping Studio',
        subtitle: vi
          ? 'Quét bản đồ mới bằng Robot, lưu và chọn làm bản đồ chính cho ngôi nhà.'
          : 'Scan a new floor map, save it, apply it on the robot and sync it as the House map.',
        icon: <MapIcon className="w-5 h-5" />,
        badgeClass: 'bg-violet-50 border-violet-200/80 text-violet-600',
      };
    case 'map_management':
      return {
        title: vi ? 'Quản lý bản đồ' : 'Map Management',
        subtitle: vi
          ? 'Xem ảnh bản đồ, thông tin chi tiết và quản lý các bản đồ của ngôi nhà.'
          : 'View floor map preview, details, and manage home maps.',
        icon: <MapIcon className="w-5 h-5" />,
        badgeClass: 'bg-sky-50 border-sky-200/80 text-sky-600',
      };
    case 'map_2d_editor':
      return {
        title: vi ? 'Vẽ sơ đồ mặt bằng 2D' : '2D Floorplan Editor',
        subtitle: vi
          ? 'Vẽ tay sơ đồ mặt bằng 2D rõ nét khớp với bản đồ Robot đã quét.'
          : 'Manually draw clean 1:1 2D floorplans aligned with scanned robot maps.',
        icon: <Layers className="w-5 h-5" />,
        badgeClass: 'bg-sky-50 border-sky-200/80 text-sky-600',
      };
    case 'mission_workflows':
      return {
        title: vi ? 'Quy trình robot' : 'Robot Workflows',
        subtitle: vi
          ? 'Quản lý và thiết kế các quy trình tuần tra, di chuyển tự động cho robot.'
          : 'Manage and design automated patrol and navigation workflows for the robot.',
        icon: <GitBranch className="w-5 h-5" />,
        badgeClass: 'bg-sky-50 border-sky-200/80 text-sky-600',
      };
    case 'mission_schedules':
      return {
        title: vi ? 'Lịch trình tự động' : 'Automated Schedules',
        subtitle: vi
          ? 'Thiết lập thời gian biểu và chu kỳ kích hoạt tự động các quy trình tuần tra.'
          : 'Configure recurring schedules and automated triggers for patrol workflows.',
        icon: <CalendarClock className="w-5 h-5" />,
        badgeClass: 'bg-indigo-50 border-indigo-200/80 text-indigo-600',
      };
    case 'mission_list':
      return {
        title: vi ? 'Điều phối nhiệm vụ' : 'Mission Dispatch',
        subtitle: vi
          ? 'Theo dõi danh sách các nhiệm vụ đang thực thi và tiến độ tuần tra của Robot.'
          : 'Track active robot mission executions and patrol progression.',
        icon: <ClipboardList className="w-5 h-5" />,
        badgeClass: 'bg-sky-50 border-sky-200/80 text-sky-600',
      };
    case 'mission_events':
      return {
        title: vi ? 'Sự kiện nhiệm vụ' : 'Mission Events',
        subtitle: vi
          ? 'Dòng sự kiện và hình ảnh chụp được ghi nhận trong quá trình thực thi nhiệm vụ.'
          : 'Live event stream and captured media during robot mission execution.',
        icon: <History className="w-5 h-5" />,
        badgeClass: 'bg-emerald-50 border-emerald-200/80 text-emerald-600',
      };
    case 'mission_history':
      return {
        title: vi ? 'Lịch sử nhiệm vụ' : 'Mission History',
        subtitle: vi
          ? 'Tra cứu lịch sử và kết quả các nhiệm vụ tuần tra đã thực hiện.'
          : 'Audit log and execution records for completed and failed missions.',
        icon: <History className="w-5 h-5" />,
        badgeClass: 'bg-slate-100 border-slate-200/90 text-slate-700',
      };
    case 'family_members':
      return {
        title: vi ? 'Thành viên gia đình' : 'Family Members',
        subtitle: vi
          ? 'Quản lý danh sách thành viên trong ngôi nhà và nhận diện khuôn mặt.'
          : 'Manage household members, access roles, and face recognition profiles.',
        icon: <Users className="w-5 h-5" />,
        badgeClass: 'bg-indigo-50 border-indigo-200/80 text-indigo-600',
      };
    case 'fire_matrix':
      return {
        title: vi ? 'Cảm biến an toàn & PCCC' : 'Safety & Fire Sensors',
        subtitle: vi
          ? 'Cấu hình ngưỡng cảnh báo sớm nhiệt độ, khói, khí gas và nguy cấp cho ngôi nhà.'
          : 'Configure early warning and emergency thresholds for temperature, gas, and smoke.',
        icon: <Flame className="w-5 h-5" />,
        badgeClass: 'bg-orange-50 border-orange-200/80 text-orange-600',
      };
    case 'incidents':
      return {
        title: vi ? 'Nhật ký sự cố & Cảnh báo' : 'Incidents & Alerts Log',
        subtitle: vi
          ? 'Theo dõi, xác nhận và tra cứu lịch sử các cảnh báo an ninh, an toàn trong nhà.'
          : 'Monitor, acknowledge, and audit household security and safety alerts.',
        icon: <ShieldAlert className="w-5 h-5" />,
        badgeClass: 'bg-rose-50 border-rose-200/80 text-rose-600',
      };
    case 'settings':
      return {
        title: vi ? 'Cài đặt hệ thống & Không gian nhà' : 'System & Home Settings',
        subtitle: vi
          ? 'Quản lý thông tin ngôi nhà, kết nối Robot, khuôn mặt và ngôn ngữ.'
          : 'Manage home profile, robot connection, face profiles, and language.',
        icon: <Settings className="w-5 h-5" />,
        badgeClass: 'bg-slate-100 border-slate-200/90 text-slate-700',
      };
    case 'profile':
    default:
      return {
        title: vi ? 'Hồ sơ tài khoản cá nhân' : 'Personal Account Profile',
        subtitle: vi
          ? 'Quản lý thông tin định danh cá nhân, đổi mật khẩu bảo mật và liên kết tài khoản Google.'
          : 'Manage personal identity info, change security password, and link Google account.',
        icon: <UserCheck className="w-5 h-5" />,
        badgeClass: 'bg-indigo-50 border-indigo-200/80 text-indigo-600',
      };
  }
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  telemetry,
  lang,
  onLanguageChange,
  unresolvedIncidentsCount,
  onOpenNotifications,
  houses,
  selectedHouse,
  onSelectHouse,
  onOpenCreateHouse,
  onOpenInvitations,
  onOpenHouseSettings,
  pendingInvitationsCount = 0,
  systemAdmin = false,
  map2DEditorSelector = null,
  alertSoundEnabled = true,
  onToggleAlertSound,
  onOpenMobileMenu,
}) => {
  const vi = lang === 'vi';
  const meta = getTabHeaderMeta(currentTab, vi, systemAdmin);

  return (
    <header className="h-16 min-h-[64px] max-h-[64px] bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2.5 sm:gap-4 sticky top-0 z-30 select-none">
      {/* 1. Left: Mobile Drawer Toggle + Unified Inline Icon Badge + Tab Title + Subtitle */}
      <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            data-testid="header-mobile-menu-btn"
            aria-label={vi ? 'Mở menu điều hướng' : 'Open navigation menu'}
            title={vi ? 'Mở menu điều hướng' : 'Open navigation menu'}
            className="md:hidden p-2 -ml-0.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl border flex min-[360px]:max-[500px]:hidden items-center justify-center shadow-2xs shrink-0 ${meta.badgeClass}`}
          >
            {meta.icon}
          </div>
          <div className="min-w-0 max-[360px]:sr-only">
            <h1 className="text-xs min-[500px]:text-sm sm:text-base font-bold text-slate-900 tracking-tight line-clamp-2 sm:truncate sm:block leading-tight">
              {meta.title}
            </h1>
            <p className="hidden sm:block text-[11px] text-slate-500 truncate mt-0.5 leading-tight">{meta.subtitle}</p>
          </div>
        </div>

        {/* Source SLAM Map Picker integrated directly into top Header for map_2d_editor */}
        {currentTab === 'map_2d_editor' &&
          map2DEditorSelector &&
          map2DEditorSelector.maps.length > 0 && (
            <div className="hidden md:flex items-center gap-2 pl-4 border-l border-slate-200 shrink-0">
              <span className="hidden xl:inline text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                {vi ? 'Bản đồ gốc:' : 'Source Map:'}
              </span>
              <select
                value={map2DEditorSelector.selectedMapId ?? ''}
                onChange={(e) => map2DEditorSelector.onSelectMap(Number(e.target.value))}
                aria-label={vi ? 'Bản đồ gốc' : 'Source map'}
                className="max-w-24 lg:max-w-40 xl:max-w-52 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white text-xs font-semibold text-slate-800 cursor-pointer focus:outline-none focus:border-sky-500"
              >
                {map2DEditorSelector.maps.map((m) => (
                  <option key={m.mapId} value={m.mapId}>
                    {m.mapName} ({m.width}×{m.height}){m.active ? (vi ? ' ★ Đang dùng' : ' ★ Active') : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
      </div>

      {/* 2. Right: Active Robot Status Pill + Language Switcher (VI | EN) + Invitations Mail Button + Notification Bell */}
      <div className="flex items-center space-x-1 lg:space-x-2.5 shrink-0">
        {!systemAdmin && houses.length > 0 && (
          <div
            className={`hidden md:flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all border ${
              telemetry.ros2Connected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
            title={telemetry.ros2Connected ? (vi ? 'Robot trực tuyến' : 'Robot Online') : (vi ? 'Robot ngoại tuyến' : 'Robot Offline')}
          >
            <div className="flex items-center space-x-1.5">
              {telemetry.ros2Connected ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span className="max-lg:sr-only">{vi ? 'Robot trực tuyến' : 'Robot Online'}</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-rose-500" />
                  <span className="max-lg:sr-only">{vi ? 'Robot ngoại tuyến' : 'Robot Offline'}</span>
                </>
              )}
            </div>
          </div>
        )}

        <ThemeToggle lang={lang} />
        {/* Language Switcher */}
        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
          <button
            onClick={() => onLanguageChange('vi')}
            className={`px-2 py-1 text-[11px] font-bold rounded-md transition cursor-pointer ${
              lang === 'vi' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="hidden lg:inline">🇻🇳 </span>VI
          </button>
          <button
            onClick={() => onLanguageChange('en')}
            className={`px-2 py-1 text-[11px] font-bold rounded-md transition cursor-pointer ${
              lang === 'en' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="hidden lg:inline">🇺🇸 </span>EN
          </button>
        </div>

        {/* Nút Icon Hộp thư Lời mời tham gia Nhà (kế bên Chuông thông báo) */}
        {!systemAdmin && (
          <button
            type="button"
            onClick={onOpenInvitations}
            className="relative p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-900 transition border border-slate-200 cursor-pointer"
            title={
              pendingInvitationsCount > 0
                ? (vi ? `Bạn có ${pendingInvitationsCount} lời mời tham gia ngôi nhà đang chờ xác nhận!` : `You have ${pendingInvitationsCount} pending house invitations!`)
                : (vi ? 'Hộp thư lời mời tham gia ngôi nhà' : 'House invitations')
            }
            aria-label={vi ? 'Lời mời tham gia nhà' : 'House invitations'}
          >
            <Mail className="w-4 h-4" />
            {pendingInvitationsCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-rose-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center animate-pulse shadow-xs">
                {pendingInvitationsCount > 99 ? '99+' : pendingInvitationsCount}
              </span>
            )}
          </button>
        )}

        {/* Urgent Alert Sound Toggle */}
        {!systemAdmin && onToggleAlertSound && (
          <button
            type="button"
            onClick={onToggleAlertSound}
            data-testid="toggle-alert-sound"
            aria-pressed={alertSoundEnabled}
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              alertSoundEnabled
                ? 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 border-slate-200'
                : 'bg-slate-100/70 hover:bg-slate-200/80 text-slate-400 border-slate-200'
            }`}
            title={
              alertSoundEnabled
                ? (vi ? 'Âm báo sự cố khẩn cấp: Đang bật (bấm để tắt)' : 'Emergency alert sound: On (click to mute)')
                : (vi ? 'Âm báo sự cố khẩn cấp: Đang tắt (bấm để bật)' : 'Emergency alert sound: Muted (click to enable)')
            }
            aria-label={
              alertSoundEnabled
                ? (vi ? 'Tắt âm báo sự cố khẩn cấp' : 'Mute emergency alert sound')
                : (vi ? 'Bật âm báo sự cố khẩn cấp' : 'Enable emergency alert sound')
            }
          >
            {alertSoundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        )}

        {/* Notifications Button */}
        <button
          onClick={onOpenNotifications}
          className="relative p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-900 transition border border-slate-200 cursor-pointer"
          title={vi ? 'Thông báo' : 'Notifications'}
        >
          <Bell className="w-4 h-4" />
          {unresolvedIncidentsCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center animate-pulse">
              {unresolvedIncidentsCount > 99 ? '99+' : unresolvedIncidentsCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
