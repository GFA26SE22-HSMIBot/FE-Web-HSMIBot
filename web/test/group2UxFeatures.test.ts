import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  buildIncidentsCsv,
  escapeCsvCell,
  type CsvExportableAlert,
} from '../src/features/incidents/utils/incidentExport.ts';

const readSrc = (relPath: string) => readFileSync(new URL(relPath, import.meta.url), 'utf8');

describe('Group 2 UX Features', () => {
  it('escapeCsvCell handles commas, quotes, newlines, and formula prefixes safely', () => {
    assert.equal(escapeCsvCell(''), '');
    assert.equal(escapeCsvCell(null), '');
    assert.equal(escapeCsvCell('Phòng khách, tầng 1'), '"Phòng khách, tầng 1"');
    assert.equal(escapeCsvCell('Báo "khói" cao'), '"Báo ""khói"" cao"');
    assert.equal(escapeCsvCell("Dòng 1\nDòng 2"), '"Dòng 1\nDòng 2"');
    assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
    assert.equal(escapeCsvCell('+1+1'), "'+1+1");
    assert.equal(escapeCsvCell('-10'), "'-10");
    assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)");
  });

  it('buildIncidentsCsv prepends UTF-8 BOM, Vietnamese headers, and preserves Vietnamese content', () => {
    const sample: CsvExportableAlert[] = [
      {
        id: 42,
        severity: 'CRITICAL',
        type: 'FIRE_DETECTED',
        title: 'Phát hiện lửa tại "Bếp chính", tầng 1',
        message: 'Cảm biến MQ-2 vượt ngưỡng',
        source: 'ROBOT',
        zoneNameSnapshot: 'Phòng bếp',
        status: 'OPEN',
        createdAt: '2026-12-07T08:15:00Z',
        readAt: null,
      },
      {
        id: 43,
        severity: 'MEDIUM',
        type: 'UNKNOWN_PERSON',
        title: 'Người lạ ở cửa trước',
        message: 'Đã xác nhận',
        source: 'ROBOT',
        zoneNameSnapshot: null,
        status: 'RESOLVED',
        createdAt: '2026-12-07T08:20:00Z',
        readAt: '2026-12-07T08:21:00Z',
      },
    ];

    const csvVi = buildIncidentsCsv(sample, 'vi');
    assert.equal(csvVi.startsWith('\uFEFF'), true);
    assert.match(csvVi, /Mã sự cố,Mức độ,Loại sự cố,Tiêu đề/);
    assert.match(csvVi, /"Phát hiện lửa tại ""Bếp chính"", tầng 1"/);
    assert.match(csvVi, /Chưa đọc/);
    assert.match(csvVi, /Đã đọc/);

    const csvEn = buildIncidentsCsv(sample, 'en');
    assert.equal(csvEn.startsWith('\uFEFF'), true);
    assert.match(csvEn, /ID,Severity,Type,Title/);
    assert.match(csvEn, /Unread/);
    assert.match(csvEn, /Read/);
  });

  it('DashboardPage keeps Quick Actions bar temporarily hidden and has no snapshot capture action', () => {
    const dashboard = readSrc('../src/features/dashboard/pages/DashboardPage.tsx');
    assert.match(dashboard, /const SHOW_DASHBOARD_QUICK_ACTIONS = false;/);
    assert.match(dashboard, /\{SHOW_DASHBOARD_QUICK_ACTIONS && onNavigateTab && \(/);
    assert.match(dashboard, /data-testid="dashboard-quick-actions"/);
    for (const tab of ['navigation', 'camera', 'robot_commands', 'mission_schedules']) {
      assert.match(dashboard, new RegExp(`tab:\\s*'${tab}'`));
    }
    const quickSection = dashboard.slice(
      dashboard.indexOf('dashboard-quick-actions'),
      dashboard.indexOf('Top Environmental Sensors')
    );
    assert.equal(/Chụp ảnh kiểm tra|captureSnapshot|captureApi/.test(quickSection), false);
  });

  it('LiveTeleopVoicePage mounts CameraMiniMapPip as external card below compact Teleop', () => {
    const cameraPage = readSrc('../src/features/camera/pages/LiveTeleopVoicePage.tsx');
    const pipComp = readSrc('../src/features/camera/components/CameraMiniMapPip.tsx');
    const teleopSectionIdx = cameraPage.indexOf('aria-labelledby="teleop-title"');
    assert.ok(teleopSectionIdx > 0);
    const cameraViewportSlice = cameraPage.slice(0, teleopSectionIdx);
    const rightColumnSlice = cameraPage.slice(teleopSectionIdx);

    assert.equal(cameraViewportSlice.includes('<CameraMiniMapPip'), false, 'mini-map must sit outside camera feed');
    assert.match(rightColumnSlice, /density="compact"/);
    assert.match(rightColumnSlice, /<CameraMiniMapPip[\s\S]*variant="card"/);
    assert.match(pipComp, /camera-minimap-pip/);
    assert.match(pipComp, /camera-minimap-collapse/);
    assert.match(pipComp, /camera-minimap-expand/);
    assert.match(pipComp, /worldToPct\(/);
    assert.match(pipComp, /robotMarkerRotationDeg\(/);
  });

  it('Mobile drawer sidebar and Header toggle are properly wired', () => {
    const sidebar = readSrc('../src/layouts/MainLayout/Sidebar.tsx');
    const header = readSrc('../src/layouts/MainLayout/Header.tsx');
    const layout = readSrc('../src/layouts/MainLayout/AppLayout.tsx');
    assert.match(sidebar, /hidden md:flex/);
    assert.match(sidebar, /mobile-sidebar-drawer/);
    assert.match(header, /header-mobile-menu-btn/);
    assert.match(header, /md:hidden/);
    assert.match(layout, /mobileNavOpen/);
    assert.match(layout, /floating-mobile-menu-btn/);
  });
});
