import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createSwrCache, clearAllSwrCaches } from '../src/utils/swrCache';
import {
  AdminAuditSkeleton,
  AdminMaintenanceSkeleton,
  AdminTableSkeleton,
  CommandMessagesSkeleton,
  CommandSessionListSkeleton,
  FaceProfileModalSkeleton,
  MapViewportSkeleton,
  SettingsRobotSkeleton,
  SettingsRowsSkeleton,
  UserProfileSkeleton,
} from '../src/components/ui/SkeletonShimmer';
import { SettingsView } from '../src/features/settings/pages/SettingsPage';
import {
  INCIDENTS_PAGE_SIZE,
  formatAlertTypeLabel,
  isOpenAlertStatus,
  normalizeAlertSeverityKey,
  normalizeAlertStatusKey,
  resolveCardPlaceholderMeta,
} from '../src/features/incidents/pages/IncidentsPage';
import {
  AiAssistantView,
  INITIAL_VISIBLE_SESSIONS,
  SESSIONS_LOAD_STEP,
  computeNextSessionLimit,
} from '../src/features/ai/pages/AiAssistantPage';
import { authApi } from '../src/services/authApi';
import { alertApi, clearAlertThumbnailCaches } from '../src/services/alertApi';
import type { HouseDetail } from '../src/services/houseApi';
import {
  appendAiConversationMessage,
  clearAiConversationCache,
  clearCachedActiveAiSessionId,
  deleteAiConversation,
  fetchAiConversationBootstrapSwr,
  fetchAiConversationSwr,
  getCachedActiveAiSessionId,
  getCachedAiConversation,
  getCachedAiConversationBootstrap,
  prefetchAiConversation,
  setCachedActiveAiSessionId,
} from '../src/services/aiConversationApi';

test('createSwrCache deduplicates concurrent fetches, enforces LRU limit, and honors generation guard', async () => {
  const cache = createSwrCache<string>({ ttlMs: 10_000, maxEntries: 2 });
  let fetchCount = 0;
  let resolveSlow!: (v: string) => void;
  const slowFetcher = () => {
    fetchCount += 1;
    return new Promise<string>((resolve) => {
      resolveSlow = resolve;
    });
  };

  const p1 = cache.getOrFetch('k1', slowFetcher);
  const p2 = cache.getOrFetch('k1', slowFetcher);
  assert.equal(fetchCount, 1);

  resolveSlow('v1');
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1, 'v1');
  assert.equal(r2, 'v1');
  assert.equal(cache.getValue('k1'), 'v1');

  // LRU eviction when maxEntries = 2
  cache.set('k2', 'v2');
  cache.set('k3', 'v3');
  assert.equal(cache.has('k1'), false);
  assert.equal(cache.has('k2'), true);
  assert.equal(cache.has('k3'), true);

  // Generation guard: clearing while in-flight prevents stale writeback
  let resolveStale!: (v: string) => void;
  const stalePromise = cache.getOrFetch('k4', () => new Promise<string>((resolve) => { resolveStale = resolve; }));
  clearAllSwrCaches();
  resolveStale('stale-value');
  assert.equal(await stalePromise, 'stale-value');
  assert.equal(cache.has('k4'), false);
});

test('Shared command skeletons render accessible status roles and animate-shimmer blocks', () => {
  const listHtml = renderToStaticMarkup(
    React.createElement(CommandSessionListSkeleton, { rows: 3, ariaLabel: 'Đang tải lịch sử lệnh' }),
  );
  assert.match(listHtml, /role="status"/);
  assert.match(listHtml, /aria-label="Đang tải lịch sử lệnh"/);
  assert.match(listHtml, /animate-shimmer/);

  const messagesHtml = renderToStaticMarkup(
    React.createElement(CommandMessagesSkeleton, { rows: 4, ariaLabel: 'Đang tải tin nhắn' }),
  );
  assert.match(messagesHtml, /role="status"/);
  assert.match(messagesHtml, /aria-label="Đang tải tin nhắn"/);
  assert.match(messagesHtml, /animate-shimmer/);
});

