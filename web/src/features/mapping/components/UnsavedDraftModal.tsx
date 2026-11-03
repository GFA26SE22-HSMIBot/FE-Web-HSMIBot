import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface UnsavedDraftModalProps {
  isOpen: boolean;
  targetType: 'zone' | 'endpoint';
  onClose: () => void;
  onConfirmDiscard: () => void;
}

export const UnsavedDraftModal: React.FC<UnsavedDraftModalProps> = ({
  isOpen,
  targetType,
  onClose,
  onConfirmDiscard
}) => {
  if (!isOpen) return null;

  const isZone = targetType === 'zone';
  const title = isZone ? 'Xác nhận thay đổi Khu vực' : 'Xác nhận thay đổi Điểm điều hướng';
  const description = isZone
    ? 'Bạn đang có thông tin Khu vực (Zone) đã chỉnh sửa nhưng chưa lưu. Bạn có muốn hủy bỏ các thay đổi này để chuyển sang tạo Điểm đến không?'
    : 'Bạn đang có thông tin Điểm đến (Endpoint) đã chỉnh sửa nhưng chưa lưu. Bạn có muốn hủy bỏ các thay đổi này để chuyển sang tạo Khu vực không?';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-slate-900 text-sm">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 text-xs text-slate-600 space-y-3 leading-relaxed">
          <p className="font-medium text-slate-800">{description}</p>
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] space-y-1">
            <p className="font-semibold">⚠️ Lưu ý:</p>
            <p>
              Nếu chọn <strong>"Hủy bỏ & Tiếp tục"</strong>, bản vẽ nháp hiện tại trên bản đồ sẽ bị xóa bỏ hoàn toàn.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 p-4 bg-slate-50 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            Quay lại lưu {isZone ? 'vùng' : 'điểm'}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirmDiscard();
              onClose();
            }}
            className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:bg-rose-800 rounded-xl transition shadow-xs cursor-pointer"
          >
            Hủy bỏ & Tiếp tục
          </button>
        </div>
      </div>
    </div>
  );
};
