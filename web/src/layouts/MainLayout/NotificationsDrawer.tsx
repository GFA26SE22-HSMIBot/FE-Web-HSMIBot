import { useAppTranslation } from '../../i18n';
import { useModalFocus } from '../../components/ui/useModalFocus';
import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  ShieldAlert, 
  AlertTriangle, 
  Info, 
  CheckCircle2, 
  Send, 
  CheckCheck,
  Flame,
  UserX,
  DoorOpen,
  Dog,
  RefreshCw,
  Bell,
  BellOff,
  PlusCircle,
  Clock,
  ChevronRight,
  Image as ImageIcon,
  MapPin,
  Wind,
  Thermometer,
  Bot,
  Loader2
} from 'lucide-react';
import { Language, SecurityIncident } from '../../types';
import { formatTimeOnly } from '../../utils/dateTime';
import { alertApi, AlertResponse } from '../../services/alertApi';
import { robotApi, type RobotView } from '../../services/robotApi';
import { alertAreaLabel, sanitizeAlertMessageForDisplay } from '../../services/alertNotifications';
import { alertSeverityTone } from '../../services/alertSeverity';
import { REALTIME_EVENT, RealtimeEvent } from '../../services/realtimeClient';
import {
  formatIncidentSourceLabel,
  formatRelativeIncidentTime,
} from '../../features/dashboard/components/DashboardIncidentsFeed';
import {
  IncidentPhotoPreviewModal,
  IncidentPhotoPreviewTarget,
} from '../../components/ui/IncidentPhotoPreviewModal';

interface NotificationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  incidents: SecurityIncident[];
  onResolveIncident: (id: string) => void | Promise<void>;
  onDispatchRobot: (incident: SecurityIncident) => void;
  lang: Language;
  hasHouses?: boolean;
  selectedHouseId?: number;
  onOpenCreateHouse?: () => void;
  onNavigateToAlert?: (alertId: number | string, snapshot?: AlertResponse | null) => void;
  onRefreshUnreadCount?: () => void;
}

const formatDrawerSource = (source?: string, vi = true): string => {
  const s = (source || '').toUpperCase();
  if (s === 'ROBOT') return vi ? 'Robot tuần tra' : 'Patrol Robot';
  if (s === 'SENSOR') return vi ? 'Cảm biến' : 'Sensor';
  if (s === 'SYSTEM') return vi ? 'Hệ thống' : 'System';
  if (s === 'MANUAL') return vi ? 'Người dùng' : 'User';
  return source || (vi ? 'Robot tuần tra' : 'Patrol Robot');
};

const resolveAlertPrimaryEvidence = (alert: AlertResponse) => {
  const list = alert.evidence || [];
  const imageEv = list.find(ev => {
    if (ev.mediaType !== 'IMAGE') return false;
    const st = (ev.uploadStatus || '').toUpperCase();
    return st === 'AVAILABLE' || !st;
  });
  const videoEv = list.find(ev => ev.mediaType === 'VIDEO');
  const thumbnailPath = imageEv
    ? (imageEv.thumbnailUrl || (imageEv.mediaId ? `/api/media/${imageEv.mediaId}/thumbnail` : null))
    : null;
  return {
    thumbnailPath,
    mediaId: imageEv?.mediaId ?? videoEv?.mediaId ?? null,
    hasVideo: Boolean(videoEv),
  };
};

