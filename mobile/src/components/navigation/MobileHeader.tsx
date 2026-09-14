import React from 'react';
import { 
  Bell, 
  Wifi, 
  Signal, 
  BatteryMedium, 
  Bot,
  Camera,
  Radio,
  Sliders,
  ArrowLeft,
  User,
  KeyRound,
  Globe,
  Users,
  ShieldCheck
} from 'lucide-react';
import { MobileUserProfile, MobileLanguage, MobileTabId } from '../../types';
import { mobileTranslations } from '../../i18n/translations';

interface MobileHeaderProps {
  activeTab: MobileTabId;
  user: MobileUserProfile;
  lang: MobileLanguage;
  unreadCount: number;
  onOpenProfile: () => void;
  onOpenNotifications: () => void;
  onOpenSettings?: () => void;
  onBack?: () => void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  activeTab,
  user,
  lang,
  unreadCount,
  onOpenProfile,
  onOpenNotifications,
  onOpenSettings,
  onBack
}) => {
  const t = mobileTranslations[lang];

  return (
    <div className="bg-white border-b border-slate-200/80 shrink-0 select-none z-30 sticky top-0 font-['Plus_Jakarta_Sans',sans-serif]">
      
      {/* 1. iOS Universal Status Bar & Dynamic Island */}
      <div className="h-10 pt-1 px-5 flex items-center justify-between">
        <span className="text-xs font-black text-slate-900 font-mono tracking-tight">09:41</span>
        
        {/* Dynamic Island Pill with PATROL ON */}
        <div className="w-26 h-5.5 bg-black rounded-full flex items-center justify-center space-x-1.5 shadow-2xs">
          <span className="text-white text-[8px] font-mono font-extrabold tracking-wider">PATROL ON</span>
        </div>

        <div className="flex items-center space-x-1.5 text-slate-900 text-xs">
          <Signal className="w-3.5 h-3.5" />
          <Wifi className="w-3.5 h-3.5" />
          <BatteryMedium className="w-4 h-4 text-emerald-600" />
        </div>
      </div>

      {/* 2. Dynamic Tab-Specific Navigation Bar */}
      {activeTab === 'home' && (
        <div className="px-4 py-2 flex items-center justify-between">
          {/* Left: User Avatar & Live ROS2 State */}
          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={onOpenProfile}
              className="w-10 h-10 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-black text-sm flex items-center justify-center shadow-xs cursor-pointer active:scale-95 transition shrink-0"
              title="Open Profile"
            >
              NV
            </button>
            <div>
              <div className="text-sm font-black text-slate-900 leading-tight flex items-center gap-1.5">
                <span>{user.name || 'Bao Nguyen'}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-600 border border-blue-200">
                  {user.role === 'admin' ? 'Admin' : 'Member'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 font-medium leading-tight flex items-center gap-1 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                <span>ROS2 Connected</span>
                <span>•</span>
                <span className="font-mono font-semibold">18ms</span>
              </div>
            </div>
          </div>

          {/* Right Actions: Notification Bell (Red badge) + Settings Gear */}
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition cursor-pointer"
              title={lang === 'vi' ? 'Xem nhật ký & thông báo' : 'View logs & notifications'}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500 ring-1.5 ring-white"></span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSettings || onOpenProfile}
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition cursor-pointer"
              title={lang === 'vi' ? 'Cài đặt hệ thống' : 'Settings'}
            >
              <Sliders className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Camera Tab Header */}
      {activeTab === 'camera' && (
        <div className="px-4 py-2 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xs font-black text-slate-900 leading-tight">
                {lang === 'vi' ? 'Camera Trực Tiếp FPV' : 'Live Camera FPV Stream'}
              </h1>
              <p className="text-[9px] text-slate-500 font-mono">
                ROS2 WebRTC • 4K UHD Ultra Low-Latency
              </p>
            </div>
          </div>

          <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-mono font-bold flex items-center gap-1 border border-red-200 shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
            LIVE
          </span>
        </div>
      )}

      {/* Map Tab Header */}
      {activeTab === 'map' && (
        <div className="px-4 py-2 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-500/20">
              <Radio className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xs font-black text-slate-900 leading-tight">
                {lang === 'vi' ? 'Bản Đồ 2D SLAM Nav2' : '2D SLAM Nav2 Map'}
              </h1>
              <p className="text-[9px] text-slate-500 font-mono">
                LiDAR Grid Map • Autonomous Navigation
              </p>
            </div>
          </div>

          <span className="px-2.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-full text-[9px] font-mono font-bold">
            Floor 1 • 84 m²
          </span>
        </div>
      )}

      {/* Incidents Tab Header */}
      {activeTab === 'incidents' && (
        <div className="px-4 py-2 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-red-600 text-white flex items-center justify-center shadow-md shadow-red-500/20">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xs font-black text-slate-900 leading-tight">
                {lang === 'vi' ? 'Nhật Ký An Ninh & Sự Cố' : 'Security & Incident Log'}
              </h1>
              <p className="text-[9px] text-slate-500 font-medium">
                {lang === 'vi' ? 'Lưu trữ tự động các sự kiện cảnh báo' : 'Auto-recorded safety events'}
              </p>
            </div>
          </div>

          <span className="px-2.5 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded-full text-[9px] font-mono font-bold">
            3 {lang === 'vi' ? 'sự kiện' : 'events'}
          </span>
        </div>
      )}

      {/* Settings Tab Header */}
      {activeTab === 'settings' && (
        <div className="px-4 py-2 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xs font-black text-slate-900 leading-tight">
                {t.settingsTitle}
              </h1>
              <p className="text-[9px] text-slate-500 font-medium">
                {lang === 'vi' ? 'Cấu hình Robot & Tài khoản' : 'Robot Configuration & Account'}
              </p>
            </div>
          </div>

          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[9px] font-mono font-bold border border-slate-200">
            v1.2 PRO
          </span>
        </div>
      )}

      {/* Sub-screens with Back Navigation Button */}
      {(activeTab === 'profile' || 
        activeTab === 'change_password' || 
        activeTab === 'language_select' || 
        activeTab === 'members_list' || 
        activeTab === 'member_detail' ||
        activeTab === 'map_edit') && (
        <div className="px-4 py-2 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={onBack}
              className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center hover:bg-slate-200 transition cursor-pointer shadow-2xs"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xs font-black text-slate-900 leading-tight">
                {activeTab === 'profile' && (lang === 'vi' ? 'Hồ Sơ Người Dùng' : 'User Profile')}
                {activeTab === 'change_password' && (lang === 'vi' ? 'Đổi Mật Khẩu' : 'Change Password')}
                {activeTab === 'language_select' && (lang === 'vi' ? 'Cài Đặt Ngôn Ngữ' : 'Language Settings')}
                {activeTab === 'members_list' && (lang === 'vi' ? 'Thành Viên Gia Đình' : 'Family Members')}
                {activeTab === 'member_detail' && (lang === 'vi' ? 'Chi Tiết Thành Viên' : 'Member Details')}
                {activeTab === 'map_edit' && (lang === 'vi' ? 'Chỉnh Sửa Bản Đồ SLAM' : 'SLAM Map Editor')}
              </h1>
              <p className="text-[9px] text-slate-500 font-medium">
                {activeTab === 'profile' && (lang === 'vi' ? 'Thông tin cá nhân & quyền hạn' : 'Personal info & roles')}
                {activeTab === 'change_password' && (lang === 'vi' ? 'Bảo mật mật khẩu tài khoản' : 'Account security')}
                {activeTab === 'language_select' && (lang === 'vi' ? 'Lựa chọn ngôn ngữ hiển thị' : 'Display language')}
                {activeTab === 'members_list' && (lang === 'vi' ? 'Quản lý thành viên điều khiển' : 'Manage household access')}
                {activeTab === 'member_detail' && (lang === 'vi' ? 'Phân quyền & thiết bị kết nối' : 'Access control & device')}
                {activeTab === 'map_edit' && (lang === 'vi' ? 'Kéo thả ô vuông & vẽ vùng cấm ảo' : 'Drag resize & draw virtual zones')}
              </p>
            </div>
          </div>

          <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${
            activeTab === 'map_edit' 
              ? 'bg-amber-50 text-amber-700 border-amber-300' 
              : 'bg-blue-50 text-blue-700 border-blue-200'
          }`}>
            {activeTab === 'map_edit' ? 'EDITOR' : (user.role === 'admin' ? 'ADMIN' : 'MEMBER')}
          </span>
        </div>
      )}

    </div>
  );
};
