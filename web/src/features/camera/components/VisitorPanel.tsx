import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, UserPlus, Ban, ScanFace, Upload, X, CheckCircle2, UserCheck } from 'lucide-react';
import { FaceVisitorView, liveRecognitionApi } from '../../../services/liveRecognitionApi';
import {
  getCachedHouseVisitors,
  invalidateCachedHouseVisitors,
  setCachedHouseVisitors,
} from '../../../services/houseDataCaches';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';
import {
  resizeEnrollmentImage,
  VISITOR_PHOTO_COUNT,
  visitorSlotHints,
} from '../../family/faceEnrollment';

type VisitorFilter = 'ALL' | 'ACTIVE' | 'PENDING' | 'REJECTED' | 'REVOKED';

function visitorStatusMeta(status: string, vi: boolean) {
  switch (status) {
    case 'ACTIVE':
      return {
        label: vi ? 'Đang hoạt động' : 'ACTIVE',
        badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        avatarClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        order: 0,
      };
    case 'PENDING':
      return {
        label: vi ? 'Đang chờ AI' : 'PENDING',
        badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200',
        avatarClass: 'bg-amber-50 text-amber-700 border border-amber-200',
        hint: vi ? 'Đang chờ dịch vụ Face AI trích xuất khuôn mặt' : 'Waiting for Face AI embedding',
        order: 1,
      };
    case 'REJECTED':
      return {
        label: vi ? 'Ảnh không đạt' : 'REJECTED',
        badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
        avatarClass: 'bg-rose-50 text-rose-700 border border-rose-200',
        hint: vi ? 'Ảnh chưa đạt chuẩn nhận diện — vui lòng hủy và đăng ký lại' : 'Photos failed quality check — please revoke and re-register',
        order: 2,
      };
    case 'REVOKED':
      return {
        label: vi ? 'Đã hủy' : 'REVOKED',
        badgeClass: 'bg-slate-100 text-slate-500 border border-slate-200',
        avatarClass: 'bg-slate-100 text-slate-400 border border-slate-200',
        order: 3,
      };
    default:
      return {
        label: status || 'UNKNOWN',
        badgeClass: 'bg-slate-100 text-slate-600 border border-slate-200',
        avatarClass: 'bg-slate-100 text-slate-500 border border-slate-200',
        order: 4,
      };
  }
}

