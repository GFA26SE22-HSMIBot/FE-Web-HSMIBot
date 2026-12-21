# HSMIBot OS — Task Breakdown & Implementation Roadmap

> **Dự án:** HSMIBot — Autonomous Smart Butler & Home Inspection Robot  
> **Phân hệ:** Web Application (`FE-Web-HSMIBot/web`)  
> **Cập nhật:** 2026-11-15  
> **Trạng thái:** Toàn diện 8 Phân hệ Cốt lõi & Trình chỉnh bản đồ 2D thủ công 1:1  

---

## Danh mục Công việc Theo Từng Giai đoạn (Task Breakdown)

- [x] Bỏ mục vị trí trên bản đồ trong Cài đặt → Robot & Phần cứng và cập nhật mô tả tab tiếng Việt, tiếng Anh.

- [x] Sửa mô tả quyền “Thực hiện nhiệm vụ” cho đúng các thao tác của thành viên trên điện thoại.

- [x] Đổi tên bước về trạm sạc thành “Về điểm dừng” trong trình tạo quy trình. Phân biệt điểm đỗ chờ và trạm sạc theo loại điểm trên bản đồ.

- [x] Hiển thị ba quyền mặc định cho gia chủ và giữ bảy quyền riêng của từng thành viên theo cấu hình máy chủ hiện tại (21/12/2026).

- [x] Đồng bộ thẻ MQ-2 và MQ-135 với giao diện cấu hình nhiệt độ và độ ẩm, gồm thanh cảnh báo và các ngưỡng hồi phục ADC.
- [x] Bỏ mục xem lịch sử ADC khỏi cả hai thẻ MQ.
- [x] Mặc định ADC tăng cho cấu hình MQ mới và bỏ dòng chọn chiều.

- [x] **Mission Endpoint Tracking và Mission Zone History.** Theo dõi Endpoint hiện tại, Endpoint đã hoàn thành và khu vực xác nhận theo kết quả từng bước. Dùng Endpoint trong thiết kế và giao diện tuần tra.
- [x] Thông báo sự cố cập nhật khu vực trên cùng cảnh báo khi có kết quả và hiển thị tên robot khi tra được theo hồ sơ ngôi nhà.
- [x] Trợ lý Robot (20/12/2026) gợi ý khu vực, cho chọn nhiều nơi theo thứ tự, xác nhận trước khi di chuyển và kiểm tra nhiệm vụ đang chạy trước khi hủy hoặc đổi.

- [x] **Cài đặt tốc độ nhiệm vụ (2026-12-17):** OWNER lưu tốc độ di chuyển 0.05–0.25 m/s và tốc độ xoay 0.10–0.50 rad/s cho khu vực thường và khu vực giới hạn; MEMBER chỉ xem.
- [x] **Cài đặt Robot & phần cứng (2026-12-17):** Tên/serial lấy từ hồ sơ nhà; pin, vị trí, máy Pi chỉ hiện khi Robot trực tuyến, ngoại tuyến thì để trống. Thông số CPU/hostname/serial bo mạch đến từ telemetry.
- [x] **Cài đặt Robot gọn hơn (2026-12-17):** Bỏ hàng Tên Robot, Số Serial, Trạng thái kết nối và Nguồn dữ liệu vì trùng với thông tin đã có trên trang.
- [x] **Cài đặt Robot bỏ trạng thái vận hành (2026-12-17):** Gỡ khối Trạng thái vận hành & di chuyển gồm hệ thống dẫn đường, động cơ và cảnh báo lỗi.
- [x] **Nhận diện trực tiếp (2026-12-10):** Camera dùng chung một kết nối cho mặt, người, lửa và khói.
- [ ] **Xác nhận trên VPS/Pi:** Đo độ trễ với camera thật và chuyển khỏi relay cũ sau khi xác nhận.

