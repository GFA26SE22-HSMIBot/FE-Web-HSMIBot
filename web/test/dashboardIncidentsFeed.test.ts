import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { SecurityIncident } from '../src/types/index.ts';
import {
  filterDashboardIncidents,
  formatIncidentSourceLabel,
  formatRelativeIncidentTime,
  groupConsecutiveIncidents,
} from '../src/features/dashboard/components/DashboardIncidentsFeed.tsx';

const readSrc = (relPath: string) => readFileSync(new URL(relPath, import.meta.url), 'utf8');

function makeIncident(overrides: Partial<SecurityIncident> = {}): SecurityIncident {
  return {
    id: '1',
    severity: 'warning',
    title: 'Phát hiện người lạ',
    titleVI: 'Phát hiện người lạ',
    titleEN: 'Unknown person detected',
    desc: 'Phát hiện 1 người chưa nhận diện qua camera trước',
    descVI: 'Phát hiện 1 người chưa nhận diện qua camera trước',
    descEN: 'Detected 1 unrecognized person',
    timestamp: '10:46',
    zone: 'Phòng khách',
    zoneVI: 'Phòng khách',
    zoneEN: 'Living room',
    source: 'ROBOT',
    snapshotType: 'person',
    alertType: 'UNKNOWN_PERSON',
    alertStatus: 'OPEN',
    alertSeverity: 'WARNING',
    createdAt: '2026-12-07T03:46:00Z',
    readAt: null,
    resolved: false,
    ...overrides,
  };
}

