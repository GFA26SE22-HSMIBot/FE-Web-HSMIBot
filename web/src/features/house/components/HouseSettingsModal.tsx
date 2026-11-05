import React, { useState, useEffect } from 'react';
import { X, Home, MapPin, AlignLeft, ShieldCheck, UserCheck, Save, Loader2, ExternalLink, LogOut, AlertCircle, AlertTriangle } from 'lucide-react';
import { HouseDetail, houseApi, UpdateHouseRequest } from '../../../services';
import { useAppTranslation } from '../../../i18n';

interface HouseSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedHouse: HouseDetail | null;
  onHouseUpdated: (updatedHouse: HouseDetail) => void;
  onHouseLeft?: () => void;
  onNavigateToFullSettings?: () => void;
}

export const HouseSettingsModal: React.FC<HouseSettingsModalProps> = ({
  isOpen,
  onClose,
  selectedHouse,
  onHouseUpdated,
  onHouseLeft,
  onNavigateToFullSettings,
}) => {
  if (!isOpen || !selectedHouse) return null;

  const { isVI } = useAppTranslation();
  const isOwner = selectedHouse.membership.role === 'OWNER';

  const [houseName, setHouseName] = useState(selectedHouse.house.houseName);
  const [address, setAddress] = useState(selectedHouse.house.address || '');
  const [description, setDescription] = useState(selectedHouse.house.description || '');

  const [isLoading, setIsLoading] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Synchronize state when selectedHouse changes
  useEffect(() => {
    if (selectedHouse) {
      setHouseName(selectedHouse.house.houseName);
      setAddress(selectedHouse.house.address || '');
      setDescription(selectedHouse.house.description || '');
      setError(null);
      setSuccessMsg(null);
      setIsConfirmingLeave(false);
    }
  }, [selectedHouse]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!houseName.trim()) {
      setError(isVI ? 'Tên ngôi nhà không được để trống.' : 'Home name cannot be empty.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const updateData: UpdateHouseRequest = {
        houseName: houseName.trim(),
        address: address.trim() || null,
        description: description.trim() || null,
      };

      const updatedHouseView = await houseApi.updateHouse(selectedHouse.house.houseId, updateData);

      const updatedHouseDetail: HouseDetail = {
        ...selectedHouse,
        house: updatedHouseView,
      };

      onHouseUpdated(updatedHouseDetail);
      setSuccessMsg('Cập nhật thông tin ngôi nhà thành công!');
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 1200);
    } catch (err: any) {
      setError(err?.message || (isVI ? 'Có lỗi xảy ra khi lưu thông tin ngôi nhà.' : 'An error occurred while saving home information.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleLeaveHouse = async () => {
    setIsLeaving(true);
    setError(null);

    try {
      await houseApi.leaveHouse(selectedHouse.house.houseId);
      if (onHouseLeft) {
        onHouseLeft();
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || (isVI ? 'Không thể rời ngôi nhà này.' : 'Cannot leave this home.'));
      setIsConfirmingLeave(false);
    } finally {
      setIsLeaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-inner">
              <Home className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-extrabold leading-tight">{isVI ? 'Cài đặt & Chi tiết ngôi nhà' : 'Home Space Settings'}</h3>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide ${
                  isOwner ? 'bg-amber-400 text-slate-900' : 'bg-purple-200 text-purple-900'
                }`}>
                  {isOwner ? (isVI ? 'CHỦ NHÀ (OWNER)' : 'OWNER') : (isVI ? 'THÀNH VIÊN (MEMBER)' : 'MEMBER')}
                </span>
              </div>
              <p className="text-xs text-blue-100 font-medium">
                ID: #{selectedHouse.house.houseId} • {isVI ? 'Trạng thái:' : 'Status:'} {selectedHouse.house.status}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition cursor-pointer text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-4">
          {error && (
            <div className="flex items-start space-x-2.5 p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-bold flex items-center space-x-2">
              <span>✓</span>
              <span>{successMsg}</span>
            </div>
          )}

          {isOwner ? (
            /* OWNER Form: Cho phép sửa */
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center space-x-1.5">
                  <Home className="w-3.5 h-3.5 text-blue-600" />
                  <span>{isVI ? 'Tên ngôi nhà' : 'Home name'} <span className="text-red-500">*</span></span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={houseName}
                  onChange={(e) => setHouseName(e.target.value)}
                  placeholder={isVI ? "Ví dụ: Căn hộ 1204 - Vinhomes..." : "e.g. Apt 1204 - Vinhomes..."}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-sm font-medium text-slate-900 transition outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center space-x-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>{isVI ? 'Địa chỉ (tùy chọn)' : 'Address (optional)'}</span>
                </label>
                <input
                  type="text"
                  maxLength={255}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={isVI ? "Ví dụ: 720A Điện Biên Phủ, P.22, Bình Thạnh..." : "e.g. 720A Dien Bien Phu..."}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-sm font-medium text-slate-900 transition outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center space-x-1.5">
                  <AlignLeft className="w-3.5 h-3.5 text-slate-400" />
                  <span>{isVI ? 'Mô tả không gian (tùy chọn)' : 'Description (optional)'}</span>
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={isVI ? "Mô tả số tầng, khu vực sinh hoạt..." : "Describe floors, living areas..."}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-sm font-medium text-slate-900 transition outline-none resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                {onNavigateToFullSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateToFullSettings();
                    }}
                    className="inline-flex items-center space-x-1.5 text-xs font-bold text-blue-600 hover:text-blue-800 transition cursor-pointer"
                  >
                    <span>{isVI ? 'Quản lý thành viên & Away Mode' : 'Manage members & Away Mode'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}

                <div className="flex items-center space-x-2 ml-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 transition cursor-pointer"
                  >
                    {isVI ? 'Hủy' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{isVI ? 'Đang lưu...' : 'Saving...'}</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>{isVI ? 'Lưu thay đổi' : 'Save changes'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          ) : isConfirmingLeave ? (
            /* Confirm Leave House View */
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600 mx-auto shadow-sm shadow-red-500/10">
                <LogOut className="w-7 h-7" />
              </div>
              <div className="text-center">
                <h4 className="text-base font-extrabold text-slate-900">{isVI ? 'Xác nhận rời khỏi ngôi nhà' : 'Confirm Leaving Home'}</h4>
                <p className="text-xs text-slate-500 mt-1">
                  {isVI ? 'Bạn có chắc chắn muốn rời khỏi ngôi nhà' : 'Are you sure you want to leave'} <span className="font-bold text-slate-700">"{selectedHouse.house.houseName}"</span>?
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-start space-x-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed">
                  <p className="font-bold text-red-950 mb-0.5">{isVI ? 'Lưu ý khi rời nhà:' : 'Important notice:'}</p>
                  {isVI ? 'Bạn sẽ mất toàn bộ quyền truy cập vào thông tin ngôi nhà, thiết bị và cảnh báo an ninh. Bạn sẽ cần được chủ nhà gửi lại lời mời mới để có thể tham gia lại.' : 'You will lose all access to this home, its devices, and security alerts. You will need a new invitation from the owner to rejoin.'}
                </div>
              </div>

              <div className="pt-2 flex items-center space-x-3">
                <button
                  type="button"
                  disabled={isLeaving}
                  onClick={() => setIsConfirmingLeave(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer disabled:opacity-50"
                >
                  {isVI ? 'Hủy bỏ' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={isLeaving}
                  onClick={handleLeaveHouse}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs shadow-lg shadow-red-600/25 flex items-center justify-center space-x-1.5 transition cursor-pointer disabled:opacity-60"
                >
                  {isLeaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isVI ? 'Đang rời nhà...' : 'Leaving...'}</span>
                    </>
                  ) : (
                    <>
                      <LogOut className="w-4 h-4" />
                      <span>{isVI ? 'Xác nhận rời' : 'Confirm leave'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            /* MEMBER View: Read-only */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs">
                <div>
                  <span className="text-slate-400 font-bold block mb-0.5">Tên ngôi nhà:</span>
                  <span className="text-sm font-extrabold text-slate-900">{selectedHouse.house.houseName}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block mb-0.5">Địa chỉ:</span>
                  <span className="font-medium text-slate-700">{selectedHouse.house.address || 'Chưa cập nhật'}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block mb-0.5">Mô tả:</span>
                  <span className="font-medium text-slate-700">{selectedHouse.house.description || 'Không có mô tả'}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block mb-0.5">Tên hiển thị của bạn:</span>
                  <span className="font-bold text-blue-700">{selectedHouse.membership.displayName}</span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsConfirmingLeave(true)}
                  disabled={isLeaving}
                  className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isVI ? 'Rời khỏi nhà' : 'Leave home'}</span>
                </button>

                <div className="flex items-center space-x-2">
                  {onNavigateToFullSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateToFullSettings();
                      }}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
                    >
                      <span>{isVI ? 'Xem chi tiết' : 'View details'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 text-xs font-bold transition cursor-pointer"
                  >
                    {isVI ? 'Đóng' : 'Close'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