/** Owner-only visitor enroll / revoke for live recognition gallery. */
export const VisitorPanel: React.FC<{
  houseId: number | null;
  isOwner: boolean;
  vi?: boolean;
}> = ({ houseId, isOwner, vi }) => {
  const cached = houseId ? getCachedHouseVisitors(houseId) : undefined;
  const [visitors, setVisitors] = useState<FaceVisitorView[]>(() => cached?.visitors || []);
  const [name, setName] = useState('');
  const [photos, setPhotos] = useState<(File | null)[]>(() => Array(VISITOR_PHOTO_COUNT).fill(null));
  const [photoInputKey, setPhotoInputKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState<VisitorFilter>('ALL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const hints = visitorSlotHints(Boolean(vi));

  const previews = useMemo(
    () => photos.map(file => (file ? URL.createObjectURL(file) : null)),
    [photos],
  );

  useEffect(() => {
    return () => {
      previews.forEach(url => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [previews]);

  const reload = () => {
    if (!houseId) return;
    liveRecognitionApi.listVisitors(houseId)
      .then((list) => {
        setVisitors(list);
        setCachedHouseVisitors(houseId, { visitors: list, cachedAt: Date.now() });
      })
      .catch(err => setError(err.message || (vi ? 'Không tải được danh sách khách.' : 'Failed')));
  };

  useEffect(() => {
    if (!houseId) {
      setVisitors([]);
      return;
    }
    const entry = getCachedHouseVisitors(houseId);
    if (entry) {
      setVisitors(entry.visitors);
    }
    reload();
    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<RealtimeEvent>).detail;
      if (!detail || detail.houseId !== houseId) return;
      if (detail.eventType === 'visitor.registered' || detail.eventType === 'visitor.revoked') {
        invalidateCachedHouseVisitors(houseId);
        reload();
      }
    };
    window.addEventListener(REALTIME_EVENT, onEvent);
    return () => window.removeEventListener(REALTIME_EVENT, onEvent);
  }, [houseId]);

  const activeCount = visitors.filter(v => v.status === 'ACTIVE').length;
  const pendingCount = visitors.filter(v => v.status === 'PENDING').length;
  const rejectedCount = visitors.filter(v => v.status === 'REJECTED').length;
  const revokedCount = visitors.filter(v => v.status === 'REVOKED').length;
  const filteredVisitors = useMemo(() => {
    const isVi = Boolean(vi);
    const sorted = [...visitors].sort((a, b) => {
      const orderDiff = visitorStatusMeta(a.status, isVi).order - visitorStatusMeta(b.status, isVi).order;
      if (orderDiff !== 0) return orderDiff;
      return b.faceVisitorId - a.faceVisitorId;
    });
    if (statusFilter === 'ALL') return sorted;
    return sorted.filter(v => v.status === statusFilter);
  }, [visitors, statusFilter, vi]);

  if (!houseId) return null;

  const ready = photos.every(Boolean) && name.trim().length > 0;

  const register = async () => {
    if (!isOwner || !ready) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const resized = await Promise.all(photos.map(p => resizeEnrollmentImage(p!)));
      const created = await liveRecognitionApi.registerVisitor(houseId, name.trim(), resized);
      setName('');
      setPhotos(Array(VISITOR_PHOTO_COUNT).fill(null));
      setPhotoInputKey(key => key + 1);
      if (created?.status === 'PENDING') {
        setNotice(
          vi
            ? 'Đã lưu ảnh khách thăm ở trạng thái Đang chờ AI xử lý. Hệ thống sẽ tự kích hoạt khi dịch vụ Face AI sẵn sàng.'
            : 'Visitor photos saved as PENDING. It will activate automatically once the Face AI service is available.',
        );
      }
      invalidateCachedHouseVisitors(houseId);
      reload();
    } catch (err: any) {
      setError(err?.message || (vi ? 'Đăng ký khuôn mặt khách thất bại.' : 'Register failed'));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: number) => {
    if (!isOwner) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await liveRecognitionApi.revokeVisitor(houseId, id);
      invalidateCachedHouseVisitors(houseId);
      reload();
    } catch (err: any) {
      setError(err?.message || (vi ? 'Không thể hủy đăng ký khách.' : 'Revoke failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {isOwner && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <ScanFace className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {vi ? 'Đăng ký khuôn mặt khách thăm' : 'Register guest face (Visitor)'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {vi
                  ? 'Khách đã đăng ký sẽ hiển thị nhãn Khách quen trên camera. Khi hủy đăng ký, hệ thống sẽ không còn nhận diện là khách quen nữa.'
                  : 'Registered visitors show as VISITOR on the live camera. After revoke, subsequent matches will no longer be marked Visitor.'}
              </p>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {notice && (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
              {notice}
            </div>
          )}

          <div className="space-y-4">
            <label className="block text-xs font-bold text-slate-700">
              {vi ? 'Tên khách hiển thị' : 'Guest display name'}
              <input
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 transition"
                value={name}
                onChange={e => setName(e.target.value)}
                maxLength={120}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-3">
              {hints.map((hint, index) => {
                const file = photos[index];
                const previewUrl = previews[index];
                return (
                  <div
                    key={index}
                    className={`relative rounded-2xl border p-3 transition flex flex-col justify-between gap-2 ${
                      file
                        ? 'border-sky-300 bg-sky-50/40'
                        : 'border-dashed border-slate-200 bg-slate-50/70 hover:border-blue-300 hover:bg-blue-50/30'
                    }`}
                  >
                    <label className="cursor-pointer block space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-800">
                          {vi ? `Ảnh ${index + 1}` : `Photo ${index + 1}`}
                        </span>
                        {file && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                      </div>
                      <span className="block text-[11px] leading-4 text-slate-500 min-h-[32px]">
                        {hint}
                      </span>

                      {previewUrl ? (
                        <div className="relative h-32 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                          <img src={previewUrl} alt={vi ? `Xem trước ảnh ${index + 1}` : `Preview ${index + 1}`} className="h-full w-full object-contain" />
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200/80 bg-white py-4 px-2 text-center text-[11px] font-semibold text-slate-600">
                          <Upload className="h-4 w-4 text-blue-500 mb-1" />
                          <span>{vi ? 'Chọn ảnh khuôn mặt' : 'Select JPG/PNG'}</span>
                        </div>
                      )}

                      <input
                        key={`${photoInputKey}-${index}`}
                        type="file"
                        accept="image/jpeg,image/png"
                        aria-label={vi ? `Ảnh khách ${index + 1}` : `Guest photo ${index + 1}`}
                        className="sr-only"
                        onChange={e => {
                          const selected = e.target.files?.[0] ?? null;
                          setPhotos(prev => {
                            const next = [...prev];
                            next[index] = selected;
                            return next;
                          });
                        }}
                      />
                    </label>

                    {file && (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-sky-200/70">
                        <span className="truncate text-[10px] font-medium text-slate-600">{file.name}</span>
                        <button
                          type="button"
                          onClick={() => setPhotos(prev => {
                            const next = [...prev];
                            next[index] = null;
                            return next;
                          })}
                          className="rounded-md p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer shrink-0"
                          title={vi ? 'Bỏ ảnh này' : 'Remove photo'}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-500">
                {vi
                  ? `Đã chọn ${photos.filter(Boolean).length}/${VISITOR_PHOTO_COUNT} ảnh khuôn mặt.`
                  : `Selected ${photos.filter(Boolean).length}/${VISITOR_PHOTO_COUNT} face photos.`}
              </span>
              <button
                type="button"
                disabled={busy || !ready}
                onClick={() => void register()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
                {vi ? 'Đăng ký khách' : 'Register visitor'}
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {vi ? 'Danh sách khách đã đăng ký' : 'Registered visitors'}
              </h2>
              <p className="text-xs text-slate-500">
                {vi
                  ? `${activeCount} đang hoạt động · ${pendingCount} đang chờ AI${rejectedCount > 0 ? ` · ${rejectedCount} không đạt` : ''} · ${revokedCount} đã hủy`
                  : `${activeCount} active · ${pendingCount} pending${rejectedCount > 0 ? ` · ${rejectedCount} rejected` : ''} · ${revokedCount} revoked`}
              </p>
            </div>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 text-[11px] font-bold gap-0.5">
            {([
              { id: 'ALL', label: vi ? `Tất cả (${visitors.length})` : `All (${visitors.length})` },
              { id: 'ACTIVE', label: vi ? `Đang hoạt động (${activeCount})` : `Active (${activeCount})` },
              { id: 'PENDING', label: vi ? `Đang chờ AI (${pendingCount})` : `Pending (${pendingCount})` },
              { id: 'REJECTED', label: vi ? `Không đạt (${rejectedCount})` : `Rejected (${rejectedCount})` },
              { id: 'REVOKED', label: vi ? `Đã hủy (${revokedCount})` : `Revoked (${revokedCount})` },
            ] as const).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  statusFilter === tab.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {!isOwner && error && (
          <div role="alert" className="mx-5 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        <ul className="divide-y divide-slate-100 px-5 py-2">
          {filteredVisitors.length === 0 && (
            <li className="py-10 text-center text-xs text-slate-400">
              {vi ? 'Chưa có khách nào trong danh sách này.' : 'No visitors in this list.'}
            </li>
          )}
          {filteredVisitors.map(v => {
            const meta = visitorStatusMeta(v.status, Boolean(vi));
            const canRevoke = isOwner && v.status !== 'REVOKED';
            return (
              <li key={v.faceVisitorId} className="flex items-center justify-between gap-3 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${meta.avatarClass}`}>
                    {v.displayName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{v.displayName}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                      {meta.hint && (
                        <span className="text-[11px] text-slate-500 truncate">{meta.hint}</span>
                      )}
                    </div>
                  </div>
                </div>
                {canRevoke && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void revoke(v.faceVisitorId)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50 transition cursor-pointer shrink-0"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {vi ? 'Hủy đăng ký' : 'Revoke'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};
