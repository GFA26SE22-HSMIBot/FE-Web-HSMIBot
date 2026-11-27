# HSMIBot OS — Product Requirements Document (PRD)

> **Dự án:** HSMIBot — Autonomous Smart Butler & Home Inspection Robot  
> **Phân hệ:** Web Application (`FE-Web-HSMIBot/web`)  
> **Cập nhật:** 2026-11-11  
> **Đối tượng tài liệu:** Hội đồng đồ án tốt nghiệp SEP490, Nhóm phát triển, và các AI Coding Assistants.

---

## 1. Tổng quan Sản phẩm (Product Overview)

**HSMIBot** là hệ thống robot quản gia thông minh phục vụ tuần tra an ninh, phát hiện nguy cơ cháy nổ, nhận diện người lạ/người thân và giám sát không gian nhà ở tự động.

Phân hệ **FE Web (`HSMIBot OS`)** là cổng điều hành tập trung (Web Portal) trên nền tảng đám mây, cho phép gia chủ giám sát toàn bộ hoạt động của Robot theo thời gian thực, lập bản đồ không gian, thiết kế lịch trình tuần tra, quản lý bằng chứng an ninh hình ảnh/video và nhận cảnh báo khẩn cấp tức thì.

---

## 2. Đối tượng Người dùng & Phân quyền (User Personas & Roles)

Hệ thống phân định nghiêm ngặt quyền hạn theo mô hình RBAC kết hợp House Membership:

| Vai trò | Mã quyền | Quyền hạn và Trách nhiệm chính |
| :--- | :---: | :--- |
| **Chủ nhà (Homeowner)** | `OWNER` | - Toàn quyền cấu hình ngôi nhà, thêm/xóa thành viên gia đình, mời qua email.<br>- Quản lý và kích hoạt bản đồ nhà (`Active Map`), lập bản đồ mới với SLAM.<br>- Thiết lập điểm an ninh (`Endpoints`), vùng tuần tra (`Zones`), kịch bản (`Workflows`).<br>- Khởi động/Hủy nhiệm vụ tuần tra, điều khiển Robot thủ công (`Teleop`), nút dừng khẩn cấp (`E-Stop`).<br>- Quản lý hồ sơ khuôn mặt gia đình, xóa bản sao ảnh/video trên máy chủ đám mây. |
| **Thành viên gia đình (Member)** | `MEMBER` | - Giám sát camera trực tiếp (`Live Stream`), theo dõi tọa độ robot trên bản đồ.<br>- Xem danh sách bản ghi hình ảnh, video an ninh và tải về máy cá nhân.<br>- Nhận thông báo sự cố tức thời (Báo cháy, rò rỉ khí gas, phát hiện người lạ).<br>- Yêu cầu Robot thực thi các kịch bản tuần tra có sẵn (không được chỉnh sửa kịch bản gốc). |
| **Quản trị hệ thống (System Admin)** | `ADMIN` | - Quản lý tài khoản toàn hệ thống, theo dõi nhật ký hoạt động tổng quát.<br>- *Lưu ý:* Admin hệ thống **không** được can thiệp vào dữ liệu riêng tư bên trong ngôi nhà của gia chủ. |

### 2.1. Chiến Lược Phân Bổ Nền Tảng (Platform Partitioning Strategy)

Hệ thống được thiết kế theo kiến trúc phân tách ranh giới rõ ràng giữa 2 nền tảng Web và Mobile App:

