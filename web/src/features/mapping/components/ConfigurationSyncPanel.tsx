import React, { useEffect, useRef, useState } from 'react';
import { configurationSyncApi } from '../../../services/configurationSyncApi';
import { ConfigurationTracker, SyncView } from '../configurationTracker';

const STATUS_CONFIG: Record<string, { text: string; className: string }> = {
  APPLIED: { text: 'Đã đồng bộ (APPLIED)', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PENDING_SYNC: { text: 'Chờ đồng bộ cấu hình (PENDING_SYNC)', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  ROBOT_OFFLINE: { text: 'Robot ngoại tuyến (ROBOT_OFFLINE)', className: 'bg-slate-100 text-slate-600 border-slate-300' },
  DEFERRED: { text: 'Tạm hoãn do Robot bận (DEFERRED)', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  SYNCING: { text: 'Đang áp dụng cấu hình… (SYNCING)', className: 'bg-sky-50 text-sky-700 border-sky-200 animate-pulse' },
  SYNC_FAILED: { text: 'Đồng bộ thất bại (SYNC_FAILED)', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  MAP_MISMATCH: { text: 'Bản đồ không khớp (MAP_MISMATCH)', className: 'bg-rose-50 text-rose-700 border-rose-200' }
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

export function ConfigurationSyncDetails({ view, owner, sync, refresh }: {
  view: SyncView; owner: boolean; sync: () => void; refresh: () => void;
}) {
  const s = view.status;
  const statusMeta = s ? (STATUS_CONFIG[s.status] || { text: s.status, className: 'bg-slate-100 text-slate-700 border-slate-200' }) : null;

  return (
    <section aria-label="Robot Configuration" className="bg-white border-b border-slate-200 px-6 py-2.5 text-xs shrink-0 shadow-2xs">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <strong className="text-slate-800 font-semibold">Đồng bộ Robot</strong>
        {s && (
          <>
            <span className="text-slate-600">Bản đồ: <b className="text-slate-800">{s.mapName}</b></span>
            <span className="text-slate-600">
              Backend: {s.desiredVersion} · Robot: {s.appliedVersion ?? 'Chưa áp dụng'}
            </span>
            <span
              role="status"
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                view.submitting ? 'bg-sky-50 text-sky-700 border-sky-200 animate-pulse' : statusMeta?.className
              }`}
            >
              {view.submitting ? 'Đang gửi yêu cầu Sync…' : statusMeta?.text}
            </span>
            {!s.robotOnline && (
              <span className="text-amber-700">⚠️ Robot offline · yêu cầu đồng bộ sẽ tự áp dụng khi robot kết nối lại.</span>
            )}
          </>
        )}
        <button
          type="button"
          onClick={refresh}
          disabled={view.submitting}
          className="ml-auto text-slate-500 hover:text-slate-700 underline transition disabled:opacity-50"
        >
          Làm mới
        </button>
        {owner && (
          <button
            type="button"
            onClick={sync}
            disabled={!s || view.submitting || !!s.pendingRequestId}
            className="px-3 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-medium shadow-xs transition disabled:opacity-50"
          >
            {view.submitting ? 'Đang gửi…' : 'Sync Now'}
          </button>
        )}
      </div>
      {s?.requestId && (
        <p className="mt-1 text-slate-500 break-all text-[11px]">
          Yêu cầu: <span className="font-mono">{s.requestId}</span> · Trạng thái: {s.requestStatus} · Lần áp dụng gần nhất:{' '}
          {s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString() : 'Chưa có'}
        </p>
      )}
      {s?.lastSyncError && (
        <p role="alert" className="mt-1 text-rose-700 font-medium text-[11px]">
          Lỗi đồng bộ: {ERROR_TRANSLATIONS[s.lastSyncError] ? `${ERROR_TRANSLATIONS[s.lastSyncError]} (${s.lastSyncError})` : s.lastSyncError}
        </p>
      )}
      {view.error && <p role="alert" className="mt-1 text-rose-700 font-medium text-[11px]">{view.error}</p>}
      <p className="mt-1 text-[11px] text-slate-400">
        LƯU Ý: Thao tác Lưu chỉ cập nhật cơ sở dữ liệu. Nhấn Sync Now để nạp vào bộ nhớ Robot khi rảnh; không thay thế bản đồ Nav2 hoặc START pose.
      </p>
    </section>
  );
}

export function ConfigurationSyncPanel({ houseId, robotId, owner, revision }: {
  houseId: number; robotId: number; owner: boolean; revision: string;
}) {
  const [view, setView] = useState<SyncView>({ status: null, error: null, submitting: false });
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

  return (
    <ConfigurationSyncDetails
      view={view}
      owner={owner}
      sync={() => { void tracker.current?.sync(); }}
      refresh={() => { void tracker.current?.refresh(); }}
    />
  );
}
