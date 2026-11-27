# HSMIBot OS — Development Rules & Guardrails for AI & Engineers

> **Dự án:** HSMIBot — Autonomous Smart Butler & Home Inspection Robot  
> **Phân hệ:** Web Application (`FE-Web-HSMIBot/web`)  
> **Cập nhật:** 2026-11-11  
> **Quy định:** BẮT BUỘC TUÂN THỦ 100% — KHÔNG CÓ NGOẠI LỆ  

Tài liệu này chứa các quy tắc sống còn khi phát triển, sửa lỗi và tối ưu hóa hệ sinh thái Frontend **HSMIBot OS**. Mọi kỹ sư phần mềm và AI Coding Assistant (Antigravity, Cursor, Claude Code, Copilot) **bắt buộc phải đọc và tuân thủ nghiêm ngặt**.

---

## 1. Những Điều AI TUYỆT ĐỐI KHÔNG ĐƯỢC LÀM (Strict Don'ts)

> [!CAUTION]
> **ĐIỀU CẤM KỴ SỐ 1: LUÔN TẠO NHÁNH MỚI TRƯỚC KHI COMMIT & PUSH — TUYỆT ĐỐI KHÔNG COMMIT/PUSH THẲNG VÀO MAIN**  
> AI tuyệt đối **KHÔNG ĐƯỢC** commit hoặc push trực tiếp vào nhánh `main` (hoặc `master`).
> Bất cứ khi nào người dùng yêu cầu commit và push (chỉ thực hiện khi nhận được chỉ thị rõ ràng từ người dùng), AI **BẮT BUỘC PHẢI LUÔN TẠO NHÁNH MỚI** (`git checkout -b feat/...` hoặc `fix/...`), sau đó mới tiến hành commit trên nhánh mới và push nhánh mới lên remote (`git push -u origin <tên-nhánh>`), kèm đường dẫn tạo Pull Request.
> Tuyệt đối **KHÔNG ĐƯỢC** tự ý chạy các lệnh `git commit`, `git push`, hoặc `git merge` nếu chưa có chỉ thị từ người dùng. Mọi thay đổi mã nguồn phải được giữ ở trạng thái Unstaged/Staged để người dùng xem lại diff trước.

> [!CAUTION]
> **ĐIỀU CẤM KỴ SỐ 2: KHÔNG MOCK DỮ LIỆU ĐÈ LÊN API THỰC TẾ**  
> Tuyệt đối không tự ý viết dữ liệu giả (Hardcoded Mock Data) để ghi đè lên các API thực tế của hệ thống. Mọi tương tác dữ liệu phải đi qua tầng Service gọi tới Spring Boot Backend (`BE-HSMIBot`). Nếu API đang offline hoặc Robot chưa kết nối, phải xử lý ngoại lệ theo đúng mã lỗi trả về hoặc hiển thị trạng thái ngắt kết nối an toàn.

> [!CAUTION]
> **ĐIỀU CẤM KỴ SỐ 3: KHÔNG BYPASS PHÂN QUYỀN GIA ĐÌNH (RBAC HOUSE AUTHORIZATION)**  
> Tuyệt đối không ẩn hoặc bỏ qua các bước kiểm tra vai trò `OWNER` và `MEMBER`.
> - Quyền `OWNER`: Toàn quyền kích hoạt bản đồ nhà (`Active Map`), xóa ảnh/video trên Cloud, mời/xóa thành viên, điều khiển thủ công (`Teleop`), bấm dừng khẩn cấp (`E-Stop`), chỉnh sửa kịch bản tuần tra.
> - Quyền `MEMBER`: Chỉ có quyền xem camera, theo dõi vị trí trên bản đồ, xem và tải media, gửi lệnh chạy kịch bản có sẵn. Không được phép chỉnh sửa cấu hình ngôi nhà.

> [!CAUTION]
> **ĐIỀU CẤM KỴ SỐ 4: KHÔNG ĐƯỢC TRIM MẬT KHẨU NGƯỜI DÙNG**  
> Tuyệt đối không sử dụng `password.trim()` trong các form Đăng ký, Đăng nhập, Đổi mật khẩu. Khoảng trắng là một phần hợp lệ của mật khẩu và được tính vào giới hạn 72 byte UTF-8 của thuật toán BCrypt trên máy chủ backend.

> [!CAUTION]
> **ĐIỀU CẤM KỴ SỐ 5: KHÔNG HARDCODE ĐỊA CHỈ URL MÔI TRƯỜNG**  
> Tuyệt đối không viết cứng `http://localhost:8080`, `http://192.168.1.x` hoặc `https://hsmibot.io.vn` vào trong mã nguồn TypeScript/TSX. Toàn bộ cấu hình mạng phải được nạp qua biến môi trường Vite:
> - `import.meta.env.VITE_API_BASE_URL` (API Backend)
> - `import.meta.env.VITE_WS_URL` (WebSocket Telemetry)
> - `import.meta.env.VITE_GOOGLE_CLIENT_ID` (Google OAuth Client)

