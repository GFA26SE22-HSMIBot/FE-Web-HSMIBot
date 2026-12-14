/**
 * Vietnamese messages for Backend API error codes, Robot STEP_RESULT error codes and
 * OPERATION_ACK status codes. One table so Mission, Direct Goal and localization screens
 * describe the same code the same way. Unknown codes fall back to the Backend message.
 */
export const MISSION_ERROR_MESSAGES: Record<string, string> = {
  ROBOT_MAP_UNAVAILABLE: 'Robot chưa nạp bản đồ hoặc bản đồ chưa sẵn sàng.',
  ROBOT_CONFIGURATION_NOT_APPLIED: 'Robot chưa áp dụng cấu hình được yêu cầu. Vui lòng kiểm tra trạng thái cấu hình của Robot.',
  WORKFLOW_ACTION_NOT_EXECUTABLE: 'Quy trình chứa thao tác chưa được Robot hỗ trợ thực thi. Vui lòng chỉ dùng các bước di chuyển, tuần tra, về trạm sạc, chờ, kiểm tra điều kiện, đo môi trường, nhận diện, phát giọng nói hoặc cảnh báo.',
  WORKFLOW_ACTION_RETIRED: 'Thao tác chụp ảnh/video trong quy trình đã ngưng sử dụng. Vui lòng chuyển sang dùng tính năng chụp ảnh độc lập trên Robot.',
  WORKFLOW_NOT_ACTIVE: 'Quy trình chưa được bật hoạt động. Vui lòng kích hoạt quy trình trước khi tạo nhiệm vụ.',
  WORKFLOW_STATIC_CONFIG_INVALID: 'Cấu hình bước trong quy trình chưa hợp lệ (điểm đến, tốc độ tối đa 0,20 m/s hoặc thời gian chờ). Vui lòng kiểm tra lại các bước.',
  CONFIG_SYNC_IN_PROGRESS: 'Robot đang cập nhật cấu hình mới. Vui lòng đợi trong giây lát rồi thử lại.',
  CONFIG_SYNC_CONFLICT: 'Robot đang có yêu cầu đồng bộ cấu hình khác. Vui lòng đợi đồng bộ hoàn tất rồi thử lại.',
  CONFIG_SYNC_UNAVAILABLE: 'Kênh đồng bộ cấu hình Robot chưa sẵn sàng. Vui lòng thử lại sau.',
  NAVIGATION_DISABLED: 'Quyền điều khiển điều hướng của Robot đang bị tắt hoặc hết hạn cấp quyền.',
  NAVIGATION_TIMEOUT_UNSUPPORTED: 'Phần mềm trên Robot hiện chỉ hỗ trợ thời gian di chuyển tối đa 120 giây cho mỗi điểm. Vui lòng cập nhật phần mềm Robot hoặc giảm thời gian di chuyển.',
  ROBOT_EXECUTION_UNAVAILABLE: 'Không thể kết nối tới Robot qua kênh điều khiển. Vui lòng kiểm tra kết nối mạng của Robot rồi thử lại.',
  ROBOT_OPERATION_UNAVAILABLE: 'Kênh điều khiển Robot chưa sẵn sàng. Vui lòng kiểm tra kết nối của Robot rồi thử lại.',
  WORKFLOW_ENDPOINT_NOT_FOUND: 'Không tìm thấy điểm đến đang hoạt động trên bản đồ của nhà. Vui lòng kiểm tra lại các điểm đến trong quy trình.',
  MAP_MISMATCH: 'Bản đồ được chọn không phải là bản đồ chính hoặc không khớp với bản đồ Robot đang dùng. Thao tác di chuyển và đặt vị trí chỉ áp dụng trên bản đồ chính của nhà.',
  MAP_ROTATION_UNSUPPORTED: 'Bản đồ này bị xoay góc nên chưa hỗ trợ chọn điểm trực tiếp.',
  GOAL_OUT_OF_MAP: 'Vị trí đã chọn nằm ngoài phạm vi bản đồ.',
  COORDINATE_OUT_OF_BOUNDS: 'Vị trí đã chọn nằm ngoài phạm vi bản đồ.',
  GOAL_IN_KEEP_OUT_ZONE: 'Vị trí đã chọn nằm trong khu vực cấm vào. Vui lòng chọn điểm khác.',
  TELEOP_ACTIVE: 'Robot đang được điều khiển thủ công. Vui lòng thoát chế độ điều khiển tay trước khi gửi lệnh mới.',
  AUTO_MAPPING_ACTIVE: 'Robot đang quét bản đồ tự động; điều khiển tay tạm khóa.',
  DRIVE_MODE_INVALID: 'Chế độ quét không hợp lệ. Chỉ chọn quét tay hoặc quét tự động.',
  DIRECT_GOAL_NOT_FOUND: 'Chưa có mục tiêu điều hướng nào cho Robot này.',
  MISSION_PAUSE_UNSUPPORTED: 'Phiên bản phần mềm hiện tại của Robot chưa hỗ trợ tạm dừng hoặc tiếp tục nhiệm vụ giữa chừng.',
  MISSION_QUEUE_BLOCKED: 'Nhiệm vụ này đang trong hàng đợi và chưa tới lượt chạy. Vui lòng đợi nhiệm vụ trước hoàn thành.',
  ROBOT_BUSY: 'Robot đang bận (đang chạy nhiệm vụ, mục tiêu điều hướng hoặc thao tác khác). Vui lòng đợi hoàn tất rồi thử lại.',

  // Robot STEP_RESULT error codes.
  NAVIGATION_EXECUTION_TIMEOUT: 'Robot không tới được điểm đích trong thời gian cho phép nên đã tự động hủy lượt di chuyển.',
  NAV2_EXECUTION_FAILED: 'Robot không thể di chuyển tới điểm đích (lối đi bị chặn hoặc không tìm được đường đi phù hợp).',
  CANCELED_BY_BACKEND: 'Robot đã dừng mục tiêu theo yêu cầu hủy.',
  FULL_EXECUTION_BUSY_OR_FAULTED: 'Robot đang bận hoặc đang ở trạng thái lỗi nên không nhận bước này.',
  FULL_ADMISSION_FAILED: 'Robot từ chối bước này khi kiểm tra điều kiện an toàn (định vị, bản đồ, điểm đến không hợp lệ).',
  COMMAND_ACK_DELIVERY_UNCERTAIN: 'Không xác nhận được Robot đã nhận lệnh. Kết quả thực tế chưa rõ.',
  GATEWAY_RESTART_EXECUTION_UNCERTAIN: 'Hệ thống điều khiển trên Robot đã khởi động lại trong lúc thực hiện. Kết quả thực tế chưa rõ.',
  PREVIOUS_STEP_FAILED: 'Bước trước thất bại nên bước này không được thực hiện.',
  EXECUTION_TIMEOUT: 'Bước vượt quá thời gian thực thi cho phép.',
  PATH_BLOCKED: 'Đường đi của Robot bị vật cản chặn nên không thể tới điểm đích.',
  PATROL_ALL_BLOCKED: 'Tất cả các điểm tuần tra trong khu vực đều đang bị chặn lối đi.',
  STUCK_NO_ESCAPE: 'Robot bị kẹt tại chỗ và không tự tìm được lối thoát an toàn.',
  PATROL_NAVIGATION_NOT_READY: 'Hệ thống dẫn đường tuần tra trên Robot chưa sẵn sàng. Hãy kiểm tra định vị và bản đồ.',
  ROS_GRAPH_ISOLATION_LOST: 'Mất kết nối nội bộ với bộ điều khiển di chuyển trên Robot. Vui lòng kiểm tra hoặc khởi động lại Robot.',
  EXPIRED_ROS_RESULT: 'Phản hồi kết quả từ Robot bị trễ quá thời hạn cho phép.',
  INVALID_ROS_RESULT: 'Kết quả phản hồi từ Robot không hợp lệ.',
  INVALID_ROS_SUCCESS: 'Dữ liệu hoàn thành từ Robot không đúng định dạng yêu cầu.',
  STALE_MQTT_CONNECTION: 'Kết nối điều khiển của Robot bị gián đoạn tạm thời.',
  GATEWAY_CLOSED: 'Dịch vụ kết nối điều khiển trên Robot đã ngừng hoạt động trong lúc thực hiện.',
  EXECUTION_AUTHORITY_OR_CLOCK_LOST: 'Phiên điều khiển hoặc đồng bộ thời gian trên Robot bị gián đoạn.',
  EXPIRED_COMMAND_OR_CLOCK_JUMP: 'Lệnh đã hết hạn hoặc đồng hồ trên Robot bị lệch khi xử lý.',

  // Robot OPERATION_ACK status codes (rejections).
  REQUEST_EXPIRED: 'Yêu cầu đã hết hạn trước khi Robot nhận được.',
  INVALID_OPERATION: 'Robot từ chối yêu cầu vì dữ liệu không hợp lệ.',
  GOAL_UNRESOLVED: 'Robot còn một mục tiêu điều hướng chưa xác định trạng thái. Cần xử lý trước khi đặt lại vị trí.',
  POSE_NOT_FREE: 'Vị trí nằm ngoài bản đồ hoặc bị trùng với vật cản. Vui lòng chọn một khoảng trống trên bản đồ.',
  START_POSE_SAVE_UNAVAILABLE: 'Robot chưa được thiết lập bộ nhớ để lưu điểm xuất phát.',
  LOCALIZATION_EVIDENCE_MISSING: 'Hệ thống định vị và cảm biến quét môi trường trên Robot chưa hoạt động để xác định vị trí.',
  LOCALIZATION_UNCERTAIN: 'Robot vẫn đang xác định lại vị trí trên bản đồ (độ chính xác chưa ổn định). Vui lòng đợi vài giây rồi thử lại.',
  LOCALIZATION_TIMEOUT: 'Robot hết thời gian xác định vị trí.',
  LOCALIZATION_AMBIGUOUS: 'Robot tìm thấy nhiều vị trí giống nhau trên bản đồ.',
  LOCALIZATION_MAP_MISMATCH: 'Bản đồ trên Robot khác bản đồ của nhiệm vụ.',
  LOCALIZATION_START_INVALID: 'Bản đồ chưa có điểm xuất phát hợp lệ.',
  LOCALIZATION_SENSOR_UNAVAILABLE: 'Robot chưa nhận đủ dữ liệu cảm biến để xác định vị trí. Vui lòng thử lại sau ít giây.',
  LOCALIZATION_EMERGENCY_ACTIVE: 'Robot đã dừng chuẩn bị vì có cảnh báo cháy.',
  LOCALIZATION_STOPPED: 'Robot đã dừng xác định vị trí theo lệnh dừng.',
  NAVIGATION_NOT_READY: 'Robot chưa sẵn sàng di chuyển. Vui lòng thử lại sau ít giây.',
  NOT_READY: 'Bộ kiểm tra định vị trên Robot chưa sẵn sàng.',
  AUTO_LOCALIZE_PUBLISHED: 'Robot đã tìm thấy vị trí trên bản đồ và đang ổn định lại. Hãy kiểm tra xem vị trí có khớp thực tế không.',
  AUTO_LOCALIZE_NO_MATCH: 'Không tìm thấy vị trí khớp với bản đồ. Kiểm tra Robot có đang ở trong khu vực của bản đồ này không.',
  AUTO_LOCALIZE_AMBIGUOUS: 'Có nhiều vị trí trên bản đồ khớp gần như nhau. Hãy di chuyển Robot tới chỗ có đặc điểm rõ hơn rồi thử lại, hoặc đặt vị trí thủ công.',
  AUTO_LOCALIZE_TIMEOUT: 'Robot tìm vị trí quá lâu. Hãy thử lại hoặc đặt vị trí thủ công.',
  SCAN_UNAVAILABLE: 'Robot chưa nhận được dữ liệu quét môi trường mới từ cảm biến để tự định vị.',

  // Mapping Studio: Backend errors.
  ROBOT_MODE_MAPPING: 'Robot đang ở chế độ quét bản đồ hoặc đang chuyển chế độ. Hãy dừng quét bản đồ và chờ Robot chuyển sang chế độ di chuyển trước khi bắt đầu nhiệm vụ.',
  ROBOT_MODE_NAVIGATION: 'Robot đang ở chế độ di chuyển thông thường. Hãy bắt đầu quét bản đồ trước khi thực hiện thao tác lưu bản đồ.',
  MAP_NAME_INVALID: 'Tên bản đồ không hợp lệ: 3–48 ký tự, bắt đầu bằng chữ thường và chỉ gồm chữ cái a-z, số 0-9 và dấu gạch dưới (_).',
  MAPPING_PREVIEW_NOT_FOUND: 'Chưa có dữ liệu bản đồ đang quét từ Robot.',
  SAVED_MAP_NOT_FOUND: 'Không tìm thấy bản đồ đã lưu trên máy chủ. Robot có thể chưa tải bản đồ lên.',
  MAP_IN_USE: 'Bản đồ này còn được sử dụng trong quy trình, nhiệm vụ hoặc lịch sử tham chiếu nên chưa thể xóa. Dữ liệu của các bản đồ khác không bị ảnh hưởng.',

  // Multi-Map per House: Backend errors.
  MAP_KEY_EXISTS: 'Nhà đã có bản đồ với cùng tên định danh này trên Robot. Hãy đổi tên hoặc dùng bản đồ đã có trong danh sách.',
  MAP_ACTIVE: 'Không thể xóa bản đồ chính mà Robot đang dùng. Hãy kích hoạt bản đồ khác trước khi xóa bản đồ này.',
  ACTIVE_MAP_NOT_SET: 'Nhà chưa chọn bản đồ chính. Chủ nhà cần kích hoạt một bản đồ trong mục Quản lý bản đồ trước khi điều hướng hoặc chạy nhiệm vụ.',
  ROBOT_MAP_MISMATCH: 'Bản đồ Robot đang chạy khác bản đồ chính của nhà. Chờ Robot nạp xong bản đồ chính hoặc kích hoạt lại bản đồ.',
  WORKFLOW_MAP_NOT_ACTIVE: 'Quy trình này dùng một bản đồ khác bản đồ chính của nhà. Hãy kích hoạt bản đồ của quy trình hoặc tạo quy trình trên bản đồ chính.',
  MAP_HASH_UNKNOWN: 'Hệ thống chưa có mã kiểm tra của ảnh bản đồ này. Hãy nhập lại hoặc đăng ký lại bản đồ.',
  MAP_HASH_MISMATCH: 'Bản đồ cùng tên trên Robot có nội dung khác bản đồ của nhà nên Robot từ chối áp dụng.',
  MAP_ALREADY_ACTIVE: 'Bản đồ này hiện đã là bản đồ chính.',
  ACTIVATION_PENDING: 'Đang có yêu cầu kích hoạt bản đồ chờ Robot xác nhận. Vui lòng đợi kết quả trước khi gửi yêu cầu mới.',
  MODE_SWITCH_RATE_LIMITED: 'Robot đã khởi động lại quá nhiều lần trong 10 phút nên từ chối chuyển chế độ/áp dụng bản đồ. Vui lòng thử lại sau ít phút.',
  MAP_APPLY_FAILED_ROLLED_BACK: 'Robot không khởi động được với bản đồ mới nên đã khôi phục bản đồ trước đó. Bản đồ chính không thay đổi.',
  WORKFLOW_MAP_NOT_FOUND: 'Quy trình cần một bản đồ sẵn sàng (bản đồ gắn với quy trình hoặc bản đồ chính của nhà).',
  MAP_ACTIVE_USAGE: 'Bản đồ đang được nhiệm vụ hoặc đồng bộ cấu hình sử dụng.',
  MAP_ROBOT_ASSIGNED: 'Đây là bản đồ chính của nhà có Robot: cần xác nhận gỡ Robot mới vô hiệu hóa được.',

  // Robot OPERATION_ACK rejections for mode / map operations.
  MODE_MISMATCH: 'Robot không ở đúng chế độ cho thao tác này (ví dụ dừng quét khi Robot không ở chế độ quét bản đồ).',
  MODE_SWITCH_IN_PROGRESS: 'Robot đang chuyển chế độ. Vui lòng chờ hoàn tất rồi thử lại.',
  MODE_MANAGER_UNAVAILABLE: 'Hệ thống quản lý chế độ trên Robot chưa sẵn sàng hoặc chưa được cấu hình.',
  GATEWAY_RESTART_REQUESTED: 'Đã gửi yêu cầu khởi động lại kết nối. Robot sẽ mất kết nối vài giây rồi tự kết nối lại.',
  MAP_EXISTS: 'Tên bản đồ đã tồn tại trên Robot. Bản đồ đã lưu không bị ghi đè, hãy chọn tên khác.',
  MAP_NOT_FOUND: 'Không tìm thấy bản đồ: bản đồ không thuộc nhà này, chưa được lưu vào danh sách nhà, hoặc Robot không có bản đồ với tên này.',
  MAP_NOT_READY: 'Bản đồ chưa sẵn sàng: bản đồ của nhà chưa ở trạng thái sẵn sàng nên không thể kích hoạt, hoặc Robot chưa nhận đủ dữ liệu quét để lưu.',
  NO_PREVIOUS_MAP: 'Không có bản đồ trước đó để khôi phục (nhà chưa từng có bản đồ chính trước đó).',

  // Robot final mode results (failures, telemetry mode.lastResult).
  SWITCH_FAILED: 'Robot không chuyển được chế độ. Kiểm tra trạng thái Robot trước khi thử lại.',
  MAP_INVALID: 'Tệp bản đồ không hợp lệ (sai định dạng hoặc kích thước) nên Robot chưa thể lưu hay áp dụng.',
  START_INVALID: 'Vị trí xuất phát không hợp lệ với bản đồ đang dùng nên Robot không lưu.',
};