test('aiConversationApi SWR cache caches bootstrap, deduplicates prefetch, preserves history on append, and cleans up on delete', async () => {
  clearAiConversationCache();
  const original = authApi.authFetch.bind(authApi);
  const calls: string[] = [];

  authApi.authFetch = (async (path: RequestInfo | URL, init?: RequestInit) => {
    const url = String(path);
    const method = init?.method || 'GET';
    calls.push(`${method} ${url}`);

    if (method === 'GET' && url === '/api/houses/7/ai-conversations/bootstrap') {
      return Response.json({
        data: {
          conversations: [
            { id: 101, title: 'Phiên 1', createdAt: '2026-12-04T08:00:00Z', updatedAt: '2026-12-04T08:00:00Z', lastMessage: 'Xin chào' },
            { id: 102, title: 'Phiên 2', createdAt: '2026-12-04T07:00:00Z', updatedAt: '2026-12-04T07:00:00Z', lastMessage: 'Tuần tra' },
          ],
          activeConversation: {
            id: 101,
            title: 'Phiên 1',
            createdAt: '2026-12-04T08:00:00Z',
            updatedAt: '2026-12-04T08:00:00Z',
            messages: [
              { id: 1, sender: 'USER', text: 'Xin chào', inputType: 'TEXT', createdAt: '2026-12-04T08:00:00Z' },
            ],
          },
        },
      });
    }

    if (method === 'GET' && url === '/api/houses/7/ai-conversations/102') {
      return Response.json({
        data: {
          id: 102,
          title: 'Phiên 2',
          createdAt: '2026-12-04T07:00:00Z',
          updatedAt: '2026-12-04T07:00:00Z',
          messages: [
            { id: 2, sender: 'USER', text: 'Tuần tra', inputType: 'TEXT', createdAt: '2026-12-04T07:00:00Z' },
          ],
        },
      });
    }

    if (method === 'POST' && url === '/api/houses/7/ai-conversations/101/messages') {
      return Response.json({
        data: {
          id: 101,
          title: 'Phiên 1',
          createdAt: '2026-12-04T08:00:00Z',
          updatedAt: '2026-12-04T08:05:00Z',
          messages: [
            { id: 3, sender: 'USER', text: 'Kiểm tra bếp', inputType: 'TEXT', createdAt: '2026-12-04T08:05:00Z' },
          ],
        },
      });
    }

    if (method === 'DELETE' && url === '/api/houses/7/ai-conversations/102') {
      return Response.json({ data: null });
    }

    throw new Error(`Unexpected request: ${method} ${url}`);
  }) as typeof authApi.authFetch;

  try {
    await fetchAiConversationBootstrapSwr(7);
    await fetchAiConversationBootstrapSwr(7); // Served from fresh SWR cache (no second fetch)
    assert.equal(calls.filter(c => c.includes('/bootstrap')).length, 1);
    assert.ok(getCachedAiConversation(7, '101'));

    // Hover prefetch + immediate click fetch deduplicates to 1 GET
    prefetchAiConversation(7, '102');
    const conv102 = await fetchAiConversationSwr(7, '102');
    assert.equal(conv102.messages.length, 1);
    assert.equal(calls.filter(c => c === 'GET /api/houses/7/ai-conversations/102').length, 1);

    // Appending a message keeps existing cached history instead of overwriting with 1 item
    await appendAiConversationMessage(7, '101', { sender: 'USER', text: 'Kiểm tra bếp', inputType: 'TEXT' });
    const updated101 = getCachedAiConversation(7, '101');
    assert.equal(updated101?.data.messages.length, 2);
    assert.equal(updated101?.data.messages[1].text, 'Kiểm tra bếp');

    // Deleting removes detail & updates bootstrap summary cache
    await deleteAiConversation(7, '102');
    assert.equal(getCachedAiConversation(7, '102'), undefined);
    assert.deepEqual(
      getCachedAiConversationBootstrap(7)?.data.conversations.map(c => c.id),
      [101],
    );
  } finally {
    authApi.authFetch = original;
    clearAiConversationCache();
  }
});

