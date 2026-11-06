import React, { useState } from 'react';
import { X, Home, MapPin, AlignLeft, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { houseApi, HouseDetail } from '../../../services';
import { useAppTranslation } from '../../../i18n';

interface CreateHouseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreatedSuccess: (newHouse: HouseDetail) => void;
}

export const CreateHouseModal: React.FC<CreateHouseModalProps> = ({
  isOpen,
  onClose,
  onCreatedSuccess,
}) => {
  const [houseName, setHouseName] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { isVI } = useAppTranslation();

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = houseName.trim();
    if (!cleanName) {
      setErrorMsg(isVI ? 'Vui lòng nhập tên ngôi nhà.' : 'Please enter a home name.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const created = await houseApi.createHouse({
        houseName: cleanName,
        address: address.trim() || undefined,
        description: description.trim() || undefined,
      });

      // Reset form
      setHouseName('');
      setAddress('');
      setDescription('');
      onCreatedSuccess(created);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || (isVI ? 'Không thể tạo ngôi nhà. Vui lòng thử lại.' : 'Failed to create home. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-blue-50/70 to-indigo-50/50">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Home className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{isVI ? 'Thiết lập ngôi nhà của bạn' : 'Set up your home'}</h3>
              <p className="text-xs text-slate-500">{isVI ? 'Tạo không gian để bắt đầu quản lý robot và các thiết bị' : 'Create a space to manage robots and devices'}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl">
              {errorMsg}
            </div>
          )}

          {/* Tên nhà */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              {isVI ? 'Tên ngôi nhà' : 'Home name'} <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Home className="w-4 h-4" />
              </div>
              <input
                type="text"
                required
                maxLength={255}
                disabled={loading}
                value={houseName}
                onChange={(e) => setHouseName(e.target.value)}
                placeholder={isVI ? "VD: Căn hộ 1204 Masteri, Nhà riêng Q.7..." : "e.g. Apt 1204 Masteri, Private House..."}
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-slate-900 transition font-medium"
              />
            </div>
          </div>

          {/* Địa chỉ */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              {isVI ? 'Địa chỉ nhà' : 'Address'} <span className="text-slate-400 font-normal lowercase">{isVI ? '(tùy chọn)' : '(optional)'}</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <MapPin className="w-4 h-4" />
              </div>
              <input
                type="text"
                maxLength={255}
                disabled={loading}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={isVI ? "VD: Số 123 Đường Nguyễn Huệ, Phường Bến Nghé, Quận 1" : "e.g. 123 Nguyen Hue Street, District 1"}
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-slate-900 transition font-medium"
              />
            </div>
          </div>

          {/* Mô tả */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              {isVI ? 'Mô tả ngôi nhà' : 'Description'} <span className="text-slate-400 font-normal lowercase">{isVI ? '(tùy chọn)' : '(optional)'}</span>
            </label>
            <div className="relative">
              <div className="absolute top-3 left-3.5 pointer-events-none text-slate-400">
                <AlignLeft className="w-4 h-4" />
              </div>
              <textarea
                rows={3}
                maxLength={2000}
                disabled={loading}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={isVI ? "VD: Nhà 2 tầng gồm 3 phòng ngủ, có nuôi thú cưng..." : "e.g. 2-story home with 3 bedrooms, domestic pets..."}
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-slate-900 transition font-medium resize-none"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
            >
              {isVI ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={loading || !houseName.trim()}
              className="flex items-center space-x-2 px-5 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md shadow-blue-500/20 transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isVI ? 'Đang thiết lập...' : 'Setting up...'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{isVI ? 'Tạo ngôi nhà' : 'Create home'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
