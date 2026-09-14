import React, { useState } from 'react';
import { 
  User, 
  Mail, 
  Phone, 
  Shield, 
  Cpu, 
  Calendar, 
  Trash2, 
  ArrowLeft, 
  AlertTriangle,
  CheckCircle2,
  Clock,
  Key
} from 'lucide-react';
import { MobileUserProfile, MobileLanguage } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface MemberDetailScreenProps {
  member: MobileUserProfile;
  currentUser: MobileUserProfile;
  lang: MobileLanguage;
  onDeleteMember: (memberId: string) => void;
  onBack: () => void;
}

export const MemberDetailScreen: React.FC<MemberDetailScreenProps> = ({
  member,
  currentUser,
  lang,
  onDeleteMember,
  onBack
}) => {
  const t = mobileTranslations[lang];
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSelf = member.id === currentUser.id;
  const isTargetAdmin = member.role === 'admin';

  const handleDeleteClick = () => {
    if (isTargetAdmin) {
      setErrorMessage(t.adminCannotDeleteSelf);
      return;
    }
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = () => {
    setIsDeleting(true);
    setTimeout(() => {
      setIsDeleting(false);
      setShowDeleteModal(false);
      onDeleteMember(member.id);
    }, 600);
  };

  return (
    <div className="p-4 space-y-4 pb-6 select-none relative">
      
      {/* Error notification if tried to delete admin */}
      {errorMessage && (
        <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold rounded-2xl flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Member Profile Overview Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-2xs flex items-center space-x-3.5">
        <div className="relative shrink-0">
          <img
            src={member.avatar}
            alt={member.name}
            className="w-16 h-16 rounded-2xl object-cover ring-2 ring-blue-600 shadow-xs"
          />
          <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white"></span>
        </div>
        <div className="min-w-0">
          <div className="text-sm font-black text-slate-900 truncate">{member.name}</div>
          <div className="text-[11px] text-slate-500 font-mono truncate">{member.email}</div>
          
          <div className="mt-1 flex flex-wrap gap-1">
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold text-[9px] border ${
              isTargetAdmin 
                ? 'bg-amber-50 text-amber-800 border-amber-200' 
                : 'bg-blue-50 text-blue-700 border-blue-200'
            }`}>
              <Shield className="w-2.5 h-2.5" />
              <span>{isTargetAdmin ? t.adminRole : t.memberRole}</span>
            </span>

            {member.relationship && (
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[9px]">
                {member.relationship}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Details Grid Information */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
          {lang === 'vi' ? 'Thông Tin Chi Tiết' : 'Member Information'}
        </div>

        <div className="space-y-2.5 text-xs">
          {/* Phone */}
          <div className="p-2.5 bg-slate-50 rounded-2xl flex items-center justify-between">
            <span className="text-slate-500 flex items-center gap-2">
              <Phone className="w-4 h-4 text-slate-400" />
              <span>{t.phoneLabel}</span>
            </span>
            <span className="font-bold text-slate-900 font-mono">{member.phone || 'Chưa cập nhật'}</span>
          </div>

          {/* Member Since */}
          <div className="p-2.5 bg-slate-50 rounded-2xl flex items-center justify-between">
            <span className="text-slate-500 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-400" />
              <span>{t.memberSinceLabel}</span>
            </span>
            <span className="font-bold text-slate-900 font-mono">{member.memberSince}</span>
          </div>

          {/* Access Level */}
          <div className="p-2.5 bg-slate-50 rounded-2xl flex items-center justify-between">
            <span className="text-slate-500 flex items-center gap-2">
              <Key className="w-4 h-4 text-slate-400" />
              <span>{t.accessLevelLabel}</span>
            </span>
            <span className="font-mono font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md text-[10px]">
              {member.accessLevel === 'full' ? 'FULL CONTROL (24/7)' : 'STANDARD LIVE VIEW'}
            </span>
          </div>

          {/* Last Active */}
          <div className="p-2.5 bg-slate-50 rounded-2xl flex items-center justify-between">
            <span className="text-slate-500 flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-400" />
              <span>{t.lastActiveLabel}</span>
            </span>
            <span className="font-medium text-emerald-600 flex items-center gap-1 font-mono text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>{member.lastActive || t.activeStatus}</span>
            </span>
          </div>

          {/* Robot Paired */}
          <div className="p-2.5 bg-slate-50 rounded-2xl flex items-center justify-between">
            <span className="text-slate-500 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-purple-500" />
              <span>{t.robotPairedLabel}</span>
            </span>
            <span className="font-mono font-bold text-purple-700 text-[10px]">{member.robotName}</span>
          </div>
        </div>
      </div>

      {/* Delete Member Button (Visible only to Admin and not when viewing self) */}
      {currentUser.role === 'admin' && !isSelf && (
        <div className="pt-2">
          <button
            type="button"
            onClick={handleDeleteClick}
            className="w-full py-3 px-4 rounded-2xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 text-xs font-black flex items-center justify-center space-x-2 transition cursor-pointer shadow-xs active:scale-98"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t.deleteMemberBtn}</span>
          </button>
        </div>
      )}

      {/* =========================================================================
           CONFIRM DELETE MODAL (Model xác nhận xóa thành viên)
           ========================================================================= */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xs w-full p-5 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 space-y-4">
            
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto text-xl shadow-xs">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-sm font-black text-slate-900">
                {t.deleteConfirmTitle}
              </h3>
              <p className="text-xs text-slate-500 font-medium leading-relaxed">
                {t.deleteConfirmMsg}
              </p>
              <div className="mt-2 p-2 bg-slate-50 rounded-xl text-xs font-bold text-slate-800">
                👤 {member.name} ({member.email})
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowDeleteModal(false)}
                className="py-2.5 px-3 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition shadow-md shadow-red-500/25 flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>{lang === 'vi' ? 'Xác nhận xóa' : 'Confirm Delete'}</span>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