- [x] **Hiển thị pin 4S (2026-12-05):** Trang Tổng quan chỉ dùng `batteryLevel` do Backend tính từ mốc điện áp cấu hình; bỏ phép đoán 2S/3S từ điện áp và giá trị pin mẫu khi chưa có dữ liệu.
- [x] **Pin khi Robot offline (2026-12-05):** Ẩn điện áp và phần trăm pin từ bản tin cuối khi Robot mất kết nối; giữ dấu hiệu OFFLINE rõ ràng.
- [x] **Lịch trình Robot (2026-12-02):** Hiển thị khoảng cách giữa các lượt, giải thích xung đột khi lưu và cấu hình chạy bù có giới hạn cho từng lịch.
- [x] **Ngưỡng cảm biến (2026-11-22):** Trang Web phân biệt cấu hình Backend và giá trị chưa lưu, không gán ngưỡng ADC chưa hiệu chuẩn, xử lý lỗi tải và đổi nhà; gợi ý nhiệt độ/độ ẩm cần OWNER xác nhận.
- [x] **Ngưỡng LPG và CO₂ tương đương (2026-12-11):** OWNER có thể lưu ngưỡng ppm và khoảng hồi phục riêng. Bật ngưỡng cần một mẫu ppm mới đã kiểm chứng.
- [x] **Hiển thị ppm ước tính trên Dashboard (2026-12-17):** Dùng kết quả quy đổi từ robot khi có dữ liệu và hiển thị ADC khi thiếu mốc quy đổi.
- [x] **Ra Lệnh Robot (`#robot_commands`, 2026-12-04):** Đổi route từ `#ai_chat` sang `#robot_commands` (giữ alias chuyển hướng `#ai_chat` / `#ai-chat` / `#robot-commands`), bổ sung SWR In-Memory Cache dùng chung (`swrCache.ts` + `aiConversationApi.ts`), tải trước khi rê chuột (`prefetchAiConversation`), Skeleton Shimmer dùng chung (`SkeletonShimmer.tsx`), mở vào nháp chat mới theo kiểu ChatGPT (tạo phiên ở server khi gửi tin nhắn đầu tiên), bỏ nhãn `Bạn` ở bong bóng người dùng, thêm modal xác nhận + toast thông báo khi xóa phiên lệnh, và giới hạn danh sách lịch sử 5 $\rightarrow$ nút `+10` $\rightarrow$ cuộn `+10`.
- [x] **Cài đặt & Skeleton Shimmer toàn app (2026-12-04):** Gỡ 3 card xem nhanh và tiêu đề phân mục dư thừa ở `SettingsPage`, đồng thời chuẩn hóa Skeleton Shimmer dùng chung (`SkeletonShimmer.tsx`) cho `SettingsPage`, `UserProfilePage`, `SystemAdminPage`, `SlamStudioPage`, `MappingStudioPage`, `Map2DEditorPage`, và `FaceProfileModal`.

### Phase 1: Xác thực, Bảo mật & Vòng đời Tài khoản (Authentication & Security)
- [x] **Task 1.1:** Xây dựng Form Đăng ký / Đăng nhập bằng Email và Mật khẩu chuẩn BCrypt.
- [x] **Task 1.2:** Tích hợp quy trình xác minh Email OTP 6 chữ số qua SMTP server Backend.
- [x] **Task 1.3:** Tích hợp Google OAuth (Google Identity Services) với chữ ký số RS256 và cờ `email_verified=true`.
- [x] **Task 1.4:** Thiết lập cơ chế tự động làm mới phiên đăng nhập (Silent Refresh) với HttpOnly Cookie `hsmibot_refresh` và hàng đợi `refreshQueue`.
- [x] **Task 1.5:** Xây dựng trang hồ sơ cá nhân (`/profile`): Cập nhật Họ tên, Số điện thoại, Đổi mật khẩu.
- [x] **Task 1.6:** **[Tối ưu hóa]** Xây dựng bộ khung Skeleton Shimmer toàn trang (AppLayoutSkeleton phong cách YouTube/FB) khi đăng nhập, triệt tiêu 100% hiện tượng chớp nháy màn hình "chưa tạo nhà" hoặc sidebar bị khóa.
- [x] **Task 1.7:** **[Sửa lỗi Avatar]** Khắc phục lỗi avatar Google bị chặn hiển thị (403 Forbidden do `googleusercontent.com` referrer policy) bằng `no-referrer` toàn trang và fallback chữ cái đầu. Tối ưu UX modal Đổi ảnh đại diện: loại bỏ thuật ngữ kỹ thuật BE, lưu ngay khi người dùng chọn avatar có sẵn hoặc nhập URL.

