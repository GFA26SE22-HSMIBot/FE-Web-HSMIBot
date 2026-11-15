# HSMIBot OS — Web Frontend Architecture Specification

> **Dự án:** HSMIBot — Autonomous Smart Butler & Home Inspection Robot  
> **Phân hệ:** Web Application (`FE-Web-HSMIBot/web`)  
> **Cập nhật:** 2026-11-15  
> **Tiêu chuẩn:** Clean Architecture, Feature-Sliced Structure, SWR In-Memory Caching, Realtime WebSocket & Fault-Tolerant Polling  

---

## 1. Công nghệ Sử dụng (Tech Stack)

| Lớp (Layer) | Công nghệ | Phiên bản | Mục đích & Vai trò kiến trúc |
| :--- | :--- | :---: | :--- |
| **Core Framework** | React | `^19.0.0` | Thư viện UI reactive hàng đầu, tối ưu hiệu năng kết xuất với React Compiler & Concurrent Features |
| **Language** | TypeScript | `^5.7.0` | Kiểm soát kiểu tĩnh nghiêm ngặt, đảm bảo an toàn kiểu dữ liệu đồng bộ với DTOs của Spring Boot Backend |
| **Build Tool & Bundler** | Vite | `^6.0.0` | Công cụ đóng gói siêu tốc, Hot Module Replacement (HMR) tức thì dưới 50ms |
| **Styling & CSS** | Tailwind CSS | `^4.0.0` | Utility-first CSS engine thế hệ mới `@tailwindcss/vite`, build trực tiếp không qua PostCSS |
| **Icons** | Heroicons & Lucide | `^2.1` / `^0.4` | Hệ thống biểu tượng vector sắc nét chuẩn công nghiệp cho bảng điều khiển IoT |
| **Realtime Messaging** | STOMP over SockJS | `@stomp/stompjs` | Kết nối WebSocket song công tới máy chủ `/ws/hsmibot-live` nhận Telemetry và Tọa độ |
| **Canvas 2D Engine** | HTML5 Canvas API | Native | Kết xuất bản đồ Occupancy Grid PGM, chuyển đổi hệ tọa độ Robot và lớp phủ Waypoint |
| **Testing Suite** | Vitest & Testing Library | `^3.0` / `^16.0` | Kiểm thử đơn vị (Unit Test) và kiểm thử giao diện tự động, mô phỏng phản hồi API |

---

## 1.1. Phân Định Kiến Trúc Nền Tảng (Platform Architecture Boundaries)

Hệ thống HSMIBot phân định kiến trúc rõ rệt giữa hai phân hệ máy trạm và di động:
1. **Web Application (`FE-Web-HSMIBot` — Dành cho Chủ nhà `OWNER`):**
   - Đóng vai trò là **Bàn điều khiển trung tâm (Master Command Center)** với mật độ thông tin cao, hỗ trợ chuột và bàn phím.
   - Chịu trách nhiệm toàn bộ các tính năng quản trị chuyên sâu: Quét bản đồ SLAM thời gian thực (Mapping Studio), thiết lập đa bản đồ, cấu hình điểm an ninh và phân vùng, bộ dựng kịch bản tuần tra (Workflow Builder), lịch trình tự động (Scheduler), quản lý thành viên gia đình và thiết lập chính sách phân quyền cho Member (`HouseAccessPolicy`).
2. **Mobile Application (Dành cho Thành viên `MEMBER`):**
   - Đóng vai trò là **Trợ lý gia đình di động (Consumer Household Assistant)** tối ưu cho màn hình cảm ứng điện thoại.
   - Chịu trách nhiệm trải nghiệm tiêu dùng thường nhật: Nhận thông báo đẩy (Push Notifications FCM) khi có rò rỉ khí gas, khói hoặc người lạ; xem camera trực tiếp và vị trí robot (khi được Owner cho phép); xem thư viện ảnh/video clip (khi được Owner cho phép); và kích hoạt nhanh các kịch bản tuần tra mẫu (Quick Presets) bằng 1 chạm.
   - Tuyệt đối không tích hợp các luồng quản trị nặng (SLAM, sửa bản đồ, soạn kịch bản, chỉnh phân quyền) vào Mobile App.