| Nền Tảng (Platform) | Đối tượng Phục vụ | Trọng tâm Chức năng (Focus & Scope) |
| :--- | :--- | :--- |
| **Web Portal (`FE-Web-HSMIBot`)** | **Chủ nhà (`OWNER`)** & Admin hệ thống | **Trung tâm Điều phối Kỹ thuật Cao:**<br>- Tạo và quản lý thông tin ngôi nhà, chuyển giao quyền sở hữu.<br>- Xưởng quét bản đồ SLAM Mapping Studio thời gian thực.<br>- Cấu hình không gian: Đa bản đồ (Multi-Map), điểm an ninh (Endpoints), phân vùng tuần tra (Zones).<br>- Soạn thảo kịch bản tuần tra đa bước phức tạp (Workflow Builder: `MOVE_TO_POINT`, `PATROL_ZONE`, `CHECK_IF`, `WAIT`).<br>- Lập lịch trình tự động (Patrol Scheduler).<br>- Mời, đổi tên, loại thành viên và **cấu hình chính sách phân quyền cho MEMBER (`HouseAccessPolicy`)**.<br>- Quản lý hồ sơ nhận diện khuôn mặt người thân và đồng bộ SSD Robot. |
| **Mobile App (Ứng dụng Di động)** | **Thành viên gia đình (`MEMBER`)** | **Ứng dụng Tiêu dùng Tiện lợi Hàng ngày:**<br>- Nhận thông báo đẩy (Push Notifications) khẩn cấp khi phát hiện cháy, rò rỉ khí gas, hoặc người lạ.<br>- Xem luồng video MJPEG trực tiếp từ camera Robot (nếu Owner cấp quyền `memberLiveViewEnabled`).<br>- Xem và tải ảnh chụp bằng chứng, clip video 10s (nếu Owner cấp quyền `memberMediaEnabled`).<br>- Theo dõi nhật ký tuần tra và sự cố (nếu Owner cấp quyền `memberHistoryEnabled`).<br>- Kích hoạt nhanh các kịch bản tuần tra định sẵn (Quick Presets) bằng một chạm.<br>- *Lưu ý:* Thành viên trên Mobile App **không** can thiệp vào bản đồ, không chỉnh sửa kịch bản, và không thay đổi chính sách của ngôi nhà. |

---

## 3. Các Phân hệ Chức năng Cốt lõi (Core Functional Requirements)

### 3.1. Xác thực & Tài khoản (Authentication & Security)
- **Đăng ký / Đăng nhập mật khẩu:** Xác thực email qua mã OTP 6 chữ số gửi từ SMTP backend. Mật khẩu mã hóa BCrypt cost 12, kiểm tra chặt chẽ độ dài Unicode và byte limit (tối đa 72 bytes).
- **Google OAuth Login:** Tích hợp Google Identity Services (GSI), kiểm chứng JWT RS256 có signed claim `email_verified=true` từ máy chủ backend. Không tự động liên kết tài khoản nếu chưa xác thực mật khẩu.
- **Bảo mật phiên đăng nhập:** Access token JWT thời hạn 15 phút. Refresh token lưu trữ độc quyền trong HttpOnly Cookie (`hsmibot_refresh`), tự động xoay vòng phiên (Token Rotation) chống Replay Attack.

### 3.2. Giám sát Trực tiếp & Điều khiển Robot (Live Camera & Teleoperation)
- **Truyền hình ảnh thời gian thực:** Stream hình ảnh MJPEG tốc độ cao từ camera Robot với xử lý giải mã frame chuẩn multipart boundary.
- **Điều khiển di chuyển (Teleop):** Bàn phím điều khiển 4 hướng chuẩn công nghiệp (W/A/S/D hoặc nút bấm giữ-để-chạy), giới hạn trần tốc độ an toàn $0.05 - 0.20\text{ m/s}$, tốc độ quay $0.10 - 0.50\text{ rad/s}$.
- **Cơ chế an toàn (Safety Lease):** Bắt buộc có nút Dừng phần mềm và Dừng khẩn cấp (**Emergency E-Stop**); tự động dừng khi mất kết nối mạng hoặc mất tiêu điểm tab (blur).