### Phase 2: Giám sát Trực tiếp & Điều khiển Robot (Live Camera & Teleoperation)
- [x] **Task 2.1:** Kết xuất luồng hình ảnh MJPEG từ camera Robot với xử lý stream boundary chuẩn.
- [x] **Task 2.2:** Xây dựng bàn phím điều khiển di chuyển W/A/S/D và nút bấm giữ-để-chạy (Hold-to-run).
- [x] **Task 2.3:** Áp dụng trần tốc độ an toàn phần cứng ($0.05 - 0.20\text{ m/s}$, góc quay $0.1 - 0.5\text{ rad/s}$).
- [x] **Task 2.4:** Thiết lập nút Dừng khẩn cấp (**E-Stop**) và cơ chế tự ngắt khi mất kết nối mạng hoặc mất focus trình duyệt.

### Phase 3: Thư viện Bằng chứng Ảnh & Video Độc lập (Independent Captures Gallery)
- [x] **Task 3.1:** Xây dựng lưới hiển thị media 4x4 (16 bản ghi/trang) với phân trang linh hoạt.
- [x] **Task 3.2:** Tích hợp bộ lọc 3 chiều: Định dạng (`Ảnh`, `Video 10s`), Trạng thái (`AVAILABLE`, `LOCAL_READY`, `QUEUED`), và Thời gian.
- [x] **Task 3.3:** **[Tối ưu hóa]** Loại bỏ triệt để hiện tượng chớp nháy màn hình trống (FOUC) bằng lưới 16-card Skeleton Shimmer.
- [x] **Task 3.4:** **[Tối ưu hóa]** Áp dụng kiến trúc SWR In-Memory Caching và Tải trước ngầm (Background Prefetching) cho trang $N-1$ và $N+1$, đạt tốc độ chuyển trang **0ms**.
- [x] **Task 3.5:** Xây dựng Modal xem trước toàn màn hình chất lượng cao và nút tải file về máy một chạm.

