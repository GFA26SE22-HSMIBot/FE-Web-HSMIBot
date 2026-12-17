import { describeError } from '../../services/apiErrors';

const MISSION_TYPE_LABELS: Record<string, { vi: string; en: string }> = {
  PATROL: { vi: 'Tuần tra', en: 'Patrol' },
  NAVIGATION: { vi: 'Di chuyển', en: 'Navigation' },
  INSPECTION: { vi: 'Kiểm tra', en: 'Inspection' },
  SECURITY_FIRE_PATROL: { vi: 'An ninh & PCCC', en: 'Security & Fire' },
  DIRECT_GOAL: { vi: 'Điều hướng trực tiếp', en: 'Direct navigation' },
  SYSTEM_DIRECT_GOAL: { vi: 'Điều hướng trực tiếp', en: 'Direct navigation' },
  VOICE_COMMAND: { vi: 'Lệnh giọng nói', en: 'Voice command' },
  SYSTEM_VOICE_COMMAND: { vi: 'Lệnh giọng nói', en: 'Voice command' },
  VOICE_TTS: { vi: 'Phát thông báo loa', en: 'Voice announcement' },
  SYSTEM_VOICE_TTS: { vi: 'Phát thông báo loa', en: 'Voice announcement' },
  EMERGENCY: { vi: 'Khẩn cấp', en: 'Emergency' },
};

const TRIGGER_TYPE_LABELS: Record<string, { vi: string; en: string }> = {
  MANUAL: { vi: 'Thủ công', en: 'Manual' },
  SCHEDULE: { vi: 'Lịch trình', en: 'Scheduled' },
  SCHEDULED: { vi: 'Lịch trình', en: 'Scheduled' },
  ALERT: { vi: 'Cảnh báo', en: 'Alert' },
  VOICE_COMMAND: { vi: 'Lệnh giọng nói', en: 'Voice command' },
  VOICE_TTS: { vi: 'Phát loa giọng nói', en: 'Voice announcement' },
  VOICE: { vi: 'Giọng nói', en: 'Voice' },
  DIRECT_GOAL: { vi: 'Điều hướng trực tiếp', en: 'Direct navigation' },
  QUICK_NAV: { vi: 'Đi nhanh', en: 'Quick trip' },
  EVENT: { vi: 'Sự kiện', en: 'Event' },
  API: { vi: 'Hệ thống', en: 'System' },
  SYSTEM: { vi: 'Hệ thống', en: 'System' },
  EMERGENCY: { vi: 'Khẩn cấp', en: 'Emergency' },
};

const ACTION_LABELS: Record<string, { vi: string; en: string }> = {
  MOVE_TO_POINT: { vi: 'Đi đến điểm', en: 'Move to destination' },
  PATROL_ZONE: { vi: 'Tuần tra khu vực', en: 'Patrol area' },
  DOCK: { vi: 'Về trạm sạc / Điểm đỗ', en: 'Return to dock' },
  RETURN_TO_DOCK: { vi: 'Về trạm sạc / Điểm đỗ', en: 'Return to dock' },
  READ_ENVIRONMENT: { vi: 'Đọc cảm biến môi trường', en: 'Check environment sensors' },
  ANALYZE_VISION: { vi: 'Phân tích hình ảnh', en: 'Check camera view' },
  PERSON_DETECTION: { vi: 'Nhận diện người', en: 'Detect person' },
  CHECK_IF: { vi: 'Kiểm tra điều kiện', en: 'Check condition' },
  WAIT: { vi: 'Chờ theo thời gian', en: 'Wait' },
  CAPTURE_MEDIA: { vi: 'Chụp ảnh', en: 'Take photo' },
  PLAY_AUDIO: { vi: 'Phát thông báo qua loa', en: 'Play speaker message' },
  PUSH_ALERT: { vi: 'Gửi cảnh báo sự cố', en: 'Send safety alert' },
  LOG_EVENT: { vi: 'Ghi nhận sự kiện', en: 'Record event' },
};