> [!CAUTION]
> **ĐIỀU CẤM KỴ SỐ 6: KHÔNG CACHE DỮ LIỆU AN TOÀN TRỌNG YẾU (SAFETY-CRITICAL TELEMETRY)**  
> Tuyệt đối không áp dụng cơ chế Cache bộ nhớ cho:
> 1. Trạng thái nút bấm Dừng khẩn cấp (**E-Stop**).
> 2. Luồng phím điều khiển di chuyển trực tiếp (**Teleop**).
> 3. Cảnh báo cháy nổ khí gas tức thời (**Environment Critical Episodes**).  
> Các dữ liệu này bắt buộc phải giao tiếp thời gian thực không độ trễ.

> [!CAUTION]
> **ĐIỀU CẤM KỴ SỐ 7: TUÂN THỦ RANH GIỚI NỀN TẢNG — WEB DÀNH CHO OWNER, MOBILE APP DÀNH CHO MEMBER**  
> Định hướng sản phẩm quy định rõ ràng ranh giới nền tảng giữa Web và Mobile App:
> 1. **Web Frontend (`FE-Web-HSMIBot`):** Nền tảng trung tâm chỉ huy kỹ thuật cao dành riêng cho **Chủ nhà (OWNER)** (và Quản trị hệ thống `ADMIN`). Bao gồm toàn bộ các tính năng quản trị phức tạp: Lập bản đồ SLAM Studio, phân vùng an ninh (Zones/Endpoints), bộ soạn kịch bản tuần tra đa bước (Workflow Builder), lịch trình tuần tra (Scheduler), mời/gỡ thành viên, và cấu hình chính sách phân quyền truy cập (`HouseAccessPolicy`).
> 2. **Mobile App:** Nền tảng di động tiêu dùng tiện lợi dành riêng cho **Thành viên gia đình (MEMBER)**. Tập trung vào trải nghiệm nhận thông báo đẩy tức thời (Push Notification báo cháy, khí gas, người lạ), xem camera trực tiếp (nếu Owner cho phép), xem thư viện ảnh/video clip 10s (nếu Owner cho phép), và kích hoạt các kịch bản tuần tra nhanh định sẵn. Tuyệt đối không đưa các công cụ quản trị nặng (SLAM, sửa bản đồ, soạn kịch bản, chỉnh phân quyền) sang phía Mobile App.

---

## 2. Quy Tắc Viết Code Chuẩn Mực (Code Standards & Best Practices)

### 2.1. Triệt Tiêu Chớp Nháy Nội Dung Rỗng (Zero FOUC Rule)
- Khi nạp dữ liệu từ máy chủ (trang Media Captures, Danh sách thành viên, Bản đồ), **bắt buộc** sử dụng cờ `hasLoadedOnce` kết hợp SWR In-Memory Cache.
- Khung xương Skeleton Shimmer **phải hiển thị ngay lập tức** trong lúc dữ liệu đang tải.
- Trạng thái rỗng (Empty State) chỉ được phép xuất hiện khi thỏa mãn điều kiện:
  ```typescript
  hasLoadedOnce && data.length === 0 && !loading
  ```

### 2.2. Kiểm Thử và Đóng Gói Toàn Diện (Verification Before Done)
Mỗi khi chỉnh sửa hoặc thêm mới tính năng, AI và kỹ sư **bắt buộc** phải chạy hai lệnh kiểm tra tại thư mục `FE-Web-HSMIBot/web`:
```powershell
# 1. Chạy toàn bộ Unit Tests (Đảm bảo 100% tests PASS)
npm run test

# 2. Kiểm tra biên dịch TypeScript và đóng gói Production (0 Errors)
npm run build
```
Nếu có bất kỳ lỗi cú pháp JSX, sai lệch kiểu dữ liệu TypeScript hoặc bài test bị fail, **phải sửa chữa triệt để** trước khi báo cáo kết quả cho người dùng.

### 2.3. Bảo Toàn Chuẩn Hóa Song Ngữ (i18n Consistency)
Mọi văn bản hiển thị trên giao diện người dùng (Tiêu đề, Phụ đề, Nút bấm, Thông báo lỗi, Trạng thái) đều phải hỗ trợ đầy đủ **Tiếng Việt (mặc định)** và **Tiếng Anh**. Sử dụng `LanguageContext` hoặc bộ từ điển đồng bộ, không bỏ sót văn bản hardcoded tiếng Anh khi đang ở chế độ tiếng Việt và ngược lại.

### 2.4. Bảo Vệ Toàn Vẹn Tài Liệu & Chú Thích (Documentation Integrity)
Giữ nguyên toàn bộ các khối comment JSDoc, chú thích logic nghiệp vụ và header bản quyền hiện có trong file nguồn. Không xóa bỏ các dòng mã chú thích giải thích lý do xử lý lỗi ngoại lệ.

