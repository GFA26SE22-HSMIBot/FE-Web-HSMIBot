import { useAppTranslation } from '../../i18n';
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
  ChevronRight
} from 'lucide-react';
import { Language, SecurityIncident } from '../../types';
import { formatTimeOnly } from '../../utils/dateTime';
import { alertApi, AlertResponse } from '../../services/alertApi';
import { alertSeverityTone } from '../../services/alertSeverity';
import { REALTIME_EVENT, RealtimeEvent } from '../../services/realtimeClient';

interface NotificationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  incidents: SecurityIncident[];
  onResolveIncident: (id: string) => void;
  onDispatchRobot: (incident: SecurityIncident) => void;
  lang: Language;
  hasHouses?: boolean;
  selectedHouseId?: number;
  onOpenCreateHouse?: () => void;
  onNavigateToAlert?: (alertId: number | string) => void;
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
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [hasClickedLoadMoreOnce, setHasClickedLoadMoreOnce] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);

  const fetchAlerts = useCallback(async () => {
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
      const items = res.content || [];
      setRealAlerts(items);
      setHasMore(!res.last && items.length === 10);
    } catch {
      // If error or unauthenticated, fallback to prop incidents
      setRealAlerts([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [hasHouses, selectedHouseId]);

  const loadMoreAlerts = useCallback(async () => {
    if (loadingMore || !hasMore || !hasHouses) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    try {
      const res = await alertApi.listAlerts({
        houseId: selectedHouseId,
        page: nextPage,
        size: 10,
        sort: 'createdAt,desc',
      });
      const newItems = res.content || [];
      setRealAlerts(prev => {
        const existingIds = new Set(prev.map(a => a.id));
        const filteredNew = newItems.filter(item => !existingIds.has(item.id));
        return [...prev, ...filteredNew];
      });
      setPage(nextPage);
      setHasMore(!res.last && newItems.length === 10);
    } catch (err) {
      console.warn('Failed to load more alerts:', err);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, hasHouses, page, selectedHouseId]);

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
    }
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
      } else if (detail.eventType === 'alert.created') {
        fetchAlerts();
        onRefreshUnreadCount?.();
      }
    };

    window.addEventListener(REALTIME_EVENT, handleRealtime);
    return () => {
      window.removeEventListener(REALTIME_EVENT, handleRealtime);
    };
  }, [selectedHouseId, fetchAlerts, onRefreshUnreadCount]);

  const handleMarkAlertRead = async (alertId: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await alertApi.markAlertRead(alertId);
      setRealAlerts(prev => prev.map(a => a.id === alertId ? { ...a, readAt: new Date().toISOString() } : a));
      onRefreshUnreadCount?.();
    } catch {
      // fallback
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAllRead) return;
    setMarkingAllRead(true);
    try {
      await alertApi.markAllAlertsRead(selectedHouseId);
      const nowIso = new Date().toISOString();
      setRealAlerts(prev => prev.map(a => ({ ...a, readAt: a.readAt || nowIso })));
      incidents.forEach(i => onResolveIncident(i.id));
      onRefreshUnreadCount?.();
    } catch (err) {
      console.warn('Failed to mark all alerts read:', err);
    } finally {
      setMarkingAllRead(false);
    }
  };

  const handleAlertClick = (alert: AlertResponse) => {
    if (!alert.readAt) {
      handleMarkAlertRead(alert.id);
    }
    onClose();
    onNavigateToAlert?.(alert.id);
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

  const getSeverityBadge = (severity: string) => {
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
          {isVI ? 'Cảnh báo' : 'Warning'}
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
      : incidents.filter(i => !i.resolved).length);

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
        <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="w-screen max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col justify-between"
          >
            {/* Header */}
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {isVI ? 'Thông báo & Sự cố' : 'Alerts & Incidents'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {unreadAlertsCount} {isVI ? 'sự cố chưa xử lý' : 'unresolved incidents'}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-1.5">
                {hasHouses && (
                  <button
                    onClick={handleMarkAllRead}
                    disabled={markingAllRead || unreadAlertsCount === 0}
                    title={isVI ? 'Đánh dấu tất cả là đã đọc' : 'Mark all as read'}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 border cursor-pointer ${
                      unreadAlertsCount > 0
                        ? 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 shadow-2xs'
                        : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    <CheckCheck className={`w-3.5 h-3.5 ${markingAllRead ? 'animate-pulse' : ''}`} />
                    <span>{isVI ? 'Đọc tất cả' : 'Read all'}</span>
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
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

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
                  {realAlerts.map(alert => (
                    <div
                      key={alert.id}
                      onClick={() => handleAlertClick(alert)}
                      className={`pt-3 first:pt-0 p-3.5 rounded-xl border transition-all cursor-pointer hover:shadow-md ${
                        alert.readAt
                          ? 'bg-slate-50/60 border-slate-200 opacity-75 hover:opacity-100'
                          : alertSeverityTone(alert.severity) === 'critical'
                          ? 'bg-red-50/60 border-red-200 shadow-2xs hover:bg-red-50'
                          : alertSeverityTone(alert.severity) === 'warning'
                          ? 'bg-amber-50/60 border-amber-200 shadow-2xs hover:bg-amber-50'
                          : 'bg-white border-slate-200 shadow-2xs hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Top row */}
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center space-x-2">
                          <div className="p-1.5 rounded-lg bg-white shadow-2xs border border-slate-200">
                            {getAlertIcon(alert.type)}
                          </div>
                          <span className="text-xs font-bold text-slate-900 line-clamp-1">
                            {alert.title}
                          </span>
                        </div>
                        {getSeverityBadge(alert.severity)}
                      </div>

                      {/* Description */}
                      <p className="text-xs text-slate-600 mb-2 leading-relaxed line-clamp-2">
                        {alert.message}
                      </p>

                      {/* Metadata */}
                      <div className="flex items-center justify-between text-[11px] text-slate-600 font-medium mb-2.5">
                        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700 text-[10px] font-semibold">
                          {isVI ? 'Nguồn:' : 'Source:'} {formatDrawerSource(alert.source, isVI)}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {formatTimeOnly(alert.createdAt, isVI)}
                        </span>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100/80">
                        <span className="text-[11px] text-blue-600 font-semibold flex items-center space-x-0.5 hover:underline">
                          <span>{isVI ? 'Xem chi tiết' : 'View details'}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>

                        {!alert.readAt ? (
                          <button
                            type="button"
                            onClick={(e) => handleMarkAlertRead(alert.id, e)}
                            className="py-1 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold transition cursor-pointer shadow-2xs"
                          >
                            {isVI ? 'Đánh dấu đã đọc' : 'Mark as read'}
                          </button>
                        ) : (
                          <div className="flex items-center text-[11px] font-semibold text-emerald-600 space-x-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isVI ? 'Đã đọc' : 'Read'}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Nút 'Xem thông báo trước đó' chỉ hiển thị lần đầu khi kéo hết 10 thông báo */}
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

                  {!hasMore && realAlerts.length >= 10 && (
                    <div className="py-3 text-center text-[11px] text-slate-400 font-medium">
                      {isVI ? 'Đã hiển thị tất cả thông báo' : 'All notifications displayed'}
                    </div>
                  )}
                </>
              ) : incidents.length === 0 ? (
                <div className="py-16 text-center">
                  <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-slate-700">
                    {isVI ? 'Không có sự cố nào cần xử lý. Nhà của bạn đang an toàn!' : 'No pending security incidents. Your property is secure!'}
                  </p>
                </div>
              ) : (
                incidents.map((incident) => {
                  const title = lang === 'vi' ? incident.titleVI : incident.titleEN;
                  const desc = lang === 'vi' ? incident.descVI : incident.descEN;
                  const zone = lang === 'vi' ? incident.zoneVI : incident.zoneEN;

                  return (
                    <div
                      key={incident.id}
                      onClick={() => handleIncidentClick(incident)}
                      className={`pt-3 first:pt-0 p-3.5 rounded-xl border transition-all cursor-pointer hover:shadow-md ${
                        incident.resolved
                          ? 'bg-slate-50/60 border-slate-200 opacity-60'
                          : incident.severity === 'danger'
                            ? 'bg-red-50/50 border-red-200'
                            : incident.severity === 'warning'
                              ? 'bg-amber-50/50 border-amber-200'
                              : 'bg-white border-slate-200 shadow-2xs'
                      }`}
                    >
                      {/* Top row */}
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center space-x-2">
                          <div className="p-1.5 rounded-lg bg-white shadow-2xs border border-slate-200">
                            <Flame className="w-4 h-4 text-red-500" />
                          </div>
                          <span className="text-xs font-bold text-slate-900">
                            {title}
                          </span>
                        </div>
                        {getSeverityBadge(incident.severity)}
                      </div>

                      {/* Description */}
                      <p className="text-xs text-slate-600 mb-2 leading-relaxed">
                        {desc}
                      </p>

                      {/* Metadata */}
                      <div className="flex items-center justify-between text-[11px] text-slate-600 font-medium mb-3">
                        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700 font-semibold">
                          📍 {zone}
                        </span>
                        <span>{incident.timestamp}</span>
                      </div>

                      {/* Action buttons */}
                      {!incident.resolved ? (
                        <div className="flex items-center space-x-2 pt-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDispatchRobot(incident);
                            }}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{isVI ? 'Điều động Robot tới hiện trường' : 'Dispatch Robot to Zone'}</span>
                          </button>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onResolveIncident(incident.id);
                            }}
                            className="py-1.5 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition cursor-pointer"
                          >
                            {(incident.alertType?.toUpperCase().includes('FIRE') || incident.snapshotType === 'fire')
                              ? (isVI ? 'Đã xử lý sự cố' : 'Mark handled')
                              : (isVI ? 'Bỏ qua' : 'Dismiss')}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center text-xs font-semibold text-emerald-600 space-x-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isVI ? 'Đã xử lý & An toàn' : 'Resolved & Secured'}</span>
                        </div>
                      )}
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
                  disabled={markingAllRead || unreadAlertsCount === 0}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center space-x-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <CheckCheck className={`w-4 h-4 ${markingAllRead ? 'animate-pulse' : ''}`} />
                  <span>{isVI ? 'Đã đọc tất cả' : 'Mark all as read'}</span>
                </button>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    </AnimatePresence>
  );
};