const EVENT_TYPE_LABELS: Record<string, { vi: string; en: string }> = {
  MEDIA_CAPTURED: { vi: 'Ảnh đã chụp', en: 'Photo captured' },
  OPERATOR_NOTE: { vi: 'Ghi chú người dùng', en: 'User note' },
  ALL_ZONES_COMPLETE: { vi: 'Hoàn tất tuần tra', en: 'Patrol completed' },
  FIRE_OR_INTRUDER: { vi: 'Cảnh báo cháy / đột nhập', en: 'Fire or intruder alert' },
  PATROL_CHECKPOINT_DONE: { vi: 'Hoàn tất kiểm tra điểm', en: 'Checkpoint completed' },
  PATROL_CHECKPOINT_PASSED: { vi: 'Đã đi qua điểm kiểm tra', en: 'Checkpoint passed' },
  PATROL_COMPLETED: { vi: 'Hoàn tất tuần tra', en: 'Patrol completed' },
  PERSON_DETECTED: { vi: 'Phát hiện người', en: 'Person detected' },
  PERSON_EVIDENCE_CAPTURED: { vi: 'Đã lưu ảnh phát hiện người', en: 'Person photo captured' },
  UNKNOWN_PERSON: { vi: 'Phát hiện người lạ', en: 'Stranger detected' },
  SMOKE_DETECTED: { vi: 'Phát hiện khói', en: 'Smoke detected' },
  GAS_DETECTED: { vi: 'Phát hiện khí gas', en: 'Gas detected' },
  OBSTACLE_DETECTED: { vi: 'Phát hiện vật cản', en: 'Obstacle detected' },
  ANOMALY_DETECTED: { vi: 'Phát hiện bất thường', en: 'Anomaly detected' },
  FIRE_SUSPECTED: { vi: 'Nghi ngờ có cháy', en: 'Possible fire detected' },
};

const SEVERITY_LABELS: Record<string, { vi: string; en: string }> = {
  CRITICAL: { vi: 'Nghiêm trọng', en: 'Critical' },
  HIGH: { vi: 'Cao', en: 'High' },
  ERROR: { vi: 'Lỗi', en: 'Error' },
  WARNING: { vi: 'Cảnh báo', en: 'Warning' },
  WARN: { vi: 'Cảnh báo', en: 'Warning' },
  MEDIUM: { vi: 'Trung bình', en: 'Medium' },
  LOW: { vi: 'Thấp', en: 'Low' },
  INFO: { vi: 'Thông tin', en: 'Info' },
};

const SOURCE_LABELS: Record<string, { vi: string; en: string }> = {
  ROBOT: { vi: 'Robot', en: 'Robot' },
  BACKEND: { vi: 'Hệ thống', en: 'System' },
  SYSTEM: { vi: 'Hệ thống', en: 'System' },
  EXECUTOR: { vi: 'Hệ thống', en: 'System' },
  USER: { vi: 'Người dùng', en: 'User' },
  OPERATOR: { vi: 'Người dùng', en: 'User' },
  SCHEDULE: { vi: 'Lịch trình', en: 'Schedule' },
};

const MEDIA_STATUS_LABELS: Record<string, { vi: string; en: string }> = {
  AVAILABLE: { vi: 'Sẵn sàng', en: 'Ready' },
  LOCAL_READY: { vi: 'Đã lưu trên Robot', en: 'Saved on robot' },
  PENDING: { vi: 'Đang tải lên', en: 'Uploading' },
  UPLOADING: { vi: 'Đang tải lên', en: 'Uploading' },
  FAILED: { vi: 'Tải lên lỗi', en: 'Upload failed' },
  IMAGE: { vi: 'Ảnh', en: 'Photo' },
  SNAPSHOT: { vi: 'Ảnh chụp', en: 'Photo' },
};

const RECOGNITION_STATUS_LABELS: Record<string, { vi: string; en: string }> = {
  KNOWN: { vi: 'Đã nhận diện thành viên', en: 'Household member recognized' },
  UNKNOWN: { vi: 'Người lạ', en: 'Stranger' },
  UNVERIFIED: { vi: 'Chưa xác minh', en: 'Unverified' },
  NONE: { vi: 'Không có', en: 'None' },
};