### Phase 4: Quản lý Bản đồ Đa tầng (Multi-Map House V63)
- [x] **Task 4.1:** Hiển thị danh mục bản đồ đa tầng thuộc ngôi nhà từ API Backend V63.
- [x] **Task 4.2:** Xây dựng công cụ giải mã Occupancy Grid PGM và kết xuất Canvas 2D thời gian thực.
- [x] **Task 4.3:** Hỗ trợ đánh dấu điểm đích an ninh (`Endpoints`) và vùng tuần tra (`Zones`) trên Canvas.
- [x] **Task 4.4:** Cơ chế kích hoạt bản đồ (`Active Map`) với xác thực kiểm tra xung đột trạng thái Robot.
- [x] **Task 4.5:** **[Tối ưu hóa]** Chuyển điều hướng & định vị vào tab riêng ở sidebar phải, tách riêng tab lớp bản đồ và loại bỏ tùy chọn vật cản LiDAR.
- [x] **Task 4.6:** **[Tối ưu hóa & Sửa lỗi]** Khắc phục lỗi bất đồng bộ cache khi xóa Endpoint / Zone trên Slam Studio, tự động dọn dẹp state mồ côi, nâng độ ưu tiên Toast Alert (`z-[200]`) và ẩn toàn bộ mã kỹ thuật (`zoneKey`, `endpointKey`) khỏi giao diện người dùng.
- [x] **Task 4.7:** **[An toàn SLAM]** Ràng buộc vị trí tạo Endpoints chỉ nằm trong khu vực màu trắng (Free Space) của bản đồ SLAM, tự động tìm điểm trắng an toàn khi tạo mới (`findNearestWhitePoint`), ngăn chặn đặt đè lên viền đen (tường/vật cản) hoặc ngoài viền đen (vùng xám/chưa quét), hoàn trả vị trí an toàn khi thả chuột và khóa nút lưu.
- [x] **Task 4.8:** **[Vùng an toàn]** Công tắc "Vùng an toàn đặt điểm" (mặc định bật): tính khoảng cách tới tường/vùng chưa quét trên bản đồ quét gốc, phủ màu xanh/đỏ, chặn tạo/sửa Endpoint cách tường < 0.27 m (bán kính inflation của Robot, ≥ bán kính vùng dừng khẩn cấp 0.266 m) và gắn nhãn Endpoint đã lưu bị quá sát.
- [x] **Task 4.9:** **[Tự định vị]** Nút "Tự định vị" (OWNER, `POST .../localization/auto`): Robot so khớp LiDAR với bản đồ đang dùng và khởi tạo AMCL; hiển thị "Đang hội tụ…", chỉ bật Xác nhận khi σ đạt ngưỡng; nút "Lưu vị trí hiện tại làm START" (hỏi lại khi đã có START).
- [x] **Task 4.10:** **[Goal an toàn]** Công tắc "Vùng an toàn đặt điểm" có thêm ở tab Chế độ & Lớp bản đồ (cả Điều hướng và Cấu hình), lớp màu hiện cả ở chế độ Điều hướng; "Đi tới điểm" bị chặn khi điểm cách tường < 0.22 m (vùng an toàn bật) hoặc khi định vị chưa READY.
- [x] **Task 4.11:** **[Tuần tra toàn nhà]** Form Zone bỏ danh sách chọn Endpoint: khi lưu, Zone giới hạn tốc độ tự gán mọi điểm đến nằm trong vùng (giữ thứ tự cũ, phần mới theo điểm gần nhất, tối đa 16). Trình tạo quy trình chỉ còn Đi đến điểm, Tuần tra khu vực (dừng quét mỗi điểm `dwellSeconds`, mặc định 5 s), Chờ tại chỗ (mặc định 5 s, chèn được giữa hai bước), Về trạm sạc.
- [x] **Task 4.9:** **[Thu hẹp dải đỏ]** Ngưỡng vùng an toàn 0.22 m (khớp `inflation_radius` Robot / stop circumradius ~0.216 m), chấp nhận đúng ngưỡng với trường khoảng cách Float32; gỡ panel "Đồng bộ Robot"/Sync Now khỏi giao diện (Mission không cần Sync).
- [x] **Task 4.13:** **[Clearance 0.2 m]** Đồng bộ `SAFE_CLEARANCE_M` = 0.2 m với Robot inflation 0.2 m.
- [x] **Task 4.12:** **[Chỉnh giao diện 2D thủ công 1:1]** Thêm tab `Chỉnh giao diện 2D` (`#map_2d_editor`) vẽ tay mặt bằng 2D (Phòng, Hành lang, Đa giác, Tường, Cửa, Nhãn, Ký hiệu) khớp tỷ lệ 1:1 trên bản đồ SLAM gốc; kéo chỉnh 8 tay cầm góc/cạnh và chỉnh thông số `Rộng X`/`Dài Y`/`Tâm X`/`Tâm Y` ở panel phải; lưu phiên bản qua Backend V66 (`/blueprint`, `/versions`, `/restore`); ẩn nút `Đối chiếu` và đồng bộ bản vẽ lên nền SLAM ở tab `Map 2D` trong `#navigation` & `#slam_studio`.

### Phase 5: Xưởng Lập Bản đồ Thời gian Thực (Mapping Studio / SLAM)
- [x] **Task 5.1:** Gửi lệnh khởi động/dừng phiên quét SLAM thời gian thực tới Robot Gateway.
- [x] **Task 5.2:** Hiển thị bản đồ đang quét lướt (Live SLAM Preview) qua dòng byte PGM nén.
- [x] **Task 5.3:** Lưu trữ gói bundle bản đồ và kích hoạt vào không gian nhà qua giao dịch an toàn.

