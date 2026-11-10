import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Camera, Video, Images, Clock, CheckCircle2, AlertTriangle, XCircle,
  Trash2, Download, Eye, RefreshCw, X, Bot, User, Film, Loader2, HardDrive,
  Search, Calendar, LayoutGrid, List, ChevronLeft, ChevronRight,
  ChevronsLeft, ChevronsRight, Sparkles, Copy, Check, FilterX
} from 'lucide-react';
import type { Language } from '../../../types';
import { robotApi } from '../../../services/robotApi';
import {
  captureApi,
  CaptureView,
  CaptureStatus,
  MediaUploadStatus,
} from '../../../services/captureApi';
import { MOCK_CAPTURES_DATA, MockCaptureItem } from '../mockCaptures';

interface Props {
  houseId: number | null;
  robotId: number | null;
  lang: Language;
  isOwner?: boolean;
}

export const RobotCaptureGallery: React.FC<Props> = ({ houseId, robotId, lang, isOwner }) => {
  const vi = lang === 'vi';
  const [autoRobotId, setAutoRobotId] = useState<number | null>(null);

  useEffect(() => {
    if (!robotId && houseId) {
      robotApi.listHouseRobots(houseId)
        .then(robots => {
          if (robots && robots.length > 0) {
            setAutoRobotId(robots[0].robotId);
          }
        })
        .catch(() => {});
    }
  }, [houseId, robotId]);

  const effectiveRobotId = robotId || autoRobotId;
  const [captures, setCaptures] = useState<CaptureView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);

  // Mock data testing mode state
  const [useMock, setUseMock] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('hsmibot_mock_captures');
      return saved !== null ? saved === 'true' : false;
    } catch {
      return false;
    }
  });

  // Search & Filtering states
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'SNAPSHOT' | 'VIDEO'>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [datePreset, setDatePreset] = useState<'ALL' | 'TODAY' | '7_DAYS' | '30_DAYS' | 'CUSTOM'>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [pageSize, setPageSize] = useState<number>(12);

  // Cached blob URLs keyed by mediaId
  const [blobCache, setBlobCache] = useState<Record<number, string>>({});
  const blobCacheRef = useRef<Record<number, string>>({});
  blobCacheRef.current = blobCache;

  // Selected item for full-screen viewer modal
  const [selectedItem, setSelectedItem] = useState<{ view: CaptureView; url: string } | null>(null);

  // Confirmation dialog for deleting VPS copy
  const [deleteTarget, setDeleteTarget] = useState<CaptureView | null>(null);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(prev => prev === msg ? null : prev), 3500);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(text);
    showToast(vi ? 'Đã sao chép vào bộ nhớ tạm.' : 'Copied to clipboard.');
    setTimeout(() => setCopiedId(prev => prev === text ? null : prev), 2000);
  };

  // Debounce search query by 250ms for smooth 60fps typing
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(0);
    }, 250);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const toggleMockMode = (nextVal?: boolean) => {
    const target = nextVal !== undefined ? nextVal : !useMock;
    setUseMock(target);
    setPage(0);
    try {
      localStorage.setItem('hsmibot_mock_captures', String(target));
    } catch {
      // ignore
    }
  };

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

  // Client-side filtering over mock data
  const filteredMockItems = useMemo(() => {
    let items = [...MOCK_CAPTURES_DATA];

    if (debouncedSearch) {
      const lower = debouncedSearch.toLowerCase();
      items = items.filter(item =>
        item.requestId.toLowerCase().includes(lower) ||
        (item.media?.id && String(item.media.id).includes(lower)) ||
        (item.media?.fileName && item.media.fileName.toLowerCase().includes(lower)) ||
        item.mode.toLowerCase().includes(lower) ||
        item.origin.toLowerCase().includes(lower) ||
        item.captureStatus.toLowerCase().includes(lower) ||
        (item.locationName && item.locationName.toLowerCase().includes(lower)) ||
        (item.errorCode && item.errorCode.toLowerCase().includes(lower))
      );
    }

    if (filterMode !== 'ALL') {
      items = items.filter(item => item.mode === filterMode);
    }

    if (filterStatus !== 'ALL') {
      items = items.filter(item =>
        item.captureStatus === filterStatus ||
        (item.media && item.media.uploadStatus === filterStatus)
      );
    }

    const { from, to } = getDateRange();
    if (from) {
      const fromTime = new Date(from).getTime();
      items = items.filter(item => new Date(item.createdAt).getTime() >= fromTime);
    }
    if (to) {
      const toTime = new Date(to).getTime();
      items = items.filter(item => new Date(item.createdAt).getTime() <= toTime);
    }

    return items;
  }, [debouncedSearch, filterMode, filterStatus, getDateRange]);

  const mockTotalElements = filteredMockItems.length;
  const mockTotalPages = Math.max(1, Math.ceil(mockTotalElements / pageSize));
  const currentMockPageItems = useMemo(() => {
    const start = page * pageSize;
    return filteredMockItems.slice(start, start + pageSize);
  }, [filteredMockItems, page, pageSize]);

  const getItemLocation = useCallback((item: CaptureView): string => {
    if ((item as MockCaptureItem).locationName) return (item as MockCaptureItem).locationName;
    const fn = item.media?.fileName?.toLowerCase() || '';
    if (fn.includes('livingroom')) return vi ? 'Phòng khách (Zone A)' : 'Living Room (Zone A)';
    if (fn.includes('kitchen')) return vi ? 'Khu vực bếp & phòng ăn' : 'Kitchen & Dining Area';
    if (fn.includes('entrance') || fn.includes('door')) return vi ? 'Cửa ra vào chính (Entrance)' : 'Main Entrance';
    if (fn.includes('clip') || item.mode === 'VIDEO') return vi ? 'Video tuần tra an ninh' : 'Patrol Video Recording';
    return vi ? `Bản ghi Robot #${item.requestId.slice(0, 8)}` : `Capture #${item.requestId.slice(0, 8)}`;
  }, [vi]);

  const getItemMediaUrl = useCallback((item: CaptureView): string => {
    if ((item as MockCaptureItem).previewUrl) return (item as MockCaptureItem).previewUrl;
    if (item.media?.id && blobCache[item.media.id]) return blobCache[item.media.id];
    if (item.media?.storageUrl) return item.media.storageUrl;
    const fn = (item.media?.fileName || '').toLowerCase();
    if (fn.includes('livingroom')) return '/media/captures/sample_livingroom.jpg';
    if (fn.includes('kitchen')) return '/media/captures/sample_kitchen.jpg';
    if (fn.includes('entrance') || fn.includes('door')) return '/media/captures/sample_entrance.jpg';
    if (fn.includes('clip') || item.mode === 'VIDEO') return '/media/captures/sample_patrol_clip.mp4';
    return item.media?.filePath || '/media/captures/sample_livingroom.jpg';
  }, [blobCache]);

  // Load real captures from Backend API
  const loadCaptures = useCallback(async (targetPage = page, quiet = false) => {
    if (!houseId || !effectiveRobotId || useMock) return;
    if (!quiet) setLoading(true);
    setError(null);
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
      });
      setCaptures(res.items || []);
      setPage(res.page || 0);
      setTotalPages(res.totalPages || 1);
      setTotalElements(res.totalElements || 0);

      // Pre-fetch blob URLs for AVAILABLE items
      for (const item of res.items || []) {
        const mId = item.media?.id;
        if (mId && item.media?.uploadStatus === 'AVAILABLE' && !blobCacheRef.current[mId]) {
          captureApi.fetchMediaContentBlobUrl(mId)
            .then(url => {
              setBlobCache(prev => ({ ...prev, [mId]: url }));
            })
            .catch(() => { /* transient */ });
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (vi ? 'Lỗi tải danh sách capture.' : 'Failed to load captures.');
      if (!quiet) setError(msg);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [houseId, effectiveRobotId, useMock, page, pageSize, filterMode, filterStatus, getDateRange, debouncedSearch, vi]);

  useEffect(() => {
    if (!useMock && effectiveRobotId) {
      setPage(0);
      loadCaptures(0);
    }
  }, [houseId, effectiveRobotId, useMock, pageSize, filterMode, filterStatus, datePreset, fromDate, toDate, debouncedSearch]);

  // Auto-poll when there are in-flight captures in real mode
  useEffect(() => {
    if (useMock || !houseId || !effectiveRobotId) return;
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
  }, [useMock, houseId, robotId, captures, page, loadCaptures]);

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      (Object.values(blobCacheRef.current) as string[]).forEach(url => {
        try { URL.revokeObjectURL(url); } catch { /* ignore */ }
      });
    };
  }, []);

  const handleCancel = async (item: CaptureView) => {
    if (useMock) {
      showToast(vi ? 'Đã hủy yêu cầu capture (Mock).' : 'Canceled capture request (Mock).');
      return;
    }
    if (!houseId || !effectiveRobotId) return;
    setActionInProgress(item.requestId);
    try {
      await captureApi.cancelCapture(houseId, effectiveRobotId, item.requestId);
      showToast(vi ? 'Đã gửi yêu cầu hủy capture.' : 'Cancel request sent.');
      await loadCaptures(page, true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (vi ? 'Không thể hủy capture.' : 'Could not cancel capture.');
      showToast(msg);
      await loadCaptures(page, true);
    } finally {
      setActionInProgress(null);
    }
  };

  const handleDeleteVpsCopy = async (item: CaptureView) => {
    const mediaId = item.media?.id;
    if (!mediaId) return;
    if (useMock) {
      showToast(vi ? 'Đã xóa bản sao trên VPS (Mock). Bản trên Robot và AI không bị xóa.' : 'Deleted VPS copy (Mock).');
      setDeleteTarget(null);
      return;
    }
    setActionInProgress(item.requestId);
    try {
      await captureApi.deleteMedia(mediaId);
      showToast(vi ? 'Đã xóa bản sao trên VPS. Bản trên Robot không bị ảnh hưởng.' : 'Deleted VPS media copy.');
      setDeleteTarget(null);
      await loadCaptures(page, true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (vi ? 'Không thể xóa bản sao trên VPS.' : 'Could not delete VPS copy.');
      showToast(msg);
    } finally {
      setActionInProgress(null);
    }
  };

  const handleOpenViewer = async (item: CaptureView) => {
    const url = getItemMediaUrl(item);
    setSelectedItem({ view: item, url });
  };

  const handleDownload = async (item: CaptureView, event?: React.MouseEvent) => {
    event?.stopPropagation();
    if (useMock) {
      showToast(vi ? 'Đang chuẩn bị tải xuống bản ghi (Mock)...' : 'Downloading capture (Mock)...');
      const mockItem = item as MockCaptureItem;
      const url = mockItem.previewUrl || '';
      const a = document.createElement('a');
      a.href = url;
      a.download = item.media?.fileName || `mock-capture-${item.requestId.slice(0, 8)}.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    const mediaId = item.media?.id;
    const directUrl = item.media?.storageUrl || item.media?.filePath;
    let url = (mediaId ? blobCache[mediaId] : null) || directUrl;
    if (!url && mediaId) {
      try {
        setActionInProgress(item.requestId);
        url = await captureApi.fetchMediaContentBlobUrl(mediaId);
        setBlobCache(prev => ({ ...prev, [mediaId]: url }));
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : (vi ? 'Lỗi tải nội dung file.' : 'Download failed.');
        showToast(msg);
        return;
      } finally {
        setActionInProgress(null);
      }
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = item.media?.fileName || `hsmibot-media-${mediaId}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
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

  // Robot Capture Status badge
  const renderCaptureStatusBadge = (status: CaptureStatus, reason?: string | null) => {
    switch (status) {
      case 'QUEUED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
            <Clock className="h-3 w-3" />
            {vi ? 'Đang chờ' : 'Queued'}
          </span>
        );
      case 'CAPTURING':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20 animate-pulse">
            <Camera className="h-3 w-3" />
            {vi ? 'Đang ghi' : 'Capturing'}
          </span>
        );
      case 'LOCAL_READY':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700 ring-1 ring-inset ring-purple-600/20">
            <HardDrive className="h-3 w-3" />
            {vi ? 'Lưu trên Robot' : 'Saved on Robot'}
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
            <AlertTriangle className="h-3 w-3" />
            {vi ? 'Lỗi Robot' : 'Failed'}
          </span>
        );
      case 'CANCELED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-500/20">
            <XCircle className="h-3 w-3" />
            {reason === 'QUEUE_EXPIRED' ? (vi ? 'Hết hạn' : 'Expired') : (vi ? 'Đã hủy' : 'Canceled')}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-500/20">
            {status}
          </span>
        );
    }
  };

  // VPS Media Upload Status badge
  const renderUploadStatusBadge = (status?: MediaUploadStatus | null) => {
    switch (status) {
      case 'AVAILABLE':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            <CheckCircle2 className="h-3 w-3" />
            {vi ? 'Sẵn sàng trên VPS' : 'Available on VPS'}
          </span>
        );
      case 'UPLOADING':
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-600/20 animate-pulse">
            <Loader2 className="h-3 w-3 animate-spin" />
            {vi ? 'Đang tải lên' : 'Uploading'}
          </span>
        );
      case 'DELETED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-inset ring-slate-400/20">
            {vi ? 'Đã xóa bản VPS' : 'Deleted on VPS'}
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
            <AlertTriangle className="h-3 w-3" />
            {vi ? 'Lỗi upload VPS' : 'Upload Failed'}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-400 ring-1 ring-inset ring-slate-300">
            {vi ? 'Chưa lên VPS' : 'No VPS Copy'}
          </span>
        );
    }
  };

  const displayItems = useMock ? currentMockPageItems : captures;
  const currentTotalElements = useMock ? mockTotalElements : totalElements;
  const currentTotalPages = useMock ? mockTotalPages : totalPages;

  // Pagination page numbers generator
  const paginationPages = useMemo(() => {
    const pages: (number | 'ellipsis')[] = [];
    const maxVisible = 5;
    if (currentTotalPages <= maxVisible) {
      for (let i = 0; i < currentTotalPages; i++) pages.push(i);
    } else {
      pages.push(0);
      let start = Math.max(1, page - 1);
      let end = Math.min(currentTotalPages - 2, page + 1);
      if (page <= 2) {
        start = 1;
        end = 3;
      } else if (page >= currentTotalPages - 3) {
        start = currentTotalPages - 4;
        end = currentTotalPages - 2;
      }
      if (start > 1) pages.push('ellipsis');
      for (let i = start; i <= end; i++) pages.push(i);
      if (end < currentTotalPages - 2) pages.push('ellipsis');
      pages.push(currentTotalPages - 1);
    }
    return pages;
  }, [currentTotalPages, page]);

  return (
    <div className="space-y-6" data-testid="robot-capture-gallery">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-2xl animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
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
              {useMock && (
                <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700 border border-purple-200">
                  <Sparkles className="h-3 w-3" />
                  MOCK DEMO
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {vi
                ? `Tổng cộng ${currentTotalElements} bản ghi • Trang ${page + 1}/${currentTotalPages}`
                : `Total ${currentTotalElements} records • Page ${page + 1} of ${currentTotalPages}`}
            </p>
          </div>
        </div>

        {/* Right actions: Mock Toggle, View Mode Switch, Refresh */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Mock mode toggle button */}
          <button
            type="button"
            onClick={() => toggleMockMode()}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer border ${
              useMock
                ? 'bg-purple-50 text-purple-700 border-purple-300 shadow-2xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
            title={vi ? 'Bật/tắt dữ liệu mẫu thử nghiệm để kiểm tra phân trang & tìm kiếm' : 'Toggle mock data demo'}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{vi ? (useMock ? 'Dữ liệu mẫu: BẬT' : 'Dữ liệu mẫu: TẮT') : (useMock ? 'Mock: ON' : 'Mock: OFF')}</span>
          </button>

          {/* View mode toggle: Grid vs Table */}
          <div className="flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
              title={vi ? 'Dạng lưới thẻ ảnh' : 'Grid View'}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
              title={vi ? 'Dạng bảng chi tiết' : 'Table View'}
            >
              <List className="h-4 w-4" />
            </button>
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={() => loadCaptures(page)}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            <span>{vi ? 'Làm mới' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* 2. Search, Filter & Date Range Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center">
          {/* Search Input: spans 5 cols */}
          <div className="md:col-span-5 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={vi ? 'Tìm theo UUID, Media ID, tên file, khu vực, mã lỗi...' : 'Search by UUID, Media ID, location, error...'}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-9 text-xs font-medium text-slate-800 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                title={vi ? 'Xóa từ khóa' : 'Clear search'}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Mode Filter: spans 3 cols */}
          <div className="md:col-span-3">
            <select
              value={filterMode}
              onChange={e => { setFilterMode(e.target.value as any); setPage(0); }}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 py-2.5 px-3 text-xs font-semibold text-slate-700 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
            >
              <option value="ALL">{vi ? '📷 Tất cả chế độ (Ảnh & Video)' : '📷 All Modes (Photo & Video)'}</option>
              <option value="SNAPSHOT">{vi ? '📸 Chỉ Ảnh chụp (SNAPSHOT)' : '📸 Snapshots Only'}</option>
              <option value="VIDEO">{vi ? '🎥 Chỉ Đoạn Video (VIDEO)' : '🎥 Videos Only'}</option>
            </select>
          </div>

          {/* Status Filter: spans 4 cols */}
          <div className="md:col-span-4">
            <select
              value={filterStatus}
              onChange={e => { setFilterStatus(e.target.value); setPage(0); }}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 py-2.5 px-3 text-xs font-semibold text-slate-700 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
            >
              <option value="ALL">{vi ? '⚙️ Tất cả trạng thái' : '⚙️ All Statuses'}</option>
              <option value="AVAILABLE">{vi ? '🟢 Đã sẵn sàng trên VPS (AVAILABLE)' : '🟢 Available on VPS'}</option>
              <option value="LOCAL_READY">{vi ? '🟣 Đã lưu trên Robot (LOCAL_READY)' : '🟣 Local Ready on Robot'}</option>
              <option value="CAPTURING">{vi ? '🔵 Đang ghi nhận (CAPTURING)' : '🔵 Capturing'}</option>
              <option value="QUEUED">{vi ? '🟡 Chờ Robot claim (QUEUED)' : '🟡 Queued'}</option>
              <option value="FAILED">{vi ? '🔴 Thất bại (FAILED)' : '🔴 Failed'}</option>
              <option value="CANCELED">{vi ? '⚪ Đã hủy (CANCELED)' : '⚪ Canceled'}</option>
            </select>
          </div>
        </div>

        {/* Date presets and custom range */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 mr-1 flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {vi ? 'Thời gian:' : 'Time:'}
            </span>
            {(['ALL', 'TODAY', '7_DAYS', '30_DAYS', 'CUSTOM'] as const).map(preset => {
              const active = datePreset === preset;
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
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {labels[preset]}
                </button>
              );
            })}
          </div>

          {/* Custom Date Pickers (if CUSTOM is selected) */}
          {datePreset === 'CUSTOM' && (
            <div className="flex items-center gap-2 text-xs">
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
                <span className="text-[10px] font-bold text-slate-400">{vi ? 'Từ' : 'From'}:</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={e => { setFromDate(e.target.value); setPage(0); }}
                  className="bg-transparent font-medium text-slate-700 outline-none text-xs"
                />
              </div>
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
                <span className="text-[10px] font-bold text-slate-400">{vi ? 'Đến' : 'To'}:</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={e => { setToDate(e.target.value); setPage(0); }}
                  className="bg-transparent font-medium text-slate-700 outline-none text-xs"
                />
              </div>
            </div>
          )}

          {/* Reset Filters button */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 rounded-xl text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 transition cursor-pointer"
            >
              <FilterX className="h-3.5 w-3.5" />
              <span>{vi ? 'Đặt lại bộ lọc' : 'Reset filters'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Notice Banner when Real Database has 0 items but Mock is disabled */}
      {!useMock && totalElements === 0 && !loading && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-purple-50 via-indigo-50 to-blue-50 border border-purple-200 p-4 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-600 text-white shadow-xs shrink-0">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="font-bold text-slate-900">
                {vi ? 'Robot chưa ghi nhận ảnh hoặc video nào trong cơ sở dữ liệu thực.' : 'No media captured in real database yet.'}
              </p>
              <p className="text-slate-600 mt-0.5">
                {vi
                  ? 'Bật chế độ Dữ liệu mẫu (28 bản ghi) để kiểm tra giao diện phân trang, tìm kiếm và xem trước hình ảnh ngay lập tức.'
                  : 'Turn on Mock Mode (28 items) to test pagination, search, and preview gallery immediately.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => toggleMockMode(true)}
            className="rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-purple-700 transition cursor-pointer shrink-0"
          >
            {vi ? 'Bật Dữ Liệu Mẫu (28 bản ghi)' : 'Enable Mock Mode (28 items)'}
          </button>
        </div>
      )}

      {/* 4. Error Message */}
      {error && !useMock && (
        <div className="flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs font-semibold text-rose-800">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 5. Loading State */}
      {loading && !useMock && (
        <div className="flex flex-col items-center justify-center py-16 text-slate-500 space-y-3">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="text-xs font-semibold">{vi ? 'Đang tải danh sách bản ghi...' : 'Loading captures...'}</p>
        </div>
      )}

      {/* 6. Empty State */}
      {!loading && displayItems.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400 mb-4">
            <Images className="h-8 w-8" />
          </div>
          <h3 className="text-sm font-bold text-slate-800 mb-1">
            {hasActiveFilters
              ? (vi ? 'Không tìm thấy bản ghi phù hợp với bộ lọc' : 'No records match your filters')
              : (vi ? 'Chưa có ảnh hoặc video nào được ghi nhận từ Robot.' : 'No captures recorded from the Robot yet.')}
          </h3>
          <p className="max-w-md text-xs text-slate-500 mb-4">
            {hasActiveFilters
              ? (vi ? 'Hãy thử thay đổi từ khóa tìm kiếm hoặc đặt lại các bộ lọc ngày/trạng thái.' : 'Try adjusting your search query or reset date/status filters.')
              : (vi ? 'Khi Robot thực hiện chụp ảnh, quay video độc lập hoặc tuần tra phát hiện đối tượng, các bằng chứng hình ảnh sẽ hiển thị tại đây.' : 'When the robot captures media or runs patrol missions, records will appear here.')}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetAllFilters}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition cursor-pointer"
            >
              {vi ? 'Xóa toàn bộ bộ lọc' : 'Clear all filters'}
            </button>
          ) : !useMock && (
            <button
              type="button"
              onClick={() => toggleMockMode(true)}
              className="rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-purple-700 transition cursor-pointer"
            >
              {vi ? 'Bật dữ liệu mẫu để trải nghiệm' : 'Try with mock data'}
            </button>
          )}
        </div>
      )}

      {/* 7. Content Area: Grid View */}
      {viewMode === 'grid' && displayItems.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {displayItems.map((item) => {
            const isVideo = item.mode === 'VIDEO';
            const mediaId = item.media?.id;
            const isAvailableOnVps = item.media?.uploadStatus === 'AVAILABLE';
            const isLocalReadyOnRobot = item.captureStatus === 'LOCAL_READY';
            const thumbnailSrc = getItemMediaUrl(item);
            const isActing = actionInProgress === item.requestId;

            return (
              <div
                key={item.requestId}
                className="group relative flex flex-col rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-2xs hover:shadow-md hover:border-slate-300 transition-all duration-200"
              >
                {/* Thumbnail Header Area */}
                <div
                  onClick={() => (thumbnailSrc || isAvailableOnVps) && handleOpenViewer(item)}
                  className={`relative aspect-video w-full bg-slate-950 flex items-center justify-center overflow-hidden ${
                    thumbnailSrc || isAvailableOnVps ? 'cursor-pointer' : ''
                  }`}
                >
                  {thumbnailSrc ? (
                    <img
                      src={thumbnailSrc}
                      alt={item.media?.fileName || item.requestId}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-slate-500 p-4 text-center">
                      {isVideo ? <Film className="h-8 w-8 text-slate-600" /> : <Camera className="h-8 w-8 text-slate-600" />}
                      <span className="text-[10px] font-semibold">
                        {isAvailableOnVps ? (vi ? 'Nhấn để tải xem' : 'Click to load') : (vi ? 'Chưa tải lên VPS' : 'No VPS preview')}
                      </span>
                    </div>
                  )}

                  {/* Mode Badge (Top-left) */}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1 rounded-xl bg-slate-900/80 backdrop-blur-md px-2 py-1 text-[10px] font-bold text-white shadow-xs">
                    {isVideo ? <Video className="h-3 w-3 text-amber-400" /> : <Camera className="h-3 w-3 text-sky-400" />}
                    <span>{isVideo ? `VIDEO ${item.durationSeconds || item.localManifest?.durationSeconds ? `${Math.round(item.durationSeconds || item.localManifest?.durationSeconds || 0)}s` : ''}` : 'SNAPSHOT'}</span>
                  </div>

                  {/* Quick Action Preview Overlay */}
                  {(thumbnailSrc || isAvailableOnVps) && (
                    <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <span className="flex items-center gap-1 rounded-xl bg-white/90 backdrop-blur-sm px-3 py-1.5 text-xs font-bold text-slate-900 shadow-lg">
                        <Eye className="h-3.5 w-3.5" />
                        {vi ? 'Xem chi tiết' : 'Preview'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Card Body */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    {/* Timestamp & Origin */}
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                      <span className="font-semibold">{formatTimestamp(item.createdAt)}</span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                        {item.origin === 'ROBOT' ? <Bot className="h-3 w-3 text-indigo-500" /> : <User className="h-3 w-3 text-emerald-500" />}
                        {item.origin === 'ROBOT' ? (vi ? 'Robot' : 'Robot') : (vi ? 'Người dùng' : 'User')}
                      </span>
                    </div>

                    {/* Location Name or Media ID */}
                    <p className="text-xs font-bold text-slate-800 line-clamp-1" title={item.requestId}>
                      {getItemLocation(item)}
                    </p>

                    {/* Dual Statuses: Robot & VPS */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {renderCaptureStatusBadge(item.captureStatus, item.cancellationReason)}
                      {renderUploadStatusBadge(item.media?.uploadStatus)}
                    </div>

                    {/* File Size details */}
                    <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-slate-400">
                      <span>{formatBytes(item.media?.fileSize || item.localManifest?.sizeBytes)}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(item.requestId)}
                        className="inline-flex items-center gap-0.5 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                        title={item.requestId}
                      >
                        {copiedId === item.requestId ? <Check className="h-2.5 w-2.5 text-emerald-600" /> : <Copy className="h-2.5 w-2.5" />}
                        <span>{item.requestId.slice(0, 8)}...</span>
                      </button>
                    </div>
                  </div>

                  {/* Card Actions Footer */}
                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenViewer(item)}
                      disabled={isActing}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200/80 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition cursor-pointer disabled:opacity-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{vi ? 'Xem' : 'View'}</span>
                    </button>

                    {(isAvailableOnVps || useMock) && (
                      <button
                        type="button"
                        onClick={e => handleDownload(item, e)}
                        disabled={isActing}
                        className="inline-flex items-center justify-center rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-blue-600 p-2 text-slate-600 transition cursor-pointer disabled:opacity-50"
                        title={vi ? 'Tải xuống bản ghi' : 'Download capture'}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {isOwner && (isAvailableOnVps || useMock) && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        disabled={isActing}
                        className="inline-flex items-center justify-center rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 p-2 text-slate-600 transition cursor-pointer disabled:opacity-50"
                        title={vi ? 'Xóa bản lưu trên VPS' : 'Delete VPS copy'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {item.captureStatus === 'QUEUED' && (
                      <button
                        type="button"
                        onClick={() => handleCancel(item)}
                        disabled={isActing}
                        className="rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 px-2 py-1 text-[11px] font-bold text-slate-600 transition cursor-pointer"
                        title={vi ? 'Hủy capture đang chờ' : 'Cancel queued capture'}
                      >
                        {vi ? 'Hủy' : 'Cancel'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 8. Content Area: Table View */}
      {viewMode === 'table' && displayItems.length > 0 && (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3.5">{vi ? 'Xem trước' : 'Preview'}</th>
                  <th scope="col" className="px-4 py-3.5">{vi ? 'Thời điểm' : 'Timestamp'}</th>
                  <th scope="col" className="px-4 py-3.5">{vi ? 'Chế độ' : 'Mode'}</th>
                  <th scope="col" className="px-4 py-3.5">{vi ? 'Khu vực / Nguồn' : 'Location / Origin'}</th>
                  <th scope="col" className="px-4 py-3.5">{vi ? 'Trạng thái Robot' : 'Robot Status'}</th>
                  <th scope="col" className="px-4 py-3.5">{vi ? 'Trạng thái VPS' : 'VPS Status'}</th>
                  <th scope="col" className="px-4 py-3.5">{vi ? 'Kích thước' : 'Size'}</th>
                  <th scope="col" className="px-4 py-3.5 text-right">{vi ? 'Thao tác' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                {displayItems.map((item) => {
                  const isVideo = item.mode === 'VIDEO';
                  const isAvailableOnVps = item.media?.uploadStatus === 'AVAILABLE';
                  const thumbnailSrc = getItemMediaUrl(item);
                  const isActing = actionInProgress === item.requestId;

                  return (
                    <tr key={item.requestId} className="hover:bg-slate-50/80 transition-colors">
                      {/* Thumbnail Preview */}
                      <td className="px-4 py-3">
                        <div
                          onClick={() => (thumbnailSrc || isAvailableOnVps) && handleOpenViewer(item)}
                          className={`h-10 w-16 rounded-xl bg-slate-900 overflow-hidden flex items-center justify-center shrink-0 ${
                            thumbnailSrc || isAvailableOnVps ? 'cursor-pointer hover:ring-2 hover:ring-blue-500' : ''
                          }`}
                        >
                          {thumbnailSrc ? (
                            <img src={thumbnailSrc} alt="" className="h-full w-full object-cover" />
                          ) : (
                            isVideo ? <Film className="h-4 w-4 text-slate-500" /> : <Camera className="h-4 w-4 text-slate-500" />
                          )}
                        </div>
                      </td>

                      {/* Timestamp */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-slate-900">{formatTimestamp(item.createdAt)}</span>
                      </td>

                      {/* Mode */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-800">
                          {isVideo ? <Video className="h-3 w-3 text-amber-500" /> : <Camera className="h-3 w-3 text-sky-500" />}
                          {isVideo ? `VIDEO (${item.durationSeconds || item.localManifest?.durationSeconds || 5}s)` : 'SNAPSHOT'}
                        </span>
                      </td>

                      {/* Location / Origin */}
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-800">
                            {getItemLocation(item)}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {item.origin === 'ROBOT' ? (vi ? 'Robot tuần tra' : 'Robot autonomous') : (vi ? 'Người dùng yêu cầu' : 'User requested')}
                          </span>
                        </div>
                      </td>

                      {/* Robot Status */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {renderCaptureStatusBadge(item.captureStatus, item.cancellationReason)}
                      </td>

                      {/* VPS Status */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {renderUploadStatusBadge(item.media?.uploadStatus)}
                      </td>

                      {/* Size */}
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-slate-500">
                        {formatBytes(item.media?.fileSize || item.localManifest?.sizeBytes)}
                      </td>

                      {/* Action buttons */}
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenViewer(item)}
                            disabled={isActing}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                            title={vi ? 'Xem chi tiết' : 'Preview'}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {(isAvailableOnVps || useMock) && (
                            <button
                              type="button"
                              onClick={e => handleDownload(item, e)}
                              disabled={isActing}
                              className="p-1.5 rounded-lg text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                              title={vi ? 'Tải xuống' : 'Download'}
                            >
                              <Download className="h-4 w-4" />
                            </button>
                          )}
                          {isOwner && (isAvailableOnVps || useMock) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              disabled={isActing}
                              className="p-1.5 rounded-lg text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              title={vi ? 'Xóa bản VPS' : 'Delete VPS copy'}
                            >
                              <Trash2 className="h-4 w-4" />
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

      {/* 9. Pagination Toolbar (Bottom) */}
      {currentTotalElements > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-2xs">
          {/* Left: Summary text */}
          <div className="text-xs text-slate-500">
            {vi ? (
              <span>
                Hiển thị <span className="font-bold text-slate-800">{page * pageSize + 1}</span> - <span className="font-bold text-slate-800">{Math.min(currentTotalElements, (page + 1) * pageSize)}</span> trong tổng số <span className="font-bold text-slate-800">{currentTotalElements}</span> bản ghi
              </span>
            ) : (
              <span>
                Showing <span className="font-bold text-slate-800">{page * pageSize + 1}</span> - <span className="font-bold text-slate-800">{Math.min(currentTotalElements, (page + 1) * pageSize)}</span> of <span className="font-bold text-slate-800">{currentTotalElements}</span> records
              </span>
            )}
          </div>

          {/* Middle: Page Size Selector */}
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-medium">{vi ? 'Hiển thị:' : 'Show:'}</span>
            <select
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 px-2.5 text-xs font-bold text-slate-700 outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value={12}>12 {vi ? 'mục/trang' : '/page'}</option>
              <option value={24}>24 {vi ? 'mục/trang' : '/page'}</option>
              <option value={48}>48 {vi ? 'mục/trang' : '/page'}</option>
            </select>
          </div>

          {/* Right: Page Navigation */}
          <div className="flex items-center gap-1">
            {/* First Page */}
            <button
              type="button"
              onClick={() => setPage(0)}
              disabled={page === 0}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              title={vi ? 'Trang đầu' : 'First page'}
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>

            {/* Previous Page */}
            <button
              type="button"
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              title={vi ? 'Trang trước' : 'Previous page'}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            {/* Page number buttons */}
            {paginationPages.map((pageNum, idx) => {
              if (pageNum === 'ellipsis') {
                return (
                  <span key={`ellipsis-${idx}`} className="px-2 text-xs font-bold text-slate-400 select-none">
                    ...
                  </span>
                );
              }
              const isActive = pageNum === page;
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setPage(pageNum)}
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
              onClick={() => setPage(p => Math.min(currentTotalPages - 1, p + 1))}
              disabled={page >= currentTotalPages - 1}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              title={vi ? 'Trang sau' : 'Next page'}
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {/* Last Page */}
            <button
              type="button"
              onClick={() => setPage(currentTotalPages - 1)}
              disabled={page >= currentTotalPages - 1}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              title={vi ? 'Trang cuối' : 'Last page'}
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 10. Modal Full-Screen Viewer */}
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
            <div className="relative flex-1 bg-black flex items-center justify-center min-h-[320px] lg:min-h-[500px]">
              {selectedItem.view.mode === 'VIDEO' ? (
                <div className="relative w-full h-full flex flex-col items-center justify-center p-4">
                  {selectedItem.url.startsWith('data:image') ? (
                    <img src={selectedItem.url} alt="" className="max-h-[70vh] max-w-full object-contain" />
                  ) : (
                    <video
                      src={selectedItem.url}
                      controls
                      autoPlay
                      className="max-h-[70vh] max-w-full object-contain rounded-xl"
                    />
                  )}
                  <span className="absolute bottom-4 left-4 rounded-md bg-slate-900/80 px-2 py-1 text-[11px] font-bold text-white">
                    {vi ? `Video thời lượng ${selectedItem.view.durationSeconds || selectedItem.view.localManifest?.durationSeconds || 5}s` : 'Video Recording'}
                  </span>
                </div>
              ) : (
                <img
                  src={selectedItem.url}
                  alt={selectedItem.view.requestId}
                  className="max-h-[75vh] max-w-full object-contain"
                />
              )}
            </div>

            {/* Right: Detailed Metadata & Actions Panel */}
            <div className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-900 p-6 flex flex-col justify-between text-slate-200 overflow-y-auto">
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {vi ? 'Thông Tin Bản Ghi' : 'Capture Details'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Status Badges */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">{vi ? 'Robot' : 'Robot'}:</span>
                    {renderCaptureStatusBadge(selectedItem.view.captureStatus, selectedItem.view.cancellationReason)}
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">VPS:</span>
                    {renderUploadStatusBadge(selectedItem.view.media?.uploadStatus)}
                  </div>
                </div>

                {/* Metadata Items */}
                <div className="space-y-2.5 pt-3 border-t border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{vi ? 'Thời điểm chụp' : 'Timestamp'}</span>
                    <span className="font-semibold text-slate-100">{formatTimestamp(selectedItem.view.createdAt)}</span>
                  </div>

                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{vi ? 'Chế độ' : 'Mode'}</span>
                    <span className="font-semibold text-slate-100">
                      {selectedItem.view.mode === 'VIDEO' ? 'VIDEO (MP4)' : 'SNAPSHOT (JPEG)'}
                    </span>
                  </div>

                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{vi ? 'Kích thước file' : 'File Size'}</span>
                    <span className="font-mono text-slate-100">
                      {formatBytes(selectedItem.view.media?.fileSize || selectedItem.view.localManifest?.sizeBytes)}
                    </span>
                  </div>

                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{vi ? 'Mã yêu cầu (UUID)' : 'Request ID'}</span>
                    <div className="flex items-center justify-between bg-slate-950 p-2 rounded-xl mt-1">
                      <span className="font-mono text-[10px] text-slate-300 truncate mr-2">{selectedItem.view.requestId}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(selectedItem.view.requestId)}
                        className="text-slate-400 hover:text-white transition cursor-pointer"
                        title={vi ? 'Sao chép UUID' : 'Copy UUID'}
                      >
                        {copiedId === selectedItem.view.requestId ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>

                  {selectedItem.view.localManifest?.sha256 && (
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">SHA-256</span>
                      <span className="font-mono text-[9px] text-slate-400 break-all bg-slate-950 p-2 rounded-xl block mt-1">
                        {selectedItem.view.localManifest.sha256}
                      </span>
                    </div>
                  )}

                  {selectedItem.view.errorCode && (
                    <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-xs">
                      <span className="font-bold block">{vi ? 'Mã lỗi Robot:' : 'Error Code:'}</span>
                      <span className="font-mono text-[11px]">{selectedItem.view.errorCode}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Actions Bottom Bar */}
              <div className="space-y-2 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={e => handleDownload(selectedItem.view, e)}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 py-2.5 px-4 text-xs font-bold text-white shadow-md transition cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{vi ? 'Tải bản ghi về máy' : 'Download Media File'}</span>
                </button>

                {isOwner && (selectedItem.view.media?.uploadStatus === 'AVAILABLE' || useMock) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteTarget(selectedItem.view);
                      setSelectedItem(null);
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800 py-2 px-4 text-xs font-bold text-rose-300 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{vi ? 'Xóa bản trên VPS' : 'Delete VPS Copy'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 11. Modal Confirmation for Deleting VPS Copy */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {vi ? 'Xác nhận xóa bản sao trên VPS?' : 'Delete VPS media copy?'}
                </h3>
                <p className="text-xs text-slate-500">
                  Media ID: #{deleteTarget.media?.id}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-amber-50 border border-amber-200 p-3 rounded-2xl">
              {vi
                ? 'Thao tác này chỉ xóa bản lưu trên máy chủ VPS để tiết kiệm dung lượng. Bản gốc trên Robot và dữ liệu bằng chứng AI không bị xóa.'
                : 'This deletes the cloud VPS copy only. The original on the Robot and AI evidence are preserved.'}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                {vi ? 'Đóng' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteVpsCopy(deleteTarget)}
                disabled={actionInProgress === deleteTarget.requestId}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 transition cursor-pointer disabled:opacity-50"
              >
                {vi ? 'Xác nhận xóa' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