const RECOGNITION_REASON_LABELS: Record<string, { vi: string; en: string }> = {
  AI_NOT_CONFIGURED: {
    vi: 'Hệ thống nhận diện khuôn mặt chưa được bật.',
    en: 'Face recognition is not enabled yet.',
  },
  NO_FACE_DETECTED: {
    vi: 'Không thấy rõ khuôn mặt trong ảnh.',
    en: 'No clear face was seen in the photo.',
  },
  NO_FACE: {
    vi: 'Không thấy rõ khuôn mặt trong ảnh.',
    en: 'No clear face was seen in the photo.',
  },
  LOW_SIMILARITY: {
    vi: 'Khuôn mặt không khớp với thành viên đã lưu.',
    en: 'Face did not match any saved household member.',
  },
  MULTIPLE_FACES: {
    vi: 'Có nhiều khuôn mặt trong khung hình.',
    en: 'Multiple faces appeared in the frame.',
  },
  AMBIGUOUS: {
    vi: 'Chưa đủ rõ để xác định chắc chắn.',
    en: 'Not clear enough to confirm identity.',
  },
  MATCHED: {
    vi: 'Đã khớp với thành viên trong gia đình.',
    en: 'Matched a household member.',
  },
  EVIDENCE_UNREADABLE: {
    vi: 'Không đọc được ảnh đã chụp để kiểm tra.',
    en: 'Could not read the captured photo.',
  },
  AI_UNAVAILABLE: {
    vi: 'Dịch vụ nhận diện tạm thời không phản hồi.',
    en: 'Recognition service is temporarily unavailable.',
  },
};

const JOURNAL_KIND_LABELS: Record<string, { vi: string; en: string }> = {
  MISSION_CREATED: { vi: 'Tạo nhiệm vụ', en: 'Mission created' },
  MISSION_STARTED: { vi: 'Bắt đầu nhiệm vụ', en: 'Mission started' },
  MISSION_COMPLETED: { vi: 'Hoàn thành nhiệm vụ', en: 'Mission completed' },
  MISSION_FAILED: { vi: 'Nhiệm vụ thất bại', en: 'Mission failed' },
  MISSION_CANCELLED: { vi: 'Đã hủy nhiệm vụ', en: 'Mission cancelled' },
  STEP_PENDING: { vi: 'Bước đang chờ thực hiện', en: 'Step pending' },
  STEP_QUEUED: { vi: 'Đã xếp hàng thực hiện bước', en: 'Step queued' },
  STEP_DISPATCHING: { vi: 'Đang gửi bước tới Robot', en: 'Sending step to robot' },
  STEP_DISPATCHED: { vi: 'Đã gửi bước tới Robot', en: 'Step sent to robot' },
  STEP_STARTED: { vi: 'Bắt đầu thực hiện bước', en: 'Step started' },
  STEP_RUNNING: { vi: 'Robot đang thực hiện bước', en: 'Robot running step' },
  STEP_COMPLETED: { vi: 'Hoàn thành bước', en: 'Step completed' },
  STEP_SUCCEEDED: { vi: 'Hoàn thành bước', en: 'Step completed' },
  STEP_FAILED: { vi: 'Bước thực hiện thất bại', en: 'Step failed' },
  STEP_SKIPPED: { vi: 'Đã bỏ qua bước', en: 'Step skipped' },
  STEP_CANCELLED: { vi: 'Đã hủy bước', en: 'Step cancelled' },
  COMMAND_ACK: { vi: 'Robot đã xác nhận nhận lệnh', en: 'Robot acknowledged command' },
  STEP_RESULT: { vi: 'Kết quả thực hiện từ Robot', en: 'Result from robot' },
  MQTT_DISPATCH_PENDING: { vi: 'Đang chuẩn bị gửi lệnh tới Robot', en: 'Preparing command for robot' },
  MQTT_DISPATCH_DISPATCHING: { vi: 'Đang gửi lệnh tới Robot', en: 'Sending command to robot' },
  MQTT_DISPATCH_SENT: { vi: 'Đã gửi lệnh tới Robot', en: 'Command sent to robot' },
  MQTT_DISPATCH_DISPATCHED: { vi: 'Đã gửi lệnh tới Robot', en: 'Command sent to robot' },
  MQTT_DISPATCH_ACKNOWLEDGED: { vi: 'Robot đã xác nhận nhận lệnh', en: 'Robot acknowledged command' },
  MQTT_DISPATCH_ACKED: { vi: 'Robot đã xác nhận nhận lệnh', en: 'Robot acknowledged command' },
  MQTT_DISPATCH_COMPLETED: { vi: 'Robot đã hoàn tất lệnh', en: 'Robot completed command' },
  MQTT_DISPATCH_FAILED: { vi: 'Không gửi được lệnh tới Robot', en: 'Command delivery failed' },
  MQTT_DISPATCH_TIMED_OUT: { vi: 'Robot không phản hồi lệnh kịp thời', en: 'Command timed out' },
  MQTT_DISPATCH_EXPIRED: { vi: 'Lệnh gửi tới Robot đã hết hạn', en: 'Command expired' },
};

