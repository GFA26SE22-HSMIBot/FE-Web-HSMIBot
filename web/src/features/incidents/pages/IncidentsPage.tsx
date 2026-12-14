import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Search,
  ShieldAlert,
  AlertTriangle,
  Info,
  CheckCircle2,
  X,
  RefreshCw,
  Download,
  Eye,
  Check,
  CheckSquare,
  Square,
  RotateCcw,
  Calendar,
  Image as ImageIcon,
  Video as VideoIcon,
  Bell,
  Clock,
  Radio,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Wind,
  CloudFog,
  Flame,
  Thermometer,
  Droplets,
  Activity
} from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { formatDateTime, parseBackendDate } from '../../../utils/dateTime';
import {
  alertApi,
  AlertResponse,
  MediaResponse,
  ListAlertsParams
} from '../../../services/alertApi';
import { getCachedIncidentsSeed } from '../../../services/houseDataCaches';
import { HouseDetail } from '../../../services/houseApi';
import { REALTIME_EVENT, REALTIME_RESYNC, RealtimeEvent } from '../../../services/realtimeClient';
import { sanitizeAlertMessageForDisplay, shouldHideAlertLocation } from '../../../services/alertNotifications';
import { downloadIncidentsCsv } from '../utils/incidentExport';

interface IncidentsViewProps {
  lang?: string;
  selectedHouse?: HouseDetail | null;
  incidents?: any[];
  onResolveIncident?: (id: string) => void;
  onDispatchRobot?: (incident: any) => void;
  initialAlertId?: number | null;
  initialAlert?: AlertResponse | null;
  onClearInitialAlertId?: () => void;
}


export const INCIDENTS_PAGE_SIZE = 12;

const getInitialAlertsCache = (houseId?: number): { list: AlertResponse[]; total: number; pages: number } => {
  if (houseId) {
    const memSeed = getCachedIncidentsSeed(houseId);
    if (memSeed && memSeed.content.length > 0) {
      return {
        list: memSeed.content.slice(0, INCIDENTS_PAGE_SIZE),
        total: memSeed.totalElements,
        pages: memSeed.totalPages,
      };
    }
  }
  try {
    const key = `hsmibot_alerts_cache_${houseId || 'default'}`;
    const cached = typeof window !== 'undefined' ? (sessionStorage.getItem(key) || localStorage.getItem(key)) : null;
    if (cached) {
      const parsed = JSON.parse(cached);
      if (
        Array.isArray(parsed?.content) &&
        parsed.content.length > 0 &&
        parsed?.pageSize === INCIDENTS_PAGE_SIZE
      ) {
        return {
          list: parsed.content.slice(0, INCIDENTS_PAGE_SIZE),
          total: parsed.totalElements ?? parsed.content.length,
          pages: Math.max(1, parsed.totalPages || 1)
        };
      }
    }
  } catch {}
  return { list: [], total: 0, pages: 1 };
};

/** Human-readable alert type for Nhật ký sự cố badges. */
export const formatAlertTypeLabel = (type: string, vi: boolean): string => {
  const key = (type || '').toUpperCase();
  if (key === 'UNKNOWN_PERSON') return vi ? 'Người lạ' : 'Stranger';
  if (key === 'PERSON_DETECTED') return vi ? 'Phát hiện người' : 'Person detected';
  if (key === 'FIRE_DETECTED' || key === 'FIRE') return vi ? 'Cháy' : 'Fire';
  if (key === 'FIRE_RISK_DETECTED') return vi ? 'Nguy cơ cháy' : 'Fire Risk';
  if (key === 'SMOKE_DETECTED' || key === 'SMOKE' || key === 'SMOKE_ANOMALY') return vi ? 'Khói' : 'Smoke';
  if (key === 'SMOKE_PPM_HIGH') return vi ? 'Khói & Khí gas cao' : 'High MQ-2 Smoke (ppm)';
  if (key === 'AIR_QUALITY_POOR' || key === 'AIR_QUALITY') return vi ? 'Không khí xấu' : 'Poor Air Quality';
  if (key === 'AIR_QUALITY_PPM_HIGH') return vi ? 'Chất lượng không khí kém' : 'High MQ-135 Gas (ppm)';
  if (key === 'TEMPERATURE_HIGH' || key === 'TEMPERATURE' || key === 'HIGH_TEMPERATURE') return vi ? 'Nhiệt độ cao' : 'High Temperature';
  if (key === 'HUMIDITY_HIGH' || key === 'HUMIDITY' || key === 'HIGH_HUMIDITY') return vi ? 'Độ ẩm cao' : 'High Humidity';
  if (key === 'GAS' || key === 'GAS_LEAK' || key === 'GAS_ANOMALY') return vi ? 'Khí Gas' : 'Gas Leak';
  if (key === 'ENVIRONMENTAL') return vi ? 'Môi trường' : 'Environmental';
  if (key === 'ENVIRONMENT_SENSOR_OFFLINE') return vi ? 'Mất kết nối cảm biến' : 'Sensor Offline';
  if (key === 'SENSOR_UNAVAILABLE') return vi ? 'Cảm biến không đọc được' : 'Sensor Unavailable';
  if (key === 'INTRUSION') return vi ? 'Xâm nhập' : 'Intrusion';
  if (key === 'OBSTACLE') return vi ? 'Vật cản' : 'Obstacle';
  if (key === 'PATROL_ALL_BLOCKED') return vi ? 'Tuần tra bị chặn' : 'Patrol Blocked';
  if (key === 'PATH_BLOCKED') return vi ? 'Đường tới đích bị chặn' : 'Path Blocked';
  if (key === 'STUCK_NO_ESCAPE') return vi ? 'Robot bị kẹt' : 'Robot Stuck';
  if (key === 'NAVIGATION_EXECUTION_TIMEOUT') return vi ? 'Quá thời gian di chuyển' : 'Navigation Timeout';
  if (key.startsWith('PATROL_')) return vi ? 'Tuần tra' : 'Patrol';
  if (key === 'SENSOR_ANOMALY') return vi ? 'Bất thường cảm biến' : 'Sensor Anomaly';
  if (key === 'ROBOT_STATUS') return vi ? 'Trạng thái robot' : 'Robot Status';
  if (key === 'SYSTEM') return vi ? 'Hệ thống' : 'System';
  return vi ? 'Cảnh báo hệ thống' : (type || '—');
};

const formatCategoryLabel = (category?: string | null, vi = true): string => {
  const key = (category || '').toUpperCase();
  if (!key) return '';
  if (key === 'FIRE_SAFETY') return vi ? 'An toàn cháy nổ' : 'Fire Safety';
  if (key === 'INTRUSION') return vi ? 'An ninh xâm nhập' : 'Intrusion';
  if (key === 'ENVIRONMENTAL') return vi ? 'Môi trường' : 'Environmental';
  if (key === 'SECURITY') return vi ? 'An ninh' : 'Security';
  if (key === 'PATROL') return vi ? 'Tuần tra' : 'Patrol';
  if (key === 'NAVIGATION') return vi ? 'Di chuyển' : 'Navigation';
  if (key === 'SYSTEM') return vi ? 'Hệ thống' : 'System';
  return vi ? 'Cảnh báo khác' : category!;
};

export const isOpenAlertStatus = (status?: string | null): boolean => {
  const s = (status || '').toUpperCase();
  return s === 'OPEN' || s === 'ACTIVE';
};

export const normalizeAlertStatusKey = (
  status?: string | null,
): 'OPEN' | 'RESOLVED' | 'ACKNOWLEDGED' | 'OTHER' => {
  const s = (status || '').toUpperCase();
  if (s === 'OPEN' || s === 'ACTIVE') return 'OPEN';
  if (s === 'RESOLVED') return 'RESOLVED';
  if (s === 'ACKNOWLEDGED') return 'ACKNOWLEDGED';
  return 'OTHER';
};

export const normalizeAlertSeverityKey = (
  severity?: string | null,
): 'CRITICAL' | 'HIGH' | 'WARNING' | 'MEDIUM' | 'LOW' | 'INFO' => {
  const s = (severity || '').toUpperCase();
  if (s === 'CRITICAL' || s === 'DANGER') return 'CRITICAL';
  if (s === 'HIGH') return 'HIGH';
  if (s === 'WARNING') return 'WARNING';
  if (s === 'MEDIUM') return 'MEDIUM';
  if (s === 'LOW') return 'LOW';
  return 'INFO';
};

export const resolveCardPlaceholderMeta = (alert: Pick<AlertResponse, 'type' | 'evidence'>, vi: boolean) => {
  const key = (alert.type || '').toUpperCase();
  const evidenceItems = alert.evidence || [];
  const pendingOrUploading = evidenceItems.some(ev => {
    const st = (ev.uploadStatus || '').toUpperCase();
    return st === 'PENDING' || st === 'UPLOADING';
  });
  const failedOrMissing = evidenceItems.some(ev => {
    const st = (ev.uploadStatus || '').toUpperCase();
    return st === 'FAILED' || st === 'MISSING' || st === 'DELETED';
  });

  if (key === 'ENVIRONMENT_SENSOR_OFFLINE' || key === 'SENSOR_UNAVAILABLE') {
    return {
      Icon: Activity,
      label: vi ? 'Cảm biến không phản hồi' : 'Sensor Offline / Unavailable',
      accentClass: 'text-amber-600 border-amber-200/80',
    };
  }
  if (key.includes('SMOKE')) {
    return {
      Icon: CloudFog,
      label: vi ? 'Cảnh báo cảm biến khói' : 'Smoke Sensor Alert',
      accentClass: 'text-orange-600 border-orange-200/80',
    };
  }
  if (key.includes('AIR_QUALITY') || key.includes('AIR')) {
    return {
      Icon: Wind,
      label: vi ? 'Cảnh báo chất lượng không khí' : 'Air Quality Sensor Alert',
      accentClass: 'text-sky-600 border-sky-200/80',
    };
  }
  if (key.includes('TEMP')) {
    return {
      Icon: Thermometer,
      label: vi ? 'Cảnh báo nhiệt độ' : 'Temperature Sensor Alert',
      accentClass: 'text-amber-600 border-amber-200/80',
    };
  }
  if (key.includes('HUMID')) {
    return {
      Icon: Droplets,
      label: vi ? 'Cảnh báo độ ẩm' : 'Humidity Sensor Alert',
      accentClass: 'text-cyan-600 border-cyan-200/80',
    };
  }
  if (key.includes('GAS')) {
    return {
      Icon: Flame,
      label: vi ? 'Cảnh báo khí gas / cháy' : 'Gas & Fire Sensor Alert',
      accentClass: 'text-rose-600 border-rose-200/80',
    };
  }
  if (key.includes('FIRE')) {
    return {
      Icon: Flame,
      label: pendingOrUploading
        ? (vi ? 'Cháy · Ảnh đang chờ đồng bộ' : 'Fire · Media pending upload')
        : (vi ? 'Cảnh báo phát hiện cháy' : 'Fire Detection Alert'),
      accentClass: 'text-rose-600 border-rose-200/80',
    };
  }
  if (
    key === 'UNKNOWN_PERSON' ||
    key === 'PERSON_DETECTED' ||
    key === 'INTRUSION' ||
    evidenceItems.length > 0
  ) {
    return {
      Icon: ImageIcon,
      label: pendingOrUploading
        ? (vi ? 'Ảnh đang được tải lên hệ thống' : 'Image upload pending on server')
        : failedOrMissing
        ? (vi ? 'Không tải được ảnh sự cố' : 'Failed to load incident image')
        : (vi ? 'Chưa có ảnh camera đính kèm' : 'No camera snapshot attached'),
      accentClass: 'text-slate-500 border-slate-200/80',
    };
  }
  if (
    key.startsWith('PATROL_') ||
    key === 'PATH_BLOCKED' ||
    key === 'STUCK_NO_ESCAPE' ||
    key === 'NAVIGATION_EXECUTION_TIMEOUT' ||
    key === 'OBSTACLE' ||
    key === 'ROBOT_STATUS' ||
    key === 'SYSTEM'
  ) {
    return {
      Icon: ShieldAlert,
      label: vi ? 'Cảnh báo vận hành Robot' : 'Robot Operation Alert',
      accentClass: 'text-indigo-600 border-indigo-200/80',
    };
  }
  return {
    Icon: Activity,
    label: vi ? 'Cảnh báo cảm biến môi trường' : 'Environment Sensor Alert',
    accentClass: 'text-slate-600 border-slate-200/80',
  };
};