/** Accepted OPERATION_ACK codes: not errors, but each needs its own honest wording. */
export const OPERATION_ACK_MESSAGES: Record<string, string> = {
  INITIAL_POSE_PUBLISHED: 'Robot đã nhận vị trí ban đầu. Vui lòng bấm "Xác nhận định vị" để hoàn tất.',
  INITIAL_POSE_PUBLISHED_START_SAVED: 'Robot đã nhận vị trí ban đầu và lưu làm điểm xuất phát. Vui lòng bấm "Xác nhận định vị" để hoàn tất.',
  INITIAL_POSE_PUBLISHED_START_SAVE_FAILED: 'Robot đã nhận vị trí ban đầu nhưng không lưu được điểm xuất phát (điểm xuất phát cũ giữ nguyên).',
  LOCALIZATION_CONFIRMED: 'Robot đã xác nhận định vị sẵn sàng.',
  MODE_CHANGE_REQUESTED: 'Robot đã nhận yêu cầu chuyển chế độ. Chế độ mới sẽ có hiệu lực sau khi Robot hoàn tất chuyển đổi.',
  MAP_SAVE_REQUESTED: 'Robot đã nhận yêu cầu lưu bản đồ. Đang chờ Robot báo kết quả lưu.',
  MAP_APPLY_REQUESTED: 'Robot đã nhận yêu cầu áp dụng bản đồ. Đang chờ Robot khởi động lại với bản đồ mới.',
  MAP_ROLLBACK_REQUESTED: 'Robot đã nhận yêu cầu khôi phục bản đồ trước. Đang chờ Robot khởi động lại.',
  INITIAL_POSE_PUBLISHED_START_SAVE_REQUESTED: 'Robot đã nhận vị trí ban đầu và đang lưu điểm xuất phát. Vui lòng bấm "Xác nhận định vị" để hoàn tất.',
};