test('AiAssistantView renders 5 sessions initially, shows one-time +10 button count, and steps +10 on scroll', async () => {
  assert.equal(INITIAL_VISIBLE_SESSIONS, 5);
  assert.equal(SESSIONS_LOAD_STEP, 10);
  assert.equal(computeNextSessionLimit(5, 26), 15);
  assert.equal(computeNextSessionLimit(15, 26), 25);
  assert.equal(computeNextSessionLimit(25, 26), 26);

  clearAiConversationCache();
  const original = authApi.authFetch.bind(authApi);
  const conversations = Array.from({ length: 26 }, (_, idx) => ({
    id: idx + 1,
    title: `Phiên lệnh ${idx + 1}`,
    createdAt: '2026-12-04T08:00:00Z',
    updatedAt: '2026-12-04T08:00:00Z',
    lastMessage: `Tin nhắn ${idx + 1}`,
  }));

  authApi.authFetch = (async (path: RequestInfo | URL) => {
    if (String(path).endsWith('/bootstrap')) {
      return Response.json({
        data: {
          conversations,
          activeConversation: {
            id: 1,
            title: 'Phiên lệnh 1',
            createdAt: '2026-12-04T08:00:00Z',
            updatedAt: '2026-12-04T08:00:00Z',
            messages: [],
          },
        },
      });
    }
    throw new Error(`Unexpected path: ${String(path)}`);
  }) as typeof authApi.authFetch;

  try {
    await fetchAiConversationBootstrapSwr(99);
    const houseStub = {
      house: { houseId: 99, houseName: 'Test House', status: 'ACTIVE', createdAt: '2026-12-04T00:00:00Z' },
      membership: { houseMemberId: 1, displayName: 'Owner', role: 'OWNER', status: 'ACTIVE', joinedAt: '2026-12-04T00:00:00Z' },
    } as HouseDetail;

    const viHtml = renderToStaticMarkup(
      React.createElement(AiAssistantView, { lang: 'vi', selectedHouse: houseStub }),
    );
    assert.match(viHtml, /Phiên lệnh 5/);
    assert.doesNotMatch(viHtml, /Phiên lệnh 6/);
    assert.match(viHtml, /Hiển thị thêm \(21\)/);
    // First entry defaults to Draft New Chat even when history exists
    assert.match(viHtml, /Cuộc trò chuyện mới/);
    assert.match(viHtml, /Xin chào Owner!/);
    assert.match(viHtml, /Tuần tra khu vực/);
    assert.match(viHtml, /Đi đến vị trí/);
    assert.match(viHtml, /Về trạm sạc/);

    const enHtml = renderToStaticMarkup(
      React.createElement(AiAssistantView, { lang: 'en', selectedHouse: houseStub }),
    );
    assert.match(enHtml, /Show 21 More/);
    assert.doesNotMatch(enHtml, /Phiên lệnh 6/);
  } finally {
    authApi.authFetch = original;
    clearAiConversationCache();
  }
});

test('AiAssistantView omits sender label on user bubbles, honors remembered selection vs Draft New Chat, and SettingsView hides hero cards', async () => {
  clearAiConversationCache();
  const original = authApi.authFetch.bind(authApi);
  authApi.authFetch = (async (path: RequestInfo | URL) => {
    if (String(path).endsWith('/bootstrap')) {
      return Response.json({
        data: {
          conversations: [
            { id: 10, title: 'Đi phòng ngủ 1', createdAt: '2026-12-04T08:00:00Z', updatedAt: '2026-12-04T08:00:00Z', lastMessage: 'OK' },
          ],
          activeConversation: {
            id: 10,
            title: 'Đi phòng ngủ 1',
            createdAt: '2026-12-04T08:00:00Z',
            updatedAt: '2026-12-04T08:00:00Z',
            messages: [
              { id: 1, sender: 'USER', text: 'Đi phòng ngủ 1', inputType: 'TEXT', createdAt: '2026-12-04T08:00:00Z' },
              { id: 2, sender: 'ASSISTANT', text: 'Đã tạo Mission', inputType: 'TEXT', createdAt: '2026-12-04T08:00:05Z' },
            ],
          },
        },
      });
    }
    throw new Error(`Unexpected path: ${String(path)}`);
  }) as typeof authApi.authFetch;

  try {
    await fetchAiConversationBootstrapSwr(88);
    const houseStub = {
      house: { houseId: 88, houseName: 'House 88', status: 'ACTIVE', createdAt: '2026-12-04T00:00:00Z' },
      membership: { houseMemberId: 1, displayName: 'Owner', role: 'OWNER', status: 'ACTIVE', joinedAt: '2026-12-04T00:00:00Z' },
    } as HouseDetail;

    setCachedActiveAiSessionId(88, '10');
    assert.equal(getCachedActiveAiSessionId(88), '10');
    const selectedHtml = renderToStaticMarkup(
      React.createElement(AiAssistantView, { lang: 'vi', selectedHouse: houseStub }),
    );
    assert.doesNotMatch(selectedHtml, />Bạn<\/span>/);
    assert.match(selectedHtml, />Hệ thống Robot<\/span>/);

    clearCachedActiveAiSessionId(88);
    assert.equal(getCachedActiveAiSessionId(88), undefined);
    const draftHtml = renderToStaticMarkup(
      React.createElement(AiAssistantView, { lang: 'vi', selectedHouse: houseStub }),
    );
    assert.match(draftHtml, /Cuộc trò chuyện mới/);
    assert.match(draftHtml, /Xin chào Owner!/);
    assert.doesNotMatch(draftHtml, />Hệ thống Robot<\/span>/);

    const settingsHtml = renderToStaticMarkup(
      React.createElement(SettingsView, { lang: 'vi', selectedHouse: houseStub }),
    );
    assert.doesNotMatch(settingsHtml, /Tất Cả Danh Mục Cài Đặt/);
    assert.doesNotMatch(settingsHtml, /Xem thông số &amp; đồng bộ/);
    assert.match(settingsHtml, /Robot &amp; Phần cứng/);
  } finally {
    authApi.authFetch = original;
    clearAiConversationCache();
  }
});