### 3.3. Thư viện Bằng chứng Ảnh & Video Độc lập (Independent Captures Gallery)
- **Quản lý Media:** Lưu trữ các khoảnh khắc chụp ảnh độc lập, video tuần tra 10s và clip ghi nhận tự động từ Robot. Phân biệt rõ bản lưu cục bộ trên Robot (`LOCAL_READY`) và bản sao lưu trên Cloud VPS (`AVAILABLE`).
- **Giao diện phân trang 4x4:** Hiển thị 16 bản ghi trên một trang, hỗ trợ tùy chọn hiển thị 16 / 32 / 48 hoặc chuyển chế độ Dạng lưới (Grid) / Dạng bảng (Table).
- **Bộ lọc thông minh:** Lọc theo Định dạng (`Tất cả`, `Hình ảnh`, `Video 10s`), Trạng thái (`Đã sao lưu đám mây`, `Đã lưu trên Robot`, `Đang chờ xử lý`, `Đã hủy`) và khoảng thời gian tùy chọn.
- **Trải nghiệm 0ms & Skeleton Loader:** Áp dụng SWR In-Memory Caching và Prefetching ngầm. Khi mở trang, hiển thị 16 khung xương Skeleton lướt bóng shimmer, không bao giờ xuất hiện chớp nháy "Chưa có dữ liệu".
- **Xem chi tiết & Tải về:** Trình xem media toàn màn hình độ phân giải gốc, phát video trực tiếp qua CDN bảo mật, tải file về máy tính một chạm.

### 3.4. Quản lý Bản đồ Đa tầng (Multi-Map House V63)
- **Hỗ trợ đa bản đồ:** Một ngôi nhà có thể lưu trữ nhiều bản đồ tương ứng với các tầng hoặc khu vực khác nhau.
- **Bản đồ hoạt động (`Active Map`):** Robot chỉ hoạt động trên một bản đồ chính xác tại một thời điểm. Mọi tác vụ điều hướng, di chuyển mục tiêu (`Direct Goal`) và đặt tọa độ ban đầu (`Initial Pose`) đều bắt buộc kiểm tra `ACTIVE_MAP_NOT_SET` và `ROBOT_MAP_MISMATCH`.
- **Hiển thị trực quan Canvas 2D:** Kết xuất bản đồ chiếm dụng (Occupancy Grid PGM) kèm siêu dữ liệu YAML (origin, resolution), vẽ vị trí và hướng nhìn Robot ($x, y, \text{yaw}$) theo thời gian thực.

### 3.5. Xưởng Tạo Bản đồ Thời gian Thực (Mapping Studio / SLAM)
- **Điều khiển quét SLAM:** Khởi tạo tiến trình quét bản đồ Cartographer/SLAM Toolbox trực tiếp từ giao diện Web.
- **Xem trước bản đồ trực tiếp:** Xem trước bản đồ đang quét theo thời gian thực qua giao thức nén PGM.
- **Lưu và kích hoạt bản đồ:** Lưu trữ gói bundle bản đồ và kích hoạt vào ngôi nhà thông qua giao thức kiểm soát một giao dịch an toàn (`OPERATION_APPLY_MAP`).

### 3.6. Điều phối Quy trình & Lịch Tuần tra (Workflows & Missions)
- **Bộ soạn thảo kịch bản (Workflow Builder):** Cho phép ghép nối các bước tuần tra trực quan gồm:
  - `MOVE_TO_POINT`: Di chuyển tới vị trí đích với hạn chót Nav2 từ $1..600\text{ s}$ (mặc định 600s).
  - `PATROL_ZONE`: Tuần tra tuần tự hoặc ngẫu nhiên trong một vùng an ninh ($1..120\text{ s}$/chặng).
  - `CHECK_IF`: Rẽ nhánh logic kiểm tra điều kiện an toàn (nhiệt độ, rò rỉ khí gas).
  - `WAIT`: Chờ tại chỗ theo khoảng thời gian xác định.
- **Theo dõi tiến độ nhiệm vụ:** Giám sát tiến độ thực thi từng bước ($n/m$ steps), xem kết quả `STEP_RESULT` và hỗ trợ hủy nhiệm vụ an toàn (`CANCEL`).

