import React from 'react';
import { 
  User, 
  KeyRound, 
  Globe, 
  Users, 
  Cpu, 
  LogOut, 
  ChevronRight, 
  Check, 
  ShieldCheck,
  Flame,
  Eye,
  Monitor
} from 'lucide-react';
import { MobileUserProfile, MobileLanguage, MobileTabId } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface SettingsScreenProps {
  user: MobileUserProfile;
  lang: MobileLanguage;
  onNavigate: (tab: MobileTabId) => void;
  onLogout: () => void;
  onSwitchToWeb?: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  user,
  lang,
  onNavigate,
  onLogout,
  onSwitchToWeb
}) => {
  const t = mobileTranslations[lang];

  return (
    <div className="p-4 space-y-4 pb-6 select-none relative">
      
      {/* 1. Account Section */}
      <div className="space-y-2">
        <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 px-1">
          {t.accountSection}
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
          
          {/* User Profile item */}
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition cursor-pointer text-left"
          >
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs">
                <User className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-900 truncate flex items-center gap-1.5">
                  <span>{t.editProfile}</span>
                  <span className="px-1.5 py-0.2 rounded text-[8px] font-mono font-bold bg-blue-100 text-blue-800 uppercase">
                    {user.role === 'admin' ? 'Admin' : 'Member'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 truncate">{t.editProfileSub}</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* Family Members Management item (New) */}
          <button
            type="button"
            onClick={() => onNavigate('members_list')}
            className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition cursor-pointer text-left"
          >
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 shadow-2xs">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-900 truncate flex items-center gap-1.5">
                  <span>{t.membersMenu}</span>
                  <span className="px-1.5 py-0.2 rounded text-[8px] font-mono font-bold bg-purple-100 text-purple-800">
                    5
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 truncate">{t.membersSub}</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* Change Password item */}
          <button
            type="button"
            onClick={() => onNavigate('change_password')}
            className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition cursor-pointer text-left"
          >
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 shadow-2xs">
                <KeyRound className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-900 truncate">{t.changePassMenu}</div>
                <div className="text-[10px] text-slate-500 truncate">{t.changePassSub}</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

        </div>
      </div>

      {/* 2. System & Application Section */}
      <div className="space-y-2">
        <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 px-1">
          {t.systemSection}
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
          
          {/* Fire Safety Matrix & Threshold Levels (View-Only Mode on Mobile) */}
          <button
            type="button"
            onClick={() => onNavigate('fire_matrix')}
            className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition cursor-pointer text-left group"
          >
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                <Flame className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-900 truncate flex items-center gap-1.5">
                  <span>{t.fireMatrixMenu}</span>
                  <span className="px-1.5 py-0.2 rounded text-[8px] font-mono font-bold bg-amber-100 text-amber-800 uppercase flex items-center gap-0.5">
                    <Eye className="w-2.5 h-2.5" />
                    {lang === 'vi' ? 'Chỉ Xem' : 'View Only'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 truncate">{t.fireMatrixSub}</div>
              </div>
            </div>

            <div className="flex items-center space-x-2 shrink-0">
              <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                4 Levels
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          {/* Language Switcher Setting - Click to navigate to dedicated LanguageScreen */}
          <button
            type="button"
            onClick={() => onNavigate('language_select')}
            className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition cursor-pointer text-left"
          >
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
                <Globe className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-900 truncate">{t.languageSetting}</div>
                <div className="text-[10px] text-slate-500 truncate">
                  {lang === 'vi' ? 'Tiếng Việt (VI)' : 'English (EN)'}
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2 shrink-0">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                {lang === 'vi' ? '🇻🇳 VI' : '🇺🇸 EN'}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          {/* Web Admin Portal Switcher */}
          {onSwitchToWeb && (
            <button
              type="button"
              onClick={onSwitchToWeb}
              className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition cursor-pointer text-left bg-gradient-to-r from-blue-50/50 to-indigo-50/50 group"
            >
              <div className="flex items-center space-x-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                  <Monitor className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-slate-900 truncate flex items-center gap-1.5">
                    <span>{lang === 'vi' ? 'Chuyển sang Web Admin OS' : 'Switch to Web Admin OS'}</span>
                    <span className="px-1.5 py-0.2 rounded text-[8px] font-mono font-bold bg-blue-600 text-white uppercase">
                      Admin Portal
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {lang === 'vi' ? 'Quản lý SLAM, Bản đồ Nav2 & Telemetry' : 'Full SLAM, Nav2 Mapping & Telemetry'}
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                  WEB
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          )}

          {/* Paired Robot Info */}
          <div className="p-3.5 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-black text-slate-900">{t.robotPairing}</div>
                <div className="text-[10px] font-mono text-purple-700 font-bold">{t.robotPairingSub}</div>
              </div>
            </div>
            <span className="text-[10px] font-mono font-bold bg-purple-50 text-purple-800 px-2 py-0.5 rounded-full">
              CONNECTED
            </span>
          </div>

          {/* App Version Info */}
          <div className="p-3.5 flex items-center justify-between text-slate-600">
            <div className="text-xs font-bold">{t.aboutApp}</div>
            <div className="text-[10px] font-mono font-bold text-slate-400">v1.2.4 (React Native Expo)</div>
          </div>

        </div>
      </div>

      {/* 3. LOG OUT BUTTON AT BOTTOM */}
      <div className="pt-2">
        <button
          type="button"
          onClick={onLogout}
          className="w-full py-3 px-4 rounded-2xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 text-xs font-black flex items-center justify-center space-x-2 transition cursor-pointer shadow-xs active:scale-98"
        >
          <LogOut className="w-4 h-4" />
          <span>{t.logoutBtn}</span>
        </button>
      </div>

    </div>
  );
};
