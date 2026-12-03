import React from 'react';
import { CheckCircle2, Clock, History, RotateCcw, X } from 'lucide-react';
import { Language } from '../../../types';
import { VersionListSkeleton } from '../../../components/ui/SkeletonShimmer';
import { BlueprintVersionView, parseBlueprintDocument } from '../../../services/mapBlueprintApi';

interface Map2DVersionHistoryModalProps {
  lang?: Language;
  open: boolean;
  loading: boolean;
  versions: BlueprintVersionView[];
  busyId: number | null;
  onClose: () => void;
  onLoadIntoEditor: (version: BlueprintVersionView) => void;
  onRestoreAndApply: (version: BlueprintVersionView) => void;
}

export const Map2DVersionHistoryModal: React.FC<Map2DVersionHistoryModalProps> = ({
  lang = 'vi',
  open,
  loading,
  versions,
  busyId,
  onClose,
  onLoadIntoEditor,
  onRestoreAndApply,
}) => {
  if (!open) return null;
  const vi = lang === 'vi';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {vi ? 'Lịch sử phiên bản bản đồ 2D' : '2D Floorplan Version History'}
              </h3>
              <p className="text-xs text-slate-500">
                {vi
                  ? 'Quay lại hoặc áp dụng bất kỳ bản nháp / bản đồ 2D nào đã lưu trên hệ thống.'
                  : 'Revert to or apply any saved 2D floorplan version.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
          {loading ? (
            <VersionListSkeleton rows={4} ariaLabel={vi ? 'Đang tải lịch sử phiên bản...' : 'Loading version history...'} />
          ) : versions.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              {vi ? 'Chưa có phiên bản nào được lưu cho bản đồ SLAM này.' : 'No saved versions found for this SLAM map.'}
            </div>
          ) : (
            versions.map((ver) => {
              const doc = parseBlueprintDocument(ver.blueprintJson);
              const stats = doc
                ? `${doc.rooms.length} ${vi ? 'phòng' : 'rooms'} · ${doc.walls.length} ${vi ? 'tường' : 'walls'} · ${doc.doors.length} ${vi ? 'cửa' : 'doors'} · ${doc.symbols.length} ${vi ? 'nội thất' : 'furniture'}`
                : 'JSON';
              const formattedDate = new Date(ver.createdAt).toLocaleString(vi ? 'vi-VN' : 'en-US');

              return (
                <div
                  key={ver.versionId}
                  className={`p-3.5 rounded-xl border transition ${
                    ver.currentApplied
                      ? 'border-sky-300 bg-sky-50/50'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">
                          {vi ? 'Phiên bản' : 'Version'} #{ver.versionNo}
                        </span>
                        {ver.currentApplied ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" />
                            {vi ? 'Đang áp dụng' : 'Active'}
                          </span>
                        ) : ver.status === 'DRAFT' ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                            {vi ? 'Bản nháp' : 'Draft'}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                            {vi ? 'Đã áp dụng trước đó' : 'Archived'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-slate-700 mt-1 truncate">
                        {ver.title || (vi ? 'Bản vẽ 2D thủ công' : 'Manual 2D Floorplan')}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formattedDate}
                        </span>
                        <span>•</span>
                        <span>{stats}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoadIntoEditor(ver)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        {vi ? 'Nạp vào trình sửa' : 'Load into editor'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ver.versionId}
                        onClick={() => onRestoreAndApply(ver)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {busyId === ver.versionId
                          ? (vi ? 'Đang khôi phục...' : 'Restoring...')
                          : (vi ? 'Khôi phục & Áp dụng' : 'Restore & Apply')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
