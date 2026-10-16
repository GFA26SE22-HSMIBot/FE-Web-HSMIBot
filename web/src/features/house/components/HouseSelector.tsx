import React, { useState, useRef, useEffect } from 'react';
import { Home, ChevronDown, Plus, Check, ShieldCheck, User, Mail, Sparkles, Settings } from 'lucide-react';
import { HouseDetail } from '../../../services';
import { useAppTranslation } from '../../../i18n';

interface HouseSelectorProps {
  houses: HouseDetail[];
  selectedHouse: HouseDetail | null;
  onSelectHouse: (house: HouseDetail) => void;
  onOpenCreateHouse: () => void;
  onOpenInvitations: () => void;
  onOpenHouseSettings?: () => void;
  pendingInvitationsCount?: number;
}

export const HouseSelector: React.FC<HouseSelectorProps> = ({
  houses,
  selectedHouse,
  onSelectHouse,
  onOpenCreateHouse,
  onOpenInvitations,
  onOpenHouseSettings,
  pendingInvitationsCount = 0,
}) => {
  const { isVI } = useAppTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Trường hợp 1: Tài khoản có 0 ngôi nhà -> Hiển thị Badge/Button mời gọi thân thiện
  if (houses.length === 0) {
    return (
      <div className="flex items-center space-x-2">
        <button
          onClick={onOpenCreateHouse}
          className="relative flex items-center space-x-2 px-3.5 py-1.5 rounded-xl border-2 border-dashed border-blue-400 bg-blue-50/90 hover:bg-blue-100 text-blue-700 text-xs font-bold transition shadow-xs cursor-pointer group"
          title={isVI ? "Tạo ngôi nhà đầu tiên để bắt đầu thiết lập không gian" : "Create first house to get started"}
        >
          <span className="text-sm">🏡</span>
          <span className="font-extrabold">{isVI ? "+ Tạo ngôi nhà đầu tiên" : "+ Create First House"}</span>
          <span className="relative flex h-2.5 w-2.5 ml-0.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-600"></span>
          </span>
        </button>

        {pendingInvitationsCount > 0 && (
          <button
            onClick={onOpenInvitations}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs font-extrabold transition shadow-sm animate-pulse cursor-pointer"
            title={isVI ? "Bạn có lời mời tham gia ngôi nhà đang chờ chấp nhận!" : "You have pending house invitations!"}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{pendingInvitationsCount} {isVI ? "lời mời" : "invites"}</span>
          </button>
        )}
      </div>
    );
  }

  // Trường hợp 2: Đã có nhà -> Hiển thị Dropdown chọn ngôi nhà
  const isOwner = selectedHouse?.membership.role === 'OWNER';

  return (
    <div className="flex items-center space-x-1.5">
      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="relative flex items-center space-x-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition shadow-2xs cursor-pointer"
        >
          {pendingInvitationsCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500 border-2 border-white"></span>
            </span>
          )}
          <div className="w-5 h-5 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
            <Home className="w-3.5 h-3.5" />
          </div>
          <span className="max-w-[140px] truncate text-slate-900 font-extrabold">
            {selectedHouse ? selectedHouse.house.houseName : (isVI ? 'Chọn ngôi nhà' : 'Select House')}
          </span>

          {/* Role badge */}
          {selectedHouse && (
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
              isOwner ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
            }`}>
              {isOwner ? (isVI ? 'Chủ nhà' : 'Owner') : (isVI ? 'Thành viên' : 'Member')}
            </span>
          )}

          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* Dropdown Menu */}
        {isOpen && (
          <div className="absolute left-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
            <div className="px-3 pb-2 mb-1 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {isVI ? `Danh sách ngôi nhà (${houses.length})` : `House List (${houses.length})`}
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1 px-1.5">
              {houses.map((item) => {
                const isSelected = selectedHouse?.house.houseId === item.house.houseId;
                const itemIsOwner = item.membership.role === 'OWNER';
                return (
                  <button
                    key={item.house.houseId}
                    onClick={() => {
                      onSelectHouse(item);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                      isSelected ? 'bg-blue-50 text-blue-900 font-bold' : 'text-slate-700 hover:bg-slate-100/80 font-medium'
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate pr-2">
                      <Home className={`w-4 h-4 shrink-0 ${isSelected ? 'text-blue-600' : 'text-slate-400'}`} />
                      <div className="truncate text-left">
                        <p className="truncate font-bold leading-tight">{item.house.houseName}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {itemIsOwner ? (isVI ? 'Chủ sở hữu (OWNER)' : 'Owner (OWNER)') : (isVI ? 'Thành viên (MEMBER)' : 'Member (MEMBER)')}
                        </p>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 mt-2 border-t border-slate-100 px-1.5 space-y-1">
              {selectedHouse && onOpenHouseSettings && (
                <button
                  onClick={() => {
                    setIsOpen(false);
                    onOpenHouseSettings();
                  }}
                  className="w-full flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-blue-600" />
                  <span>{isVI ? 'Cài đặt & Chi tiết nhà này' : 'House Settings & Details'}</span>
                </button>
              )}

              <button
                onClick={() => {
                  setIsOpen(false);
                  onOpenCreateHouse();
                }}
                className="w-full flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-bold text-blue-600 hover:bg-blue-50 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isVI ? 'Tạo ngôi nhà mới' : 'Create New House'}</span>
              </button>

              <button
                onClick={() => {
                  setIsOpen(false);
                  onOpenInvitations();
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <div className="flex items-center space-x-2">
                  <Mail className="w-4 h-4 text-slate-400" />
                  <span>{isVI ? 'Kiểm tra lời mời' : 'Check Invitations'}</span>
                </div>
                {pendingInvitationsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-extrabold animate-pulse">
                    {pendingInvitationsCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Nút ⚙️ truy cập nhanh cài đặt nhà trên Header */}
      {selectedHouse && onOpenHouseSettings && (
        <button
          onClick={onOpenHouseSettings}
          title={isVI ? "Cài đặt & Xem thông tin chi tiết ngôi nhà" : "House Settings & Details"}
          className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-blue-600 flex items-center justify-center transition shadow-2xs cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

