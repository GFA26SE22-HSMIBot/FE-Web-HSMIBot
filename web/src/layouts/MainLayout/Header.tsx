import { useAppTranslation } from '../../i18n';
import React from 'react';
import { 
  Zap, 
  Anchor, 
  Radio,
  WifiOff, 
  Cloud, 
  Bell, 
  Globe2, 
  ShieldAlert,
  Smartphone,
  ShieldCheck
} from 'lucide-react';
import { Language, RobotTelemetry } from '../../types';
import { translations } from '../../i18n/translations';
import { NavTabId } from './Sidebar';
import { HouseDetail } from '../../services';
import { HouseSelector } from '../../features/house';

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
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();

  return (
    <header className="h-16 min-h-[64px] max-h-[64px] bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-30 select-none">
      {/* 1. House Selector Dropdown / First House Button */}
      {systemAdmin ? <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><span className="rounded-lg bg-violet-50 p-2 text-violet-700"><ShieldCheck size={16}/></span>{lang === 'vi' ? 'Quản trị hệ thống' : 'System administration'}</div> : <div className="flex items-center space-x-3 text-xs">
        <HouseSelector
          houses={houses}
          selectedHouse={selectedHouse}
          onSelectHouse={onSelectHouse}
          onOpenCreateHouse={onOpenCreateHouse}
          onOpenInvitations={onOpenInvitations}
          onOpenHouseSettings={onOpenHouseSettings}
          pendingInvitationsCount={pendingInvitationsCount}
        />
      </div>}

      {/* 2. Active Robot Status Pill ("ROS2 Active" / "ROS2 Offline") - Chỉ hiện khi ĐÃ CÓ NHÀ */}
      {!systemAdmin && houses.length > 0 && (
        <div className="hidden md:flex items-center space-x-3">
          <div
            className={`flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all shadow-2xs ${
              telemetry.ros2Connected
                ? 'bg-emerald-50 border border-emerald-300 text-emerald-800'
                : 'bg-rose-50 border border-rose-200 text-rose-700'
            }`}
            title={telemetry.ros2Connected ? t.ros2Active : t.ros2Offline}
          >
            <div className="flex items-center space-x-1.5">
              {telemetry.ros2Connected ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
                  </span>
                  <Radio className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{telemetry.ros2Connected ? 'ROS2 Active' : 'ROS2 Offline'}</span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-rose-500 inline-block"></span>
                  <WifiOff className="w-3.5 h-3.5 text-rose-500" />
                  <span>{telemetry.ros2Connected ? 'ROS2 Active' : 'ROS2 Offline'}</span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Nút chuyển đổi ngôn ngữ đa ngữ i18n & 4. Icon Chuông thông báo (Notification Bell) */}
      <div className="flex items-center space-x-3">
        {/* Nút chuyển đổi ngôn ngữ i18n (VI 🇻🇳 | EN 🇺🇸) */}
        <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 shadow-2xs">
          <button
            onClick={() => onLanguageChange('vi')}
            className={`px-2 py-1 text-xs font-bold rounded-lg transition-all flex items-center space-x-1 cursor-pointer ${
              lang === 'vi'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <span>🇻🇳</span>
            <span>VI</span>
          </button>
          <button
            onClick={() => onLanguageChange('en')}
            className={`px-2 py-1 text-xs font-bold rounded-lg transition-all flex items-center space-x-1 cursor-pointer ${
              lang === 'en'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <span>🇺🇸</span>
            <span>EN</span>
          </button>
        </div>

        {/* Icon Chuông thông báo (Notification Bell) có badge đếm số sự cố chưa xử lý và mở Drawer thông báo */}
        {!systemAdmin && (
          <button
            onClick={onOpenNotifications}
            className="relative p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition shadow-2xs cursor-pointer group"
            title={t.notifications}
            aria-label={t.notifications}
          >
            <Bell className="w-4 h-4 transition-transform group-hover:rotate-12" />
            {unresolvedIncidentsCount > 0 && (
              <>
                {/* Red pulsing dot indicator */}
                <span className="absolute top-1.5 right-1.5 flex h-2 w-2 pointer-events-none">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600" />
                </span>
                {/* Number Badge (Max 99, 99+) */}
                <span className="absolute -top-1.5 -right-1.5 min-w-[19px] h-[19px] px-1 bg-rose-600 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-xs border-2 border-white pointer-events-none font-mono">
                  {unresolvedIncidentsCount > 99 ? '99+' : unresolvedIncidentsCount}
                </span>
              </>
            )}
          </button>
        )}
      </div>
    </header>
  );
};