const SKIPPED_OUTPUT_KEYS = new Set([
  'action',
  'schema_version',
  'schemaversion',
  'command_id',
  'commandid',
  'dispatch_id',
  'dispatchid',
  'step_id',
  'stepid',
  'mission_id',
  'missionid',
  'run_id',
  'runid',
  'frame_id',
  'frameid',
  'robot_id',
  'robotid',
  'x',
  'y',
  'yaw',
  'pose',
  'origin_x',
  'originx',
  'origin_y',
  'originy',
  'boundary_margin_m',
  'boundarymarginm',
  'file_path',
  'filepath',
  'object_key',
  'objectkey',
  'storage_key',
  'storagekey',
  'mime_type',
  'mimetype',
  'ok',
  'success',
]);

const OUTPUT_KEY_LABELS: Record<string, { vi: string; en: string }> = {
  endpoint_name: { vi: 'Điểm đến', en: 'Destination' },
  endpointname: { vi: 'Điểm đến', en: 'Destination' },
  endpoint_key: { vi: 'Điểm đến', en: 'Destination' },
  endpointkey: { vi: 'Điểm đến', en: 'Destination' },
  dock_endpoint_name: { vi: 'Trạm sạc / Điểm đỗ', en: 'Dock' },
  dockendpointname: { vi: 'Trạm sạc / Điểm đỗ', en: 'Dock' },
  dock_endpoint_key: { vi: 'Trạm sạc / Điểm đỗ', en: 'Dock' },
  dockendpointkey: { vi: 'Trạm sạc / Điểm đỗ', en: 'Dock' },
  zone_name: { vi: 'Khu vực', en: 'Area' },
  zonename: { vi: 'Khu vực', en: 'Area' },
  zone_key: { vi: 'Khu vực', en: 'Area' },
  zonekey: { vi: 'Khu vực', en: 'Area' },
  duration_seconds: { vi: 'Thời lượng', en: 'Duration' },
  durationseconds: { vi: 'Thời lượng', en: 'Duration' },
  dwell_seconds: { vi: 'Thời gian dừng kiểm tra', en: 'Check duration' },
  dwellseconds: { vi: 'Thời gian dừng kiểm tra', en: 'Check duration' },
  return_to_start: { vi: 'Quay lại điểm đầu', en: 'Return to start' },
  returntostart: { vi: 'Quay lại điểm đầu', en: 'Return to start' },
  person_detected: { vi: 'Phát hiện người', en: 'Person detected' },
  persondetected: { vi: 'Phát hiện người', en: 'Person detected' },
  unknown_person: { vi: 'Phát hiện người lạ', en: 'Stranger detected' },
  unknownperson: { vi: 'Phát hiện người lạ', en: 'Stranger detected' },
  recognition_status: { vi: 'Nhận diện khuôn mặt', en: 'Face recognition' },
  recognitionstatus: { vi: 'Nhận diện khuôn mặt', en: 'Face recognition' },
  stops: { vi: 'Các điểm đã đi qua', en: 'Visited points' },
  visited_stops: { vi: 'Các điểm đã đi qua', en: 'Visited points' },
  visitedstops: { vi: 'Các điểm đã đi qua', en: 'Visited points' },
  points: { vi: 'Các điểm đã đi qua', en: 'Visited points' },
  stops_completed: { vi: 'Điểm đã hoàn thành', en: 'Stops completed' },
  reached_count: { vi: 'Điểm đã hoàn thành', en: 'Stops completed' },
  stops_total: { vi: 'Tổng số điểm', en: 'Total stops' },
  total_stops: { vi: 'Tổng số điểm', en: 'Total stops' },
  reached: { vi: 'Đã tới nơi', en: 'Arrived' },
  count: { vi: 'Số lượng', en: 'Count' },
  detected: { vi: 'Phát hiện', en: 'Detected' },
  temperature: { vi: 'Nhiệt độ', en: 'Temperature' },
  humidity: { vi: 'Độ ẩm', en: 'Humidity' },
  smoke: { vi: 'Khói', en: 'Smoke' },
  air_quality: { vi: 'Chất lượng không khí', en: 'Air quality' },
  air_quality_raw: { vi: 'Chất lượng không khí', en: 'Air quality' },
  content: { vi: 'Nội dung phát', en: 'Message' },
  text: { vi: 'Nội dung phát', en: 'Message' },
  message: { vi: 'Thông báo', en: 'Message' },
  reason: { vi: 'Lý do', en: 'Reason' },
  status: { vi: 'Trạng thái', en: 'Status' },
  result: { vi: 'Kết quả', en: 'Result' },
  mode: { vi: 'Chế độ', en: 'Mode' },
  branch: { vi: 'Nhánh thực hiện', en: 'Branch taken' },
  condition_met: { vi: 'Điều kiện đạt', en: 'Condition met' },
  conditionmet: { vi: 'Điều kiện đạt', en: 'Condition met' },
};