### Phase 6: Điều phối Kịch bản & Lịch Tuần tra (Workflows & Missions)
- [x] **Task 6.1:** Bộ công cụ kéo thả/ghép nối kịch bản tuần tra (`MOVE_TO_POINT`, `PATROL_ZONE`, `CHECK_IF`, `WAIT`).
- [x] **Task 6.2:** Giám sát tiến độ thực thi nhiệm vụ theo thời gian thực ($n/m$ bước và kết quả `STEP_RESULT`).
- [x] **Task 6.3:** Tích hợp nút Hủy nhiệm vụ tức thời (**Cancel Mission**) và xử lý phản hồi lệnh hủy.
- [x] **Task 6.4:** **[Đồng bộ Sub-Tabs UI]** Chuẩn hóa thanh Sub-navigation Segmented Pill trên đầu trang `MissionCoordinationPage` chuẩn mẫu `#incidents`, gồm 4 tab độc lập, rõ ràng: `Nhiệm Vụ Đang Chạy`, `Quy Trình`, `Lịch Trình`, và `Không Gian Mô Phỏng`. Đã loại bỏ hoàn toàn tab `Sự kiện trực tiếp` (events) do không còn cần thiết. Rút gọn Sidebar thành 1 mục duy nhất: "Điều phối nhiệm vụ".
- [x] **Task 6.5:** **[Đồng bộ Sub-Tabs Camera]** Tích hợp thanh Sub-navigation Segmented Pill đồng bộ trên đầu trang `LiveTeleopVoicePage` (Camera Trực Tiếp & Lái Tay | Thư Viện Bản Ghi), rút gọn mục Camera trên Sidebar thành 1 mục duy nhất.
- [x] **Task 6.6:** **[Workflow/Mission Route Plan]** Editor: WAIT 1..3600 giây (đơn vị giây/phút), DOCK chỉ chọn Endpoint CHARGER/PARK (không khẳng định đang sạc), PATROL_ZONE `returnToStart` (mặc định không quay lại), bỏ state ZIGZAG/WALL_FOLLOWING chết. Xem trước lộ trình Workflow (`GET /api/houses/{h}/workflows/{w}/route-preview`) và tab "Lộ trình" trong chi tiết Mission (`GET /api/missions/{id}/route-plan`, poll 2 s): bản đồ thật, Zone theo luật (SPEED_LIMIT/NO_STOP/KEEP_OUT), thứ tự target qua nhiều Zone, trạng thái từng target theo bằng chứng Backend, đường Nav2 hiện tại, vị trí đã ghi nhận (mẫu thưa), giới hạn tốc độ đang áp dụng; không dựng dữ liệu giả.
- [ ] **Task 6.7:** Chạy thử trình duyệt với Backend thật (chưa làm: không có Backend/Robot chạy trong phiên này).

### Phase 7: Gia đình & Nhận diện Khuôn mặt Ngoại tuyến (Family & Face SSD Sync)
- [x] **Task 7.1:** Quản lý danh sách thành viên gia đình, gửi lời mời gia nhập nhà qua Email.
- [x] **Task 7.2:** **[Tối ưu hóa]** Tích hợp bộ đệm `familyMembersCache` và Skeleton loading chống nhấp nháy.
- [x] **Task 7.3:** Quản lý hồ sơ khuôn mặt người thân và tải lên ảnh mẫu chất lượng cao.
- [x] **Task 7.4:** Đồng bộ ảnh và hash nhận diện xuống ổ SSD của Robot để AI nhận diện ngoại tuyến.
- [x] **Task 7.5:** **[Tối ưu hóa]** Tích hợp bộ đệm In-Memory SWR Cache và cơ chế Tải trước ngầm (Hover Prefetch) cho Modal Khuôn mặt, mở modal phản hồi tức thì 0ms không phải tải lại.
- [x] **Task 7.6:** **[Tối ưu hóa UX]** Tối ưu hóa hiển thị lời mời tham gia nhà: hiển thị nổi bật lời mời mới nhất ở đầu trang, gom nhóm thu gọn các lời mời khác (chống tràn layout kể cả khi có 100 lời mời), và bổ sung tìm kiếm nhanh email lời mời đã gửi.
- [x] **Task 7.7:** Xây dựng hệ thống Sub-Tabs nội bộ trong Không gian Gia đình (`FamilyMembersPage`): Tích hợp tab `Thành viên & Khuôn mặt` và tab `Phân quyền & Vai trò`, kết nối trực tiếp API Backend (`/api/houses/{houseId}/access-policy`) để quản lý quyền xem trực tiếp camera, lịch sử cảnh báo và thư viện media của MEMBER.
- [x] **Task 7.8:** **[Liên kết Tài khoản]** Bổ sung tính năng liên kết tài khoản cho hồ sơ người thân đã tạo nhưng chưa có tài khoản: Tích hợp badge trạng thái liên kết (`Đã liên kết` / `Chưa liên kết`), modal nhập email mời liên kết trực tiếp, và hỗ trợ mời email ngay khi tạo hồ sơ thành viên mới.
- [x] **Task 7.9:** **[WebSocket Realtime]** Tích hợp STOMP WebSocket topic `/topic/houses/{id}/members`, thay thế hoàn toàn cơ chế Polling 8s. Tự động cập nhật tức thì (0ms) khi người được mời bấm chấp nhận hoặc chủ nhà cập nhật thành viên, kết hợp window focus listener.

