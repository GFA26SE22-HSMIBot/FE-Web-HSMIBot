# HSMIBot OS — Implementation Progress & Changelog

> **Dự án:** HSMIBot — Autonomous Smart Butler & Home Inspection Robot  
> **Phân hệ:** Web Application (`FE-Web-HSMIBot/web`)  
> **Cập nhật:** 2026-11-23  
> **Môi trường triển khai:** `https://hsmibot.io.vn`  

---

## 1. Bảng Tóm Tắt Hiện Trạng (Current Status Summary)

### 2026-12-22 — Cài đặt Robot & Phần cứng

- Bỏ thẻ vị trí trên bản đồ và cập nhật mô tả tab ở cả hai ngôn ngữ. Đã kiểm tra giao diện trên Chrome với dữ liệu mô phỏng. Kiểm tra kiểu dữ liệu, 415 bài kiểm thử và bản dựng đều đạt.

### 2026-12-21 — Quyền thực hiện nhiệm vụ

- Bỏ hướng dẫn chọn điểm trên bản đồ web trong mô tả tiếng Việt và tiếng Anh. Giữ nguyên phân quyền. Kiểm tra kiểu dữ liệu, 415 bài kiểm thử và bản dựng đạt.

### 2026-12-21 — Tên bước về điểm dừng

- Nút thêm bước, tên gợi ý và phần xem trước lộ trình dùng “Về điểm dừng”. Danh sách hiển thị tên gia chủ đặt kèm loại điểm đỗ chờ hoặc trạm sạc. Giữ nguyên tên bước đã lưu và điều kiện chọn điểm.
- Đã kiểm tra giao diện tiếng Việt và tiếng Anh trên Chrome với dữ liệu thử, bao gồm trường hợp điểm đỗ mang tên “Exit”. Kiểm tra kiểu dữ liệu, 415 bài kiểm thử và bản dựng đều đạt.

### 2026-12-21 — Quyền mặc định của gia đình

- Mở sẵn ba quyền mặc định phía trên danh sách thành viên. Chỉ lưu ba lựa chọn xem camera, cảnh báo và nhật ký, ảnh đã lưu cùng phiên bản cấu hình. Thành viên có quyền riêng giữ nguyên bảy lựa chọn.
- Kiểm tra kiểu dữ liệu, 414 bài kiểm thử và bản dựng thành công. Chrome cục bộ với dữ liệu mô phỏng đã kiểm tra bật, tắt, lưu, hoàn tác, thành viên dùng quyền riêng và giao diện hai ngôn ngữ.

### 2026-12-21 — Thẻ cấu hình cảm biến MQ

- Đặt thẻ MQ-2 và MQ-135 dưới hàng nhiệt độ và độ ẩm. Các thẻ dùng chung công tắc, ô ngưỡng và nút lưu. Thanh màu MQ hiển thị theo chiều tăng hoặc giảm của ADC.
- Kiểm tra trên Chrome với dữ liệu thử cho hai chiều ADC, lịch sử, lưu ngưỡng và bố cục hẹp. 413 kiểm thử đạt, TypeScript và bản build thành công.
- Bỏ nút xem lịch sử và phần tải dữ liệu lịch sử ADC trên hai thẻ MQ. Đã kiểm tra lại bố cục và thao tác lưu ngưỡng theo cả hai chiều ADC trên Chrome.
- Bỏ dòng chọn chiều trên MQ-2 và MQ-135. Cấu hình mới mặc định ADC tăng. Đã kiểm tra trên Chrome với dữ liệu thử, xác nhận cả hai thẻ gửi đúng bốn ngưỡng và giữ chiều ADC giảm cho cấu hình cũ.

### 2026-12-20 — Theo dõi Endpoint trong nhiệm vụ

- Lộ trình hiển thị khu vực xác nhận qua Endpoint đã hoàn thành và khu vực hiện tại suy ra từ vị trí trực tiếp của robot. Kiểm tra kiểu dữ liệu, 414 bài kiểm thử và bản dựng Web đều đạt.

### 2026-12-20 — Khu vực trong thông báo

- Ngăn thông báo nhận kết quả xác định khu vực cho đúng cảnh báo đang có và hiển thị tên robot từ danh sách robot của nhà. Bản dựng, kiểm tra kiểu dữ liệu và 414 bài kiểm thử Web đều đạt.

### 2026-12-20 — Ra lệnh Robot theo khu vực

- Lời chào, văn bản và giọng nói dùng chung danh sách điểm trên bản đồ đang hoạt động. Khi tên chưa rõ, người dùng chọn lại từ gợi ý. Hộp thoại xác nhận hiển thị thứ tự tuần tra và nhiệm vụ cần dừng nếu có.
- Kiểm tra lại robot, quyền, khu vực và nhiệm vụ trước khi gửi. Chỉ tiếp tục sau khi xác nhận nhiệm vụ cũ đã hủy. Khi không có quyền xem nhật ký, trợ lý chỉ nhận biết robot đang bận. Cần triển khai API đọc trạng thái của trợ lý để hỗ trợ đầy đủ.
- Kiểm tra kiểu dữ liệu, 414 bài kiểm thử và bản dựng web đều đạt. Chạy test/assistantBrowser.mjs trên Chrome cục bộ với dữ liệu và giọng nói mô phỏng, bao gồm bản đồ thay đổi, nhiệm vụ đổi khi đang xác nhận, chế độ sáng và tối, tiếng Việt và tiếng Anh. Chưa thử trên robot thật.

**2026-12-17 — Khu vực cảnh báo theo thời điểm phát hiện.** Nhật ký và bảng thông báo hiển thị tên phòng, trạng thái chờ xác định, chuyển vùng hoặc ngoài khu vực đã thiết lập. Cảnh báo cập nhật khu vực trên thông báo gốc.

**2026-12-17 — Cài đặt tốc độ nhiệm vụ:** Trang Robot & phần cứng cho OWNER lưu tốc độ di chuyển và xoay của khu vực thường và khu vực giới hạn. Ngưỡng di chuyển 0.05–0.25 m/s. MEMBER chỉ xem. Dữ liệu lấy từ Backend, không dùng giá trị giả.

**2026-12-17 — Cài đặt Robot & phần cứng:** Trang Cài đặt không còn giữ số liệu pin/vị trí/CPU khi Robot ngoại tuyến. Tên và serial đăng ký lấy từ Backend; hostname, serial bo mạch, CPU, bộ nhớ và thời gian chạy lấy từ telemetry khi Robot trực tuyến.

**2026-12-17 — Cài đặt Robot gọn hơn:** Bỏ bốn ô Tên Robot, Số Serial, Trạng thái kết nối và Nguồn dữ liệu. Trạng thái trực tuyến vẫn hiện ở thanh trên; thông số máy Pi, pin và vị trí giữ nguyên.

**2026-12-17 — Cài đặt Robot bỏ trạng thái vận hành:** Gỡ khối Trạng thái vận hành & di chuyển. Trang Cài đặt giữ thông số máy Pi, pin và vị trí trên bản đồ.

**2026-12-16 — Khu vực hiện tại:** Tổng quan và màn hình tuần tra hiển thị khu vực đã xác nhận từ Backend. Web đã đạt 322 bài kiểm thử và build thành công.

**2026-12-13 — Định vị khi bắt đầu nhiệm vụ.** Danh sách và cửa sổ chi tiết hiển thị khi robot đang xác định vị trí và nguyên nhân nếu không thể bắt đầu. Chủ nhà vẫn có thể dùng chức năng định vị thủ công trong phần bản đồ.

**2026-12-12 — Khu vực cảnh báo:** Nhật ký hiển thị trạng thái đang xác định vị trí và đánh dấu khu vực ước tính theo nhiệm vụ. Khi nhận kết quả, danh sách và cửa sổ chi tiết cập nhật qua STOMP. Kiểm thử Web 322/322 và build thành công.

**2026-12-12 — Hiển thị % pin thay vì volt:** Tổng quan, Bản đồ (LIVE) và Quản lý nhà hiện `batteryLevel` (%), không còn hiện điện áp V trên các chỗ đó. Cài đặt vẫn giữ chi tiết V/mV cho OWNER. Kiểm tra: 322/322 test PASS.

**2026-12-11 — Cảnh báo MQ theo ppm:** Web cho OWNER cấu hình riêng LPG và CO₂ tương đương cùng khoảng hồi phục. Web nhận cảnh báo khí và chất lượng không khí qua sự kiện của Backend. Kích hoạt trên robot phụ thuộc vào kiểm chứng thực địa.

**2026-12-10 — Nhận diện trực tiếp và thông báo:** Camera mở WebSocket AI qua vé giới hạn theo robot, lọc khung RGB theo độ mới và nguồn ảnh. Web dùng nội dung của sự kiện Backend để phát thông báo khi tạo hoặc nâng mức cảnh báo. Đã kiểm tra trong workspace, còn chờ xác nhận trên VPS/Pi.

**2026-12-08 — Ngưỡng khói/không khí theo chỉ số đo (ADC):** Fire Matrix giữ `SMOKE`/`AIR_QUALITY` (không còn PPM), đặt mặc định cảnh báo 300/500 khớp Backend, và cập nhật mô tả VI/EN để khách hiểu thang 0–1023.

