import React, { useState } from 'react';
import { 
  User, 
  Mail, 
  Phone, 
  Shield, 
  Cpu, 
  Calendar, 
  CheckCircle2, 
  ArrowLeft, 
  Save
} from 'lucide-react';
import { MobileUserProfile, MobileLanguage, MobileTabId } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface ProfileScreenProps {
  user: MobileUserProfile;
  lang: MobileLanguage;
  onUpdateUser: (updated: Partial<MobileUserProfile>) => void;
  onNavigate: (tab: MobileTabId) => void;
  onBack: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  user,
  lang,
  onUpdateUser,
  onNavigate,
  onBack
}) => {
  const t = mobileTranslations[lang];

  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateUser({
      name,
      phone
    });
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
    }, 2000);
  };

  return (
    <div className="p-4 space-y-4 pb-6 select-none">
      
      {/* Success Notification Banner */}
      {savedSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center space-x-2.5 text-emerald-800 text-xs font-bold animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{t.profileSavedSuccess}</span>
        </div>
      )}

      {/* User Avatar & Role Overview Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-2xs flex items-center space-x-3.5">
        <div className="relative shrink-0">
          <img
            src={user.avatar}
            alt={user.name}
            className="w-14 h-14 rounded-2xl object-cover ring-2 ring-blue-600 shadow-xs"
          />
          <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white"></span>
        </div>
        <div className="min-w-0">
          <div className="text-xs font-black text-slate-900 truncate">{user.name}</div>
          <div className="text-[10px] text-slate-500 font-mono truncate">{user.email}</div>
          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-extrabold text-[9px] border border-blue-200">
            <Shield className="w-2.5 h-2.5" />
            <span>{user.role === 'admin' ? t.adminRole : t.memberRole}</span>
          </div>
        </div>
      </div>

      {/* Profile Form */}
      <form onSubmit={handleSave} className="bg-white rounded-3xl border border-slate-200 p-4 shadow-2xs space-y-3.5">
        
        {/* Full Name */}
        <div>
          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
            {t.fullName}
          </label>
          <div className="relative flex items-center">
            <User className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full pl-9 pr-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-hidden focus:border-blue-600 focus:bg-white transition"
            />
          </div>
        </div>

        {/* Email Address (Read-only) */}
        <div>
          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
            {t.emailLabel}
          </label>
          <div className="relative flex items-center">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="email"
              value={user.email}
              disabled
              className="w-full pl-9 pr-3 py-2 bg-slate-100 rounded-xl border border-slate-200 text-xs font-mono text-slate-500 cursor-not-allowed"
            />
          </div>
        </div>

        {/* Phone Number */}
        <div>
          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
            {t.phoneLabel}
          </label>
          <div className="relative flex items-center">
            <Phone className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-hidden focus:border-blue-600 focus:bg-white transition"
            />
          </div>
        </div>

        {/* Paired Robot Info (Readonly) */}
        <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
            <div className="text-[9px] text-slate-400 font-bold uppercase">{t.robotPairedLabel}</div>
            <div className="text-[11px] font-bold text-slate-800 mt-0.5 flex items-center gap-1">
              <Cpu className="w-3 h-3 text-purple-600" />
              <span>{user.robotName}</span>
            </div>
          </div>

          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
            <div className="text-[9px] text-slate-400 font-bold uppercase">{t.memberSinceLabel}</div>
            <div className="text-[11px] font-bold text-slate-800 mt-0.5 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-blue-600" />
              <span>{user.memberSince}</span>
            </div>
          </div>
        </div>

        {/* Save Button */}
        <button
          type="submit"
          className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 flex items-center justify-center space-x-2 transition cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{t.saveProfileBtn}</span>
        </button>

      </form>

    </div>
  );
};