const ENUM_VALUE_LABELS: Record<string, { vi: string; en: string }> = {
  COMPLETED: { vi: 'Hoàn thành', en: 'Completed' },
  SUCCEEDED: { vi: 'Hoàn thành', en: 'Completed' },
  SUCCESS: { vi: 'Hoàn thành', en: 'Completed' },
  REACHED: { vi: 'Đã tới', en: 'Reached' },
  ARRIVED: { vi: 'Đã tới', en: 'Arrived' },
  FAILED: { vi: 'Thất bại', en: 'Failed' },
  SKIPPED: { vi: 'Bỏ qua', en: 'Skipped' },
  CANCELLED: { vi: 'Đã hủy', en: 'Cancelled' },
  PENDING: { vi: 'Đang chờ', en: 'Pending' },
  RUNNING: { vi: 'Đang chạy', en: 'Running' },
  KNOWN: { vi: 'Đã nhận diện thành viên', en: 'Household member' },
  UNKNOWN: { vi: 'Người lạ', en: 'Stranger' },
  UNVERIFIED: { vi: 'Chưa xác minh', en: 'Unverified' },
  TTS: { vi: 'Phát giọng nói qua loa', en: 'Speaker announcement' },
  SNAPSHOT: { vi: 'Chụp ảnh', en: 'Photo' },
  PERSON_DETECTION: { vi: 'Phát hiện người', en: 'Person detection' },
  FACE_DETECTION: { vi: 'Phát hiện khuôn mặt', en: 'Face detection' },
  FACE_RECOGNITION: { vi: 'Nhận diện khuôn mặt', en: 'Face recognition' },
  MOTION: { vi: 'Phát hiện chuyển động', en: 'Motion detection' },
  PASSED: { vi: 'Đạt', en: 'Passed' },
  TRUE: { vi: 'Có', en: 'Yes' },
  FALSE: { vi: 'Không', en: 'No' },
};

function humanizeCodeWords(raw: string): string {
  return raw
    .trim()
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/^\w/, (ch) => ch.toUpperCase());
}

