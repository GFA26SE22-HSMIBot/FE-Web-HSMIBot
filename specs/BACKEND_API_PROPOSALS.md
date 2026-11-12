# HSMIBot — Đề Xuất Nâng Cấp API Backend (BE API Proposals)

> **Dự án:** HSMIBot — Autonomous Smart Butler & Home Inspection Robot  
> **Tài liệu:** Đề xuất kỹ thuật & Kiến trúc API Backend phục vụ phân quyền riêng và Mobile App  
> **Cập nhật:** 2026-11-12  
> **Trạng thái:** Bản đề xuất thiết kế để xem xét và triển khai  

---

## 1. Hiện Trạng Phân Quyền Tại Backend (`BE-HSMIBot`)

### 1.1. Kết quả kiểm tra mã nguồn thực tế
Sau khi rà soát toàn bộ thực thể, repository và controller tại `BE-HSMIBot`, **hệ thống hiện tại đang áp dụng PHÂN QUYỀN CHUNG (Global / Shared Policy per House), CHƯA CÓ phân quyền riêng cho từng thành viên**:

1. **Bảng Cơ sở dữ liệu (`house_access_policy`):**
   - Khóa chính là `houseId` (`@Id private Long houseId;`), gắn trực tiếp vào ngôi nhà thay vì gắn vào từng `houseMemberId`.
   - Các cột cờ quyền: `member_live_view_enabled`, `member_history_enabled`, `member_media_enabled`, `revision`.
2. **Controller & Service:**
   - Endpoint: `GET /api/houses/{houseId}/access-policy` (*"Xem chính sách chung của MEMBER"*).
   - Endpoint: `PUT /api/houses/{houseId}/access-policy` (*"OWNER cập nhật chính sách MEMBER"*).
   - Logic kiểm tra quyền trong `HousePolicyService.java`:
     ```java
     public void require(Long id, Long hid, Permission permission) {
         var m = access.member(id, hid);
         if (m.getRole() == MemberRole.OWNER) return; // Chủ nhà toàn quyền
         var p = policies.findById(hid).orElseGet(() -> empty(hid)); // Tìm chính sách theo houseId chung
         boolean allowed = switch (permission) {
             case HISTORY -> p.isMemberHistoryEnabled();
             case MEDIA -> p.isMemberMediaEnabled();
             case LIVE_VIEW -> p.isMemberLiveViewEnabled();
         };
         if (!allowed) throw error(403, "HOUSE_POLICY_DENIED", "Chính sách House không cho phép thao tác này.");
     }
     ```
3. **Bảng thành viên (`house_member`):**
   - Chỉ lưu: `house_member_id`, `house_id`, `account_id`, `role` (`OWNER` | `MEMBER`), `display_name`, `status`.
   - Hoàn toàn chưa có các trường lưu quyền riêng biệt cho từng cá nhân.

---

## 2. Đề Xuất 1: Thiết Kế Kiến Trúc Phân Quyền Riêng Từng Thành Viên (Per-Member Permissions)

Để đáp ứng nghiệp vụ thực tế: **Mỗi thành viên trong nhà có các quyền hạn khác nhau** (ví dụ: Vợ/Chồng được xem Live Camera + Media; Trẻ nhỏ chỉ được xem Live Camera; Người giúp việc chỉ được xem trạng thái cơ bản), Backend cần nâng cấp như sau:

### 2.1. Cải tiến Database Schema (Chọn 1 trong 2 phương án)

#### Phương án 1 (Khuyên Dùng): Bảng riêng `house_member_access_policy`
Tách biệt rõ ràng chính sách quyền hạn của từng thành viên:
```sql
CREATE TABLE house_member_access_policy (
    house_member_id BIGINT PRIMARY KEY REFERENCES house_member(house_member_id) ON DELETE CASCADE,
    house_id BIGINT NOT NULL REFERENCES house(house_id) ON DELETE CASCADE,
    can_live_view BOOLEAN NOT NULL DEFAULT FALSE,
    can_view_media BOOLEAN NOT NULL DEFAULT FALSE,
    can_view_history BOOLEAN NOT NULL DEFAULT FALSE,
    can_dispatch_mission BOOLEAN NOT NULL DEFAULT FALSE,
    can_two_way_voice BOOLEAN NOT NULL DEFAULT FALSE,
    revision BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

#### Phương án 2: Bổ sung trực tiếp các cột quyền vào bảng `house_member`
Thêm trực tiếp vào `house_member`:
- `can_live_view BOOLEAN DEFAULT FALSE`
- `can_view_media BOOLEAN DEFAULT FALSE`
- `can_view_history BOOLEAN DEFAULT FALSE`
- `can_dispatch_mission BOOLEAN DEFAULT FALSE`

### 2.2. Danh mục API cần bổ sung ở BE cho phân quyền riêng

| Method | Endpoint | Quyền hạn | Mô tả chức năng |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/houses/{houseId}/members/{memberId}/access-policy` | `OWNER` hoặc chính Member đó | Lấy chi tiết các cờ quyền của thành viên cụ thể trong nhà. |
| `PUT` | `/api/houses/{houseId}/members/{memberId}/access-policy` | Chỉ `OWNER` | Chủ nhà bật/tắt từng quyền riêng cho thành viên cụ thể. |
| `GET` | `/api/houses/{houseId}/my-permissions` | Bất kỳ Member/Owner | Lấy trực tiếp danh sách quyền hiệu lực của tài khoản hiện tại để client (Web/App) ẩn/hiện nút tính năng. |

