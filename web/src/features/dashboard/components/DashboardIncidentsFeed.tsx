import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  Flame,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Thermometer,
  UserRound,
  Video,
  Wind,
} from 'lucide-react';
import { SecurityIncident } from '../../../types';
import { alertApi } from '../../../services/alertApi';
import { parseBackendDate } from '../../../utils/dateTime';
import {
  IncidentPhotoPreviewModal,
  IncidentPhotoPreviewTarget,
} from '../../../components/ui/IncidentPhotoPreviewModal';

export type DashboardIncidentFilter = 'all' | 'unread' | 'urgent';

export interface GroupedDashboardIncident {
  key: string;
  primary: SecurityIncident;
  items: SecurityIncident[];
  count: number;
  unreadCount: number;
}

export function formatIncidentSourceLabel(source: string | null | undefined, vi: boolean): string {
  const s = (source || '').trim().toUpperCase();
  if (s === 'ROBOT') return vi ? 'Robot tuần tra' : 'Patrol Robot';
  if (s === 'SENSOR') return vi ? 'Cảm biến môi trường' : 'Environment Sensor';
  if (s === 'MISSION') return vi ? 'Nhiệm vụ tuần tra' : 'Patrol Mission';
  if (s === 'SYSTEM') return vi ? 'Hệ thống tự động' : 'System';
  if (s === 'MANUAL') return vi ? 'Người dùng' : 'Manual';
  return source?.trim() || (vi ? 'Robot tuần tra' : 'Patrol Robot');
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatRelativeIncidentTime(
  createdAt: string | null | undefined,
  fallbackTimestamp: string,
  vi: boolean,
  nowMs = Date.now()
): string {
  const date = parseBackendDate(createdAt);
  if (!date) return fallbackTimestamp || '—';

  const diffMs = nowMs - date.getTime();
  const timeStr = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

  if (diffMs >= 0) {
    if (diffMs < 60_000) return vi ? 'Vừa xong' : 'Just now';
    const diffMins = Math.floor(diffMs / 60_000);
    if (diffMins < 60) return vi ? `${diffMins} phút trước` : `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    const nowDate = new Date(nowMs);
    if (diffHours < 6 && isSameCalendarDay(date, nowDate)) {
      return vi ? `${diffHours} giờ trước` : `${diffHours}h ago`;
    }
    if (isSameCalendarDay(date, nowDate)) {
      return vi ? `Hôm nay • ${timeStr}` : `Today • ${timeStr}`;
    }
    const yesterday = new Date(nowMs);
    yesterday.setDate(yesterday.getDate() - 1);
    if (isSameCalendarDay(date, yesterday)) {
      return vi ? `Hôm qua • ${timeStr}` : `Yesterday • ${timeStr}`;
    }
  }

  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm} • ${timeStr}`;
}

export function isIncidentUnread(incident: SecurityIncident): boolean {
  if (incident.readAt !== undefined) {
    return incident.readAt === null && !incident.resolved;
  }
  return !incident.resolved;
}

export function isIncidentUrgent(incident: SecurityIncident): boolean {
  const rawSev = (incident.alertSeverity || '').toUpperCase();
  return (
    incident.severity === 'danger' ||
    rawSev === 'CRITICAL' ||
    rawSev === 'DANGER' ||
    rawSev === 'HIGH'
  );
}

export function filterDashboardIncidents(
  incidents: SecurityIncident[],
  filter: DashboardIncidentFilter
): SecurityIncident[] {
  if (filter === 'unread') return incidents.filter(isIncidentUnread);
  if (filter === 'urgent') return incidents.filter(isIncidentUrgent);
  return incidents;
}

function normalizeGroupKey(inc: SecurityIncident): string {
  const kind = (inc.alertType || inc.title || inc.titleVI || inc.titleEN || '').trim().toUpperCase();
  const place = (inc.zone || inc.source || '').trim().toUpperCase();
  return `${kind}::${place}`;
}

/**
 * Merges consecutive incidents sharing the same type/title and location within `windowMs`
 * so repeated detections (e.g. 3 alerts from the same camera pass) collapse cleanly into one
 * expandable card instead of flooding the Dashboard list.
 */
export function groupConsecutiveIncidents(
  incidents: SecurityIncident[],
  windowMs = 60 * 60 * 1000
): GroupedDashboardIncident[] {
  const groups: GroupedDashboardIncident[] = [];
  for (const item of incidents) {
    const itemKey = normalizeGroupKey(item);
    const prevGroup = groups[groups.length - 1];
    if (prevGroup && prevGroup.key === itemKey) {
      const prevTime = parseBackendDate(prevGroup.items[prevGroup.items.length - 1]?.createdAt)?.getTime();
      const currTime = parseBackendDate(item.createdAt)?.getTime();
      const withinWindow =
        prevTime !== undefined && currTime !== undefined
          ? Math.abs(prevTime - currTime) <= windowMs
          : true;
      if (withinWindow) {
        prevGroup.items.push(item);
        prevGroup.count += 1;
        if (isIncidentUnread(item)) prevGroup.unreadCount += 1;
        continue;
      }
    }
    groups.push({
      key: itemKey,
      primary: item,
      items: [item],
      count: 1,
      unreadCount: isIncidentUnread(item) ? 1 : 0,
    });
  }
  return groups;
}

function resolveSemanticIcon(incident: SecurityIncident) {
  const type = (incident.alertType || '').toUpperCase();
  const isDanger = isIncidentUrgent(incident);

  if (type.includes('FIRE')) {
    return {
      Icon: Flame,
      boxClass: 'bg-rose-100 text-rose-600 border-rose-200',
    };
  }
  if (type.includes('SMOKE') || type.includes('GAS') || type.includes('AIR_QUALITY')) {
    return {
      Icon: Wind,
      boxClass: isDanger ? 'bg-rose-100 text-rose-600 border-rose-200' : 'bg-amber-100 text-amber-700 border-amber-200',
    };
  }
  if (type.includes('TEMP') || type.includes('HUMID')) {
    return {
      Icon: Thermometer,
      boxClass: 'bg-orange-100 text-orange-600 border-orange-200',
    };
  }
  if (type === 'UNKNOWN_PERSON' || type === 'PERSON_DETECTED' || type === 'INTRUSION') {
    return {
      Icon: UserRound,
      boxClass: isDanger ? 'bg-rose-100 text-rose-600 border-rose-200' : 'bg-amber-100 text-amber-700 border-amber-200',
    };
  }
  if (
    type.startsWith('PATROL_') ||
    type === 'PATH_BLOCKED' ||
    type === 'STUCK_NO_ESCAPE' ||
    type === 'NAVIGATION_EXECUTION_TIMEOUT' ||
    type === 'OBSTACLE'
  ) {
    return {
      Icon: Bot,
      boxClass: isDanger ? 'bg-rose-100 text-rose-600 border-rose-200' : 'bg-indigo-100 text-indigo-600 border-indigo-200',
    };
  }
  if (incident.severity === 'danger') {
    return { Icon: AlertOctagon, boxClass: 'bg-rose-100 text-rose-600 border-rose-200' };
  }
  if (incident.severity === 'warning') {
    return { Icon: AlertTriangle, boxClass: 'bg-amber-100 text-amber-700 border-amber-200' };
  }
  return { Icon: CheckCircle2, boxClass: 'bg-emerald-100 text-emerald-600 border-emerald-200' };
}

const IncidentMiniThumb: React.FC<{
  incident: SecurityIncident;
  title: string;
  onPreviewPhoto?: (e: React.MouseEvent) => void;
}> = ({ incident, title, onPreviewPhoto }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
    setThumbUrl(null);
    if (!incident.thumbnailPath) return;
    let active = true;
    alertApi
      .fetchMediaThumbnailBlobUrl(incident.thumbnailPath)
      .then((url) => {
        if (active) setThumbUrl(url);
      })
      .catch(() => {
        if (active) setThumbFailed(true);
      });
    return () => {
      active = false;
    };
  }, [incident.id, incident.thumbnailPath]);

  const { Icon, boxClass } = resolveSemanticIcon(incident);

  if (incident.thumbnailPath && !thumbFailed) {
    return (
      <button
        type="button"
        onClick={onPreviewPhoto}
        title={title}
        className="group/thumb relative h-11 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100 cursor-pointer hover:ring-2 hover:ring-blue-400 transition"
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={title}
            className="h-full w-full object-cover group-hover/thumb:scale-105 transition-transform"
            onError={() => setThumbFailed(true)}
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

  return (
    <div
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${boxClass}`}
    >
      <Icon className="h-5 w-5" />
    </div>
  );
};

interface DashboardIncidentsFeedProps {
  incidents: SecurityIncident[];
  loading?: boolean;
  vi: boolean;
  maxItems?: number;
  onInspectIncident: (incident: SecurityIncident) => void;
  onMarkRead?: (id: string) => void | Promise<void>;
}

export const DashboardIncidentsFeed: React.FC<DashboardIncidentsFeedProps> = ({
  incidents,
  loading = false,
  vi,
  maxItems = 5,
  onInspectIncident,
  onMarkRead,
}) => {
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<IncidentPhotoPreviewTarget | null>(null);
  const [markingIds, setMarkingIds] = useState<Set<string>>(() => new Set());

  const handleQuickMarkRead = async (incidentId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onMarkRead || markingIds.has(incidentId)) return;
    setMarkingIds(prev => {
      const next = new Set(prev);
      next.add(incidentId);
      return next;
    });
    try {
      await Promise.resolve(onMarkRead(incidentId));
    } finally {
      setMarkingIds(prev => {
        const next = new Set(prev);
        next.delete(incidentId);
        return next;
      });
    }
  };

  const grouped = useMemo(() => groupConsecutiveIncidents(incidents), [incidents]);
  const visibleGroups = grouped.slice(0, maxItems);

  return (
    <div className="space-y-2.5" data-testid="dashboard-incidents-feed">
      {/* Incidents List */}
      {loading && visibleGroups.length === 0 ? (
        <div
          className="space-y-2"
          data-testid="dashboard-incidents-skeleton"
          role="status"
          aria-label={vi ? 'Đang tải sự cố gần đây...' : 'Loading recent incidents...'}
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex items-start justify-between gap-2.5 rounded-xl border border-slate-100 bg-white p-2.5"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <div className="h-11 w-14 shrink-0 rounded-xl animate-shimmer" aria-hidden="true" />
                <div className="min-w-0 flex-1 space-y-2 py-0.5">
                  <div className="h-3.5 w-3/4 rounded-md animate-shimmer" aria-hidden="true" />
                  <div className="h-2.5 w-1/2 rounded-md animate-shimmer" aria-hidden="true" />
                </div>
              </div>
              <div className="h-6 w-14 shrink-0 rounded-lg animate-shimmer" aria-hidden="true" />
            </div>
          ))}
        </div>
      ) : visibleGroups.length === 0 ? (
        <div className="py-8 text-center text-slate-400">
          <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-500" />
          <p className="text-xs font-semibold text-slate-700">
            {vi ? 'Không có sự cố nào' : 'No security incidents'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {vi ? 'Tất cả hệ thống đang hoạt động an toàn' : 'All systems operating normally'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {visibleGroups.map((group) => {
            const inc = group.primary;
            const title = inc.title || (vi ? inc.titleVI : inc.titleEN);
            const desc = (inc.desc || (vi ? inc.descVI : inc.descEN) || '').trim();
            const showDesc = desc.length > 0 && desc.toLowerCase() !== title.toLowerCase();
            const realZone = (inc.zone || (vi ? inc.zoneVI : inc.zoneEN) || '').trim();
            const isLegacyGenericSource = /^(ROBOT|SENSOR|SYSTEM|MISSION|MANUAL)$/i.test(realZone);
            const placeLabel =
              realZone && !isLegacyGenericSource
                ? realZone
                : formatIncidentSourceLabel(inc.source || realZone, vi);
            const timeLabel = formatRelativeIncidentTime(inc.createdAt, inc.timestamp, vi);
            const hasUnread = group.unreadCount > 0;
            const isDanger = isIncidentUrgent(inc);
            const isWarning = inc.severity === 'warning';
            const isResolved = (inc.alertStatus || '').toUpperCase() === 'RESOLVED';
            const isVideoOnly = !inc.thumbnailPath && inc.mediaType === 'VIDEO';
            const hasVisualMedia = Boolean(inc.thumbnailPath || inc.hasMedia);
            const groupExpandKey = `${group.key}::${inc.id}`;
            const isExpanded = expandedGroupKey === groupExpandKey;

            const cardTone = !hasUnread || isResolved
              ? 'bg-slate-50/75 border-slate-200/80 hover:border-slate-300'
              : isDanger
                ? 'bg-rose-50/70 border-rose-200 hover:border-rose-300 shadow-2xs'
                : isWarning
                  ? 'bg-amber-50/60 border-amber-200 hover:border-amber-300 shadow-2xs'
                  : 'bg-white border-sky-200 hover:border-sky-300 shadow-2xs';

            const openPhotoModal = (e: React.MouseEvent) => {
              e.stopPropagation();
              setPreviewTarget({
                id: inc.id,
                title,
                desc,
                placeLabel,
                timeLabel,
                thumbnailPath: inc.thumbnailPath,
                mediaId: inc.mediaId,
              });
            };

            return (
              <div
                key={inc.id}
                className={`rounded-xl border transition ${cardTone}`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onInspectIncident(inc)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onInspectIncident(inc);
                    }
                  }}
                  className="flex items-start justify-between gap-2.5 p-2.5 cursor-pointer"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <IncidentMiniThumb
                      incident={inc}
                      title={title}
                      onPreviewPhoto={inc.thumbnailPath ? openPhotoModal : undefined}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {hasUnread && !isResolved && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full bg-blue-600"
                            title={vi ? 'Chưa đọc' : 'Unread'}
                          />
                        )}
                        <span
                          className={`truncate text-xs leading-snug ${
                            hasUnread && !isResolved ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-700'
                          }`}
                          title={title}
                        >
                          {title}
                        </span>
                        {group.count > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedGroupKey(isExpanded ? null : groupExpandKey);
                            }}
                            title={vi ? `${group.count} lần liên tiếp — bấm xem các mốc giờ` : `${group.count} consecutive occurrences`}
                            className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-slate-900/10 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-700 hover:bg-slate-900/15 cursor-pointer"
                          >
                            <span>×{group.count}</span>
                            <ChevronDown className={`h-2.5 w-2.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                          </button>
                        )}
                      </div>

                      {showDesc && (
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500" title={desc}>
                          {desc}
                        </p>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="inline-flex items-center truncate max-w-[140px]" title={placeLabel}>
                          <MapPin className="mr-0.5 h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate font-medium">{placeLabel}</span>
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="inline-flex items-center shrink-0">
                          <Clock className="mr-0.5 h-3 w-3 text-slate-400" />
                          <span>{timeLabel}</span>
                        </span>
                        {isResolved && (
                          <>
                            <span className="text-slate-300">•</span>
                            <span className="font-semibold text-emerald-700">
                              {vi ? 'Đã xử lý' : 'Resolved'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Contextual right actions */}
                  <div className="flex shrink-0 items-center gap-1 pt-0.5">
                    {hasUnread && onMarkRead && (
                      <button
                        type="button"
                        disabled={markingIds.has(inc.id)}
                        onClick={(e) => void handleQuickMarkRead(inc.id, e)}
                        title={markingIds.has(inc.id) ? (vi ? 'Đang cập nhật...' : 'Updating...') : (vi ? 'Đánh dấu đã xem' : 'Mark as read')}
                        aria-label={markingIds.has(inc.id) ? (vi ? 'Đang cập nhật...' : 'Updating...') : (vi ? 'Đánh dấu đã xem' : 'Mark as read')}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
                      >
                        {markingIds.has(inc.id) ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        if (inc.thumbnailPath) {
                          openPhotoModal(e);
                        } else {
                          e.stopPropagation();
                          onInspectIncident(inc);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition cursor-pointer ${
                        isDanger && hasUnread
                          ? 'bg-rose-600 text-white hover:bg-rose-700 shadow-2xs'
                          : isWarning && hasUnread
                            ? 'bg-amber-600 text-white hover:bg-amber-700'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isVideoOnly ? (
                        <Video className="h-3 w-3" />
                      ) : hasVisualMedia ? (
                        <ImageIcon className="h-3 w-3" />
                      ) : (
                        <Eye className="h-3 w-3" />
                      )}
                      <span>
                        {isVideoOnly
                          ? (vi ? 'Xem video' : 'Video')
                          : hasVisualMedia
                            ? (vi ? 'Xem ảnh' : 'Photo')
                            : (vi ? 'Chi tiết' : 'Details')}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Expandable sub-list when repeated events were grouped */}
                {isExpanded && group.count > 1 && (
                  <div className="border-t border-slate-200/70 bg-white/70 px-3 py-1.5 space-y-1 rounded-b-xl">
                    {group.items.slice(1).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => onInspectIncident(sub)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[11px] text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <span className="truncate font-medium">
                          {formatRelativeIncidentTime(sub.createdAt, sub.timestamp, vi)}
                          {(sub.desc || sub.descVI) ? ` — ${(sub.desc || sub.descVI)}` : ''}
                        </span>
                        <span className="shrink-0 text-[10px] font-bold text-blue-600">
                          {vi ? 'Mở' : 'Open'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <IncidentPhotoPreviewModal
        target={previewTarget}
        vi={vi}
        onClose={() => setPreviewTarget(null)}
        onViewDetails={(alertId) => {
          const matched = incidents.find((x) => x.id === String(alertId));
          if (matched) {
            if (isIncidentUnread(matched)) {
              onMarkRead?.(matched.id);
            }
            onInspectIncident(matched);
          }
        }}
      />
    </div>
  );
};
