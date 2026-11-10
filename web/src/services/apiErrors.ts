/**
 * Vietnamese messages for Backend API error codes, Robot STEP_RESULT error codes and
 * OPERATION_ACK status codes. One table so Mission, Direct Goal and localization screens
 * describe the same code the same way. Unknown codes fall back to the Backend message.
 */
export const MISSION_ERROR_MESSAGES: Record<string, string> = {
  ROBOT_MAP_UNAVAILABLE: 'Robot chưa nạp bản đồ hoặc bản đồ chưa sẵn sàng.',
  ROBOT_CONFIGURATION_NOT_APPLIED: 'Robot chưa áp dụng cấu hình được yêu cầu. Vui lòng kiểm tra trạng thái cấu hình của Robot.',
  WORKFLOW_ACTION_NOT_EXECUTABLE: 'Quy trình chứa thao tác chưa được hỗ trợ thực thi trên Robot (chỉ hỗ trợ: MOVE_TO_POINT, WAIT, CHECK_IF, READ_ENVIRONMENT, ANALYZE_VISION, PLAY_AUDIO TTS, LOG_EVENT, PUSH_ALERT).',
  WORKFLOW_ACTION_RETIRED: 'Thao tác chụp ảnh/video (CAPTURE_MEDIA) trong quy trình đã ngưng hoạt động. Vui lòng chuyển sang dùng tính năng Chụp ảnh độc lập trên Robot.',
  WORKFLOW_NOT_ACTIVE: 'Quy trình chưa được kích hoạt (ACTIVE). Vui lòng kích hoạt quy trình trước khi tạo nhiệm vụ.',
  WORKFLOW_STATIC_CONFIG_INVALID: 'Cấu hình bước trong quy trình không hợp lệ (điểm đến, tốc độ ≤ 0.20 m/s hoặc thời hạn). Vui lòng kiểm tra lại các bước.',
  CONFIG_SYNC_IN_PROGRESS: 'Robot đang trong tiến trình áp dụng cấu hình (Syncing). Vui lòng đợi trong giây lát và thử lại.',
  CONFIG_SYNC_CONFLICT: 'Robot đang có yêu cầu đồng bộ cấu hình khác. Vui lòng đợi đồng bộ hoàn tất rồi thử lại.',
  CONFIG_SYNC_UNAVAILABLE: 'Kênh đồng bộ cấu hình Robot chưa sẵn sàng. Vui lòng thử lại sau.',
  NAVIGATION_DISABLED: 'Quyền điều khiển điều hướng của Robot đang bị tắt hoặc hết hạn cấp quyền.',
  NAVIGATION_TIMEOUT_UNSUPPORTED: 'Robot chưa hỗ trợ thời hạn điều hướng này (Gateway cũ chỉ nhận tối đa 120 giây). Cần cập nhật Robot Gateway hoặc giảm thời hạn.',
  ROBOT_EXECUTION_UNAVAILABLE: 'Không thể kết nối đến Robot qua kênh điều khiển MQTT.',
  ROBOT_OPERATION_UNAVAILABLE: 'Kênh thao tác Robot (MQTT) chưa sẵn sàng. Vui lòng kiểm tra kết nối Robot rồi thử lại.',
  WORKFLOW_ENDPOINT_NOT_FOUND: 'Không tìm thấy Endpoint ACTIVE trên bản đồ của nhà. Hãy kiểm tra endpointKey trong Workflow.',
  MAP_MISMATCH: 'Bản đồ trên Robot không khớp với bản đồ nhiệm vụ. Vui lòng kiểm tra lại cấu hình.',
  MAP_ROTATION_UNSUPPORTED: 'Bản đồ có góc xoay gốc (originYaw ≠ 0) nên không thể chọn điểm trên bản đồ này.',
  GOAL_OUT_OF_MAP: 'Vị trí đã chọn nằm ngoài phạm vi bản đồ.',
  COORDINATE_OUT_OF_BOUNDS: 'Vị trí đã chọn nằm ngoài phạm vi bản đồ.',
  GOAL_IN_KEEP_OUT_ZONE: 'Vị trí đã chọn nằm trong vùng cấm (KEEP_OUT). Vui lòng chọn điểm khác.',
  TELEOP_ACTIVE: 'Đang có phiên điều khiển tay (Teleop). Hãy kết thúc điều khiển tay trước khi gửi lệnh.',
  DIRECT_GOAL_NOT_FOUND: 'Chưa có mục tiêu điều hướng nào cho Robot này.',
  MISSION_PAUSE_UNSUPPORTED: 'Tính năng tạm dừng/tiếp tục nhiệm vụ hiện chưa được hỗ trợ trên Robot runtime v2.',
  MISSION_QUEUE_BLOCKED: 'Nhiệm vụ này đang trong hàng đợi và chưa tới lượt chạy. Vui lòng đợi nhiệm vụ trước hoàn thành.',
  ROBOT_BUSY: 'Robot đang bận (đang chạy nhiệm vụ, mục tiêu điều hướng hoặc thao tác khác). Vui lòng đợi hoàn tất rồi thử lại.',

  // Robot STEP_RESULT error codes.
  NAVIGATION_EXECUTION_TIMEOUT: 'Robot không tới được đích trong thời hạn thực thi Nav2 nên đã hủy mục tiêu.',
  NAV2_EXECUTION_FAILED: 'Nav2 không thực hiện được mục tiêu (bị chặn đường hoặc lập kế hoạch thất bại).',
  CANCELED_BY_BACKEND: 'Robot đã dừng mục tiêu theo yêu cầu hủy.',
  FULL_EXECUTION_BUSY_OR_FAULTED: 'Robot đang bận hoặc đang ở trạng thái lỗi nên không nhận bước này.',
  FULL_ADMISSION_FAILED: 'Robot từ chối bước này khi kiểm tra điều kiện an toàn (định vị, bản đồ, điểm đến không hợp lệ).',
  COMMAND_ACK_DELIVERY_UNCERTAIN: 'Không xác nhận được Robot đã nhận lệnh. Kết quả thực tế chưa rõ.',
  GATEWAY_RESTART_EXECUTION_UNCERTAIN: 'Robot Gateway khởi động lại trong khi thực thi. Kết quả thực tế chưa rõ.',
  PREVIOUS_STEP_FAILED: 'Bước trước thất bại nên bước này không được thực hiện.',
  EXECUTION_TIMEOUT: 'Bước vượt quá thời gian thực thi cho phép.',

  // Robot OPERATION_ACK status codes (rejections).
  REQUEST_EXPIRED: 'Yêu cầu đã hết hạn trước khi Robot nhận được.',
  INVALID_OPERATION: 'Robot từ chối yêu cầu vì dữ liệu không hợp lệ.',
  GOAL_UNRESOLVED: 'Robot còn một mục tiêu điều hướng chưa xác định trạng thái. Cần xử lý trước khi đặt lại vị trí.',
  POSE_NOT_FREE: 'Vị trí nằm ngoài bản đồ hoặc không phải ô trống (FREE) trên bản đồ của Robot.',
  START_POSE_SAVE_UNAVAILABLE: 'Robot chưa cấu hình nơi lưu START pose nên không thể lưu.',
  LOCALIZATION_EVIDENCE_MISSING: 'Thiếu bằng chứng định vị (AMCL/LiDAR/TF/START pose chưa hoạt động).',
  LOCALIZATION_UNCERTAIN: 'Độ bất định định vị còn cao (σxy > 0.30 m hoặc σyaw > 0.35 rad). Đợi AMCL hội tụ rồi thử lại.',
  NOT_READY: 'Bộ kiểm tra định vị trên Robot chưa sẵn sàng.',
};

