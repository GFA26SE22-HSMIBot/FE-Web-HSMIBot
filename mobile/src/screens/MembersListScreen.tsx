import React, { useState } from 'react';
import { 
  Users, 
  ArrowLeft, 
  Search, 
  ChevronRight, 
  Plus, 
  ShieldCheck, 
  UserCheck,
  Smartphone,
  Crown
} from 'lucide-react';
import { MobileUserProfile, MobileLanguage } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface MembersListScreenProps {
  members: MobileUserProfile[];
  currentUser: MobileUserProfile;
  lang: MobileLanguage;
  onSelectMember: (member: MobileUserProfile) => void;
  onBack: () => void;
}

export const MembersListScreen: React.FC<MembersListScreenProps> = ({
  members,
  currentUser,
  lang,
  onSelectMember,
  onBack
}) => {
  const t = mobileTranslations[lang];
  const [searchTerm, setSearchTerm] = useState('');

  const filteredMembers = members.filter(
    (m) =>
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.relationship && m.relationship.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="p-4 space-y-4 pb-6 select-none">
      
      {/* Search Input & Add Button */}
      <div className="flex items-center space-x-2">
        <div className="relative flex-1 flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t.searchMembersPlaceholder}
            className="w-full pl-9 pr-3 py-2 bg-white rounded-2xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-hidden focus:border-blue-600 shadow-2xs placeholder:text-slate-400 transition"
          />
        </div>

        {/* Add Member Button (Admin only) */}
        {currentUser.role === 'admin' && (
          <button
            type="button"
            onClick={() => alert(lang === 'vi' ? 'Tính năng mời thành viên mới qua mã QR/Email đang sẵn sàng!' : 'Invite member feature is ready!')}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-bold flex items-center space-x-1 shadow-xs transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Thêm' : 'Add'}</span>
          </button>
        )}
      </div>

      {/* Members List Cards */}
      <div className="space-y-2.5">
        <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-1">
          {t.allMembers} ({filteredMembers.length})
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
          {filteredMembers.map((member) => {
            const isSelf = member.id === currentUser.id;
            const isAdmin = member.role === 'admin';

            return (
              <button
                key={member.id}
                type="button"
                onClick={() => onSelectMember(member)}
                className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition cursor-pointer text-left"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="relative shrink-0">
                    <img
                      src={member.avatar}
                      alt={member.name}
                      className="w-11 h-11 rounded-2xl object-cover ring-1 ring-slate-200 shadow-2xs"
                    />
                    {isAdmin ? (
                      <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center text-[9px] ring-1.5 ring-white">
                        <Crown className="w-2.5 h-2.5" />
                      </span>
                    ) : (
                      <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-1.5 ring-white"></span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 truncate flex items-center gap-1.5">
                      <span>{member.name}</span>
                      {isSelf && (
                        <span className="px-1.5 py-0.2 rounded text-[8px] font-mono font-black bg-blue-100 text-blue-800 uppercase">
                          {lang === 'vi' ? 'Bạn' : 'You'}
                        </span>
                      )}
                    </div>
                    
                    <div className="text-[10px] text-slate-500 font-mono truncate">
                      {member.email}
                    </div>

                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-md ${
                        isAdmin 
                          ? 'bg-amber-50 text-amber-800 border border-amber-200' 
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {isAdmin ? t.adminRole : t.memberRole}
                      </span>
                      {member.relationship && (
                        <span className="text-[9px] text-slate-400 font-medium">
                          • {member.relationship}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
              </button>
            );
          })}
        </div>
      </div>

    </div>
  );
};
