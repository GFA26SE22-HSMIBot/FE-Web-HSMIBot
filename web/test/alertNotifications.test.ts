import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  ALERT_SOUND_STORAGE_KEY,
  isAlertSoundEnabled,
  isUrgentAlertPayload,
  playAlertTone,
  setAlertSoundEnabled,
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
    assert.match(appLayout, /useTransition/);
    assert.match(appLayout, /tab-transition-bar/);
    assert.match(appLayout, /setTimeout\(\(\) => setVisible\(true\), 200\)/);
    assert.match(sidebar, /onPrefetchTab/);
    assert.match(sidebar, /onMouseEnter=/);
    assert.match(appLayout, /pendingTabAfterLeave/);
    assert.match(appLayout, /handleMap2DDirtyChange/);
    assert.match(editor, /beforeunload/);
    assert.match(editor, /onDirtyStateChange/);
  });
});