const formatSourceLabel = (source?: string, vi = true): string => {
  const s = (source || '').toUpperCase();
  if (s === 'ROBOT') return vi ? 'Robot tuần tra' : 'Patrol Robot';
  if (s === 'SENSOR') return vi ? 'Cảm biến môi trường' : 'Sensor';
  if (s === 'MISSION') return vi ? 'Nhiệm vụ tuần tra' : 'Patrol Mission';
  if (s === 'SYSTEM') return vi ? 'Hệ thống tự động' : 'System';
  if (s === 'MANUAL') return vi ? 'Người dùng' : 'Manual';
  return source || (vi ? 'Robot tuần tra' : 'Patrol Robot');
};

const formatUploadStatusLabel = (status?: string, vi = true): string => {
  const s = (status || '').toUpperCase();
  if (s === 'AVAILABLE') return vi ? 'Đã lưu trữ' : 'Available';
  if (s === 'PENDING' || s === 'UPLOADING') return vi ? 'Đang tải lên' : 'Uploading';
  if (s === 'FAILED') return vi ? 'Lỗi tải lên' : 'Upload Failed';
  if (s === 'MISSING') return vi ? 'Chưa có tệp' : 'File Missing';
  return status || '';
};

interface IncidentPageCacheEntry<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  fetchedAt: number;
}
const ALERT_PAGE_CACHE_TTL_MS = 30_000;
const incidentsAlertPageCache = new Map<string, IncidentPageCacheEntry<AlertResponse>>();
const incidentsAlertPagePrefetches = new Map<string, Promise<IncidentPageCacheEntry<AlertResponse> | null>>();
const incidentsHouseCacheGeneration = new Map<string, number>();
const cardThumbnailCache = new Map<number, string>();
const mediaPlayableUrlCache = new Map<number, string>();

function clearIncidentsCachesForHouse(houseId: number | undefined) {
  const prefix = `${houseId || 'default'}_`;
  const houseKey = String(houseId || 'default');
  incidentsHouseCacheGeneration.set(houseKey, (incidentsHouseCacheGeneration.get(houseKey) ?? 0) + 1);
  for (const key of [...incidentsAlertPageCache.keys()]) {
    if (key.startsWith(prefix)) incidentsAlertPageCache.delete(key);
  }
  for (const key of [...incidentsAlertPagePrefetches.keys()]) {
    if (key.startsWith(prefix)) incidentsAlertPagePrefetches.delete(key);
  }
}

const RECENT_PENDING_WINDOW_MS = 2 * 60 * 1000;

function isRecentAlert(createdAt?: string | null): boolean {
  if (!createdAt) return false;
  const parsed = Date.parse(createdAt);
  return Number.isFinite(parsed) && Date.now() - parsed < RECENT_PENDING_WINDOW_MS;
}

type AlertMediaExpectation = 'IMAGE' | 'PENDING_IMAGE' | 'VIDEO' | 'NONE' | 'UNKNOWN';

function getPrimaryImageThumbnailPath(alert: AlertResponse): string | null {
  const imgEv = alert.evidence?.find(ev => ev.mediaType === 'IMAGE');
  if (!imgEv) return null;
  const status = (imgEv.uploadStatus || '').toUpperCase();
  if (status !== 'AVAILABLE' && status) return null;
  return imgEv.thumbnailUrl || `/api/media/${imgEv.mediaId}/thumbnail`;
}

function classifyAlertMedia(alert: AlertResponse): AlertMediaExpectation {
  const items = alert.evidence;
  if (items === undefined) return 'UNKNOWN';
  if (!Array.isArray(items) || items.length === 0) return 'NONE';

  const imgEv = items.find(ev => ev.mediaType === 'IMAGE');
  if (imgEv) {
    const status = (imgEv.uploadStatus || '').toUpperCase();
    if (status === 'AVAILABLE' || !status) return 'IMAGE';
    if ((status === 'PENDING' || status === 'UPLOADING') && isRecentAlert(alert.createdAt)) {
      return 'PENDING_IMAGE';
    }
    return 'NONE';
  }

  const videoEv = items.find(ev => ev.mediaType === 'VIDEO');
  if (videoEv) {
    const status = (videoEv.uploadStatus || '').toUpperCase();
    if (status === 'AVAILABLE' || !status) return 'VIDEO';
  }
  return 'NONE';
}

interface AlertCardHeaderProps {
  alert: AlertResponse;
  eager?: boolean;
  vi: boolean;
  isUnread: boolean;
  severityBadge: React.ReactNode;
  typeLabel: string;
  readLabel: string;
  readTitle: string;
  isTogglingRead?: boolean;
  onToggleRead: (e: React.MouseEvent) => void;
}

