# HSMIBot Mobile Application (React Native + Expo)

Ứng dụng di động điều khiển Robot tuần tra HSMIBot dành cho **Gia chủ (Admin / Homeowner)** và **Thành viên gia đình (Family Member)**.

---

## 📱 Cấu Trúc Phân Quyền (RBAC Roles)
- **Gia Chủ (`admin` - Homeowner)**:
  - Có toàn quyền truy cập trên cả **Web OS** và **Mobile App**.
  - Điều khiển toàn bộ thiết lập nhạy cảm NPU, cấu hình bản đồ SLAM, phân quyền khuôn mặt Face ID.
- **Thành Viên (`member` - Family Member)**:
  - **Chỉ được phép đăng nhập trên Mobile App**.
  - Bị chặn khi cố đăng nhập trên Web OS (hệ thống hiển thị thông báo hướng dẫn sử dụng ứng dụng di động).
  - Được xem Camera trực tiếp, theo dõi trạng thái Robot và nhận cảnh báo khẩn cấp.

---

## 🧭 Hệ Thống Điều Hướng 5 Bottom Tabs
1. **Trang Chủ (`Home`)**: Dashboard tinh gọn hiển thị trạng thái Pin, nhiệt độ, cảnh báo tức thời, tác vụ 1-chạm (Camera, Waypoints, Báo động 105dB, Về trạm sạc) và ma trận cảm biến khói lửa.
2. **Camera (`Camera`)**: Phân hệ xem video trực tiếp 4K AI & đàm thoại 2 chiều *(Hiển thị trạng thái "Tính năng đang phát triển")*.
3. **Bản Đồ (`Map`)**: Bản đồ điều hướng Robot theo thời gian thực *(Hiển thị trạng thái "Tính năng đang phát triển")*.
4. **Nhật Ký (`Incidents`)**: Lịch sử sự cố an ninh & phân tích hình ảnh AI *(Hiển thị trạng thái "Tính năng đang phát triển")*.
5. **Cài Đặt (`Settings`)**: Quản lý tài khoản, ngưỡng cảnh báo và bảo mật *(Hiển thị trạng thái "Tính năng đang phát triển")*.

---

## 🛠️ Công Nghệ & Khởi Chạy Mobile
- **Khung ứng dụng**: React Native + Expo Framework.
- **File Prototype Web Simulator**: `/mobile/index.html` (Mở trực tiếp trên trình duyệt để demo trải nghiệm iPhone 16 Pro).
- **File React Native Code**: `/mobile/App.tsx`.