### Phase 8: Giám sát Môi trường & Báo động Khẩn cấp (Environment & Incidents)
- [x] **Task 8.1:** Hiển thị biểu đồ đo lường cảm biến khí khói MQ-2, MQ-135, Nhiệt độ và Độ ẩm.
- [x] **Task 8.2:** Phân loại nhãn dữ liệu cảm biến: `LIVE` (Tươi), `STALE` (Cũ quá hạn), `UNAVAILABLE` (Mất kết nối).
- [x] **Task 8.3:** Phát cảnh báo âm thanh và hiệu ứng viền đỏ khi phát sinh sự cố nguy hiểm (`CRITICAL`).
- [x] **Task 8.4:** Hiển thị tín hiệu MQ-2 và MQ-135 theo thang ADC. Hiển thị tỷ số điện trở khi có hiệu chuẩn và cấu hình cảnh báo theo ngưỡng ADC.

### Phase 9: Nghiệm thu & Kiểm tra Chất lượng (Verification & Quality Assurance)
- [x] **Task 9.1:** Đảm bảo 100% Unit Tests vượt qua bài kiểm tra tự động (`249/249 tests passed`).
- [x] **Task 9.2:** Đảm bảo quá trình đóng gói Production Build thành công không có lỗi (`0 errors`).
- [x] **Task 9.3:** Thiết lập bộ 6 tài liệu chuẩn hóa Spec-Driven Engineering (`PRD`, `ARCHITECTURE`, `DESIGN`, `RULES`, `TASKS`, `PROGRESS`).
- [x] **Task 9.4:** Trình báo cáo chi tiết để Người dùng nghiệm thu và nhận phê duyệt thực hiện lệnh commit / push lên nhánh main.
- [x] **Task 9.6:** **[Endpoint của Zone & tải `/robots`]** Danh sách chỉ hiện Endpoint điều hướng nằm trong Zone, ẩn dock/điểm dừng và điểm của Zone khác. Zone KEEP_OUT không nhận điểm. Gộp request `/api/houses/{id}/robots` đang chạy và dùng lại kết quả < 10 s.
- [x] **Task 9.5:** **[Đồng bộ Múi giờ Toàn diện BE - FE]** Khắc phục lỗi hiển thị thời gian chụp bản ghi và các mốc thời gian trên FE bị thụt lùi 7 tiếng (ví dụ hiển thị `07:31:39` thay vì `14:31:39` giờ Việt Nam). Xây dựng tiện ích chuẩn hóa `web/src/utils/dateTime.ts` tự động bù múi giờ UTC/GMT+7 cho mọi trường `LocalDateTime` trả về từ Backend (Thư viện bản ghi, Nhật ký sự cố & Cảnh báo, Lịch trình, Hồ sơ người dùng, Quản trị hệ thống, Trạng thái cảm biến môi trường).

### Phase 10: Face VPS v2
- [x] **Task 10.1:** Member/Visitor đăng ký đúng 5 ảnh, hiển thị trạng thái pending/rejected và thời hạn Visitor.
- [x] **Task 10.2:** Nhận batch nhiều Track ID qua STOMP và vẽ nhiều bounding box bằng Canvas trên MJPEG.
- [x] **Task 10.3:** Tự xóa track quá hạn; tách overlay realtime khỏi Event/Evidence.
- [ ] **Task 10.4:** Nghiệm thu ngưỡng và tọa độ box với camera Aurora930/AI Service thật trên staging.

