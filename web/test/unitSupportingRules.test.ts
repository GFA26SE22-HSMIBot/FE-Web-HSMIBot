import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateBlock,
  rollbackBlock,
  type ActivateContext,
} from '../src/features/mapping/multiMap';
import {
  enrollmentErrorMeta,
  visitorSlotHints,
  VISITOR_PHOTO_COUNT,
} from '../src/features/family/faceEnrollment';
import { liveFireApi } from '../src/services/liveFireApi';
import { authApi } from '../src/services/authApi';
import type { HouseMapItem, MapActivationView } from '../src/services/mappingApi';

const readyMap = (overrides: Partial<HouseMapItem> = {}): HouseMapItem => ({
  mapId: 10,
  mapName: 'Floor 1',
  robotMapKey: 'floor_1',
  status: 'READY',
  active: false,
  previousActive: false,
  imageSha256: 'abc123',
  createdAt: '2026-11-20T00:00:00Z',
  ...overrides,
});

const baseCtx = (overrides: Partial<ActivateContext> = {}): ActivateContext => ({
  isOwner: true,
  activation: {
    activeMapId: 99,
    previousActiveMapId: 5,
    consistent: true,
    robotActiveMap: 'other_map',
    robotActiveMapSha256: 'zzz',
    pending: null,
  } as MapActivationView,
  busyReason: null,
  mode: { live: true, mode: 'NAVIGATION', state: 'IDLE', activeMap: 'other_map' } as any,
  ...overrides,
});

test('multiMap.activateBlock enforces OWNER, readiness, hash, pending, mode, and busy gates', () => {
  assert.equal(activateBlock(readyMap(), baseCtx()), null);
  assert.match(activateBlock(readyMap(), baseCtx({ isOwner: false })) || '', /Chỉ chủ nhà/);
  assert.ok(activateBlock(readyMap({ status: 'BUILDING' }), baseCtx()));
  assert.ok(activateBlock(readyMap({ imageSha256: null }), baseCtx()));
  assert.ok(activateBlock(readyMap(), baseCtx({ busyReason: 'Robot đang tuần tra' })));
  assert.ok(
    activateBlock(
      readyMap(),
      baseCtx({ mode: { live: true, mode: 'MAPPING', state: 'IDLE' } as any }),
    ),
  );
  assert.ok(
    activateBlock(
      readyMap({ mapId: 99, robotMapKey: 'other_map', imageSha256: 'zzz' }),
      baseCtx(),
    ),
  );
});

test('multiMap.rollbackBlock validates OWNER, previous map, and pending activation', () => {
  assert.equal(rollbackBlock(baseCtx()), null);
  assert.match(rollbackBlock(baseCtx({ isOwner: false })) || '', /Chỉ chủ nhà/);
  assert.ok(
    rollbackBlock(
      baseCtx({
        activation: { activeMapId: 99, previousActiveMapId: null, pending: null } as any,
      }),
    ),
  );
  assert.ok(
    rollbackBlock(
      baseCtx({
        activation: {
          activeMapId: 99,
          previousActiveMapId: 5,
          pending: { mapId: 10, requestId: 'req-1', status: 'PENDING' },
        } as any,
      }),
    ),
  );
});

test('faceEnrollment helpers return 3 visitor hints and parse slot + localized tips', () => {
  assert.equal(visitorSlotHints(true).length, VISITOR_PHOTO_COUNT);
  assert.equal(visitorSlotHints(false).length, VISITOR_PHOTO_COUNT);

  const metaVi = enrollmentErrorMeta('Ảnh 3: Khuôn mặt bị mờ', 'FACE_BLURRY');
  assert.equal(metaVi.slot, 3);
  assert.equal(metaVi.code, 'FACE_BLURRY');
  assert.ok(metaVi.tip && metaVi.tip.includes('ánh sáng'));

  const metaEn = enrollmentErrorMeta('Slot 1 must face camera', 'FACE_NOT_FRONTAL');
  assert.equal(metaEn.code, 'FACE_NOT_FRONTAL');
  assert.ok(metaEn.tip && metaEn.tip.includes('Photo 1'));
});

test('liveFireApi calls house-scoped endpoints and handles error responses', async () => {
  const originalFetch = authApi.authFetch;
  try {
    let calledUrl = '';
    authApi.authFetch = (async (url: string) => {
      calledUrl = url;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ eventId: 1, houseId: 7, robotId: 2, label: 'FIRE', confidence: 0.91 }],
        }),
      } as unknown as Response;
    }) as typeof authApi.authFetch;

    const events = await liveFireApi.listEvents(7, 15);
    assert.equal(calledUrl, '/api/houses/7/live-fire/events?limit=15');
    assert.equal(events.length, 1);
    assert.equal(events[0].label, 'FIRE');

    authApi.authFetch = (async () => ({
      ok: false,
      status: 403,
      json: async () => ({ message: 'Forbidden house access' }),
    })) as unknown as typeof authApi.authFetch;

    await assert.rejects(() => liveFireApi.listEvents(7), /Forbidden house access/);
  } finally {
    authApi.authFetch = originalFetch;
  }
});
