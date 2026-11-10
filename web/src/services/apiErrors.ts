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
  MAP_MISMATCH: 'Bản đồ được chọn không phải Active Map hoặc không khớp bản đồ Robot đang dùng. Điều hướng và đặt vị trí chỉ dùng Active Map của nhà.',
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

  // Mapping Studio: Backend errors.
  ROBOT_MODE_MAPPING: 'Robot đang ở chế độ lập bản đồ (MAPPING) hoặc đang chuyển chế độ. Hãy dừng SLAM và chờ Robot về chế độ NAVIGATION trước khi điều hướng.',
  ROBOT_MODE_NAVIGATION: 'Robot đang ở chế độ điều hướng (NAVIGATION). Hãy bắt đầu SLAM trước khi thực hiện thao tác lập bản đồ.',
  MAP_NAME_INVALID: 'Tên bản đồ không hợp lệ: 3–48 ký tự, bắt đầu bằng chữ thường, chỉ gồm a-z, 0-9 và dấu gạch dưới.',
  MAPPING_PREVIEW_NOT_FOUND: 'Chưa có dữ liệu bản đồ đang quét từ Robot.',
  SAVED_MAP_NOT_FOUND: 'Không tìm thấy bản đồ đã lưu trên Backend. Robot có thể chưa tải bản đồ lên.',
  MAP_IN_USE: 'Bản đồ này còn được Workflow, Mission hoặc lịch sử tham chiếu nên chưa thể xóa. Dữ liệu của các bản đồ khác không bị ảnh hưởng.',

  // Multi-Map per House: Backend errors.
  MAP_KEY_EXISTS: 'Nhà đã có bản đồ với cùng robotMapKey (tên file YAML / tên bản đồ trên Robot). Hãy đổi tên file hoặc dùng bản đồ đã có trong danh sách.',
  MAP_ACTIVE: 'Không thể xóa Active Map mà Robot đang dùng. Hãy kích hoạt bản đồ khác trước khi xóa bản đồ này.',
  ACTIVE_MAP_NOT_SET: 'Nhà chưa có Active Map. OWNER cần kích hoạt một bản đồ trong mục Quản lý bản đồ trước khi điều hướng hoặc chạy Mission.',
  ROBOT_MAP_MISMATCH: 'Bản đồ Robot đang chạy khác Active Map của nhà (tên hoặc mã băm SHA-256). Chờ Robot áp dụng xong Active Map hoặc kích hoạt lại bản đồ.',
  WORKFLOW_MAP_NOT_ACTIVE: 'Quy trình này dùng một bản đồ không phải Active Map của nhà. Hãy kích hoạt bản đồ của quy trình hoặc tạo quy trình trên Active Map.',
  MAP_HASH_UNKNOWN: 'Backend chưa có mã băm SHA-256 của ảnh bản đồ này nên không thể yêu cầu Robot kiểm tra. Hãy nhập lại hoặc đăng ký lại bản đồ.',
  MAP_HASH_MISMATCH: 'Bản đồ cùng tên trên Robot có nội dung (SHA-256) khác bản đồ của nhà nên Robot từ chối áp dụng.',
  MAP_ALREADY_ACTIVE: 'Bản đồ này đã là Active Map.',
  ACTIVATION_PENDING: 'Đang có yêu cầu kích hoạt bản đồ chờ Robot xác nhận. Vui lòng đợi kết quả trước khi gửi yêu cầu mới.',
  MODE_SWITCH_RATE_LIMITED: 'Robot đã khởi động lại quá nhiều lần trong 10 phút (giới hạn systemd) nên từ chối chuyển chế độ/áp dụng bản đồ. Không có gì bị dừng; hãy thử lại sau ít phút.',
  MAP_APPLY_FAILED_ROLLED_BACK: 'Robot không khởi động được với bản đồ mới nên đã khôi phục bản đồ và START trước đó. Active Map không thay đổi.',
  WORKFLOW_MAP_NOT_FOUND: 'Quy trình cần một bản đồ READY (bản đồ gắn với quy trình hoặc Active Map của nhà).',
  MAP_ACTIVE_USAGE: 'Bản đồ đang được Mission hoặc đồng bộ cấu hình sử dụng.',
  MAP_ROBOT_ASSIGNED: 'Đây là Active Map của nhà có Robot: cần xác nhận gỡ Robot (detachInactiveRobots) mới vô hiệu hóa được.',

  // Robot OPERATION_ACK rejections for mode / map operations.
  MODE_MISMATCH: 'Robot không ở đúng chế độ cho thao tác này (ví dụ dừng SLAM khi Robot không ở chế độ MAPPING).',
  MODE_SWITCH_IN_PROGRESS: 'Robot đang chuyển chế độ. Vui lòng chờ hoàn tất rồi thử lại.',
  MODE_MANAGER_UNAVAILABLE: 'Bộ quản lý chế độ (Mode Manager) trên Robot chưa chạy hoặc chưa được cấu hình.',
  MAP_EXISTS: 'Tên bản đồ đã tồn tại trên Robot. Bản đồ đã lưu không bị ghi đè, hãy chọn tên khác.',
  MAP_NOT_FOUND: 'Không tìm thấy bản đồ: bản đồ không thuộc nhà này, chưa được đăng ký vào House, hoặc Robot không có bản đồ với tên này.',
  MAP_NOT_READY: 'Bản đồ chưa sẵn sàng: bản đồ của nhà không ở trạng thái READY nên không thể kích hoạt, hoặc Robot chưa nhận được bản đồ quét (/map) nên chưa thể lưu.',
  NO_PREVIOUS_MAP: 'Không có bản đồ trước đó để khôi phục (nhà chưa có Active Map trước đó).',

  // Robot final mode results (failures, telemetry mode.lastResult).
  SWITCH_FAILED: 'Robot không chuyển được chế độ. Kiểm tra trạng thái Robot trước khi thử lại.',
  MAP_INVALID: 'Bản đồ không hợp lệ (YAML/PGM sai định dạng hoặc kích thước) nên Robot không lưu/áp dụng.',
  START_INVALID: 'START pose không hợp lệ với bản đồ đang dùng nên Robot không lưu.',
};

