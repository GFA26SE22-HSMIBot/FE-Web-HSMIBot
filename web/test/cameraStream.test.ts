import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMultipartBoundary, readMjpegFrames } from '../src/features/camera/utils/mjpeg';
import { robotApi, RobotCameraError, RobotCameraStatus } from '../src/services/robotApi';

test('parseMultipartBoundary extracts boundary correctly', () => {
  assert.equal(parseMultipartBoundary('multipart/x-mixed-replace; boundary=hsmibotframe'), 'hsmibotframe');
  assert.equal(parseMultipartBoundary('multipart/x-mixed-replace; boundary="custom-quoted-boundary"'), 'custom-quoted-boundary');
  assert.equal(parseMultipartBoundary('multipart/x-mixed-replace; boundary=\'single-quoted-boundary\''), 'single-quoted-boundary');
  assert.equal(parseMultipartBoundary('multipart/x-mixed-replace; BOUNDARY=UPPERCASE_FRAME'), 'UPPERCASE_FRAME');
  assert.equal(parseMultipartBoundary('multipart/x-mixed-replace; charset=utf-8; boundary=frame_123; foo=bar'), 'frame_123');
  assert.equal(parseMultipartBoundary('application/json'), null);
  assert.equal(parseMultipartBoundary(''), null);
  assert.equal(parseMultipartBoundary(null), null);
  assert.equal(parseMultipartBoundary(undefined), null);
});

test('readMjpegFrames parses single JPEG frame with Content-Length', async () => {
  const encoder = new TextEncoder();
  const fakeJpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0xFF, 0xD9]);
  const header = `--hsmibotframe\r\nContent-Type: image/jpeg\r\nContent-Length: ${fakeJpeg.length}\r\n\r\n`;
  const chunk = new Uint8Array(header.length + fakeJpeg.length + 2);
  chunk.set(encoder.encode(header), 0);
  chunk.set(fakeJpeg, header.length);
  chunk.set(encoder.encode('\r\n'), header.length + fakeJpeg.length);

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(chunk);
      controller.close();
    },
  });

  const frames: Uint8Array[] = [];
  await readMjpegFrames(stream, (jpeg) => frames.push(jpeg));

  assert.equal(frames.length, 1);
  assert.deepEqual(frames[0], fakeJpeg);
});

test('readMjpegFrames parses multiple frames arriving in a single chunk', async () => {
  const encoder = new TextEncoder();
  const jpeg1 = new Uint8Array([1, 2, 3, 4]);
  const jpeg2 = new Uint8Array([5, 6, 7, 8, 9]);

  const p1 = `--b\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg1.length}\r\n\r\n`;
  const p2 = `--b\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg2.length}\r\n\r\n`;

  const totalLength = p1.length + jpeg1.length + 2 + p2.length + jpeg2.length + 2;
  const chunk = new Uint8Array(totalLength);
  let offset = 0;

  chunk.set(encoder.encode(p1), offset); offset += p1.length;
  chunk.set(jpeg1, offset); offset += jpeg1.length;
  chunk.set(encoder.encode('\r\n'), offset); offset += 2;

  chunk.set(encoder.encode(p2), offset); offset += p2.length;
  chunk.set(jpeg2, offset); offset += jpeg2.length;
  chunk.set(encoder.encode('\r\n'), offset);

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(chunk);
      controller.close();
    },
  });

  const frames: Uint8Array[] = [];
  await readMjpegFrames(stream, (jpeg) => frames.push(jpeg));

  assert.equal(frames.length, 2);
  assert.deepEqual(frames[0], jpeg1);
  assert.deepEqual(frames[1], jpeg2);
});

test('readMjpegFrames handles frames split across network chunks', async () => {
  const encoder = new TextEncoder();
  const fakeJpeg = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]);
  const header = `--hsmibotframe\r\nContent-Length: ${fakeJpeg.length}\r\n\r\n`;
  const fullPayload = new Uint8Array(header.length + fakeJpeg.length + 2);
  fullPayload.set(encoder.encode(header), 0);
  fullPayload.set(fakeJpeg, header.length);
  fullPayload.set(encoder.encode('\r\n'), header.length + fakeJpeg.length);

  // Split into 3 small chunks
  const chunk1 = fullPayload.slice(0, 10);
  const chunk2 = fullPayload.slice(10, 22);
  const chunk3 = fullPayload.slice(22);

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(chunk1);
      controller.enqueue(chunk2);
      controller.enqueue(chunk3);
      controller.close();
    },
  });

  const frames: Uint8Array[] = [];
  await readMjpegFrames(stream, (jpeg) => frames.push(jpeg));

  assert.equal(frames.length, 1);
  assert.deepEqual(frames[0], fakeJpeg);
});

