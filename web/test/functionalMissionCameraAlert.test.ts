import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi } from '../src/services/authApi.ts';
import { codeMessage, MISSION_ERROR_MESSAGES } from '../src/services/apiErrors.ts';
import { captureApi } from '../src/services/captureApi.ts';
import { faceGallerySyncApi } from '../src/services/faceGallerySyncApi.ts';
import { formatRobotPosition, robotPositionFreshness } from '../src/services/robotLocation.ts';
import { alertSeverityTone, incidentSeverity } from '../src/services/alertSeverity.ts';
import {
  formatBrowserAlertNotificationContent,
  sanitizeAlertMessageForDisplay,
  shouldHideAlertLocation,
} from '../src/services/alertNotifications.ts';
import {
  axisFromKey,
  calculateTeleopVelocity,
  clampToMax,
  effectiveAngularMax,
  effectiveLinearMax,
  teleopDisabledByLimit,
  teleopState,
} from '../src/features/camera/teleopControl.ts';
import {
  matchSpokenOptions,
  normalizeSpokenText,
  parseVoiceIntent,
} from '../src/features/ai/utils/voiceConversation.ts';
import { parseGasEstimate, unitLabel } from '../src/features/dashboard/liveEnvironment.ts';
import {
  ENROLLMENT_SLOT_COUNT,
  enrollmentErrorMeta,
  enrollmentSlotHints,
  VISITOR_PHOTO_COUNT,
  visitorSlotHints,
} from '../src/features/family/faceEnrollment.ts';
import { voiceControlStatus, teleopControlStatus } from '../src/services/controlStatus.ts';

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const m = new Map<string, string>(Object.entries(initial));
  return {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: k => { m.delete(k); },
    clear: () => { m.clear(); },
    key: i => Array.from(m.keys())[i] ?? null,
    get length() { return m.size; },
  };
}

const stripOrigin = (url: string) => url.replace(/^https?:\/\/[^/]+/, '');

async function withMockBrowser<T>(
  initialStorage: Record<string, string>,
  mockFetch: typeof fetch,
  fn: () => Promise<T>,
): Promise<T> {
  const g = globalThis as Record<string, unknown>;
  const prevStorage = g.localStorage;
  const prevFetch = g.fetch;
  const prevWindow = g.window;
  g.localStorage = memoryStorage(initialStorage);
  g.fetch = mockFetch;
  g.window = { dispatchEvent: () => true };
  if (initialStorage.hsmibot_access_token) {
    authApi.setAccessToken(initialStorage.hsmibot_access_token, 900);
  }
  try {
    return await fn();
  } finally {
    authApi.clearSession();
    g.localStorage = prevStorage;
    g.fetch = prevFetch;
    g.window = prevWindow;
  }
}

test('TC_3_5_16 | Author and Version Patrol Workflows | Map WORKFLOW_STATIC_CONFIG_INVALID and retired CAPTURE_MEDIA messages cleanly', () => {
  assert.match(codeMessage('WORKFLOW_ACTION_RETIRED') || '', /độc lập/);
  assert.match(codeMessage('WORKFLOW_STATIC_CONFIG_INVALID') || '', /0,20 m\/s/);
  assert.match(codeMessage('WORKFLOW_ENDPOINT_NOT_FOUND') || '', /bản đồ của nhà/);
});

test('TC_3_5_17 | Author and Version Patrol Workflows | Surface non-active workflow error copy honestly without fabricating readiness', () => {
  assert.match(codeMessage('WORKFLOW_NOT_ACTIVE') || '', /kích hoạt/);
  assert.match(codeMessage('WORKFLOW_ACTION_NOT_EXECUTABLE') || '', /hỗ trợ thực thi/);
});

test('TC_3_5_18 | Manage Recurring Patrol Schedules | Preserve distinct schedule/mission busy error descriptions cleanly', () => {
  assert.match(MISSION_ERROR_MESSAGES.ROBOT_BUSY, /đang bận/);
  assert.match(MISSION_ERROR_MESSAGES.CONFIG_SYNC_IN_PROGRESS, /đang cập nhật/);
});

test('TC_3_5_19 | Start, Monitor and Cancel Patrol Missions | Surface NAVIGATION_EXECUTION_TIMEOUT vs CANCELED_BY_BACKEND distinction', () => {
  assert.match(MISSION_ERROR_MESSAGES.NAVIGATION_EXECUTION_TIMEOUT, /hết thời gian|thời gian cho phép/);
  assert.match(MISSION_ERROR_MESSAGES.CANCELED_BY_BACKEND, /yêu cầu hủy/);
  assert.match(MISSION_ERROR_MESSAGES.MISSION_PAUSE_UNSUPPORTED, /tạm dừng/);
});

