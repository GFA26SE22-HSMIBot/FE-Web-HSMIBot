import React, { useEffect, useRef, useState } from 'react';
import { configurationSyncApi } from '../../../services/configurationSyncApi';
import { ConfigurationTracker, SyncView } from '../configurationTracker';

export function ConfigurationSyncDetails({ view, owner, sync, refresh }: {
  view: SyncView; owner: boolean; sync: () => void; refresh: () => void;
}) {
  const s = view.status;
  return <section aria-label="Robot Configuration" className="bg-white border-b border-slate-200 px-6 py-2 text-xs shrink-0">
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <strong>Robot Configuration</strong>
      {s && <><span>Map: {s.mapName}</span><span>Backend: {s.desiredVersion} · Robot: {s.appliedVersion ?? 'Chưa áp dụng'}</span>
        <strong role="status">{view.submitting ? 'Đang gửi yêu cầu…' : s.status}</strong>
        {!s.robotOnline && <span>Robot offline · yêu cầu thủ công được lưu để xử lý khi kết nối lại.</span>}</>}
      <button type="button" onClick={refresh} disabled={view.submitting} className="underline">Làm mới</button>
      {owner && <button type="button" onClick={sync} disabled={!s || view.submitting || !!s.pendingRequestId}
        className="px-3 py-1 rounded bg-sky-700 text-white disabled:opacity-50">{view.submitting ? 'Đang gửi…' : 'Sync Now'}</button>}
    </div>
    {s?.requestId && <p className="mt-1 text-slate-500 break-all">Request: {s.requestId} · {s.requestStatus} · Lần áp dụng gần nhất: {s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString() : 'Chưa có'}</p>}
    {s?.lastSyncError && <p role="alert" className="text-red-700">{s.lastSyncError}</p>}
    {view.error && <p role="alert" className="text-red-700">{view.error}</p>}
    <p className="mt-1 text-slate-500">SAVE chỉ lưu Backend. Sync Now áp dụng khi robot rảnh; không thay map Nav2 hoặc START.</p>
  </section>;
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
    return () => { current.close(); if (tracker.current === current) tracker.current = null; };
  }, [houseId, robotId]);
  useEffect(() => { void tracker.current?.refresh(); }, [houseId, robotId, revision]);
  return <ConfigurationSyncDetails view={view} owner={owner} sync={() => { void tracker.current?.sync(); }} refresh={() => { void tracker.current?.refresh(); }} />;
}