/** Accepted OPERATION_ACK codes: not errors, but each needs its own honest wording. */
export const OPERATION_ACK_MESSAGES: Record<string, string> = {
  INITIAL_POSE_PUBLISHED: 'Robot đã nhận vị trí ban đầu. Định vị vẫn CHƯA xác nhận cho tới khi bấm "Xác nhận định vị".',
  INITIAL_POSE_PUBLISHED_START_SAVED: 'Robot đã nhận vị trí ban đầu và lưu làm START pose. Định vị vẫn CHƯA xác nhận.',
  INITIAL_POSE_PUBLISHED_START_SAVE_FAILED: 'Robot đã nhận vị trí ban đầu nhưng KHÔNG lưu được START pose (START cũ giữ nguyên).',
  LOCALIZATION_CONFIRMED: 'Robot đã xác nhận định vị (READY).',
};

const CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,79}$/;

/** Human message for a known code, otherwise null. */
export function codeMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return MISSION_ERROR_MESSAGES[code] ?? OPERATION_ACK_MESSAGES[code] ?? null;
}

/**
 * Splits a step/mission errorMessage into a raw code and a human message. The Backend stores the
 * Robot error code verbatim (e.g. NAVIGATION_EXECUTION_TIMEOUT) or a free-text reason.
 */
export function describeError(raw: string | null | undefined): { code: string | null; message: string } | null {
  const text = raw?.trim();
  if (!text) return null;
  const prefixed = /^([A-Z][A-Z0-9_]{1,79})(?::\s*(.*))?$/s.exec(text);
  const code = CODE_PATTERN.test(text) ? text : prefixed?.[1] ?? null;
  if (!code) return { code: null, message: text };
  return { code, message: codeMessage(code) ?? (prefixed?.[2]?.trim() || text) };
}

/** Error carrying the Backend code and HTTP status so callers can react to ROBOT_BUSY etc. */
export class ApiCodeError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
    this.name = 'ApiCodeError';
  }
}

/** Reads an error envelope {code, message, fieldErrors?} and returns a human message. */
export async function readApiError(response: Response, fallback: string): Promise<ApiCodeError> {
  const body = await response.json().catch(() => null);
  const code = typeof body?.code === 'string' ? body.code : undefined;
  if (body?.fieldErrors) {
    const fieldErrors = Object.values(body.fieldErrors).flat().filter(Boolean).join(', ');
    if (fieldErrors) return new ApiCodeError(fieldErrors, response.status, code);
  }
  const known = codeMessage(code);
  if (known) return new ApiCodeError(known, response.status, code);
  if (response.status === 403 && !body?.message) return new ApiCodeError('Bạn không có quyền thực hiện thao tác này.', 403, code);
  return new ApiCodeError(body?.message || fallback, response.status, code);
}