/** Successful final mode results reported asynchronously in telemetry mode.lastResult. */
export const MODE_RESULT_MESSAGES: Record<string, string> = {
  MODE_ACTIVE: 'Robot đã chuyển chế độ thành công.',
  MAP_SAVED: 'Robot đã lưu bản đồ thành công.',
  MAP_APPLIED: 'Robot đã áp dụng bản đồ mới. Vị trí xuất phát đã được đặt lại: bạn cần chọn vị trí ban đầu, lưu làm điểm xuất phát và xác nhận định vị.',
  MAP_ROLLED_BACK: 'Robot đã khôi phục bản đồ trước. Cần đặt lại vị trí ban đầu và xác nhận định vị.',
  START_SAVED: 'Robot đã lưu điểm xuất phát. Vui lòng xác nhận định vị để hoàn tất.',
};

const CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,79}$/;

const MISSION_ERROR_MESSAGES_EN: Record<string, string> = {
  ROBOT_MAP_UNAVAILABLE: 'The robot map is not loaded or not ready yet.',
  ROBOT_CONFIGURATION_NOT_APPLIED: 'The robot has not applied the updated house configuration yet.',
  WORKFLOW_ACTION_NOT_EXECUTABLE: 'This workflow contains an action that the robot cannot execute.',
  WORKFLOW_ACTION_RETIRED: 'In-workflow media capture has been replaced by standalone camera capture.',
  WORKFLOW_NOT_ACTIVE: 'Please activate this workflow before starting a mission.',
  WORKFLOW_STATIC_CONFIG_INVALID: 'One or more step settings in this workflow are invalid.',
  CONFIG_SYNC_IN_PROGRESS: 'The robot is syncing configuration. Please wait a moment and try again.',
  NAVIGATION_DISABLED: 'Robot navigation is currently disabled.',
  ROBOT_EXECUTION_UNAVAILABLE: 'Could not reach the robot over the control channel. Please check its connection.',
  ROBOT_OPERATION_UNAVAILABLE: 'The robot control channel is currently unavailable. Please try again later.',
  GOAL_OUT_OF_MAP: 'The selected destination is outside the map boundary.',
  COORDINATE_OUT_OF_BOUNDS: 'The selected destination is outside the map boundary.',
  GOAL_IN_KEEP_OUT_ZONE: 'The selected destination is inside a restricted (KEEP_OUT) zone.',
  TELEOP_ACTIVE: 'Manual remote control is currently active. Stop manual control before running a mission.',
  AUTO_MAPPING_ACTIVE: 'Automatic mapping is running; manual control is locked.',
  DRIVE_MODE_INVALID: 'Invalid mapping drive mode. Choose manual or automatic scan only.',
  MISSION_PAUSE_UNSUPPORTED: 'Pausing and resuming missions is not supported on this robot runtime.',
  MISSION_QUEUE_BLOCKED: 'Another mission is currently ahead in the queue. Please wait until it finishes.',
  ROBOT_BUSY: 'The robot is busy with another task right now. Please try again once it finishes.',
  NAVIGATION_EXECUTION_TIMEOUT: 'The robot took too long to reach the destination and stopped automatically.',
  NAV2_EXECUTION_FAILED: 'The robot could not reach the destination (path blocked or obstructed).',
  CANCELED_BY_BACKEND: 'The mission was stopped upon cancel request.',
  FULL_EXECUTION_BUSY_OR_FAULTED: 'The robot is busy or reporting a hardware fault.',
  FULL_ADMISSION_FAILED: 'Safety checks prevented the robot from starting this step (check localization and map).',
  COMMAND_ACK_DELIVERY_UNCERTAIN: 'Could not confirm whether the robot received the command.',
  GATEWAY_RESTART_EXECUTION_UNCERTAIN: 'The robot restarted while running this step, so the final outcome is uncertain.',
  PREVIOUS_STEP_FAILED: 'This step was skipped because a previous step failed.',
  EXECUTION_TIMEOUT: 'This step exceeded its time limit and stopped automatically.',
  PATH_BLOCKED: 'The robot path was blocked by an obstacle and could not reach the destination.',
  PATROL_ALL_BLOCKED: 'All patrol points in this zone were blocked.',
  STUCK_NO_ESCAPE: 'The robot got stuck and could not find a safe way around.',
  PATROL_NAVIGATION_NOT_READY: 'Robot patrol navigation is not ready yet. Check localization and map state.',
  ROS_GRAPH_ISOLATION_LOST: 'Lost internal ROS control connection on the robot. Please check or restart the robot service.',
  EXPIRED_ROS_RESULT: 'The result reported by the robot expired before processing.',
  INVALID_ROS_RESULT: 'The result reported by the robot was invalid.',
  INVALID_ROS_SUCCESS: 'The completion payload reported by the robot was invalid.',
  STALE_MQTT_CONNECTION: 'The robot control connection was interrupted.',
  GATEWAY_CLOSED: 'The robot gateway stopped while executing this task.',
  EXECUTION_AUTHORITY_OR_CLOCK_LOST: 'The robot control session or clock was interrupted during execution.',
  EXPIRED_COMMAND_OR_CLOCK_JUMP: 'The command expired or the robot clock shifted during execution.',
  ROBOT_MODE_MAPPING: 'The robot is currently scanning a map. Finish mapping before starting a mission.',
  ACTIVE_MAP_NOT_SET: 'No active home map is selected yet. Please activate a map first.',
  ROBOT_MAP_MISMATCH: 'The robot map does not match the active home map. Please re-activate the home map.',
  WORKFLOW_MAP_NOT_ACTIVE: 'This workflow uses a map that is not currently active.',
  LOCALIZATION_EVIDENCE_MISSING: 'The robot has not confirmed its location on the map yet.',
  LOCALIZATION_UNCERTAIN: 'The robot is still calibrating its position on the map. Please wait or reset its position.',
  LOCALIZATION_TIMEOUT: 'The robot ran out of time to find its location.',
  LOCALIZATION_AMBIGUOUS: 'The robot found several similar locations on the map.',
  LOCALIZATION_MAP_MISMATCH: 'The robot is using a different map from the mission.',
  LOCALIZATION_START_INVALID: 'The map has no valid starting point.',
  LOCALIZATION_SENSOR_UNAVAILABLE: 'The robot did not receive enough fresh sensor data while stationary.',
  LOCALIZATION_EMERGENCY_ACTIVE: 'The robot stopped preparing to start because of a fire alert.',
  LOCALIZATION_STOPPED: 'The robot stopped locating itself after a stop command.',
  NAVIGATION_NOT_READY: 'The robot’s navigation system is not ready.',
};

