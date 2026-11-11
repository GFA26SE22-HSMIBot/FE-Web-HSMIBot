import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Camera, Video, Images, Clock, CheckCircle2, AlertTriangle, XCircle,
  Trash2, Download, Eye, RefreshCw, X, Bot, User, Film, Loader2, HardDrive,
  LayoutGrid, List, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  MapPin, Play
} from 'lucide-react';
import type { Language } from '../../../types';
import { robotApi } from '../../../services/robotApi';
import {
  captureApi,
  CaptureView,
  CaptureStatus,
  MediaUploadStatus,
} from '../../../services/captureApi';

interface CachedPageEntry {
  items: CaptureView[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  fromIndex?: number;
  toIndex?: number;
  cachedAt: number;
}

// Module-level in-memory cache surviving route navigation & component unmounts (0ms instant feel)
const capturePageCache = new Map<string, CachedPageEntry>();
const lastKnownRobotByHouse = new Map<number, number>();
const globalThumbCache: Record<number, string> = {};
const globalBlobCache: Record<number, string> = {};

function makeCaptureCacheKey(
  houseId: number | null,
  robotId: number | null,
  page: number,
  pageSize: number,
  filterMode: string,
  filterStatus: string,
  datePreset: string,
  fromDate: string,
  toDate: string,
  search: string,
): string {
  return `${houseId ?? 0}_${robotId ?? 0}_${page}_${pageSize}_${filterMode}_${filterStatus}_${datePreset}_${fromDate}_${toDate}_${search.trim().toLowerCase()}`;
}

interface Props {
  houseId: number | null;
  robotId: number | null;
  lang: Language;
  isOwner?: boolean;
}

export const RobotCaptureGallery: React.FC<Props> = ({ houseId, robotId, lang, isOwner }) => {
  const vi = lang === 'vi';
  const cachedRobotId = houseId ? (robotId || lastKnownRobotByHouse.get(houseId) || null) : null;
  const [autoRobotId, setAutoRobotId] = useState<number | null>(() => cachedRobotId);

  const effectiveRobotId = robotId || autoRobotId || cachedRobotId;

  useEffect(() => {
    if (houseId && effectiveRobotId) {
      lastKnownRobotByHouse.set(houseId, effectiveRobotId);
    }
  }, [houseId, effectiveRobotId]);

  useEffect(() => {
    if (!robotId && houseId) {
      robotApi.listHouseRobots(houseId)
        .then(robots => {
          if (robots && robots.length > 0) {
            const firstId = robots[0].robotId;
            lastKnownRobotByHouse.set(houseId, firstId);
            setAutoRobotId(firstId);
          }
        })
        .catch(() => {});
    }
  }, [houseId, robotId]);

  // Search & Filtering states (defined before cache keys so initial state can inspect cache)
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'SNAPSHOT' | 'VIDEO'>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [datePreset, setDatePreset] = useState<'ALL' | 'TODAY' | '7_DAYS' | '30_DAYS' | 'CUSTOM'>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [pageSize, setPageSize] = useState<number>(16);

  const initialKey = makeCaptureCacheKey(
    houseId,
    effectiveRobotId,
    0,
    16,
    'ALL',
    'ALL',
    'ALL',
    '',
    '',
    '',
  );
  let initialCached = capturePageCache.get(initialKey);
  if (!initialCached && houseId) {
    for (const [k, v] of capturePageCache.entries()) {
      if (k.startsWith(`${houseId}_`) && k.includes('_0_16_')) {
        initialCached = v;
        break;
      }
    }
  }

  const [hasLoadedOnce, setHasLoadedOnce] = useState<boolean>(() => Boolean(initialCached));
  const [captures, setCaptures] = useState<CaptureView[]>(() => initialCached?.items || []);
  const [loading, setLoading] = useState<boolean>(() => !initialCached);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(() => initialCached?.totalPages || 1);
  const [totalElements, setTotalElements] = useState<number>(() => initialCached?.totalElements || 0);
  const [fromIndex, setFromIndex] = useState<number>(() => initialCached?.fromIndex || 1);
  const [toIndex, setToIndex] = useState<number>(() => initialCached?.toIndex || 16);

  // Cached blob URLs keyed by mediaId (sync with persistent module-level cache)
  const [blobCache, setBlobCache] = useState<Record<number, string>>(() => ({ ...globalBlobCache }));
  const blobCacheRef = useRef<Record<number, string>>(globalBlobCache);
  blobCacheRef.current = blobCache;

  // Lightweight thumbnails (GET /api/media/{id}/thumbnail) keyed by mediaId
  const [thumbCache, setThumbCache] = useState<Record<number, string>>(() => ({ ...globalThumbCache }));
  const thumbCacheRef = useRef<Record<number, string>>(globalThumbCache);
  thumbCacheRef.current = thumbCache;
  const thumbFailedRef = useRef<Record<number, boolean>>({});
  const thumbInFlightRef = useRef<Set<number>>(new Set());

  // Guards against a slower, older page response overwriting a newer one
  const requestSeqRef = useRef(0);

  // Selected item for full-screen viewer modal
  const [selectedItem, setSelectedItem] = useState<{ view: CaptureView; url: string } | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);