test('TC_3_5_20 | Start, Monitor and Cancel Patrol Missions | Reflect online MQTT vs stale DATABASE robot pose freshness cleanly', () => {
  const live = { online: true, source: 'MQTT', lastSeenAt: '2026-12-01T10:00:00Z', pose: { x: 1, y: 2, yaw: 0 } } as any;
  const cached = { online: false, source: 'DATABASE', lastSeenAt: '2026-12-01T09:00:00Z', pose: { x: 1, y: 2, yaw: 0 } } as any;
  assert.equal(robotPositionFreshness(live), 'CURRENT');
  assert.equal(robotPositionFreshness(cached), 'STALE');
  assert.equal(robotPositionFreshness({ pose: null } as any), 'UNKNOWN');
  assert.match(formatRobotPosition(live, true), /hiện tại/);
  assert.match(formatRobotPosition(cached, false), /outdated/);
});

test('TC_3_5_21 | Track Mission Execution History, Events and Steps | Surface localization and path-blocked robot failure codes in Vietnamese', () => {
  assert.match(MISSION_ERROR_MESSAGES.PATH_BLOCKED, /vật cản/);
  assert.match(MISSION_ERROR_MESSAGES.PATROL_ALL_BLOCKED, /bị chặn/);
  assert.match(MISSION_ERROR_MESSAGES.STUCK_NO_ESCAPE, /kẹt/);
});

test('TC_3_5_22 | Track Mission Execution History, Events and Steps | Surface unconfirmed command/execution uncertainty messages truthfully', () => {
  assert.match(MISSION_ERROR_MESSAGES.COMMAND_ACK_DELIVERY_UNCERTAIN, /chưa rõ/);
  assert.match(MISSION_ERROR_MESSAGES.GATEWAY_RESTART_EXECUTION_UNCERTAIN, /khởi động lại/);
});

test('TC_3_5_23 | Author and Version Patrol Workflows | Map SYNC and map mismatch error codes cleanly across views', () => {
  assert.match(MISSION_ERROR_MESSAGES.ROBOT_MAP_UNAVAILABLE, /chưa nạp bản đồ/);
  assert.match(MISSION_ERROR_MESSAGES.ROBOT_CONFIGURATION_NOT_APPLIED, /chưa áp dụng cấu hình/);
  assert.match(MISSION_ERROR_MESSAGES.NAVIGATION_DISABLED, /tắt/);
});

test('TC_3_6_18 | Camera Live Stream | Derive teleop READY vs OFFLINE vs BUSY state cleanly before rendering stream/drive panel', () => {
  assert.equal(teleopState({ online: false, robotId: 1, houseId: 1, phase: 'IDLE', blockedReason: null }), 'OFFLINE');
  assert.equal(teleopState({ online: true, robotId: 1, houseId: 1, phase: 'ERROR', blockedReason: null }), 'REJECTED');
  assert.equal(teleopState({ online: true, robotId: 1, houseId: 1, phase: 'IDLE', blockedReason: 'Running mission' }), 'BUSY');
  assert.equal(teleopState({ online: true, robotId: 1, houseId: 1, phase: 'ACTIVE', blockedReason: null }), 'MOVING');
  assert.equal(teleopState({ online: true, robotId: 1, houseId: 1, phase: 'IDLE', blockedReason: null }), 'READY');
});

test('TC_3_6_19 | Teleop & Manual Robot Control | Compute bounded teleop limits, handle zero ceiling disablement, and clamp speed', () => {
  assert.equal(effectiveLinearMax(null), 0.20);
  assert.equal(effectiveLinearMax({ maxLinearSpeed: 0, maxAngularSpeed: 0.4 }), 0);
  assert.equal(teleopDisabledByLimit({ maxLinearSpeed: 0, maxAngularSpeed: 0.4 }), true);
  assert.equal(effectiveAngularMax({ maxLinearSpeed: 0.2, maxAngularSpeed: 1.5 }), 0.80);
  assert.equal(clampToMax(0.45, 0.25, 0.05), 0.25);
});

test('TC_3_6_20 | Teleop & Manual Robot Control | Combine WASD and D-pad axes while canceling opposite directional keys cleanly', () => {
  assert.equal(axisFromKey('w'), 'key:forward');
  assert.equal(axisFromKey('ArrowDown'), 'key:back');
  assert.deepEqual(
    calculateTeleopVelocity(new Set(['key:forward', 'key:back', 'pad:left']), 0.15, 0.35),
    { linearX: 0, angularZ: 0.35 },
  );
  assert.equal(teleopControlStatus(true), 'TELEOP_ACTIVE');
  assert.equal(teleopControlStatus(false), 'READY_FOR_TELEOP');
});

