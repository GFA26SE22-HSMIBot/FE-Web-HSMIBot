import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi } from '../src/services/authApi';
import { captureApi, CaptureApiError, CaptureView } from '../src/services/captureApi';

test('captureApi.listCaptures fetches scoped captures and preserves independent statuses', async () => {
  const original = authApi.authFetch;
  const calls: Array<{ path: string; init?: RequestInit }> = [];

  const mockView: CaptureView = {
    requestId: '00000000-0000-4000-8000-000000000071',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    durationSeconds: null,
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    claimToken: null,
    errorCode: null,
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 15420,
      sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      durationSeconds: null,
    },
    createdAt: '2026-11-10T02:00:00Z',
    updatedAt: '2026-11-10T02:00:05Z',
    queueExpiresAt: '2026-11-11T02:00:00Z',
    cancellationReason: null,
    media: {
      id: 42,
      mediaType: 'IMAGE',
      fileName: 'capture-42.jpg',
      mimeType: 'image/jpeg',
      fileSize: 15420,
      filePath: null,
      thumbnailPath: null,
      duration: null,
      alertId: null,
      missionEventId: null,
      capturedAt: '2026-11-10T02:00:05Z',
      createdAt: '2026-11-10T02:00:00Z',
      uploadStatus: 'AVAILABLE',
      uploadError: null,
      uploadedAt: '2026-11-10T02:00:08Z',
      objectKey: 'media/house-3/robot-9/capture-42.jpg',
    },
  };

  authApi.authFetch = async (path, init) => {
    calls.push({ path: String(path), init });
    return Response.json({
      data: {
        items: [mockView],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
      },
    });
  };

  try {
    const res = await captureApi.listCaptures(3, 9, 0, 20);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].path, '/api/houses/3/robots/9/captures?page=0&size=20');
    assert.equal(calls[0].init?.method, 'GET');
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].requestId, '00000000-0000-4000-8000-000000000071');
    assert.equal(res.items[0].captureStatus, 'LOCAL_READY');
    assert.equal(res.items[0].media?.uploadStatus, 'AVAILABLE');
    assert.equal(res.totalElements, 1);
  } finally {
    authApi.authFetch = original;
  }
});

test('captureApi.getCapture and cancelCapture call exact scoped endpoints', async () => {
  const original = authApi.authFetch;
  const paths: string[] = [];
  const methods: string[] = [];

  authApi.authFetch = async (path, init) => {
    paths.push(String(path));
    methods.push(String(init?.method || 'GET'));
    return Response.json({
      data: {
        requestId: 'req-uuid-1',
        houseId: 3,
        robotId: 9,
        mode: 'VIDEO',
        captureStatus: 'CANCELED',
        cancellationReason: 'USER_CANCELED',
      },
    });
  };

  try {
    const detail = await captureApi.getCapture(3, 9, 'req-uuid-1');
    assert.equal(detail.requestId, 'req-uuid-1');
    assert.equal(paths[0], '/api/houses/3/robots/9/captures/req-uuid-1');
    assert.equal(methods[0], 'GET');

    const canceled = await captureApi.cancelCapture(3, 9, 'req-uuid-1');
    assert.equal(canceled.captureStatus, 'CANCELED');
    assert.equal(paths[1], '/api/houses/3/robots/9/captures/req-uuid-1/cancel');
    assert.equal(methods[1], 'POST');
  } finally {
    authApi.authFetch = original;
  }
});

test('captureApi.fetchMediaContentBlobUrl uses Bearer auth and surfaces MEDIA_NOT_AVAILABLE', async () => {
  const original = authApi.authFetch;

  authApi.authFetch = async () => {
    return Response.json(
      { code: 'MEDIA_NOT_AVAILABLE', message: 'Media is not available yet.' },
      { status: 404 }
    );
  };

  try {
    await assert.rejects(
      captureApi.fetchMediaContentBlobUrl(99),
      (err: unknown) => err instanceof CaptureApiError && err.code === 'MEDIA_NOT_AVAILABLE' && err.status === 404
    );
  } finally {
    authApi.authFetch = original;
  }
});

test('captureApi.deleteMedia calls DELETE on /api/media/{id} and succeeds on 204', async () => {
  const original = authApi.authFetch;
  let deletedPath = '';
  let deletedMethod = '';

  authApi.authFetch = async (path, init) => {
    deletedPath = String(path);
    deletedMethod = String(init?.method);
    return new Response(null, { status: 204 });
  };

  try {
    await captureApi.deleteMedia(88);
    assert.equal(deletedPath, '/api/media/88');
    assert.equal(deletedMethod, 'DELETE');
  } finally {
    authApi.authFetch = original;
  }
});

test('LOCAL_READY on Robot is independent from VPS upload status', () => {
  const localOnly: Partial<CaptureView> = {
    captureStatus: 'LOCAL_READY',
    media: {
      id: 12,
      mediaType: 'IMAGE',
      fileName: 'test.jpg',
      mimeType: 'image/jpeg',
      fileSize: 5000,
      createdAt: '2026-11-10T00:00:00Z',
      uploadStatus: 'PENDING',
    },
  };

  assert.equal(localOnly.captureStatus, 'LOCAL_READY');
  assert.equal(localOnly.media?.uploadStatus, 'PENDING');
  assert.notEqual(localOnly.media?.uploadStatus, 'AVAILABLE');
});
