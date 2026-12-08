import React, { useEffect, useState } from 'react';
import { Clock, Eye, Image as ImageIcon, Loader2, MapPin, X } from 'lucide-react';
import { alertApi } from '../../services/alertApi';

export interface IncidentPhotoPreviewTarget {
  id: string | number;
  title: string;
  desc?: string | null;
  placeLabel?: string | null;
  timeLabel?: string | null;
  thumbnailPath?: string | null;
  mediaId?: number | null;
}

interface IncidentPhotoPreviewModalProps {
  target: IncidentPhotoPreviewTarget | null;
  vi: boolean;
  onClose: () => void;
  onViewDetails: (alertId: string | number) => void;
}

/**
 * Large photo preview lightbox for Dashboard & Notification incidents.
 * Shows cached thumbnail immediately while upgrading to full resolution, with
 * footer actions to Close or jump straight to that alert's detail view.
 */
export const IncidentPhotoPreviewModal: React.FC<IncidentPhotoPreviewModalProps> = ({
  target,
  vi,
  onClose,
  onViewDetails,
}) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [fullUrl, setFullUrl] = useState<string | null>(null);
  const [loadingFull, setLoadingFull] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!target) {
      setThumbUrl(null);
      setFullUrl(null);
      setLoadingFull(false);
      setLoadFailed(false);
      return;
    }

    let cancelled = false;
    let createdFullUrl: string | null = null;
    setLoadFailed(false);
    setFullUrl(null);

    const cachedThumb = target.thumbnailPath ? alertApi.getCachedThumbnailBlobUrl(target.thumbnailPath) : undefined;
    setThumbUrl(cachedThumb ?? null);

    if (target.thumbnailPath && !cachedThumb) {
      alertApi
        .fetchMediaThumbnailBlobUrl(target.thumbnailPath)
        .then((url) => {
          if (!cancelled) setThumbUrl(url);
        })
        .catch(() => {
          if (!cancelled && !target.mediaId) setLoadFailed(true);
        });
    }

    if (typeof target.mediaId === 'number' && target.mediaId > 0) {
      setLoadingFull(true);
      alertApi
        .fetchMediaContentBlobUrl(target.mediaId, 'image/jpeg')
        .then((url) => {
          if (cancelled) {
            if (url.startsWith('blob:')) URL.revokeObjectURL(url);
            return;
          }
          createdFullUrl = url;
          setFullUrl(url);
          setLoadFailed(false);
        })
        .catch(() => {
          if (!cancelled && !target.thumbnailPath) setLoadFailed(true);
        })
        .finally(() => {
          if (!cancelled) setLoadingFull(false);
        });
    } else {
      setLoadingFull(false);
    }

    return () => {
      cancelled = true;
      if (createdFullUrl && createdFullUrl.startsWith('blob:')) {
        URL.revokeObjectURL(createdFullUrl);
      }
    };
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const displaySrc = fullUrl || thumbUrl;

  return (
    <div
      data-testid="incident-photo-preview-modal"
      role="dialog"
      aria-modal="true"
      aria-label={target.title}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs select-none animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-sm sm:text-base font-extrabold text-slate-900" title={target.title}>
              {target.title}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500">
              {target.placeLabel && (
                <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                  <MapPin className="h-3 w-3 text-slate-400" />
                  <span>{target.placeLabel}</span>
                </span>
              )}
              {target.timeLabel && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-slate-400" />
                  <span>{target.timeLabel}</span>
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={vi ? 'Đóng xem ảnh' : 'Close photo preview'}
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Large Photo Frame */}
        <div className="relative flex min-h-[260px] max-h-[65vh] items-center justify-center bg-slate-950">
          {displaySrc ? (
            <img
              src={displaySrc}
              alt={target.title}
              className="max-h-[65vh] w-full object-contain"
              onError={() => {
                if (!fullUrl) setLoadFailed(true);
              }}
            />
          ) : loadFailed ? (
            <div className="flex flex-col items-center gap-2 py-12 text-slate-400">
              <ImageIcon className="h-8 w-8 text-slate-500" />
              <span className="text-xs font-medium">
                {vi ? 'Không tải được ảnh sự cố từ máy chủ' : 'Unable to load incident photo'}
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-12 text-slate-300">
              <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
              <span className="text-xs font-medium">{vi ? 'Đang tải ảnh gốc...' : 'Loading full image...'}</span>
            </div>
          )}

          {displaySrc && loadingFull && (
            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-xs">
              <Loader2 className="h-3 w-3 animate-spin text-sky-400" />
              <span>{vi ? 'Đang nạp nét cao...' : 'Loading HD...'}</span>
            </div>
          )}
        </div>

        {/* Optional Description */}
        {target.desc && target.desc.trim() !== target.title.trim() && (
          <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs text-slate-600 leading-relaxed">
            {target.desc}
          </div>
        )}

        {/* Footer Actions: Close + View Details in Incident Log */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-white px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            data-testid="incident-photo-modal-close"
            className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 cursor-pointer"
          >
            {vi ? 'Đóng' : 'Close'}
          </button>
          <button
            type="button"
            onClick={() => {
              const targetId = target.id;
              onClose();
              onViewDetails(targetId);
            }}
            data-testid="incident-photo-modal-details"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{vi ? 'Xem chi tiết' : 'View details'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
