import React, { useEffect, useState } from 'react';
import { Loader2, UserPlus, Ban } from 'lucide-react';
import { FaceVisitorView, liveRecognitionApi } from '../../../services/liveRecognitionApi';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';

/** Owner-only visitor enroll / revoke for live recognition gallery. */
export const VisitorPanel: React.FC<{
  houseId: number | null;
  isOwner: boolean;
  vi?: boolean;
}> = ({ houseId, isOwner, vi }) => {
  const [visitors, setVisitors] = useState<FaceVisitorView[]>([]);
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reload = () => {
    if (!houseId) return;
    liveRecognitionApi.listVisitors(houseId)
      .then(setVisitors)
      .catch(err => setError(err.message || 'Failed'));
  };

  useEffect(() => {
    if (!houseId) {
      setVisitors([]);
      return;
    }
    reload();
    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<RealtimeEvent>).detail;
      if (!detail || detail.houseId !== houseId) return;
      if (detail.eventType === 'visitor.registered' || detail.eventType === 'visitor.revoked') reload();
    };
    window.addEventListener(REALTIME_EVENT, onEvent);
    return () => window.removeEventListener(REALTIME_EVENT, onEvent);
  }, [houseId]);

  if (!houseId) return null;

  const register = async () => {
    if (!isOwner || !file || !name.trim()) return;
    setBusy(true);
    setError('');
    try {
      await liveRecognitionApi.registerVisitor(houseId, name.trim(), file);
      setName('');
      setFile(null);
      reload();
    } catch (err: any) {
      setError(err?.message || 'Register failed');
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: number) => {
    if (!isOwner) return;
    setBusy(true);
    setError('');
    try {
      await liveRecognitionApi.revokeVisitor(houseId, id);
      reload();
    } catch (err: any) {
      setError(err?.message || 'Revoke failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <h2 className="text-sm font-black text-slate-800">
        {vi ? 'Visitor (nhận diện live)' : 'Visitors (live recognition)'}
      </h2>
      <p className="text-xs text-slate-500">
        {vi
          ? 'Visitor còn hiệu lực sẽ hiện nhãn VISITOR trên camera. Hủy đăng ký thì lần sau không còn là Visitor.'
          : 'Active visitors show as VISITOR on the live camera. After revoke, the next match will not be Visitor.'}
      </p>
      {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
      {isOwner && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex-1 text-xs font-semibold text-slate-600">
            {vi ? 'Tên' : 'Name'}
            <input
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              value={name}
              onChange={e => setName(e.target.value)}
              maxLength={120}
            />
          </label>
          <label className="flex-1 text-xs font-semibold text-slate-600">
            {vi ? 'Ảnh khuôn mặt' : 'Face photo'}
            <input
              type="file"
              accept="image/jpeg,image/png"
              className="mt-1 block w-full text-xs"
              onChange={e => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <button
            type="button"
            disabled={busy || !file || !name.trim()}
            onClick={() => void register()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
            {vi ? 'Đăng ký' : 'Register'}
          </button>
        </div>
      )}
      <ul className="divide-y divide-slate-100">
        {visitors.length === 0 && (
          <li className="py-3 text-xs text-slate-400">{vi ? 'Chưa có visitor.' : 'No visitors yet.'}</li>
        )}
        {visitors.map(v => (
          <li key={v.faceVisitorId} className="flex items-center justify-between gap-3 py-2.5">
            <div>
              <div className="text-sm font-bold text-slate-800">{v.displayName}</div>
              <div className="text-[11px] font-mono text-slate-500">{v.status}</div>
            </div>
            {isOwner && v.status === 'ACTIVE' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void revoke(v.faceVisitorId)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Ban className="h-3 w-3" />
                {vi ? 'Hủy' : 'Revoke'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
