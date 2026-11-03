import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle, AlertCircle, Cpu, X, WifiOff, Clock } from 'lucide-react';
import { configurationSyncApi } from '../../../services/configurationSyncApi';
import { ConfigurationTracker, SyncView } from '../configurationTracker';

const STATUS_CONFIG: Record<string, { text: string; badgeClass: string; dotClass: string }> = {
  APPLIED: {
    text: 'Đã đồng bộ (APPLIED)',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500'
  },
  PENDING_SYNC: {
    text: 'Chờ đồng bộ cấu hình (PENDING_SYNC)',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500 animate-pulse'
  },
  ROBOT_OFFLINE: {
    text: 'Robot ngoại tuyến (ROBOT_OFFLINE)',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-300',
    dotClass: 'bg-slate-400'
  },
  DEFERRED: {
    text: 'Tạm hoãn do Robot bận (DEFERRED)',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500'
  },
  SYNCING: {
    text: 'Đang áp dụng cấu hình… (SYNCING)',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200 animate-pulse',
    dotClass: 'bg-sky-500 animate-ping'
  },
  SYNC_FAILED: {
    text: 'Đồng bộ thất bại (SYNC_FAILED)',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500'
  },
  MAP_MISMATCH: {
    text: 'Bản đồ không khớp (MAP_MISMATCH)',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500'
  }
};

const ERROR_TRANSLATIONS: Record<string, string> = {
  WAYPOINT_INVALID: 'Tọa độ điểm không hợp lệ (rơi vào vùng có vật cản hoặc ngoài phạm vi bản đồ)',
  ZONE_INVALID: 'Khu vực không hợp lệ (hình đa giác bị lỗi hoặc không lồi)',
  MAP_MISMATCH: 'Bản đồ trên Robot khác với bản đồ lưu trên Backend',
  VERSION_CONFLICT: 'Xung đột phiên bản cấu hình giữa Robot và Backend',
  CONFIG_INVALID: 'Dữ liệu cấu hình không hợp lệ',
  SCHEMA_UNSUPPORTED: 'Phiên bản schema cấu hình không được Robot hỗ trợ',
  LOCAL_STORAGE_ERROR: 'Lỗi ghi cấu hình vào bộ nhớ cục bộ trên Robot',
  APPLY_FAILED: 'Robot áp dụng cấu hình thất bại',
  ROBOT_CONFIGURATION_NOT_APPLIED: 'Robot chưa áp dụng cấu hình bản đồ mới nhất. Vui lòng nhấn "Sync Now"'
};

