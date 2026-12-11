import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildPaginationTokens, PaginationBar } from '../src/components/ui/PaginationBar';
import { scheduleApi } from '../src/services/scheduleApi';
import { authApi } from '../src/services/authApi';
import { HARDWARE_METRICS } from '../src/features/fire/pages/FireMatrixPage';
import { unitLabel } from '../src/features/dashboard/liveEnvironment';

test('buildPaginationTokens matches windowed ellipsis layout across first, middle, and last pages', () => {
  assert.deepEqual(buildPaginationTokens(0, 1), []);
  // Page 1 / 25 -> 1 2 3 ... 25
  assert.deepEqual(buildPaginationTokens(0, 25), [1, 2, 3, 'ellipsis-right', 25]);
  // Page 5 / 25 -> 1 ... 3 4 5 6 7 ... 25
  assert.deepEqual(buildPaginationTokens(4, 25), [1, 'ellipsis-left', 3, 4, 5, 6, 7, 'ellipsis-right', 25]);
  // Page 25 / 25 -> 1 ... 23 24 25
  assert.deepEqual(buildPaginationTokens(24, 25), [1, 'ellipsis-left', 23, 24, 25]);
  // Adjacent without extra ellipsis (page 4 -> 1 2 3 4 5 6 ... 25)
  assert.deepEqual(buildPaginationTokens(3, 25), [1, 2, 3, 4, 5, 6, 'ellipsis-right', 25]);
});

test('PaginationBar hides Previous on page 1, Next on last page, and shows both in the middle', () => {
  const firstHtml = renderToStaticMarkup(
    React.createElement(PaginationBar, { page: 0, totalPages: 25, onPageChange: () => {}, vi: true }),
  );
  assert.doesNotMatch(firstHtml, /« Trước/);
  assert.match(firstHtml, /Tiếp »/);
  assert.match(firstHtml, /aria-current="page"[^>]*>1</);

  const middleHtml = renderToStaticMarkup(
    React.createElement(PaginationBar, { page: 4, totalPages: 25, onPageChange: () => {}, vi: true }),
  );
  assert.match(middleHtml, /« Trước/);
  assert.match(middleHtml, /Tiếp »/);
  assert.match(middleHtml, /aria-current="page"[^>]*>5</);

  const lastHtml = renderToStaticMarkup(
    React.createElement(PaginationBar, { page: 24, totalPages: 25, onPageChange: () => {}, vi: true }),
  );
  assert.match(lastHtml, /« Trước/);
  assert.doesNotMatch(lastHtml, /Tiếp »/);
  assert.match(lastHtml, /aria-current="page"[^>]*>25</);
});

test('scheduleApi.list (size=9) and scheduleApi.historyPage (size=10) build expected queries', async () => {
  const original = authApi.authFetch.bind(authApi);
  const calls: string[] = [];
  authApi.authFetch = (async (path: RequestInfo | URL) => {
    calls.push(String(path));
    return Response.json({ data: { content: [], totalElements: 0, totalPages: 0, size: 9, number: 0 } });
  }) as typeof authApi.authFetch;
  try {
    await scheduleApi.list(10, 1, 9, 'createdAt,desc', { status: 'ACTIVE', search: 'đêm' });
    await scheduleApi.historyPage(10, 42, 2, 10);
  } finally {
    authApi.authFetch = original;
  }

  assert.equal(
    calls[0],
    '/api/houses/10/schedules?page=1&size=9&sort=createdAt%2Cdesc&status=ACTIVE&search=%C4%91%C3%AAm',
  );
  assert.equal(
    calls[1],
    '/api/houses/10/schedules/42/history/page?page=2&size=10&sort=scheduledAt%2Cdesc',
  );
});

test('FireMatrixPage supports separate ADC and verified ppm thresholds', () => {
  assert.deepEqual([...HARDWARE_METRICS], ['TEMPERATURE', 'SMOKE', 'HUMIDITY', 'AIR_QUALITY', 'LPG_PPM', 'AIR_QUALITY_PPM']);
  assert.equal(unitLabel('ADC_COUNT', false), 'ADC raw');
  assert.equal(unitLabel('CELSIUS'), '°C');
  assert.equal(unitLabel('PERCENT'), '%');
  assert.equal(unitLabel('PPM'), 'ppm');
});

test('PaginationBar triggers hover/focus prefetch handler only for inactive adjacent buttons', () => {
  const prefetched: number[] = [];
  const el = PaginationBar({
    page: 1,
    totalPages: 5,
    onPageChange: () => {},
    onPrefetchPage: (p) => prefetched.push(p),
    vi: true,
  }) as React.ReactElement<{ children: React.ReactElement[] }> | null;

  assert.ok(el);
  const buttonsWrap = el.props.children[1] as React.ReactElement<{ children: unknown[] }>;
  const children = buttonsWrap.props.children.flat().filter(Boolean) as Array<React.ReactElement<{
    onMouseEnter?: () => void;
    onFocus?: () => void;
    'aria-current'?: string;
  }>>;

  // Trigger hover/focus on Prev (page 0), Active (page 1 -> skipped), Page 3 (index 2), Next (page 2)
  for (const child of children) {
    if (typeof child === 'object' && child.props) {
      child.props.onMouseEnter?.();
    }
  }
  assert.deepEqual(prefetched, [0, 0, 2, 3, 4, 2]);
});