interface RawLogRule {
  pattern: RegExp;
  vi: string;
  en: string;
}

const RAW_LOG_RULES: RawLogRule[] = [
  {
    pattern: /alsa|parse_card|cannot find card|snd_func|audio playback failed|aplay|pulseaudio|tts failed|speaker/i,
    vi: 'Không phát được âm thanh trên Robot (loa chưa được kết nối hoặc thiết bị âm thanh chưa sẵn sàng).',
    en: 'Could not play audio on the robot (the speaker is disconnected or the audio device is not ready).',
  },
  {
    pattern: /nav2|costmap|path[_\s-]?blocked|stuck|no[_\s-]?escape|obstacle|goal aborted|failed to plan/i,
    vi: 'Robot không thể di chuyển tới điểm đích (lối đi bị vật cản chặn hoặc không tìm được đường an toàn).',
    en: 'The robot could not reach the destination (the path is blocked or no safe route was found).',
  },
  {
    pattern: /timed?\s*out|deadline|expired/i,
    vi: 'Nhiệm vụ mất quá nhiều thời gian để hoàn tất nên hệ thống đã tự dừng.',
    en: 'The mission exceeded its time limit and was stopped automatically.',
  },
  {
    pattern: /mqtt|connection refused|broken pipe|disconnected|unreachable|broker|offline/i,
    vi: 'Mất kết nối tạm thời với Robot. Vui lòng kiểm tra nguồn điện và Wi-Fi của Robot rồi thử lại.',
    en: 'Lost connection to the robot. Please check the robot power and Wi-Fi connection and try again.',
  },
  {
    pattern: /camera|mjpeg|rtsp|videocapture|video device|no frames?/i,
    vi: 'Camera trên Robot tạm thời không phản hồi hoặc chưa sẵn sàng ghi hình.',
    en: 'The robot camera is temporarily unavailable or not ready.',
  },
  {
    pattern: /amcl|localiz|odom|tf error|lidar|scan unavailable|pose not free/i,
    vi: 'Robot chưa xác định được chính xác vị trí trên bản đồ. Vui lòng đặt lại vị trí ban đầu cho Robot.',
    en: 'The robot could not confirm its position on the map. Please reset its starting location.',
  },
  {
    pattern: /mq-?2|mq-?135|dht|i2c|adc|gpio|serial|sensor/i,
    vi: 'Không đọc được dữ liệu từ cảm biến trên Robot. Vui lòng kiểm tra kết nối cảm biến.',
    en: 'Could not read data from the robot sensor. Please check the sensor connection.',
  },
];