test('TC_3_6_21 | Media Gallery & Robot Capture | Build filtered listCaptures query URL cleanly via captureApi', async () => {
  const seenUrls: string[] = [];
  await withMockBrowser({ hsmibot_access_token: 'jwt-cap' }, (async url => {
    seenUrls.push(String(url));
    return Response.json({ data: { items: [], page: 0, size: 12, totalElements: 0, totalPages: 0 } });
  }) as typeof fetch, async () => {
    await captureApi.listCaptures(3, 5, { page: 0, size: 12, mode: 'SNAPSHOT', status: 'AVAILABLE', search: '0071' });
    assert.ok(stripOrigin(seenUrls[0]).startsWith('/api/houses/3/robots/5/captures?'));
    assert.match(seenUrls[0], /mode=SNAPSHOT/);
    assert.match(seenUrls[0], /status=AVAILABLE/);
    assert.match(seenUrls[0], /search=0071/);
  });
});

test('TC_3_6_22 | Media Gallery & Robot Capture | Throw CaptureApiError preserving backend code on non-2xx capture response', async () => {
  await withMockBrowser({ hsmibot_access_token: 'jwt-cap2' }, (async () =>
    Response.json({ code: 'CAPTURE_REQUEST_CONFLICT', message: 'Conflict' }, { status: 409 })) as typeof fetch,
  async () => {
    await assert.rejects(
      () => captureApi.listCaptures(3, 5),
      (err: any) => err?.code === 'CAPTURE_REQUEST_CONFLICT' && err?.status === 409,
    );
  });
});

test('TC_3_6_23 | Voice Commands & AI Assistant | Normalize Vietnamese diacritics and match spoken room options accurately', () => {
  assert.equal(normalizeSpokenText('Phòng Ngủ Số 1!'), 'phong ngu so 1');
  const matched = matchSpokenOptions('Kiểm tra Phòng ngủ 2 ngay', [
    { id: 'ENDPOINT:1', label: 'Phòng ngủ 1', type: 'ENDPOINT' },
    { id: 'ENDPOINT:2', label: 'Phòng ngủ 2', type: 'ENDPOINT' },
  ]);
  assert.deepEqual(matched.map(m => m.id), ['ENDPOINT:2']);
});

test('TC_3_6_24 | Voice Commands & AI Assistant | Parse Vietnamese yes/no voice confirmation phrases reliably', () => {
  assert.equal(parseVoiceIntent('Xác nhận đi luôn'), 'yes');
  assert.equal(parseVoiceIntent('Không giữ nguyên nhiệm vụ'), 'no');
  assert.equal(parseVoiceIntent('Tuần tra phòng khách'), 'unknown');
});

test('TC_3_6_25 | Voice Commands & AI Assistant | Map voice command stages accurately to shared ControlStatus', () => {
  assert.equal(voiceControlStatus({ status: 'NEEDS_CLARIFICATION', stage: 'NEEDS_CLARIFICATION', executionState: 'NOT_DISPATCHED' }), 'NEEDS_CLARIFICATION');
  assert.equal(voiceControlStatus({ status: 'READY_FOR_LOCALIZATION', stage: 'LOCALIZING', executionState: 'NOT_DISPATCHED' }), 'LOCALIZING');
  assert.equal(voiceControlStatus({ status: 'ACCEPTED', stage: 'EXECUTING', executionState: 'RUNNING' }), 'EXECUTING');
});

test('TC_3_7_15 | Enroll and Manage Household Member Face Profiles | Enforce 5-slot member vs 3-slot visitor hints and map enrollment errors', () => {
  assert.equal(ENROLLMENT_SLOT_COUNT, 5);
  assert.equal(VISITOR_PHOTO_COUNT, 3);
  assert.equal(enrollmentSlotHints(true).length, 5);
  assert.equal(visitorSlotHints(false).length, 3);
  const meta = enrollmentErrorMeta('Ảnh 1: quay thẳng camera', 'FACE_NOT_FRONTAL');
  assert.equal(meta.code, 'FACE_NOT_FRONTAL');
  assert.ok(meta.tip && meta.tip.length > 0);
});

test('TC_3_7_16 | Manage Authorized Visitors and Sync Face Gallery to Pi | Fetch and validate SHA-256 Pi gallery sync status contract', async () => {
  const sha = 'a'.repeat(64);
  const mfp = 'b'.repeat(64);
  await withMockBrowser({ hsmibot_access_token: 'jwt-sync' }, (async () =>
    Response.json({
      data: [{
        robotId: 2,
        houseId: 10,
        state: 'SYNCED',
        desiredVersion: sha,
        appliedVersion: sha,
        imageCount: 5,
        modelFingerprint: mfp,
        errorCode: null,
        lastReportedAt: '2026-12-01T00:00:00Z',
      }],
    })) as typeof fetch, async () => {
    const rows = await faceGallerySyncApi.status(10);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].state, 'SYNCED');
  });
});