test('All newly added shared SkeletonShimmer views render status roles and animate-shimmer', () => {
  const views = [
    React.createElement(UserProfileSkeleton, {}),
    React.createElement(AdminTableSkeleton, { rows: 2 }),
    React.createElement(AdminAuditSkeleton, { rows: 2 }),
    React.createElement(AdminMaintenanceSkeleton, {}),
    React.createElement(MapViewportSkeleton, {}),
    React.createElement(SettingsRobotSkeleton, {}),
    React.createElement(SettingsRowsSkeleton, { rows: 2 }),
    React.createElement(FaceProfileModalSkeleton, {}),
  ];
  for (const view of views) {
    const html = renderToStaticMarkup(view);
    assert.match(html, /role="status"/);
    assert.match(html, /animate-shimmer/);
  }
});

test('IncidentsPage uses 12 cards per page for balanced 2/3/4-column grids and localizes environment/camera/patrol alert labels', () => {
  assert.equal(INCIDENTS_PAGE_SIZE, 12);
  assert.equal(INCIDENTS_PAGE_SIZE % 2, 0);
  assert.equal(INCIDENTS_PAGE_SIZE % 3, 0);
  assert.equal(INCIDENTS_PAGE_SIZE % 4, 0);
  assert.equal(formatAlertTypeLabel('AIR_QUALITY_POOR', true), 'Không khí xấu');
  assert.equal(formatAlertTypeLabel('AIR_QUALITY_POOR', false), 'Poor Air Quality');
  assert.equal(formatAlertTypeLabel('SMOKE', true), 'Khói');
  assert.equal(formatAlertTypeLabel('SMOKE_PPM_HIGH', true), 'Khói & Khí gas cao');
  assert.equal(formatAlertTypeLabel('AIR_QUALITY_PPM_HIGH', true), 'Chất lượng không khí kém');
  assert.equal(formatAlertTypeLabel('TEMPERATURE_HIGH', true), 'Nhiệt độ cao');
  assert.equal(formatAlertTypeLabel('HUMIDITY_HIGH', true), 'Độ ẩm cao');
  assert.equal(formatAlertTypeLabel('FIRE_RISK_DETECTED', true), 'Nguy cơ cháy');
  assert.equal(formatAlertTypeLabel('ENVIRONMENT_SENSOR_OFFLINE', true), 'Mất kết nối cảm biến');
  assert.equal(formatAlertTypeLabel('PATROL_ALL_BLOCKED', true), 'Tuần tra bị chặn');
  assert.equal(formatAlertTypeLabel('PATH_BLOCKED', true), 'Đường tới đích bị chặn');
  assert.equal(formatAlertTypeLabel('STUCK_NO_ESCAPE', true), 'Robot bị kẹt');
  assert.equal(formatAlertTypeLabel('NAVIGATION_EXECUTION_TIMEOUT', true), 'Quá thời gian di chuyển');

  assert.equal(isOpenAlertStatus('OPEN'), true);
  assert.equal(isOpenAlertStatus('ACTIVE'), true);
  assert.equal(isOpenAlertStatus('RESOLVED'), false);
  assert.equal(normalizeAlertStatusKey('OPEN'), 'OPEN');
  assert.equal(normalizeAlertStatusKey('ACKNOWLEDGED'), 'ACKNOWLEDGED');
  assert.equal(normalizeAlertStatusKey('RESOLVED'), 'RESOLVED');
  assert.equal(normalizeAlertStatusKey('CUSTOM_STATUS'), 'OTHER');
  assert.equal(normalizeAlertSeverityKey('MEDIUM'), 'MEDIUM');
  assert.equal(normalizeAlertSeverityKey('LOW'), 'LOW');
  assert.equal(normalizeAlertSeverityKey('DANGER'), 'CRITICAL');

  const pendingUnknown = resolveCardPlaceholderMeta({
    type: 'UNKNOWN_PERSON',
    evidence: [{ mediaId: 2497, mediaType: 'IMAGE', evidenceRole: 'PRIMARY', sortOrder: 0, uploadStatus: 'PENDING' }],
  }, true);
  assert.match(pendingUnknown.label, /Ảnh đang được tải lên hệ thống/);
  assert.doesNotMatch(pendingUnknown.label, /cảm biến môi trường/i);

  const patrolBlocked = resolveCardPlaceholderMeta({
    type: 'PATROL_ALL_BLOCKED',
    evidence: [],
  }, true);
  assert.match(patrolBlocked.label, /vận hành Robot/);

  const offlineSensor = resolveCardPlaceholderMeta({
    type: 'ENVIRONMENT_SENSOR_OFFLINE',
    evidence: [],
  }, true);
  assert.match(offlineSensor.label, /Cảm biến không phản hồi/);

  const smokeMeta = resolveCardPlaceholderMeta({ type: 'SMOKE', evidence: [] }, true);
  assert.match(smokeMeta.label, /cảm biến khói/);
});