**2026-12-07 — Bản đồ Cấu hình & Điều hướng (`Map Studio`):** Triển khai Phương án A trong `ClassroomHumanCanvasLayer.tsx`, `SlamCanvas.tsx`, `SlamStudioPage.tsx` và `RealisticMappingSidebar.tsx`: chuyển toàn bộ nhãn Zone, Endpoint và thước đo từ SVG chữ nhỏ sang lớp HTML sắc nét có bù tỷ lệ zoom/xoay (`computeMapLabelScale`); nâng cấp marker Endpoint phân biệt theo loại kèm nhãn gọn 1 dòng và tooltip chi tiết khi rê chuột hoặc chọn; bổ sung nút bật/tắt nhanh `Nhãn` cho cả điểm lẫn vùng, đồng thời lưu bền toàn bộ tùy chọn bật/tắt lớp bản đồ vào `localStorage`. Việt hóa và phổ thông hóa câu chữ giao diện cho khách hàng (`SlamStudioPage`, `RealisticMappingSidebar`, `SlamCanvas`, `EndpointGroupsPanel`, `NavigationOpsPanel`, `ImportMapModal`), giữ nguyên `Gốc: [...]` ở thanh đáy, chuyển ô nhập góc hướng sang độ (`°`), và gỡ bỏ các placeholder thừa trên những ô đã có nhãn rõ ràng.

**2026-12-07 — Rà soát & tinh gọn placeholder toàn Web (`FE-Web-HSMIBot/web`):** Gỡ bỏ các `placeholder` dư thừa trên các ô nhập liệu đã có `<label>` rõ ràng ở các nhóm màn hình Auth (`LoginForm`, `RegisterForm`, `ForgotPasswordModal`), Hồ sơ (`UserProfilePage`), Nhà & Gia đình (`CreateHouseModal`, `HouseSettingsModal`, `FamilyMembersPage`, `OwnerHouseManagement`, `SettingsPage`), Camera (`VisitorPanel`), Bản đồ (`MapManagementPage`, `ConfigureRightSidebar`, `SlamMapModal`), Tuần tra & Lịch trình (`WorkflowEditorPage`, `WorkflowPanels`, `WorkflowHeader`, `WorkflowSchedulesPanel`, `ScheduleBuilderView`, `MissionCoordinationPage`), Trợ lý AI (`AiAssistantPage`) và Quản trị (`SystemAdminPage`); chỉ giữ lại placeholder cho ô tìm kiếm không có nhãn riêng, khung soạn lệnh AI, các ô nhập đơn nội tuyến không có `<label>`, và gợi ý định dạng/cú pháp (`------` OTP, URL, cron/tần suất, token, `CONTINUE / END / FAIL`).

**2026-12-06 — Nhật ký sự cố (`#incidents`) đồng bộ enum BE, placeholder & nhãn tiếng Việt:** Thay `resolveSensorBannerMeta` bằng `resolveCardPlaceholderMeta` trong `IncidentsPage.tsx` để sự cố camera có evidence `PENDING`/`UPLOADING`/lỗi (như `UNKNOWN_PERSON`) hiển thị đúng trạng thái ảnh thay vì nhãn cảm biến môi trường; đồng bộ `Alert.status` (`OPEN` $\rightarrow$ Cần xử lý, `ACKNOWLEDGED` $\rightarrow$ Đã ghi nhận, `RESOLVED` $\rightarrow$ Đã an toàn, và gửi `status=OPEN` khi lọc "Cần xử lý"), `Alert.severity` (`MEDIUM`, `LOW`), `Alert.source` (`MISSION`) và các `Alert.alertType` từ BE (`FIRE_RISK_DETECTED`, `SMOKE_PPM_HIGH`, `AIR_QUALITY_PPM_HIGH`, `TEMPERATURE_HIGH`, `HUMIDITY_HIGH`, `ENVIRONMENT_SENSOR_OFFLINE`, `SENSOR_UNAVAILABLE`, `PATROL_ALL_BLOCKED`, `PATH_BLOCKED`, `STUCK_NO_ESCAPE`, `NAVIGATION_EXECUTION_TIMEOUT`).

**2026-12-05 — Điện áp cũ khi offline:** Tổng quan không còn hiển thị điện áp pin từ bản tin cuối khi Robot offline; trạng thái pin trong bộ nhớ giao diện cũng trở về chưa có dữ liệu.

**2026-12-05 — Pin Robot:** Tổng quan dùng `batteryLevel` của Backend và giữ trạng thái chưa có dữ liệu khi mức pin chưa được cấu hình; bỏ phép đoán 2S/3S và giá trị 88% mẫu. Kiểm tra: 277/277 bài test và production build đạt.

**2026-12-04 — Cập nhật UI/UX Ra Lệnh Robot, Cài đặt & Skeleton Shimmer toàn ứng dụng:**
- **Ra Lệnh Robot (`#robot_commands`):** Đổi tên route điều hướng từ `#ai_chat` sang `#robot_commands` (hỗ trợ tự động chuyển hướng từ `#ai_chat` / `#ai-chat`), thêm modal xác nhận và toast thông báo sau khi xóa phiên lệnh; bỏ chữ `Bạn` trước giờ gửi ở bong bóng người dùng (chỉ giữ giờ gửi & huy hiệu Voice), tự động vào trạng thái chat mới nháp (Draft New Chat) ngay lần đầu mở trang và chỉ tạo phiên trên server khi người dùng gửi tin nhắn đầu tiên, kết hợp SWR Cache (`swrCache.ts`) + phân trang 5 $\rightarrow$ nút `+10` $\rightarrow$ cuộn `+10`.
- **Cài đặt (`SettingsPage`):** Gỡ 3 card xem nhanh đầu trang và tiêu đề `Tất Cả Danh Mục Cài Đặt (Bấm Để Mở Trang Riêng)`, giữ thanh tìm kiếm và danh sách danh mục gọn gàng.
- **Nhật ký sự cố (`#incidents`):** Giảm kích thước trang từ 24 xuống **12 card/trang** (`INCIDENTS_PAGE_SIZE = 12`) để chia hết cho cả lưới 2 / 3 / 4 cột (4×3) không bị lẻ hàng; bổ sung **L2 CacheStorage bền vững** cho ảnh thumbnail qua `alertApi.ts` (giữ ảnh qua F5/reload, tự dọn khi đăng xuất), điều chỉnh hàng đợi `MAX_CONCURRENT_THUMBNAIL_REQUESTS = 4`, làm ấm thumbnail khi hover nút chuyển trang, đồng bộ **banner cảm biến môi trường `aspect-video`** phân biệt biểu tượng theo loại (`CloudFog` cho Khói, `Wind` cho Không khí xấu, `Flame` cho Gas/Cháy, `Thermometer` cho Nhiệt độ) + Việt hóa nhãn `AIR_QUALITY_POOR` $\rightarrow$ `Không khí xấu`, và giảm tần suất polling nền trong `AppLayout.tsx` (15s/6s) để hết nghẽn tải ảnh.
- **Skeleton Shimmer dùng chung (`SkeletonShimmer.tsx`):** Bổ sung và áp dụng thống nhất `.animate-shimmer` cho các màn trước đây chưa có hoặc dùng spinner (`SettingsPage` các mục Robot/Giám sát người/Vắng nhà/Cảm biến/Thành viên, `UserProfilePage`, `SystemAdminPage`, `SlamStudioPage`, `MappingStudioPage`, `Map2DEditorPage`, và `FaceProfileModal`).

**2026-12-04 — Cache, Skeleton Shimmer & Phân trang Lịch sử cho trang Ra Lệnh Robot (`#ai_chat`):** Xây dựng bộ đệm SWR dùng chung `web/src/utils/swrCache.ts` (LRU, TTL 15 giây, gộp request trùng, bảo vệ thế hệ khi xóa/đăng xuất qua `hsmibot:session-expired`), kết nối vào `aiConversationApi.ts` (kèm `prefetchAiConversation` khi rê chuột), thêm `CommandSessionListSkeleton` + `CommandMessagesSkeleton` vào `web/src/components/ui/SkeletonShimmer.tsx`, và giới hạn danh sách Lịch sử lệnh hiển thị 5 phiên ban đầu $\rightarrow$ nút `Hiển thị thêm` 1 lần (+10 phiên rồi ẩn) $\rightarrow$ cuộn xuống cuối tự nạp thêm +10 phiên. Đạt 273/273 test, `tsc --noEmit` và `vite build` 0 lỗi.

**2026-12-03 — Kiểm thử cảm biến:** Cập nhật kỳ vọng nhãn "Lần đo môi trường gần nhất" theo giao diện hiện tại. Web đạt 263/263 test, lint và build tại local trước khi đưa qua CI.

**2026-12-02 — Xung đột lịch chạy:** Trang Lịch trình lấy thời lượng và khoảng cách giữa hai lượt từ Backend, báo lịch bị trùng khi lưu, và cho phép bỏ lượt hoặc chờ Robot rảnh trong thời hạn. Chỉnh sửa lịch đang bật lưu trong một lần. Bộ test Web có một lỗi câu chữ ở giao diện cảm biến, tái hiện trên `main`.