test('readMjpegFrames throws on invalid Content-Length or oversized headers', async () => {
  const encoder = new TextEncoder();
  const invalidHeader = `--b\r\nContent-Type: image/jpeg\r\nNoContentLengthHere\r\n\r\n`;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(invalidHeader));
      controller.close();
    },
  });

  await assert.rejects(
    async () => {
      await readMjpegFrames(stream, () => {});
    },
    /MJPEG part has no valid Content-Length/,
  );
});

test('RobotCameraError distinguishes retryable from non-retryable errors', () => {
  // 500/503 server error is retryable
  const err500 = new RobotCameraError('Internal Server Error', 500);
  assert.equal(err500.retryable, true);

  const err503 = new RobotCameraError('Camera service temporarily offline', 503, 'CAMERA_UNAVAILABLE');
  assert.equal(err503.retryable, true);

  // CAMERA_BUSY is non-retryable
  const busy = new RobotCameraError('Viewer limit reached', 503, 'CAMERA_BUSY');
  assert.equal(busy.retryable, false);

  // CAMERA_NOT_CONFIGURED is non-retryable
  const notConfigured = new RobotCameraError('Robot has no camera', 404, 'CAMERA_NOT_CONFIGURED');
  assert.equal(notConfigured.retryable, false);

  // 401/403 auth errors are non-retryable
  const err401 = new RobotCameraError('Unauthorized', 401, 'UNAUTHORIZED');
  assert.equal(err401.retryable, false);

  const err403 = new RobotCameraError('Forbidden', 403, 'HOUSE_POLICY_DENIED');
  assert.equal(err403.retryable, false);
});

test('connectRobotCameraStream and getRobotCameraStatus API contracts', async () => {
  // Verify method presence and typings
  assert.equal(typeof robotApi.openCameraStream, 'function');
  assert.equal(typeof robotApi.connectRobotCameraStream, 'function');
  assert.equal(typeof robotApi.getRobotCameraStatus, 'function');
});

test('CAMERA_DISABLED and CAMERA_UPSTREAM_UNAUTHORIZED are not retried', () => {
  assert.equal(new RobotCameraError('Live view off', 503, 'CAMERA_DISABLED').retryable, false);
  assert.equal(new RobotCameraError('Robot rejected the key', 502, 'CAMERA_UPSTREAM_UNAUTHORIZED').retryable, false);
  // A plain upstream timeout or outage still retries.
  assert.equal(new RobotCameraError('Camera timeout', 504, 'CAMERA_TIMEOUT').retryable, true);
});

test('getRobotCameraStatus never turns an error into an available camera', async () => {
  const authApi = (await import('../src/services/authApi')).authApi as { authFetch: unknown };
  const original = authApi.authFetch;
  const reply = (status: number, body: unknown) =>
    Promise.resolve({ ok: false, status, json: async () => body } as Response);
  try {
    for (const [status, code] of [[404, 'CAMERA_NOT_CONFIGURED'], [404, 'ROBOT_NOT_FOUND'],
      [403, 'HOUSE_POLICY_DENIED'], [503, 'CAMERA_DISABLED']] as [number, string][]) {
      authApi.authFetch = () => reply(status, { code, message: code });
      await assert.rejects(
        () => robotApi.getRobotCameraStatus(7),
        (err: unknown) => err instanceof RobotCameraError && err.status === status && err.code === code,
      );
    }
    // A real 200 is passed through unchanged, including an honest disconnected report.
    const disconnected: RobotCameraStatus = {
      robotId: 7, status: 'CAMERA_DISCONNECTED', cameraConnected: false, streamAvailable: false, lastFrameAgeMs: null,
    };
    authApi.authFetch = () => Promise.resolve({ ok: true, status: 200, json: async () => ({ data: disconnected }) } as Response);
    assert.deepEqual(await robotApi.getRobotCameraStatus(7), disconnected);
  } finally {
    authApi.authFetch = original;
  }
});

test('readMjpegFrames releases the stream reader when the consumer throws', async () => {
  const encoder = new TextEncoder();
  const jpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xD9]);
  const header = `--hsmibotframe\r\nContent-Length: ${jpeg.length}\r\n\r\n`;
  const chunk = new Uint8Array(header.length + jpeg.length + 2);
  chunk.set(encoder.encode(header), 0);
  chunk.set(jpeg, header.length);
  chunk.set(encoder.encode('\r\n'), header.length + jpeg.length);

  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(chunk); },
    cancel() { cancelled = true; },
  });

  await assert.rejects(() => readMjpegFrames(stream, () => { throw new Error('viewer stopped'); }), /viewer stopped/);
  assert.equal(cancelled, true);
});