### 2.5. Xử Lý Lỗi Tường Minh (Normalized Error Handling)
Không sử dụng `catch (err) { console.log(err); }` âm thầm nuốt lỗi. Mọi lỗi gọi API phải được bóc tách mã lỗi (`err.response?.data?.error?.code`) và thông báo lên Toast với nội dung dễ hiểu nhất cho gia chủ.

---

## 3. Quy Định UX & Copywriting Giao Diện Dành Cho Khách Hàng (Consumer UX & Copywriting Guidelines)

> [!IMPORTANT]
> **TIÊU CHUẨN GIAO DIỆN KHÁCH HÀNG (CONSUMER-FACING UI):**
> Hệ thống HSMIBot OS hướng tới đối tượng người dùng cuối (chủ nhà, gia đình). Do đó, giao diện **bắt buộc phải sử dụng ngôn ngữ tự nhiên, phổ thông, gần gũi và dễ hiểu**, tuyệt đối **không sử dụng thuật ngữ kỹ thuật, từ ngữ chuyên ngành hoặc hiển thị ID/khóa chính cơ sở dữ liệu**.

### 3.1. Tuyệt Đối Không Hiển Thị ID & Khóa Chính Hệ Thống (No Raw System IDs / Primary Keys)
1. **Loại bỏ hoàn toàn các mã ID kỹ thuật:**
   - Không hiển thị các mã định danh thô như: `#1105`, `alert.id`, `item.alertId`, `recipientId`, `houseId`, `missionId`, `stepId`, `zoneId`, `endpointId`, `eventId`, `mapId`, `robotId` lên giao diện người dùng.
   - Bảng cảnh báo và lịch sử thông báo **không để cột ID/STT là khóa kỹ thuật**. Cảnh báo được nhận diện qua tiêu đề, phân loại, thời gian và huy hiệu trạng thái.
2. **Modal chi tiết sự cố:**
   - Thay vì hiển thị `Mã sự cố: #1105 • Cháy • 18:09:28`, hiển thị rõ ràng: `Phân loại: Cháy • 18:09:28 27/11/2026`.

### 3.2. Loại Bỏ Thuật Ngữ Kỹ Thuật & Chuyên Ngành (Zero Technical Jargon)
1. **Từ ngữ hệ thống / backend cấm hiển thị trực tiếp:**
   - `Backend ghi nhận` $\rightarrow$ Thay bằng: `Thời gian ghi nhận` hoặc `Thời gian đo`.
   - `Lần đo Workflow` $\rightarrow$ Thay bằng: `Lần đo môi trường gần nhất`.
   - `MIME Type` $\rightarrow$ Thay bằng: `Định dạng tệp`.
   - `Metadata` $\rightarrow$ Thay bằng: `Thông tin đính kèm` hoặc `Bằng chứng`.
   - `Storage URL / File Path` $\rightarrow$ Thay bằng: `Đường dẫn xem tệp`.
   - `Pose (x, y, yaw)` $\rightarrow$ Thay bằng: `Vị trí: (X m, Y m)`.
   - `Pi / Gateway / ROS Node` $\rightarrow$ Thay bằng: `Robot tuần tra` hoặc `Hệ thống an ninh`.
   - `YAML config` $\rightarrow$ Thay bằng: `Cấu hình không gian nhà`.

### 3.3. Ánh Xạ Chuẩn Hóa Enum Sang Ngôn Ngữ Phổ Thông (Natural Language Enum Mapping)
Mọi enum từ API Backend phải được chuyển đổi (map) sang nhãn tiếng Việt / tiếng Anh đời thường:
- **Nguồn phát (`source`):**
  - `ROBOT` $\rightarrow$ `Robot tuần tra` (`Patrol Robot`)
  - `SENSOR` $\rightarrow$ `Cảm biến môi trường` (`Environmental Sensor`)
  - `SYSTEM` $\rightarrow$ `Hệ thống tự động` (`Automated System`)
  - `MANUAL` $\rightarrow$ `Người dùng` (`User`)
- **Trạng thái cảnh báo (`status`):**
  - `ACTIVE` $\rightarrow$ `Cần xử lý` (`Action Needed`)
  - `RESOLVED` $\rightarrow$ `Đã an toàn` (`Safe`)
  - `ACKNOWLEDGED` $\rightarrow$ `Đã ghi nhận` (`Noted`)
- **Trạng thái tệp media (`uploadStatus`):**
  - `AVAILABLE` $\rightarrow$ `Đã lưu trữ` (`Stored` / `Available`)
  - `PENDING` $\rightarrow$ `Đang tải lên` (`Uploading`)
  - `FAILED` $\rightarrow$ `Lỗi tải lên` (`Upload Failed`)
- **Kênh thông báo (`deliveryChannel`):**
  - `IN_APP` $\rightarrow$ `Ứng dụng` (`In-App`)
  - `PUSH` $\rightarrow$ `Thông báo đẩy` (`Push`)
  - `EMAIL` $\rightarrow$ `Email`
  - `SMS` $\rightarrow$ `Tin nhắn SMS` (`SMS`)
