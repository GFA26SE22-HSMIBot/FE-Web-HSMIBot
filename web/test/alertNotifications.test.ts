import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  ALERT_SOUND_STORAGE_KEY,
  formatBrowserAlertNotificationContent,
  isAlertSoundEnabled,
  isStrangerAlertPayload,
  isUrgentAlertPayload,
  playAlertTone,
  sanitizeAlertMessageForDisplay,
  setAlertSoundEnabled,
  shouldHideAlertLocation,
  showBrowserAlertNotification,
} from '../src/services/alertNotifications.ts';

describe('Urgent alert sound & browser notifications', () => {
  it('classifies urgent severities and fire/gas/intrusion alert types cleanly', () => {
    assert.equal(isUrgentAlertPayload({ severity: 'CRITICAL', type: 'SYSTEM' }), true);
    assert.equal(isUrgentAlertPayload({ severity: 'HIGH', type: 'AIR_QUALITY_POOR' }), true);
    assert.equal(isUrgentAlertPayload({ severity: 'DANGER', type: 'ENVIRONMENT' }), true);
    assert.equal(isUrgentAlertPayload({ severity: 'WARNING', type: 'FIRE_RISK_DETECTED' }), true);
    assert.equal(isUrgentAlertPayload({ severity: 'WARNING', type: 'SMOKE_PPM_HIGH' }), true);
    assert.equal(isUrgentAlertPayload({ severity: 'WARNING', type: 'UNKNOWN_PERSON' }), true);
    assert.equal(isUrgentAlertPayload({ severity: 'WARNING', type: 'PERSON_DETECTED' }), true);

    assert.equal(isUrgentAlertPayload({ severity: 'INFO', type: 'PATROL_DONE' }), false);
    assert.equal(isUrgentAlertPayload({ severity: 'LOW', type: 'HUMIDITY_HIGH' }), false);
    assert.equal(isUrgentAlertPayload(null), false);
    assert.equal(isUrgentAlertPayload(undefined), false);
  });

  it('persists alert sound preference in localStorage and fails safe without browser APIs', () => {
    const store = new Map<string, string>();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    (globalThis as { localStorage?: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
      key: (idx: number) => Array.from(store.keys())[idx] ?? null,
      get length() {
        return store.size;
      },
    };

    try {
      assert.equal(isAlertSoundEnabled(), true);
      setAlertSoundEnabled(false);
      assert.equal(store.get(ALERT_SOUND_STORAGE_KEY), 'false');
      assert.equal(isAlertSoundEnabled(), false);
      setAlertSoundEnabled(true);
      assert.equal(isAlertSoundEnabled(), true);
    } finally {
      if (prevStorage === undefined) {
        delete (globalThis as { localStorage?: Storage }).localStorage;
      } else {
        (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
      }
    }

    assert.equal(playAlertTone('CRITICAL'), false);
    assert.equal(showBrowserAlertNotification({ title: 'Test' }), false);
  });

  it('wires sound toggle, 2D unsaved guard, and React.lazy code splitting cleanly', () => {
    const appLayout = readFileSync(resolve('src/layouts/MainLayout/AppLayout.tsx'), 'utf8');
    const sidebar = readFileSync(resolve('src/layouts/MainLayout/Sidebar.tsx'), 'utf8');
    const header = readFileSync(resolve('src/layouts/MainLayout/Header.tsx'), 'utf8');
    const editor = readFileSync(resolve('src/features/mapping/pages/Map2DEditorPage.tsx'), 'utf8');

    assert.match(header, /toggle-alert-sound/);
    assert.match(appLayout, /playAlertTone/);
    assert.match(appLayout, /showBrowserAlertNotification/);
    assert.match(appLayout, /React\.lazy/);
    assert.match(appLayout, /preloadTabChunk/);
    assert.doesNotMatch(appLayout, /useTransition/);
    assert.doesNotMatch(appLayout, /tab-transition-bar/);
    assert.doesNotMatch(appLayout, /setTimeout\(\(\) => setVisible\(true\), 200\)/);
    assert.match(appLayout, /RouteViewFallback/);
    assert.match(sidebar, /onPrefetchTab/);
    assert.match(sidebar, /onMouseEnter=/);
    assert.match(appLayout, /pendingTabAfterLeave/);
    assert.match(appLayout, /handleMap2DDirtyChange/);
    assert.match(editor, /beforeunload/);
    assert.match(editor, /onDirtyStateChange/);
  });

  it('allows urgent browser notifications when tab is focused only when allowWhenFocused is true', () => {
    const g = globalThis as Record<string, unknown>;
    const prevWindow = g.window;
    const prevDocument = g.document;
    const prevNotification = g.Notification;
    const created: Array<{ title: string; options?: NotificationOptions }> = [];

    class MockNotification {
      static permission: NotificationPermission = 'granted';
      onclick: (() => void) | null = null;
      constructor(title: string, options?: NotificationOptions) {
        created.push({ title, options });
      }
      close() {}
    }

    g.window = { isSecureContext: true };
    g.document = {
      visibilityState: 'visible',
      hasFocus: () => true,
    };
    g.Notification = MockNotification;

    try {
      assert.equal(showBrowserAlertNotification({ title: 'Background only' }), false);
      assert.equal(created.length, 0);

      assert.equal(
        showBrowserAlertNotification({
          title: 'Urgent foreground',
          body: 'Stranger detected',
          tag: 'alert:1',
          allowWhenFocused: true,
        }),
        true
      );
      assert.equal(created.length, 1);
      assert.equal(created[0]?.title, 'Urgent foreground');
      assert.equal(created[0]?.options?.body, 'Stranger detected');
      assert.equal(created[0]?.options?.tag, 'alert:1');
    } finally {
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
      if (prevDocument === undefined) delete g.document;
      else g.document = prevDocument;
      if (prevNotification === undefined) delete g.Notification;
      else g.Notification = prevNotification;
    }
  });

  it('proxies exact /ws endpoint in nginx.conf and wires deployed alert permissions, token refresh, and REST fallback in FE', () => {
    const nginxConf = readFileSync(resolve('nginx.conf'), 'utf8');
    const appLayout = readFileSync(resolve('src/layouts/MainLayout/AppLayout.tsx'), 'utf8');
    const realtimeClient = readFileSync(resolve('src/services/realtimeClient.ts'), 'utf8');

    assert.match(nginxConf, /location\s*=\s*\/ws\s*\{/);
    assert.match(nginxConf, /proxy_set_header\s+Upgrade\s+\$http_upgrade;/);
    assert.match(nginxConf, /proxy_set_header\s+Connection\s+"upgrade";/);
    assert.match(appLayout, /getBrowserNotificationPermission/);
    assert.match(appLayout, /requestBrowserNotificationPermission/);
    assert.match(appLayout, /allowWhenFocused:\s*true/);
    assert.match(appLayout, /addEventListener\('click',\s*triggerPermissionRequest/);
    assert.doesNotMatch(appLayout, /addEventListener\('pointerdown',\s*triggerPermissionRequest/);
    assert.match(appLayout, /notifyUrgentAlertIfNew/);
    assert.match(appLayout, /pageUnreadCount/);
    assert.match(appLayout, /recognition\.updated/);
    assert.match(realtimeClient, /isTokenExpiringSoon/);
    assert.match(realtimeClient, /authApi\.refresh\(\)/);
  });

  it('hides unknown location text and location badges for stranger alerts while keeping real zones and other alert types intact', () => {
    assert.equal(isStrangerAlertPayload({ type: 'UNKNOWN_PERSON' }), true);
    assert.equal(isStrangerAlertPayload({ alertType: 'SECURITY_INTRUSION' }), true);
    assert.equal(isStrangerAlertPayload({ category: 'INTRUSION', type: 'CAMERA' }), true);
    assert.equal(isStrangerAlertPayload({ type: 'CUSTOM', title: 'Phát hiện người lạ trong nhà' }), true);
    assert.equal(isStrangerAlertPayload({ type: 'FIRE_RISK_DETECTED', title: 'Cảnh báo cháy' }), false);

    assert.equal(
      sanitizeAlertMessageForDisplay({
        type: 'UNKNOWN_PERSON',
        message: 'Khu vực robot ghi nhận: chưa xác định. AI Face Recognition phát hiện người chưa đăng ký. Robot tiếp tục tuần tra.',
      }),
      'AI Face Recognition phát hiện người chưa đăng ký. Robot tiếp tục tuần tra.'
    );
    assert.equal(
      sanitizeAlertMessageForDisplay({
        type: 'UNKNOWN_PERSON',
        message: 'Khu vực robot ghi nhận: khu vực chưa được đặt tên. Phát hiện người chưa đăng ký.',
      }),
      'Phát hiện người chưa đăng ký.'
    );
    assert.equal(
      sanitizeAlertMessageForDisplay({
        type: 'UNKNOWN_PERSON',
        message: 'Khu vực robot ghi nhận: Phòng khách. AI Face Recognition phát hiện người chưa đăng ký.',
      }),
      'Khu vực robot ghi nhận: Phòng khách. AI Face Recognition phát hiện người chưa đăng ký.'
    );
    assert.equal(
      sanitizeAlertMessageForDisplay({
        type: 'FIRE_RISK_DETECTED',
        message: 'Khu vực robot ghi nhận: chưa xác định. Mức độ: HIGH.',
      }),
      'Khu vực robot ghi nhận: chưa xác định. Mức độ: HIGH.'
    );

    assert.deepEqual(
      formatBrowserAlertNotificationContent(
        {
          type: 'UNKNOWN_PERSON',
          title: 'Phát hiện người lạ',
          message: 'Khu vực robot ghi nhận: chưa xác định.',
        },
        true
      ),
      {
        title: 'Phát hiện người lạ',
        body: undefined,
      }
    );
    assert.deepEqual(
      formatBrowserAlertNotificationContent(
        {
          type: 'UNKNOWN_PERSON',
          title: 'Phát hiện người lạ',
          message: 'Khu vực robot ghi nhận: chưa xác định. AI Face Recognition phát hiện người chưa đăng ký.',
        },
        true
      ),
      {
        title: 'Phát hiện người lạ',
        body: 'AI Face Recognition phát hiện người chưa đăng ký.',
      }
    );

    assert.equal(shouldHideAlertLocation({ type: 'UNKNOWN_PERSON', locationStatus: 'UNKNOWN' }), true);
    assert.equal(shouldHideAlertLocation({ type: 'UNKNOWN_PERSON', locationStatus: 'UNNAMED' }), true);
    assert.equal(shouldHideAlertLocation({ type: 'UNKNOWN_PERSON', locationStatus: 'PENDING' }), true);
    assert.equal(
      shouldHideAlertLocation({ type: 'UNKNOWN_PERSON', locationStatus: 'UNKNOWN', zoneNameSnapshot: 'chưa xác định' }),
      true
    );
    assert.equal(
      shouldHideAlertLocation({ type: 'UNKNOWN_PERSON', locationStatus: 'RESOLVED', zoneNameSnapshot: 'Phòng khách' }),
      false
    );
    assert.equal(
      shouldHideAlertLocation({ type: 'UNKNOWN_PERSON', locationStatus: 'ESTIMATED', location: { zoneName: 'Hành lang' } }),
      false
    );
    assert.equal(shouldHideAlertLocation({ type: 'FIRE_RISK_DETECTED', locationStatus: 'UNKNOWN' }), false);

    const appLayout = readFileSync(resolve('src/layouts/MainLayout/AppLayout.tsx'), 'utf8');
    const drawer = readFileSync(resolve('src/layouts/MainLayout/NotificationsDrawer.tsx'), 'utf8');
    const incidentsPage = readFileSync(resolve('src/features/incidents/pages/IncidentsPage.tsx'), 'utf8');

    assert.match(appLayout, /formatBrowserAlertNotificationContent/);
    assert.match(appLayout, /sanitizeAlertMessageForDisplay/);
    assert.match(appLayout, /shouldHideAlertLocation/);
    assert.match(drawer, /sanitizeAlertMessageForDisplay/);
    assert.match(drawer, /shouldHideAlertLocation/);
    assert.match(incidentsPage, /sanitizeAlertMessageForDisplay/);
    assert.match(incidentsPage, /shouldHideAlertLocation/);
  });
});