function formatDurationSeconds(seconds: number, vi: boolean): string {
  const total = Math.round(seconds);
  if (total < 60) {
    return vi ? `${total} giây` : `${total}s`;
  }
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (vi) {
    return secs > 0 ? `${mins} phút ${secs} giây` : `${mins} phút`;
  }
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

function extractPlaceName(item: Record<string, unknown>): string | null {
  for (const key of [
    'endpointName',
    'endpoint_name',
    'zoneName',
    'zone_name',
    'dockEndpointName',
    'dock_endpoint_name',
    'name',
    'label',
    'title',
    'endpointKey',
    'endpoint_key',
    'zoneKey',
    'zone_key',
    'dockEndpointKey',
    'dock_endpoint_key',
  ]) {
    const val = item[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return null;
}

function formatStopsArray(items: unknown[], vi: boolean): string | null {
  const labels: string[] = [];
  let hasMixedStatus = false;
  let firstStatus: string | null = null;

  for (const entry of items) {
    if (typeof entry === 'string') {
      const trimmed = entry.trim();
      if (trimmed) labels.push(trimmed);
      continue;
    }
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const obj = entry as Record<string, unknown>;
      const place = extractPlaceName(obj);
      const rawStatus = typeof obj.status === 'string' ? obj.status.trim().toUpperCase() : '';
      if (rawStatus) {
        if (firstStatus === null) firstStatus = rawStatus;
        else if (firstStatus !== rawStatus) hasMixedStatus = true;
      }
      if (place) {
        const statusText = rawStatus ? formatScalarValue(rawStatus, 'status', vi) : '';
        labels.push(
          rawStatus && (hasMixedStatus || (rawStatus !== 'REACHED' && rawStatus !== 'COMPLETED' && rawStatus !== 'SUCCEEDED'))
            ? `${place} (${statusText})`
            : place,
        );
      }
    }
  }

  if (labels.length > 0) {
    return labels.join(' → ');
  }
  return items.length > 0 ? (vi ? `${items.length} điểm` : `${items.length} stops`) : null;
}

function formatScalarValue(value: unknown, keyLower: string, vi: boolean): string {
  if (typeof value === 'boolean') {
    return vi ? (value ? 'Có' : 'Không') : (value ? 'Yes' : 'No');
  }
  if (typeof value === 'number') {
    if (keyLower === 'duration_seconds' || keyLower === 'durationseconds' || keyLower === 'dwell_seconds' || keyLower === 'dwellseconds') {
      return formatDurationSeconds(value, vi);
    }
    if (keyLower === 'temperature') return `${value}°C`;
    if (keyLower === 'humidity') return `${value}%`;
    return String(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '—';
    const upper = trimmed.toUpperCase();
    if (keyLower === 'action' && ACTION_LABELS[upper]) {
      return ACTION_LABELS[upper][vi ? 'vi' : 'en'];
    }
    if (ENUM_VALUE_LABELS[upper]) {
      return ENUM_VALUE_LABELS[upper][vi ? 'vi' : 'en'];
    }
    if (ACTION_LABELS[upper]) {
      return ACTION_LABELS[upper][vi ? 'vi' : 'en'];
    }
    if (RECOGNITION_REASON_LABELS[upper]) {
      return RECOGNITION_REASON_LABELS[upper][vi ? 'vi' : 'en'];
    }
    if (keyLower === 'reason' || /^[A-Z][A-Z0-9_]{1,79}(?::\s*.*)?$/s.test(trimmed)) {
      const described = describeError(trimmed, vi);
      if (described && described.message !== trimmed) {
        return described.message;
      }
    }
    if (/^[A-Z0-9_]{3,}$/.test(trimmed)) {
      return humanizeCodeWords(trimmed);
    }
    return trimmed;
  }
  return String(value ?? '—');
}

function formatObjectSummary(obj: Record<string, unknown>, vi: boolean): string | null {
  const place = extractPlaceName(obj);
  if (place) {
    const status = typeof obj.status === 'string' ? formatScalarValue(obj.status, 'status', vi) : null;
    return status ? `${place} (${status})` : place;
  }
  if (typeof obj.message === 'string' && obj.message.trim()) {
    return formatScalarValue(obj.message, 'message', vi);
  }
  if (typeof obj.status === 'string' && obj.status.trim()) {
    return formatScalarValue(obj.status, 'status', vi);
  }
  if (typeof obj.count === 'number') {
    return String(obj.count);
  }
  return null;
}

export function formatMissionType(type: string | null | undefined, vi: boolean): string {
  const trimmed = (type || '').trim();
  if (!trimmed) return vi ? 'Tuần tra' : 'Patrol';
  const upper = trimmed.toUpperCase();
  if (MISSION_TYPE_LABELS[upper]) {
    return MISSION_TYPE_LABELS[upper][vi ? 'vi' : 'en'];
  }
  return /^[A-Z0-9_]+$/.test(upper) ? humanizeCodeWords(upper) : trimmed;
}

export function formatTriggerType(triggerType: string | null | undefined, vi: boolean): string {
  const trimmed = (triggerType || '').trim();
  if (!trimmed) return vi ? 'Thủ công' : 'Manual';
  const upper = trimmed.toUpperCase();
  if (TRIGGER_TYPE_LABELS[upper]) {
    return TRIGGER_TYPE_LABELS[upper][vi ? 'vi' : 'en'];
  }
  return /^[A-Z0-9_]+$/.test(upper) ? humanizeCodeWords(upper) : trimmed;
}

export function formatMissionAction(action: string | null | undefined, vi: boolean): string {
  const trimmed = (action || '').trim();
  if (!trimmed) return vi ? 'Thực hiện bước' : 'Run step';
  const upper = trimmed.toUpperCase();
  if (ACTION_LABELS[upper]) {
    return ACTION_LABELS[upper][vi ? 'vi' : 'en'];
  }
  return /^[A-Z0-9_]+$/.test(upper) ? humanizeCodeWords(upper) : trimmed;
}

export function formatEventType(value: string | null | undefined, vi: boolean): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return vi ? 'Sự kiện hệ thống' : 'System event';
  const upper = trimmed.toUpperCase();
  if (EVENT_TYPE_LABELS[upper]) {
    return EVENT_TYPE_LABELS[upper][vi ? 'vi' : 'en'];
  }
  return /^[A-Z0-9_]+$/.test(upper) ? humanizeCodeWords(upper) : trimmed;
}

export function formatSeverity(value: string | null | undefined, vi: boolean): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (SEVERITY_LABELS[upper]) {
    return SEVERITY_LABELS[upper][vi ? 'vi' : 'en'];
  }
  return /^[A-Z0-9_]+$/.test(upper) ? humanizeCodeWords(upper) : trimmed;
}

export function formatSource(value: string | null | undefined, vi: boolean): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (SOURCE_LABELS[upper]) {
    return SOURCE_LABELS[upper][vi ? 'vi' : 'en'];
  }
  return /^[A-Z0-9_]+$/.test(upper) ? humanizeCodeWords(upper) : trimmed;
}