test('TC_3_7_17 | Manage Authorized Visitors and Sync Face Gallery to Pi | Reject malformed gallery sync payload lacking valid SYNCED modelFingerprint', async () => {
  await withMockBrowser({ hsmibot_access_token: 'jwt-sync2' }, (async () =>
    Response.json({
      data: [{
        robotId: 2,
        houseId: 10,
        state: 'SYNCED',
        desiredVersion: 'a'.repeat(64),
        appliedVersion: 'a'.repeat(64),
        imageCount: 1,
        modelFingerprint: null,
        errorCode: null,
        lastReportedAt: null,
      }],
    })) as typeof fetch, async () => {
    await assert.rejects(() => faceGallerySyncApi.status(10), /Invalid gallery sync response/);
  });
});

test('TC_3_7_18 | Detect and Identify Faces Live in Video Streams | Sanitize ambiguous stranger location phrases cleanly from browser alerts', () => {
  const payload = {
    alertType: 'UNKNOWN_PERSON',
    title: 'Phát hiện người lạ',
    message: 'Khu vực robot ghi nhận: chưa xác định. Vui lòng kiểm tra camera.',
  };
  assert.equal(sanitizeAlertMessageForDisplay(payload), 'Vui lòng kiểm tra camera.');
  assert.equal(shouldHideAlertLocation(payload), true);
});

test('TC_3_7_19 | Detect and Identify Faces Live in Video Streams | Show real zone name in stranger alert without hiding valid locations', () => {
  const payload = {
    alertType: 'UNKNOWN_PERSON',
    title: 'Stranger',
    zoneNameSnapshot: 'Phòng khách',
    message: 'Detected stranger near sofa.',
  };
  assert.equal(shouldHideAlertLocation(payload), false);
  const formatted = formatBrowserAlertNotificationContent(payload, true);
  assert.equal(formatted.body, 'Detected stranger near sofa.\nPhòng khách');
});

test('TC_3_7_20 | Monitor Environment Sensors and Configure Thresholds | Parse valid CALIBRATED/READY gas PPM estimates while rejecting corrupted values', () => {
  const valid = parseGasEstimate({ gas: 'LPG', calibrationStatus: 'CALIBRATED', measurementStatus: 'READY', ppm: 12.4, rsOhm: 8500 });
  assert.ok(valid && valid.ppm === 12.4);
  const bad = parseGasEstimate({ gas: 'LPG', calibrationStatus: 'WARMING_UP', measurementStatus: 'UNAVAILABLE', ppm: 10 });
  assert.equal(bad, null);
});

test('TC_3_7_21 | Monitor Environment Sensors and Configure Thresholds | Render explicit units without guessing ADC counts into synthetic percentages', () => {
  assert.equal(unitLabel('ADC_COUNT', true), 'Chỉ số đo');
  assert.equal(unitLabel('ADC_COUNT', false), 'Reading');
  assert.equal(unitLabel('CELSIUS', true), '°C');
  assert.equal(unitLabel('PPM', true), 'ppm');
});

test('TC_3_7_22 | Detect Fire and Smoke Real-Time in Camera Streams | Classify CRITICAL and HIGH fire/smoke backend severities to matching UI tones', () => {
  assert.equal(alertSeverityTone('CRITICAL'), 'critical');
  assert.equal(alertSeverityTone('HIGH'), 'warning');
  assert.equal(alertSeverityTone('UNKNOWN_CODE'), 'info');
  assert.equal(incidentSeverity('DANGER'), 'danger');
  assert.equal(incidentSeverity('INFO'), 'info');
});

test('TC_3_7_23 | Review Alerts, Evidence and Notification History | Fallback notification title cleanly when urgent alert omits explicit title', () => {
  const contentVi = formatBrowserAlertNotificationContent({ message: 'Khói tăng cao' }, true);
  const contentEn = formatBrowserAlertNotificationContent({ message: 'Smoke elevated' }, false);
  assert.equal(contentVi.title, 'Cảnh báo khẩn cấp từ Robot HSMIBot');
  assert.equal(contentEn.title, 'Urgent Robot Alert');
});

test('TC_3_7_24 | Review Alerts, Evidence and Notification History | Preserve urgent message body while cleaning ambiguous alert whitespace and punctuation', () => {
  const cleaned = sanitizeAlertMessageForDisplay({
    alertType: 'UNKNOWN_PERSON',
    title: 'Stranger detected',
    message: 'Area: unknown. Check hallway feed immediately.',
  });
  assert.equal(cleaned, 'Check hallway feed immediately.');
  assert.equal(authApi.getAccessToken !== undefined, true);
});