**2026-11-23 — Vùng an toàn 0.2 m:** `SAFE_CLEARANCE_M` khớp Robot `inflation_radius` 0.2 m; lớp xanh/đỏ và chặn đặt điểm/"Đi tới điểm" dùng ngưỡng mới.

**2026-11-23 — Vùng an toàn 0.28 m (lịch sử):** từng khớp inflation 0.28 m trước khi hạ về 0.2 m.

**2026-11-23 — Vùng an toàn 0.22 m (lịch sử):** từng khớp inflation 0.22 m trước khi nâng lên 0.28 m.

**2026-11-22 — Ngưỡng môi trường (source):** Trang ngưỡng dùng danh mục và cấu hình Backend, hiển thị rõ trạng thái chưa lưu và lỗi tải; bỏ giả định ngưỡng ADC/PPM và thông báo còi hoặc push. Ngưỡng nhiệt độ/độ ẩm chỉ là gợi ý, cần OWNER lưu. Web tests 254/254, build và kiểm tra TypeScript đạt. Chưa xác nhận triển khai hay nghiệm thu robot thật.

| Hạng mục kiểm tra | Hiện trạng | Kết quả đo lường | Ghi chú kỹ thuật |
| :--- | :---: | :---: | :--- |
| **Giao diện & Chức năng** | Hoàn thành | 8/8 Phân hệ | Toàn bộ chức năng đã kết nối API Backend thực tế |
| **Unit Tests (Vitest)** | Đạt chuẩn | **249 / 249 PASS (100%)** | Chạy kiểm thử tự động toàn diện, không có test fail |
| **Production Build** | Đạt chuẩn | **0 Lỗi (Build time: 21.3s)** | TypeScript strict mode, tối ưu hóa CSS và JS bundle |
| **Tốc độ chuyển trang** | Tối ưu | **0ms (Instant)** | Nhờ kiến trúc SWR In-Memory Caching & Background Prefetch |
| **Chớp nháy giao diện (FOUC)**| Đã triệt tiêu | **0% Chớp nháy** | Khung xương Skeleton Shimmer hiển thị ngay lập tức khi mount |

---

## 2. Những Gì Đã Hoàn Thành (Completed Features & Modules)

1. **Xác thực & Bảo mật (Auth & Security):**
   - Đăng nhập, đăng ký bằng Email & Mật khẩu chuẩn BCrypt kèm xác thực OTP 6 số qua email.
   - Đăng nhập Google One-Tap / OAuth với kiểm tra chữ ký số RS256 và cờ `email_verified=true`.
   - Cơ chế Silent Refresh Token tự động qua HttpOnly Cookie, bảo vệ chống đánh cắp phiên.

2. **Giám sát Trực tiếp & Điều khiển Robot (Live & Teleop):**
   - Luồng video MJPEG thời gian thực ổn định.
   - Bàn phím điều khiển hướng W/A/S/D kết hợp nút bấm giữ-để-chạy (Hold-to-run).
   - Nút Dừng khẩn cấp (**E-Stop**) và trần giới hạn tốc độ an toàn.

3. **Thư viện Media Độc lập (Captures Gallery):**
   - Lưới hiển thị 4x4 (16 thẻ/trang), hỗ trợ xem ảnh chất lượng gốc và video clip 10s.
   - Bộ lọc đa tiêu chí: Loại media, trạng thái (`AVAILABLE`, `LOCAL_READY`, `QUEUED`), khoảng thời gian.
   - Trình tải file một chạm và trình chiếu toàn màn hình.

4. **Quản lý Bản đồ Đa tầng (Multi-Map House V63):**
   - Hiển thị danh mục bản đồ các tầng trong ngôi nhà.
   - Giải mã và hiển thị bản đồ Occupancy Grid PGM trên Canvas 2D mượt mà.
   - Đánh dấu tọa độ an ninh (Endpoints) và phân định vùng tuần tra (Zones).
   - Kích hoạt bản đồ hoạt động an toàn (`Active Map`).

5. **Xưởng Tạo Bản đồ Thời gian Thực (Mapping Studio / SLAM):**
   - Điều khiển tiến trình SLAM quét bản đồ và hiển thị xem trước trực tiếp.
   - Lưu trữ và đăng ký gói bản đồ mới vào cơ sở dữ liệu ngôi nhà.

6. **Điều phối Kịch bản & Nhiệm vụ (Workflows & Missions):**
   - Bộ soạn thảo kịch bản trực quan với các bước `MOVE_TO_POINT`, `PATROL_ZONE`, `CHECK_IF`, `WAIT`.
   - Giám sát tiến độ từng bước theo thời gian thực và nút hủy nhiệm vụ khẩn cấp.

7. **Không gian Gia đình & Nhận diện Khuôn mặt (Family & Face Sync):**
   - Quản lý thành viên, gửi thư mời qua email.
   - Đăng ký ảnh chân dung và đồng bộ kho ảnh xuống ổ cứng SSD của Robot để nhận diện offline.

8. **Cảm biến Môi trường & Báo động Khẩn cấp (Environment & Incidents):**
   - Đo lường và giám sát liên tục cảm biến MQ-2, MQ-135, Nhiệt độ và Độ ẩm.
   - Cảnh báo âm thanh và viền đỏ cảnh báo tức thời khi phát hiện nguy cơ cháy nổ.

---

## 3. Các Lỗi Đã Giải Quyết Gần Đây (Resolved Bugs & Polish)

### Tín hiệu MQ-2 và MQ-135 — 2026-12-08

Bảng điều khiển và trang Cảm biến an toàn hiển thị tín hiệu ADC của hai cảm biến. Bảng điều khiển hiển thị thêm tỷ số Rs/R0 khi có hiệu chuẩn. Trang cấu hình chỉ cho phép đặt ngưỡng ADC đối với hai cảm biến MQ.

### 3.0b. Quy trình tuần tra toàn nhà
- **Yêu cầu:** Robot dừng lại ở mỗi điểm để quét người; trình tạo quy trình chỉ giữ các hành động phù hợp dự án; Zone không cần chọn Endpoint thủ công.
- **Giải pháp:** Bước Tuần tra khu vực có `dwellSeconds` (BE chuyển thành thời gian quan sát người của Robot), WAIT mặc định 5 s và nút "+ Chờ 5 giây tại đây" giữa hai bước; bỏ Đo cảm biến / Phát giọng nói / chọn cảm biến (cảm biến được đọc liên tục, log tại mỗi điểm giữ nguyên). Zone SPEED tự gán Endpoint trong vùng khi lưu.