export function formatMediaStatus(value: string | null | undefined, vi: boolean): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return vi ? 'Ảnh chụp' : 'Photo';
  const upper = trimmed.toUpperCase();
  if (MEDIA_STATUS_LABELS[upper]) {
    return MEDIA_STATUS_LABELS[upper][vi ? 'vi' : 'en'];
  }
  return /^[A-Z0-9_]+$/.test(upper) ? humanizeCodeWords(upper) : trimmed;
}

export function formatRecognitionStatus(value: string | null | undefined, vi: boolean): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (RECOGNITION_STATUS_LABELS[upper]) {
    return RECOGNITION_STATUS_LABELS[upper][vi ? 'vi' : 'en'];
  }
  return /^[A-Z0-9_]+$/.test(upper) ? humanizeCodeWords(upper) : trimmed;
}

export function formatRecognitionReason(reason: string | null | undefined, vi: boolean): string {
  const trimmed = (reason || '').trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (RECOGNITION_REASON_LABELS[upper]) {
    return RECOGNITION_REASON_LABELS[upper][vi ? 'vi' : 'en'];
  }
  const described = describeError(trimmed, vi);
  if (described && described.message !== trimmed) {
    return described.message;
  }
  return /^[A-Z0-9_]+$/.test(trimmed) ? humanizeCodeWords(trimmed) : trimmed;
}

export function formatStepOutputEntries(
  _action: string,
  outputData: string | null | undefined,
  vi: boolean,
): Array<{ label: string; value: string }> {
  if (!outputData) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(outputData);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return [];
  }

  const record = parsed as Record<string, unknown>;
  const hasEndpointName =
    (typeof record.endpointName === 'string' && record.endpointName.trim().length > 0) ||
    (typeof record.endpoint_name === 'string' && record.endpoint_name.trim().length > 0);
  const hasZoneName =
    (typeof record.zoneName === 'string' && record.zoneName.trim().length > 0) ||
    (typeof record.zone_name === 'string' && record.zone_name.trim().length > 0);

  const entries: Array<{ label: string; value: string }> = [];
  for (const [key, value] of Object.entries(record)) {
    if (value === null || value === undefined || value === '') continue;
    const keyLower = key.toLowerCase();
    if (SKIPPED_OUTPUT_KEYS.has(keyLower)) continue;
    if ((keyLower === 'endpoint_key' || keyLower === 'endpointkey') && hasEndpointName) continue;
    if ((keyLower === 'zone_key' || keyLower === 'zonekey') && hasZoneName) continue;

    const label = OUTPUT_KEY_LABELS[keyLower]?.[vi ? 'vi' : 'en'] ?? humanizeCodeWords(key);

    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      if (keyLower === 'stops' || keyLower === 'visited_stops' || keyLower === 'visitedstops' || keyLower === 'points') {
        const stopsText = formatStopsArray(value, vi);
        if (stopsText) entries.push({ label, value: stopsText });
        continue;
      }
      const listValues = value
        .map((item) => {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            return formatObjectSummary(item as Record<string, unknown>, vi);
          }
          return formatScalarValue(item, keyLower, vi);
        })
        .filter((item): item is string => Boolean(item));
      if (listValues.length > 0) {
        entries.push({ label, value: listValues.join(', ') });
      }
      continue;
    }

    if (typeof value === 'object') {
      const summary = formatObjectSummary(value as Record<string, unknown>, vi);
      if (summary) entries.push({ label, value: summary });
      continue;
    }

    entries.push({ label, value: formatScalarValue(value, keyLower, vi) });
  }

  return entries;
}

