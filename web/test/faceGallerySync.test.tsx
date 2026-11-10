import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FaceGallerySyncDetails } from '../src/features/family/components/FaceGallerySyncPanel';
import { faceGallerySyncApi, GallerySyncStatus } from '../src/services/faceGallerySyncApi';
import { authApi } from '../src/services/authApi';

const fixture = (): GallerySyncStatus => ({ robotId: 9, houseId: 10, state: 'SYNCED',
  desiredVersion: 'a'.repeat(64), appliedVersion: 'a'.repeat(64), imageCount: 2,
  modelFingerprint: 'b'.repeat(64), errorCode: null, lastReportedAt: new Date().toISOString() });
const render = (robot: GallerySyncStatus) => renderToStaticMarkup(<FaceGallerySyncDetails robots={[robot]} vi={false} />);

test('fresh matching ACK displays confirmed photos and embeddings', () => {
  assert.match(render(fixture()), /Pi confirmed photos and embeddings/);
});
test('old version cannot show synced even if server state says SYNCED', () => {
  assert.match(render({ ...fixture(), appliedVersion: 'c'.repeat(64) }), /Waiting for Pi/);
});
test('expired heartbeat cannot show synced', () => {
  assert.match(render({ ...fixture(), lastReportedAt: new Date(Date.now() - 120000).toISOString() }), /No recent confirmation/);
});
test('freshness expires from the display clock even without a new HTTP response', () => {
  const row = fixture();
  const now = Date.parse(row.lastReportedAt!) + 120000;
  const html = renderToStaticMarkup(<FaceGallerySyncDetails robots={[row]} vi={false} now={now} />);
  assert.match(html, /No recent confirmation/);
  assert.doesNotMatch(html, /Pi confirmed/);
});
test('images ready stays distinct from AI ready', () => {
  const html = render({ ...fixture(), state: 'IMAGES_READY', modelFingerprint: null });
  assert.match(html, /AI not ready/);
  assert.doesNotMatch(html, /Pi confirmed/);
});
test('safe AI error and missing Robot are displayed without invented success', () => {
  assert.match(render({ ...fixture(), state: 'ERROR', errorCode: 'AI_PROCESSING_FAILED' }), /AI could not process/);
  assert.match(renderToStaticMarkup(<FaceGallerySyncDetails robots={[]} vi={true} />), /chưa có Robot/);
});
test('API reads authenticated House-scoped status and rejects cross-House or failed responses', async () => {
  const original = authApi.authFetch;
  try {
    authApi.authFetch = async (url, init) => {
      assert.equal(url, '/api/houses/10/face-gallery/sync-status');
      assert.equal(init?.method, 'GET');
      return new Response(JSON.stringify({ data: [fixture()] }), { status: 200 });
    };
    assert.equal((await faceGallerySyncApi.status(10))[0].robotId, 9);
    authApi.authFetch = async () => new Response(JSON.stringify({ data: [{ ...fixture(), houseId: 11 }] }), { status: 200 });
    await assert.rejects(faceGallerySyncApi.status(10));
    authApi.authFetch = async () => new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 });
    await assert.rejects(faceGallerySyncApi.status(10), /Forbidden/);
  } finally { authApi.authFetch = original; }
});
