import React, { useState } from 'react';
import { 
  AlertTriangle, 
  Trash2, 
  X, 
  Loader2, 
  MapPin, 
  ShieldAlert 
} from 'lucide-react';
import { EndpointView } from '../../../services/mappingApi';

interface DeleteEndpointModalProps {
  isOpen: boolean;
  endpoint: EndpointView | null;
  houseName?: string;
  onClose: () => void;
  onConfirmDelete: (endpointId: number) => Promise<void>;
}

export const DeleteEndpointModal: React.FC<DeleteEndpointModalProps> = ({
  isOpen,
  endpoint,
  houseName = 'House A',
  onClose,
  onConfirmDelete
}) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || !endpoint) return null;

  const handleDelete = async () => {
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      await onConfirmDelete(endpoint.endpointId);
      onClose();
    } catch (err: any) {
      console.error('Delete endpoint failed:', err);
      setErrorMsg(err.message || 'Không thể xóa điểm khỏi cơ sở dữ liệu. Vui lòng kiểm tra lại kết nối Backend.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 pb-4 border-b border-slate-100 flex items-start justify-between bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 border border-red-200 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Xác Nhận Xóa Điểm Đến</h3>
              <p className="text-xs text-slate-500">Xóa vĩnh viễn tọa độ điểm khỏi Backend</p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            title="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-4">
          {/* Endpoint Detail Info Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase text-slate-500 font-mono">Thông tin điểm đến:</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-100 text-sky-700 border border-sky-200">
                ID: #{endpoint.endpointId}
              </span>
            </div>

            <div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-sky-600 shrink-0" />
                <span>{endpoint.name}</span>
              </div>
              <div className="text-xs font-mono text-slate-500 mt-0.5 flex items-center gap-1">
                <span>Mã định danh:</span>
                <span className="font-bold text-slate-700 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                  {endpoint.endpointKey}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-xs">
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 block font-mono">Tọa độ [map]:</span>
                <span className="font-bold text-slate-800 text-xs font-mono">
                  [{endpoint.x.toFixed(2)}m, {endpoint.y.toFixed(2)}m]
                </span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 block font-mono">Góc quay (Yaw):</span>
                <span className="font-bold text-slate-800 text-xs font-mono">{endpoint.yaw.toFixed(2)} rad</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-slate-200 col-span-2">
                <span className="text-[10px] text-slate-400 block font-mono">Ngôi nhà:</span>
                <span className="font-bold text-slate-800 text-xs truncate block">{houseName}</span>
              </div>
            </div>
          </div>

          {/* Warning Banner */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold block text-amber-900">Cảnh báo hệ thống:</span>
              <p className="text-[11px] leading-relaxed text-amber-800">
                Điểm đến này sẽ bị xóa khỏi cơ sở dữ liệu Backend. Nếu điểm này nằm trong danh sách nhóm trạm tuần tra (Endpoint Group), nó cũng sẽ bị loại khỏi lộ trình của robot.
              </p>
            </div>
          </div>

          {/* Error Message if API fails */}
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2 text-xs text-red-700 animate-in fade-in">
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold block">Thao tác xóa thất bại:</span>
                <p className="text-[11px]">{errorMsg}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            Hủy Bỏ
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Đang xóa khỏi Backend...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xác Nhận Xóa Điểm Đến</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
