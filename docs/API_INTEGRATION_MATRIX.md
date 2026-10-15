# HSMIBot - Ma trận tích hợp API (Web vs Mobile)

> **Cập nhật lần cuối:** 15/10/2026  
> **Notion Tracker Database:** [HSMIBot - Theo dõi Tích hợp API](https://app.notion.com/p/SEP490-3b8a933fe17480deb325f47e2f3af333)

---

## 1. Nguyên tắc khác biệt giữa Web và Mobile

Backend HSMIBot hỗ trợ đa nền tảng với các cơ chế riêng biệt theo header `X-Client-Type`:

| Tiêu chí | Web Client (`web`) | Mobile Client (`mobile`) |
| :--- | :--- | :--- |
| **Header phân biệt** | `X-Client-Type: web` (hoặc mặc định) | `X-Client-Type: mobile` (bắt buộc) |
| **Refresh Token Storage** | Trình duyệt tự lưu qua **HttpOnly Cookie** (`hsmibot_refresh`) | Native app tự lưu vào Secure Storage (Keychain / EncryptedSharedPreferences) |
| **Payload `/api/auth/login`** | Trả về Access Token qua JSON, Refresh Token tự set vào Cookie | Trả về cả Access Token và `refreshToken` trong JSON body |
| **Payload `/api/auth/refresh`** | Body rỗng `{}` (BE đọc cookie) | Gửi body `{ "refreshToken": "<token>" }` |
| **Payload `/api/auth/logout`** | Body rỗng `{}` (BE xóa cookie) | Gửi body `{ "refreshToken": "<token>" }` |
| **Bảo vệ CSRF / Origin** | Kiểm tra `Origin` khớp `AUTH_ALLOWED_ORIGINS` | Không ràng buộc Origin browser |

---

## 2. Bảng theo dõi tiến độ chi tiết theo từng Phân hệ Backend

### Phân hệ 1: Xác thực & Phiên làm việc (Authentication)

| STT | Chức năng | Method | Endpoint | Yêu cầu Auth | Web Status | Mobile Status | Ghi chú & Đặc tả kỹ thuật |
| :---: | :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| 1 | **Đăng ký tài khoản** | `POST` | `/api/auth/register` | Public | **Đã tích hợp** | *Chưa làm* | Form 4 trường: `email`, `password`, `fullName`, `phone`. Sinh OTP qua email. |
| 2 | **Đăng nhập** | `POST` | `/api/auth/login` | Public | **Đã tích hợp** | *Chưa làm* | Body: `{ email, password }`. Cấp Access JWT và cookie HttpOnly `hsmibot_refresh` (Web) hoặc JSON refreshToken (Mobile). |
| 3 | **Đăng nhập bằng Google** | `POST` | `/api/auth/google` | Public | **Đã tích hợp** | *Chưa làm* | Body: `{ idToken }`. Kiểm chứng RS256, audience, email_verified. Tự sinh tài khoản hoặc cấp phiên HSMIBot. Báo 409 nếu cần liên kết. |
| 4 | **Cấp mới JWT (Refresh)** | `POST` | `/api/auth/refresh` | Cookie / Body | **Đã tích hợp** | *Chưa làm* | Web gửi body `{}`. Xoay vòng refresh token, phát hiện token reuse sẽ thu hồi toàn bộ phiên. |
| 5 | **Đăng xuất** | `POST` | `/api/auth/logout` | Cookie / Body | **Đã tích hợp** | *Chưa làm* | Web gửi body `{}`. Xóa cookie HttpOnly `hsmibot_refresh` và thu hồi session. |
| 6 | **Đăng xuất tất cả thiết bị** | `POST` | `/api/auth/logout-all` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Thu hồi toàn bộ refresh session của tài khoản trên mọi thiết bị. |
| 7 | **Yêu cầu gửi lại OTP email** | `POST` | `/api/auth/email/otp/request` | Public | **Đã tích hợp** | *Chưa làm* | BE đã có. Đã tích hợp màn hình OTP sau đăng ký. Giới hạn 5 lần/email/giờ và 30 lần/IP/giờ, cooldown đếm ngược 60s. |
| 8 | **Xác thực mã OTP email** | `POST` | `/api/auth/email/verify` | Public | **Đã tích hợp** | *Chưa làm* | BE đã có. Đã tích hợp form nhập mã OTP 6 số để kích hoạt tài khoản thành ACTIVE ngay sau đăng ký. |

---

### Phân hệ 2: Tài khoản & Hồ sơ (Accounts)

| STT | Chức năng | Method | Endpoint | Yêu cầu Auth | Web Status | Mobile Status | Ghi chú & Đặc tả kỹ thuật |
| :---: | :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| 9 | **Lấy thông tin tài khoản hiện tại** | `GET` | `/api/accounts/me` | Bearer JWT | **Đã tích hợp** | *Chưa làm* | Lấy từ `sub` JWT. Trả về `accountId, email, fullName, phone, avatarUrl, status, emailVerified, hasPassword, createdAt, updatedAt`. |
| 10 | **Cập nhật profile** | `PUT` | `/api/accounts/me` | Bearer JWT | **Đã tích hợp** | *Chưa làm* | Body: `{ fullName, phone, avatarUrl }`. Không cho sửa email, status, password, role. |
| 11 | **Liên kết Google với tài khoản** | `POST` | `/api/accounts/me/identities/google` | Bearer JWT | **Đã tích hợp** | *Chưa làm* | Body: `{ idToken, currentPassword }`. Yêu cầu mật khẩu hiện tại để xác thực chủ tài khoản. |
| 12 | **Đổi mật khẩu** | `PUT` | `/api/accounts/me/password` | Bearer JWT | **Đã tích hợp** | *Chưa làm* | Body: `{ currentPassword, newPassword }`. Thu hồi toàn bộ refresh session, xóa cookie, yêu cầu đăng nhập lại. |

---

### Phân hệ 3: Quản lý Nhà & Thành viên (House Management)

| STT | Chức năng | Method | Endpoint | Yêu cầu Auth | Web Status | Mobile Status | Ghi chú & Đặc tả kỹ thuật |
| :---: | :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| 13 | **Tạo nhà mới** | `POST` | `/api/houses` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Tạo House, gán quyền OWNER và AwayMode mặc định tắt trong cùng transaction. |
| 14 | **Danh sách nhà của tôi** | `GET` | `/api/houses` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Trả về danh sách các nhà mà tài khoản có membership ACTIVE kèm phân trang. |
| 15 | **Xem chi tiết nhà** | `GET` | `/api/houses/{houseId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Xem chi tiết thông tin nhà và quyền (membership) của người gọi (OWNER hoặc MEMBER). |
| 16 | **Cập nhật thông tin nhà** | `PUT` | `/api/houses/{houseId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Cập nhật tên nhà, địa chỉ, mô tả. |
| 17 | **Danh sách thành viên** | `GET` | `/api/houses/{houseId}/members` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. MEMBER chỉ thấy ACTIVE; OWNER có thể lọc theo trạng thái ACTIVE/LEFT/REMOVED. |
| 18 | **Tạo thành viên chưa có Account** | `POST` | `/api/houses/{houseId}/members` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Thêm thành viên gia đình (chưa có tài khoản) với role MEMBER. |
| 19 | **Xem chi tiết thành viên** | `GET` | `/api/houses/{houseId}/members/{memberId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. OWNER xem mọi thành viên; MEMBER xem các thành viên ACTIVE trong cùng nhà. |
| 20 | **Sửa tên hiển thị thành viên** | `PUT` | `/api/houses/{houseId}/members/{memberId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. OWNER sửa được mọi thành viên; MEMBER chỉ được đổi tên hiển thị của chính mình. |
| 21 | **Xóa thành viên khỏi nhà** | `DELETE` | `/api/houses/{houseId}/members/{memberId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Soft delete chuyển trạng thái REMOVED, vô hiệu hóa face profile nhưng giữ lịch sử. |
| 22 | **Rời khỏi nhà** | `POST` | `/api/houses/{houseId}/members/me/leave` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Thành viên tự rời nhà chuyển trạng thái thành LEFT. Bảo vệ OWNER không được rời. |
| 23 | **Xem cấu hình Away Mode** | `GET` | `/api/houses/{houseId}/away-mode` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Xem cấu hình chế độ vắng nhà (bật/tắt, khung giờ, múi giờ, phát hiện chuyển động/đột nhập/hỏa hoạn). |
| 24 | **Cập nhật Away Mode** | `PUT` | `/api/houses/{houseId}/away-mode` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Cập nhật thiết lập vắng nhà và các cờ cảnh báo an ninh. |
| 25 | **Xem danh mục chỉ số cảm biến** | `GET` | `/api/houses/{houseId}/sensor-metrics` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Danh mục chỉ số cảm biến phần cứng được hỗ trợ (nhiệt độ, khói,...). |
| 26 | **Xem ngưỡng cảnh báo cảm biến** | `GET` | `/api/houses/{houseId}/sensor-thresholds` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Danh sách các ngưỡng cảnh báo sớm và nguy cấp của các cảm biến trong nhà. |
| 27 | **Cấu hình ngưỡng cảm biến** | `PUT` | `/api/houses/{houseId}/sensor-thresholds/{metricType}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Thiết lập ngưỡng cảnh báo (warningThreshold, criticalThreshold, unit). |

---

### Phân hệ 4: Lời mời tham gia Nhà (Invitations)

| STT | Chức năng | Method | Endpoint | Yêu cầu Auth | Web Status | Mobile Status | Ghi chú & Đặc tả kỹ thuật |
| :---: | :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| 28 | **Mời thành viên vào nhà** | `POST` | `/api/houses/{houseId}/invitations` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Gửi lời mời qua email, hạn 7 ngày. Hỗ trợ liên kết tài khoản vào hồ sơ có sẵn. |
| 29 | **Danh sách lời mời của nhà** | `GET` | `/api/houses/{houseId}/invitations` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Xem danh sách các lời mời đã phát ra và trạng thái. |
| 30 | **Danh sách lời mời gửi đến tôi** | `GET` | `/api/houses/invitations/me` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Người dùng xem các lời mời gia nhập nhà gửi tới email của mình. |
| 31 | **Chấp nhận lời mời** | `POST` | `/api/houses/invitations/{invitationId}/accept` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chấp nhận lời mời để kích hoạt tư cách thành viên ACTIVE trong nhà. |
| 32 | **Từ chối lời mời** | `POST` | `/api/houses/invitations/{invitationId}/reject` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Người nhận từ chối lời mời gia nhập nhà. |
| 33 | **Thu hồi lời mời** | `POST` | `/api/houses/{houseId}/invitations/{invitationId}/revoke` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Thu hồi lời mời đang chờ xử lý. |
| 34 | **Gửi lại email lời mời** | `POST` | `/api/houses/{houseId}/invitations/{invitationId}/resend-email` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Gửi lại email lời mời qua SMTP (cooldown 60s, tối đa 5 lần/giờ). |

---

### Phân hệ 5: Hồ sơ khuôn mặt riêng tư (Face Profiles)

| STT | Chức năng | Method | Endpoint | Yêu cầu Auth | Web Status | Mobile Status | Ghi chú & Đặc tả kỹ thuật |
| :---: | :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| 35 | **Tạo hồ sơ khuôn mặt** | `POST` | `/api/houses/{houseId}/members/{memberId}/face-profile` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Khởi tạo FaceProfile cho thành viên ở trạng thái PENDING. |
| 36 | **Xem hồ sơ & ảnh khuôn mặt** | `GET` | `/api/houses/{houseId}/members/{memberId}/face-profile` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Xem trạng thái hồ sơ khuôn mặt và metadata các ảnh đã tải lên. |
| 37 | **Bật/tắt hồ sơ khuôn mặt** | `PUT` | `/api/houses/{houseId}/members/{memberId}/face-profile/status` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Kích hoạt ACTIVE (yêu cầu ít nhất 1 ảnh hợp lệ) hoặc tắt INACTIVE. |
| 38 | **Tải lên ảnh khuôn mặt riêng tư** | `POST` | `/api/houses/{houseId}/members/{memberId}/face-profile/images` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Multipart file JPEG/PNG, tối đa 5MB, tối đa 5 ảnh. Mã hóa và lưu trữ cục bộ bảo mật. |
| 39 | **Tải/xem ảnh khuôn mặt riêng tư** | `GET` | `/api/houses/{houseId}/members/{memberId}/face-profile/images/{imageId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Trả về nhị phân ảnh được bảo vệ bằng Bearer JWT, Cache-Control: no-store. |
| 40 | **Xóa ảnh khuôn mặt** | `DELETE` | `/api/houses/{houseId}/members/{memberId}/face-profile/images/{imageId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Phản hồi 202 Accepted, chặn truy cập ngay và đưa vào hàng đợi dọn dẹp vật lý an toàn. |

---

### Phân hệ 6: Bản đồ Robot & Vùng điểm (Mapping)

| STT | Chức năng | Method | Endpoint | Yêu cầu Auth | Web Status | Mobile Status | Ghi chú & Đặc tả kỹ thuật |
| :---: | :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| 41 | **Import bản đồ Robot** | `POST` | `/api/houses/{houseId}/map/import` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Import bundle bản đồ robot: pgmFile, mapYaml, endpointsYaml, zonesYaml. Tạo ảnh PNG xem trước. |
| 42 | **Xem thông tin bản đồ nhà** | `GET` | `/api/houses/{houseId}/map` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Xem metadata bản đồ (resolution, origin, width, height, robotMapKey, frameId, imageUrl). |
| 43 | **Đổi tên bản đồ** | `PUT` | `/api/houses/{houseId}/map` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Đổi tên hiển thị mapName của bản đồ. |
| 44 | **Tải ảnh PNG bản đồ bảo mật** | `GET` | `/api/houses/{houseId}/map/image` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Trả về file PNG sinh từ PGM, yêu cầu Bearer JWT, Cache-Control: no-store. |
| 45 | **Xuất bundle cấu hình robot (ZIP)** | `GET` | `/api/houses/{houseId}/map/export` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Xuất file ZIP chứa endpoints.yaml và zones.yaml mới nhất theo cấu hình DB. |
| 46 | **Danh sách vùng (Zones)** | `GET` | `/api/houses/{houseId}/map/zones` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Lấy toàn bộ danh sách các vùng hoạt động (zoneKey, polygon, wallFollowingEnabled). |
| 47 | **Tạo vùng mới trong bản đồ** | `POST` | `/api/houses/{houseId}/map/zones` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Tạo vùng polygon mới, kiểm tra tính lồi (convex) và chống đè diện tích (overlap). |
| 48 | **Xem chi tiết vùng Zone** | `GET` | `/api/houses/{houseId}/map/zones/{zoneId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Xem chi tiết thông tin và tọa độ polygon của 1 Zone. |
| 49 | **Cập nhật vùng Zone** | `PUT` | `/api/houses/{houseId}/map/zones/{zoneId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Cập nhật tên, polygon tọa độ, tùy chọn wall-following. |
| 50 | **Xóa vùng Zone** | `DELETE` | `/api/houses/{houseId}/map/zones/{zoneId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Xóa Zone (chặn nếu đang được tham chiếu bởi nhiệm vụ/robot). |
| 51 | **Danh sách điểm Waypoint** | `GET` | `/api/houses/{houseId}/map/endpoints` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Xem toàn bộ danh sách các điểm định vị trong bản đồ (endpointKey, tọa độ x, y, yaw). |
| 52 | **Tạo điểm Waypoint mới** | `POST` | `/api/houses/{houseId}/map/endpoints` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Tạo điểm Waypoint mới với tọa độ (x, y, yaw) nằm trong giới hạn bản đồ. |
| 53 | **Xem chi tiết điểm Waypoint** | `GET` | `/api/houses/{houseId}/map/endpoints/{endpointId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Xem thông tin tọa độ chi tiết của một điểm Waypoint. |
| 54 | **Cập nhật điểm Waypoint** | `PUT` | `/api/houses/{houseId}/map/endpoints/{endpointId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Cập nhật tên và tọa độ vị trí điểm. |
| 55 | **Xóa điểm Waypoint** | `DELETE` | `/api/houses/{houseId}/map/endpoints/{endpointId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Xóa điểm Waypoint (chặn nếu điểm đang nằm trong nhóm Endpoint Group). |
| 56 | **Danh sách nhóm điểm (Groups)** | `GET` | `/api/houses/{houseId}/map/endpoint-groups` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Xem danh sách các nhóm điểm tuần tra/lộ trình và danh sách ID các điểm bên trong. |
| 57 | **Tạo nhóm điểm tuần tra mới** | `POST` | `/api/houses/{houseId}/map/endpoint-groups` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Tạo nhóm điểm tuần tra mới (khởi tạo rỗng). |
| 58 | **Xem chi tiết nhóm điểm** | `GET` | `/api/houses/{houseId}/map/endpoint-groups/{groupId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Xem thông tin chi tiết và danh sách các Endpoint ID theo thứ tự. |
| 59 | **Cập nhật thông tin nhóm điểm** | `PUT` | `/api/houses/{houseId}/map/endpoint-groups/{groupId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Cập nhật tên và mô tả nhóm điểm. |
| 60 | **Xóa nhóm điểm tuần tra** | `DELETE` | `/api/houses/{houseId}/map/endpoint-groups/{groupId}` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Xóa nhóm điểm (không xóa các điểm Endpoint thành viên). |
| 61 | **Gán & sắp xếp điểm trong nhóm** | `PUT` | `/api/houses/{houseId}/map/endpoint-groups/{groupId}/members` | Bearer JWT | *Chưa làm* | *Chưa làm* | BE đã có. Chỉ OWNER. Gán và sắp xếp thứ tự lộ trình các điểm Waypoint vào nhóm Endpoint Group. |

---

### Phân hệ tiếp theo chuẩn bị phát triển ở Backend:
- **Workflow & Mission:** Tạo lịch trình, executor nhiệm vụ robot, dispatch tuần tra.
- **Robot Management & Telemetry:** Khai báo phần cứng, đo đạc cảm biến thời gian thực.
- **Alert & Media:** Cảnh báo an ninh tức thì, lưu trữ sự kiện, video streaming WebRTC/ROS2.