test('alertApi thumbnail fetcher persists blobs in L2 CacheStorage across memory clears and revokes cleanly', async () => {
  const store = new Map<string, Response>();
  const fakeCache = {
    async match(key: string) {
      const hit = store.get(key);
      return hit ? hit.clone() : undefined;
    },
    async put(key: string, res: Response) {
      store.set(key, res.clone());
    },
    async keys() {
      return [...store.keys()];
    },
    async delete(key: string) {
      return store.delete(key);
    },
  };
  const fakeCaches = {
    async open() { return fakeCache; },
    async delete() {
      store.clear();
      return true;
    },
  };

  const hadWindow = 'window' in globalThis;
  const origWindow = (globalThis as any).window;
  const origAuthFetch = authApi.authFetch.bind(authApi);
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;

  let networkCalls = 0;
  let seq = 0;

  (globalThis as any).window = {
    location: { origin: 'https://hsmibot.io.vn' },
    caches: fakeCaches,
    addEventListener: () => {},
  };
  URL.createObjectURL = () => `blob:https://hsmibot.io.vn/mock-${++seq}`;
  URL.revokeObjectURL = () => {};
  authApi.authFetch = (async () => {
    networkCalls += 1;
    return new Response(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), {
      status: 200,
      headers: { 'Content-Type': 'image/jpeg' },
    });
  }) as typeof authApi.authFetch;

  try {
    // 1. Cold fetch goes to network once and populates both L1 memory + L2 CacheStorage
    const firstUrl = await alertApi.fetchMediaThumbnailBlobUrl('/api/media/501/thumbnail');
    assert.match(firstUrl, /^blob:/);
    assert.equal(networkCalls, 1);

    // Wait a tick for non-blocking CacheStorage write
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(store.size, 1);

    // 2. Simulate page reload: wipe L1 memory only (keep L2 store), then fetch again -> 0 network calls
    const l2Backup = new Map(store);
    clearAlertThumbnailCaches();
    await new Promise(resolve => setTimeout(resolve, 10));
    for (const [k, v] of l2Backup.entries()) store.set(k, v);

    const secondUrl = await alertApi.fetchMediaThumbnailBlobUrl('/api/media/501/thumbnail');
    assert.match(secondUrl, /^blob:/);
    assert.notEqual(secondUrl, firstUrl);
    assert.equal(networkCalls, 1);

    // 3. Invalidating removes from both L1 & L2
    alertApi.invalidateCachedThumbnailUrl('/api/media/501/thumbnail');
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(store.size, 0);
  } finally {
    clearAlertThumbnailCaches();
    authApi.authFetch = origAuthFetch;
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    if (hadWindow) (globalThis as any).window = origWindow;
    else delete (globalThis as any).window;
  }
});