/** Accepted OPERATION_ACK codes: not errors, but each needs its own honest wording. */
export const OPERATION_ACK_MESSAGES: Record<string, string> = {
  INITIAL_POSE_PUBLISHED: 'Robot đã nhận vị trí ban đầu. Định vị vẫn CHƯA xác nhận cho tới khi bấm "Xác nhận định vị".',
  INITIAL_POSE_PUBLISHED_START_SAVED: 'Robot đã nhận vị trí ban đầu và lưu làm START pose. Định vị vẫn CHƯA xác nhận.',
  INITIAL_POSE_PUBLISHED_START_SAVE_FAILED: 'Robot đã nhận vị trí ban đầu nhưng KHÔNG lưu được START pose (START cũ giữ nguyên).',
  LOCALIZATION_CONFIRMED: 'Robot đã xác nhận định vị (READY).',
  MODE_CHANGE_REQUESTED: 'Robot đã nhận yêu cầu chuyển chế độ. Chế độ mới chỉ có hiệu lực khi trạng thái Robot báo ACTIVE.',
  MAP_SAVE_REQUESTED: 'Robot đã nhận yêu cầu lưu bản đồ. Đang chờ Robot báo kết quả lưu.',
  MAP_APPLY_REQUESTED: 'Robot đã nhận yêu cầu áp dụng bản đồ. Đang chờ Robot khởi động lại điều hướng với bản đồ mới.',
  MAP_ROLLBACK_REQUESTED: 'Robot đã nhận yêu cầu khôi phục bản đồ trước. Đang chờ Robot khởi động lại điều hướng.',
  INITIAL_POSE_PUBLISHED_START_SAVE_REQUESTED: 'Robot đã nhận vị trí ban đầu và đang lưu START pose. Định vị vẫn CHƯA xác nhận.',
};

/** Successful final mode results reported asynchronously in telemetry mode.lastResult. */
export const MODE_RESULT_MESSAGES: Record<string, string> = {
  MODE_ACTIVE: 'Robot đã chuyển chế độ thành công.',
  MAP_SAVED: 'Robot đã lưu bản đồ.',
  MAP_APPLIED: 'Robot đã áp dụng bản đồ mới. START pose đã bị đặt lại: cần đặt vị trí ban đầu, lưu làm START và xác nhận định vị.',
  MAP_ROLLED_BACK: 'Robot đã khôi phục bản đồ trước. Cần đặt lại vị trí ban đầu và xác nhận định vị.',
  START_SAVED: 'Robot đã lưu START pose. Định vị vẫn CHƯA xác nhận.',
};

const CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,79}$/;

/** Human message for a known code, otherwise null. */
export function codeMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return MISSION_ERROR_MESSAGES[code] ?? OPERATION_ACK_MESSAGES[code] ?? MODE_RESULT_MESSAGES[code] ?? null;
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