export function formatJournalKind(kind: string, vi: boolean): string {
  const upper = (kind || '').trim().toUpperCase();
  if (!upper) return vi ? 'Hoạt động hệ thống' : 'System activity';
  if (JOURNAL_KIND_LABELS[upper]) {
    return JOURNAL_KIND_LABELS[upper][vi ? 'vi' : 'en'];
  }
  if (upper.startsWith('MQTT_DISPATCH_')) {
    return vi ? 'Cập nhật gửi lệnh tới Robot' : 'Robot command update';
  }
  return humanizeCodeWords(upper);
}

export function formatJournalDetail(details: string | null | undefined, vi: boolean): string {
  const trimmed = (details || '').trim();
  if (!trimmed) return '';

  if (/^commandId\s*=\s*.+$/i.test(trimmed)) {
    return vi ? 'Đã chuyển yêu cầu điều khiển tới Robot' : 'Control command sent to robot';
  }

  const stepMatch = /^([A-Z0-9_]+)\/([A-Z0-9_]+)(?:\s*[—-]\s*(.+))?$/s.exec(trimmed);
  if (stepMatch) {
    const actionLabel = formatMissionAction(stepMatch[2], vi);
    const extra = stepMatch[3]?.trim();
    if (!extra) return actionLabel;

    const entries = formatStepOutputEntries(stepMatch[2], extra, vi);
    if (entries.length > 0) {
      return `${actionLabel} — ${entries.map((e) => `${e.label}: ${e.value}`).join(' · ')}`;
    }
    if (extra.startsWith('{') || extra.startsWith('[')) {
      return actionLabel;
    }
    const described = describeError(extra, vi);
    return `${actionLabel} — ${described?.message || extra}`;
  }

  if (trimmed.startsWith('{')) {
    const entries = formatStepOutputEntries('', trimmed, vi);
    if (entries.length > 0) {
      return entries.map((e) => `${e.label}: ${e.value}`).join(' · ');
    }
    return '';
  }

  const described = describeError(trimmed, vi);
  return described?.message || trimmed;
}

const KNOWN_VI_STATUS_REASONS: Record<string, { vi: string; en: string }> = {
  'bắt đầu điều phối thực thi tuần tự': {
    vi: 'Bắt đầu thực hiện lần lượt các bước',
    en: 'Started running mission steps',
  },
  'hoàn thành toàn bộ bước': {
    vi: 'Đã hoàn thành toàn bộ các bước',
    en: 'Completed all steps',
  },
  'thực thi thất bại': {
    vi: 'Nhiệm vụ gặp lỗi khi thực hiện',
    en: 'Mission failed during execution',
  },
  'yêu cầu hủy nhiệm vụ': {
    vi: 'Người dùng đã yêu cầu hủy nhiệm vụ',
    en: 'Cancel requested by user',
  },
};

export function formatStatusHistoryReason(
  reason: string | null | undefined,
  source: string | null | undefined,
  vi: boolean,
): string {
  const trimmed = (reason || '').trim();
  if (trimmed) {
    const createMatch = /^Khởi tạo nhiệm vụ\s*\(([^)]+)\)$/i.exec(trimmed);
    if (createMatch) {
      const trig = formatTriggerType(createMatch[1], vi);
      return vi ? `Khởi tạo nhiệm vụ (${trig})` : `Mission created (${trig})`;
    }

    const mapped = KNOWN_VI_STATUS_REASONS[trimmed.toLowerCase()];
    if (mapped) {
      return mapped[vi ? 'vi' : 'en'];
    }

    const described = describeError(trimmed, vi);
    if (described && described.message !== trimmed) {
      return described.message;
    }
    return trimmed;
  }

  return source ? formatSource(source, vi) : '';
}
