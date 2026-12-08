import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle, AlertCircle, Cpu, X, WifiOff, Clock } from 'lucide-react';
import { configurationSyncApi } from '../../../services/configurationSyncApi';
import { ConfigurationTracker, SyncView } from '../configurationTracker';
import { useAppTranslation } from '../../../i18n';
import { formatDateTime } from '../../../utils/dateTime';

const getStatusConfig = (isVI: boolean): Record<string, { text: string; badgeClass: string; dotClass: string }> => ({
  APPLIED: {
    text: isVI ? 'Đã đồng bộ' : 'Applied (APPLIED)',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500'
  },
  PENDING_SYNC: {
    text: isVI ? 'Chờ cập nhật cho robot' : 'Pending Sync (PENDING_SYNC)',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500 animate-pulse'
  },
  ROBOT_OFFLINE: {
    text: isVI ? 'Robot ngoại tuyến' : 'Robot Offline (ROBOT_OFFLINE)',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-300',
    dotClass: 'bg-slate-400'
  },
  DEFERRED: {
    text: isVI ? 'Tạm hoãn do robot bận' : 'Deferred (Robot Busy)',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500'
  },
  SYNCING: {
    text: isVI ? 'Đang gửi cập nhật…' : 'Syncing configuration…',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200 animate-pulse',
    dotClass: 'bg-sky-500 animate-ping'
  },
  SYNC_FAILED: {
    text: isVI ? 'Cập nhật thất bại' : 'Sync Failed (SYNC_FAILED)',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500'
  },
  MAP_MISMATCH: {
    text: isVI ? 'Bản đồ không khớp' : 'Map Mismatch (MAP_MISMATCH)',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500'
  }
});

const REQUEST_STATUS_VI: Record<string, string> = {
  PENDING: 'Đang chờ',
  SENT: 'Đã gửi',
  ACCEPTED: 'Robot đã nhận',
  APPLIED: 'Đã áp dụng',
  DEFERRED: 'Tạm hoãn',
  FAILED: 'Thất bại',
  REJECTED: 'Đã từ chối',
  TIMEOUT: 'Quá thời gian',
  EXPIRED: 'Hết hạn',
};

const getErrorTranslations = (isVI: boolean): Record<string, string> => ({
  WAYPOINT_INVALID: isVI ? 'Tọa độ điểm đến không hợp lệ (trùng vật cản hoặc ngoài bản đồ)' : 'Invalid waypoint (obstacle zone or out of map bounds)',
  ZONE_INVALID: isVI ? 'Khu vực được vẽ không hợp lệ' : 'Invalid zone polygon structure',
  MAP_MISMATCH: isVI ? 'Bản đồ trên robot khác với bản đồ chính của ngôi nhà' : 'Map on Robot does not match Backend active map',
  VERSION_CONFLICT: isVI ? 'Phiên bản cài đặt giữa robot và hệ thống không khớp' : 'Version conflict between Robot and Backend',
  CONFIG_INVALID: isVI ? 'Dữ liệu cài đặt không hợp lệ' : 'Invalid configuration payload',
  SCHEMA_UNSUPPORTED: isVI ? 'Định dạng cài đặt chưa được robot hỗ trợ' : 'Configuration schema not supported by Robot',
  LOCAL_STORAGE_ERROR: isVI ? 'Lỗi lưu cài đặt trên robot' : 'Error storing configuration on Robot flash',
  APPLY_FAILED: isVI ? 'Robot áp dụng cài đặt thất bại' : 'Robot failed to apply configuration',
  ROBOT_CONFIGURATION_NOT_APPLIED: isVI ? 'Robot chưa nhận cài đặt bản đồ mới nhất. Vui lòng bấm "Cập nhật cho robot"' : 'Robot has not applied latest map configuration. Please click "Sync Now"'
});