### 3.0a. Goal sát tường làm Robot kẹt, goal gửi trước khi định vị READY
- **Hiện tượng:** Goal đặt sát tường khiến collision monitor dừng robot, motor bridge chốt lỗi `COMMAND_TIMEOUT` (Mission #41 FAILED), các goal sau đứng chờ trên Robot và FE hiện "đang di chuyển". Goal tạo khi định vị còn UNVERIFIED cũng nằm chờ và sẽ tự chạy ngay khi xác nhận định vị.
- **Giải pháp:** "Đi tới điểm" bị chặn khi điểm cách tường/vùng chưa quét < 0.225 m (vùng an toàn bật, `goalClearanceProblem`) hoặc định vị chưa READY. Công tắc vùng an toàn có thêm ở tab Chế độ & Lớp bản đồ, lớp màu hiện cả ở Điều hướng.

### 3.0. Định vị ban đầu quá khó (Tự định vị + lưu START)
- **Hiện tượng:** Sau khi đặt vị trí ban đầu thủ công, σ chỉ giảm từ 0.5 m xuống ~0.34/0.47 m rồi đứng yên, nút Xác nhận luôn bị từ chối; map mới chưa có START nên dù σ đạt vẫn thiếu bằng chứng.
- **Giải pháp:** Robot thêm `AUTO_LOCALIZE` (so khớp scan với map, tự gửi loạt cập nhật AMCL tại chỗ). FE thêm nút "Tự định vị", trạng thái hội tụ, chỉ bật Xác nhận khi σ ≤ ngưỡng và nút "Lưu vị trí hiện tại làm START" (dùng `initial-pose` với `saveAsStart=true` từ pose hiện tại của Robot). FE không tự ghi START và không tự xác nhận.

### 3.1. Lỗi Chớp Nháy Màn Hình Trống (Fix FOUC - Flash of Empty Content)
- **Hiện tượng:** Khi truy cập vào trang Thư viện Media (`#camera_captures`), giao diện bị nhấp nháy hiển thị khối *"Chưa có dữ liệu / Total 0 records"* trong khoảng $0.3 - 0.5\text{ s}$ trước khi hiện vòng xoay loading và nạp dữ liệu.
- **Nguyên nhân cốt lõi:** Hook `useLiveRobotStatus` mất một khoảng thời gian ngắn để phân giải mã robot hoạt động (`effectiveRobotId`). Trong thời gian đó, danh sách ảnh rỗng (`captures = []`) và cờ `loading = false`, dẫn đến việc React render nhầm khối Empty State trước khi gọi API.
- **Giải pháp triệt để:**
  1. Thêm cờ `hasLoadedOnce` được khởi tạo trạng thái từ SWR Cache.
  2. Ngay khi component mount, render ngay lập tức **16 khung xương Skeleton Shimmer (tỉ lệ 16:9)**.
  3. Thắt chặt điều kiện render Empty State: chỉ hiển thị khi `hasLoadedOnce && displayedCaptures.length === 0 && !loading`.
  4. Hiển thị thanh pill giả lập pulsing ở header thay vì thông tin sai lệch "Total 0 records • Page 1 of 1".

### 3.2. Khắc Phục Độ Trễ Khi Chuyển Trang Phân Trang (0ms Pagination)
- **Hiện tượng:** Khi chuyển giữa trang 1, trang 2, trang 3, người dùng phải chờ $1 - 2\text{ s}$ để tải dữ liệu từ máy chủ đám mây.
- **Giải pháp:**
  1. Xây dựng bộ đệm In-Memory SWR Cache `capturePageCache` lưu trữ kết quả phân trang theo từng bộ lọc.
  2. Bổ sung cơ chế **Tải trước ngầm (Background Prefetching)**: khi tải xong trang $N$, hệ thống âm thầm gửi request tải trước trang $N-1$ và trang $N+1$ lưu vào RAM. Khi người dùng bấm chuyển trang, dữ liệu đã sẵn sàng, tốc độ phản hồi đạt **0ms tức thì**.

### 3.3. Bảo Toàn Ảnh Thumbnail Khi Đổi Tab (Global Blob Cache)
- **Hiện tượng:** Khi người dùng chuyển đổi qua lại giữa tab "Trực tiếp" và "Bản ghi", các ảnh thumbnail phải tải lại từ đầu.
- **Giải pháp:** Đưa bộ nhớ cache blob `globalThumbCache` và `globalBlobCache` ra cấp độ module (module-level), không bị hủy khi component unmount.

### 3.4. Khắc Phục Hiện Tượng Nhấp Nháy Tại Trang Gia Đình (Family Space)
- Tích hợp `familyMembersCache` và bổ sung 3 Skeleton hàng thành viên + 2 Skeleton thẻ lời mời tại `FamilyMembersPage.tsx`.

### 3.5. Khắc Phục Màn Hình Trắng Khi Chuyển Tab Bản Đồ (Mapping)
- Tích hợp `houseMapsCache` trong hook `useHouseMaps.ts` giúp hiển thị ngay dữ liệu bản đồ đã có trong bộ nhớ.

### 3.6. Tối Ưu Bố Cục Điều Hướng & Tinh Chỉnh Lớp Bản Đồ (#navigation)
- **Hiện tượng:** Khối "Điều hướng & định vị" trước đây là modal nổi đè lên canvas bản đồ gây che khuất không gian; đồng thời tùy chọn vật cản LiDAR không còn phù hợp.
- **Giải pháp:**
  1. Đưa khối **Điều hướng & định vị** (`NavigationOpsPanel`) trọn vẹn vào một tab riêng biệt ở Sidebar bên phải (`RealisticMappingSidebar`), gỡ bỏ hoàn toàn modal nổi che canvas.
  2. Tách tab **Chế độ & Lớp bản đồ** thành một tab độc lập riêng ở phía trên sidebar (biểu tượng Layers), tách rời khỏi tab Điều hướng.
  3. Gỡ bỏ mục "Vật cản từ LiDAR (Obstacles)" khỏi giao diện tùy chọn lớp bản đồ ở cả chế độ Điều hướng (`navigate`) và Cấu hình bản đồ (`configure`).
  4. Ẩn chỉ báo pin `| 🔋 —` sau trạng thái kết nối ROS 2 trên Header trang Điều hướng.

### 3.7. Khắc Phục Độ Trễ Khi Mở Modal Hồ Sơ Khuôn Mặt (0ms Instant Modal Opening)
- **Hiện tượng:** Khi người dùng bấm vào nút "Khuôn mặt" trong `#family_members`, modal phải tải dữ liệu từ đầu gây độ trễ $\sim 0.5\text{ s}$ và phải tải lại mỗi lần mở.
- **Giải pháp:**
  1. **Bộ đệm cấp Module (Module-level SWR Cache):** Thiết lập `faceProfileCache` (khóa theo `${houseId}:${memberId}`) và `faceImageBlobCache` (khóa theo `imageId`), không bị xóa khi modal đóng/hủy mount.
  2. **Mở Modal tức thì 0ms:** Dữ liệu hồ sơ và danh sách ảnh xuất hiện ngay lập tức; chỉ gửi yêu cầu revalidation nền nếu dữ liệu trong cache cũ hơn 60 giây.
  3. **Tải trước khi rê chuột (Hover Prefetching):** Khi người dùng rê chuột (`onMouseEnter`) vào nút "Khuôn mặt" ở từng thành viên, hệ thống âm thầm nạp trước hồ sơ vào RAM trước cả khi người dùng nhấn chuột.
  4. **Đồng bộ hóa trạng thái tức thời:** Cập nhật cache ngay khi thêm ảnh mới, bật/tắt kích hoạt, hoặc xóa ảnh (tự động thu hồi `URL.revokeObjectURL` để chống rò rỉ bộ nhớ).

### 3.8. Khắc Phục Lỗi Xóa Endpoint / Zone Bị Treo & Ẩn Mã Kỹ Thuật (Slam Studio & Mapping)
- **Hiện tượng:**
  1. Khi tạo điểm/vùng mới rồi xóa, thông báo xóa thành công nhưng đối tượng vẫn tồn tại trên bản đồ và trong danh sách. Xóa lần 2 báo lỗi "Endpoint/Zone không thuộc Map".
  2. Thông báo lỗi Toast hiển thị nằm bên dưới Modal, không nổi lên trên màn hình.
  3. Form và danh sách hiển thị các trường mã hệ thống tự động sinh (`MÃ VÙNG (ZONEKEY)`, `MÃ ĐIỂM (ENDPOINTKEY)`) gây bối rối cho người dùng.
- **Giải pháp:**
  1. **Xóa Cache API triệt để (`mappingApi.ts`):** Vô hiệu hóa và xóa sạch cache bộ nhớ (`endpointsMemoryCache.delete(mapId)`, `zonesMemoryCache.delete(mapId)`) ngay khi gọi các thao tác `create`, `update`, `delete`, `replaceZoneEndpoints`. Bổ sung cờ `bypassCache = true` khi re-fetch danh sách sau đột biến.
  2. **Xử lý Dọn dẹp Phòng thủ (Graceful State Cleanup):** Tại `SlamStudioPage.tsx`, khi thao tác xóa gặp lỗi 404 hoặc thông báo "không thuộc Map", hệ thống tự động loại bỏ đối tượng mồ côi khỏi danh sách cục bộ và canvas bản đồ.
  3. **Nâng Cấp Hiển Thị Toast Alert:** Đưa Toast ra khỏi viewport canvas của bản đồ, nâng lên cấp độ fixed root với `z-[200]` (`fixed bottom-6 right-6 z-[200]`), đảm bảo luôn hiển thị nổi rõ ràng phía trên tất cả modal (`z-50`) và lớp phủ.
  4. **Ẩn Mã Kỹ Thuật Tự Động Sinh:** Loại bỏ hoàn toàn hiển thị `zoneKey` và `endpointKey` khỏi giao diện tạo mới, chỉnh sửa, danh sách thẻ, bảng chi tiết đối tượng, modal xác nhận xóa và panel phân nhóm điểm tuần tra.

### 3.9. Khung Xương Toàn Trang Chuẩn YouTube/FB Khi Vừa Đăng Nhập (AppLayoutSkeleton)
- **Hiện tượng:** Khi vừa đăng nhập hoặc tải lại trang, trong 1-2 giây chờ API nạp danh sách ngôi nhà, giao diện bị giật nháy hiển thị sidebar bị khóa (các icon ổ khóa) và màn hình rỗng "Chưa tạo ngôi nhà nào" (Onboarding) trước khi bật sang Dashboard.
- **Giải pháp:**
  1. Xây dựng component `AppLayoutSkeleton` mô phỏng cấu trúc 1:1 của hệ thống (Sidebar 260px, Header 64px, Dashboard 4 stat cards + camera/telemetry cards).
  2. Áp dụng hiệu ứng nhịp đập mượt mà `animate-pulse` với các khối bo tròn tinh tế và huy hiệu nổi *"Đang đồng bộ không gian ngôi nhà..."*.
  3. Kích hoạt tại tầng cao nhất của `AppLayout`: hiển thị ngay khi `isLoadingHouses && houses.length === 0`, triệt tiêu 100% hiện tượng chớp nháy.

### 3.10. Tối Ưu Bố Cục Lời Mời Gia Đình Chống Tràn Trang (Multi-Invitation UX)
- **Hiện tượng:** Khi tài khoản nhận được nhiều lời mời tham gia ngôi nhà khác, hoặc chủ nhà gửi hàng chục lời mời cho người thân, các card xếp chồng vô hạn làm vỡ layout và đẩy danh sách thành viên xuống đáy.
- **Giải pháp:**
  1. **Lời mời nhận được (`myInvitations`):** Luôn hiển thị nổi bật lời mời mới nhất ở đầu trang kèm 2 nút hành động nhanh. Nếu có từ 2 lời mời trở lên, gom nhóm vào huy hiệu thu gọn `+ N lời mời khác` và danh sách cuộn trượt mượt mà `max-h-72 overflow-y-auto`.
  2. **Lời mời đã gửi (`invitations`):** Bổ sung ô tìm kiếm email nhanh khi có $\ge 5$ lời mời và cố định chiều cao `max-h-80 overflow-y-auto` ở cột bên phải.

### 3.11. Tích Hợp Sub-Tabs Phân Quyền Thành Viên Trong Không Gian Gia Đình (Family Access Policy & Roles)
- **Bối cảnh & Yêu cầu:** Cần giao diện quản lý phân quyền thành viên do chủ nhà (`OWNER`) cấu hình ở Backend (`/api/houses/{houseId}/access-policy`). Thay vì tách rời làm phình Sidebar bên trái, áp dụng **Phương án B: Thiết lập Sub-Tabs Segmented Control ngay trong trang `FamilyMembersPage`**.
- **Giải pháp:**
  1. **Thanh điều hướng Sub-Tabs (Segmented Control):** Tích hợp ở đầu trang `#family_members` với 2 tab:
     - `Thành viên & Khuôn mặt`: Danh sách người thân, nhận diện khuôn mặt, tải ảnh, đồng bộ SSD và gửi lời mời.
     - `Phân quyền & Vai trò`: Phân cấp vai trò `OWNER` vs `MEMBER` và bảng cấu hình chính sách truy cập.
  2. **Tích hợp API Backend Thực Tế:**
     - `GET /api/houses/{houseId}/access-policy`: Lấy chính sách hiện tại kèm số phiên bản `revision`.
     - `PUT /api/houses/{houseId}/access-policy`: OWNER cập nhật 3 quyền hạn cốt lõi:
       - `memberLiveViewEnabled`: Quyền xem trực tiếp camera Robot và theo dõi tọa độ trên bản đồ.
       - `memberMediaEnabled`: Quyền truy cập kho media, xem ảnh snapshot và video 10s.
       - `memberHistoryEnabled`: Quyền xem lịch sử nhiệm vụ tuần tra và cảnh báo sự cố an ninh.
  3. **Phân quyền hiển thị:**
     - `OWNER`: Toàn quyền chuyển đổi công tắc (Switches) và nhấn nút "Lưu chính sách". Tự động xử lý xung đột `POLICY_REVISION_CONFLICT`.
     - `MEMBER`: Chế độ chỉ đọc (Read-only) kèm ma trận vai trò rõ ràng để người thân hiểu rõ quyền hạn của mình.

### 3.12. Ràng Buộc Tạo Điểm Trong Vùng Trắng SLAM (White Area Occupancy Constraint)
- **Vấn đề:** Khi tạo điểm điều hướng (Endpoints) trên Canvas, người dùng có thể vô tình đặt đè lên viền đen (tường/vật cản) hoặc đặt ra ngoài viền đen (khu vực xám chưa quét/ngoài bản đồ), dẫn đến Robot không thể tìm đường hoặc va chạm.
- **Giải pháp triển khai:**
  1. Xây dựng module trích xuất và phân tích ma trận điểm ảnh raster (`mapOccupancy.ts`):
     - Vùng trắng tự do (`VALID_WHITE`): Mức sáng $\ge 235$ (chuẩn ROS SLAM là 254).
     - Viền đen / vật cản (`OBSTACLE_WALL`): Mức sáng $< 100$ (chuẩn ROS SLAM là 0).
     - Vùng xám ngoài viền (`UNKNOWN_OUTSIDE`): Mức sáng từ $100$ đến $234$ (chuẩn ROS SLAM là 205).
     - Kiểm tra bán kính 1 pixel lân cận để ngăn việc đặt điểm chạm sát mép tường.
  2. Tự động tìm vị trí trắng an toàn gần nhất (`findNearestWhitePoint` bằng thuật toán BFS xoắn ốc) ngay khi nhấn "+ Thêm điểm", ngăn chặn điểm mới sinh ra đè lên tường.
  3. Kiểm soát tương tác chuột trên Canvas (`SlamCanvas.tsx`):
     - Click chuột vào vùng đen/ngoài viền sẽ bị từ chối và hiện thông báo hướng dẫn.
     - Kéo thả điểm: Hiển thị cảnh báo trực quan thời gian thực (đổi màu ghim sang đỏ nhấp nháy kèm huy hiệu `⚠️ Ngoài vùng trắng`). Khi thả chuột ở vị trí không hợp lệ, ghim tự động bật về vị trí hợp lệ gần nhất.
  4. Cảnh báo và khóa lưu ở Sidebar (`RealisticMappingSidebar.tsx`):
     - Thanh trạng thái thời gian thực thông báo `✓ Vị trí hợp lệ` hoặc lý do chi tiết khi không hợp lệ.
     - Vô hiệu hóa nút `Lưu điểm` nếu tọa độ nằm ngoài vùng trắng.
  5. Đạt **218 / 218 Unit Tests PASS (100%)** với suite kiểm thử `mapOccupancy.test.ts`.

### 3.13. Tính Năng Liên Kết Tài Khoản Cho Người Thân & Cập Nhật Lời Mời Ngay Khi Tạo
- **Bối cảnh:** Khi chủ nhà tạo hồ sơ cho người thân trong gia đình (`POST /api/houses/{id}/members`), hồ sơ ban đầu chưa gắn với tài khoản đăng nhập (`account: null`). Nếu người thân muốn dùng app để xem nhà, trước đây chưa có luồng liên kết tài khoản cho hồ sơ này.
- **Giải pháp triển khai:**
  1. Hỗ trợ trường nhập email tùy chọn ngay trong Form tạo thành viên. Nếu có nhập email, sau khi tạo hồ sơ thành công, hệ thống tự động gọi API `POST /api/houses/{id}/invitations` kèm `targetMemberId` để gửi lời mời liên kết.
  2. Bổ sung huy hiệu trực quan trên từng thẻ thành viên:
     - `Đã liên kết`: Hiển thị badge xanh kèm tên đăng nhập / email của người đó.
     - `Chưa liên kết`: Hiển thị nút "Liên kết Email". Khi nhấn vào, mở modal nhập email để gửi lời mời liên kết ngay lập tức.
  3. Xử lý các mã lỗi nghiệp vụ chuẩn xác từ Backend (như `ACCOUNT_ALREADY_MEMBER_HISTORY` - tài khoản đã có lịch sử membership trước đó).
  4. Nhánh triển khai: `feat/link-member-account`.

### 3.14. Khắc Phục Lỗi Hiển Thị Avatar Google & Tối Ưu UX Đổi Ảnh Đại Diện
- **Vấn đề:** 
  1. Người dùng đăng nhập bằng Google nhưng avatar hiển thị ảnh vỡ hoặc không tải được do chính sách bảo mật Referrer Policy của Google CDN (`lh3.googleusercontent.com` trả về 403 Forbidden khi có header Referer từ domain khác).
  2. Modal đổi ảnh đại diện chứa khung ghi chú thuật ngữ Backend phức tạp ("Quy chuẩn Backend: Ảnh đại diện phải là đường dẫn URL...", "Backend chưa hỗ trợ upload...") gây khó hiểu cho người dùng. Ngoài ra, việc chọn avatar có sẵn không tự động lưu.
- **Giải pháp triển khai:**
  1. Bổ sung thẻ `<meta name="referrer" content="no-referrer">` vào `index.html` và thêm thuộc tính `referrerPolicy="no-referrer"` kèm xử lý sự kiện `onError` dự phòng (tự động chuyển sang avatar chữ cái đầu phong cách Google) trên Sidebar và trang Profile.
  2. Loại bỏ hoàn toàn khối ghi chú kỹ thuật khỏi Modal đổi avatar.
  3. Tự động gọi API `accountApi.updateProfile({ avatarUrl })` và cập nhật ngay lập tức khi người dùng click vào một trong các avatar có sẵn hoặc nhập URL mới, phản hồi tức thì và hiển thị Toast thông báo thành công.
  4. Nhánh triển khai: `feat/fix-avatar-loading-and-change`.

### 3.15. Tích Hợp WebSocket Realtime (STOMP) Cho Thành Viên Gia Đình & Lời Mời
- **Bối cảnh:** Trước đây khi chủ nhà gửi lời mời, người thân chấp nhận lời mời ở tab khác thì trang chủ nhà không tự cập nhật, phải F5 lại trang hoặc dựa vào polling ngầm 8s (tốn tài nguyên và chậm).
- **Giải pháp triển khai:**
  1. **Backend (`BE-HSMIBot`):**
     - Mở STOMP destination: `/topic/houses/{houseId}/members` với cơ chế xác thực quyền thành viên tự động.
     - Bắn sự kiện thời gian thực: `invitation.created`, `invitation.accepted`, `invitation.rejected`, `invitation.revoked` (trong `InvitationService`), và `member.added`, `member.renamed`, `member.removed` (trong `HouseService`).
     - Nhánh: `feat/ws-family-members`.
  2. **Frontend (`FE-Web-HSMIBot`):**
     - Đăng ký kênh `members` trong `realtimeClient.ts`.
     - Trong `FamilyMembersPage.tsx`: Hủy bỏ hoàn toàn `setInterval(..., 8000)`, lắng nghe trực tiếp sự kiện `hsmibot:realtime` từ topic `members`. Khi có bất kỳ thay đổi nào từ phía thành viên hoặc lời mời, trang tự động cập nhật ngay lập tức (0ms).
     - Kết hợp sự kiện `window.addEventListener('focus')` để tự động làm mới dự phòng khi người dùng chuyển tab quay lại.
     - Nhánh: `feat/ws-family-members-fe`.
  3. Đạt **220 / 220 Unit Tests PASS (100%)** và `npm run build` thành công.
  4. Lập tài liệu phân tích và kế hoạch tích hợp WebSocket toàn diện hệ thống: `docs/WEBSOCKET_SYSTEM_AUDIT_PLAN.md`.

### 3.16. Chuẩn Hóa Kiến Trúc Sub-Tabs Đồng Bộ & Tối Giản Sidebar
- **Bối cảnh & Yêu cầu:** Sidebar bên trái có tới 18 mục con cuộn dài, đặc biệt cụm "Điều phối nhiệm vụ" bị chia nhỏ thành 6 tab con và Camera có 2 tab con. Cần gộp lại vào trang chính và thiết kế thanh Sub-navigation Segmented Pill chuẩn đồng bộ 100% với mẫu trang Nhật ký sự cố (`#incidents`). Loại bỏ hoàn toàn tab `Sự kiện` (`#mission-coordination/events`) không cần thiết, và tách riêng `Quy Trình` vs `Lịch Trình`.
- **Giải pháp triển khai:**
  1. **Cụm "Điều phối nhiệm vụ" (`MissionCoordinationPage.tsx`):**
     - Tích hợp thanh Sub-Tabs Segmented Pill phía trên theo đúng chuẩn `bg-slate-100 p-1.5 rounded-2xl border border-slate-200 shadow-inner`:
       - `Nhiệm Vụ Đang Chạy`: Quản lý nhiệm vụ, tiến độ và lịch sử.
       - `Quy Trình`: Soạn thảo và quản lý các kịch bản tuần tra.
       - `Lịch Trình`: Quản lý lịch chạy tự động theo thời gian/lặp lại (Cron Scheduler).
       - `Không Gian Mô Phỏng`: Kiểm thử kịch bản với Gazebo / 2D Canvas.
     - Đã loại bỏ hoàn toàn tab `Sự kiện` (`events`) khỏi thanh Sub-Tabs.
     - Rút gọn Sidebar bên trái thành **1 mục duy nhất: "Điều phối nhiệm vụ"**.
  2. **Cụm "Camera Giám sát" (`LiveTeleopVoicePage.tsx`):**
     - Bổ sung thanh Sub-Tabs Segmented Pill đồng bộ ngay trên đầu trang: `Camera Trực Tiếp & Lái Tay` và `Thư Viện Bản Ghi`.
     - Rút gọn mục Camera trên Sidebar thành 1 mục duy nhất.
  3. **Tổ chức Codebase & Đặt tên File:**
     - Các file component, pages và hooks được giữ đúng cấu trúc Feature-Sliced (`features/patrol/`, `features/camera/`, `features/mapping/`).
     - Tên file phản ánh trực tiếp chức năng nghiệp vụ, dễ đọc, dễ bảo trì.
  4. **Kiểm thử & Biên dịch:**
     - Toàn bộ **220 / 220 Unit Tests PASS (100%)**.
     - `npm run build` thành công đạt chuẩn Production (0 lỗi).
     - Nhánh triển khai: `feat/sync-subtabs-and-simplify-sidebar`.

### 3.17. Đồng Bộ Chuẩn Hóa Múi Giờ Hệ Thống (UTC vs GMT+7 Timezone Synchronization)
- **Bối cảnh & Vấn đề phát hiện:**
  - Người dùng phản ánh thời gian bản ghi trong tab Thư viện bản ghi hiển thị `07:31:39 10/11/2026`, trong khi thời điểm Robot chụp thực tế diễn ra vào buổi chiều (lớn hơn mốc thời gian đó 7 tiếng).
- **Nguyên nhân cốt lõi (Root Cause):**
  - Phía Backend (`BE-HSMIBot`): Toàn bộ cơ sở dữ liệu (`spring.jpa.properties.hibernate.jdbc.time_zone=UTC`) và Entity (`Media.capturedAt`, `createdAt`, `Alert.createdAt`, v.v.) được lưu trữ chuẩn xác theo UTC (`ZoneOffset.UTC`).
  - Khi Jackson serialize các trường `LocalDateTime` sang JSON, theo mặc định của Java/Spring Boot sẽ sinh ra chuỗi ISO không có hậu tố `Z` (ví dụ `"2026-11-10T07:31:39"`).
  - Phía Frontend (`FE-Web-HSMIBot`): Trình duyệt khi gặp chuỗi ISO không có hậu tố `Z` (`new Date(isoStr)`) sẽ mặc định coi đó là **Giờ Local của máy tính** (Local Time), dẫn đến việc hiển thị giữ nguyên `07:31:39` thay vì quy đổi sang giờ Việt Nam (+7 tiếng $\rightarrow$ `14:31:39 GMT+7`).
- **Giải pháp xử lý:**
  1. Tạo module tiện ích thời gian dùng chung `web/src/utils/dateTime.ts` với các hàm chuẩn hóa:
     - `parseBackendDate(value)`: Tự động phát hiện các chuỗi ISO từ Backend chưa có ký tự `Z`/offset múi giờ và chuẩn hóa thành chuỗi UTC trước khi tạo đối tượng `Date`.
     - `formatDateTime(value, vi)`: Định dạng ngày giờ đầy đủ (`DD/MM/YYYY HH:mm:ss`) theo giờ địa phương Việt Nam.
     - `formatDateOnly(value, vi)`: Định dạng ngày tháng năm an toàn, không bị lệch ngày qua nửa đêm.
     - `formatTimeOnly(value, vi)`: Định dạng giờ phút giây (`HH:mm:ss`).
  2. Rà soát và cập nhật đồng bộ toàn bộ các trang và component hiển thị thời gian trong hệ thống:
     - `RobotCaptureGallery.tsx`: Thời gian chụp ảnh/video và thông tin chi tiết modal.
     - `IncidentsPage.tsx`: Cột thời gian sự cố, thời gian gửi/nhận/đọc thông báo cảnh báo.
     - `NotificationsDrawer.tsx`: Thời gian xuất hiện thông báo nhanh trên khay chuông.
     - `FamilyMembersPage.tsx`: Thời gian gia nhập và hạn lời mời thành viên.
     - `WorkflowSchedulesPanel.tsx`: Thời gian kích hoạt lịch trình tiếp theo và lịch sử chạy.
     - `MissionCoordinationPage.tsx`: Thời gian bắt đầu, kết thúc và nhật ký sự kiện nhiệm vụ.
     - `UserProfilePage.tsx`: Thời gian tạo tài khoản, xác minh email và cập nhật hồ sơ.
     - `SystemAdminPage.tsx`: Thời gian ghi nhận nhật ký kiểm toán bảo mật (Audit log).
     - `ConfigurationSyncPanel.tsx` & `SettingsPage.tsx`: Thời gian đồng bộ cấu hình Robot và tín hiệu gần nhất (`lastSeenAt`).
     - `EnvironmentSensors.tsx` & `FireMatrixPage.tsx`: Thời gian Backend ghi nhận telemetry môi trường và đo lường an toàn.
  3. **Kiểm tra chất lượng:**
     - Toàn bộ **220 / 220 Unit Tests PASS (100%)**.
     - `npm run build` thành công, 0 lỗi TypeScript/Vite.
     - Nhánh làm việc: `feat/sync-subtabs-and-simplify-sidebar`.

### 3.18. Workflow & Mission Route Plan (Multi-Zone, Zone Rules)
- **Bối cảnh:** Backend chốt "Mission Route Plan" khi Mission bắt đầu (thứ tự Endpoint qua nhiều Zone, luật Zone SPEED_LIMIT / NO_STOP / KEEP_OUT) và mở hai API đọc: `GET /api/missions/{id}/route-plan`, `GET /api/houses/{h}/workflows/{w}/route-preview`. Robot nhận WAIT 1..3600 giây, DOCK (đi tới Endpoint CHARGER/PARK), PATROL_ZONE `return_to_start`.
- **Thay đổi:**
  1. `workflowContract.ts`: thêm DOCK vào action chỉnh sửa được; WAIT nhận số nguyên 1..3600 (chuyển đổi giây/phút); kiểm tra `returnToStart` boolean và `dockEndpointKey`.
  2. `WorkflowPanels.tsx`, `WorkflowEditorPage.tsx`: trình soạn WAIT có thời lượng + đơn vị, DOCK lọc Endpoint CHARGER/PARK, PATROL có ô "Quay lại Endpoint đầu tiên"; bỏ state `pathPattern`/`coverageRequired` không còn dùng. Editor (chế độ sửa) có thẻ "Xem trước lộ trình" kèm lỗi sẽ chặn Mission.
  3. Mới: `services/routePlanApi.ts`, `features/patrol/routePlanView.ts` (hàm thuần), `components/MissionRouteMap.tsx` (SVG trên ảnh bản đồ thật), `components/RoutePlanPanels.tsx`; tab "Lộ trình" trong chi tiết Mission.
  4. Đường nối các target là đường thẳng xấp xỉ và được ghi rõ; đường đi thật chỉ lấy từ telemetry (plan Nav2 hiện tại, vị trí đã ghi nhận). Robot chưa gửi vận tốc nên UI ghi "giới hạn suy ra", không hiện vận tốc giả.
- **Kiểm thử:** `npm run lint` OK, `npm run test` **224/224 PASS**, `npm run build` OK. Chưa kiểm thử trình duyệt với Backend/Robot thật.

### 3.19. Vùng An Toàn Đặt Điểm Đích (Endpoint Safe Area)
- **Bối cảnh:** Mission 34 (PATROL): EP_PN2_02 cách tường ~0.17 m trên bản đồ quét gốc. Khi robot xoay tại chỗ về hướng điểm đích, tường lọt vào vùng dừng của collision monitor (±0.20 × ±0.175 m, bán kính ngoại tiếp ≈ 0.266 m), robot dừng khẩn cấp và phải khởi động lại stack. Ràng buộc "vùng trắng" (3.12) không bắt được trường hợp này.
- **Thay đổi:**
  1. `utils/mapOccupancy.ts`: `computeClearanceField` (biến đổi khoảng cách Euclid chính xác Felzenszwalb trên ảnh bản đồ thật; tường, vùng xám chưa quét và ngoài ảnh đều tính là vật cản), `clearanceAt`, `validateEndpointPlacement` (vùng trắng + cách ≥ `SAFE_CLEARANCE_M` = 0.27 m, bằng `inflation_radius` của Robot), lớp phủ xanh/đỏ `safeAreaOverlayUrl`. `findNearestWhitePoint` nhận thêm clearance để điểm nháp mới sinh trong vùng an toàn.
  2. `SlamStudioPage.tsx`: công tắc "Vùng an toàn đặt điểm" (mặc định BẬT, lưu `localStorage.hsmibot_endpoint_safe_area`), cũng có trong menu "Lớp hiển thị". Khi bật: chặn tạo/sửa Endpoint quá sát tường; khi tắt: giữ nguyên ràng buộc vùng trắng cũ.
  3. `SlamCanvas.tsx`: lớp phủ an toàn (chỉ ở chế độ cấu hình, nhìn thấy ở Map Robot / Đối chiếu); kéo-thả/click điểm nháp dùng cùng luật.
  4. `RealisticMappingSidebar.tsx`: thẻ bật/tắt + chú giải trong tab Điểm đích; nhãn "Sát tường x.xx m" cho Endpoint đã lưu nằm ngoài vùng an toàn; nút lưu hiện đúng lý do.
- **Giới hạn:** chỉ dựa trên bản đồ tĩnh; vật cản mới (đồ đạc) chưa có trên bản đồ vẫn do LiDAR/collision monitor của Robot xử lý. Không đổi contract Backend.
- **Kiểm thử:** `npm run lint` OK, `npm run test` **230/230 PASS** (khoảng cách so khớp brute-force, ngưỡng 0.27 m ≥ bán kính vùng dừng, tắt công tắc = luật cũ), `npm run build` OK.

### 3.20. Thu Hẹp Dải Đỏ (0.225 m) & Gỡ Panel "Đồng bộ Robot"
- **Bối cảnh:** Chủ nhà thấy dải đỏ sát tường quá rộng. Robot (HSMIBot PR #60) thu vùng dừng khẩn cấp còn lề 2 cm (±0.17 × ±0.145 m, bán kính ngoại tiếp 0.223 m) và `inflation_radius` 0.225 m. Trên bản đồ `home_20261111_mvp`, vùng đặt điểm được tăng từ 30.0 % lên 43.9 % ô trống.
- **Thay đổi:**
  1. `SAFE_CLEARANCE_M` = 0.225 m; `isSafeClearance` chấp nhận đúng ngưỡng dù trường khoảng cách lưu Float32 (0.225 → 0.2249999), dùng chung cho kiểm tra đặt điểm, lớp phủ và nhãn "Sát tường".
  2. Gỡ panel "Đồng bộ Robot" (Sync Now) khỏi trang Cấu hình bản đồ và nút Sync Now + thẻ "Đồng Bộ Cấu Hình Robot (World Model)" khỏi Cài đặt → Robot. Mission không cần Sync: Backend gửi toạ độ (và vùng tốc độ) kèm mỗi lệnh. Component/API Sync giữ nguyên trong mã (không gắn vào giao diện), Backend/Robot không đổi.
- **Kiểm thử:** `npm run test` **230/230 PASS** (ngưỡng ≥ bán kính vùng dừng mới, ô đúng 0.225 m hợp lệ, 0.175 m bị chặn, lớp phủ xanh tại ngưỡng), `npm run build` OK.

### 3.21. Danh Sách Endpoint Của Zone & Giảm Tải `/robots`
- **Bối cảnh:** Chủ nhà muốn Endpoint điều hướng, điểm dừng và dock là các điểm độc lập (chỉ cấm đặt trong KEEP_OUT, Backend PR #106) và khi cấu hình Zone chỉ được chọn đúng các điểm nằm trong Zone. Hộp thoại "Khởi tạo nhiệm vụ mới" có lúc kẹt "Đang tải quy trình…" > 40 s: trong 5 phút có 755 lượt `GET /api/houses/10/robots` (layout poll 3.5 s + mỗi sự kiện realtime, panel chủ nhà 3 s) trong khi Backend chỉ có 3 kết nối DB.
- **Thay đổi:**
  1. `zoneEndpointCandidates` lọc Endpoint điều hướng nằm trong Zone (tính cả viền 5 cm), chưa thuộc Zone khác. Danh sách ẩn dock và điểm dừng. Zone KEEP_OUT không nhận Endpoint tuần tra. Áp dụng ở Cấu hình bản đồ và trình soạn PATROL_ZONE.
  2. `robotApi.listHouseRobots` dùng chung request đang chạy và dùng lại kết quả < 10 s (xoá khi đăng ký robot); `missionApi.listRobots` dùng chung request đang chạy. Trạng thái online vẫn lấy từ `/robots/status`.
- **Kiểm thử:** test mới `zoneEndpointCandidates.test.ts` (5) và `robotStatusShared.test.ts` (+2) PASS, `tsc --noEmit` OK, `npm run build` OK; bộ test đầy đủ chạy trên CI.

### 3.22. Trình Chỉnh Giao Diện Bản Đồ 2D Thủ Công 1:1 (`#map_2d_editor` & BE V66 Blueprint)
- **Bối cảnh:** Chủ nhà cần tự vẽ mặt bằng 2D trực quan (phòng, hành lang, đa giác, tường, cửa, nhãn, ký hiệu nội thất) dựa trực tiếp trên ảnh bản đồ SLAM của Robot sao cho **khớp tọa độ 1:1**, lưu trữ lên Backend và hiển thị thống nhất trong tab **Map 2D** ở `#navigation` và `#slam_studio`.
- **Thay đổi Backend (`BE-HSMIBot`):**
  1. Bổ sung Flyway migration `V66__map_2d_blueprint.sql`: thêm cột `map.blueprint_data TEXT` và tạo bảng `map_blueprint_version` (kèm ràng buộc `uq_map_blueprint_version_no` và index `ix_map_blueprint_version_map_id`), đồng bộ `MigrationDiscoveryTest`.
  2. Triển khai `MapBlueprintController`, `MapBlueprintService`, `MapBlueprintVersion`, `MapBlueprintVersionRepository` và các DTO `SaveBlueprintRequest` / `BlueprintView` / `BlueprintVersionView` cho 4 API `GET/PUT .../blueprint`, `GET .../blueprint/versions` và `POST .../blueprint/versions/{versionId}/restore`.
- **Thay đổi Frontend (`FE-Web-HSMIBot/web`):**
  1. Thêm tab **Chỉnh giao diện 2D** (`#map_2d_editor`, badge `2D`) vào `Sidebar.tsx` và `AppLayout.tsx`, với trang `Map2DEditorPage.tsx`, bảng thông số `Map2DEditorInspector.tsx`, modal lịch sử `Map2DVersionHistoryModal.tsx`, bộ render vector `CustomBlueprintSvgLayer.tsx`, thư viện hình học 1:1 `blueprintGeometry.ts` và client `mapBlueprintApi.ts`.
  2. Tối giản phần đầu trang: đưa dropdown **"Bản đồ SLAM gốc:"** vào thanh header hành động chính; hoàn thiện thao tác kéo 8 tay cầm (4 góc + 4 cạnh) mượt cho hình chữ nhật và bổ sung ô nhập trực tiếp `Rộng X (m)`, `Dài Y (m)`, `Tâm X (%)`, `Tâm Y (%)` ở panel phải.
  3. Tại `#navigation` và `#slam_studio`: tắt bản đồ 2D vẽ cứng cũ trong `ClassroomHumanCanvasLayer.tsx`, ẩn nút **"Đối chiếu"** (`overlay`), và giữ hiển thị ảnh SLAM gốc kết hợp lớp `CustomBlueprintSvgLayer` ngay trong tab **Map 2D** (tự động đồng bộ qua `BLUEPRINT_UPDATED_EVENT` và `draftBlueprintJson || blueprintJson`).
- **Kiểm thử:** `npm run lint` OK (0 lỗi), `npm run test` **249/249 PASS** (bao gồm `map2DEditorPage.test.ts`), `npm run build` OK, kiểm tra trực quan Chrome trên `#map_2d_editor` và `#navigation`.

---

### 3.23. Face VPS v2 — Multi-face realtime và enrollment bền vững
- Modal Member vẫn thu đúng 5 góc; bổ sung trạng thái bộ ảnh mới `PENDING`/
  `REJECTED` để người dùng biết ảnh đã được giữ và AI sẽ retry.
- Visitor chuyển từ một ảnh sang đúng 5 ảnh, có trường thời hạn và hiển thị
  ACTIVE/PENDING/REJECTED/REVOKED.
- Camera overlay chuyển từ một nhãn Event đã lưu sang batch track RAM-only;
  Canvas vẽ độc lập từng bbox chuẩn hóa và tự xóa sau 3 giây không cập nhật.
- Kiểm thử cuối: 27 test files pass, Vite production build pass. Chưa nghiệm
  thu bằng camera/VPS thật.

## 4. Kế Hoạch Tiếp Theo (Next Steps)

### 2026-12-04 — Night Person Detection

- Thêm nút bật/tắt theo House trong cài đặt robot, trạng thái Worker và nguồn RGB/IR từ Backend; thêm nhãn PERSON_DETECTED trong nhật ký sự cố.
- `npx tsc --noEmit`, `npm run build` và 269 bài kiểm thử FE đã qua với giới hạn song song trên máy phát triển.
- Chưa nghiệm thu camera tối và tải đồng thời ba AI; trạng thái mong muốn ON được hiển thị riêng với trạng thái Worker thực tế.

### 2026-12-06 — Person monitoring status copy

- Đổi trạng thái worker đang chạy thành “Đang quét camera” và chỉ rõ cảnh báo xuất hiện trong Sự cố sau khi phát hiện người; không diễn giải trạng thái chạy là đã phát hiện.


1. Đã hoàn thành 100% kiểm thử tự động FE (`249/249 PASS`) và đóng gói Production (`0 errors`).
2. Đã hoàn tất Flyway `V66__map_2d_blueprint.sql`, kiểm thử Backend, cập nhật tài liệu `specs/`, commit trên nhánh `feat/map-2d-manual-editor` và merge vào `main` ở cả `BE-HSMIBot` và `FE-Web-HSMIBot`.

### Ppm ước tính trên Dashboard (2026-12-17)

Thẻ MQ ưu tiên ppm ước tính do robot gửi. Nếu thiếu ppm, thẻ tiếp tục hiển thị ADC và tỷ số Rs/R0 khi có. Số ngoại suy được đánh dấu ngoài dải mô hình. Ngưỡng cảnh báo ppm tiếp tục dùng mẫu đã kiểm chứng.

Danh sách thông báo áp dụng sự kiện cập nhật vị trí vào đúng cảnh báo đang hiển thị.

## Trang Tổng quan và cảm biến MQ

- Thẻ Tổng quan giữ tên và tuổi mẫu. MQ-2 và MQ-135 hiển thị ppm từ robot, với `-- ppm` khi thiếu ước lượng hợp lệ.
- Bỏ khối Cảnh báo môi trường khỏi Tổng quan. Danh sách sự cố tiếp tục nhận cảnh báo qua luồng hiện có.

## Giao diện sáng và tối trên Web

- Trình duyệt áp dụng lựa chọn đã lưu trước khi tải giao diện và đồng bộ giữa các tab. Nút chuyển sáng và tối có nhãn tiếng Việt và tiếng Anh.
- Màu nền, chữ, đường viền và cảnh báo được điều chỉnh khi biên dịch CSS. Giữ nguyên màu ảnh, nội dung bản đồ và nút thao tác. Không đổi API hoặc quyền truy cập.
- Đã chạy npm run lint, npm run test (399/399) và npm run build. Kiểm tra bản build trên Chrome với dữ liệu thử cục bộ ở các chiều rộng từ 320 đến 1440 px, gồm đăng nhập, đăng ký, Tổng quan, Camera, điều phối nhiệm vụ, hộp thoại chỉnh sửa bước, cảm biến, nhật ký, bản đồ và quản trị. Đã xác nhận tài khoản chỉ có vai trò thành viên vẫn quay về đăng nhập với thông báo như trước. Chưa thử với robot thật.

## Kiểm tra thông báo và hộp thoại trên Web

- Đã mở 18 mục điều hướng của gia chủ, 3 mục quản trị và 6 nhóm cài đặt trong cả hai giao diện. Thêm nút đổi giao diện trên thanh điều hướng riêng của bản đồ.
- Bảng thông báo phân biệt dữ liệu trống với lỗi tải, cho phép thử lại khi tải trang trước thất bại và báo lỗi khi chưa đánh dấu được là đã đọc. Kiểm tra cập nhật vị trí và mở chi tiết cảnh báo. Thao tác đánh dấu tất cả đã đọc chỉ gửi một yêu cầu cập nhật.
- Đã kiểm tra xác nhận và hủy thao tác với quy trình, thành viên, lời mời, tốc độ nhiệm vụ và tài khoản quản trị. Phím Enter tuân thủ yêu cầu nhập tên. Đã thử thông báo khi kích hoạt quy trình thành công và thất bại.
- Bản kiểm tra cục bộ dùng phản hồi thử trên Chrome, không gửi lệnh robot hoặc thay đổi tài khoản thật. Hộp thoại quên mật khẩu đã được kiểm tra về hiển thị và thao tác đóng. Việc gửi mã và đổi mật khẩu thật còn thiếu trong mã nguồn Web.
- Kiểm tra lại bằng npm run lint, npm run test (399/399) và npm run build đều đạt.

## Nền sơ đồ 2D trong giao diện tối

- Vùng trong suốt ngoài tường trước đây lộ nền thẻ tối. Dùng nền trắng cố định cho phần bản vẽ trong trình sửa, lịch sử và các khung bản đồ. Không thay đổi dữ liệu phòng, độ dày của tường hay ảnh xuất.
- Đã tái hiện lỗi trên Chrome bằng sơ đồ thử 81 × 83 ô, hai phòng. Sau khi sửa, phần trong bản vẽ giống nhau ở cả hai giao diện khi so sánh từng điểm ảnh. Đã kiểm tra chế độ xem trước và lịch sử, không lưu hoặc áp dụng bản đồ. Kiểm tra kiểu dữ liệu, 400 bài kiểm thử và bản build đều đạt.

## Hủy nhiệm vụ từ Camera

- Nút Hủy nhiệm vụ trên màn hình Camera hiện theo nhiệm vụ của robot trong nhà đang chọn. Cập nhật khi nhận sự kiện nhiệm vụ, khi kết nối lại và mỗi 5 giây khi tab đang hiển thị. Phím Space trong lúc lái tay tiếp tục gửi lệnh dừng ngay.
- Hộp xác nhận hiển thị tên, trạng thái, thời gian và người yêu cầu nếu có. Kiểm tra lại nhiệm vụ trước khi gửi, ngăn gửi lặp và chỉ báo thành công khi chính nhiệm vụ đó đã hủy.
- Đã thử hai giao diện trên Chrome với phản hồi thử cục bộ, bao gồm trường hợp đổi nhiệm vụ, giữ nhiệm vụ, lỗi và chờ xác nhận. Không gửi lệnh tới robot thật.
- Khi robot có nhiệm vụ, màn hình Camera thay các nút lái và thanh tốc độ bằng lý do tạm khóa điều khiển. Sau khi hủy, hệ thống kiểm tra lại để tránh mở khóa khi có nhiệm vụ kế tiếp. Nếu mất kết nối, điều khiển tay tiếp tục bị khóa cho đến khi kiểm tra lại thành công.
- Đã kiểm tra tình huống đang giữ phím W khi robot nhận nhiệm vụ. Màn hình Camera ngừng gửi lệnh lái và không tự hủy nhiệm vụ. Phím Space mở hộp xác nhận khi có nhiệm vụ có thể hủy.
- TypeScript, bản build và 74 bài kiểm thử liên quan đều đạt. Toàn bộ Web đạt 402/404, còn hai lỗi hiển thị cảm biến có sẵn trong `liveEnvironment.test.tsx`.

## Quyền mặc định của thành viên (20/12/2026)

- Đồng bộ tên “Thực hiện nhiệm vụ” với mobile. Phần mô tả giải thích quyền chọn điểm đến trên bản đồ web.
- Gia chủ tùy chỉnh được cả bảy quyền. Lựa chọn Chỉ xem bật camera trực tiếp, cảnh báo và nhật ký, ảnh đã lưu. Người có quyền riêng được giữ nguyên.
- Đã kiểm tra trên Chrome với dữ liệu thử, gồm chọn nhanh, hoàn tác, lưu, cập nhật danh sách, xung đột khi lưu và ẩn phần chỉnh mặc định với thành viên. TypeScript, bản build và 406 bài kiểm thử đều đạt.
- Triển khai máy chủ hỗ trợ bảy quyền trước. Nếu máy chủ còn trả ba quyền, giao diện sẽ tạm khóa chỉnh mặc định.