const AlertCardHeader: React.FC<AlertCardHeaderProps> = ({
  alert,
  eager = false,
  vi,
  isUnread,
  severityBadge,
  typeLabel,
  readLabel,
  readTitle,
  isTogglingRead = false,
  onToggleRead,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const mediaExpectation = classifyAlertMedia(alert);

  const [nearViewport, setNearViewport] = useState(Boolean(eager));
  const [thumbUrl, setThumbUrl] = useState<string | null>(() => {
    const cached = cardThumbnailCache.get(alert.id);
    if (cached && cached !== 'NONE') return cached;
    const primaryPath = getPrimaryImageThumbnailPath(alert);
    if (primaryPath) {
      const apiCached = alertApi.getCachedThumbnailBlobUrl(primaryPath);
      if (apiCached) {
        cardThumbnailCache.set(alert.id, apiCached);
        return apiCached;
      }
    }
    return null;
  });
  const [imgLoaded, setImgLoaded] = useState<boolean>(() => Boolean(thumbUrl));
  const [thumbUnavailable, setThumbUnavailable] = useState<boolean>(
    () => cardThumbnailCache.get(alert.id) === 'NONE' && mediaExpectation !== 'IMAGE'
  );
  const [retryToken, setRetryToken] = useState(0);
  const [isVideo, setIsVideo] = useState<boolean>(() => mediaExpectation === 'VIDEO');

  const evidenceSig = (alert.evidence || [])
    .map(ev => `${ev.mediaId}:${(ev.uploadStatus || '').toUpperCase()}`)
    .join(',');

  useEffect(() => {
    setIsVideo(mediaExpectation === 'VIDEO');
  }, [mediaExpectation]);

  useEffect(() => {
    if (eager) setNearViewport(true);
  }, [eager]);

  useEffect(() => {
    if (thumbUrl && imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setImgLoaded(true);
    } else if (!thumbUrl) {
      setImgLoaded(false);
    }
  }, [thumbUrl]);

  useEffect(() => {
    if (nearViewport) return;
    const node = containerRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      setNearViewport(true);
      observer.disconnect();
    }, { rootMargin: '900px 0px', threshold: 0 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [nearViewport]);

  useEffect(() => {
    if (!nearViewport) return;
    let active = true;
    const cached = cardThumbnailCache.get(alert.id);
    if (cached === 'NONE') {
      const hasReady = (alert.evidence || []).some(ev => (ev.uploadStatus || '').toUpperCase() === 'AVAILABLE');
      if (!hasReady) {
        setThumbUnavailable(true);
        return;
      }
      cardThumbnailCache.delete(alert.id);
    } else if (cached) {
      setThumbUrl(cached);
      setThumbUnavailable(false);
      return;
    }

    const resolveThumb = async () => {
      try {
        const items = alert.evidence;
        if (items && items.length > 0) {
          const imgEv = items.find(ev => ev.mediaType === 'IMAGE');
          if (!imgEv) {
            if (items.some(ev => ev.mediaType === 'VIDEO' && ((ev.uploadStatus || '').toUpperCase() === 'AVAILABLE' || !ev.uploadStatus))) {
              if (active) setIsVideo(true);
              cardThumbnailCache.set(alert.id, 'NONE');
              return;
            }
            if (active) setThumbUnavailable(true);
            cardThumbnailCache.set(alert.id, 'NONE');
            return;
          }
          const status = (imgEv.uploadStatus || '').toUpperCase();
          if (status === 'FAILED' || status === 'MISSING' || status === 'DELETED') {
            if (active) setThumbUnavailable(true);
            cardThumbnailCache.set(alert.id, 'NONE');
            return;
          }
          if (status === 'PENDING' || status === 'UPLOADING') {
            if (!isRecentAlert(alert.createdAt)) {
              if (active) setThumbUnavailable(true);
              cardThumbnailCache.set(alert.id, 'NONE');
            }
            return;
          }
          if (status === 'AVAILABLE' || !status) {
            const thumbnailPath = imgEv.thumbnailUrl || `/api/media/${imgEv.mediaId}/thumbnail`;
            const url = await alertApi.fetchMediaThumbnailBlobUrl(thumbnailPath);
            cardThumbnailCache.set(alert.id, url);
            if (active) {
              setThumbUnavailable(false);
              setThumbUrl(url);
            }
            return;
          }
          if (active) setThumbUnavailable(true);
          cardThumbnailCache.set(alert.id, 'NONE');
          return;
        }

        if (alert.evidence === undefined) {
          const mediaList = await alertApi.listMediaByAlert(alert.id);
          if (mediaList && mediaList.length > 0) {
            const img = mediaList.find(m => m.mediaType === 'IMAGE') || mediaList[0];
            if (img.mediaType === 'VIDEO') {
              const vst = (img.uploadStatus || '').toUpperCase();
              if (active) {
                setIsVideo(vst === 'AVAILABLE' || !vst);
                if (vst !== 'AVAILABLE' && vst) setThumbUnavailable(true);
              }
              cardThumbnailCache.set(alert.id, 'NONE');
              return;
            }
            const st = (img.uploadStatus || '').toUpperCase();
            if (st === 'FAILED' || st === 'MISSING' || st === 'DELETED') {
              if (active) setThumbUnavailable(true);
              cardThumbnailCache.set(alert.id, 'NONE');
              return;
            }
            if (st === 'PENDING' || st === 'UPLOADING') {
              if (!isRecentAlert(alert.createdAt)) {
                if (active) setThumbUnavailable(true);
                cardThumbnailCache.set(alert.id, 'NONE');
              }
              return;
            }
            if (st === 'AVAILABLE' || !st) {
              const thumbnailPath = img.thumbnailPath || `/api/media/${img.id}/thumbnail`;
              const url = await alertApi.fetchMediaThumbnailBlobUrl(thumbnailPath);
              cardThumbnailCache.set(alert.id, url);
              if (active) {
                setThumbUnavailable(false);
                setThumbUrl(url);
              }
              return;
            }
          }
        }
        if (active) setThumbUnavailable(true);
        cardThumbnailCache.set(alert.id, 'NONE');
      } catch {
        if (active) setThumbUnavailable(true);
        cardThumbnailCache.set(alert.id, 'NONE');
      }
    };

    resolveThumb();
    return () => { active = false; };
  }, [alert.id, alert.createdAt, evidenceSig, nearViewport, retryToken]);

  // Only poll PENDING/UPLOADING thumbnails for newly created alerts (within 2 minutes).
  useEffect(() => {
    if (!nearViewport || thumbUrl || !isRecentAlert(alert.createdAt)) return;
    const pending = (alert.evidence || []).some(ev => {
      const s = (ev.uploadStatus || '').toUpperCase();
      return s === 'PENDING' || s === 'UPLOADING';
    });
    if (!pending) return;
    let attempts = 0;
    const timer = window.setInterval(async () => {
      attempts += 1;
      if (attempts > 10) {
        setThumbUnavailable(true);
        cardThumbnailCache.set(alert.id, 'NONE');
        window.clearInterval(timer);
        return;
      }
      try {
        const mediaList = await alertApi.listMediaByAlert(alert.id);
        const img = mediaList.find(m => m.mediaType === 'IMAGE' && (m.uploadStatus === 'AVAILABLE' || !m.uploadStatus));
        if (!img) return;
        const thumbnailPath = img.thumbnailPath || `/api/media/${img.id}/thumbnail`;
        const url = await alertApi.fetchMediaThumbnailBlobUrl(thumbnailPath);
        cardThumbnailCache.set(alert.id, url);
        setThumbUnavailable(false);
        setThumbUrl(url);
        window.clearInterval(timer);
      } catch {
        /* keep waiting until next attempt */
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [alert.id, alert.createdAt, evidenceSig, nearViewport, thumbUrl]);

  const readButton = (
    <div onClick={e => e.stopPropagation()}>
      <button
        type="button"
        disabled={isTogglingRead}
        onClick={onToggleRead}
        title={readTitle}
        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shadow-xs transition cursor-pointer flex items-center space-x-1 disabled:opacity-80 disabled:cursor-not-allowed ${
          isUnread
            ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
            : 'bg-white/90 backdrop-blur-xs text-slate-600 border-slate-200 hover:bg-white'
        }`}
      >
        {isTogglingRead ? (
          <Loader2 className="w-2.5 h-2.5 animate-spin" />
        ) : (
          isUnread && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
        )}
        <span>{isTogglingRead ? (vi ? 'Đang lưu...' : 'Saving...') : readLabel}</span>
      </button>
    </div>
  );

  const showShimmerSkeleton = !thumbUrl && !thumbUnavailable && (mediaExpectation === 'IMAGE' || mediaExpectation === 'PENDING_IMAGE');
  const showVideoFrame = !thumbUrl && !thumbUnavailable && isVideo && mediaExpectation === 'VIDEO';

  // Distinct environment/sensor visual banners when no camera image/video exists so card heights stay aligned across the grid
  if (!thumbUrl && !showShimmerSkeleton && !showVideoFrame) {
    const sev = (alert.severity || '').toUpperCase();
    const isCritical = sev === 'CRITICAL' || sev === 'DANGER';
    const isHigh = sev === 'HIGH' || sev === 'WARNING';
    const sensorMeta = resolveCardPlaceholderMeta(alert, vi);
    const BannerIcon = sensorMeta.Icon;
    const bgClass = isCritical
      ? 'bg-linear-to-br from-rose-50 via-orange-50/80 to-amber-50/70'
      : isHigh
      ? 'bg-linear-to-br from-amber-50 via-orange-50/70 to-yellow-50/60'
      : 'bg-linear-to-br from-sky-50 via-slate-50 to-indigo-50/70';

    return (
      <div
        ref={containerRef}
        className={`relative aspect-video w-full overflow-hidden border-b border-slate-100 flex flex-col items-center justify-center px-4 ${bgClass}`}
      >
        <div className={`w-11 h-11 rounded-2xl border bg-white/90 shadow-xs flex items-center justify-center group-hover:scale-105 transition-transform duration-200 ${sensorMeta.accentClass}`}>
          <BannerIcon className="w-5 h-5" />
        </div>
        <span className="mt-2 text-[11px] font-semibold text-slate-600 text-center">
          {sensorMeta.label}
        </span>

        <div className="absolute top-2.5 left-2.5 z-10 shadow-xs">
          {severityBadge}
        </div>
        <div className="absolute top-2.5 right-2.5 z-10">
          {readButton}
        </div>
        <div className="absolute bottom-2 left-2.5 z-10">
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/75 backdrop-blur-xs text-white shadow-xs">
            {typeLabel}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative aspect-video w-full overflow-hidden bg-slate-100 border-b border-slate-100">
      {thumbUrl && !showVideoFrame ? (
        <>
          {!imgLoaded && (
            <div className="absolute inset-0 animate-shimmer flex items-center justify-center">
              <ImageIcon className="w-6 h-6 text-slate-300/80" />
            </div>
          )}
          <img
            ref={imgRef}
            src={thumbUrl}
            alt={alert.title}
            decoding="async"
            onLoad={() => setImgLoaded(true)}
            onError={() => {
              const primaryPath = getPrimaryImageThumbnailPath(alert);
              if (primaryPath) alertApi.invalidateCachedThumbnailUrl(primaryPath);
              cardThumbnailCache.delete(alert.id);
              setThumbUrl(null);
              if (retryToken < 1) {
                setRetryToken(prev => prev + 1);
              } else {
                cardThumbnailCache.set(alert.id, 'NONE');
                setThumbUnavailable(true);
              }
            }}
            className={`w-full h-full object-cover group-hover:scale-105 transition-all duration-500 ease-out ${
              imgLoaded ? 'opacity-100 blur-0 scale-100' : 'opacity-0 blur-md scale-105'
            }`}
          />
        </>
      ) : showShimmerSkeleton ? (
        <div className="relative w-full h-full animate-shimmer flex items-center justify-center">
          <div className="w-10 h-10 rounded-2xl bg-white/50 backdrop-blur-md flex items-center justify-center text-slate-400/70 shadow-2xs">
            <ImageIcon className="w-5 h-5" />
          </div>
        </div>
      ) : (
        <div className="relative w-full h-full bg-slate-900">
          <div className="absolute inset-0 flex items-center justify-center bg-black/25">
            <div className="w-10 h-10 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-lg">
              <VideoIcon className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      <div className="absolute top-2.5 left-2.5 z-10 shadow-xs">
        {severityBadge}
      </div>

      <div className="absolute top-2.5 right-2.5 z-10">
        {readButton}
      </div>

      <div className="absolute bottom-2 left-2.5 z-10">
        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/75 backdrop-blur-xs text-white shadow-xs">
          {typeLabel}
        </span>
      </div>
    </div>
  );
};

export const IncidentsView: React.FC<IncidentsViewProps> = ({ selectedHouse, initialAlertId, initialAlert = null, onClearInitialAlertId }) => {
  const { t, isVI } = useAppTranslation();
  const currentHouseId = selectedHouse?.house?.houseId;

  // Cache-first initial state to eliminate blank screen and loading delay
  const [alerts, setAlerts] = useState<AlertResponse[]>(() => getInitialAlertsCache(currentHouseId).list);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [totalAlerts, setTotalAlerts] = useState(() => getInitialAlertsCache(currentHouseId).total);
  const [alertTotalPages, setAlertTotalPages] = useState(() => getInitialAlertsCache(currentHouseId).pages);
  const [alertCurrentPage, setAlertCurrentPage] = useState(1); // 1-indexed for UI
  const [loadedAlertCacheKey, setLoadedAlertCacheKey] = useState<string>(() => (
    getInitialAlertsCache(currentHouseId).list.length > 0 ? `${currentHouseId || 'default'}_p1_all_all_all_all` : ''
  ));
  const loadAlertsSeqRef = useRef(0);
  const alertsGridRef = useRef<HTMLDivElement | null>(null);
  const prevAlertPageRef = useRef(1);
  const alertTotalPagesRef = useRef(alertTotalPages);
  alertTotalPagesRef.current = alertTotalPages;
  const pageSize = INCIDENTS_PAGE_SIZE;

  // Alerts Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSeverity, setFilterSeverity] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterRead, setFilterRead] = useState<string>('all');
  const [filterDateRange, setFilterDateRange] = useState<string>('all');
  const [customFromDate, setCustomFromDate] = useState<string>('');
  const [customToDate, setCustomToDate] = useState<string>('');

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    filterSeverity !== 'all' ||
    filterStatus !== 'all' ||
    filterRead !== 'all' ||
    filterDateRange !== 'all' ||
    customFromDate ||
    customToDate
  );

  const handleClearFilters = useCallback(() => {
    setSearchQuery('');
    setFilterSeverity('all');
    setFilterStatus('all');
    setFilterRead('all');
    setFilterDateRange('all');
    setCustomFromDate('');
    setCustomToDate('');
    setAlertCurrentPage(1);
  }, []);

  // Multi-select & single/all read loading states
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedAlertIds, setSelectedAlertIds] = useState<Set<number>>(() => new Set());
  const [bulkMarkingRead, setBulkMarkingRead] = useState(false);
  const [togglingReadIds, setTogglingReadIds] = useState<Set<number>>(() => new Set());
  const [markingAllRead, setMarkingAllRead] = useState(false);

  // Modal / Detail States (optimistic frame-0 render when navigated with an AlertResponse snapshot)
  const [selectedAlert, setSelectedAlert] = useState<AlertResponse | null>(() => (
    initialAlert && (!initialAlertId || initialAlert.id === initialAlertId)
      ? { ...initialAlert, readAt: initialAlert.readAt || new Date().toISOString() }
      : null
  ));
  const [loadingInitialAlertId, setLoadingInitialAlertId] = useState<number | null>(() => (
    initialAlertId && (!initialAlert || initialAlert.id !== initialAlertId) ? initialAlertId : null
  ));
  const [alertMediaList, setAlertMediaList] = useState<MediaResponse[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);
  const hoverPrefetchTimerRef = useRef<number | null>(null);

  const prefetchAlertFullMedia = useCallback((alert: AlertResponse) => {
    if (hoverPrefetchTimerRef.current !== null) {
      window.clearTimeout(hoverPrefetchTimerRef.current);
    }
    const imgEv = alert.evidence?.find(ev => {
      if (ev.mediaType !== 'IMAGE') return false;
      const st = (ev.uploadStatus || '').toUpperCase();
      return st === 'AVAILABLE' || !st;
    });
    if (!imgEv || mediaPlayableUrlCache.has(imgEv.mediaId)) return;
    hoverPrefetchTimerRef.current = window.setTimeout(() => {
      hoverPrefetchTimerRef.current = null;
      void alertApi.resolveMediaPlayableUrl({
        id: imgEv.mediaId,
        mediaType: 'IMAGE',
        fileName: `evidence-${imgEv.mediaId}.jpg`,
        mimeType: imgEv.contentType || 'image/jpeg',
        fileSize: imgEv.fileSizeBytes || 0,
        createdAt: imgEv.capturedAt || alert.createdAt,
        uploadStatus: 'AVAILABLE',
      }).then((url) => {
        mediaPlayableUrlCache.set(imgEv.mediaId, url);
      }).catch(() => undefined);
    }, 90);
  }, []);

  const cancelPrefetchAlertFullMedia = useCallback(() => {
    if (hoverPrefetchTimerRef.current !== null) {
      window.clearTimeout(hoverPrefetchTimerRef.current);
      hoverPrefetchTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => cancelPrefetchAlertFullMedia(), [cancelPrefetchAlertFullMedia]);

  // Seamlessly upgrade an already-open lightbox from card thumbnail to full-res /content once ready.
  useEffect(() => {
    if (!lightboxImage || !selectedAlert) return;
    const safeIdx = Math.min(activeMediaIndex, Math.max(0, alertMediaList.length - 1));
    const current = alertMediaList[safeIdx];
    if (current?.mediaType === 'IMAGE' && current.filePath && current.filePath !== lightboxImage.url) {
      setLightboxImage(prev => (prev ? { ...prev, url: current.filePath! } : prev));
    }
  }, [alertMediaList, activeMediaIndex, lightboxImage, selectedAlert]);

  const alertsRef = useRef(alerts);
  alertsRef.current = alerts;
  const initialAlertRef = useRef(initialAlert);
  initialAlertRef.current = initialAlert;
  const initialAlertReqSeqRef = useRef(0);
  const handleOpenDetailRef = useRef<(alert: AlertResponse) => Promise<void> | void>(() => undefined);

  const findCachedAlertById = useCallback((id: number): AlertResponse | null => {
    if (initialAlertRef.current && initialAlertRef.current.id === id) {
      return initialAlertRef.current;
    }
    const inCurrent = alertsRef.current.find(a => a.id === id);
    if (inCurrent) return inCurrent;
    for (const entry of incidentsAlertPageCache.values()) {
      const match = entry.content.find(a => a.id === id);
      if (match) return match;
    }
    return null;
  }, []);

  useEffect(() => {
    if (!initialAlertId) return;
    const reqSeq = ++initialAlertReqSeqRef.current;
    const seed = findCachedAlertById(initialAlertId);

    if (seed) {
      setLoadingInitialAlertId(null);
      void handleOpenDetailRef.current(seed);
      onClearInitialAlertId?.();

      // Silently enrich full detail fields (e.g. severityHistory, boundary) without blocking the UI
      alertApi.getAlert(initialAlertId)
        .then(fresh => {
          if (initialAlertReqSeqRef.current !== reqSeq) return;
          setSelectedAlert(prev => (
            prev && prev.id === fresh.id
              ? { ...fresh, readAt: prev.readAt || fresh.readAt }
              : prev
          ));
        })
        .catch(() => undefined);
      return;
    }

    setLoadingInitialAlertId(initialAlertId);
    alertApi.getAlert(initialAlertId)
      .then(alert => {
        if (initialAlertReqSeqRef.current !== reqSeq) return;
        setLoadingInitialAlertId(null);
        void handleOpenDetailRef.current(alert);
        onClearInitialAlertId?.();
      })
      .catch(() => {
        if (initialAlertReqSeqRef.current !== reqSeq) return;
        setLoadingInitialAlertId(null);
        const found = alertsRef.current.find(a => a.id === initialAlertId);
        if (found) {
          void handleOpenDetailRef.current(found);
        }
        onClearInitialAlertId?.();
      });
  }, [initialAlertId, findCachedAlertById, onClearInitialAlertId]);

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const showToast = (text: string, isError = false) => {
    setToastMessage({ text, isError });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Compute ISO dates for timeframe filter (UTC strings matching Backend LocalDateTime storage)
  const getTimeframeDates = useCallback((
    range: string,
    customFrom = customFromDate,
    customTo = customToDate,
  ): { from?: string; to?: string } => {
    if (range === 'all') return {};
    if (range === 'custom') {
      const normalize = (dateStr: string) => (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : '');
      let fromStr = normalize(customFrom);
      let toStr = normalize(customTo);
      if (fromStr && toStr && fromStr > toStr) {
        [fromStr, toStr] = [toStr, fromStr];
      }
      const result: { from?: string; to?: string } = {};
      if (fromStr) {
        const [y, m, d] = fromStr.split('-').map(Number);
        result.from = new Date(y, m - 1, d, 0, 0, 0, 0).toISOString().slice(0, 19);
      }
      if (toStr) {
        const [y, m, d] = toStr.split('-').map(Number);
        // Backend filters with `a.createdAt < :to`, so use start of the next local day to include toStr fully.
        result.to = new Date(y, m - 1, d + 1, 0, 0, 0, 0).toISOString().slice(0, 19);
      }
      return result;
    }
    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    const to = endOfToday.toISOString().slice(0, 19);
    const fromDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    if (range === '7days') {
      fromDate.setDate(fromDate.getDate() - 7);
    } else if (range === '30days') {
      fromDate.setDate(fromDate.getDate() - 30);
    }
    return { from: fromDate.toISOString().slice(0, 19), to };
  }, [customFromDate, customToDate]);

  // Reset page and reload when house changes
  useEffect(() => {
    setAlertCurrentPage(1);
    prevAlertPageRef.current = 1;
    const initialA = getInitialAlertsCache(currentHouseId);
    setAlerts(initialA.list);
    setTotalAlerts(initialA.total);
    setAlertTotalPages(initialA.pages);
    setLoadedAlertCacheKey(initialA.list.length > 0 ? `${currentHouseId || 'default'}_p1_all_all_all_all` : '');
  }, [currentHouseId]);

  const buildAlertCacheKey = useCallback((page: number) => {
    const dateCachePart = filterDateRange === 'custom'
      ? `custom_${customFromDate || 'any'}_${customToDate || 'any'}`
      : filterDateRange;
    return `${currentHouseId || 'default'}_p${page}_${filterSeverity}_${filterStatus}_${filterRead}_${dateCachePart}`;
  }, [currentHouseId, filterSeverity, filterStatus, filterRead, filterDateRange, customFromDate, customToDate]);

  const buildAlertListParams = useCallback((page: number): ListAlertsParams => {
    const dates = getTimeframeDates(filterDateRange);
    return {
      houseId: currentHouseId,
      page: page - 1,
      size: pageSize,
      sort: 'createdAt,desc',
      severity: filterSeverity !== 'all' ? filterSeverity : undefined,
      status: filterStatus !== 'all' ? filterStatus : undefined,
      from: dates.from,
      to: dates.to,
      unread: filterRead === 'unread' ? true : filterRead === 'read' ? false : undefined,
    };
  }, [currentHouseId, pageSize, filterSeverity, filterStatus, filterRead, filterDateRange, getTimeframeDates]);

  const currentAlertsCacheKey = useMemo(
    () => buildAlertCacheKey(alertCurrentPage),
    [buildAlertCacheKey, alertCurrentPage],
  );

  const isWaitingForPageData = loadedAlertCacheKey !== currentAlertsCacheKey;

  const fetchAndCacheAlertPage = useCallback((
    page: number,
    forceFresh = false,
  ): Promise<IncidentPageCacheEntry<AlertResponse> | null> => {
    const cacheKey = buildAlertCacheKey(page);
    if (!forceFresh) {
      const inflight = incidentsAlertPagePrefetches.get(cacheKey);
      if (inflight) return inflight;
    }

    const houseKey = String(currentHouseId || 'default');
    const cacheGen = incidentsHouseCacheGeneration.get(houseKey) ?? 0;
    const params = buildAlertListParams(page);

    const request = alertApi.listAlerts(params)
      .then((res) => {
        if (!res || !Array.isArray(res.content)) return null;
        const entry: IncidentPageCacheEntry<AlertResponse> = {
          content: res.content,
          totalElements: res.totalElements ?? res.content.length,
          totalPages: Math.max(1, res.totalPages || 1),
          fetchedAt: Date.now(),
        };
        if ((incidentsHouseCacheGeneration.get(houseKey) ?? 0) === cacheGen) {
          incidentsAlertPageCache.set(cacheKey, entry);
        }
        return entry;
      })
      .finally(() => {
        if (incidentsAlertPagePrefetches.get(cacheKey) === request) {
          incidentsAlertPagePrefetches.delete(cacheKey);
        }
      });

    incidentsAlertPagePrefetches.set(cacheKey, request);
    return request;
  }, [buildAlertCacheKey, buildAlertListParams, currentHouseId]);

  const prefetchAlertPage = useCallback((page: number, knownTotalPages?: number, warmThumbnails = false) => {
    const maxPages = knownTotalPages ?? alertTotalPagesRef.current;
    if (page < 1 || (maxPages > 0 && page > maxPages)) return;
    const cacheKey = buildAlertCacheKey(page);
    const cached = incidentsAlertPageCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < ALERT_PAGE_CACHE_TTL_MS) {
      if (warmThumbnails) {
        const paths = cached.content.map(getPrimaryImageThumbnailPath).filter((p): p is string => Boolean(p));
        alertApi.prefetchMediaThumbnails(paths);
      }
      return;
    }
    if (incidentsAlertPagePrefetches.has(cacheKey)) {
      return;
    }
    void fetchAndCacheAlertPage(page)
      .then((entry) => {
        if (warmThumbnails && entry) {
          const paths = entry.content.map(getPrimaryImageThumbnailPath).filter((p): p is string => Boolean(p));
          alertApi.prefetchMediaThumbnails(paths);
        }
      })
      .catch(() => null);
  }, [buildAlertCacheKey, fetchAndCacheAlertPage]);

  // Fetch Alerts from Backend
  const loadAlerts = useCallback(async (isManual = false) => {
    const reqSeq = ++loadAlertsSeqRef.current;
    const requestedPage = alertCurrentPage;
    const cacheKey = buildAlertCacheKey(requestedPage);
    const cached = isManual ? undefined : incidentsAlertPageCache.get(cacheKey);
    const seedFallback = (
      !cached &&
      !isManual &&
      currentHouseId &&
      requestedPage === 1 &&
      filterSeverity === 'all' &&
      filterStatus === 'all' &&
      filterRead === 'all' &&
      filterDateRange === 'all'
    )
      ? getCachedIncidentsSeed(currentHouseId)
      : undefined;
    const resolvedCache: IncidentPageCacheEntry<AlertResponse> | undefined = cached ?? seedFallback;
    const isFreshCache = Boolean(resolvedCache && Date.now() - resolvedCache.fetchedAt < ALERT_PAGE_CACHE_TTL_MS);

    if (resolvedCache) {
      incidentsAlertPageCache.set(cacheKey, resolvedCache);
      setAlerts(resolvedCache.content);
      setTotalAlerts(resolvedCache.totalElements);
      setAlertTotalPages(resolvedCache.totalPages);
      setLoadedAlertCacheKey(cacheKey);
      setLoadingAlerts(false);
      if (requestedPage < resolvedCache.totalPages) {
        prefetchAlertPage(requestedPage + 1, resolvedCache.totalPages);
      }
      if (isFreshCache) {
        return;
      }
    } else {
      setLoadingAlerts(true);
    }

    try {
      const entry = await fetchAndCacheAlertPage(requestedPage, isManual);
      if (reqSeq !== loadAlertsSeqRef.current) {
        return;
      }

      if (entry && entry.content.length > 0) {
        setAlerts(entry.content);
        setTotalAlerts(entry.totalElements);
        setAlertTotalPages(entry.totalPages);
        setLoadedAlertCacheKey(cacheKey);

        if (
          requestedPage === 1 &&
          filterSeverity === 'all' &&
          filterStatus === 'all' &&
          filterRead === 'all' &&
          filterDateRange === 'all'
        ) {
          try {
            const key = `hsmibot_alerts_cache_${currentHouseId || 'default'}`;
            const payload = JSON.stringify({
              content: entry.content,
              totalElements: entry.totalElements,
              totalPages: entry.totalPages,
              pageSize: INCIDENTS_PAGE_SIZE,
            });
            sessionStorage.setItem(key, payload);
            localStorage.setItem(key, payload);
          } catch {}
        }

        if (requestedPage < entry.totalPages) {
          prefetchAlertPage(requestedPage + 1, entry.totalPages);
        }
      } else {
        setAlerts([]);
        setTotalAlerts(entry?.totalElements ?? 0);
        setAlertTotalPages(entry?.totalPages ?? 1);
        setLoadedAlertCacheKey(cacheKey);
      }
      if (isManual) {
        showToast(isVI ? 'Đã làm mới danh sách cảnh báo.' : 'Alerts list refreshed.');
      }
    } catch {
      if (reqSeq === loadAlertsSeqRef.current && isManual) {
        showToast(isVI ? 'Lỗi tải danh sách cảnh báo.' : 'Failed to load alerts.', true);
      }
    } finally {
      if (reqSeq === loadAlertsSeqRef.current) {
        setLoadingAlerts(false);
      }
    }
  }, [
    alertCurrentPage,
    buildAlertCacheKey,
    currentHouseId,
    fetchAndCacheAlertPage,
    filterDateRange,
    filterRead,
    filterSeverity,
    filterStatus,
    isVI,
    prefetchAlertPage,
  ]);

  // Load initial data
  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  useEffect(() => {
    if (prevAlertPageRef.current !== alertCurrentPage) {
      prevAlertPageRef.current = alertCurrentPage;
      alertsGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [alertCurrentPage]);

  // Realtime alerts sync: created, read, read_all, deleted
  useEffect(() => {
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (!detail) return;
      if (currentHouseId != null && detail.houseId !== currentHouseId) return;

      if (detail.eventType === 'alert.deleted') {
        clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
        const rawIds = detail.data?.alertIds;
        const deletedIds = Array.isArray(rawIds) ? rawIds.map(Number) : [];
        if (selectedAlert && deletedIds.includes(Number(selectedAlert.id))) {
          setSelectedAlert(null);
        }
        void loadAlerts(true);
        return;
      }

      if (detail.eventType === 'alert.created') {
        clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
        void loadAlerts(false);
        return;
      }

      if (detail.eventType === 'alert.updated') {
        const alertId = Number(detail.data?.alertId);
        if (!Number.isFinite(alertId)) return;
        const severity = detail.data?.severity != null ? String(detail.data.severity) : undefined;
        const title = detail.data?.title != null ? String(detail.data.title) : undefined;
        const message = detail.data?.message != null ? String(detail.data.message) : undefined;
        const status = detail.data?.status != null ? String(detail.data.status) : undefined;
        const zoneNameSnapshot = detail.data?.zoneNameSnapshot != null ? String(detail.data.zoneNameSnapshot) : undefined;
        const locationStatus = detail.data?.locationStatus != null ? String(detail.data.locationStatus) : undefined;
        const locationSource = detail.data?.locationSource != null ? String(detail.data.locationSource) : undefined;
        const category = detail.data?.category != null ? String(detail.data.category) : undefined;
        const positionX = detail.data?.positionX != null ? Number(detail.data.positionX) : undefined;
        const positionY = detail.data?.positionY != null ? Number(detail.data.positionY) : undefined;
        const patch = (a: AlertResponse): AlertResponse => ({
          ...a,
          ...(severity !== undefined ? { severity } : {}),
          ...(title !== undefined ? { title } : {}),
          ...(message !== undefined ? { message } : {}),
          ...(status !== undefined ? { status } : {}),
          ...(zoneNameSnapshot !== undefined ? { zoneNameSnapshot } : {}),
          ...(locationStatus !== undefined ? { locationStatus } : {}),
          ...(locationSource !== undefined ? { locationSource } : {}),
          ...(category !== undefined ? { category } : {}),
          ...(positionX !== undefined && Number.isFinite(positionX) ? { positionX } : {}),
          ...(positionY !== undefined && Number.isFinite(positionY) ? { positionY } : {}),
        });
        setAlerts(prev => {
          const idx = prev.findIndex(a => a.id === alertId);
          if (idx < 0) {
            clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
            void loadAlerts(false);
            return prev;
          }
          return prev.map(a => (a.id === alertId ? patch(a) : a));
        });
        if (detail.data?.reason === 'EVIDENCE') {
          void alertApi.getAlert(alertId).then((fresh) => {
            setAlerts(prev => prev.map(a => (a.id === alertId ? fresh : a)));
            setSelectedAlert(prev => (prev && prev.id === alertId ? fresh : prev));
            void loadMediaForAlert(fresh, true);
          }).catch(() => undefined);
        } else {
          setSelectedAlert(prev => {
            if (!prev || prev.id !== alertId) return prev;
            void alertApi.getAlert(alertId)
              .then(fresh => setSelectedAlert(current => current?.id === alertId ? fresh : current))
              .catch(() => undefined);
            return patch(prev);
          });
        }
        clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
        return;
      }

      if (detail.eventType === 'alert.read') {
        const alertId = Number(detail.data?.alertId);
        const isRead = Boolean(detail.data?.read);
        const readAt = isRead ? (String(detail.data?.readAt || '') || new Date().toISOString()) : null;
        if (Number.isFinite(alertId)) {
          setAlerts(prev => prev.map(a => (a.id === alertId ? { ...a, readAt } : a)));
          setSelectedAlert(prev => (prev && prev.id === alertId ? { ...prev, readAt } : prev));
        }
        clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
        return;
      }

      if (detail.eventType === 'alert.read_all') {
        const readAt = String(detail.data?.readAt || '') || new Date().toISOString();
        setAlerts(prev => prev.map(a => ({ ...a, readAt: a.readAt || readAt })));
        setSelectedAlert(prev => (prev ? { ...prev, readAt: prev.readAt || readAt } : prev));
        clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
      }
    };
    const onResync = (event: Event) => {
      const detail = (event as CustomEvent<{ houseId?: number }>).detail;
      if (currentHouseId != null && detail?.houseId != null && detail.houseId !== currentHouseId) return;
      clearIncidentsCachesForHouse(currentHouseId ?? detail?.houseId);
      void loadAlerts(false);
    };
    window.addEventListener(REALTIME_EVENT, onRealtime);
    window.addEventListener(REALTIME_RESYNC, onResync);
    return () => {
      window.removeEventListener(REALTIME_EVENT, onRealtime);
      window.removeEventListener(REALTIME_RESYNC, onResync);
    };
  }, [currentHouseId, loadAlerts, selectedAlert]);

  const enrichMediaPlayableUrls = async (media: MediaResponse[]): Promise<MediaResponse[]> => {
    return Promise.all(
      media.map(async (m) => {
        if (m.filePath && /^https?:\/\/|^data:|^blob:/i.test(m.filePath)) {
          return m;
        }
        const cachedUrl = mediaPlayableUrlCache.get(m.id);
        if (cachedUrl) {
          return { ...m, filePath: cachedUrl };
        }
        if (m.uploadStatus === 'AVAILABLE' || !m.uploadStatus) {
          try {
            const resolvedUrl = await alertApi.resolveMediaPlayableUrl(m);
            mediaPlayableUrlCache.set(m.id, resolvedUrl);
            return { ...m, filePath: resolvedUrl };
          } catch {
            return m;
          }
        }
        return m;
      })
    );
  };

  const evidenceToMediaResponses = (alert: AlertResponse): MediaResponse[] => {
    const items = alert.evidence;
    if (!items || items.length === 0) return [];
    // Prefer hit-frame IMAGE thumbnails ahead of VIDEO clips for list/detail sync.
    const ordered = [...items].sort((a, b) => {
      const aImg = a.mediaType === 'VIDEO' ? 1 : 0;
      const bImg = b.mediaType === 'VIDEO' ? 1 : 0;
      return aImg - bImg;
    });
    return ordered.map((ev) => ({
      id: ev.mediaId,
      mediaType: (ev.mediaType === 'VIDEO' ? 'VIDEO' : 'IMAGE') as 'IMAGE' | 'VIDEO',
      fileName: `evidence-${ev.mediaId}.${ev.mediaType === 'VIDEO' ? 'mp4' : 'jpg'}`,
      mimeType: ev.contentType || (ev.mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg'),
      fileSize: ev.fileSizeBytes || 0,
      filePath: ev.contentUrl || ev.thumbnailUrl || undefined,
      thumbnailPath: ev.thumbnailUrl || undefined,
      alertId: alert.id,
      capturedAt: ev.capturedAt || null,
      createdAt: ev.capturedAt || alert.createdAt,
      uploadStatus: (ev.uploadStatus || 'PENDING') as MediaResponse['uploadStatus'],
    }));
  };

  // Fetch Media for Selected Alert — prefer alert.evidence (Phase-1), then /api/media/alert/{id}
  const applyMediaIfChanged = (nextList: MediaResponse[], silent: boolean) => {
    if (!silent) {
      setAlertMediaList(nextList);
      return;
    }
    setAlertMediaList(prev => {
      const sig = (xs: MediaResponse[]) => xs.map(m => `${m.id}:${m.uploadStatus || ''}:${m.filePath || ''}`).join('|');
      return sig(prev) === sig(nextList) ? prev : nextList;
    });
  };

  const activeDetailAlertIdRef = useRef<number | null>(null);

  const loadMediaForAlert = async (alert: AlertResponse, silent = false) => {
    const alertId = alert.id;
    activeDetailAlertIdRef.current = alertId;
    const fromEvidence = evidenceToMediaResponses(alert);
    const hasExpectableEvidence =
      alert.evidence === undefined ||
      fromEvidence.some(m => {
        const st = (m.uploadStatus || '').toUpperCase();
        return st === 'AVAILABLE' || !st || ((st === 'PENDING' || st === 'UPLOADING') && isRecentAlert(alert.createdAt));
      });
    if (!silent) {
      if (hasExpectableEvidence) {
        setLoadingMedia(true);
      } else {
        setLoadingMedia(false);
        setAlertMediaList([]);
      }
    }
    try {
      if (fromEvidence.length > 0) {
        const enriched = await enrichMediaPlayableUrls(fromEvidence);
        if (activeDetailAlertIdRef.current !== alertId) return;
        applyMediaIfChanged(enriched, silent);
        return;
      }
      if (alert.evidence !== undefined) {
        applyMediaIfChanged([], silent);
        return;
      }
      const media = await alertApi.listMediaByAlert(alertId);
      if (activeDetailAlertIdRef.current !== alertId) return;
      if (media && Array.isArray(media) && media.length > 0) {
        const enriched = await enrichMediaPlayableUrls(media);
        if (activeDetailAlertIdRef.current !== alertId) return;
        applyMediaIfChanged(enriched, silent);
        return;
      }
      applyMediaIfChanged([], silent);
    } catch {
      if (!silent && activeDetailAlertIdRef.current === alertId) {
        setAlertMediaList([]);
      }
    } finally {
      if (!silent && activeDetailAlertIdRef.current === alertId) {
        setLoadingMedia(false);
      }
    }
  };

  // Open Alert Details & auto-mark as read
  const handleOpenDetail = async (alert: AlertResponse) => {
    const nowIso = new Date().toISOString();
    const wasUnread = !alert.readAt;
    const optimisticAlert = wasUnread ? { ...alert, readAt: nowIso } : alert;
    setActiveMediaIndex(0);
    setAlertMediaList([]);
    setSelectedAlert(optimisticAlert);
    loadMediaForAlert(optimisticAlert);

    if (wasUnread) {
      setAlerts(prev => prev.map(a => (a.id === alert.id ? { ...a, readAt: nowIso } : a)));
      for (const entry of incidentsAlertPageCache.values()) {
        entry.content = entry.content.map(a => (a.id === alert.id ? { ...a, readAt: nowIso } : a));
      }
      try {
        const updated = await alertApi.markAlertRead(alert.id);
        const confirmedReadAt = updated.readAt || nowIso;
        setAlerts(prev => prev.map(a => (a.id === alert.id ? { ...a, readAt: confirmedReadAt } : a)));
        for (const entry of incidentsAlertPageCache.values()) {
          entry.content = entry.content.map(a => (a.id === alert.id ? { ...a, readAt: confirmedReadAt } : a));
        }
        setSelectedAlert(prev => (prev && prev.id === alert.id ? { ...prev, readAt: confirmedReadAt } : prev));
        window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      } catch {
        /* keep optimistic state or let next refresh sync */
      }
    }
  };
  handleOpenDetailRef.current = handleOpenDetail;

  const hasPendingMedia = useMemo(
    () => alertMediaList.some((m) => m.uploadStatus === 'PENDING' || m.uploadStatus === 'UPLOADING'),
    [alertMediaList]
  );

  // Alert-first: while evidence is PENDING/UPLOADING on a fresh alert (< 2m), silently refresh up to 10 times.
  useEffect(() => {
    if (!selectedAlert || !hasPendingMedia || !isRecentAlert(selectedAlert.createdAt)) return;
    let attempts = 0;
    const maxAttempts = 10;
    const timer = window.setInterval(async () => {
      attempts += 1;
      if (attempts > maxAttempts) {
        window.clearInterval(timer);
        return;
      }
      try {
        const fresh = await alertApi.getAlert(selectedAlert.id);
        setSelectedAlert((prev) => (prev && prev.id === fresh.id ? { ...prev, ...fresh } : prev));
        await loadMediaForAlert(fresh, true);
      } catch {
        /* keep showing last known PENDING state */
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [selectedAlert?.id, selectedAlert?.createdAt, hasPendingMedia]);

  // Mark Alert Read / Unread
  const handleToggleRead = async (alert: AlertResponse, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (togglingReadIds.has(alert.id)) return;
    setTogglingReadIds(prev => {
      const next = new Set(prev);
      next.add(alert.id);
      return next;
    });
    try {
      if (alert.readAt) {
        await alertApi.markAlertUnread(alert.id);
        setAlerts(prev => prev.map(a => a.id === alert.id ? { ...a, readAt: null } : a));
        for (const entry of incidentsAlertPageCache.values()) {
          entry.content = entry.content.map(a => (a.id === alert.id ? { ...a, readAt: null } : a));
        }
        if (selectedAlert && selectedAlert.id === alert.id) {
          setSelectedAlert(prev => prev ? { ...prev, readAt: null } : null);
        }
        showToast(t('incidents:toastUnreadSuccess'));
        window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      } else {
        const updated = await alertApi.markAlertRead(alert.id);
        const readAt = updated.readAt || new Date().toISOString();
        setAlerts(prev => prev.map(a => a.id === alert.id ? { ...a, readAt } : a));
        for (const entry of incidentsAlertPageCache.values()) {
          entry.content = entry.content.map(a => (a.id === alert.id ? { ...a, readAt } : a));
        }
        if (selectedAlert && selectedAlert.id === alert.id) {
          setSelectedAlert(prev => prev ? { ...prev, readAt } : null);
        }
        showToast(t('incidents:toastReadSuccess'));
        window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      }
    } catch (err: any) {
      showToast(err?.message || 'Không thể cập nhật trạng thái đọc.', true);
    } finally {
      setTogglingReadIds(prev => {
        const next = new Set(prev);
        next.delete(alert.id);
        return next;
      });
    }
  };

  // Mark all unread alerts in current view as read
  const handleMarkAllRead = async () => {
    if (markingAllRead) return;
    setMarkingAllRead(true);
    try {
      await alertApi.markAllAlertsRead(currentHouseId ?? undefined);
      const nowIso = new Date().toISOString();
      setAlerts(prev => prev.map(a => (a.readAt ? a : { ...a, readAt: nowIso })));
      for (const entry of incidentsAlertPageCache.values()) {
        entry.content = entry.content.map(a => (a.readAt ? a : { ...a, readAt: nowIso }));
      }
      showToast(t('incidents:toastReadSuccess'));
      window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      await loadAlerts(true);
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi cập nhật trạng thái.', true);
    } finally {
      setMarkingAllRead(false);
    }
  };

  // Filtered in-memory search & filter for alerts
  const displayAlerts = useMemo(() => {
    let list = alerts;

    if (filterSeverity !== 'all') {
      list = list.filter(a => (a.severity || '').toUpperCase() === filterSeverity.toUpperCase());
    }

    if (filterStatus !== 'all') {
      list = list.filter(a => (a.status || '').toUpperCase() === filterStatus.toUpperCase());
    }

    if (filterRead === 'read') {
      list = list.filter(a => !!a.readAt);
    } else if (filterRead === 'unread') {
      list = list.filter(a => !a.readAt);
    }

    if (filterDateRange !== 'all') {
      const dates = getTimeframeDates(filterDateRange);
      if (dates.from) {
        const fromTime = parseBackendDate(dates.from)?.getTime();
        if (fromTime != null) {
          list = list.filter(a => {
            const createdMs = parseBackendDate(a.createdAt)?.getTime();
            return createdMs != null && createdMs >= fromTime;
          });
        }
      }
      if (dates.to) {
        const toTime = parseBackendDate(dates.to)?.getTime();
        if (toTime != null) {
          list = list.filter(a => {
            const createdMs = parseBackendDate(a.createdAt)?.getTime();
            return createdMs != null && createdMs < toTime;
          });
        }
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(a =>
        (a.title && a.title.toLowerCase().includes(q)) ||
        (a.message && a.message.toLowerCase().includes(q)) ||
        (a.type && a.type.toLowerCase().includes(q)) ||
        (a.source && a.source.toLowerCase().includes(q))
      );
    }

    return list;
  }, [alerts, filterSeverity, filterStatus, filterRead, filterDateRange, searchQuery, getTimeframeDates]);

  // Effective pages
  const effectiveAlertTotalPages = totalAlerts > alerts.length ? alertTotalPages : Math.max(1, Math.ceil(displayAlerts.length / pageSize));

  const goToAlertPage = useCallback((nextPage: number) => {
    const clamped = Math.max(1, Math.min(effectiveAlertTotalPages, nextPage));
    if (clamped === alertCurrentPage) return;
    const nextKey = buildAlertCacheKey(clamped);
    const cached = incidentsAlertPageCache.get(nextKey);
    if (cached) {
      setAlerts(cached.content);
      setTotalAlerts(cached.totalElements);
      setAlertTotalPages(cached.totalPages);
      setLoadedAlertCacheKey(nextKey);
      setLoadingAlerts(false);
    } else {
      setLoadingAlerts(true);
    }
    setAlertCurrentPage(clamped);
  }, [alertCurrentPage, buildAlertCacheKey, effectiveAlertTotalPages]);

  // Paginated display list for alerts (12 cards per page: 4x3 grid on xl, 3x4 on lg, 2x6 on sm)
  const paginatedAlerts = useMemo(() => {
    if (totalAlerts > alerts.length) {
      return displayAlerts;
    }
    const start = (alertCurrentPage - 1) * pageSize;
    return displayAlerts.slice(start, start + pageSize);
  }, [displayAlerts, alertCurrentPage, pageSize, totalAlerts, alerts.length]);

  const toggleAlertSelection = useCallback((alertId: number) => {
    setSelectedAlertIds(prev => {
      const next = new Set(prev);
      if (next.has(alertId)) next.delete(alertId);
      else next.add(alertId);
      return next;
    });
  }, []);

  const allPageSelected = paginatedAlerts.length > 0 && paginatedAlerts.every(a => selectedAlertIds.has(a.id));

  const handleToggleSelectAllPage = useCallback(() => {
    setSelectedAlertIds(prev => {
      const next = new Set(prev);
      if (allPageSelected) {
        paginatedAlerts.forEach(a => next.delete(a.id));
      } else {
        paginatedAlerts.forEach(a => next.add(a.id));
      }
      return next;
    });
  }, [allPageSelected, paginatedAlerts]);

  const selectedAlertsList = useMemo(
    () => displayAlerts.filter(a => selectedAlertIds.has(a.id)),
    [displayAlerts, selectedAlertIds]
  );

  const selectedUnreadAlerts = useMemo(
    () => selectedAlertsList.filter(a => !a.readAt),
    [selectedAlertsList]
  );

  const handleExportCsv = useCallback(() => {
    const targetList = selectionMode && selectedAlertsList.length > 0 ? selectedAlertsList : displayAlerts;
    if (targetList.length === 0) return;
    const exported = downloadIncidentsCsv(targetList, isVI ? 'vi' : 'en');
    if (exported) {
      showToast(t('incidents:toastExportSuccess'));
    }
  }, [selectionMode, selectedAlertsList, displayAlerts, isVI, t]);

  const handleBulkMarkSelectedRead = async () => {
    if (selectedUnreadAlerts.length === 0 || bulkMarkingRead) return;
    setBulkMarkingRead(true);
    try {
      const results = await Promise.allSettled(
        selectedUnreadAlerts.map(a => alertApi.markAlertRead(a.id))
      );
      const readMap = new Map<number, string>();
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') {
          const item = selectedUnreadAlerts[idx];
          readMap.set(item.id, res.value?.readAt || new Date().toISOString());
        }
      });
      if (readMap.size > 0) {
        setAlerts(prev => prev.map(a => (readMap.has(a.id) ? { ...a, readAt: readMap.get(a.id)! } : a)));
        window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
        showToast(
          isVI
            ? `Đã đánh dấu đã đọc ${readMap.size} sự cố đã chọn.`
            : `Marked ${readMap.size} selected alert(s) as read.`
        );
      } else {
        showToast(isVI ? 'Không thể cập nhật các sự cố đã chọn.' : 'Failed to update selected alerts.', true);
      }
    } finally {
      setBulkMarkingRead(false);
    }
  };

  // Derived KPI metrics
  const activeCount = useMemo(() => alerts.filter(a => isOpenAlertStatus(a.status)).length, [alerts]);
  const criticalCount = useMemo(() => alerts.filter(a => a.severity === 'CRITICAL').length, [alerts]);
  const unreadCount = useMemo(() => alerts.filter(a => !a.readAt).length, [alerts]);

  // Format Helper
  const formatDate = (dateStr?: string | null) => formatDateTime(dateStr, isVI);

  // Badges
  const renderSeverityBadge = (sev: string) => {
    const s = normalizeAlertSeverityKey(sev);
    if (s === 'CRITICAL') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/10 text-rose-700 border border-rose-300">
          <ShieldAlert className="w-3 h-3 mr-1 text-rose-600" />
          {t('incidents:sevCritical')}
        </span>
      );
    }
    if (s === 'HIGH') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-500/10 text-orange-800 border border-orange-300">
          <AlertTriangle className="w-3 h-3 mr-1 text-orange-600" />
          {t('incidents:sevHigh')}
        </span>
      );
    }
    if (s === 'WARNING') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-800 border border-amber-300">
          <AlertTriangle className="w-3 h-3 mr-1 text-amber-600" />
          {t('incidents:sevWarning')}
        </span>
      );
    }
    if (s === 'MEDIUM') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-yellow-500/10 text-yellow-800 border border-yellow-300">
          <AlertTriangle className="w-3 h-3 mr-1 text-yellow-600" />
          {t('incidents:sevMedium')}
        </span>
      );
    }
    if (s === 'LOW') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-500/10 text-slate-700 border border-slate-300">
          <Info className="w-3 h-3 mr-1 text-slate-500" />
          {t('incidents:sevLow')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-500/10 text-sky-800 border border-sky-300">
        <Info className="w-3 h-3 mr-1 text-sky-600" />
        {t('incidents:sevInfo')}
      </span>
    );
  };

  const locationLabel = (alert: AlertResponse): string | null => {
    if (shouldHideAlertLocation(alert)) {
      return null;
    }
    if (alert.locationStatus === 'PENDING') {
      return isVI ? 'Đang tự xác định vị trí Robot…' : 'Finding the robot’s location…';
    }
    const name = alert.zoneNameSnapshot || alert.location?.zoneName;
    if (name && alert.locationStatus === 'ESTIMATED') {
      return isVI ? `Khu vực ước tính: ${name}` : `Estimated area: ${name}`;
    }
    if (name) return isVI ? `Khu vực robot ghi nhận: ${name}` : `Robot-recorded area: ${name}`;
    if (alert.locationStatus === 'UNNAMED') {
      return isVI ? 'Khu vực robot ghi nhận: khu vực chưa được đặt tên' : 'Robot-recorded area: unnamed';
    }
    if (alert.locationStatus === 'UNKNOWN' || (!name && alert.positionX == null)) {
      return isVI ? 'Khu vực robot ghi nhận: chưa xác định' : 'Robot-recorded area: unknown';
    }
    return isVI ? 'Khu vực robot ghi nhận: khu vực chưa được đặt tên' : 'Robot-recorded area: unnamed';
  };

  const renderStatusBadge = (status: string) => {
    const key = normalizeAlertStatusKey(status);
    if (key === 'OPEN') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mr-1.5 animate-pulse" />
          {t('incidents:statusActive')}
        </span>
      );
    }
    if (key === 'RESOLVED') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
          {t('incidents:statusResolved')}
        </span>
      );
    }
    if (key === 'ACKNOWLEDGED') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
          {t('incidents:statusAcknowledged')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
        {status || '—'}
      </span>
    );
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none font-sans">
      {/* Toast Notification (Moved to bottom-right corner to avoid covering top tabs) */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-2xl border flex items-center space-x-2.5 text-xs font-bold transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${
            toastMessage.isError
              ? 'bg-rose-50 text-rose-800 border-rose-200 ring-1 ring-rose-300'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200 ring-1 ring-emerald-300'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${toastMessage.isError ? 'bg-rose-500' : 'bg-emerald-500'}`} />
          <span>{toastMessage.text}</span>
        </div>
      )}

      <h1 className="sr-only">{t('incidents:pageTitle')}</h1>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Alerts */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-blue-300 transition">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>{t('incidents:kpiTotalAlerts')}</span>
            <Radio className="w-4 h-4 text-blue-500" />
          </div>
          <div className="flex items-baseline space-x-2 mt-2">
            <span className="text-3xl font-black text-slate-900 font-mono tracking-tight">{totalAlerts}</span>
            <span className="text-[10px] text-slate-500 font-medium">hồ sơ đã ghi nhận</span>
          </div>
        </div>

        {/* Card 2: Active Alerts */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-rose-300 transition">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>{t('incidents:kpiActiveAlerts')}</span>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
          </div>
          <div className="flex items-baseline space-x-2 mt-2">
            <span className="text-3xl font-black text-rose-600 font-mono tracking-tight">{activeCount}</span>
            <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-100">
              Cần xử lý
            </span>
          </div>
        </div>

        {/* Card 3: Critical Severity */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-300 transition">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>{t('incidents:kpiCriticalAlerts')}</span>
            <ShieldAlert className="w-4 h-4 text-amber-500" />
          </div>
          <div className="flex items-baseline space-x-2 mt-2">
            <span className="text-3xl font-black text-amber-600 font-mono tracking-tight">{criticalCount}</span>
            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-100">
              Ưu tiên cao
            </span>
          </div>
        </div>

        {/* Card 4: Unread Alerts */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-emerald-300 transition">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>{t('incidents:kpiUnreadAlerts')}</span>
            <Bell className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="flex items-baseline space-x-2 mt-2">
            <span className="text-3xl font-black text-slate-900 font-mono tracking-tight">{unreadCount}</span>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
              Chưa đọc
            </span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          ALERTS CARD GRID (24 cards / page: 4x6)
         ========================================================================= */}
      <div ref={alertsGridRef} className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden space-y-4 scroll-mt-4">
          {/* Header Controls Bar */}
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">{t('incidents:tabAlerts')}</h2>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                {t('incidents:tabAlertsSubtitle')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                  <span>{t('incidents:btnClearFilters')}</span>
                </button>
              )}

              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAllRead}
                  onClick={handleMarkAllRead}
                  className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {markingAllRead ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-blue-600" />
                  )}
                  <span>
                    {markingAllRead
                      ? (isVI ? 'Đang xử lý...' : 'Updating...')
                      : t('incidents:btnMarkAllRead')}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSelectionMode(prev => {
                    const next = !prev;
                    if (!next) setSelectedAlertIds(new Set());
                    return next;
                  });
                }}
                data-testid="incidents-toggle-select-mode"
                className={`px-3 py-2 border rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                  selectionMode
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <CheckSquare className={`w-3.5 h-3.5 ${selectionMode ? 'text-sky-300' : 'text-slate-500'}`} />
                <span>
                  {selectionMode
                    ? (isVI ? 'Thoát chọn' : 'Cancel select')
                    : (isVI ? 'Chọn nhiều' : 'Select multiple')}
                </span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={displayAlerts.length === 0}
                data-testid="incidents-export-csv"
                className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t('incidents:btnExportCsv')}</span>
              </button>
            </div>
          </div>

          {/* Filters Bar */}
          <div className="px-5 pb-2 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
              {/* Search input */}
              <div className="lg:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder={t('incidents:searchPlaceholder')}
                  className="w-full pl-9 pr-3.5 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
                />
              </div>

              {/* Severity Filter */}
              <div className="lg:col-span-2">
                <select
                  value={filterSeverity}
                  onChange={e => {
                    setFilterSeverity(e.target.value);
                    setAlertCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:outline-hidden cursor-pointer"
                >
                  <option value="all">{t('incidents:filterAllSeverities')}</option>
                  <option value="CRITICAL">{t('incidents:sevCritical')}</option>
                  <option value="HIGH">{t('incidents:sevHigh')}</option>
                  <option value="WARNING">{t('incidents:sevWarning')}</option>
                  <option value="MEDIUM">{t('incidents:sevMedium')}</option>
                  <option value="LOW">{t('incidents:sevLow')}</option>
                  <option value="INFO">{t('incidents:sevInfo')}</option>
                </select>
              </div>

              {/* Status Filter */}
              <div className="lg:col-span-2">
                <select
                  value={filterStatus}
                  onChange={e => {
                    setFilterStatus(e.target.value);
                    setAlertCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:outline-hidden cursor-pointer"
                >
                  <option value="all">{t('incidents:filterAllStatuses')}</option>
                  <option value="OPEN">{t('incidents:statusActive')}</option>
                  <option value="ACKNOWLEDGED">{t('incidents:statusAcknowledged')}</option>
                  <option value="RESOLVED">{t('incidents:statusResolved')}</option>
                </select>
              </div>

              {/* Read / Unread Filter */}
              <div className="lg:col-span-2">
                <select
                  value={filterRead}
                  onChange={e => {
                    setFilterRead(e.target.value);
                    setAlertCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:outline-hidden cursor-pointer"
                >
                  <option value="all">{t('incidents:filterAllRead')}</option>
                  <option value="unread">{t('incidents:filterUnreadOnly')}</option>
                  <option value="read">{t('incidents:filterReadOnly')}</option>
                </select>
              </div>

              {/* Date Range Filter */}
              <div className="lg:col-span-2">
                <select
                  value={filterDateRange}
                  onChange={e => {
                    const nextRange = e.target.value;
                    setFilterDateRange(nextRange);
                    if (nextRange !== 'custom') {
                      setCustomFromDate('');
                      setCustomToDate('');
                    }
                    setAlertCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:outline-hidden cursor-pointer"
                >
                  <option value="all">{t('incidents:filterAllDates')}</option>
                  <option value="today">{t('incidents:filterToday')}</option>
                  <option value="7days">{t('incidents:filter7Days')}</option>
                  <option value="30days">{t('incidents:filter30Days')}</option>
                  <option value="custom">{t('incidents:filterCustomDate')}</option>
                </select>
              </div>
            </div>

            {filterDateRange === 'custom' && (
              <div className="flex flex-wrap items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-slate-50/80 border border-slate-200">
                <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-600">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>{t('incidents:dateFrom')}</span>
                </div>
                <input
                  type="date"
                  aria-label={t('incidents:dateFrom')}
                  value={customFromDate}
                  max={customToDate || undefined}
                  onChange={e => {
                    const val = e.target.value;
                    setCustomFromDate(val);
                    if (val && customToDate && val > customToDate) {
                      setCustomToDate(val);
                    }
                    setAlertCurrentPage(1);
                  }}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-400">→</span>
                <span className="text-xs font-bold text-slate-600">{t('incidents:dateTo')}</span>
                <input
                  type="date"
                  aria-label={t('incidents:dateTo')}
                  value={customToDate}
                  min={customFromDate || undefined}
                  onChange={e => {
                    const val = e.target.value;
                    setCustomToDate(val);
                    if (val && customFromDate && val < customFromDate) {
                      setCustomFromDate(val);
                    }
                    setAlertCurrentPage(1);
                  }}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500 cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Multi-select Bulk Actions Bar */}
          {selectionMode && (
            <div
              data-testid="incidents-bulk-bar"
              className="mx-5 flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-sky-50/80 border border-sky-200 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleToggleSelectAllPage}
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-sky-200 text-sky-800 font-bold hover:bg-sky-100/70 transition flex items-center gap-1.5 cursor-pointer"
                >
                  {allPageSelected ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                  <span>
                    {allPageSelected
                      ? (isVI ? 'Bỏ chọn trang này' : 'Unselect page')
                      : (isVI ? 'Chọn tất cả trang này' : 'Select all on page')}
                  </span>
                </button>
                <span className="font-bold text-slate-700">
                  {isVI
                    ? `Đã chọn ${selectedAlertsList.length} sự cố`
                    : `${selectedAlertsList.length} selected`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleBulkMarkSelectedRead}
                  disabled={selectedUnreadAlerts.length === 0 || bulkMarkingRead}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
                >
                  {bulkMarkingRead ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>
                    {isVI
                      ? `Đánh dấu đã đọc (${selectedUnreadAlerts.length})`
                      : `Mark read (${selectedUnreadAlerts.length})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={selectedAlertsList.length === 0}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {isVI
                      ? `Xuất CSV đã chọn (${selectedAlertsList.length})`
                      : `Export selected CSV (${selectedAlertsList.length})`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* 4x3 Card Grid (12 cards / page) */}
          <div className="px-5 pb-2 relative">
            {loadingAlerts && alerts.length > 0 && !isWaitingForPageData && (
              <div className="mb-3 h-1 w-full rounded-full overflow-hidden bg-slate-100">
                <div className="h-full w-full animate-shimmer bg-linear-to-r from-blue-400 via-sky-500 to-blue-400 opacity-80" />
              </div>
            )}
            {loadingAlerts && (alerts.length === 0 || isWaitingForPageData) ? (
              <div
                aria-busy="true"
                aria-label={t('incidents:loading')}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
              >
                {Array.from({ length: INCIDENTS_PAGE_SIZE }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between shadow-2xs"
                  >
                    <div className="relative aspect-video w-full animate-shimmer border-b border-slate-100">
                      <div className="absolute top-2.5 left-2.5 h-5 w-14 rounded-full bg-white/60" />
                      <div className="absolute top-2.5 right-2.5 h-5 w-14 rounded-full bg-white/60" />
                      <div className="absolute bottom-2 left-2.5 h-4 w-16 rounded-md bg-slate-300/60" />
                    </div>
                    <div className="p-3.5 space-y-2.5">
                      <div className="space-y-1.5">
                        <div className="h-3.5 w-3/4 rounded-md animate-shimmer" />
                        <div className="h-3 w-full rounded-md animate-shimmer" />
                        <div className="h-3 w-2/3 rounded-md animate-shimmer" />
                      </div>
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between gap-2">
                          <div className="h-4 w-20 rounded animate-shimmer" />
                          <div className="h-3 w-24 rounded animate-shimmer" />
                        </div>
                        <div className="h-3 w-1/2 rounded animate-shimmer" />
                        <div className="h-5 w-20 rounded-md animate-shimmer" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : paginatedAlerts.length === 0 ? (
              <div className="py-16 text-center text-slate-400 font-medium bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                {t('incidents:noAlertsFound')}
              </div>
            ) : (
              <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 transition-opacity duration-200 ${loadingAlerts ? 'opacity-75' : 'opacity-100'}`}>
                {paginatedAlerts.map((alert, idx) => {
                  const isUnread = !alert.readAt;
                  const isSelected = selectionMode && selectedAlertIds.has(alert.id);
                  const displayMessage = sanitizeAlertMessageForDisplay(alert);
                  const hideLocation = shouldHideAlertLocation(alert);
                  const cardLocationText = hideLocation ? null : locationLabel(alert);
                  return (
                    <div
                      key={alert.id}
                      onClick={() => {
                        if (selectionMode) toggleAlertSelection(alert.id);
                        else handleOpenDetail(alert);
                      }}
                      onMouseEnter={() => prefetchAlertFullMedia(alert)}
                      onMouseLeave={cancelPrefetchAlertFullMedia}
                      onFocus={() => prefetchAlertFullMedia(alert)}
                      className={`group rounded-2xl border overflow-hidden flex flex-col justify-between transition-all duration-200 cursor-pointer hover:shadow-lg hover:-translate-y-0.5 ${
                        isSelected
                          ? 'bg-sky-50/70 border-blue-600 ring-2 ring-blue-600/30 shadow-md'
                          : isUnread
                          ? 'bg-sky-50/30 border-blue-300 ring-1 ring-blue-500/20 shadow-xs'
                          : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                      }`}
                    >
                      <AlertCardHeader
                        alert={alert}
                        eager={idx < 12}
                        vi={isVI}
                        isUnread={isUnread}
                        severityBadge={renderSeverityBadge(alert.severity)}
                        typeLabel={formatAlertTypeLabel(alert.type, isVI)}
                        readLabel={isUnread ? t('incidents:badgeUnread') : t('incidents:badgeRead')}
                        readTitle={isUnread ? t('incidents:btnMarkRead') : t('incidents:btnMarkUnread')}
                        isTogglingRead={togglingReadIds.has(alert.id)}
                        onToggleRead={e => handleToggleRead(alert, e)}
                      />

                      {/* Card Body */}
                      <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
                        <div className="space-y-1">
                          <h3 className="text-xs font-extrabold text-slate-900 line-clamp-1 group-hover:text-blue-700 transition-colors">
                            {alert.title}
                          </h3>
                          {displayMessage && (
                            <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                              {displayMessage}
                            </p>
                          )}
                        </div>

                        <div className="space-y-2 pt-2 border-t border-slate-100">
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold truncate max-w-[52%]">
                              {formatSourceLabel(alert.source, isVI)}
                            </span>
                            <span className="font-mono text-slate-400 flex items-center space-x-1 shrink-0">
                              <Clock className="w-3 h-3" />
                              <span>{formatDate(alert.createdAt)}</span>
                            </span>
                          </div>
                          {!hideLocation && (alert.zoneNameSnapshot || alert.location?.zoneName || alert.locationStatus) && (
                            <div className="text-[10px] text-slate-500 truncate" title={cardLocationText ?? undefined}>
                              {alert.locationStatus === 'PENDING' || alert.locationStatus === 'ESTIMATED' ? cardLocationText
                                : alert.zoneNameSnapshot || alert.location?.zoneName
                                || (alert.locationStatus === 'UNNAMED'
                                  ? (isVI ? 'Khu vực chưa đặt tên' : 'Unnamed area')
                                  : (isVI ? 'Khu vực chưa xác định' : 'Area unknown'))}
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-1">
                            {renderStatusBadge(alert.status)}
                            {selectionMode && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold border ${
                                  isSelected
                                    ? 'bg-blue-600 text-white border-blue-600'
                                    : 'bg-slate-50 text-slate-500 border-slate-200'
                                }`}
                              >
                                {isSelected ? <CheckSquare className="w-3 h-3" /> : <Square className="w-3 h-3" />}
                                <span>{isSelected ? (isVI ? 'Đã chọn' : 'Selected') : (isVI ? 'Chọn' : 'Select')}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pagination */}
          <div className="p-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <div>
              {t('incidents:paginationShowing')}{' '}
              <strong className="text-slate-900">
                {loadingAlerts && isWaitingForPageData ? 0 : paginatedAlerts.length}
              </strong>{' '}
              / {t('incidents:paginationTotal')}{' '}
              <strong className="text-slate-900">{totalAlerts}</strong> {t('incidents:paginationAlerts')}
            </div>

            <div className="flex items-center space-x-1">
              <button
                type="button"
                disabled={alertCurrentPage <= 1}
                onClick={() => goToAlertPage(alertCurrentPage - 1)}
                onMouseEnter={() => prefetchAlertPage(alertCurrentPage - 1, effectiveAlertTotalPages, true)}
                onFocus={() => prefetchAlertPage(alertCurrentPage - 1, effectiveAlertTotalPages, true)}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-700 font-bold rounded-lg border border-blue-200 font-mono">
                {loadingAlerts && isWaitingForPageData && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                )}
                <span>{alertCurrentPage} / {effectiveAlertTotalPages}</span>
              </span>
              <button
                type="button"
                disabled={alertCurrentPage >= effectiveAlertTotalPages || (loadingAlerts && isWaitingForPageData)}
                onClick={() => goToAlertPage(alertCurrentPage + 1)}
                onMouseEnter={() => prefetchAlertPage(alertCurrentPage + 1, effectiveAlertTotalPages, true)}
                onFocus={() => prefetchAlertPage(alertCurrentPage + 1, effectiveAlertTotalPages, true)}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
      </div>

      {/* =========================================================================
          INSTANT LOADING SKELETON MODAL (prevents accidental clicks while uncached alert loads)
         ========================================================================= */}
      {!selectedAlert && loadingInitialAlertId !== null && (
        <div
          data-testid="incident-detail-loading-modal"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-in fade-in"
          onClick={() => {
            initialAlertReqSeqRef.current += 1;
            setLoadingInitialAlertId(null);
            onClearInitialAlertId?.();
          }}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200/80 shadow-2xl w-full max-w-4xl overflow-hidden grid grid-cols-1 md:grid-cols-12"
            onClick={e => e.stopPropagation()}
          >
            <div className="md:col-span-7 bg-slate-900 min-h-[260px] md:min-h-[420px] flex flex-col items-center justify-center gap-3 p-6 text-slate-300">
              <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
              <span className="text-xs font-semibold">
                {isVI ? 'Đang mở chi tiết sự cố...' : 'Opening incident details...'}
              </span>
            </div>
            <div className="md:col-span-5 p-5 sm:p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="h-5 w-24 rounded-full animate-shimmer" />
                  <button
                    type="button"
                    onClick={() => {
                      initialAlertReqSeqRef.current += 1;
                      setLoadingInitialAlertId(null);
                      onClearInitialAlertId?.();
                    }}
                    aria-label={isVI ? 'Đóng' : 'Close'}
                    className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="h-6 w-3/4 rounded-lg animate-shimmer" />
                <div className="space-y-2 rounded-2xl border border-slate-100 p-3.5">
                  <div className="h-3.5 w-full rounded animate-shimmer" />
                  <div className="h-3.5 w-5/6 rounded animate-shimmer" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="h-14 rounded-2xl animate-shimmer" />
                  <div className="h-14 rounded-2xl animate-shimmer" />
                  <div className="h-14 rounded-2xl animate-shimmer" />
                  <div className="h-14 rounded-2xl animate-shimmer" />
                </div>
              </div>
              <div className="flex justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    initialAlertReqSeqRef.current += 1;
                    setLoadingInitialAlertId(null);
                    onClearInitialAlertId?.();
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition cursor-pointer"
                >
                  {isVI ? 'Đóng' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ALERT DETAIL & MEDIA MODAL (MODERN 2-COLUMN SPLIT-VIEW)
         ========================================================================= */}
      {selectedAlert && (() => {
        const safeIndex = Math.min(activeMediaIndex, Math.max(0, alertMediaList.length - 1));
        const activeMedia = alertMediaList[safeIndex];
        const cachedCardThumbRaw = cardThumbnailCache.get(selectedAlert.id);
        const primaryThumbPath = getPrimaryImageThumbnailPath(selectedAlert);
        const cachedApiThumb = primaryThumbPath ? alertApi.getCachedThumbnailBlobUrl(primaryThumbPath) : undefined;
        const cachedCardThumb =
          (cachedCardThumbRaw && cachedCardThumbRaw !== 'NONE' ? cachedCardThumbRaw : null) ||
          cachedApiThumb ||
          null;
        const expectsVideo = classifyAlertMedia(selectedAlert) === 'VIDEO';
        const hasInstantThumbPreview = Boolean(loadingMedia && cachedCardThumb && !expectsVideo);
        const hasPlayableMedia = Boolean(activeMedia?.filePath) || hasInstantThumbPreview;
        const showMediaPane = loadingMedia || hasPlayableMedia;
        const detailMessage = sanitizeAlertMessageForDisplay(selectedAlert);
        const detailLocation = locationLabel(selectedAlert);
        const zoomableImageUrl = activeMedia?.mediaType === 'IMAGE' && activeMedia.filePath
          ? activeMedia.filePath
          : (hasInstantThumbPreview ? cachedCardThumb : null);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto animate-in fade-in"
            onClick={() => setSelectedAlert(null)}
          >
            <div
              className={`bg-white rounded-3xl border border-slate-200/80 shadow-2xl w-full overflow-hidden my-4 grid grid-cols-1 md:grid-cols-12 ${
                showMediaPane ? 'max-w-4xl' : 'max-w-xl'
              }`}
              onClick={e => e.stopPropagation()}
            >
              {/* LEFT COLUMN: Visual Evidence Showcase (hidden cleanly when no AVAILABLE media exists) */}
              {showMediaPane && (
              <div className="md:col-span-7 bg-slate-950 flex flex-col justify-between relative min-h-[280px] md:min-h-[460px]">
                {/* Top Overlay Bar */}
                <div className="absolute top-3.5 left-3.5 right-3.5 z-10 flex items-center justify-between pointer-events-none">
                  <div className="flex items-center space-x-2 pointer-events-auto">
                    {(activeMedia || hasInstantThumbPreview) && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-900/75 backdrop-blur-md text-white border border-white/15 flex items-center space-x-1.5">
                        {activeMedia?.mediaType === 'VIDEO' ? (
                          <VideoIcon className="w-3.5 h-3.5 text-sky-400" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        <span>{activeMedia?.mediaType === 'VIDEO' ? 'Video' : (isVI ? 'Hình ảnh bằng chứng' : 'Photo evidence')}</span>
                      </span>
                    )}
                  </div>

                  {zoomableImageUrl && (
                    <div className="flex items-center space-x-1.5 pointer-events-auto">
                      <button
                        type="button"
                        onClick={() => setLightboxImage({ url: zoomableImageUrl, title: selectedAlert.title })}
                        className="px-2.5 py-1 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white text-[11px] font-bold border border-white/15 flex items-center space-x-1 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{isVI ? 'Phóng to' : 'Zoom'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Main Media Display */}
                <div className="flex-1 flex items-center justify-center p-3">
                  {loadingMedia ? (
                    hasInstantThumbPreview && cachedCardThumb ? (
                      <div
                        onClick={() => setLightboxImage({ url: cachedCardThumb, title: selectedAlert.title })}
                        className="w-full h-full flex items-center justify-center cursor-zoom-in group/hero"
                        title={isVI ? 'Nhấn để phóng to ảnh' : 'Click to enlarge'}
                      >
                        <img
                          src={cachedCardThumb}
                          alt={selectedAlert.title}
                          className="w-full max-h-[400px] object-contain rounded-2xl group-hover/hero:scale-[1.02] transition-transform duration-300"
                        />
                      </div>
                    ) : (
                      <div className="w-full aspect-video max-h-[380px] rounded-2xl animate-shimmer-dark border border-white/10 flex flex-col items-center justify-center space-y-2.5 text-slate-300 text-xs">
                        <RefreshCw className="w-6 h-6 animate-spin text-sky-400" />
                        <span>{t('incidents:loading')}</span>
                      </div>
                    )
                  ) : !activeMedia || !activeMedia.filePath ? (
                    <div className="flex flex-col items-center justify-center text-center p-8 space-y-3">
                      <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-400">
                        <ImageIcon className="w-8 h-8 opacity-60" />
                      </div>
                      <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                        {t('incidents:modalNoMedia')}
                      </p>
                    </div>
                  ) : activeMedia.mediaType === 'VIDEO' ? (
                    <video
                      src={activeMedia.filePath}
                      controls
                      className="w-full max-h-[400px] rounded-2xl object-contain bg-black"
                      preload="metadata"
                    />
                  ) : (
                    <div
                      onClick={() => setLightboxImage({ url: activeMedia.filePath!, title: selectedAlert.title })}
                      className="w-full h-full flex items-center justify-center cursor-zoom-in group/hero"
                      title={isVI ? 'Nhấn để phóng to ảnh' : 'Click to enlarge'}
                    >
                      <img
                        src={activeMedia.filePath}
                        alt={selectedAlert.title}
                        className="w-full max-h-[400px] object-contain rounded-2xl group-hover/hero:scale-[1.02] transition-transform duration-300"
                      />
                    </div>
                  )}
                </div>

                {/* Thumbnail Strip (if multiple attachments) */}
                {alertMediaList.length > 1 && (
                  <div className="px-4 pb-3.5 pt-2 border-t border-white/10 flex items-center space-x-2 overflow-x-auto">
                    {alertMediaList.map((m, idx) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setActiveMediaIndex(idx)}
                        className={`relative w-14 h-10 rounded-lg overflow-hidden border-2 shrink-0 transition cursor-pointer ${
                          idx === safeIndex ? 'border-blue-500 ring-2 ring-blue-500/40' : 'border-white/15 opacity-60 hover:opacity-100'
                        }`}
                      >
                        {m.mediaType === 'IMAGE' && m.filePath ? (
                          <img src={m.filePath} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full bg-slate-800 flex items-center justify-center text-white">
                            <VideoIcon className="w-4 h-4" />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              )}

              {/* RIGHT COLUMN: Clean Alert Details */}
              <div className={`${showMediaPane ? 'md:col-span-5' : 'md:col-span-12'} flex flex-col justify-between bg-white`}>
                <div className="p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[75vh]">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {renderSeverityBadge(selectedAlert.severity)}
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                          {formatAlertTypeLabel(selectedAlert.type, isVI)}
                        </span>
                      </div>
                      <h3 className="text-lg font-extrabold text-slate-900 leading-snug">
                        {selectedAlert.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedAlert(null)}
                      className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Message */}
                  {detailMessage && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {t('incidents:modalAlertMessage')}
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed font-medium">
                        {detailMessage}
                      </p>
                    </div>
                  )}

                  {detailLocation && (
                    <div className="p-3 rounded-xl bg-orange-50/70 border border-orange-200/80">
                      <div className="text-[10px] font-bold text-orange-700/70 uppercase tracking-wider">
                        {isVI ? 'Khu vực' : 'Location'}
                      </div>
                      <div className="text-xs font-semibold text-slate-800 mt-1.5">{detailLocation}</div>
                      {!isVI && selectedAlert.positionX != null && selectedAlert.positionY != null && (
                        <div className="text-[10px] font-mono text-slate-500 mt-1">
                          x={Number(selectedAlert.positionX).toFixed(2)} m, y={Number(selectedAlert.positionY).toFixed(2)} m
                        </div>
                      )}
                    </div>
                  )}

                  {/* 2x2 Info Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thStatus')}</div>
                      <div className="mt-1.5">{renderStatusBadge(selectedAlert.status)}</div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thSource')}</div>
                      <div className="text-xs font-bold text-slate-800 mt-1.5">
                        {formatSourceLabel(selectedAlert.source, isVI)}
                        {selectedAlert.category ? ` · ${isVI ? formatCategoryLabel(selectedAlert.category, true) : selectedAlert.category}` : ''}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thTime')}</div>
                      <div className="text-[11px] font-mono font-semibold text-slate-800 mt-1.5">
                        {formatDate(selectedAlert.firstDetectedAt || selectedAlert.createdAt)}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thReadState')}</div>
                      <div className="text-xs font-bold mt-1.5">
                        {selectedAlert.readAt ? (
                          <span className="text-emerald-600">{t('incidents:badgeRead')}</span>
                        ) : (
                          <span className="text-rose-600">{t('incidents:badgeUnread')}</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedAlert(null)}
                    className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
                  >
                    {t('incidents:btnClose')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* =========================================================================
          FULLSCREEN IMAGE LIGHTBOX
         ========================================================================= */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8 animate-in fade-in"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-5 right-5 p-2.5 rounded-full bg-white/10 hover:bg-white/25 text-white transition cursor-pointer"
            title={t('incidents:btnClose')}
          >
            <X className="w-6 h-6" />
          </button>
          <div
            className="max-w-5xl max-h-[90vh] flex flex-col items-center space-y-3"
            onClick={e => e.stopPropagation()}
          >
            <img
              src={lightboxImage.url}
              alt={lightboxImage.title}
              className="max-w-full max-h-[82vh] object-contain rounded-2xl shadow-2xl border border-white/10"
            />
            <span className="text-xs text-slate-300 font-medium">{lightboxImage.title}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export { IncidentsView as IncidentsPage };