---

## 2. Cấu trúc Thư mục Dự án (Feature-Sliced Directory Structure)

Mã nguồn frontend được tổ chức theo kiến trúc phân tách tính năng (**Feature-Sliced Architecture**), đảm bảo tính module hóa cao, dễ dàng bảo trì và mở rộng:

```text
FE-Web-HSMIBot/
├── docs/                           # Tài liệu thiết kế, API contract và hướng dẫn tích hợp
├── deploy/                         # Dockerfile, Nginx config và kịch bản triển khai production
├── web/
│   ├── public/                     # Tài nguyên tĩnh: favicon, PGM demo maps, âm thanh cảnh báo
│   ├── src/
│   │   ├── assets/                 # Logo thương hiệu, hình minh họa robot SVG/PNG
│   │   ├── components/             # Các thành phần giao diện tái sử dụng toàn cục (Shared UI)
│   │   │   ├── ui/                 # Button, Card, Modal, Input, Badge, Toast, Tooltip, Skeleton
│   │   │   ├── layout/             # Sidebar, Header, UserMenu, HouseSelector, LanguageToggle
│   │   │   └── guard/              # ProtectedRoute, OwnerGuard, EligibilityGuard
│   │   ├── context/                # Trạng thái toàn cục React Context
│   │   │   ├── AuthContext.tsx     # Quản lý phiên đăng nhập, JWT, refresh token
│   │   │   ├── HouseContext.tsx    # Ngôi nhà hiện tại, vai trò thành viên (OWNER/MEMBER)
│   │   │   ├── ThemeContext.tsx    # Chế độ sáng/tối (Dark/Light mode)
│   │   │   └── LanguageContext.tsx # Song ngữ Tiếng Việt (VI) / Tiếng Anh (EN)
│   │   ├── features/               # Các phân hệ nghiệp vụ độc lập (Feature Modules)
│   │   │   ├── auth/               # Đăng nhập, Đăng ký, OTP verification, Google Auth
│   │   │   ├── dashboard/          # Bảng điều khiển tổng hợp, trạng thái Robot, thẻ cảnh báo
│   │   │   ├── camera/             # Stream MJPEG trực tiếp, Teleop pad, Bộ sưu tập Media
│   │   │   │   ├── components/     # RobotCaptureGallery, LiveCameraFeed, TeleopControl
│   │   │   │   ├── hooks/          # useMediaCaptures, useTeleopControl
│   │   │   │   └── types/          # CaptureRequest, MediaFile, TeleopPayload
│   │   │   ├── mapping/            # Đa bản đồ V63, SLAM Mapping Studio, Chỉnh giao diện 2D 1:1
│   │   │   │   ├── components/     # SlamCanvas, CustomBlueprintSvgLayer, Map2DEditorInspector, Map2DVersionHistoryModal
│   │   │   │   ├── pages/          # SlamStudioPage, Map2DEditorPage (#map_2d_editor), MapManagementPage
│   │   │   │   ├── hooks/          # useHouseMaps, useSlamStreaming, useMapCoordinate
│   │   │   │   └── utils/          # pgmDecoder, mapOccupancy, blueprintGeometry (tọa độ 1:1)
│   │   │   ├── missions/           # Soạn kịch bản tuần tra, giám sát tiến độ, lịch tự động
│   │   │   │   ├── components/     # WorkflowBuilder, StepCard, MissionExecutionModal
│   │   │   │   └── hooks/          # useWorkflowExecution, useMissionLogs
│   │   │   ├── family/             # Quản lý thành viên gia đình, hồ sơ khuôn mặt, đồng bộ SSD
│   │   │   │   ├── pages/          # FamilyMembersPage, FaceProfilePage
│   │   │   │   └── hooks/          # useFamilyMembers, useFaceGallerySync
│   │   │   ├── telemetry/          # Đo lường môi trường (MQ2, MQ135, C°), lịch sử pin
│   │   │   └── settings/           # Cấu hình Robot, mạng WiFi, tham số ngưỡng an toàn
│   │   ├── hooks/                  # Custom React Hooks dùng chung (Global Hooks)
│   │   │   ├── useLiveRobotStatus  # Lắng nghe trạng thái Robot từ WebSocket kèm fallback Polling
│   │   │   ├── useDebounce         # Trì hoãn input tìm kiếm, chống spam request
│   │   │   └── useInterval         # Quản lý timer chu kỳ an toàn
│   │   ├── services/               # Tầng giao tiếp HTTP API (API Client Layer)
│   │   │   ├── apiClient.ts        # Axios/Fetch instance với cơ chế Refresh Token tự động
│   │   │   ├── authService.ts      # Gọi API xác thực, OTP, đổi mật khẩu
│   │   │   ├── cameraService.ts    # Gọi API chụp ảnh độc lập, tải file media
│   │   │   ├── mapService.ts       # Gọi API quản lý bản đồ đa tầng V63, kích hoạt bản đồ
│   │   │   ├── mapBlueprintApi.ts  # Gọi API lưu nháp/áp dụng/lịch sử bản vẽ 2D V66 & event đồng bộ
│   │   │   └── missionService.ts   # Gọi API điều phối kịch bản, hủy nhiệm vụ
│   │   ├── types/                  # Định nghĩa kiểu dữ liệu đồng bộ với Backend
│   │   └── utils/                  # Hàm tiện ích: format ngày giờ, tính SHA-256, chuẩn hóa lỗi
│   ├── package.json
│   ├── vite.config.ts
│   └── tsconfig.json
├── PRD.md                          # Tài liệu Yêu cầu Sản phẩm
├── ARCHITECTURE.md                 # Tài liệu Kiến trúc Hệ thống (File này)
├── DESIGN.md                       # Quy chuẩn Thiết kế Giao diện (Design System)
├── RULES.md                        # Quy tắc Viết Code & Điều cấm kỵ đối với AI
├── TASKS.md                        # Danh sách Công việc Chi tiết từng Phân hệ
└── PROGRESS.md                     # Báo cáo Tiến độ & Lỗi đã giải quyết
```