const DrawerAlertVisual: React.FC<{
  type: string;
  severity?: string;
  thumbnailPath?: string | null;
  title: string;
  onPreviewPhoto?: (e: React.MouseEvent) => void;
}> = ({ type, severity, thumbnailPath, title, onPreviewPhoto }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(() =>
    thumbnailPath ? alertApi.getCachedThumbnailBlobUrl(thumbnailPath) ?? null : null
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!thumbnailPath) {
      setThumbUrl(null);
      return;
    }
    const cached = alertApi.getCachedThumbnailBlobUrl(thumbnailPath);
    if (cached) {
      setThumbUrl(cached);
      return;
    }
    let active = true;
    alertApi
      .fetchMediaThumbnailBlobUrl(thumbnailPath)
      .then((url) => {
        if (active) setThumbUrl(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [thumbnailPath]);

  if (thumbnailPath && !failed) {
    return (
      <button
        type="button"
        onClick={onPreviewPhoto}
        title={title}
        className="group/dthumb relative h-12 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 cursor-pointer hover:ring-2 hover:ring-blue-400 transition"
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={title}
            className="h-full w-full object-cover group-hover/dthumb:scale-105 transition-transform"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="h-full w-full animate-shimmer" />
        )}
        <span className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-md bg-slate-900/75 text-white">
          <ImageIcon className="h-2.5 w-2.5" />
        </span>
      </button>
    );
  }

  const tLower = (type || '').toLowerCase();
  const tone = alertSeverityTone(severity || '');
  const boxTone =
    tone === 'critical'
      ? 'bg-rose-100 text-rose-600 border-rose-200'
      : tone === 'warning'
        ? 'bg-amber-100 text-amber-700 border-amber-200'
        : 'bg-slate-100 text-slate-600 border-slate-200';

  let Icon = AlertTriangle;
  if (tLower.includes('fire')) Icon = Flame;
  else if (tLower.includes('smoke') || tLower.includes('gas') || tLower.includes('air_quality')) Icon = Wind;
  else if (tLower.includes('temp') || tLower.includes('humid')) Icon = Thermometer;
  else if (tLower.includes('intruder') || tLower.includes('face') || tLower.includes('person')) Icon = UserX;
  else if (tLower.includes('door') || tLower.includes('window')) Icon = DoorOpen;
  else if (tLower.includes('patrol') || tLower.includes('stuck') || tLower.includes('obstacle') || tLower.includes('navigation')) Icon = Bot;

  return (
    <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${boxTone}`}>
      <Icon className="h-5 w-5" />
    </div>
  );
};

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  isOpen,
  onClose,
  incidents,
  onResolveIncident,
  onDispatchRobot,
  lang,
  hasHouses = true,
  selectedHouseId,
  onOpenCreateHouse,
  onNavigateToAlert,
  onRefreshUnreadCount
}) => {
  const { t, isVI } = useAppTranslation();

  const [realAlerts, setRealAlerts] = useState<AlertResponse[]>([]);
  const [robots, setRobots] = useState<RobotView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [readFailed, setReadFailed] = useState(false);
  const requestId = React.useRef(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [hasClickedLoadMoreOnce, setHasClickedLoadMoreOnce] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [markingAlertIds, setMarkingAlertIds] = useState<Set<number>>(() => new Set());
  const [markingFallbackIds, setMarkingFallbackIds] = useState<Set<string>>(() => new Set());
  const [previewTarget, setPreviewTarget] = useState<IncidentPhotoPreviewTarget | null>(null);

  const panel = useModalFocus(isOpen && !previewTarget, onClose);

  useEffect(() => {
    if (!isOpen || !selectedHouseId) return;
    const controller = new AbortController();
    robotApi.listHouseRobots(selectedHouseId, controller.signal).then(setRobots).catch(() => {
      if (!controller.signal.aborted) setRobots([]);
    });
    return () => controller.abort();
  }, [isOpen, selectedHouseId]);

  const fetchAlerts = useCallback(async () => {
    const id = ++requestId.current;
    setLoadFailed(false);
    setMoreFailed(false);
    setReadFailed(false);
    setLoadingMore(false);
    if (!hasHouses) {
      setRealAlerts([]);
      setLoading(false);
      setHasMore(false);
      return;
    }
    setLoading(true);
    setPage(0);
    setHasClickedLoadMoreOnce(false);
    try {
      const res = await alertApi.listAlerts({
        houseId: selectedHouseId,
        page: 0,
        size: 10,
        sort: 'createdAt,desc',
      });
      if (id !== requestId.current) return;
      const items = res.content || [];
      setRealAlerts(items);
      setHasMore(!res.last && items.length === 10);
    } catch {
      if (id !== requestId.current) return;
      setLoadFailed(true);
      setHasMore(false);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [hasHouses, selectedHouseId]);

  const loadMoreAlerts = useCallback(async () => {
    if (loading || loadingMore || !hasMore || !hasHouses) return;
    const id = requestId.current;
    setMoreFailed(false);
    setLoadingMore(true);
    const nextPage = page + 1;
    try {
      const res = await alertApi.listAlerts({
        houseId: selectedHouseId,
        page: nextPage,
        size: 10,
        sort: 'createdAt,desc',
      });
      if (id !== requestId.current) return;
      const newItems = res.content || [];
      setRealAlerts(prev => {
        const existingIds = new Set(prev.map(a => a.id));
        const filteredNew = newItems.filter(item => !existingIds.has(item.id));
        return [...prev, ...filteredNew];
      });
      setPage(nextPage);
      setHasMore(!res.last && newItems.length === 10);
    } catch {
      if (id !== requestId.current) return;
      setMoreFailed(true);
      setHasClickedLoadMoreOnce(false);
    } finally {
      if (id === requestId.current) setLoadingMore(false);
    }
  }, [loading, loadingMore, hasMore, hasHouses, page, selectedHouseId]);

  const handleFirstTimeLoadMore = () => {
    setHasClickedLoadMoreOnce(true);
    loadMoreAlerts();
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < 60) {
      if (hasClickedLoadMoreOnce && hasMore && !loadingMore && !loading) {
        loadMoreAlerts();
      }
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchAlerts();
    } else {
      setPreviewTarget(null);
    }
    return () => { requestId.current++; };
  }, [isOpen, fetchAlerts]);

  // Realtime WebSocket listener for alert updates across devices (Web <-> Mobile)
  useEffect(() => {
    const handleRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (!detail) return;
      if (selectedHouseId && detail.houseId && detail.houseId !== selectedHouseId) return;

      if (detail.eventType === 'alert.read') {
        const targetId = detail.data?.alertId;
        const readAt = (detail.data?.readAt as string) || new Date().toISOString();
        if (targetId) {
          setRealAlerts(prev => prev.map(a => a.id === targetId ? { ...a, readAt } : a));
          onRefreshUnreadCount?.();
        }
      } else if (detail.eventType === 'alert.read_all') {
        const readAt = (detail.data?.readAt as string) || new Date().toISOString();
        setRealAlerts(prev => prev.map(a => ({ ...a, readAt: a.readAt || readAt })));
        onRefreshUnreadCount?.();
      } else if (detail.eventType === 'alert.updated' && detail.data?.reason === 'LOCATION') {
        const { alertId, message, zoneNameSnapshot, locationStatus, locationSource, locationTimestamp } = detail.data;
        if (typeof alertId !== 'number') return;
        setRealAlerts(prev => prev.map(alert => alert.id === alertId ? {
          ...alert,
          message: typeof message === 'string' ? message : alert.message,
          zoneNameSnapshot: typeof zoneNameSnapshot === 'string' ? zoneNameSnapshot : null,
          locationStatus: typeof locationStatus === 'string' ? locationStatus : alert.locationStatus,
          locationSource: typeof locationSource === 'string' ? locationSource : alert.locationSource,
          locationTimestamp: typeof locationTimestamp === 'string' ? locationTimestamp : alert.locationTimestamp,
        } : alert));
      } else if (detail.eventType === 'alert.created') {
        if (isOpen) fetchAlerts();
        onRefreshUnreadCount?.();
      }
    };

    window.addEventListener(REALTIME_EVENT, handleRealtime);
    return () => {
      window.removeEventListener(REALTIME_EVENT, handleRealtime);
    };
  }, [isOpen, selectedHouseId, fetchAlerts, onRefreshUnreadCount]);

  const handleMarkAlertRead = async (alertId: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (markingAlertIds.has(alertId)) return;
    setReadFailed(false);
    setMarkingAlertIds(prev => {
      const next = new Set(prev);
      next.add(alertId);
      return next;
    });
    try {
      const updated = await alertApi.markAlertRead(alertId);
      const readAt = updated?.readAt || new Date().toISOString();
      setRealAlerts(prev => prev.map(a => a.id === alertId ? { ...a, readAt } : a));
      onRefreshUnreadCount?.();
    } catch {
      setReadFailed(true);
    } finally {
      setMarkingAlertIds(prev => {
        const next = new Set(prev);
        next.delete(alertId);
        return next;
      });
    }
  };

  const handleMarkFallbackRead = async (incidentId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (markingFallbackIds.has(incidentId)) return;
    setMarkingFallbackIds(prev => {
      const next = new Set(prev);
      next.add(incidentId);
      return next;
    });
    try {
      await Promise.resolve(onResolveIncident(incidentId));
    } finally {
      setMarkingFallbackIds(prev => {
        const next = new Set(prev);
        next.delete(incidentId);
        return next;
      });
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAllRead) return;
    setReadFailed(false);
    setMarkingAllRead(true);
    try {
      await alertApi.markAllAlertsRead(selectedHouseId);
      const nowIso = new Date().toISOString();
      setRealAlerts(prev => prev.map(a => ({ ...a, readAt: a.readAt || nowIso })));
      onRefreshUnreadCount?.();
    } catch {
      setReadFailed(true);
    } finally {
      setMarkingAllRead(false);
    }
  };

  const handleAlertClick = (alert: AlertResponse) => {
    if (!alert.readAt) {
      void handleMarkAlertRead(alert.id);
    }
    onClose();
    onNavigateToAlert?.(alert.id, alert);
  };

  const handleIncidentClick = (incident: SecurityIncident) => {
    onClose();
    onNavigateToAlert?.(incident.id);
  };

  const getAlertIcon = (type: string) => {
    const tLower = (type || '').toLowerCase();
    if (tLower.includes('fire') || tLower.includes('smoke') || tLower.includes('temp')) {
      return <Flame className="w-4 h-4 text-red-500" />;
    }
    if (tLower.includes('intruder') || tLower.includes('face') || tLower.includes('person')) {
      return <UserX className="w-4 h-4 text-amber-500" />;
    }
    if (tLower.includes('door') || tLower.includes('window')) {
      return <DoorOpen className="w-4 h-4 text-blue-500" />;
    }
    return <AlertTriangle className="w-4 h-4 text-amber-500" />;
  };

  const getSeverityBadge = (severity: string, alertType?: string) => {
    const tone = alertSeverityTone(severity);
    if (tone === 'critical') {
      return (
        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-red-100 text-red-700 border border-red-200">
          {isVI ? 'Khẩn cấp' : 'Critical'}
        </span>
      );
    }
    if (tone === 'warning') {
      return (
        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-800 border border-amber-200">
          {alertType === 'AIR_QUALITY' && severity.toUpperCase() === 'HIGH'
            ? (isVI ? 'Mức cao' : 'High') : (isVI ? 'Cảnh báo' : 'Warning')}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-100 text-blue-700 border border-blue-200">
        {isVI ? 'Thông tin' : 'Info'}
      </span>
    );
  };

  const unreadAlertsCount = !hasHouses
    ? 0
    : (realAlerts.length > 0
      ? realAlerts.filter(a => !a.readAt).length
      : loadFailed ? incidents.filter(i => !i.resolved).length : 0);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 overflow-hidden select-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
        />

        {/* Slide-over Drawer Panel from Right */}
        <div className="fixed inset-y-0 right-0 w-full max-w-md flex">
          <motion.div
            ref={panel}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="notifications-title"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="w-full min-w-0 outline-none bg-white border-l border-slate-200 shadow-2xl flex flex-col justify-between"
          >
            {/* Header */}
            <div className="p-3 sm:p-5 border-b border-slate-200 flex flex-wrap gap-y-2 items-center justify-between bg-slate-50/70">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="notifications-title" className="text-base font-bold text-slate-900">
                    {isVI ? 'Thông báo & Sự cố' : 'Alerts & Incidents'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {loading ? (isVI ? 'Đang tải…' : 'Loading…')
                      : loadFailed ? (isVI ? 'Chưa cập nhật' : 'Not up to date')
                      : hasMore ? (isVI ? 'Chưa đọc trong danh sách' : 'Unread in this list') + ' · ' + unreadAlertsCount
                      : (isVI ? 'Chưa đọc' : 'Unread') + ' · ' + unreadAlertsCount}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-1.5">
                {hasHouses && (
                  <button
                    onClick={handleMarkAllRead}
                    disabled={loading || markingAllRead || (!hasMore && unreadAlertsCount === 0)}
                    title={isVI ? 'Đánh dấu tất cả là đã đọc' : 'Mark all as read'}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 border cursor-pointer disabled:opacity-60 ${
                      unreadAlertsCount > 0
                        ? 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 shadow-2xs'
                        : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    {markingAllRead ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                    ) : (
                      <CheckCheck className="w-3.5 h-3.5" />
                    )}
                    <span className="max-[430px]:sr-only">{markingAllRead ? (isVI ? 'Đang xử lý...' : 'Updating...') : (isVI ? 'Đọc tất cả' : 'Read all')}</span>
                  </button>
                )}
                <button
                  onClick={fetchAlerts}
                  disabled={loading || !hasHouses}
                  title={isVI ? 'Làm mới' : 'Refresh'}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
                </button>
                <button
                  onClick={onClose}
                  aria-label={isVI ? 'Đóng thông báo' : 'Close notifications'}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {hasHouses && (loadFailed || readFailed) && (
              <div role="alert" className="mx-4 mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                {loadFailed && <p>{isVI ? 'Chưa tải được thông báo mới nhất.' : 'Could not load the latest notifications.'}</p>}
                {readFailed && <p>{isVI ? 'Chưa đánh dấu được là đã đọc. Vui lòng thử lại.' : 'Could not mark as read. Please try again.'}</p>}
                {loadFailed && <button type="button" onClick={fetchAlerts} className="mt-1 font-bold underline cursor-pointer">{isVI ? 'Thử lại' : 'Try again'}</button>}
              </div>
            )}
            {/* List of Real Alerts or Incidents */}
            <div
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto p-4 space-y-3 divide-y divide-slate-100"
            >
              {!hasHouses ? (
                <div className="py-16 px-4 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4 border border-blue-100 shadow-2xs">
                    <BellOff className="w-7 h-7 text-blue-500" />
                  </div>
                  <h4 className="text-base font-bold text-slate-800 mb-1.5">
                    {isVI ? 'Chưa có thông báo nào' : 'No Notifications'}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed mb-6">
                    {isVI
                      ? 'Bạn chưa thiết lập hoặc tham gia ngôi nhà nào. Hãy tạo ngôi nhà để nhận thông báo và cảnh báo từ robot.'
                      : 'You do not have a house configured yet. Create or join a house to start receiving security alerts from your robot.'}
                  </p>
                  {onOpenCreateHouse && (
                    <button
                      onClick={() => {
                        onClose();
                        onOpenCreateHouse();
                      }}
                      className="inline-flex items-center space-x-1.5 py-2.5 px-5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold transition shadow-md shadow-blue-500/20 cursor-pointer"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>{isVI ? 'Tạo ngôi nhà đầu tiên' : 'Create First House'}</span>
                    </button>
                  )}
                </div>
              ) : realAlerts.length > 0 ? (
                <>
                  {realAlerts.map(alert => {
                    const { thumbnailPath, mediaId } = resolveAlertPrimaryEvidence(alert);
                    const displayMessage = sanitizeAlertMessageForDisplay(alert);
                    const realPlace = alertAreaLabel(alert, isVI) || formatIncidentSourceLabel(alert.source, isVI);
                    const robotName = robots.find(robot => robot.robotId === alert.robotId)?.robotName;
                    const detectedAt = alert.firstDetectedAt || alert.createdAt;
                    const smartTime = formatRelativeIncidentTime(detectedAt, formatTimeOnly(detectedAt, isVI), isVI);

                    const openDrawerPhotoModal = (e: React.MouseEvent) => {
                      e.stopPropagation();
                      setPreviewTarget({
                        id: alert.id,
                        title: alert.title,
                        desc: displayMessage,
                        placeLabel: realPlace,
                        timeLabel: smartTime,
                        thumbnailPath,
                        mediaId,
                      });
                    };

                    return (
                      <div
                        key={alert.id}
                        onClick={() => handleAlertClick(alert)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer hover:shadow-md ${
                          alert.readAt
                            ? 'bg-slate-50/70 border-slate-200 opacity-80 hover:opacity-100'
                            : alertSeverityTone(alert.severity) === 'critical'
                            ? 'bg-red-50/60 border-red-200 shadow-2xs hover:bg-red-50'
                            : alertSeverityTone(alert.severity) === 'warning'
                            ? 'bg-amber-50/60 border-amber-200 shadow-2xs hover:bg-amber-50'
                            : 'bg-white border-slate-200 shadow-2xs hover:bg-slate-50/80'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <DrawerAlertVisual
                            type={alert.type}
                            severity={alert.severity}
                            thumbnailPath={thumbnailPath}
                            title={alert.title}
                            onPreviewPhoto={thumbnailPath ? openDrawerPhotoModal : undefined}
                          />

                          <div className="min-w-0 flex-1">
                            {/* Top row */}
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 line-clamp-1">
                                {alert.title}
                              </span>
                              <div className="shrink-0">
                                {getSeverityBadge(alert.severity, alert.type)}
                              </div>
                            </div>

                            {/* Description */}
                            {displayMessage && (
                              <p className="mt-1 text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                                {displayMessage}
                              </p>
                            )}

                            {/* Metadata */}
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 font-medium">
                              <span className="inline-flex items-center truncate max-w-[160px]" title={realPlace}>
                                <MapPin className="w-3 h-3 mr-0.5 text-slate-400 shrink-0" />
                                <span className="truncate">{realPlace}</span>
                              </span>
                              <span className="text-slate-300">•</span>
                              <span className="inline-flex items-center text-[10px] text-slate-500">
                                <Clock className="w-3 h-3 mr-0.5 text-slate-400" />
                                {smartTime}
                              </span>
                              {robotName && (
                                <span className="inline-flex items-center gap-1">
                                  <Bot className="w-3 h-3 text-slate-400 shrink-0" />
                                  {robotName}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-slate-100/80">
                          <div className="flex items-center gap-2">
                            {thumbnailPath && (
                              <button
                                type="button"
                                onClick={openDrawerPhotoModal}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                              >
                                <ImageIcon className="w-3 h-3" />
                                <span>{isVI ? 'Xem ảnh' : 'View photo'}</span>
                              </button>
                            )}
                            <span className="text-[11px] text-blue-600 font-semibold flex items-center space-x-0.5 hover:underline">
                              <span>{isVI ? 'Xem chi tiết' : 'View details'}</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          </div>

                          {!alert.readAt ? (
                            <button
                              type="button"
                              disabled={markingAlertIds.has(alert.id) || markingAllRead}
                              onClick={(e) => handleMarkAlertRead(alert.id, e)}
                              className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold transition cursor-pointer shadow-2xs disabled:opacity-70 disabled:cursor-not-allowed"
                            >
                              {markingAlertIds.has(alert.id) && (
                                <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                              )}
                              <span>
                                {markingAlertIds.has(alert.id)
                                  ? (isVI ? 'Đang cập nhật...' : 'Updating...')
                                  : (isVI ? 'Đánh dấu đã đọc' : 'Mark as read')}
                              </span>
                            </button>
                          ) : (
                            <div className="flex items-center text-[11px] font-semibold text-emerald-600 space-x-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isVI ? 'Đã đọc' : 'Read'}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Nút 'Xem thông báo trước đó' chỉ hiển thị lần đầu khi kéo hết 10 thông báo */}
                  {moreFailed && <p role="alert" className="p-2 text-xs text-amber-700">{isVI ? 'Chưa tải được thông báo trước đó. Vui lòng thử lại.' : 'Could not load older notifications. Please try again.'}</p>}
                  {!hasClickedLoadMoreOnce && hasMore && (
                    <div className="pt-2 pb-2 text-center">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={handleFirstTimeLoadMore}
                        className="w-full py-2.5 px-4 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-700 font-bold text-xs transition flex items-center justify-center space-x-1.5 shadow-2xs cursor-pointer"
                      >
                        {loadingMore ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{isVI ? 'Xem thông báo trước đó' : 'Load previous notifications'}</span>
                      </button>
                    </div>
                  )}

                  {/* Lần 2, 3,... tự động tải thêm khi cuộn full (infinite scroll như FB) */}
                  {hasClickedLoadMoreOnce && loadingMore && (
                    <div className="py-3 text-center flex items-center justify-center space-x-2 text-xs text-slate-500 font-medium">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600" />
                      <span>{isVI ? 'Đang tải thêm thông báo...' : 'Loading more notifications...'}</span>
                    </div>
                  )}

                  {!loading && !loadFailed && !hasMore && realAlerts.length >= 10 && (
                    <div className="py-3 text-center text-[11px] text-slate-400 font-medium">
                      {isVI ? 'Đã hiển thị tất cả thông báo' : 'All notifications displayed'}
                    </div>
                  )}
                </>
              ) : loading ? (
                <div className="animate-shimmer h-24 rounded-xl" aria-hidden="true" />
              ) : loadFailed && !incidents.length ? null : !loadFailed ? (
                <div className="py-16 text-center">
                  <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-slate-700">
                    {isVI ? 'Chưa có thông báo nào' : 'No notifications yet'}
                  </p>
                </div>
              ) : (
                incidents.map((incident) => {
                  const title = incident.title || (lang === 'vi' ? incident.titleVI : incident.titleEN);
                  const desc = incident.desc || (lang === 'vi' ? incident.descVI : incident.descEN);
                  const zone = (incident.zone || (lang === 'vi' ? incident.zoneVI : incident.zoneEN) || '').trim() || formatIncidentSourceLabel(incident.source, isVI);
                  const smartTime = formatRelativeIncidentTime(incident.createdAt, incident.timestamp, isVI);
                  const openFallbackPhotoModal = (e: React.MouseEvent) => {
                    e.stopPropagation();
                    setPreviewTarget({
                      id: incident.id,
                      title,
                      desc,
                      placeLabel: zone,
                      timeLabel: smartTime,
                      thumbnailPath: incident.thumbnailPath,
                      mediaId: incident.mediaId,
                    });
                  };

                  return (
                    <div
                      key={incident.id}
                      onClick={() => handleIncidentClick(incident)}
                      className={`p-3 rounded-xl border transition-all cursor-pointer hover:shadow-md ${
                        incident.resolved
                          ? 'bg-slate-50/70 border-slate-200 opacity-75'
                          : incident.severity === 'danger'
                            ? 'bg-red-50/50 border-red-200'
                            : incident.severity === 'warning'
                              ? 'bg-amber-50/50 border-amber-200'
                              : 'bg-white border-slate-200 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <DrawerAlertVisual
                          type={incident.alertType || ''}
                          severity={incident.alertSeverity || incident.severity}
                          thumbnailPath={incident.thumbnailPath}
                          title={title}
                          onPreviewPhoto={incident.thumbnailPath ? openFallbackPhotoModal : undefined}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 line-clamp-1">
                              {title}
                            </span>
                            {getSeverityBadge(incident.severity)}
                          </div>
                          <p className="mt-1 text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                            {desc}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 font-medium">
                            <span className="inline-flex items-center truncate max-w-[160px]">
                              <MapPin className="w-3 h-3 mr-0.5 text-slate-400 shrink-0" />
                              <span className="truncate">{zone}</span>
                            </span>
                            <span className="text-[10px] text-slate-500">{smartTime}</span>
                          </div>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-slate-100/80">
                        <div className="flex items-center gap-2">
                          {incident.thumbnailPath && (
                            <button
                              type="button"
                              onClick={openFallbackPhotoModal}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                            >
                              <ImageIcon className="w-3 h-3" />
                              <span>{isVI ? 'Xem ảnh' : 'View photo'}</span>
                            </button>
                          )}
                          <span className="text-[11px] text-blue-600 font-semibold flex items-center space-x-0.5 hover:underline">
                            <span>{isVI ? 'Xem chi tiết' : 'View details'}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                        {!incident.resolved ? (
                          <button
                            type="button"
                            disabled={markingFallbackIds.has(incident.id) || markingAllRead}
                            onClick={(e) => handleMarkFallbackRead(incident.id, e)}
                            className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold transition cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                          >
                            {markingFallbackIds.has(incident.id) && (
                              <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                            )}
                            <span>
                              {markingFallbackIds.has(incident.id)
                                ? (isVI ? 'Đang cập nhật...' : 'Updating...')
                                : (isVI ? 'Đánh dấu đã xem' : 'Mark read')}
                            </span>
                          </button>
                        ) : (
                          <div className="flex items-center text-[11px] font-semibold text-emerald-600 space-x-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isVI ? 'Đã đọc' : 'Read'}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                {isVI ? 'Điều phối An ninh HSMIBot' : 'HSMIBot Security Dispatch'}
              </span>
              {hasHouses && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={loading || markingAllRead || (!hasMore && unreadAlertsCount === 0)}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {markingAllRead ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCheck className="w-4 h-4" />
                  )}
                  <span>{markingAllRead ? (isVI ? 'Đang xử lý...' : 'Updating...') : (isVI ? 'Đánh dấu tất cả đã đọc' : 'Mark all as read')}</span>
                </button>
              )}
            </div>
          </motion.div>
        </div>

        <IncidentPhotoPreviewModal
          target={previewTarget}
          vi={isVI}
          onClose={() => setPreviewTarget(null)}
          onViewDetails={(alertId) => {
            const numericId = Number(alertId);
            let matched: AlertResponse | null = null;
            if (Number.isSafeInteger(numericId) && numericId > 0) {
              matched = realAlerts.find((a) => a.id === numericId) ?? null;
              if (matched && !matched.readAt) {
                void handleMarkAlertRead(numericId);
              }
            }
            onClose();
            onNavigateToAlert?.(alertId, matched);
          }}
        />
      </div>
    </AnimatePresence>
  );
};
