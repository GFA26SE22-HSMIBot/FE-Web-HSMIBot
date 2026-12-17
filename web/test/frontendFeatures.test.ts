import test from 'node:test';
import assert from 'node:assert/strict';

// 1. Header Notification Badge Logic Tests
function formatNotificationBadge(unreadCount: number | null | undefined): { showBadge: boolean; text: string } {
  const count = typeof unreadCount === 'number' && Number.isFinite(unreadCount) ? Math.max(0, Math.floor(unreadCount)) : 0;
  if (count <= 0) return { showBadge: false, text: '' };
  if (count > 99) return { showBadge: true, text: '99+' };
  return { showBadge: true, text: String(count) };
}

test('notification badge hides when count is 0, negative, null, or undefined', () => {
  assert.deepEqual(formatNotificationBadge(0), { showBadge: false, text: '' });
  assert.deepEqual(formatNotificationBadge(-5), { showBadge: false, text: '' });
  assert.deepEqual(formatNotificationBadge(null), { showBadge: false, text: '' });
  assert.deepEqual(formatNotificationBadge(undefined), { showBadge: false, text: '' });
});

test('notification badge displays exact number between 1 and 99', () => {
  assert.deepEqual(formatNotificationBadge(1), { showBadge: true, text: '1' });
  assert.deepEqual(formatNotificationBadge(15), { showBadge: true, text: '15' });
  assert.deepEqual(formatNotificationBadge(99), { showBadge: true, text: '99' });
});

test('notification badge caps at 99+ when count exceeds 99', () => {
  assert.deepEqual(formatNotificationBadge(100), { showBadge: true, text: '99+' });
  assert.deepEqual(formatNotificationBadge(1500), { showBadge: true, text: '99+' });
});

// 2. Dashboard Incident Mapping & Empty State Tests
function mapBackendAlertToIncident(alert: {
  id: number;
  severity?: string;
  title: string;
  message?: string;
  source?: string;
  createdAt?: string;
  status?: string;
  readAt?: string | null;
}) {
  const sevMap: Record<string, 'danger' | 'warning' | 'info'> = {
    CRITICAL: 'danger',
    WARNING: 'warning',
    INFO: 'info',
  };
  return {
    id: String(alert.id),
    severity: sevMap[alert.severity?.toUpperCase() || ''] || 'info',
    title: alert.title,
    desc: alert.message || '',
    zone: alert.source || 'Robot',
    resolved: alert.status === 'RESOLVED' || alert.readAt !== null,
  };
}

test('incident mapping normalizes severity and read state accurately', () => {
  const critical = mapBackendAlertToIncident({
    id: 101,
    severity: 'CRITICAL',
    title: 'Phát hiện khói',
    message: 'Nhiệt độ cao',
    source: 'Bếp',
    status: 'ACTIVE',
    readAt: null,
  });
  assert.equal(critical.severity, 'danger');
  assert.equal(critical.resolved, false);
  assert.equal(critical.zone, 'Bếp');

  const resolvedWarning = mapBackendAlertToIncident({
    id: 102,
    severity: 'WARNING',
    title: 'Cửa mở',
    status: 'ACTIVE',
    readAt: '2026-11-05T10:00:00Z',
  });
  assert.equal(resolvedWarning.severity, 'warning');
  assert.equal(resolvedWarning.resolved, true);
});

test('empty alerts from backend produces empty array without fake fallbacks', () => {
  const emptyBackendResponse = { content: [] };
  const incidents = emptyBackendResponse.content.map(mapBackendAlertToIncident);
  assert.equal(incidents.length, 0);
  assert.deepEqual(incidents, []);
});

// 3. Missions vs History Separation & KPI Calculation Tests
const TERMINAL_STATUSES = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);

interface SampleMission {
  id: number;
  name: string;
  status: string;
}

function filterMissions(missions: SampleMission[], section: 'missions' | 'history', statusFilter = '') {
  if (section === 'history') {
    return statusFilter
      ? missions.filter((m) => m.status === statusFilter)
      : missions.filter((m) => TERMINAL_STATUSES.has(m.status));
  }
  return statusFilter ? missions.filter((m) => m.status === statusFilter) : missions;
}

function calculateHistoryKpis(missions: SampleMission[]) {
  const completed = missions.filter((m) => m.status === 'COMPLETED').length;
  const failed = missions.filter((m) => m.status === 'FAILED').length;
  const cancelled = missions.filter((m) => m.status === 'CANCELLED').length;
  const total = completed + failed + cancelled;
  const successRate = total > 0 ? Math.round((completed / total) * 100) : 100;
  return { total, completed, failed, cancelled, successRate };
}

test('history section strictly filters out active/queued missions', () => {
  const dataset: SampleMission[] = [
    { id: 1, name: 'Patrol Living Room', status: 'RUNNING' },
    { id: 2, name: 'Night Inspection', status: 'QUEUED' },
    { id: 3, name: 'Morning Sweep', status: 'COMPLETED' },
    { id: 4, name: 'Kitchen Check', status: 'FAILED' },
    { id: 5, name: 'Corridor Security', status: 'CANCELLED' },
  ];

  const historyAll = filterMissions(dataset, 'history');
  assert.equal(historyAll.length, 3);
  assert.ok(historyAll.every((m) => TERMINAL_STATUSES.has(m.status)));
  assert.ok(!historyAll.some((m) => m.status === 'RUNNING' || m.status === 'QUEUED'));

  const historyFailed = filterMissions(dataset, 'history', 'FAILED');
  assert.equal(historyFailed.length, 1);
  assert.equal(historyFailed[0].name, 'Kitchen Check');

  const operationsAll = filterMissions(dataset, 'missions');
  assert.equal(operationsAll.length, 5);
});

