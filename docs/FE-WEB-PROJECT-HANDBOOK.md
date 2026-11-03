# HSMIBot — Sổ tay Kiến trúc & Đặc tả Hệ thống Phân hệ Web (FE-Web-HSMIBot)

> **Tài liệu bàn giao kỹ thuật & kiến trúc phân hệ Frontend Web**  
> Dành cho: Kỹ sư Frontend, Fullstack và các thành viên phát triển kế thừa dự án HSMIBot.  
> **Ngày cập nhật:** 2026-11-03  
> **Phiên bản:** 2.2.0 (Dual-View Architectural Mapping & 3D Gazebo Sim Workspace)  
> **Nguồn sự thật:** Mã nguồn thực tế tại nhánh làm việc của repository `FE-Web-HSMIBot`.

---

## 📌 Mục lục

- [0. Tóm tắt phát hiện & Quy tắc cốt lõi (Core Principles & Gotchas)](#0-tóm-tắt-phát-hiện--quy-tắc-cốt-lõi-core-principles--gotchas)
- [A. Tổng quan Kiến trúc Phân hệ Web](#a-tổng-quan-kiến-trúc-phân-hệ-web)
- [B. Chu trình Xác thực, Phân quyền & Quản lý Nhà](#b-chu-trình-xác-thực-phân-quyền--quản-lý-nhà)
- [C. Phân hệ Bản đồ 2D, Canvas & Tọa độ Robot](#c-phân-hệ-bản-đồ-2d-canvas--tọa-độ-robot)
  - [C1. Đặc tả Bản đồ Chính thức (Map Metadata)](#c1-đặc-tả-bản-đồ-chính-thức-map-metadata)
  - [C2. Công thức Toán học Chuyển đổi Tọa độ](#c2-công-thức-toán-học-chuyển-đổi-tọa-độ)
  - [C3. Phân biệt SAVE Cấu hình vs SYNC NOW](#c3-phân-biệt-save-cấu-hình-vs-sync-now)
  - [C4. Bản đồ 2D Đa chế độ: Map Người dùng ↔ Map Robot SLAM ↔ Đối chiếu](#c4-bản-đồ-2d-đa-chế-độ-map-người-dùng--map-robot-slam--đối-chiếu)
  - [C5. Tự động Sinh Khóa (Auto-Key) & Ngăn Mất Bản Nháp (Unsaved Draft Modal)](#c5-tự-động-sinh-khóa-auto-key--ngăn-mất-bản-nháp-unsaved-draft-modal)
- [D. Phân hệ Quy trình (Workflow) & Nhiệm vụ (Mission)](#d-phân-hệ-quy-trình-workflow--nhiệm-vụ-mission)
- [E. Kênh Giao tiếp Thời gian thực & Không gian Mô phỏng](#e-kênh-giao-tiếp-thời-gian-thực--không-gian-mô-phỏng)
  - [E1. Kênh Giao tiếp Thời gian thực (Real-time Channels)](#e1-kênh-giao-tiếp-thời-gian-thực-real-time-channels)
  - [E2. Không gian Mô phỏng 3D Kiến trúc Gazebo (3D Gazebo Sim Viewport)](#e2-không-gian-mô-phỏng-3d-kiến-trúc-gazebo-3d-gazebo-sim-viewport)
- [F. Danh mục Lớp Dịch vụ API (API Services Matrix)](#f-danh-mục-lớp-dịch-vụ-api-api-services-matrix)
- [G. Quy chuẩn Giao diện, Đa ngôn ngữ (i18n) & Trải nghiệm](#g-quy-chuẩn-giao-diện-đa-ngôn-ngữ-i18n--trải-nghiệm)
- [H. Hướng dẫn Chạy Dev, Build & CI/CD Deployment](#h-hướng-dẫn-chạy-dev-build--cicd-deployment)
- [I. Sổ tay Khắc phục sự cố thường gặp (Troubleshooting Guide)](#i-sổ-tay-khắc-phục-sự-cố-thường-gặp-troubleshooting-guide)

---

## 0. Tóm tắt phát hiện & Quy tắc cốt lõi (Core Principles & Gotchas)

1. **Điều hướng qua URL Hash (Hash Routing):**
   Ứng dụng Web OS chạy dạng SPA (Single Page Application) sử dụng cơ chế hash routing (`#dashboard`, `#camera`, `#mapping-studio`, `#patrol`, `#family`, `#settings`, v.v.). Điều phối chính nằm tại `AppLayout.tsx`. Không dùng `react-router-dom` để tránh xung đột base path khi deploy dưới reverse proxy Nginx.
2. **Kiến trúc Multi-Tenancy (Nhà & Phân quyền):**
   - Tài khoản người dùng (`Account`) chỉ có `system_role`: `USER` hoặc `ADMIN`. **`ADMIN` bị Backend chặn hoàn toàn khỏi việc truy cập hoặc sở hữu dữ liệu Nhà (`House`)**.
   - Quyền trong Nhà được giải quyết qua cặp `accountId + houseId` trong bảng `HouseMember` (`OWNER` hoặc `MEMBER`).
   - Chỉ `OWNER` mới có quyền tạo/sửa Workflow, kích hoạt Sync Now, xóa bản đồ, mời thành viên hoặc đổi cấu hình nhà.
3. **Cơ chế Token Kép (Web vs Mobile):**
   - Phân hệ Web sử dụng **Access Token (JWT HS256, 15 phút)** lưu trong `localStorage` / bộ nhớ RAM và **Refresh Token (7 ngày)** lưu hoàn toàn trong **HttpOnly Cookie** (`hsmibot_refresh`).
   - Web **không bao giờ** gửi Refresh Token trong JSON body; request `/api/auth/refresh` và `/api/auth/logout` của Web luôn gửi body rỗng `{}` kèm credentials.
4. **Cơ chế Tự thích ứng Fallback 2 lớp tại `workflowApi.ts`:**
   - Khi tạo/chỉnh sửa Quy trình, frontend ưu tiên gọi endpoint composite `/api/houses/{houseId}/workflows/composite` (gửi gộp Workflow + Tasks + Steps trong 1 request).
   - Nếu máy chủ backend từ xa trả về `403` hoặc `404` (do server chưa deploy code BE mới), frontend **tự động chuyển sang chuỗi điều phối tuần tự (sequential fallback)**: `create` → `addTask` → `addStep` (lần lượt từng bước) → `activate`. Nhờ đó, người dùng luôn thao tác lưu thành công mà không phụ thuộc vào tiến độ deploy backend.
5. **FE Không bao giờ gửi lệnh ROS 2 trực tiếp:**
   Mọi chuyển động, hành vi điều hướng của Robot đều phải đi qua định nghĩa Workflow → tạo Mission → Backend duyệt và xuất bản lệnh MQTT có chữ ký bảo mật tới Robot Gateway.
6. **Bản đồ & Hệ tọa độ Metric (ROS) ↔ Pixel (Canvas):**
   Tọa độ Robot, Điểm đến (`Endpoint`), Vùng phân chia (`Zone`) trong cơ sở dữ liệu luôn tính theo hệ quy chiếu `map` chuẩn ROS (đơn vị: mét, gốc tọa độ ở góc dưới-trái của ảnh). Khi vẽ lên Canvas HTML5, FE phải áp dụng phép biến đổi affine đảo trục $Y$.

---

## A. Tổng quan Kiến trúc Phân hệ Web

### A1. Sơ đồ Tương tác Toàn hệ thống

```mermaid
flowchart TB
  subgraph Client ["Trình duyệt Người dùng (Client Browser)"]
    UI["Web OS GUI (React 19 + Tailwind v4)"]
    State["HouseContext & UI State (AppLayout)"]
    AuthHelper["authApi (Proactive / Reactive Refresh)"]
    Canvas["HTML5 Canvas 2D (SLAM Studio)"]
  end

  subgraph Gateway ["Reverse Proxy & Web Server (VPS)"]
    Nginx["Nginx Reverse Proxy (:80 / :443)"]
  end

  subgraph BackendServer ["Backend Services (Spring Boot 4.1 / Java 21)"]
    BE["BE-HSMIBot REST APIs (:8080)"]
    STOMP["Spring WebSocket / STOMP Broker (/ws)"]
    DB[("PostgreSQL 16")]
  end

  subgraph RobotLayer ["Robot Hardware / Simulation"]
    Pi["Robot Pi 5 / FULL Gateway"]
    ROS["ROS 2 Humble / Nav2 / AMCL"]
    Gazebo["Gazebo Simulation & Rosbridge (:9090)"]
  end

  UI --> State
  UI --> Canvas
  State --> AuthHelper

  AuthHelper -- "REST API (/api/**) + Cookie" --> Nginx
  UI -- "STOMP Over WebSocket (/ws)" --> Nginx
  UI -. "ROSBridge WebSocket (:9090)" .-> Gazebo
  UI -. "MJPEG Video Stream (:8080/stream)" .-> Pi

  Nginx --> BE
  Nginx --> STOMP
  BE --> DB
  BE -- "MQTT v2 (TLS)" --> Pi
  Pi --> ROS
```

### A2. Cấu trúc Cây Thư mục Phân hệ Web (`web/src`)

```text
web/src/
├── assets/                     # Ảnh đồ họa, icon svg tĩnh, hình mẫu
├── components/                 # Các UI component độc lập tái sử dụng
│   ├── ui/                     # AppDialogProvider, Modal, Badge, Switch, Tooltip
│   ├── shared/                 # Breadcrumb, PageHeader, EmptyState, LoadingSpinner
│   └── common/                 # Form controls, InputField, ActionDropdown
│
├── features/                   # KIẾN TRÚC FEATURE-BASED / DOMAIN-DRIVEN
│   ├── auth/                   # Đăng nhập, Đăng ký, OTP Email, Quên mật khẩu, Google OAuth
│   ├── house/                  # Chọn nhà (HouseSelector), Tạo nhà, Onboarding
│   ├── owner/                  # Cấu hình chủ nhà, Phân quyền, Lời mời thành viên
│   ├── family/                 # Danh sách gia đình, Hồ sơ khuôn mặt, Thẻ định danh
│   ├── dashboard/              # Tổng quan điều hành, KPI thiết bị, Thẻ Robot nhanh
│   ├── camera/                 # Xem camera trực tiếp, Điều khiển xoay PTZ, Chụp ảnh/Ghi hình
│   ├── mapping/                # Bản đồ SLAM Studio, Vẽ Zone, Đặt Waypoint, Đồng bộ cấu hình
│   ├── patrol/                 # Điều phối Nhiệm vụ:
│   │   ├── pages/
│   │   │   ├── WorkflowEditorPage.tsx  # Trang thiết kế quy trình Full-Page (Tối giản/Mới)
│   │   │   ├── WorkflowPanels.tsx      # Quản lý danh sách quy trình & vòng đời
│   │   │   ├── MissionPanels.tsx       # Bảng theo dõi thực thi nhiệm vụ theo thời gian thực
│   │   │   ├── PatrolSchedulerPage.tsx # Lập lịch tuần tra tự động (Cron Engine)
│   │   │   ├── SimulationWorkspace.tsx # Môi trường mô phỏng đường đi Robot
│   │   │   └── RealtimeMonitorPage.tsx # Bảng đồng hồ Telemetry & cảm biến
│   │   └── useHouseRealtime.ts         # Hook lắng nghe STOMP Realtime Telemetry
│   ├── face/                   # Quản lý nhận diện khuôn mặt, Upload ảnh bảo mật
│   ├── fire/                   # Giám sát an toàn cháy nổ, Ma trận cảm biến khí/khói
│   ├── incidents/              # Nhật ký cảnh báo an ninh, Xem bằng chứng vi phạm
│   ├── telemetry/              # Trạng thái phần cứng, Mức pin, Tín hiệu mạng
│   ├── profile/                # Hồ sơ cá nhân người dùng, Đổi mật khẩu
│   └── settings/               # Cấu hình âm thanh thông báo, Giao diện, Ngôn ngữ
│
├── layouts/MainLayout/         # BỘ KHUNG ĐIỀU HÀNH CHÍNH
│   ├── AppLayout.tsx           # Controller trung tâm: Quản lý active tab, house context, modal
│   ├── Header.tsx              # Thanh header: House Switcher, Telemetry Pill, Alert Drawer
│   ├── Sidebar.tsx             # Menu thanh bên 11 danh mục nghiệp vụ
│   └── NotificationsDrawer.tsx # Khay trượt cảnh báo thời gian thực
│
├── services/                   # LỚP TÍCH HỢP API & CLIENT (Giao tiếp Backend)
│   ├── authApi.ts              # Quản lý token, refresh proactive/reactive, fetch wrapper
│   ├── houseApi.ts             # CRUD Nhà, danh sách thành viên, cấu hình ngưỡng AwayMode
│   ├── mappingApi.ts           # Bản đồ, Zone, Endpoint, thứ tự lộ trình, binary image loader
│   ├── workflowApi.ts          # Định nghĩa quy trình, composite creation, sequential fallback
│   ├── missionApi.ts           # Điều phối nhiệm vụ, start/cancel, trạng thái bước
│   ├── missionEventStream.ts   # Stream sự kiện nhiệm vụ (SSE / Polling fallback)
│   ├── realtimeClient.ts       # STOMP Client kết nối `/ws`
│   ├── configurationSyncApi.ts # Đồng bộ cấu hình Robot (Sync Now)
│   ├── faceProfileApi.ts       # Hồ sơ khuôn mặt AI, upload ảnh riêng tư
│   ├── alertApi.ts             # Phân phối cảnh báo sự cố
│   ├── robotApi.ts             # Thông tin Robot, telemetry, camera stream
│   ├── scheduleApi.ts          # Lịch trình tuần tra tự động
│   ├── accountApi.ts           # Tài khoản người dùng cá nhân
│   └── adminApi.ts             # Nghiệp vụ quản trị hệ thống (System Admin)
│
├── i18n/                       # Đa ngôn ngữ (VI / EN)
│   ├── index.ts                # Khởi tạo engine & hook `useLanguage`
│   └── translations.ts         # Từ điển song ngữ toàn dự án
│
├── lib/                        # Thư viện tiện ích nội bộ (Format date, Math helper, Canvas utils)
└── types/                      # Khai báo TypeScript types toàn cục
```

---

## B. Chu trình Xác thực, Phân quyền & Quản lý Nhà

### B1. Cơ chế Quản lý Token & Tự động Làm mới (Proactive / Reactive Refresh)

Tệp [authApi.ts](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/authApi.ts) đảm nhiệm toàn bộ việc gửi request có bảo vệ. Mọi request đều đi qua helper `authApi.authFetch()`:

```mermaid
sequenceDiagram
  autonumber
  participant App as Web Feature / Component
  participant Helper as authApi.authFetch
  participant BE as Spring Boot Backend

  App->>Helper: authFetch(path, init)
  Note over Helper: Kiểm tra Access Token hết hạn trong <= 30s?
  alt Sắp hết hạn (Proactive Refresh)
    Helper->>BE: POST /api/auth/refresh (Credentials: Cookie)
    BE-->>Helper: 200 OK + New Access Token
    Helper->>Helper: Cập nhật Access Token mới vào bộ nhớ
  end
  Helper->>BE: fetch(path, Bearer Token)
  alt Trả về 200/201/Success
    BE-->>Helper: Response Data
    Helper-->>App: Kết quả thành công
  else Trả về 401 UNAUTHORIZED (Reactive Refresh)
    Note over Helper: Token vừa hết hạn đột ngột
    Helper->>BE: POST /api/auth/refresh (Retry 1 lần)
    BE-->>Helper: 200 OK + New Access Token
    Helper->>BE: Gửi lại request ban đầu với Token mới
    BE-->>Helper: Response Data
    Helper-->>App: Kết quả
  end
```

### B2. Ma trận Vai trò & Quyền Hạn (RBAC)

| Thao tác | `ADMIN` (System Role) | `USER` - `OWNER` (House Role) | `USER` - `MEMBER` (House Role) |
|---|:---:|:---:|:---:|
| Quản trị hệ thống, tra cứu audit toàn sàn | Có | Không | Không |
| Truy cập dữ liệu Nhà, xem Robot, Camera | **BỊ CHẶN (403)** | Có | Có |
| Tạo / Sửa / Xóa / Kích hoạt Quy trình tuần tra | Không | **Có** | Chỉ xem quy trình `ACTIVE` |
| Bấm **Sync Now** đồng bộ cấu hình xuống Robot | Không | **Có** | Bị ẩn nút |
| Mời thành viên gia đình, đổi vai trò | Không | **Có** | Bị ẩn |
| Khởi chạy Nhiệm vụ tuần tra (`Mission Start`) | Không | **Có** | **Có** (nếu nhà cho phép) |
| Cấu hình vùng cấm (`Zone`), Điểm đến (`Endpoint`) | Không | **Có** | Chỉ xem |

---

## C. Phân hệ Bản đồ 2D, Canvas & Tọa độ Robot

### C1. Đặc tả Bản đồ Chính thức (Map Metadata)

Bản đồ chuẩn của hệ thống được tải từ Backend dưới dạng hình ảnh binary PNG thông qua API:  
`GET /api/maps/{mapId}/image` (sử dụng `mappingApi.getMapImageBlobUrl`).

| Thông số | Giá trị thực tế | Ý nghĩa |
|---|---|---|
| Frame quy chiếu | `"map"` | Hệ quy chiếu duy nhất áp dụng cho mọi tọa độ x, y, yaw |
| Resolution | `0.05` m/pixel | Mỗi pixel trên ảnh tương đương 5 cm ngoài thực địa |
| Origin $[x_0, y_0, \text{yaw}_0]$ | `[-1.27, -1.32, 0.0]` | Tọa độ metric của góc dưới-trái bức ảnh trong frame `map` |
| Chế độ màu | Trinary (`0`: Trống, `205`: Chưa quét, `254`: Vật cản/Tường) | Thể hiện vùng Robot có thể di chuyển an toàn |

### C2. Công thức Toán học Chuyển đổi Tọa độ

Khi người dùng click hoặc vẽ vùng trên thẻ HTML5 Canvas:
- Hệ tọa độ Canvas: Gốc $(0, 0)$ ở góc **trên-trái**, trục $V$ hướng **xuống**.
- Hệ tọa độ Metric ROS: Gốc nằm tại `origin`, trục $Y$ hướng **lên**.
- Gọi $W, H$ là chiều rộng và chiều cao ảnh bản đồ (pixel):

$$\begin{aligned}
u &= \frac{x - x_{\text{origin}}}{\text{resolution}} \\
v &= H - \frac{y - y_{\text{origin}}}{\text{resolution}}
\end{aligned}
\quad \Longleftrightarrow \quad
\begin{aligned}
x &= x_{\text{origin}} + u \cdot \text{resolution} \\
y &= y_{\text{origin}} + (H - v) \cdot \text{resolution}
\end{aligned}$$

> [!IMPORTANT]
> Mọi Endpoint và đỉnh đa giác của Zone khi lưu về Backend phải gửi tọa độ đã quy đổi về **Metric $(x, y)$**, tuyệt đối không gửi tọa độ pixel.

### C3. Phân biệt SAVE Cấu hình vs SYNC NOW

```mermaid
graph LR
  subgraph ClientAction ["Thao tác Người dùng"]
    A["Vẽ / Sửa Zone & Waypoint"] --> B["Bấm LƯU (Save)"]
    B --> C["PUT /api/maps/{mapId}/zones/..."]
    D["Bấm ĐỒNG BỘ (Sync Now)"] --> E["POST .../configuration/sync"]
  end

  subgraph BackendState ["Trạng thái Backend"]
    C --> F["Tăng desiredVersion trong DB"]
    F -. "Chưa gửi xuống Robot" .-> G[("PostgreSQL")]
    E --> H["Đóng băng Snapshot + Tạo Request"]
    H -- "Bắn MQTT Notify" --> I["Robot FULL Gateway"]
  end

  subgraph RobotAction ["Xử lý tại Robot"]
    I --> J["Robot kéo Snapshot qua HTTPS"]
    J --> K["Kiểm tra tính hợp lệ & Lưu SQLite"]
    K --> L["Robot gửi ACK APPLIED"]
  end
```

### C4. Bản đồ 2D Đa chế độ: Map Người dùng ↔ Map Robot SLAM ↔ Đối chiếu

Trước đây, giao diện chỉ hiển thị duy nhất ảnh nhị phân quét SLAM pixelated (PGM/PNG) có tường răng cưa và méo góc do hạn chế cảm biến LiDAR, gây khó khăn cho người dùng gia đình khi hình dung cấu trúc nhà. Hệ thống đã nâng cấp lên cơ chế **Bản đồ 2D Đa chế độ dùng chung** cho cả tab **Điều hướng** (`navigate`) và **Cấu hình bản đồ** (`configure`):

1. **Chế độ `Map 2D` (Human Architectural Blueprint):**
   - Ẩn hoàn toàn lớp ảnh raster răng cưa.
   - Thể hiện mặt bằng kiến trúc 2D vector sắc nét ([`ClassroomHumanCanvasLayer.tsx`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/mapping/components/ClassroomHumanCanvasLayer.tsx)) với tường thẳng tắp 90°, ký hiệu vòng cung mở cửa (CAD door swings), các ký hiệu nội thất tối giản (giường ngủ xoay hướng chuẩn từ trái sang phải, bàn trà, sofa, hệ tủ bếp chữ L vuông góc) và biểu tượng khu vệ sinh.
   - Không chứa các nhãn văn bản cố định để ưu tiên diện tích hiển thị nhãn vùng (`Zone`) và điểm đến (`Endpoint`) do người dùng tự đặt.
2. **Chế độ `Map Robot` (Robot SLAM Raster):**
   - Hiển thị trực tiếp ảnh quét cảm biến LiDAR thô từ Backend để kỹ sư theo dõi ranh giới chướng ngại vật thực địa mà Robot nhận biết.
3. **Chế độ `Đối chiếu` (Overlay 40%):**
   - Chồng lớp tường 2D kiến trúc lên trên nền ảnh SLAM mờ 40%, giúp gia chủ và kỹ sư đối chiếu trực quan vị trí tường thiết kế với vật cản thực tế.
4. **Nguyên tắc Đồng bộ Tọa độ 100%:**
   - Cả 3 chế độ đều dùng chung một hệ quy chiếu mét ROS 2 (`frame_id: "map"`). Khi chuyển đổi chế độ xem, vị trí Robot thực thời (`livePose`), đường đi Nav2 (`robotPlan`), ranh giới vùng (`backendZones`) và điểm đích (`backendEndpoints`) giữ nguyên tọa độ chính xác tuyệt đối, không phát sinh sai lệch vị trí.

### C5. Tự động Sinh Khóa (Auto-Key) & Ngăn Mất Bản Nháp (Unsaved Draft Modal)

Nhằm tối ưu hóa trải nghiệm người dùng và đảm bảo tính toàn vẹn dữ liệu:
- **Tự động sinh Khóa định danh (`zoneKey` & `endpointKey`):**
  - Loại bỏ các trường văn bản nhập tay mã định danh (`zoneKey`, `endpointKey`) trên form tạo mới tại [`RealisticMappingSidebar.tsx`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/mapping/components/RealisticMappingSidebar.tsx), đồng bộ với quy ước tự sinh khóa chuẩn của Backend V55 (`ZONE_0001`, `EP_0001`).
- **Ngăn ngừa mất bản nháp chưa lưu ([`UnsavedDraftModal.tsx`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/mapping/components/UnsavedDraftModal.tsx)):**
  - Tích hợp cờ kiểm tra trạng thái bẩn (`isZoneFormDirty`, `isEndpointFormDirty`).
  - Khi người dùng đang nhập dở tọa độ hoặc tên vùng/điểm mà bấm chuyển tab sidebar hoặc chọn đối tượng khác, hệ thống bật modal cảnh báo yêu cầu xác nhận "Hủy thay đổi" hoặc "Tiếp tục chỉnh sửa", ngăn ngừa việc mất bản nháp vô ý.
- **Thu gọn Bảng Đồng bộ Cấu hình:**
  - Chuyển `ConfigurationSyncPanel` từ thanh ngang cồng kềnh dưới header thành **Nút Popover nhỏ gọn trên thanh điều hướng chính**, giải phóng diện tích tối đa cho khung canvas bản đồ.

---

## D. Phân hệ Quy trình (Workflow) & Nhiệm vụ (Mission)

### D1. Cấu trúc một Quy trình Tuần tra Hoàn chỉnh

Một Quy trình tuần tra gồm 3 cấp độ lồng nhau:
1. **Workflow (Định nghĩa quy trình):** Tên, loại (`PATROL`, `INSPECTION`, `SECURITY_FIRE_PATROL`), trạng thái (`DRAFT`, `ACTIVE`, `INACTIVE`, `ARCHIVED`).
2. **Task (Nhóm công việc):** Mỗi Workflow chứa 1 hoặc nhiều Task thực thi tuần tự (`SEQUENCE`).
3. **Step (Bước hành động chi tiết):** Mỗi Task chứa các Step cụ thể:
   - `NAVIGATE` - `MOVE_TO_POINT`: Di chuyển tới một điểm đích xác định (`endpointKey`, `maxSpeed` $\le 0.20$ m/s).
   - `NAVIGATE` - `PATROL_ZONE`: Tuần tra tuần tự qua các điểm thuộc một vùng phòng.
   - `SENSE_AND_DETECT` - `READ_ENVIRONMENT`: Đọc các chỉ số khói, khí gas, nhiệt độ.
   - `EXECUTE_ACTION` - `CAPTURE_MEDIA`: Chụp ảnh snapshot hoặc quay video bằng camera robot.
   - `EXECUTE_ACTION` - `PLAY_AUDIO`: Phát âm thanh thông báo hoặc giọng nói cảnh báo TTS.
   - `CONDITION` - `WAIT`: Tạm dừng chờ trong $N$ giây trước khi thực hiện bước tiếp theo.

### D2. Thiết kế Giao diện Full-Page Studio ([`WorkflowEditorPage.tsx`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/patrol/pages/WorkflowEditorPage.tsx))

Trước đây, giao diện tạo quy trình bị phân mảnh qua nhiều modal lồng nhau và chứa nhiều thuật ngữ debug phức tạp. Phiên bản hiện tại đã được chuẩn hóa thành **Trang thiết kế độc lập (Full-Page Studio)**:
- **Tập trung trong 1 trang duy nhất:** Điền tên, chọn loại quy trình, thêm các bước hành động trực quan.
- **Kịch bản mẫu 1-chạm (Presets):** "Tuần tra an ninh đêm", "Kiểm tra an toàn cháy nổ", "Tuần tra phòng khách".
- **Thanh thêm hành động nhanh:** Cho phép thêm ngay các bước phổ biến (`Điểm đến`, `Chụp ảnh`, `Đọc cảm biến`, `Phát loa`, `Dừng chờ`) mà không cần mở popup con.
- **Tối giản kỹ thuật cho gia chủ:** Ẩn các ID thô (`#47`), mã handler backend, thông số cồng kềnh; chỉ giữ lại các trường người dùng cần cấu hình.
- **Switch Kích hoạt ngay:** Cho phép người dùng bật chạy quy trình ngay sau khi lưu.

### D3. Cơ chế Lưu Tự Động Thích Ứng (Resilient Fallback Orchestrator)

Để đảm bảo frontend hoạt động mượt mà cả khi kết nối với Backend VPS cũ lẫn Backend mới phát triển:

```mermaid
flowchart TD
  Start["Người dùng bấm 'Lưu quy trình'"] --> CallComposite["Gọi workflowApi.createComposite()"]
  CallComposite --> TryRequest["Thử gửi POST /api/houses/{id}/workflows/composite"]
  
  TryRequest -- "Thành công (201)" --> Done["Lưu xong & Chuyển về danh sách"]
  
  TryRequest -- "Thất bại (403 hoặc 404)" --> Fallback["KÍCH HOẠT SEQUENTIAL FALLBACK"]
  
  subgraph FallbackFlow ["Chuỗi Điều phối Tuần tự Tự động"]
    Fallback --> S1["1. POST /api/houses/{id}/workflows (Tạo vỏ DRAFT)"]
    S1 --> S2["2. POST .../workflows/{id}/tasks (Tạo Task mặc định)"]
    S2 --> S3["3. Vòng lặp POST .../steps (Thêm lần lượt từng Step kèm tham số)"]
    S3 --> S4{"Người dùng có bật 'Kích hoạt ngay'?"}
    S4 -- Có --> S5["4. POST .../workflows/{id}/activate"]
    S4 -- Không --> S6["Lấy dữ liệu hoàn chỉnh"]
    S5 --> S6
  end

  S6 --> Done
```

---

## E. Kênh Giao tiếp Thời gian thực & Không gian Mô phỏng

### E1. Kênh Giao tiếp Thời gian thực (Real-time Channels)

Frontend kết nối với nhiều kênh thời gian thực tùy thuộc vào môi trường vận hành:

| Giao thức | Đường dẫn / Topic | Thư viện xử lý | Chức năng |
|---|---|---|---|
| **STOMP / WebSocket** | `/ws`<br>`/topic/houses/{houseId}/robot`<br>`/topic/houses/{houseId}/missions`<br>`/topic/houses/{houseId}/alerts` | `@stomp/stompjs`<br>([`realtimeClient.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/realtimeClient.ts)) | **Kênh chính thức khi chạy với Backend**: Nhận tọa độ Robot thực tế, tiến độ nhiệm vụ, cảnh báo sự cố khẩn cấp. |
| **ROSBridge WebSocket** | `ws://localhost:9090` | Native WebSocket | Dùng khi chạy mô phỏng với Gazebo & ROS 2 Bridge trên máy lập trình. |
| **MJPEG Stream** | `/stream?topic=/camera/image_raw` | HTML `<img>` tag | Nhận luồng hình ảnh camera thời gian thực từ robot/web_video_server. |
| **Event Polling Fallback** | `/api/houses/{houseId}/missions/events` | Fetch Polling loop | Tự động kích hoạt khi WebSocket bị ngắt kết nối để không mất log sự kiện. |

### E2. Không gian Mô phỏng 3D Kiến trúc Gazebo (3D Gazebo Sim Viewport)

Tại trang **Mô phỏng nhiệm vụ** ([`SimulationWorkspacePanel.tsx`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/patrol/pages/SimulationWorkspacePanel.tsx) & [`GazeboClassroomView.tsx`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/patrol/pages/GazeboClassroomView.tsx)):
- **Kiến trúc Tường 3D Trực giao (90°):**
  - Thay thế thuật toán đùn pixel voxel thô từ ảnh SLAM bằng hệ thống hình học kiến trúc dựng thẳng vuông vức chuẩn không gian Gazebo Sim tỷ lệ 9m × 14m ([`gazeboClassroom.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/features/patrol/gazeboClassroom.ts)):
    - WC 2m × 3m góc trên-trái.
    - 2 Phòng ngủ đơn dọc cánh trái với giường kích thước chuẩn 1m × 2m.
    - Khu Bếp chữ L và khối tủ đứng màu xám góc trên-phải.
    - Phòng khách trung tâm với bàn trà và 2 ghế sofa đệm nỉ.
    - Khoảng sân hiên 2m × 14m phía trước có tường bao khép kín và cửa thông vào nhà.
- **Trải nghiệm Thị giác & Tương tác 3D:**
  - Hệ thống đèn directional shadow-casting với bản đồ bóng đổ độ phân giải cao (2048 × 2048), ánh sáng bán cầu và nền sàn gạch kẻ lưới mét 1m × 1m.
  - Nút chuyển nhanh góc nhìn camera trực quan: Chế độ **3D Isometric Orbit** (xoay góc tự do) và chế độ **2D Top-Down** (nhìn thẳng từ trên xuống), kèm nút phóng to/thu nhỏ và Reset góc máy về tâm nhà.
  - Mô hình Robot 3D với thân xe hai bánh, tháp LiDAR quét cyan và vòng hào quang phản ánh trạng thái telemetry thực tế từ Backend.

---

## F. Danh mục Lớp Dịch vụ API (API Services Matrix)

Tất cả các lời gọi API từ giao diện đều phải đi qua các module dịch vụ trong thư mục `web/src/services/`. Tuyệt đối không gọi `fetch()` tự do trong component.

| File Dịch vụ | Chức năng nghiệp vụ chính | Các Endpoint Backend tiêu biểu |
|---|---|---|
| [`authApi.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/authApi.ts) | Quản lý đăng nhập, đăng ký, refresh token, Google auth, OTP verification | `/api/auth/login`, `/api/auth/register`, `/api/auth/refresh`, `/api/auth/google`, `/api/auth/email/*` |
| [`houseApi.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/houseApi.ts) | Quản lý Nhà, danh sách thành viên, cấu hình chế độ vắng nhà (Away Mode) | `/api/houses`, `/api/houses/{id}`, `/api/houses/{id}/members`, `/api/houses/{id}/away-mode` |
| [`mappingApi.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/mappingApi.ts) | Tải ảnh bản đồ, metadata, CRUD Zone và Endpoint, sắp xếp lộ trình | `/api/houses/{id}/maps`, `/api/maps/{id}/image`, `/api/maps/{id}/zones`, `/api/maps/{id}/endpoints` |
| [`workflowApi.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/workflowApi.ts) | Định nghĩa kịch bản tuần tra, composite workflow, vòng đời activate/archive | `/api/houses/{id}/workflows`, `/api/houses/{id}/workflows/composite`, `/api/step-types` |
| [`missionApi.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/missionApi.ts) | Khởi chạy nhiệm vụ thực tế, dừng khẩn cấp, tra cứu tiến độ thực thi | `/api/houses/{id}/missions`, `/api/missions/{id}/start`, `/api/missions/{id}/cancel`, `/api/missions/{id}/execution` |
| [`robotApi.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/robotApi.ts) | Lấy danh sách Robot, kiểm tra kết nối Online, nhận Telemetry tức thời | `/api/houses/{id}/robots`, `/api/robots/{id}/status`, `/api/robots/{id}/telemetry` |
| [`configurationSyncApi.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/configurationSyncApi.ts) | Quản lý tiến trình Sync Now đồng bộ cấu hình bản đồ xuống Robot | `/api/maps/{id}/configuration/sync`, `/api/maps/{id}/configuration/status` |
| [`faceProfileApi.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/faceProfileApi.ts) | Đăng ký khuôn mặt gia đình, tải ảnh mẫu huấn luyện AI | `/api/houses/{id}/face-profiles`, `/api/face-profiles/{id}/photos` |
| [`alertApi.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/alertApi.ts) | Tra cứu nhật ký sự cố, xác nhận đã xử lý sự cố an ninh | `/api/alerts`, `/api/alerts/{id}/resolve` |
| [`scheduleApi.ts`](file:///d:/FPT_MAXLO/9-FA26/SEP490/FE-Web-HSMIBot/web/src/services/scheduleApi.ts) | Quản lý lịch tuần tra tự động định kỳ theo giờ/ngày | `/api/houses/{id}/schedules` |

---

## G. Quy chuẩn Giao diện, Đa ngôn ngữ (i18n) & Trải nghiệm

### G1. Đa ngôn ngữ (i18n)

Hệ thống hỗ trợ 100% song ngữ **Tiếng Việt (`vi`)** và **Tiếng Anh (`en`)**:
- Trạng thái ngôn ngữ được lưu trong `localStorage.getItem('hsmibot_lang')` (mặc định là `vi`).
- Để render nội ngữ cảnh: Sử dụng helper `const isVI = lang === 'vi';` hoặc hàm dịch tập trung `t(key)`.
- Khi bổ sung tính năng mới, bắt buộc định nghĩa song ngữ cả hai trường văn bản.

### G2. Thiết kế Giao diện & Trải nghiệm (UI/UX)

- **Framework:** Tailwind CSS v4 với cấu hình linh hoạt.
- **Icon:** Sử dụng bộ icon vector đồng bộ từ thư viện `lucide-react`.
- **Phản hồi người dùng (Toast / Dialog):**
  - Mọi thao tác lưu, xóa, đồng bộ phải hiển thị Toast thông báo trạng thái rõ ràng (Xanh: thành công, Đỏ: thất bại kèm lý do).
  - Thao tác nguy hiểm (Xóa bản đồ, Lưu trữ quy trình) bắt buộc phải qua Modal xác nhận của `AppDialogProvider`.

---

## H. Hướng dẫn Chạy Dev, Build & CI/CD Deployment

### H1. Khởi chạy Môi trường Phát triển (Local Dev)

```bash
# 1. Di chuyển vào thư mục web
cd FE-Web-HSMIBot/web

# 2. Cài đặt các gói phụ thuộc
npm install

# 3. Tạo file cấu hình môi trường .env (nếu chưa có)
# Sao chép từ .env.example:
# VITE_API_URL=http://localhost:8080 (hoặc IP VPS Backend: http://103.162.30.161:8080)
# VITE_GOOGLE_CLIENT_ID=455548771884-06o15dmvpdcl6jb3s5e8gj16vlq84r6e.apps.googleusercontent.com

# 4. Chạy dev server với hot reload
npm run dev
```

Ứng dụng sẽ khả dụng tại: `http://localhost:3000` (hoặc cổng được Vite chỉ định).

### H2. Kiểm tra Kiểu dữ liệu & Đóng gói Sản phẩm (Production Build)

Trước khi commit mã nguồn, luôn chạy lệnh kiểm thử build để đảm bảo không có lỗi TypeScript:

```bash
npm run build
```

Bản build hoàn chỉnh sẽ được tạo ra tại thư mục `web/dist/`.

### H3. Tự động Triển khai lên VPS (Automated Deployment)

Quy trình triển khai tự động được định nghĩa tại `.github/workflows/deploy-frontend.yml`:
- **Cơ chế kích hoạt:** Khi tạo Pull Request và được **Merge vào nhánh `main`**.
- **Quy trình chạy:**
  1. GitHub Runner build mã nguồn React với Vite.
  2. Tạo bản phân phối `web/dist/`.
  3. Đẩy file lên máy chủ VPS qua SSH/SCP.
  4. Nginx trên VPS tự động phục vụ file tĩnh và đóng vai trò Reverse Proxy chuyển tiếp `/api` tới Backend Spring Boot.
- **Quy tắc làm việc:** Không commit hoặc merge trực tiếp trên nhánh `main`. Luôn tạo nhánh tính năng (`feat/...`), kiểm thử hoàn tất rồi mới tạo PR.

---

## I. Sổ tay Khắc phục sự cố thường gặp (Troubleshooting Guide)

### 1. Bị lỗi `403 Forbidden` khi gọi API Nhà hoặc Lưu Quy trình

- **Nguyên nhân 1:** Tài khoản đăng nhập là `ADMIN` hệ thống. Giải pháp: Đăng nhập bằng tài khoản `USER` sở hữu nhà.
- **Nguyên nhân 2:** Tài khoản hiện tại chỉ có vai trò `MEMBER` trong nhà chứ không phải `OWNER`. Giải pháp: Kiểm tra nhãn cạnh tên nhà trên thanh Header; nếu là `Thành viên`, chuyển sang Nhà mà tài khoản là `Chủ nhà`.
- **Nguyên nhân 3:** Gọi endpoint backend chưa tồn tại trên server VPS. Giải pháp: Kiểm tra xem API client đã có cơ chế fallback tương thích ngược chưa (như đã triển khai tại `workflowApi.ts`).

### 2. Bị lỗi `WebSocket connection to 'ws://localhost:3000/ws' failed`

- **Nguyên nhân:** Cấu hình proxy `/ws` trong file `vite.config.ts` bị trỏ nhầm vào `localhost:8080` thay vì biến `apiTarget` (VPS Backend).
- **Giải pháp:** Đảm bảo `vite.config.ts` có cấu hình:
  ```ts
  proxy: {
    '/api': { target: apiTarget, changeOrigin: true, secure: false },
    '/ws': { target: apiTarget, ws: true, changeOrigin: true, secure: false }
  }
  ```

### 3. Click trên Canvas bản đồ bị lệch điểm hoặc sai tọa độ

- **Nguyên nhân:** Tọa độ click chuột chưa được trừ đi phần offset góc của thẻ `<canvas>` (`getBoundingClientRect()`) hoặc chưa nhân với tỉ lệ hiển thị (`canvas.width / rect.width`).
- **Giải pháp:** Luôn sử dụng hàm tiện ích quy đổi chuẩn xác:
  ```ts
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const pixelX = (event.clientX - rect.left) * scaleX;
  const pixelY = (event.clientY - rect.top) * scaleY;
  ```

### 4. Gặp lỗi CORS khi gọi API trực tiếp

- **Nguyên nhân:** Gọi trực tiếp URL IP Backend từ trình duyệt thay vì đi qua proxy `/api` của Vite hoặc Nginx.
- **Giải pháp:** Trong mã nguồn frontend, luôn sử dụng đường dẫn tương đối `/api/...` để Vite/Nginx proxy xử lý header `Origin` và Cookie một cách an toàn.

---

*Tài liệu này được biên soạn độc quyền cho dự án HSMIBot. Vui lòng cập nhật tài liệu khi có bất kỳ thay đổi kiến trúc hoặc hợp đồng tích hợp mới.*