---

## 3. Đề Xuất 2: Danh Mục API Phục Vụ Mô Hình "Owner ở Web, Member ở Mobile App"

Ranh giới sản phẩm: **Web phục vụ Chủ nhà (`OWNER`)** điều phối kỹ thuật; **Mobile App phục vụ Thành viên (`MEMBER`)** tiêu dùng tiện lợi hàng ngày.

### 3.1. Hệ thống Thông báo đẩy (Push Notifications - Firebase Cloud Messaging)
Thành viên dùng điện thoại cần nhận thông báo đẩy tức thời khi có rò rỉ khí gas (MQ-2), khói (MQ-135), phát hiện người lạ, hoặc robot gặp sự cố.

- `POST /api/notifications/fcm/tokens`:
  - **Mô tả:** Mobile App gửi FCM Device Token lên máy chủ khi người dùng đăng nhập trên điện thoại.
  - **Body:**
    ```json
    {
      "token": "dK3...fcm_token_string",
      "platform": "ANDROID", // hoặc "IOS"
      "deviceName": "Samsung Galaxy S24"
    }
    ```
- `DELETE /api/notifications/fcm/tokens/{token}`:
  - **Mô tả:** Hủy đăng ký token khi đăng xuất app trên thiết bị để tránh gửi nhầm thông báo.

### 3.2. API Kịch bản tuần tra nhanh (Quick Presets) cho Member trên App
Trên Web, Owner dùng công cụ kéo thả tọa độ $x,y$ phức tạp. Trên Mobile App, Member chỉ cần các nút bấm tuần tra nhanh 1 chạm:
- `GET /api/houses/{houseId}/quick-actions`:
  - **Mô tả:** Trả về danh sách kịch bản tuần tra rút gọn dành cho Member (ví dụ: *"Tuần tra bếp"*, *"Kiểm tra phòng khách"*, *"Quay về dock sạc"*).
  - **Response:**
    ```json
    {
      "items": [
        {
          "workflowId": 101,
          "name": "Kiểm tra phòng bếp",
          "icon": "kitchen",
          "estimatedMinutes": 3
        }
      ]
    }
    ```
- `POST /api/houses/{houseId}/quick-actions/{workflowId}/dispatch`:
  - **Mô tả:** Member bấm 1 chạm trên điện thoại để yêu cầu Robot thực thi kịch bản có sẵn mà không cần truyền payload phức tạp.

### 3.3. API Quản lý và Thay đổi Vai trò Thành viên (Role Management)
- `PUT /api/houses/{houseId}/members/{memberId}/role`:
  - **Mô tả:** Cho phép Owner nâng cấp một Member thành Đồng chủ nhà (`CO_OWNER`) hoặc chuyển thành vai trò Khách (`GUEST`) với thời hạn truy cập tạm thời.
  - **Body:** `{ "role": "MEMBER" | "CO_OWNER" | "GUEST" }`

---

## 4. Tóm Tắt Lộ Trình Phối Hợp Giữa Web, Backend & Mobile App

```mermaid
flowchart TD
    subgraph Web_Owner ["WEB PORTAL (Chỉ dành cho OWNER)"]
        W1["Quét bản đồ SLAM Studio"]
        W2["Tạo Zones, Endpoints, Workflows"]
        W3["Mời thành viên gia đình"]
        W4["Bật/Tắt quyền riêng từng Member\n(Camera, Media, Lịch sử, Kịch bản)"]
    end

    subgraph Backend ["BACKEND (Spring Boot BE-HSMIBot)"]
        B1["Bảng house_member_access_policy\n(Lưu quyền riêng theo houseMemberId)"]
        B2["API GET/PUT /members/{id}/access-policy"]
        B3["FCM Push Notification Service"]
        B4["Quy chuẩn bảo vệ RBAC require(...)"]
    end

    subgraph Mobile_Member ["MOBILE APP (Dành cho MEMBER)"]
        M1["Nhận Push Notification khi có Cháy / Gas / Người lạ"]
        M2["Xem Camera trực tiếp (nếu được Owner cấp quyền)"]
        M3["Xem ảnh / clip video 10s (nếu được Owner cấp quyền)"]
        M4["Bấm phím tắt tuần tra nhanh 1 chạm (Quick Presets)"]
    end

    Web_Owner -->|"Cấu hình quyền riêng"| Backend
    Backend -->|"Đẩy thông báo sự cố & Trả quyền"| Mobile_Member
    Mobile_Member -->|"Gọi Quick Preset / Xem camera"| Backend
```