---

## 3. Các Luồng Dữ liệu Cốt lõi (Core Data Flows)

```
+-----------------------------------------------------------------------------------------+
|                                  KIẾN TRÚC TỔNG THỂ DỮ LIỆU                              |
+-----------------------------------------------------------------------------------------+
                                                                                           
 [ Trình duyệt Web ]                                                                      
         |                                                                                
         +-- (1) RESTful APIs (JWT + HttpOnly Cookie) ----> [ Spring Boot VPS (BE) ]       
         |                                                               |                
         +-- (2) WebSocket / STOMP Telemetry <------------+              | (MQTT v2)      
         |         (Fallback Polling khi WS ngắt)         |              v                
         |                                                +----> [ Robot Gateway / ROS2 ] 
         +-- (3) MJPEG Video Stream (Port 8080/8888) <----+        (Pi 5 + N100 MiniPC)   
```

### 3.1. Luồng Xác thực & Tự động Làm mới Phiên (Auth & Silent Refresh Flow)
1. **Khởi tạo phiên:** Người dùng đăng nhập bằng Email/Password hoặc Google OAuth. Backend trả về Access Token trong JSON response body và thiết lập Refresh Token trong cookie `hsmibot_refresh` (`HttpOnly`, `SameSite=Lax`, `Secure`).
2. **Gọi API:** Mọi request được gắn header `Authorization: Bearer <AccessToken>`.
3. **Xử lý 401 Unauthorized:** Interceptor bắt mã lỗi `401 TOKEN_EXPIRED`, tự động đẩy các request tiếp theo vào hàng đợi tạm thời (`refreshQueue`) và phát lệnh `POST /api/auth/refresh` bằng cookie HttpOnly.
4. **Xoay vòng phiên (Token Rotation):** Sau khi nhận Access Token mới, giải phóng hàng đợi và thực thi lại các request bị gián đoạn mà người dùng không hề bị đá văng khỏi màn hình.