### 3.7. Nhận diện Khuôn mặt & An toàn Gia đình (Face Profiles & Family Space)
- **Hồ sơ thành viên:** Quản lý danh sách người thân trong gia đình, tải lên ảnh chân dung mẫu.
- **Đồng bộ AI SSD:** Tự động tạo hash nhận diện và đồng bộ kho ảnh xuống ổ SSD của Robot để AI nhận diện khuôn mặt ngoại tuyến (Offline Face Recognition) không phụ thuộc đường truyền Internet.

### 3.8. Giám sát Cảm biến Môi trường & Báo động Khẩn cấp (Environment & Incidents)
- **Đo lường thời gian thực:** Cảm biến chất lượng không khí MQ-2 (khói/gas), MQ-135 (chất lượng không khí), nhiệt độ (°C) và độ ẩm (%).
- **Phân loại trạng thái cảm biến:** Phân loại rõ ràng `LIVE` (dữ liệu tươi), `STALE` (dữ liệu cũ quá hạn), `UNAVAILABLE` (mất tín hiệu).
- **Cảnh báo đa cấp:** Phân loại sự cố `CRITICAL` (Cháy, Xâm nhập ban đêm) và `WARNING` (Chướng ngại vật, Khí bất thường) kèm âm thanh cảnh báo và thông báo nổi tức thời.
- **Trung tâm Nhật ký sự cố & Cảnh báo (Dạng Card 4x6):**
  - Hiển thị danh sách cảnh báo theo dạng lưới Card **24 card / trang (4 cột x 6 hàng)** có phân trang, kèm ảnh/video xem trước trực tiếp trên mỗi card.
  - Bỏ tab Lịch sử gửi thông báo; tập trung hoàn toàn vào trải nghiệm xem và xử lý cảnh báo cho chủ nhà.
  - Bấm vào card tự động đánh dấu **Đã đọc** và đồng bộ trạng thái đọc theo thời gian thực qua WebSocket (`/topic/houses/{houseId}/alerts`) tới mọi thiết bị (Web & Mobile).
  - **Modal chi tiết 2 cột (Split-View):** Trình chiếu ảnh/video bằng chứng kích thước lớn bên trái (hỗ trợ bấm phóng to toàn màn hình Lightbox) và thông tin sự cố gọn gàng bên phải, sử dụng 100% thuật ngữ phổ thông (không hiển thị ID/mã kỹ thuật).
- **Ngăn kéo Thông báo nhanh (Notifications Drawer):**
  - Hỗ trợ nút **Đọc tất cả**, bấm vào thông báo chuyển thẳng đến chi tiết sự cố, phân trang 10 mục với nút **"Xem thông báo trước đó"** ở lần đầu và tự động tải thêm khi cuộn (Infinite Scroll).

---

## 4. Yêu cầu Phi chức năng (Non-Functional Requirements)

1. **Tốc độ phản hồi (High Performance):**
   - Chuyển đổi tab và trang danh sách trong vòng **0ms** nhờ bộ đệm SWR In-Memory.
   - Thời gian tải trang ban đầu (First Contentful Paint) $< 1.2\text{ s}$.
2. **Khả năng tương thích (Compatibility):**
   - Chạy mượt mà trên các trình duyệt hiện đại: Google Chrome, Microsoft Edge, Safari, Firefox.
   - Giao diện đáp ứng (Responsive) hoàn hảo trên cả màn hình Desktop, Laptop và Tablet.
3. **Đa ngôn ngữ (i18n):**
   - Hỗ trợ đầy đủ song ngữ **Tiếng Việt (VI)** và **Tiếng Anh (EN)**. Mặc định là Tiếng Việt, cho phép chuyển đổi tức thì không cần tải lại trang.
4. **An toàn phần cứng & Tin cậy (Safety & Reliability):**
   - Tuyệt đối không gửi lệnh điều khiển chồng chéo lên Robot.
   - Khi mạng mất kết nối hoặc server gặp sự cố, giao diện phải hiển thị thông báo lỗi rõ ràng và khóa nút bấm để bảo vệ Robot không bị mất kiểm soát.