const TECHNICAL_NOISE_PATTERN = /\.[ch](?:pp)?:|\.(?:py|java):|\blib\s|\berrno\b|traceback|exception|stack\s*trace|\(\)/i;
const LOWERCASE_SYMBOL_PATTERN = /_[a-z]{2,}_/;

/** Human message for a known code, otherwise null. */
export function codeMessage(code: string | null | undefined, vi = true): string | null {
  if (!code) return null;
  if (!vi && MISSION_ERROR_MESSAGES_EN[code]) return MISSION_ERROR_MESSAGES_EN[code];
  return MISSION_ERROR_MESSAGES[code] ?? OPERATION_ACK_MESSAGES[code] ?? MODE_RESULT_MESSAGES[code] ?? null;
}

/**
 * Translates raw Backend codes or low-level Robot logs (ALSA, Nav2, Python/C tracebacks)
 * into plain customer-friendly wording while preserving `code`.
 */
export function describeError(
  raw: string | null | undefined,
  vi = true,
): { code: string | null; message: string } | null {
  const text = raw?.trim();
  if (!text) return null;

  const prefixed = /^([A-Z][A-Z0-9_]{1,79})(?::\s*(.*))?$/s.exec(text);
  const code = CODE_PATTERN.test(text) ? text : prefixed?.[1] ?? null;
  if (code) {
    const mapped = codeMessage(code, vi);
    if (mapped) return { code, message: mapped };
  }

  for (const rule of RAW_LOG_RULES) {
    if (rule.pattern.test(text)) {
      return { code, message: vi ? rule.vi : rule.en };
    }
  }

  if (
    !CODE_PATTERN.test(text)
    && (TECHNICAL_NOISE_PATTERN.test(text) || LOWERCASE_SYMBOL_PATTERN.test(text) || text.length > 150)
  ) {
    return {
      code,
      message: vi
        ? 'Robot gặp sự cố trong quá trình thực hiện thao tác này. Vui lòng kiểm tra thiết bị và thử chạy lại.'
        : 'The robot encountered a technical issue while running this step. Please check the device and try again.',
    };
  }

  return { code, message: prefixed?.[2]?.trim() || text };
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