export function ConfigurationSyncDetails({ view, owner, sync, refresh, onClose }: {
  view: SyncView;
  owner: boolean;
  sync: () => void;
  refresh: () => void;
  onClose?: () => void;
}) {
  const s = view.status;
  const statusMeta = s
    ? (STATUS_CONFIG[s.status] || { text: s.status, badgeClass: 'bg-slate-100 text-slate-700 border-slate-200', dotClass: 'bg-slate-400' })
    : null;

  return (
    <section aria-label="Robot Configuration" className="bg-white rounded-2xl p-4 text-xs shadow-xl border border-slate-200 w-[360px] sm:w-[400px]">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-sky-50 text-sky-600 rounded-lg">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900 text-sm leading-tight">Đồng bộ Robot</h4>
            <p className="text-[10px] text-slate-400">Đồng bộ Zone & Endpoint với Robot</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
            title="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="space-y-3">
        {/* Status Badge */}
        <div className="flex items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
          <span className="text-slate-500 font-medium text-[11px]">Trạng thái:</span>
          <span
            role="status"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
              view.submitting ? 'bg-sky-50 text-sky-700 border-sky-200 animate-pulse' : (statusMeta?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200')
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta?.dotClass || 'bg-slate-400'}`} />
            {view.submitting ? 'Đang gửi yêu cầu Sync…' : statusMeta?.text || 'Chưa xác định'}
          </span>
        </div>

        {/* Map & Version Info */}
        {s && (
          <div className="space-y-2 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Bản đồ:</span>
              <b className="text-slate-800 font-semibold">{s.mapName}</b>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Phiên bản:</span>
              <span className="text-slate-700 font-mono font-medium">
                Backend: {s.desiredVersion} · Robot: {s.appliedVersion ?? 'Chưa áp dụng'}
              </span>
            </div>
            {!s.robotOnline && (
              <div className="flex items-start gap-1.5 text-amber-700 bg-amber-50 border border-amber-200/80 p-2 rounded-lg text-[10px] mt-1">
                <WifiOff className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>⚠️ Robot offline · yêu cầu đồng bộ sẽ tự áp dụng khi robot kết nối lại.</span>
              </div>
            )}
          </div>
        )}

        {/* Request details if available */}
        {s?.requestId && (
          <div className="text-[10px] text-slate-500 bg-slate-50/50 p-2 rounded-lg border border-slate-100 space-y-1">
            <p className="truncate">Yêu cầu: <span className="font-mono text-slate-700">{s.requestId}</span></p>
            <div className="flex items-center justify-between">
              <span>Trạng thái: <b className="text-slate-700">{s.requestStatus}</b></span>
              <span>Lần áp dụng gần nhất: {s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString('vi-VN') : 'Chưa có'}</span>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {s?.lastSyncError && (
          <div role="alert" className="flex items-start gap-1.5 text-rose-700 bg-rose-50 border border-rose-200 p-2 rounded-lg text-[11px] font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Lỗi đồng bộ:</p>
              <p>{ERROR_TRANSLATIONS[s.lastSyncError] ? `${ERROR_TRANSLATIONS[s.lastSyncError]} (${s.lastSyncError})` : s.lastSyncError}</p>
            </div>
          </div>
        )}
        {view.error && (
          <p role="alert" className="text-rose-700 bg-rose-50 border border-rose-200 p-2 rounded-lg text-[11px] font-medium">
            {view.error}
          </p>
        )}

        {/* Note */}
        <p className="text-[10px] text-slate-400 italic leading-relaxed">
          LƯU Ý: Thao tác Lưu chỉ cập nhật cơ sở dữ liệu. Nhấn Sync Now để nạp vào bộ nhớ Robot khi rảnh; không thay thế bản đồ Nav2 hoặc START pose.
        </p>

        {/* Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={refresh}
            disabled={view.submitting}
            className="flex items-center gap-1.5 text-slate-500 hover:text-slate-800 text-xs font-semibold px-2 py-1.5 rounded-lg hover:bg-slate-100 transition disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${view.submitting ? 'animate-spin' : ''}`} />
            Làm mới
          </button>

          {owner && (
            <button
              type="button"
              onClick={sync}
              disabled={!s || view.submitting || !!s.pendingRequestId}
              className="px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white font-bold text-xs shadow-sm hover:shadow transition disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
            >
              {view.submitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Đang gửi…
                </>
              ) : (
                'Sync Now'
              )}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export function ConfigurationSyncPanel({ houseId, robotId, owner, revision }: {
  houseId: number; robotId: number; owner: boolean; revision: string;
}) {
  const [view, setView] = useState<SyncView>({ status: null, error: null, submitting: false });
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const tracker = useRef<ConfigurationTracker | null>(null);

  useEffect(() => {
    setView({ status: null, error: null, submitting: false });
    const current = new ConfigurationTracker(houseId, robotId, configurationSyncApi, setView);
    tracker.current = current;
    return () => {
      current.close();
      if (tracker.current === current) tracker.current = null;
    };
  }, [houseId, robotId]);

  useEffect(() => {
    void tracker.current?.refresh();
  }, [houseId, robotId, revision]);

  // Handle outside click to close popover
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen]);

  const s = view.status;
  const statusMeta = s ? STATUS_CONFIG[s.status] : null;
  const isPending = s?.status === 'PENDING_SYNC';
  const isSyncing = view.submitting || s?.status === 'SYNCING';

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Compact Header Pill Button */}
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition shadow-2xs cursor-pointer ${
          isOpen
            ? 'bg-sky-50 border-sky-300 text-sky-800 ring-2 ring-sky-200'
            : isPending
            ? 'bg-amber-50/90 border-amber-300 text-amber-800 hover:bg-amber-100'
            : isSyncing
            ? 'bg-sky-50 border-sky-200 text-sky-700 animate-pulse'
            : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
        }`}
        title="Đồng bộ cấu hình với Robot"
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${statusMeta?.dotClass || (s?.robotOnline ? 'bg-emerald-500' : 'bg-slate-400')}`} />
        <span className="flex items-center gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-sky-600' : 'text-slate-500'}`} />
          <span>Đồng bộ Robot</span>
        </span>
        {isPending && (
          <span className="text-[10px] font-bold bg-amber-200/80 text-amber-900 px-1.5 py-0.2 rounded-md">
            Chờ Sync
          </span>
        )}
      </button>

      {/* Floating Popover Dropdown */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 z-50 animate-in fade-in zoom-in-95 duration-150">
          <ConfigurationSyncDetails
            view={view}
            owner={owner}
            sync={() => { void tracker.current?.sync(); }}
            refresh={() => { void tracker.current?.refresh(); }}
            onClose={() => setIsOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