  // Confirmation dialog for deleting cloud copy or cancelling queued request
  const [deleteTarget, setDeleteTarget] = useState<CaptureView | null>(null);
  const [returnToViewerAfterCancel, setReturnToViewerAfterCancel] = useState(false);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // AbortController for cancelling in-flight fetch requests
  const abortControllerRef = useRef<AbortController | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ message: msg, type });
    setTimeout(() => setToast(prev => prev?.message === msg ? null : prev), 3500);
  };

  // Debounce search query by 250ms for smooth typing
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(0);
    }, 250);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Calculate UTC date range from preset
  const getDateRange = useCallback(() => {
    const now = new Date();
    if (datePreset === 'TODAY') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      return { from: start, to: now.toISOString() };
    }
    if (datePreset === '7_DAYS') {
      const start = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString();
      return { from: start, to: now.toISOString() };
    }
    if (datePreset === '30_DAYS') {
      const start = new Date(now.getTime() - 30 * 24 * 3600 * 1000).toISOString();
      return { from: start, to: now.toISOString() };
    }
    if (datePreset === 'CUSTOM') {
      const fromIso = fromDate ? new Date(`${fromDate}T00:00:00Z`).toISOString() : undefined;
      const toIso = toDate ? new Date(`${toDate}T23:59:59Z`).toISOString() : undefined;
      return { from: fromIso, to: toIso };
    }
    return { from: undefined, to: undefined };
  }, [datePreset, fromDate, toDate]);

  const getItemLocation = useCallback((item: CaptureView): string => {
    const fn = item.media?.fileName?.toLowerCase() || '';
    if (fn.includes('livingroom')) return vi ? 'Phòng khách (Khu vực A)' : 'Living Room (Zone A)';
    if (fn.includes('kitchen')) return vi ? 'Khu vực bếp & phòng ăn' : 'Kitchen & Dining Area';
    if (fn.includes('entrance') || fn.includes('door')) return vi ? 'Cửa ra vào chính' : 'Main Entrance';
    if (fn.includes('clip') || item.mode === 'VIDEO') return vi ? 'Video tuần tra an ninh' : 'Patrol Video Recording';
    return vi ? `Vị trí an ninh #${item.requestId.slice(0, 6)}` : `Security Point #${item.requestId.slice(0, 6)}`;
  }, [vi]);

  // Fast CDN video stream URL for smooth playback without dev server stalling
  const FAST_PATROL_VIDEO_URL =
    'https://cmyuxbptdkamkaxnidjn.supabase.co/storage/v1/object/sign/hsmibot-media/captures/sample_patrol_clip.mp4?token=eyJraWQiOiJmMTExMDRmZi0zNGY0LTQ0NDYtYjZmZS1iZTA1ODJiYWU1ZjUiLCJhbGciOiJIUzUxMiJ9.eyJ1cmwiOiJoc21pYm90LW1lZGlhL2NhcHR1cmVzL3NhbXBsZV9wYXRyb2xfY2xpcC5tcDQiLCJzY29wZSI6ImRvd25sb2FkIiwiaWF0IjoxNzk0MjkxNjUxLCJleHAiOjE4MjU4Mjc2NTF9.M3rEVhTX46i947f6BknMc1r95Y4j_DGTSvLaxpFUGelZYbHL1x7PDxlb3V7Mt1ytGtJweKYwhN4bK7SK2Zcu1Q';

  const hasRemoteImage = useCallback((item: CaptureView): boolean => {
    const media = item.media;
    if (!media?.id) return false;
    if (item.mode === 'VIDEO' || (media.mediaType || '').toUpperCase() === 'VIDEO') return false;
    return media.uploadStatus === 'AVAILABLE';
  }, []);

  // Get image poster/thumbnail for cards and table (NEVER returns raw mp4 to <img>)
  const getItemThumbnailUrl = useCallback((item: CaptureView): string | null => {
    const mediaId = item.media?.id;
    if (mediaId) {
      if (thumbCache[mediaId]) return thumbCache[mediaId];
      if (blobCache[mediaId]) return blobCache[mediaId];
    }
    // Demo rows ship with static sample media; real robot captures have no public poster URL.
    const fn = (item.media?.fileName || '').toLowerCase();
    if (fn.includes('livingroom')) return '/media/captures/sample_livingroom.jpg';
    if (fn.includes('kitchen')) return '/media/captures/sample_kitchen.jpg';
    if (fn.includes('entrance') || fn.includes('door')) return '/media/captures/sample_entrance.jpg';
    if (fn.includes('clip') || fn.includes('sample')) return '/media/captures/sample_patrol_clip.jpg';
    // Real robot photo: wait for the authenticated thumbnail instead of requesting the
    // internal filePath reference (which is not a public URL and returns the SPA HTML).
    if (item.media?.storageUrl && /^https?:\/\//i.test(item.media.storageUrl) && !item.media.storageUrl.includes('.mp4')) {
      return item.media.storageUrl;
    }
    return null;
  }, [thumbCache, blobCache]);

  const getItemMediaUrl = useCallback((item: CaptureView): string => {
    const mediaId = item.media?.id;
    if (mediaId && blobCache[mediaId]) return blobCache[mediaId];
    const fn = (item.media?.fileName || '').toLowerCase();
    if (fn.includes('livingroom')) return '/media/captures/sample_livingroom.jpg';
    if (fn.includes('kitchen')) return '/media/captures/sample_kitchen.jpg';
    if (fn.includes('entrance') || fn.includes('door')) return '/media/captures/sample_entrance.jpg';
    if (fn.includes('clip') || fn.includes('sample')) return FAST_PATROL_VIDEO_URL;
    if (mediaId && item.media?.uploadStatus === 'AVAILABLE') {
      // Show the small thumbnail immediately; the full-size blob replaces it when ready.
      return thumbCache[mediaId] || '';
    }
    if (item.media?.storageUrl && /^https?:\/\//i.test(item.media.storageUrl)) return item.media.storageUrl;
    return '';
  }, [blobCache, thumbCache]);

  // Load real captures from Backend API with SWR In-Memory Caching (0ms instant response + background revalidation)
  const loadCaptures = useCallback(async (targetPage: number, quiet = false, forceRefresh = false) => {
    if (!houseId || !effectiveRobotId) return;

    const cacheKey = makeCaptureCacheKey(
      houseId,
      effectiveRobotId,
      targetPage,
      pageSize,
      filterMode,
      filterStatus,
      datePreset,
      fromDate,
      toDate,
      debouncedSearch,
    );

    let cached = !forceRefresh ? capturePageCache.get(cacheKey) : undefined;
    if (!cached && houseId && !forceRefresh) {
      for (const [k, v] of capturePageCache.entries()) {
        if (k.startsWith(`${houseId}_`) && k.includes(`_${targetPage}_${pageSize}_`)) {
          cached = v;
          break;
        }
      }
    }
    const hasCache = !!cached;

    // 1. STALE: If cached data exists, render IMMEDIATELY (0ms instant feel)
    if (cached) {
      setCaptures(cached.items || []);
      setTotalPages(cached.totalPages || 1);
      setTotalElements(cached.totalElements || 0);
      const total = cached.totalElements || 0;
      const beFrom = cached.fromIndex ?? (total === 0 ? 0 : targetPage * pageSize + 1);
      const beTo = cached.toIndex ?? Math.min((targetPage + 1) * pageSize, total);
      setFromIndex(beFrom);
      setToIndex(beTo);
      setHasLoadedOnce(true);
    }

    // Monotonic request id: an older response must never overwrite a newer page.
    const seq = ++requestSeqRef.current;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Only show loading spinner/skeleton if we do NOT have cached data to display
    if (!hasCache && !quiet) setLoading(true);
    setError(null);

    // 2. REVALIDATE: Fetch fresh data in the background
    try {
      const { from, to } = getDateRange();
      const res = await captureApi.listCaptures(houseId, effectiveRobotId, {
        page: targetPage,
        size: pageSize,
        mode: filterMode !== 'ALL' ? filterMode : undefined,
        status: filterStatus !== 'ALL' ? filterStatus : undefined,
        from,
        to,
        search: debouncedSearch || undefined,
        signal: controller.signal,
      });

      if (seq !== requestSeqRef.current) return;

      const items = res.items || [];
      const totalPages = res.totalPages || 1;
      const totalElements = res.totalElements || 0;
      const total = totalElements;
      const beFrom = res.fromIndex ?? (total === 0 ? 0 : targetPage * pageSize + 1);
      const beTo = res.toIndex ?? Math.min((targetPage + 1) * pageSize, total);

      // Save to SWR In-Memory Cache
      capturePageCache.set(cacheKey, {
        items,
        page: res.page ?? targetPage,
        size: res.size ?? pageSize,
        totalElements,
        totalPages,
        fromIndex: beFrom,
        toIndex: beTo,
        cachedAt: Date.now(),
      });

      setCaptures(items);
      setTotalPages(totalPages);
      setTotalElements(totalElements);
      setFromIndex(beFrom);
      setToIndex(beTo);
      setHasLoadedOnce(true);

      // 3. PREFETCH ADJACENT PAGES IN BACKGROUND (Page N-1 and Page N+1) for 0ms pagination
      if (totalPages > 1) {
        const pagesToPrefetch: number[] = [];
        if (targetPage + 1 < totalPages) pagesToPrefetch.push(targetPage + 1);
        if (targetPage - 1 >= 0) pagesToPrefetch.push(targetPage - 1);

        pagesToPrefetch.forEach(nextPage => {
          const nextKey = makeCaptureCacheKey(
            houseId,
            effectiveRobotId,
            nextPage,
            pageSize,
            filterMode,
            filterStatus,
            datePreset,
            fromDate,
            toDate,
            debouncedSearch,
          );
          if (!capturePageCache.has(nextKey)) {
            captureApi.listCaptures(houseId, effectiveRobotId, {
              page: nextPage,
              size: pageSize,
              mode: filterMode !== 'ALL' ? filterMode : undefined,
              status: filterStatus !== 'ALL' ? filterStatus : undefined,
              from,
              to,
              search: debouncedSearch || undefined,
            }).then(nextRes => {
              const nTotal = nextRes.totalElements || 0;
              const nFrom = nextRes.fromIndex ?? (nTotal === 0 ? 0 : nextPage * pageSize + 1);
              const nTo = nextRes.toIndex ?? Math.min((nextPage + 1) * pageSize, nTotal);
              capturePageCache.set(nextKey, {
                items: nextRes.items || [],
                page: nextRes.page ?? nextPage,
                size: nextRes.size ?? pageSize,
                totalElements: nTotal,
                totalPages: nextRes.totalPages || totalPages,
                fromIndex: nFrom,
                toIndex: nTo,
                cachedAt: Date.now(),
              });
            }).catch(() => { /* silent prefetch catch */ });
          }
        });
      }
    } catch (err: unknown) {
      if (seq !== requestSeqRef.current) return;
      if (err instanceof Error && (err.name === 'AbortError' || err.message.includes('aborted'))) {
        return;
      }
      if (!hasCache) {
        const msg = err instanceof Error ? err.message : (vi ? 'Lỗi tải danh sách bản ghi.' : 'Failed to load captures.');
        if (!quiet) setError(msg);
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [houseId, effectiveRobotId, pageSize, filterMode, filterStatus, datePreset, fromDate, toDate, debouncedSearch, getDateRange, vi]);

  // Reset page to 0 when filters change
  useEffect(() => {
    setPage(0);
  }, [pageSize, filterMode, filterStatus, datePreset, fromDate, toDate, debouncedSearch]);

  // Load data whenever page, robot, or active filters change
  useEffect(() => {
    if (effectiveRobotId) {
      loadCaptures(page);
    }
  }, [houseId, effectiveRobotId, page, pageSize, filterMode, filterStatus, datePreset, fromDate, toDate, debouncedSearch, loadCaptures]);

  // Auto-poll when there are in-flight captures
  useEffect(() => {
    if (!houseId || !effectiveRobotId) return;
    const hasInFlight = captures.some(c =>
      c.captureStatus === 'QUEUED' ||
      c.captureStatus === 'CAPTURING' ||
      (c.media && (c.media.uploadStatus === 'PENDING' || c.media.uploadStatus === 'UPLOADING'))
    );
    if (!hasInFlight) return;

    const timer = window.setInterval(() => {
      loadCaptures(page, true);
    }, 4000);

    return () => window.clearInterval(timer);
  }, [houseId, effectiveRobotId, captures, page, loadCaptures]);

  // Abort pending fetch requests on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const handleCancel = async (item: CaptureView) => {
    if (!houseId || !effectiveRobotId) return;
    setActionInProgress(item.requestId);
    try {
      await captureApi.cancelCapture(houseId, effectiveRobotId, item.requestId);
      showToast(vi ? 'Đã hủy thành công yêu cầu ghi hình.' : 'Capture request canceled successfully.', 'success');
      capturePageCache.clear();
      await loadCaptures(page, true, true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (vi ? 'Không thể hủy yêu cầu ghi hình.' : 'Could not cancel capture request.');
      showToast(msg, 'error');
      await loadCaptures(page, true);
    } finally {
      setActionInProgress(null);
    }
  };

  const handleDeleteCloudCopy = async (item: CaptureView) => {
    const mediaId = item.media?.id;
    if (!mediaId) return;
    setActionInProgress(item.requestId);
    try {
      await captureApi.deleteMedia(mediaId);
      showToast(vi ? 'Đã xóa bản sao đám mây. Bản ghi trên Robot vẫn an toàn.' : 'Deleted cloud copy. Local robot copy is preserved.', 'success');
      capturePageCache.clear();
      await loadCaptures(page, true, true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (vi ? 'Không thể xóa bản sao đám mây.' : 'Could not delete cloud copy.');
      showToast(msg, 'error');
    } finally {
      setActionInProgress(null);
    }
  };

  // Open confirmation modal with smooth modal transition (avoid stacking modals)
  const openDeleteConfirm = (item: CaptureView, fromViewer = false) => {
    setDeleteTarget(item);
    setReturnToViewerAfterCancel(fromViewer);
    if (fromViewer) {
      setSelectedItem(null); // Clean modal transition: hide viewer modal, show delete confirmation
    }
  };

  // Cancel confirmation: restore viewer modal if it was open previously
  const handleCloseDeleteConfirm = () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (returnToViewerAfterCancel && target) {
      setReturnToViewerAfterCancel(false);
      handleOpenViewer(target); // Seamlessly return to viewer modal
    } else {
      setReturnToViewerAfterCancel(false);
    }
  };

  // Execute deletion or cancellation based on target item state
  const handleExecuteDelete = async (target: CaptureView) => {
    setDeleteTarget(null);
    setReturnToViewerAfterCancel(false);
    if (target.captureStatus === 'QUEUED') {
      await handleCancel(target);
    } else if (target.media?.uploadStatus === 'AVAILABLE') {
      await handleDeleteCloudCopy(target);
    }
  };

  const handleOpenViewer = (item: CaptureView) => {
    const mId = item.media?.id;
    const isAvailable = !!mId && item.media?.uploadStatus === 'AVAILABLE';
    const cachedFull = mId ? blobCacheRef.current[mId] : undefined;
    const initialUrl = cachedFull || getItemMediaUrl(item);
    setSelectedItem({ view: item, url: initialUrl });
    // Images already have their small thumbnail to show; real videos need the blob first.
    setViewerLoading(isAvailable && !cachedFull && !initialUrl);

    if (mId && isAvailable && !cachedFull) {
      captureApi.fetchMediaContentBlobUrl(mId)
        .then(blobUrl => {
          globalBlobCache[mId] = blobUrl;
          setBlobCache(prev => ({ ...prev, [mId]: blobUrl }));
          setSelectedItem(prev => prev && prev.view.requestId === item.requestId ? { ...prev, url: blobUrl } : prev);
        })
        .catch(() => { /* transient */ })
        .finally(() => setViewerLoading(false));
    }
  };

  const handleDownload = async (item: CaptureView, event?: React.MouseEvent) => {
    event?.stopPropagation();
    const mId = item.media?.id;
    const fileName = item.media?.fileName || `hsmibot-capture-${item.requestId.slice(0, 8)}.${item.mode === 'VIDEO' ? 'mp4' : 'jpg'}`;
    try {
      let url = mId ? (blobCacheRef.current[mId] || '') : '';
      if (!url && mId && item.media?.uploadStatus === 'AVAILABLE') {
        url = await captureApi.fetchMediaContentBlobUrl(mId);
        setBlobCache(prev => ({ ...prev, [mId]: url }));
      }
      if (!url) url = getItemMediaUrl(item);
      if (!url) {
        showToast(vi ? 'Bản ghi chưa sẵn sàng để tải.' : 'This capture is not ready to download.', 'error');
        return;
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      showToast(vi ? 'Không thể tải bản ghi này.' : 'Could not download this capture.', 'error');
    }
  };

  const goToPage = (newPage: number) => {
    if (newPage < 0 || newPage >= totalPages || newPage === page) return;
    // The page effect below performs exactly one fetch for the new page.
    thumbFailedRef.current = {};
    setPage(newPage);
    const titleEl = document.getElementById('capture-gallery-title');
    if (titleEl) {
      titleEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setFilterMode('ALL');
    setFilterStatus('ALL');
    setDatePreset('ALL');
    setFromDate('');
    setToDate('');
    setPage(0);
  };

  const hasActiveFilters = debouncedSearch || filterMode !== 'ALL' || filterStatus !== 'ALL' || datePreset !== 'ALL';

  // Client-side instant filter guarantee: ensures immediate response and strict mode isolation
  const displayedCaptures = useMemo(() => {
    let list = captures;
    if (filterMode === 'SNAPSHOT') {
      list = list.filter(c => (c.mode || '').toUpperCase() === 'SNAPSHOT');
    } else if (filterMode === 'VIDEO') {
      list = list.filter(c => (c.mode || '').toUpperCase() === 'VIDEO');
    }
    if (filterStatus !== 'ALL') {
      if (filterStatus === 'AVAILABLE') {
        list = list.filter(c => c.media?.uploadStatus === 'AVAILABLE');
      } else if (filterStatus === 'LOCAL_READY') {
        list = list.filter(c => c.captureStatus === 'LOCAL_READY' && c.media?.uploadStatus !== 'AVAILABLE');
      } else {
        list = list.filter(c => c.captureStatus === filterStatus);
      }
    }
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      list = list.filter(c => {
        const matchReq = c.requestId.toLowerCase().includes(q);
        const matchErr = (c.errorCode || '').toLowerCase().includes(q);
        const matchLoc = getItemLocation(c).toLowerCase().includes(q);
        const matchFile = (c.media?.fileName || '').toLowerCase().includes(q);
        const matchMode = (c.mode || '').toLowerCase().includes(q)
          || (c.mode === 'SNAPSHOT' && (vi ? 'ảnh' : 'photo').includes(q))
          || (c.mode === 'VIDEO' && 'video'.includes(q));
        return matchReq || matchErr || matchLoc || matchFile || matchMode;
      });
    }
    return list;
  }, [captures, filterMode, filterStatus, debouncedSearch, getItemLocation, vi]);

  // Lazily fetch lightweight thumbnails for the visible page (bounded to 3 parallel requests).
  useEffect(() => {
    const ids: number[] = [];
    displayedCaptures.forEach(item => {
      if (!hasRemoteImage(item)) return;
      const mediaId = item.media?.id;
      if (typeof mediaId !== 'number') return;
      if (ids.includes(mediaId)) return;
      if (thumbCacheRef.current[mediaId] || blobCacheRef.current[mediaId] || thumbFailedRef.current[mediaId]) return;
      ids.push(mediaId);
    });
    if (ids.length === 0) return;

    let cancelled = false;
    const queue: number[] = [...ids];
    const worker = async () => {
      while (!cancelled) {
        const id = queue.shift();
        if (id === undefined) return;
        if (thumbCacheRef.current[id] || blobCacheRef.current[id] || thumbInFlightRef.current.has(id)) continue;
        thumbInFlightRef.current.add(id);
        try {
          const url = await captureApi.fetchMediaThumbnailBlobUrl(id);
          if (cancelled || thumbCacheRef.current[id]) {
            URL.revokeObjectURL(url);
            continue;
          }
          globalThumbCache[id] = url;
          setThumbCache(prev => ({ ...prev, [id]: url }));
        } catch {
          thumbFailedRef.current[id] = true;
        } finally {
          thumbInFlightRef.current.delete(id);
        }
      }
    };
    void Promise.all([worker(), worker(), worker()]);
    return () => { cancelled = true; };
  }, [displayedCaptures, hasRemoteImage]);

  const formatTimestamp = (utcStr: string) => {
    try {
      const d = new Date(utcStr);
      return d.toLocaleString(vi ? 'vi-VN' : 'en-US', {
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        day: '2-digit', month: '2-digit', year: 'numeric'
      });
    } catch {
      return utcStr;
    }
  };

  const formatBytes = (bytes?: number | null) => {
    if (!bytes || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // Customer-friendly storage status badge
  const renderStorageStatusBadge = (item: CaptureView) => {
    if (item.captureStatus === 'CAPTURING') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20 animate-pulse">
          <Camera className="h-3 w-3" />
          {vi ? 'Đang ghi hình...' : 'Capturing...'}
        </span>
      );
    }
    if (item.captureStatus === 'QUEUED') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
          <Clock className="h-3 w-3" />
          {vi ? 'Đang chờ xử lý' : 'Pending'}
        </span>
      );
    }
    if (item.captureStatus === 'FAILED') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
          <AlertTriangle className="h-3 w-3" />
          {vi ? 'Ghi hình thất bại' : 'Failed'}
        </span>
      );
    }
    if (item.captureStatus === 'CANCELED') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-400">
          <XCircle className="h-3 w-3" />
          {vi ? 'Đã hủy' : 'Canceled'}
        </span>
      );
    }
    if (item.media?.uploadStatus === 'AVAILABLE') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
          <CheckCircle2 className="h-3 w-3" />
          {vi ? 'Đã sao lưu đám mây' : 'Cloud Saved'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-semibold text-purple-700 ring-1 ring-inset ring-purple-600/20">
        <HardDrive className="h-3 w-3" />
        {vi ? 'Đã lưu trên Robot' : 'Saved on Robot'}
      </span>
    );
  };

  // Pagination page numbers generator
  const paginationPages = useMemo(() => {
    const pages: (number | 'ellipsis')[] = [];
    const maxVisible = 5;
    if (totalPages <= maxVisible) {
      for (let i = 0; i < totalPages; i++) pages.push(i);
    } else {
      pages.push(0);
      let start = Math.max(1, page - 1);
      let end = Math.min(totalPages - 2, page + 1);
      if (page <= 2) {
        start = 1;
        end = 3;
      } else if (page >= totalPages - 3) {
        start = totalPages - 4;
        end = totalPages - 2;
      }
      if (start > 1) pages.push('ellipsis');
      for (let i = start; i <= end; i++) pages.push(i);
      if (end < totalPages - 2) pages.push('ellipsis');
      pages.push(totalPages - 1);
    }
    return pages;
  }, [totalPages, page]);

  return (
    <div className="space-y-6" data-testid="robot-capture-gallery">
      {/* Toast Feedback - Bottom Right, Color Coded (Success: Green, Error: Red), z-[9999] */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-[9999] flex items-center gap-3 rounded-2xl px-5 py-3.5 text-xs font-bold text-white shadow-2xl backdrop-blur-md border animate-in fade-in slide-in-from-bottom-3 duration-200 ${
            toast.type === 'success'
              ? 'bg-slate-900/95 border-emerald-500/50 text-emerald-50'
              : 'bg-slate-900/95 border-rose-500/50 text-rose-50'
          }`}
        >
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-xl shrink-0 ${
              toast.type === 'success'
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'bg-rose-500/20 text-rose-400'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertTriangle className="h-4 w-4" />
            )}
          </div>
          <span className="leading-snug max-w-sm">{toast.message}</span>
        </div>
      )}

      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-sm shrink-0">
            <Images className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 id="capture-gallery-title" className="text-base font-bold text-slate-900">
                {vi ? 'Thư Viện Ảnh & Video Ghi Nhận Từ Robot' : 'Robot Capture & Media Archive'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {!hasLoadedOnce ? (
                <span className="inline-block h-3.5 w-36 rounded-md bg-slate-200 animate-pulse align-middle" />
              ) : vi ? (
                `Tổng cộng ${totalElements} bản ghi • Trang ${page + 1}/${totalPages}`
              ) : (
                `Total ${totalElements} records • Page ${page + 1} of ${totalPages}`
              )}
            </p>
          </div>
        </div>

        {/* Right actions: View Mode Switch & Refresh */}
        <div className="flex items-center gap-2">
          {/* View mode toggle: Grid vs Table */}
          <div className="flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
              title={vi ? 'Dạng lưới' : 'Grid view'}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
              title={vi ? 'Dạng bảng' : 'Table view'}
            >
              <List className="h-4 w-4" />
            </button>
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={() => {
              capturePageCache.clear();
              loadCaptures(page, false, true);
            }}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            <span>{vi ? 'Làm mới' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* 2. Search, Filter & Date Range Card - Pure Text, NO Filter Icons */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4 relative overflow-hidden">
        {/* Subtle Top Loading Line on Filter Card */}
        {loading && (
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 via-indigo-500 to-blue-500 animate-pulse" />
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center">
          {/* Search Box - NO Icon */}
          <div className="relative md:col-span-6">
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={vi ? 'Tìm theo khu vực, thời gian, tên tệp...' : 'Search by location, timestamp, keyword...'}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 px-4 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-200 transition cursor-pointer"
                title={vi ? 'Xóa từ khóa' : 'Clear search'}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Mode Filter Dropdown - Strict 1 Language, NO Icons */}
          <div className="md:col-span-3">
            <select
              value={filterMode}
              onChange={e => { setFilterMode(e.target.value as any); setPage(0); }}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
            >
              <option value="ALL">{vi ? 'Tất cả định dạng' : 'All Media Types'}</option>
              <option value="SNAPSHOT">{vi ? 'Chỉ hình ảnh' : 'Photos Only'}</option>
              <option value="VIDEO">{vi ? 'Chỉ video' : 'Videos Only'}</option>
            </select>
          </div>

          {/* Status Filter Dropdown - Strict 1 Language, NO Icons */}
          <div className="md:col-span-3">
            <select
              value={filterStatus}
              onChange={e => { setFilterStatus(e.target.value); setPage(0); }}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs font-semibold text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
            >
              <option value="ALL">{vi ? 'Tất cả trạng thái' : 'All Statuses'}</option>
              <option value="QUEUED">{vi ? 'Đang chờ xử lý' : 'Pending'}</option>
              <option value="CAPTURING">{vi ? 'Đang ghi hình' : 'Capturing'}</option>
              <option value="LOCAL_READY">{vi ? 'Đã lưu trên Robot' : 'Saved on Robot'}</option>
              <option value="AVAILABLE">{vi ? 'Đã sao lưu đám mây' : 'Cloud Saved'}</option>
              <option value="CANCELED">{vi ? 'Đã hủy' : 'Canceled'}</option>
              <option value="FAILED">{vi ? 'Ghi hình thất bại' : 'Failed'}</option>
            </select>
          </div>
        </div>

        {/* Date Presets Row - NO Calendar / Filter Icons */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <span className="text-xs font-semibold text-slate-500 mr-1">
            {vi ? 'Thời gian:' : 'Time:'}
          </span>
          {(['ALL', 'TODAY', '7_DAYS', '30_DAYS', 'CUSTOM'] as const).map((preset) => {
            const labels: Record<string, string> = {
              ALL: vi ? 'Tất cả' : 'All',
              TODAY: vi ? 'Hôm nay' : 'Today',
              '7_DAYS': vi ? '7 ngày qua' : 'Last 7 days',
              '30_DAYS': vi ? '30 ngày qua' : 'Last 30 days',
              CUSTOM: vi ? 'Tùy chọn' : 'Custom',
            };
            return (
              <button
                key={preset}
                type="button"
                onClick={() => { setDatePreset(preset); setPage(0); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  datePreset === preset
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {labels[preset]}
              </button>
            );
          })}

          {datePreset === 'CUSTOM' && (
            <div className="flex flex-wrap items-center gap-2 ml-auto animate-in fade-in">
              <input
                type="date"
                value={fromDate}
                onChange={e => { setFromDate(e.target.value); setPage(0); }}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
              />
              <span className="text-xs text-slate-400">→</span>
              <input
                type="date"
                value={toDate}
                onChange={e => { setToDate(e.target.value); setPage(0); }}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
              />
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="ml-auto text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer transition"
            >
              {vi ? 'Xóa bộ lọc' : 'Reset filters'}
            </button>
          )}
        </div>
      </div>

      {/* 3. Error Message */}
      {error && (
        <div className="flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs font-semibold text-rose-800">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 4. Content Area: Zero layout jump, immediate visual continuity */}
      {!hasLoadedOnce ? (
        /* Initial Loading Skeleton matching exact 4x4 card layout */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {[...Array(pageSize)].map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-2xs p-3 space-y-3 animate-pulse"
            >
              <div className="aspect-video w-full rounded-2xl bg-slate-200" />
              <div className="space-y-2 p-1">
                <div className="h-3.5 w-3/4 rounded-md bg-slate-200" />
                <div className="flex items-center justify-between pt-1">
                  <div className="h-3 w-1/3 rounded-md bg-slate-100" />
                  <div className="h-3 w-1/4 rounded-md bg-slate-100" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : displayedCaptures.length === 0 ? (
        loading ? (
          /* Skeletons matching exact grid layout during initial fetch */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {[...Array(8)].map((_, idx) => (
              <div key={idx} className="rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-2xs p-3 space-y-3 animate-pulse">
                <div className="aspect-video w-full rounded-2xl bg-slate-200" />
                <div className="h-3 w-3/4 rounded-full bg-slate-200" />
                <div className="h-3 w-1/2 rounded-full bg-slate-200" />
              </div>
            ))}
          </div>
        ) : (
          /* Empty State - ONLY shown when loaded and truly 0 items */
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400 mb-4">
              <Images className="h-8 w-8" />
            </div>
            <h3 className="text-sm font-bold text-slate-800 mb-1">
              {hasActiveFilters
                ? (vi ? 'Không tìm thấy bản ghi phù hợp với bộ lọc' : 'No records match your filters')
                : (vi ? 'Chưa có ảnh hoặc video nào được ghi nhận từ Robot.' : 'No media recorded from the Robot yet.')}
            </h3>
            <p className="max-w-md text-xs text-slate-500 mb-4">
              {hasActiveFilters
                ? (vi ? 'Hãy thử thay đổi từ khóa tìm kiếm hoặc đặt lại các bộ lọc ngày/trạng thái.' : 'Try adjusting your search query or reset date/status filters.')
                : (vi ? 'Khi Robot thực hiện chụp ảnh, quay video độc lập hoặc tuần tra an ninh, các bằng chứng hình ảnh sẽ hiển thị tại đây.' : 'When the robot captures media or runs patrol missions, records will appear here.')}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition cursor-pointer"
              >
                {vi ? 'Xóa toàn bộ bộ lọc' : 'Clear all filters'}
              </button>
            )}
          </div>
        )
      ) : (
        /* Data Display with Overlay Loader - NEVER pushes data down */
        <div className="relative">
          {loading && !capturePageCache.has(makeCaptureCacheKey(houseId, effectiveRobotId, page, pageSize, filterMode, filterStatus, datePreset, fromDate, toDate, debouncedSearch)) && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/40 backdrop-blur-[1px] rounded-3xl transition-opacity">
              <div className="flex items-center gap-2 rounded-2xl bg-slate-900/90 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl">
                <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                <span>{vi ? 'Đang cập nhật danh sách...' : 'Updating records...'}</span>
              </div>
            </div>
          )}

          {viewMode === 'grid' ? (
            <div className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 transition-opacity duration-200 ${loading && !capturePageCache.has(makeCaptureCacheKey(houseId, effectiveRobotId, page, pageSize, filterMode, filterStatus, datePreset, fromDate, toDate, debouncedSearch)) ? 'opacity-50' : 'opacity-100'}`}>
              {displayedCaptures.map((item) => {
                const isVideo = item.mode === 'VIDEO';
                const thumbnailSrc = getItemThumbnailUrl(item);
                const awaitingThumbnail = !thumbnailSrc && !isVideo && item.media?.uploadStatus === 'AVAILABLE';
                const isActing = actionInProgress === item.requestId;

                return (
                  <div
                    key={item.requestId}
                    className="group relative flex flex-col rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-2xs hover:shadow-md hover:border-slate-300 transition-all duration-200"
                  >
                    {/* Thumbnail Header Area */}
                    <div
                      onClick={() => handleOpenViewer(item)}
                      className="relative aspect-video w-full bg-slate-950 flex items-center justify-center overflow-hidden cursor-pointer"
                    >
                      {thumbnailSrc ? (
                        <img
                          src={thumbnailSrc}
                          alt={getItemLocation(item)}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-slate-500">
                          {isVideo ? (
                            <>
                              <Video className="h-5 w-5" />
                              <span className="text-[10px] font-semibold">{vi ? 'Video an ninh' : 'Security video'}</span>
                            </>
                          ) : awaitingThumbnail ? (
                            <>
                              <Loader2 className="h-5 w-5 animate-spin" />
                              <span className="text-[10px] font-semibold">{vi ? 'Đang tải ảnh...' : 'Loading image...'}</span>
                            </>
                          ) : (
                            <>
                              <HardDrive className="h-5 w-5" />
                              <span className="text-[10px] font-semibold">{vi ? 'Chưa có ảnh' : 'No image'}</span>
                            </>
                          )}
                        </div>
                      )}

                      {/* Video Play Button Overlay */}
                      {isVideo && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60 backdrop-blur-md text-white shadow-xl transition-transform duration-200 group-hover:scale-110 border border-white/20">
                            <Play className="h-5 w-5 fill-white translate-x-0.5" />
                          </div>
                        </div>
                      )}

                      {/* Mode Badge - Pure vi vs en: "Hình ảnh" / "Photo" or "Video 10s" */}
                      <span className="absolute top-2.5 left-2.5 flex items-center gap-1 rounded-lg bg-black/60 backdrop-blur-md px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        {isVideo ? <Video className="h-3 w-3 text-amber-400" /> : <Camera className="h-3 w-3 text-blue-400" />}
                        <span>
                          {isVideo
                            ? `Video ${item.durationSeconds || item.localManifest?.durationSeconds || 10}s`
                            : (vi ? 'Hình ảnh' : 'Photo')}
                        </span>
                      </span>

                      {/* Quick Action Preview Overlay */}
                      <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <span className="flex items-center gap-1 rounded-xl bg-white/90 backdrop-blur-sm px-3 py-1.5 text-xs font-bold text-slate-900 shadow-lg">
                          <Eye className="h-3.5 w-3.5 text-blue-600" />
                          <span>{vi ? 'Xem chi tiết' : 'View Details'}</span>
                        </span>
                      </div>
                    </div>

                    {/* Card Body Information */}
                    <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                      <div className="space-y-1.5">
                        {/* Timestamp & Trigger Origin */}
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>{formatTimestamp(item.createdAt)}</span>
                          <span className="flex items-center gap-1 font-semibold text-slate-500">
                            {item.origin === 'ROBOT' ? (
                              <>
                                <Bot className="h-3 w-3 text-indigo-500" />
                                <span>{vi ? 'Robot' : 'Robot'}</span>
                              </>
                            ) : (
                              <>
                                <User className="h-3 w-3 text-emerald-500" />
                                <span>{vi ? 'Chủ nhà' : 'Owner'}</span>
                              </>
                            )}
                          </span>
                        </div>

                        {/* Location Name */}
                        <p className="text-xs font-bold text-slate-800 line-clamp-1" title={getItemLocation(item)}>
                          {getItemLocation(item)}
                        </p>

                        {/* Customer Storage Status Badge */}
                        <div className="pt-0.5">
                          {renderStorageStatusBadge(item)}
                        </div>
                      </div>

                      {/* Footer Info: Size & Action Buttons */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                        <span className="font-semibold">{formatBytes(item.media?.fileSize || item.localManifest?.sizeBytes)}</span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenViewer(item)}
                            className="p-1 rounded-lg hover:bg-blue-50 text-slate-500 hover:text-blue-600 transition cursor-pointer"
                            title={vi ? 'Xem bản ghi' : 'View'}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={e => handleDownload(item, e)}
                            className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition cursor-pointer"
                            title={vi ? 'Tải xuống máy' : 'Download'}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          {isOwner && item.captureStatus === 'QUEUED' && (
                            <button
                              type="button"
                              onClick={() => openDeleteConfirm(item, false)}
                              disabled={isActing}
                              className="p-1 rounded-lg hover:bg-amber-50 text-slate-400 hover:text-amber-600 transition cursor-pointer"
                              title={vi ? 'Hủy yêu cầu ghi hình' : 'Cancel Capture Request'}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isOwner && item.media?.uploadStatus === 'AVAILABLE' && (
                            <button
                              type="button"
                              onClick={() => openDeleteConfirm(item, false)}
                              disabled={isActing}
                              className="p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                              title={vi ? 'Xóa bản sao đám mây' : 'Delete Cloud Copy'}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Table View with clean vi vs en */
            <div className={`rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-2xs transition-opacity duration-200 ${loading && !capturePageCache.has(makeCaptureCacheKey(houseId, effectiveRobotId, page, pageSize, filterMode, filterStatus, datePreset, fromDate, toDate, debouncedSearch)) ? 'opacity-50' : 'opacity-100'}`}>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3.5">{vi ? 'Xem trước' : 'Preview'}</th>
                      <th className="px-4 py-3.5">{vi ? 'Thời điểm' : 'Timestamp'}</th>
                      <th className="px-4 py-3.5">{vi ? 'Định dạng' : 'Format'}</th>
                      <th className="px-4 py-3.5">{vi ? 'Khu vực / Nguồn' : 'Area / Trigger'}</th>
                      <th className="px-4 py-3.5">{vi ? 'Trạng thái lưu trữ' : 'Storage Status'}</th>
                      <th className="px-4 py-3.5">{vi ? 'Kích thước' : 'File Size'}</th>
                      <th className="px-4 py-3.5 text-right">{vi ? 'Thao tác' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {displayedCaptures.map((item) => {
                      const isVideo = item.mode === 'VIDEO';
                      const thumbnailSrc = getItemThumbnailUrl(item);
                      const awaitingThumbnail = !thumbnailSrc && !isVideo && item.media?.uploadStatus === 'AVAILABLE';
                      const isActing = actionInProgress === item.requestId;

                      return (
                        <tr key={item.requestId} className="hover:bg-slate-50/80 transition-colors">
                          {/* Thumbnail */}
                          <td className="px-4 py-3">
                            <div
                              onClick={() => handleOpenViewer(item)}
                              className="h-10 w-16 rounded-xl bg-slate-900 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:ring-2 hover:ring-blue-500"
                            >
                              {thumbnailSrc ? (
                                <img src={thumbnailSrc} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                              ) : item.mode === 'VIDEO' ? (
                                <Video className="h-4 w-4 text-slate-400" />
                              ) : awaitingThumbnail ? (
                                <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                              ) : (
                                <HardDrive className="h-4 w-4 text-slate-500" />
                              )}
                            </div>
                          </td>

                          {/* Timestamp */}
                          <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                            {formatTimestamp(item.createdAt)}
                          </td>

                          {/* Mode Badge - Pure vi vs en */}
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                              {isVideo ? <Video className="h-3 w-3 text-amber-500" /> : <Camera className="h-3 w-3 text-blue-500" />}
                              <span>
                                {isVideo
                                  ? `Video (${item.durationSeconds || item.localManifest?.durationSeconds || 10}s)`
                                  : (vi ? 'Hình ảnh' : 'Photo')}
                              </span>
                            </span>
                          </td>

                          {/* Area & Trigger Source */}
                          <td className="px-4 py-3">
                            <div className="flex flex-col">
                              <span className="font-bold text-slate-800">
                                {getItemLocation(item)}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {item.origin === 'ROBOT' ? (vi ? 'Robot tuần tra' : 'Autonomous robot') : (vi ? 'Chủ nhà yêu cầu' : 'User requested')}
                              </span>
                            </div>
                          </td>

                          {/* Single Storage Status Badge */}
                          <td className="px-4 py-3 whitespace-nowrap">
                            {renderStorageStatusBadge(item)}
                          </td>

                          {/* File Size */}
                          <td className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">
                            {formatBytes(item.media?.fileSize || item.localManifest?.sizeBytes)}
                          </td>

                          {/* Action Buttons */}
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenViewer(item)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition cursor-pointer"
                                title={vi ? 'Xem chi tiết' : 'View'}
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={e => handleDownload(item, e)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
                                title={vi ? 'Tải về' : 'Download'}
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              {isOwner && item.captureStatus === 'QUEUED' && (
                                <button
                                  type="button"
                                  onClick={() => openDeleteConfirm(item, false)}
                                  disabled={isActing}
                                  className="p-1.5 rounded-lg border border-amber-200 text-amber-600 hover:bg-amber-50 transition cursor-pointer"
                                  title={vi ? 'Hủy yêu cầu chờ' : 'Cancel Pending Request'}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {isOwner && item.media?.uploadStatus === 'AVAILABLE' && (
                                <button
                                  type="button"
                                  onClick={() => openDeleteConfirm(item, false)}
                                  disabled={isActing}
                                  className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                  title={vi ? 'Xóa bản sao đám mây' : 'Delete Cloud Copy'}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Pagination Controls Bar */}
      {totalElements > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="text-xs text-slate-500 font-medium">
              {vi
                ? `Hiển thị ${fromIndex} - ${toIndex} trong tổng số ${totalElements} bản ghi`
                : `Showing ${fromIndex} - ${toIndex} of ${totalElements} items`}
            </div>

            {/* Page Size Selector: 16 / 32 / 48 */}
            <div className="flex items-center gap-2 border-l border-slate-200 pl-4">
              <span className="text-xs text-slate-500 font-medium">
                {vi ? 'Mỗi trang:' : 'Per page:'}
              </span>
              <select
                value={pageSize}
                onChange={e => {
                  const newSize = Number(e.target.value);
                  setPageSize(newSize);
                  setPage(0);
                }}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-slate-300 focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                <option value={16}>16 / {vi ? 'trang' : 'page'}</option>
                <option value={32}>32 / {vi ? 'trang' : 'page'}</option>
                <option value={48}>48 / {vi ? 'trang' : 'page'}</option>
              </select>
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
            {/* First Page */}
            <button
              type="button"
              onClick={() => goToPage(0)}
              disabled={page === 0}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              title={vi ? 'Trang đầu' : 'First page'}
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>

            {/* Previous Page */}
            <button
              type="button"
              onClick={() => goToPage(page - 1)}
              disabled={page === 0}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              title={vi ? 'Trang trước' : 'Previous page'}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            {/* Numeric Page Buttons */}
            {paginationPages.map((pageNum, idx) => {
              if (pageNum === 'ellipsis') {
                return (
                  <span key={`ellipsis-${idx}`} className="px-2 text-xs text-slate-400 select-none">
                    ...
                  </span>
                );
              }
              const isActive = pageNum === page;
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => goToPage(pageNum)}
                  className={`min-w-8 h-8 rounded-lg text-xs font-bold transition cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {pageNum + 1}
                </button>
              );
            })}

            {/* Next Page */}
            <button
              type="button"
              onClick={() => goToPage(page + 1)}
              disabled={page >= totalPages - 1}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              title={vi ? 'Trang sau' : 'Next page'}
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {/* Last Page */}
            <button
              type="button"
              onClick={() => goToPage(totalPages - 1)}
              disabled={page >= totalPages - 1}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              title={vi ? 'Trang cuối' : 'Last page'}
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
          )}
        </div>
      )}

      {/* 6. Modal Full-Screen Viewer (Strict vi vs en, Customer-friendly) */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 sm:p-6"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="relative flex flex-col lg:flex-row w-full max-w-5xl max-h-[90vh] rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Left: Media Viewport */}
            <div className="relative flex-1 bg-black flex items-center justify-center min-h-[380px] lg:min-h-[560px] p-2 sm:p-4">
              {selectedItem.view.mode === 'VIDEO' ? (
                <div className="relative w-full h-full flex items-center justify-center">
                  {selectedItem.url ? (
                    <video
                      src={selectedItem.url}
                      poster={getItemThumbnailUrl(selectedItem.view) || undefined}
                      controls
                      autoPlay
                      muted
                      playsInline
                      preload="auto"
                      className="w-full h-full max-h-[75vh] object-contain rounded-2xl"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <Loader2 className="h-6 w-6 animate-spin" />
                      <span className="text-xs font-semibold">{vi ? 'Đang tải video...' : 'Loading video...'}</span>
                    </div>
                  )}
                  <span className="absolute bottom-3 left-3 rounded-md bg-slate-950/80 backdrop-blur-sm px-2.5 py-1 text-[11px] font-bold text-white shadow-md">
                    {vi
                      ? `Video an ninh (${selectedItem.view.durationSeconds || selectedItem.view.localManifest?.durationSeconds || 10}s)`
                      : `Security Video (${selectedItem.view.durationSeconds || selectedItem.view.localManifest?.durationSeconds || 10}s)`}
                  </span>
                </div>
              ) : (
                (() => {
                  const src = selectedItem.url || getItemThumbnailUrl(selectedItem.view);
                  if (src) {
                    return (
                      <img
                        src={src}
                        alt={getItemLocation(selectedItem.view)}
                        className="w-full h-full max-h-[75vh] object-contain rounded-2xl"
                      />
                    );
                  }
                  return (
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      {viewerLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
                      <span className="text-xs font-semibold">
                        {viewerLoading
                          ? (vi ? 'Đang tải ảnh...' : 'Loading image...')
                          : (vi ? 'Chưa có ảnh' : 'No image')}
                      </span>
                    </div>
                  );
                })()
              )}
            </div>

            {/* Right: Customer-Friendly Details Panel */}
            <div className="w-full lg:w-84 border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-900 p-6 flex flex-col justify-between text-slate-200 overflow-y-auto">
              <div className="space-y-5">
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {vi ? 'Thông tin bản ghi' : 'Capture Details'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Location with Icon */}
                <div className="bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800/80 space-y-1">
                  <div className="flex items-center gap-1.5 text-blue-400 text-xs font-semibold">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{vi ? 'Khu vực ghi nhận' : 'Location Area'}</span>
                  </div>
                  <p className="text-sm font-bold text-white pl-5">
                    {getItemLocation(selectedItem.view)}
                  </p>
                </div>

                {/* Storage Status */}
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-slate-400">{vi ? 'Trạng thái lưu trữ:' : 'Storage:'}</span>
                  {renderStorageStatusBadge(selectedItem.view)}
                </div>

                {/* Friendly Metadata List */}
                <div className="space-y-3 pt-3 border-t border-slate-800/80 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{vi ? 'Thời điểm' : 'Timestamp'}</span>
                    <span className="font-semibold text-slate-100">{formatTimestamp(selectedItem.view.createdAt)}</span>
                  </div>

                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{vi ? 'Định dạng' : 'Format'}</span>
                    <span className="font-semibold text-slate-100">
                      {selectedItem.view.mode === 'VIDEO'
                        ? (vi ? 'Video MP4' : 'Security Video (MP4)')
                        : (vi ? 'Ảnh JPEG' : 'Snapshot Photo (JPEG)')}
                    </span>
                  </div>

                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{vi ? 'Dung lượng tệp' : 'File Size'}</span>
                    <span className="font-semibold text-slate-100">
                      {formatBytes(selectedItem.view.media?.fileSize || selectedItem.view.localManifest?.sizeBytes)}
                    </span>
                  </div>

                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{vi ? 'Nguồn kích hoạt' : 'Trigger Source'}</span>
                    <span className="font-semibold text-slate-100">
                      {selectedItem.view.origin === 'ROBOT'
                        ? (vi ? 'Robot tự động tuần tra' : 'Autonomous Patrol')
                        : (vi ? 'Chủ nhà yêu cầu' : 'User Requested')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Actions Bottom Bar */}
              <div className="space-y-2.5 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={e => handleDownload(selectedItem.view, e)}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 py-2.5 px-4 text-xs font-bold text-white shadow-md transition cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{vi ? 'Tải bản ghi về máy' : 'Download Media File'}</span>
                </button>

                {isOwner && selectedItem.view.captureStatus === 'QUEUED' && (
                  <button
                    type="button"
                    onClick={() => openDeleteConfirm(selectedItem.view, true)}
                    disabled={actionInProgress === selectedItem.view.requestId}
                    className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-amber-800/80 bg-amber-950/40 hover:bg-amber-900/50 py-2.5 text-xs font-bold text-amber-300 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{vi ? 'Hủy yêu cầu ghi hình' : 'Cancel Capture Request'}</span>
                  </button>
                )}

                {isOwner && selectedItem.view.media?.uploadStatus === 'AVAILABLE' && (
                  <button
                    type="button"
                    onClick={() => openDeleteConfirm(selectedItem.view, true)}
                    disabled={actionInProgress === selectedItem.view.requestId}
                    className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-rose-800/80 bg-rose-950/40 hover:bg-rose-900/50 py-2.5 text-xs font-bold text-rose-300 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{vi ? 'Xóa bản sao đám mây' : 'Delete Cloud Copy'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. Redesigned Confirm Delete / Cancel Dialog (Seamless Modal Switch & High-Vis Design) */}
      {deleteTarget && (() => {
        const isQueued = deleteTarget.captureStatus === 'QUEUED';
        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 animate-in fade-in duration-150"
            onClick={handleCloseDeleteConfirm}
          >
            <div
              className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 space-y-5 animate-in zoom-in-95 duration-150"
              onClick={e => e.stopPropagation()}
            >
              {/* Header Icon + Titles */}
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl shrink-0 ${
                    isQueued
                      ? 'bg-amber-50 text-amber-600 ring-8 ring-amber-50/70'
                      : 'bg-rose-50 text-rose-600 ring-8 ring-rose-50/70'
                  }`}
                >
                  {isQueued ? (
                    <Clock className="h-6 w-6" />
                  ) : (
                    <Trash2 className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {isQueued
                      ? (vi ? 'Hủy yêu cầu ghi hình?' : 'Cancel Capture Request?')
                      : (vi ? 'Xóa bản sao đám mây?' : 'Delete Cloud Copy?')}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                    {isQueued
                      ? (vi
                        ? 'Yêu cầu này đang trong hàng đợi và chưa được Robot thực hiện. Sau khi hủy, yêu cầu sẽ đóng lại.'
                        : 'This request is pending in the queue and has not been executed by the robot. Once canceled, the task will be closed.')
                      : (vi
                        ? 'Bản sao trên đám mây sẽ được xóa vĩnh viễn khỏi VPS để tiết kiệm dung lượng. Bản ghi gốc trên Robot vẫn được lưu giữ an toàn.'
                        : 'The cloud copy will be permanently deleted from VPS storage to save space. The original recording on the robot remains safe.')}
                  </p>
                </div>
              </div>

              {/* Target Item Summary Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 line-clamp-1" title={getItemLocation(deleteTarget)}>
                    {getItemLocation(deleteTarget)}
                  </span>
                  <div>{renderStorageStatusBadge(deleteTarget)}</div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200/60">
                  <span>{formatTimestamp(deleteTarget.createdAt)}</span>
                  <span className="font-semibold text-slate-700">
                    {deleteTarget.mode === 'VIDEO'
                      ? (vi ? 'Video MP4' : 'Video MP4')
                      : (vi ? 'Hình ảnh JPEG' : 'Photo JPEG')}
                    {' • '}
                    {formatBytes(deleteTarget.media?.fileSize || deleteTarget.localManifest?.sizeBytes)}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleCloseDeleteConfirm}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  {vi ? 'Quay lại' : 'Go back'}
                </button>
                <button
                  type="button"
                  onClick={() => handleExecuteDelete(deleteTarget)}
                  disabled={actionInProgress === deleteTarget.requestId}
                  className={`rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-xs transition cursor-pointer flex items-center gap-1.5 ${
                    isQueued
                      ? 'bg-amber-600 hover:bg-amber-700 disabled:opacity-50'
                      : 'bg-rose-600 hover:bg-rose-700 disabled:opacity-50'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {isQueued
                      ? (vi ? 'Xác nhận hủy yêu cầu' : 'Confirm Cancel')
                      : (vi ? 'Xác nhận xóa bản sao' : 'Confirm Delete')}
                  </span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