### 3.2. Luồng Trực tiếp Trạng thái Robot (Hybrid Telemetry: WebSocket + Polling Fallback)
1. Ứng dụng thiết lập kết nối STOMP tới `/ws/hsmibot-live` và đăng ký lắng nghe (subscribe) topic `/topic/houses.{houseId}.robots.{robotId}.telemetry`.
2. Khi Robot gửi gói tin MQTT `TELEMETRY` lên Backend, dữ liệu được broadcast ngay lập tức xuống Web client (độ trễ $< 100\text{ ms}$).
3. **Cơ chế chịu lỗi (Fault-Tolerant Fallback):** Nếu mạng chập chờn khiến kết nối WebSocket bị đứt (`CLOSED` hoặc `ERROR`), hook `useLiveRobotStatus` tự động chuyển đổi sang cơ chế Polling `GET /api/robots/{robotId}/status` với chu kỳ $2.5\text{ s}$ và âm thầm thử kết nối lại WebSocket ở chế độ nền. Không bao giờ để giao diện người dùng bị treo cứng.

### 3.3. Cơ chế Bộ đệm Trong Bộ nhớ SWR (Stale-While-Revalidate In-Memory Cache)
Nhằm đạt mục tiêu **0ms thời gian phản hồi** khi chuyển trang và chống chớp nháy màn hình, hệ thống áp dụng pattern SWR In-Memory:

```text
[ Người dùng chọn trang N hoặc đổi tab ]
                  │
                  ├──> [ Kiểm tra In-Memory Cache ] ── Có ──> [ Kết xuất dữ liệu ngay lập tức (0ms) ]
                  │                                                          │
                  └──> [ Gửi API Request ngầm ]                              │ (Cập nhật giao diện mượt mà)
                                │                                            │
                                └──> [ Nhận dữ liệu tươi từ Server ] ────────┘
                                                │
                                                └──> [ Ghi đè vào Cache + Prefetch trang N-1, N+1 ]
```

- **Khóa bộ nhớ (Cache Key):** Được định danh duy nhất theo tham số: `${houseId}_${robotId}_page_${page}_size_${size}_filter_${filter}`.
- **Tải trước ngầm (Background Prefetching):** Khi tải thành công trang $N$, hệ thống tự động tải trước trang $N-1$ (nếu có) và trang $N+1$ lưu vào bộ nhớ cache. Khi người dùng bấm nút Next/Previous, dữ liệu đã sẵn sàng để hiển thị tức thì.
- **Làm mới bộ nhớ (Cache Invalidation):** Khi phát sinh các hành vi ghi (Xóa ảnh, Tạo thành viên, Đổi bản đồ hoạt động), bộ đệm tương ứng lập tức bị xóa bỏ để nạp dữ liệu mới nhất.

### 3.4. Luồng Kết xuất Bản đồ 2D Canvas (Occupancy Grid PGM & Robot Pose)
1. **Nạp dữ liệu:** Bản đồ Occupancy Grid được tải về dưới dạng chuỗi byte PGM nén hoặc Base64 kèm tệp thông số YAML (`resolution`, `origin: [x, y, yaw]`).
2. **Giải mã PGM:** Hàm giải mã xử lý mảng độ xám 8-bit (Grayscale):
   - Giá trị $0$: Vùng tự do di chuyển (Free space - hiển thị màu trắng/xám nhạt `#F1F5F9`).
   - Giá trị $100$: Chướng ngại vật / Tường nhà (Occupied space - hiển thị màu đen/xanh đậm `#0F172A`).
   - Giá trị $-1$ (hoặc $205$): Không gian chưa khám phá (Unknown space - hiển thị màu xám sọc mờ).
