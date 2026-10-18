import React from 'react';
import { Home, Sparkles, Mail, PlusCircle, ArrowRight, ShieldCheck, MapPin, Bot } from 'lucide-react';
import { useAppTranslation } from '../../../i18n';

import { Language } from '../../../types';

interface HouseOnboardingViewProps {
  onOpenCreateHouse: () => void;
  onOpenInvitations: () => void;
  lang?: Language;
  pendingInvitationsCount?: number;
}

export const HouseOnboardingView: React.FC<HouseOnboardingViewProps> = ({
  onOpenCreateHouse,
  onOpenInvitations,
  lang,
  pendingInvitationsCount = 0,
}) => {
  const { t, isVI: i18nIsVI } = useAppTranslation();
  const isVI = lang ? lang === 'vi' : i18nIsVI;

  return (
    <div className="min-h-[calc(100vh-64px)] w-full flex items-center justify-center p-6 bg-gradient-to-b from-slate-50 via-blue-50/20 to-slate-50 select-none">
      <div className="relative w-full max-w-2xl bg-white/90 backdrop-blur-md rounded-3xl border border-slate-200/80 shadow-xl shadow-slate-200/50 p-8 md:p-12 text-center animate-in fade-in slide-in-from-bottom-4 duration-300">
        
        {/* Glow effect background */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-blue-400/10 rounded-full blur-3xl pointer-events-none" />

        {/* 1. Icon Nhà Xanh với hiệu ứng phát sáng */}
        <div className="relative mx-auto mb-6 flex items-center justify-center">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-xl shadow-blue-500/30 transform hover:scale-105 transition-transform duration-300">
            <Home className="w-10 h-10" />
          </div>
          {/* Sparkle decorative */}
          <div className="absolute -top-1 -right-1 w-7 h-7 bg-amber-400 text-slate-900 rounded-full flex items-center justify-center shadow-md animate-bounce">
            <Sparkles className="w-4 h-4 fill-current" />
          </div>
        </div>

        {/* 2. Tiêu đề và Mô tả chào mừng */}
        <div className="space-y-3 mb-8">
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
            {isVI ? (
              <>Chào mừng bạn đến với <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">HSMIBot</span>!</>
            ) : (
              <>Welcome to <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">HSMIBot</span>!</>
            )}
          </h1>
          <p className="text-sm md:text-base text-slate-600 max-w-lg mx-auto leading-relaxed">
            {isVI
              ? 'Để bắt đầu quản lý camera, bản đồ và robot tuần tra, hãy thiết lập không gian ngôi nhà của bạn.'
              : 'To begin managing cameras, maps, and patrol robots, please set up your home space.'}
          </p>
        </div>

        {/* 3. Nút chính: + Tạo ngôi nhà đầu tiên */}
        <div className="max-w-md mx-auto space-y-6">
          <button
            onClick={onOpenCreateHouse}
            className="w-full flex items-center justify-center space-x-2 py-4 px-6 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-base shadow-lg shadow-blue-500/25 hover:shadow-xl hover:shadow-blue-500/30 transition-all duration-200 transform hover:-translate-y-0.5 cursor-pointer group"
          >
            <PlusCircle className="w-5 h-5 text-blue-200 group-hover:rotate-90 transition-transform duration-300" />
            <span>{isVI ? 'Tạo ngôi nhà đầu tiên' : 'Create First House'}</span>
          </button>

          {/* 4. Divider trang nhã */}
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative px-4 bg-white text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {isVI ? 'Hoặc bạn được thành viên gia đình mời vào nhà?' : 'Or were you invited by a family member?'}
            </div>
          </div>

          {/* 5. Nút phụ: Kiểm tra lời mời tham gia nhà */}
          <button
            onClick={onOpenInvitations}
            className={`relative w-full flex items-center justify-center space-x-2 py-3.5 px-6 rounded-2xl border-2 font-bold text-sm transition-all duration-200 cursor-pointer group ${
              pendingInvitationsCount > 0
                ? 'border-amber-400 bg-amber-50/90 hover:bg-amber-100/90 text-amber-900 shadow-md shadow-amber-200/50'
                : 'border-slate-200 bg-slate-50/80 hover:bg-slate-100/90 text-slate-800 hover:border-slate-300'
            }`}
          >
            <div className="relative flex items-center justify-center">
              <Mail className={`w-4 h-4 transition-colors ${pendingInvitationsCount > 0 ? 'text-amber-600' : 'text-slate-500 group-hover:text-blue-600'}`} />
              {pendingInvitationsCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500 border-2 border-white"></span>
                </span>
              )}
            </div>
            <span>{isVI ? 'Kiểm tra lời mời tham gia nhà' : 'Check House Invitations'}</span>
            {pendingInvitationsCount > 0 && (
              <span className="ml-1.5 px-2 py-0.5 text-xs font-black bg-red-500 text-white rounded-full animate-bounce shadow-xs">
                {pendingInvitationsCount}
              </span>
            )}
          </button>
        </div>

        {/* 6. Mini feature highlight pills */}
        <div className="mt-12 pt-8 border-t border-slate-100 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 font-medium">
          <div className="flex items-center space-x-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>{isVI ? 'Bảo mật quyền riêng tư' : 'Strict Privacy Protection'}</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <MapPin className="w-4 h-4 text-blue-600" />
            <span>{isVI ? 'Phân vùng phòng đa dạng' : 'Multi-zone Room Partitioning'}</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <Bot className="w-4 h-4 text-indigo-600" />
            <span>{isVI ? 'Tích hợp Robot tuần tra 24/7' : '24/7 Patrol Robot Integration'}</span>
          </div>
        </div>

      </div>
    </div>
  );
};