describe('DashboardIncidentsFeed helpers & integration', () => {
  it('formatIncidentSourceLabel translates backend source names cleanly', () => {
    assert.equal(formatIncidentSourceLabel('ROBOT', true), 'Robot tuần tra');
    assert.equal(formatIncidentSourceLabel('SENSOR', true), 'Cảm biến môi trường');
    assert.equal(formatIncidentSourceLabel('MISSION', true), 'Nhiệm vụ tuần tra');
    assert.equal(formatIncidentSourceLabel('SYSTEM', true), 'Hệ thống tự động');
    assert.equal(formatIncidentSourceLabel('MANUAL', true), 'Người dùng');
    assert.equal(formatIncidentSourceLabel('ROBOT', false), 'Patrol Robot');
  });

  it('formatRelativeIncidentTime renders relative labels and falls back safely', () => {
    const now = new Date('2026-12-07T10:50:00').getTime();
    assert.equal(
      formatRelativeIncidentTime(new Date(now - 25_000).toISOString(), '10:49', true, now),
      'Vừa xong'
    );
    assert.equal(
      formatRelativeIncidentTime(new Date(now - 12 * 60_000).toISOString(), '10:38', true, now),
      '12 phút trước'
    );
    assert.equal(
      formatRelativeIncidentTime(new Date(now - 2 * 3600_000).toISOString(), '08:50', true, now),
      '2 giờ trước'
    );
    assert.match(
      formatRelativeIncidentTime(new Date(now - 8 * 3600_000).toISOString(), '02:50', true, now),
      /^Hôm nay • 02:50$/
    );
    assert.match(
      formatRelativeIncidentTime('2026-12-06T09:15:00', '09:15', true, new Date('2026-12-07T18:00:00').getTime()),
      /^(Hôm qua|06\/12) • /
    );
    assert.equal(formatRelativeIncidentTime(null, '09:30', true, now), '09:30');
  });

  it('filterDashboardIncidents filters all, unread, and urgent correctly', () => {
    const unreadUrgent = makeIncident({ id: '1', severity: 'danger', alertSeverity: 'CRITICAL', readAt: null, resolved: false });
    const readUrgent = makeIncident({ id: '2', severity: 'danger', alertSeverity: 'HIGH', readAt: '2026-12-07T03:50:00Z', resolved: true });
    const unreadWarning = makeIncident({ id: '3', severity: 'warning', alertSeverity: 'WARNING', readAt: null, resolved: false });

    const list = [unreadUrgent, readUrgent, unreadWarning];
    assert.equal(filterDashboardIncidents(list, 'all').length, 3);
    assert.deepEqual(filterDashboardIncidents(list, 'unread').map((x) => x.id), ['1', '3']);
    assert.deepEqual(filterDashboardIncidents(list, 'urgent').map((x) => x.id), ['1', '2']);
  });

  it('groupConsecutiveIncidents merges consecutive same-type/same-zone events within window and separates distinct ones', () => {
    const list: SecurityIncident[] = [
      makeIncident({ id: '1', createdAt: '2026-12-07T10:46:00Z', readAt: null }),
      makeIncident({ id: '2', createdAt: '2026-12-07T10:25:00Z', readAt: '2026-12-07T10:26:00Z', resolved: true }),
      makeIncident({
        id: '3',
        alertType: 'STUCK_NO_ESCAPE',
        severity: 'danger',
        alertSeverity: 'CRITICAL',
        title: 'Robot bị kẹt',
        createdAt: '2026-12-07T10:10:00Z',
        readAt: null,
      }),
      makeIncident({ id: '4', createdAt: '2026-12-07T10:05:00Z', readAt: null }),
      makeIncident({ id: '5', createdAt: '2026-12-07T07:00:00Z', readAt: null }),
    ];

    const groups = groupConsecutiveIncidents(list, 60 * 60 * 1000);
    assert.equal(groups.length, 4);
    assert.equal(groups[0].count, 2);
    assert.equal(groups[0].unreadCount, 1);
    assert.equal(groups[0].primary.id, '1');
    assert.equal(groups[1].primary.id, '3');
    assert.equal(groups[2].count, 1);
    assert.equal(groups[3].count, 1);
  });

  it('AppLayout and DashboardPage wire thumbnails, zone snapshots, inspect handler, and quick mark-read', () => {
    const layout = readSrc('../src/layouts/MainLayout/AppLayout.tsx');
    const dashboard = readSrc('../src/features/dashboard/pages/DashboardPage.tsx');
    const feed = readSrc('../src/features/dashboard/components/DashboardIncidentsFeed.tsx');
    const modal = readSrc('../src/components/ui/IncidentPhotoPreviewModal.tsx');
    const drawer = readSrc('../src/layouts/MainLayout/NotificationsDrawer.tsx');
    const incidentsPage = readSrc('../src/features/incidents/pages/IncidentsPage.tsx');

    assert.match(layout, /zoneNameSnapshot/);
    assert.match(layout, /thumbnailUrl/);
    assert.match(layout, /onInspectIncident=\{/);
    assert.match(layout, /onMarkIncidentRead=\{handleResolveIncident\}/);
    assert.match(layout, /latestAlertsByIdRef/);
    assert.match(layout, /preloadIncidentsPage/);
    assert.match(layout, /initialAlert=\{targetAlertSnapshot\}/);
    assert.match(dashboard, /<DashboardIncidentsFeed[\s\S]*maxItems=\{5\}/);
    assert.equal(/overviewTab|openFireThermalMatrix|openPatrolScheduler/.test(dashboard), false, 'Gas & Smoke / Schedule tabs removed');
    assert.match(modal, /incident-photo-preview-modal/);
    assert.match(modal, /incident-photo-modal-close/);
    assert.match(modal, /incident-photo-modal-details/);
    assert.match(feed, /<IncidentPhotoPreviewModal\b/);
    assert.equal(feed.includes('dashboard-incident-filter-'), false, 'Quick filter pills removed per user request');
    assert.match(drawer, /<IncidentPhotoPreviewModal\b/);
    assert.match(drawer, /fetchMediaThumbnailBlobUrl/);
    assert.match(drawer, /markingAlertIds/);
    assert.match(drawer, /markingAllRead/);
    assert.match(incidentsPage, /handleOpenDetailRef\.current\(/);
    assert.match(incidentsPage, /incident-detail-loading-modal/);
    assert.match(incidentsPage, /getCachedThumbnailBlobUrl/);
    assert.match(incidentsPage, /togglingReadIds/);
    assert.match(incidentsPage, /markingAllRead/);
    assert.match(feed, /markingIds/);
    assert.match(feed, /animate-spin/);
    assert.match(feed, /dashboard-incidents-skeleton/);
    assert.match(dashboard, /incidentsLoading/);
    assert.match(layout, /incidentsLoading=\{incidentsLoading\}/);
    assert.match(layout, /readCachedAlertsForHouse/);
    assert.match(layout, /alertsRequestSeqRef/);
    assert.match(layout, /REALTIME_RESYNC, handleAlertsRefresh/);
    assert.match(layout, /'hsmibot:alerts-updated', handleAlertsRefresh/);
    assert.match(layout, /'visibilitychange', handleAlertsVisibility/);
  });
});