export function ConfigurationSyncDetails({ view, owner, sync, refresh, onClose }: {
  view: SyncView;
  owner: boolean;
  sync: () => void;
  refresh: () => void;
  onClose?: () => void;
}) {
  const { isVI } = useAppTranslation();
  const statusConfig = getStatusConfig(isVI);
  const errorTranslations = getErrorTranslations(isVI);
  const s = view.status;
  const statusMeta = s
    ? (statusConfig[s.status] || { text: s.status, badgeClass: 'bg-slate-100 text-slate-700 border-slate-200', dotClass: 'bg-slate-400' })
    : null;

  return (
    <section aria-label="Robot Configuration" className="bg-white rounded-2xl p-4 text-xs shadow-xl border border-slate-200 w-[360px] sm:w-[400px]">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-sky-50 text-sky-600 rounded-lg">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900 text-sm leading-tight">{isVI ? 'Cập nhật cho robot' : 'Robot Sync'}</h4>
            <p className="text-[10px] text-slate-400">{isVI ? 'Cập nhật khu vực & điểm đến cho robot' : 'Sync Zones & Endpoints with Robot'}</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
            title={isVI ? "Đóng" : "Close"}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="space-y-3">
        {/* Status Badge */}
        <div className="flex items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
          <span className="text-slate-500 font-medium text-[11px]">{isVI ? 'Trạng thái:' : 'Status:'}</span>
          <span
            role="status"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
              view.submitting ? 'bg-sky-50 text-sky-700 border-sky-200 animate-pulse' : (statusMeta?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200')
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta?.dotClass || 'bg-slate-400'}`} />
            {view.submitting ? (isVI ? 'Đang gửi cập nhật…' : 'Sending sync request…') : statusMeta?.text || (isVI ? 'Chưa xác định' : 'Unknown')}
          </span>
        </div>

        {/* Map & Version Info */}
        {s && (
          <div className="space-y-2 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">{isVI ? 'Bản đồ:' : 'Map:'}</span>
              <b className="text-slate-800 font-semibold">{s.mapName}</b>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">{isVI ? 'Phiên bản:' : 'Version:'}</span>
              <span className="text-slate-700 font-mono font-medium">
                {isVI ? `Hệ thống: ${s.desiredVersion}` : `Backend: ${s.desiredVersion}`} · Robot: {s.appliedVersion ?? (isVI ? 'Chưa áp dụng' : 'Not applied')}
              </span>
            </div>
            {!s.robotOnline && (
              <div className="flex items-start gap-1.5 text-amber-700 bg-amber-50 border border-amber-200/80 p-2 rounded-lg text-[10px] mt-1">
                <WifiOff className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{isVI ? '⚠️ Robot đang ngoại tuyến · cấu hình mới sẽ tự cập nhật khi robot kết nối lại.' : '⚠️ Robot offline · sync request will be applied when robot reconnects.'}</span>
              </div>
            )}
          </div>
        )}

        {/* Request details if available */}
        {s?.requestId && (
          <div className="text-[10px] text-slate-500 bg-slate-50/50 p-2 rounded-lg border border-slate-100 space-y-1">
            <p className="truncate">{isVI ? 'Mã yêu cầu:' : 'Request:'} <span className="font-mono text-slate-700">{s.requestId}</span></p>
            <div className="flex items-center justify-between">
              <span>{isVI ? 'Trạng thái:' : 'Status:'} <b className="text-slate-700">{isVI ? (REQUEST_STATUS_VI[s.requestStatus ?? ''] ?? 'Đang xử lý') : s.requestStatus}</b></span>
              <span>{isVI ? 'Lần áp dụng gần nhất:' : 'Last applied:'} {s.lastSyncAt ? formatDateTime(s.lastSyncAt, isVI) : (isVI ? 'Chưa có' : 'None')}</span>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {s?.lastSyncError && (
          <div role="alert" className="flex items-start gap-1.5 text-rose-700 bg-rose-50 border border-rose-200 p-2 rounded-lg text-[11px] font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">{isVI ? 'Lỗi cập nhật:' : 'Sync Error:'}</p>
              <p>{isVI ? (errorTranslations[s.lastSyncError] ?? 'Không thể cập nhật cài đặt cho robot. Vui lòng thử lại.') : (errorTranslations[s.lastSyncError] ? `${errorTranslations[s.lastSyncError]} (${s.lastSyncError})` : s.lastSyncError)}</p>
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
          {isVI ? 'Lưu ý: Bấm Lưu chỉ lưu trên hệ thống. Bấm "Cập nhật cho robot" khi robot đang rảnh để gửi các khu vực và điểm đến mới; thao tác này không đổi bản đồ chính hay điểm xuất phát.' : 'NOTE: Save updates database only. Press Sync Now to push into Robot memory when idle; does not replace Nav2 map or START pose.'}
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
            {isVI ? 'Làm mới' : 'Refresh'}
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
                  {isVI ? 'Đang gửi…' : 'Sending…'}
                </>
              ) : (
                isVI ? 'Cập nhật cho robot' : 'Sync Now'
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
  const { isVI } = useAppTranslation();
  const statusConfig = getStatusConfig(isVI);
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
  const statusMeta = s ? statusConfig[s.status] : null;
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
        title={isVI ? "Cập nhật khu vực & điểm đến cho robot" : "Sync configuration with Robot"}
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${statusMeta?.dotClass || (s?.robotOnline ? 'bg-emerald-500' : 'bg-slate-400')}`} />
        <span className="flex items-center gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-sky-600' : 'text-slate-500'}`} />
          <span>{isVI ? 'Cập nhật robot' : 'Sync Robot'}</span>
        </span>
        {isPending && (
          <span className="text-[10px] font-bold bg-amber-200/80 text-amber-900 px-1.5 py-0.2 rounded-md">
            {isVI ? 'Chờ cập nhật' : 'Pending'}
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
