import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ImageOff, Loader2, ShieldAlert, X } from 'lucide-react';
import type { LiveRecognitionEventView } from '../../../services/liveRecognitionApi';
import { useEvidenceBlobs } from '../hooks/useEvidenceBlobs';

const MAX_ITEMS = 12;

/** UNKNOWN events shown in the evidence strip (newest first, capped). */
export function selectUnknownEvidenceEvents(
  recent: LiveRecognitionEventView[],
  limit = MAX_ITEMS,
): LiveRecognitionEventView[] {
  return recent
    .filter(e => e.status === 'UNKNOWN' && Number.isFinite(e.eventId))
    .slice(0, limit);
}

function formatWhen(iso: string, vi: boolean): string {
  try {
    return new Date(iso).toLocaleString(vi ? 'vi-VN' : undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return iso;
  }
}

/** Session strip of recent UNKNOWN live-recognition events and their private evidence thumbnails. */
export const RecognitionEvidencePanel: React.FC<{
  houseId: number | null;
  recent: LiveRecognitionEventView[];
  vi?: boolean;
}> = ({ houseId, recent, vi }) => {
  const unknowns = useMemo(() => selectUnknownEvidenceEvents(recent), [recent]);

  const evidenceIds = useMemo(
    () => unknowns.filter(e => e.hasEvidence).map(e => e.eventId),
    [unknowns],
  );

  const blobs = useEvidenceBlobs(houseId, evidenceIds);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const preview = previewId == null ? null : blobs[previewId];
  const previewEvent = previewId == null ? null : unknowns.find(e => e.eventId === previewId) ?? null;

  useEffect(() => {
    if (previewId == null) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setPreviewId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewId]);

  return (
    <section
      className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
      data-testid="recognition-evidence-panel"
      aria-label={vi ? 'Bằng chứng người lạ' : 'Stranger evidence'}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-black text-slate-800">
            {vi ? 'Bằng chứng người lạ' : 'Stranger evidence'}
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {vi
              ? 'Ảnh từ nhận diện live (AI). Danh sách trong phiên: reload trang sẽ lấy lại tối đa vài sự kiện gần nhất từ server.'
              : 'Live-recognition evidence (AI). Session list: a full reload re-seeds only the latest server events.'}
          </p>
        </div>
        <span className="shrink-0 rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700">
          UNKNOWN · {unknowns.length}
        </span>
      </div>

      {!houseId && (
        <p className="py-6 text-center text-xs text-slate-400">
          {vi ? 'Chọn House để xem bằng chứng.' : 'Select a House to view evidence.'}
        </p>
      )}

      {houseId && unknowns.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-8 text-slate-400">
          <ImageOff className="h-6 w-6" />
          <p className="text-xs font-semibold">
            {vi ? 'Chưa có sự kiện người lạ trong phiên này.' : 'No stranger events in this session yet.'}
          </p>
        </div>
      )}

      {houseId && unknowns.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {unknowns.map(event => {
            const blob = event.hasEvidence ? blobs[event.eventId] : undefined;
            return (
              <li key={event.eventId}>
                <button
                  type="button"
                  disabled={!event.hasEvidence || blob?.status !== 'ready'}
                  onClick={() => {
                    if (blob?.status === 'ready') setPreviewId(event.eventId);
                  }}
                  className="group flex w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 text-left transition hover:border-rose-200 hover:shadow-sm disabled:cursor-default disabled:hover:border-slate-200 disabled:hover:shadow-none"
                >
                  <div className="relative aspect-[4/3] bg-slate-200/80">
                    {!event.hasEvidence && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-slate-500">
                        <ImageOff className="h-5 w-5" />
                        <span className="text-[10px] font-semibold">
                          {vi ? 'Chưa có ảnh' : 'No photo'}
                        </span>
                      </div>
                    )}
                    {event.hasEvidence && (!blob || blob.status === 'idle' || blob.status === 'loading') && (
                      <div className="absolute inset-0 flex items-center justify-center text-slate-500">
                        <Loader2 className="h-5 w-5 animate-spin" />
                      </div>
                    )}
                    {blob?.status === 'ready' && (
                      <img
                        src={blob.url}
                        alt={vi ? 'Ảnh bằng chứng người lạ' : 'Stranger evidence'}
                        className="h-full w-full object-cover transition group-hover:scale-[1.02]"
                      />
                    )}
                    {blob?.status === 'forbidden' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-2 text-amber-700">
                        <ShieldAlert className="h-5 w-5" />
                        <span className="text-center text-[10px] font-semibold">
                          {vi ? 'Không có quyền xem' : 'No access'}
                        </span>
                      </div>
                    )}
                    {blob?.status === 'error' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-2 text-rose-600">
                        <AlertTriangle className="h-5 w-5" />
                        <span className="text-center text-[10px] font-semibold">
                          {vi ? 'Tải ảnh lỗi' : 'Load failed'}
                        </span>
                      </div>
                    )}
                    <span className="absolute left-1.5 top-1.5 rounded-md bg-rose-600/90 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-white">
                      {vi ? 'Người lạ' : 'Unknown'}
                    </span>
                  </div>
                  <div className="space-y-0.5 px-2.5 py-2">
                    <p className="font-mono text-[10px] font-semibold text-slate-600">
                      {formatWhen(event.capturedAt, Boolean(vi))}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {event.hasEvidence
                        ? (vi ? 'Có bằng chứng' : 'Has evidence')
                        : (vi ? 'Không có bằng chứng' : 'No evidence')}
                      {' · '}#{event.eventId}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {preview?.status === 'ready' && previewEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={vi ? 'Xem ảnh bằng chứng' : 'View evidence'}
          onClick={() => setPreviewId(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <div>
                <p className="text-xs font-bold text-white">
                  {vi ? 'Bằng chứng người lạ' : 'Stranger evidence'} · #{previewEvent.eventId}
                </p>
                <p className="text-[11px] text-slate-400">
                  {formatWhen(previewEvent.capturedAt, Boolean(vi))}
                </p>
              </div>
              <button
                type="button"
                className="rounded-xl border border-white/15 bg-white/10 p-2 text-white hover:bg-white/20 cursor-pointer"
                aria-label={vi ? 'Đóng' : 'Close'}
                onClick={() => setPreviewId(null)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={preview.url}
              alt={vi ? 'Ảnh bằng chứng phóng lớn' : 'Enlarged stranger evidence'}
              className="max-h-[calc(90vh-3.5rem)] w-full object-contain bg-black"
            />
          </div>
        </div>
      )}
    </section>
  );
};