test('history KPI computes correct success rate percentage', () => {
  const dataset: SampleMission[] = [
    { id: 1, name: 'M1', status: 'COMPLETED' },
    { id: 2, name: 'M2', status: 'COMPLETED' },
    { id: 3, name: 'M3', status: 'COMPLETED' },
    { id: 4, name: 'M4', status: 'FAILED' },
  ];
  const kpi = calculateHistoryKpis(dataset);
  assert.equal(kpi.total, 4);
  assert.equal(kpi.completed, 3);
  assert.equal(kpi.failed, 1);
  assert.equal(kpi.cancelled, 0);
  assert.equal(kpi.successRate, 75);
});

test('history detail panel restricts operator actions to read-only audit', () => {
  function getPermittedActions(isHistory: boolean, missionStatus: string) {
    if (isHistory) {
      return { canStart: false, canCancel: false, canAddEvent: false, defaultTab: 'logs' };
    }
    return {
      canStart: missionStatus === 'QUEUED',
      canCancel: !TERMINAL_STATUSES.has(missionStatus),
      canAddEvent: true,
      defaultTab: 'progress',
    };
  }

  assert.deepEqual(getPermittedActions(true, 'COMPLETED'), {
    canStart: false,
    canCancel: false,
    canAddEvent: false,
    defaultTab: 'logs',
  });
  assert.deepEqual(getPermittedActions(false, 'QUEUED'), {
    canStart: true,
    canCancel: true,
    canAddEvent: true,
    defaultTab: 'progress',
  });
});

// 4. Endpoint Orientation & Yaw Calculations
function normalizeYaw(yawRad: number): number {
  let angle = yawRad % (2 * Math.PI);
  if (angle > Math.PI) angle -= 2 * Math.PI;
  if (angle < -Math.PI) angle += 2 * Math.PI;
  return Number(angle.toFixed(4));
}

function computeYawFromDelta(dx: number, dy: number): number {
  return normalizeYaw(Math.atan2(dy, dx));
}

test('yaw calculation handles 4 cardinal directions correctly', () => {
  // East (dx > 0, dy = 0) -> 0 rad
  assert.equal(computeYawFromDelta(50, 0), 0);
  // North (dx = 0, dy > 0) -> +pi/2 (+1.5708)
  assert.equal(computeYawFromDelta(0, 50), 1.5708);
  // West (dx < 0, dy = 0) -> pi (3.1416)
  assert.equal(Math.abs(computeYawFromDelta(-50, 0)), 3.1416);
  // South (dx = 0, dy < 0) -> -pi/2 (-1.5708)
  assert.equal(computeYawFromDelta(0, -50), -1.5708);
});

// 5. Navigation Tab & Routing Redirect Tests
const VALID_TABS = [
  'dashboard', 'camera', 'robot_commands', 'navigation', 'slam_studio', 'map_management',
  'mission_list', 'mission_events', 'mission_history',
  'mission_workflows', 'mission_schedules', 'family_members', 'fire_matrix',
  'incidents', 'settings', 'profile', 'system_admin'
];

function missionRouteTab(value: string): string {
  if (value === 'mission-coordination' || value.startsWith('mission-coordination/')) {
    const section = value.split('/')[1];
    if (section === 'events') return 'mission_events';
    if (section === 'history') return 'mission_history';
    if (section === 'test') return 'mission_list';
    if (section === 'workflows') return 'mission_workflows';
    if (section === 'schedules') return 'mission_schedules';
    if (section === 'bindings') return 'mission_workflows';
    if (section === 'runs') return 'mission_list';
    if (section === 'live') return 'mission_list';
    return 'mission_list';
  }
  if (value === 'history' || value.startsWith('history/')) return 'mission_history';
  if (value === 'events' || value.startsWith('events/')) return 'mission_events';
  if (value === 'scheduler' || value === 'schedules') return 'mission_schedules';
  return 'mission_list';
}

test('navigation routing forbids deprecated mission_live and ai_chat tabs and safely redirects', () => {
  assert.ok(!VALID_TABS.includes('mission_live'));
  assert.ok(!VALID_TABS.includes('ai_chat'));
  assert.ok(!VALID_TABS.includes('mission_test'));
  assert.ok(VALID_TABS.includes('robot_commands'));
  assert.equal(missionRouteTab('mission-coordination/live'), 'mission_list');
  assert.equal(missionRouteTab('mission-coordination/test'), 'mission_list');
  assert.equal(missionRouteTab('mission-coordination/history'), 'mission_history');
  assert.equal(missionRouteTab('history'), 'mission_history');
  assert.equal(missionRouteTab('mission-coordination/events'), 'mission_events');
});