### Night Person Detection
- [x] **Giao diện quản lý:** Chủ nhà bật/tắt giám sát người theo House, xem trạng thái Worker và nguồn ảnh thực tế; nhật ký sự cố hiển thị PERSON_DETECTED.
- [ ] **Nghiệm thu thực tế:** Kiểm thử RGB/IR trong tối, video evidence và tải đồng thời ba AI trên robot/VPS trước khi xác nhận giám sát ban đêm.

### Khu vực cảnh báo
- [x] Hiển thị khu vực đang xác định và khu vực ước tính theo nhiệm vụ. Cập nhật danh sách và cửa sổ chi tiết qua sự kiện cảnh báo hiện có.
- [x] Hiển thị tên khu vực và trạng thái chuyển vùng trong cảnh báo. Dùng thời điểm phát hiện và cập nhật khu vực trên thông báo gốc.

- [x] Hiển thị tên khu vực hiện tại từ trạng thái robot và nhiệm vụ. Khi chưa xác định, hiển thị trạng thái tương ứng.

### Định vị khi bắt đầu nhiệm vụ

- [x] Hiển thị giai đoạn robot đang xác định vị trí và lý do nhiệm vụ không thể bắt đầu.

- [x] Cập nhật khu vực ngay trên thông báo đã hiển thị khi robot gửi vị trí bổ sung.

## Cảm biến môi trường

- [x] Hiển thị ppm và tuổi mẫu MQ-2, MQ-135 trên Tổng quan, bỏ khối Cảnh báo môi trường.

## Giao diện sáng và tối trên Web

- [x] Thêm nút chuyển giao diện ở màn đăng nhập, đăng ký và thanh điều hướng. Mặc định dùng giao diện sáng và ghi nhớ lựa chọn trên trình duyệt.
- [x] Kiểm tra hiển thị của gia chủ và quản trị viên, thông báo giới hạn truy cập của thành viên, màu cảnh báo và các màn hình hẹp.
- [x] Kiểm tra lại 18 mục của gia chủ, 3 mục quản trị, 6 nhóm cài đặt và các hộp thoại xác nhận chính ở cả giao diện sáng và tối.
- [x] Sửa trạng thái tải, lỗi, thử lại và đánh dấu đã đọc trong bảng thông báo. Kiểm tra phím Enter và Escape trong các hộp thoại.
- [x] Giữ nền trắng dưới phần trong suốt của bản đồ 2D trong giao diện tối và kiểm tra với bản đồ đã có phòng và tường.
- [ ] Kiểm tra riêng việc tích hợp khôi phục mật khẩu. Hộp thoại hiện chuyển bước bằng bộ đếm giờ, chưa gửi yêu cầu đặt lại mật khẩu.

## Hủy nhiệm vụ từ Camera

- [x] Chỉ hiện nút Hủy nhiệm vụ màu hổ phách khi có nhiệm vụ có thể hủy. Hiển thị chi tiết và yêu cầu xác nhận trước khi gửi.
- [x] Kiểm tra đổi nhiệm vụ trong lúc xác nhận, chờ phản hồi, lỗi hủy và dừng khi lái tay trên Chrome.
- [x] Ẩn các nút lái và thanh tốc độ trên Camera khi robot có nhiệm vụ, giải thích cách lái lại và chặn phím di chuyển kể cả khi người dùng đang giữ phím.

## Quyền mặc định của thành viên (20/12/2026)

- [x] Đổi tên quyền thành “Thực hiện nhiệm vụ” trong quyền mặc định và quyền riêng.
- [x] Cho gia chủ tùy chỉnh bảy quyền, chọn nhanh 0, 3, 6 hoặc 7 quyền và hoàn tác trước khi lưu.
- [x] Cập nhật danh sách sau khi lưu, giữ quyền riêng, kiểm tra xung đột và ẩn phần chỉnh mặc định với thành viên.
