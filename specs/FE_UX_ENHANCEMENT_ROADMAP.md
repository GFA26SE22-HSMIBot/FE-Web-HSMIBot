# Lộ trình Tối ưu Trải nghiệm Người dùng (FE Web HSMIBot)

Tài liệu tổng hợp các đề xuất tối ưu giao diện & trải nghiệm người dùng theo chuẩn các ứng dụng Robot / Nhà thông minh phổ biến trên thị trường (Roborock, Dreame, Ecovacs, Ezviz/Tapo, Mi Home).

---

## Phần đã hoàn thành (Nhóm 1 — Mục 1, 3, 4) ✅

- **Mục 1 — Âm báo & Thông báo trình duyệt cho sự cố khẩn cấp:**
  - Tổng hợp âm báo bằng Web Audio API (`playAlertTone`) khi có sự cố `CRITICAL` / `HIGH` / `DANGER` hoặc cảnh báo cháy, khói, gas, người lạ (`alert.created`), kèm Desktop Notification khi người dùng đang mở tab khác.
  - Có nút bật/tắt nhanh ngay trên Header (`Volume2` / `VolumeX`), lưu tùy chọn vào `localStorage`.
- **Mục 3 — Cảnh báo chưa lưu trên trang Vẽ sơ đồ 2D:**
  - Chặn `beforeunload` khi đóng/tải lại trang và hiển thị hộp thoại xác nhận **Ở lại chỉnh tiếp / Bỏ thay đổi / Lưu nháp & Chuyển** khi người dùng chuyển tab trong lúc còn thay đổi chưa lưu.
- **Mục 4 — Tách gói tải trang (`React.lazy` + `Suspense`):**
  - Tải lười các màn hình nặng thay vì gom toàn bộ vào 1 bundle duy nhất, giảm dung lượng tải lần đầu và hiển thị khung shimmer mượt mà khi chuyển trang.

## Phần đã hoàn thành (Nhóm 2 — Mục 5, 6, 7, 8) ✅

- **Mục 5 — Thanh "Thao tác nhanh 1 chạm" trên trang Tổng quan ([DashboardPage.tsx](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/dashboard/pages/DashboardPage.tsx)):**
  - Thêm dãy **Thao tác nhanh** gồm 4 lối tắt 1 chạm: **Điều hướng bản đồ**, **Camera & Điều khiển**, **Ra lệnh giọng nói**, **Lịch tuần tra** (không gồm tính năng chụp ảnh kiểm tra đã ngừng sử dụng).
- **Mục 6 — Bản đồ thu nhỏ (Mini-Map PiP) ở góc khung Camera ([CameraMiniMapPip.tsx](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/camera/components/CameraMiniMapPip.tsx), [LiveTeleopVoicePage.tsx](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/camera/pages/LiveTeleopVoicePage.tsx)):**
  - Hiển thị khung **Bản đồ nhỏ** có thể thu gọn/mở rộng ngay góc khung Camera trực tiếp, tự nạp bản đồ đang dùng (kèm sơ đồ 2D đã áp dụng nếu có) và chấm vị trí + mũi tên hướng của robot theo thời gian thực.
- **Mục 7 — Xuất CSV sự cố chuẩn tiếng Việt & Chọn nhiều xử lý hàng loạt ([incidentExport.ts](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/incidents/utils/incidentExport.ts), [IncidentsPage.tsx](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/incidents/pages/IncidentsPage.tsx)):**
  - Nâng cấp xuất CSV với UTF-8 BOM mở chuẩn trên Excel, chống formula injection và xuất đúng danh sách theo bộ lọc hoặc các mục đã chọn; bổ sung chế độ **Chọn nhiều** để đánh dấu đã đọc hoặc xuất CSV hàng loạt.
- **Mục 8 — Giao diện thân thiện Mobile / Tablet ([Sidebar.tsx](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/layouts/MainLayout/Sidebar.tsx), [Header.tsx](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/layouts/MainLayout/Header.tsx), [AppLayout.tsx](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/layouts/MainLayout/AppLayout.tsx)):**
  - Ẩn sidebar cố định trên màn hình `< md`, thêm nút mở ngăn kéo trượt trên Header (và nút nổi ở các màn bản đồ toàn khung), hỗ trợ nền mờ chạm để đóng, nút đóng, phím `Esc`, và tự đóng sau khi chọn tab.

---

## Phần đã ngừng áp dụng / Đề xuất thực hiện tiếp theo (Nhóm 3)

### Mục 2 — Chụp ảnh & Quay video 1 chạm (Đã hủy theo quyết định của chủ dự án)
- Tính năng chụp ảnh kiểm tra từ camera/thao tác nhanh đã được chủ dự án ngừng sử dụng nên không triển khai.

### Nhóm 3 — Hoàn thiện nâng cao (Đang chờ)
- **Tìm kiếm nhanh (`Ctrl + K`):** Thanh tìm kiếm nhanh để nhảy thẳng tới bất kỳ phòng/điểm đến, lịch tuần tra, thành viên hay mục cài đặt.
- **Chế độ Ban đêm (Dark Mode):** Giao diện nền tối thân thiện với mắt khi gia chủ xem camera hoặc theo dõi cảm biến vào buổi tối.