3. **Chuyển đổi Tọa độ Thế giới thực sang Tọa độ Màn hình:**
   $$\begin{aligned}
   u &= \frac{x_{\text{world}} - x_{\text{origin}}}{\text{resolution}} \\
   v &= \text{height}_{\text{canvas}} - \frac{y_{\text{world}} - y_{\text{origin}}}{\text{resolution}}
   \end{aligned}$$
4. **Vẽ lớp phủ động (Dynamic Overlays):**
   - Vị trí & Hướng nhìn Robot ($x, y, \theta$): Vẽ hình tam giác định hướng có bóng phát sáng (Glow aura).
   - Điểm đến an ninh (`Endpoints`): Vẽ biểu tượng đinh ghim màu cờ.
   - Vùng cấm / Vùng tuần tra (`Zones`): Vẽ các đa giác bán trong suốt kèm viền nét đứt.

---

## 4. Quản lý Trạng thái & Phân tầng Ứng dụng (State Management Layers)

1. **Server State (Dữ liệu máy chủ):** Được quản lý bởi Custom Hooks kết hợp SWR Cache (`useHouseMaps`, `useMediaCaptures`, `useFamilyMembers`). Không lưu trữ dữ liệu này vào Redux/Zustand để tránh rác bộ nhớ và lệch pha phiên bản (Stale Data).
2. **Global Client State (Trạng thái toàn cục giao diện):**
   - `AuthContext`: Lưu trữ thông tin tài khoản hiện tại, vai trò hệ thống (`system_role`), trạng thái xác thực.
   - `HouseContext`: Lưu trữ thông tin ngôi nhà đang chọn, vai trò gia đình (`OWNER` hoặc `MEMBER`), danh sách robot thuộc nhà.
   - `LanguageContext`: Ngôn ngữ hiển thị (`vi` hoặc `en`), tự động đồng bộ vào `localStorage`.
3. **Local Component State (Trạng thái cục bộ):**
   - Bộ lọc tìm kiếm, trạng thái mở/đóng Modal, chỉ số trang hiện tại, vị trí con trỏ chuột trên Canvas.

---

## 5. Chiến lược Xử lý Ngoại lệ & Độ tin cậy (Error Handling & Resilience)

1. **Chuẩn hóa lỗi (Error Normalization):**
   - Mọi lỗi từ Backend trả về theo định dạng chuẩn:
     ```json
     {
       "error": {
         "code": "ACTIVE_MAP_NOT_SET",
         "message": "Ngôi nhà chưa thiết lập bản đồ hoạt động cho Robot",
         "fieldErrors": []
       }
     }
     ```
   - Frontend có bảng tra cứu mã lỗi (Error Dictionary) để dịch sang thông báo thân thiện tương ứng với ngôn ngữ người dùng đã chọn.
2. **Phòng chống chớp nháy nội dung rỗng (FOUC Elimination):**
   - Áp dụng cờ `hasLoadedOnce` kết hợp SWR Cache.
   - Trạng thái trống (Empty State) **chỉ được phép hiển thị** khi đã hoàn thành ít nhất một lần nạp dữ liệu từ máy chủ và số lượng bản ghi thực sự bằng 0 (`hasLoadedOnce && data.length === 0 && !loading`).
3. **Xử lý ngắt kết nối mạng (Offline Banner):**
   - Lắng nghe sự kiện `window.addEventListener('offline')` để hiển thị thanh cảnh báo mất mạng trên đầu trang và khóa các nút bấm điều khiển Robot nhằm đảm bảo an toàn tuyệt đối.
