# HSMIBot - Ma trận tích hợp API (Web vs Mobile)

> **Cập nhật lần cuối:** 12/10/2026  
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

## 2. Bảng theo dõi tiến độ chi tiết

### Phân hệ 1: Xác thực & Phiên làm việc (Authentication)

| STT | Chức năng | Method | Endpoint | Yêu cầu Auth | Web Status | Mobile Status | Đặc tả Web | Đặc tả Mobile |
| :---: | :--- | :---: | :--- | :---: | :---: | :---: | :--- | :--- |
| 1 | **Đăng ký tài khoản** | `POST` | `/api/auth/register` | Public | **Đã tích hợp** | *Chưa làm* | Form 4 trường: `email`, `password`, `fullName`, `phone`. Sinh OTP qua email. | Giống Web, có thể gọi trực tiếp. |
| 2 | **Đăng nhập** | `POST` | `/api/auth/login` | Public | **Đã tích hợp** | *Chưa làm* | Body: `{ email, password }`. Cấp Access JWT và cookie HttpOnly `hsmibot_refresh`. | Body: `{ email, password }`. Nhận Access JWT + `refreshToken` trong response JSON. |
| 3 | **Đăng nhập bằng Google** | `POST` | `/api/auth/google` | Public | **Đã tích hợp** | *Chưa làm* | Body: `{ idToken }`. Kiểm chứng RS256, audience, email_verified. Tự sinh tài khoản hoặc đổi phiên HSMIBot. Báo 409 nếu cần liên kết. | Gửi Google ID token lấy từ Google Sign-In SDK di động, nhận JWT + `refreshToken`. |
| 4 | **Cấp mới JWT (Refresh)** | `POST` | `/api/auth/refresh` | Cookie / Body | **Đã tích hợp** | *Chưa làm* | Body: `{}`. Tự động xoay vòng refresh token qua cookie, chặn reuse token. | Body: `{ "refreshToken": "..." }`. Xoay vòng token trong app. |
| 5 | **Đăng xuất** | `POST` | `/api/auth/logout` | Cookie / Body | **Đã tích hợp** | *Chưa làm* | Body: `{}`. Xóa cookie `hsmibot_refresh` và thu hồi session. | Body: `{ "refreshToken": "..." }`. Thu hồi session tại BE. |

---

### Phân hệ 2: Tài khoản & Hồ sơ (Accounts)

| STT | Chức năng | Method | Endpoint | Yêu cầu Auth | Web Status | Mobile Status | Đặc tả Web | Đặc tả Mobile |
| :---: | :--- | :---: | :--- | :---: | :---: | :---: | :--- | :--- |
| 5 | **Lấy thông tin tài khoản hiện tại** | `GET` | `/api/accounts/me` | Bearer JWT | **Đã tích hợp** | *Chưa làm* | Lấy từ `sub` JWT. Trả về `accountId, email, fullName, phone, avatarUrl, status, emailVerified, hasPassword, createdAt, updatedAt`. | Giống Web, nhận JWT từ Bearer. |
| 6 | **Cập nhật profile** | `PUT` | `/api/accounts/me` | Bearer JWT | **Đã tích hợp** | *Chưa làm* | Body: `{ fullName, phone, avatarUrl }`. Không cho sửa email, status, password, role. | Giống Web. |
| 7 | **Liên kết Google với tài khoản** | `POST` | `/api/accounts/me/identities/google` | Bearer JWT | **Đã tích hợp** | *Chưa làm* | Body: `{ idToken, currentPassword }`. Yêu cầu mật khẩu hiện tại để xác thực chủ tài khoản. | Giống Web. |
| 8 | **Đổi mật khẩu** | `PUT` | `/api/accounts/me/password` | Bearer JWT | **Đã tích hợp** | *Chưa làm* | Body: `{ currentPassword, newPassword }`. Thu hồi toàn bộ refresh session, xóa cookie, yêu cầu đăng nhập lại. | Body: `{ currentPassword, newPassword }`. Thu hồi token, đăng xuất khỏi app. |

---

### Phân hệ tiếp theo chuẩn bị triển khai
- **House Management:** Quản lý nhà, thành viên (`OWNER` / `MEMBER`), chia sẻ quyền.
- **Mapping:** Bản đồ robot, vị trí trạm sạc, vùng dọn dẹp.
- **Workflow & Mission:** Tạo lịch trình, điều khiển nhiệm vụ robot.
- **Alert & Media:** Cảnh báo an ninh, truyền hình ảnh/video robot.
