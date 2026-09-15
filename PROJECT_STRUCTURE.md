# CẤU TRÚC THƯ MỤC DỰ ÁN HSMIBOT FRONTEND MONOREPO

> **Dự án**: Giao diện điều khiển Robot Quản gia Thông minh (HSMIBot - Smart Butler Robot)  
> **Kiến trúc**: Frontend Monorepo (`web/` Feature-Based + `mobile/` + `docs/`)  
> **Phiên bản tài liệu**: 2.0.0 (Feature-Based Refactored)  
> **Cập nhật ngày**: 15/09/2026

---

## 📌 1. TỔNG QUAN HỆ THỐNG

Dự án **FE-HSMIBot** được tổ chức theo mô hình **Monorepo** phục vụ giao diện điều khiển và giám sát Robot tuần tra, bảo vệ biệt thự/nhà thông minh. Hệ thống bao gồm 2 phân hệ độc lập:

1. **Phân hệ Web (`/web`)**: Nền tảng điều hành trung tâm (Web OS) dành cho **Gia chủ (Admin / Homeowner)** và Kỹ sư vận hành. Được tái cấu trúc theo mô hình **Feature-based / Domain-based** chuẩn công nghiệp:
   - Toàn bộ tính năng được gom theo từng **Business Domain** độc lập trong thư mục `src/features/`.
   - Bộ khung ứng dụng toàn cục được tập trung trong `src/layouts/MainLayout/`.
   - Đảm bảo 100% độc lập nghiệp vụ, dễ mở rộng, bảo trì và kiểm thử.
2. **Phân hệ Mobile (`/mobile`)**: Ứng dụng di động (React Native + Expo) dành cho **Gia chủ (Homeowner)** và **Thành viên gia đình (Family Member)**. Hỗ trợ theo dõi pin, trạng thái camera, ma trận cảm biến, nhận cảnh báo khẩn cấp, điều khiển tức thời và quản lý thành viên.

---

## 🌲 2. SƠ ĐỒ CÂY THƯ MỤC TOÀN DIỆN (FULL DIRECTORY TREE)

```text
FE-HSMIBot/
├── docs/                                   # Tài liệu kỹ thuật chung của dự án
│   └── I18N_ARCHITECTURE_GUIDE.md          # Hướng dẫn chi tiết kiến trúc đa ngôn ngữ i18n
│
├── mobile/                                 # Ứng dụng Di Động (React Native + Expo)
│   ├── .expo/                              # File cache sinh bởi Expo CLI (tự động)
│   ├── node_modules/                       # Thư viện phụ thuộc Node.js của Mobile
│   ├── src/                                # Toàn bộ mã nguồn mô-đun hóa của Mobile
│   │   ├── components/                     # Các UI Component dùng chung của Mobile
│   │   │   ├── map/                        # Component liên quan đến bản đồ
│   │   │   │   └── LidarScanSimulatorModal.tsx # Modal mô phỏng quá trình quét LiDAR
│   │   │   └── navigation/                 # Thanh điều hướng trên mobile
│   │   │       ├── MobileBottomNav.tsx     # Thanh Tab bar dưới đáy (5 tabs chính)
│   │   │       └── MobileHeader.tsx        # Header hiển thị pin, avatar, nút khẩn cấp
│   │   ├── data/                           # Dữ liệu tĩnh và dữ liệu khởi tạo mặc định
│   │   │   └── mapDefaults.ts              # Bản đồ mẫu, vùng phòng, tọa độ ban đầu
│   │   ├── i18n/                           # Hệ thống đa ngôn ngữ di động (VI / EN)
│   │   │   └── translations.ts             # Từ điển dịch song ngữ màn hình mobile
│   │   ├── screens/                        # 16 màn hình chức năng của Mobile App
│   │   │   ├── CameraScreen.tsx            # Màn hình Live Stream Camera 4K & đàm thoại
│   │   │   ├── ChangePasswordScreen.tsx    # Màn hình đổi mật khẩu tài khoản
│   │   │   ├── FireMatrixScreen.tsx        # Màn hình ma trận cảm biến nhiệt & khói
│   │   │   ├── HomeScreen.tsx              # Trang chủ: Thẻ robot, chỉ số, tác vụ nhanh
│   │   │   ├── IncidentDetailScreen.tsx    # Chi tiết một sự cố an ninh & bằng chứng AI
│   │   │   ├── IncidentsScreen.tsx         # Danh sách lịch sử sự cố an ninh
│   │   │   ├── LanguageScreen.tsx          # Cài đặt chuyển đổi ngôn ngữ (VI / EN)
│   │   │   ├── MapEditScreen.tsx           # Chế độ chỉnh sửa điểm đến và vùng cấm
│   │   │   ├── MapScreen.tsx               # Xem bản đồ 2D thời gian thực của Robot
│   │   │   ├── MemberDetailScreen.tsx      # Xem chi tiết và phân quyền thành viên
│   │   │   ├── MembersListScreen.tsx       # Quản lý danh sách thành viên trong gia đình
│   │   │   ├── MobileAuthScreen.tsx        # Màn hình đăng nhập Mobile
│   │   │   ├── MobileRegisterScreen.tsx    # Màn hình đăng ký thành viên mới
│   │   │   ├── PlaceholderScreen.tsx       # Màn hình giữ chỗ cho tính năng đang phát triển
│   │   │   ├── ProfileScreen.tsx           # Thông tin cá nhân người dùng
│   │   │   └── SettingsScreen.tsx          # Màn hình trung tâm cài đặt thiết bị
│   │   ├── types/                          # Định nghĩa kiểu dữ liệu TypeScript cho Mobile
│   │   │   └── index.ts                    # User, TabId, Map, Incident, Sensor types
│   │   └── index.ts                        # File export tập trung của mobile/src
│   ├── app.json                            # Cấu hình ứng dụng Expo
│   ├── App.tsx                             # Entry point ứng dụng React Native độc lập
│   ├── babel.config.js                     # Cấu hình Babel compiler cho Expo
│   ├── index.html                          # Bộ giả lập độc lập iPhone 16 Pro trên Web
│   ├── package.json                        # Khai báo dependencies của Mobile
│   ├── package-lock.json                   # Khóa phiên bản dependencies
│   ├── README.md                           # Hướng dẫn khởi chạy và phân quyền Mobile
│   └── tsconfig.json                       # Cấu hình TypeScript cho Mobile
│
├── web/                                    # Ứng dụng Quản trị Web OS (Feature-Based Architecture)
│   ├── assets/                             # Thư mục chứa tài nguyên tĩnh
│   ├── dist/                               # Bản build sản phẩm sau khi chạy `npm run build`
│   ├── docs/                               # Tài liệu nội bộ phân hệ Web
│   │   ├── I18N_ARCHITECTURE_GUIDE.md      # Quy chuẩn và danh sách namespace i18n
│   │   ├── OTTO_WORKFLOW_STEP_TYPES.md     # Quy chuẩn chi tiết các bước kịch bản tuần tra
│   │   └── README.md                       # Giới thiệu phân hệ tài liệu Web
│   ├── node_modules/                       # Thư viện phụ thuộc Node.js của Web
│   ├── src/                                # Toàn bộ mã nguồn Web OS
│   │   ├── layouts/                        # Global Application Layouts
│   │   │   └── MainLayout/                 # Bộ khung bố cục chính của Web OS
│   │   │       ├── AppLayout.tsx           # Controller điều phối Layout, State & Navigation Hash
│   │   │       ├── Header.tsx              # Thanh tiêu đề, thông số trực tuyến, nút chuyển đổi
│   │   │       ├── Sidebar.tsx             # Thanh menu điều hướng chính 11 phân hệ
│   │   │       ├── NotificationsDrawer.tsx # Khay trượt danh sách thông báo cảnh báo tức thì
│   │   │       └── index.ts                # Barrel export của MainLayout
│   │   │
│   │   ├── features/                       # Kiến trúc Feature-Based / Domain-Based
│   │   │   ├── auth/                       # Phân hệ Xác thực người dùng & Ghép nối Robot
│   │   │   │   ├── components/
│   │   │   │   │   ├── LoginForm.tsx       # Form đăng nhập (Email/Password, Remember me)
│   │   │   │   │   ├── LoginHero.tsx       # Khung đồ họa minh họa trang Login
│   │   │   │   │   ├── RegisterForm.tsx    # Form đăng ký tài khoản gia chủ & kích hoạt Robot
│   │   │   │   │   ├── RegisterHero.tsx    # Khung đồ họa minh họa trang đăng ký
│   │   │   │   │   ├── ForgotPasswordModal.tsx # Modal lấy lại mật khẩu qua email
│   │   │   │   │   ├── QrScannerModal.tsx  # Quét mã QR ghép nối nhanh Robot
│   │   │   │   │   ├── SupportModal.tsx    # Modal liên hệ hỗ trợ kỹ thuật khẩn cấp
│   │   │   │   │   └── TermsPrivacyModal.tsx # Modal điều khoản & quyền riêng tư
│   │   │   │   └── index.ts                # Barrel export của auth feature
│   │   │   │
│   │   │   ├── dashboard/                  # Phân hệ Dashboard Giám sát Tổng quan
│   │   │   │   ├── pages/
│   │   │   │   │   └── DashboardPage.tsx   # Màn hình Dashboard trung tâm (DashboardView)
│   │   │   │   ├── data/
│   │   │   │   │   └── dashboardData.ts    # Dữ liệu mock: môi trường, lidar radar, camera OSD
│   │   │   │   └── index.ts                # Barrel export của dashboard feature
│   │   │   │
│   │   │   ├── camera/                     # Phân hệ Teleoperation & Đàm thoại 2 chiều
│   │   │   │   ├── pages/
│   │   │   │   │   └── LiveTeleopVoicePage.tsx # Điều khiển từ xa, gimbal camera, đàm thoại thoại
│   │   │   │   └── index.ts
│   │   │   │
│   │   │   ├── map/                        # Phân hệ Bản đồ Điều hướng 2D
│   │   │   │   ├── pages/
│   │   │   │   │   └── NavigationMapPage.tsx # Bản đồ 2D thời gian thực & tạo điểm đích tức thời
│   │   │   │   └── index.ts
│   │   │   │
│   │   │   ├── patrol/                     # Phân hệ Lập lịch & Kịch bản Tuần tra
│   │   │   │   ├── pages/
│   │   │   │   │   └── PatrolSchedulerPage.tsx # Màn hình quản lý lịch trình tuần tra
│   │   │   │   ├── components/
│   │   │   │   │   ├── PatrolHubScreenA.tsx    # Hub tổng quan điều khiển tuần tra
│   │   │   │   │   ├── ScheduleDetailView.tsx  # Chi tiết một lịch trình cụ thể
│   │   │   │   │   ├── ScheduleBuilderView.tsx # Trình dựng lịch biểu theo chu kỳ
│   │   │   │   │   ├── WorkflowOrchestratorView.tsx # Trình điều phối luồng quy trình tổng
│   │   │   │   │   ├── ExecutionHistoryView.tsx # Lịch sử kết quả các đợt tuần tra đã thực hiện
│   │   │   │   │   └── OperatorControlView.tsx # Bảng can thiệp khẩn cấp của kỹ sư vận hành
│   │   │   │   ├── workflow/               # Phân hệ thiết kế & mô phỏng kịch bản tự động
│   │   │   │   │   ├── WorkflowBuilder.tsx # Trình dựng kịch bản kéo thả
│   │   │   │   │   ├── StepInspector.tsx   # Bảng cấu hình chi tiết từng bước (params)
│   │   │   │   │   ├── WorkflowTimeline.tsx # Dòng thời gian trực quan các bước
│   │   │   │   │   ├── RoutePreview.tsx    # Xem trước lộ trình trên bản đồ thu nhỏ
│   │   │   │   │   ├── SimulationWorkspaceView.tsx # Không gian chạy mô phỏng ảo
│   │   │   │   │   ├── WorkflowDetailView.tsx # Chi tiết kịch bản workflow
│   │   │   │   │   ├── WorkflowHeader.tsx  # Header thanh tác vụ kịch bản
│   │   │   │   │   ├── WorkflowListView.tsx # Danh sách thư viện kịch bản
│   │   │   │   │   ├── RunWorkflowModal.tsx # Modal xác nhận chạy thử nghiệm
│   │   │   │   │   ├── workflowService.ts  # Service xử lý lưu trữ và nạp workflow
│   │   │   │   │   ├── workflowTypes.ts    # Kiểu dữ liệu TypeScript cho workflow & step
│   │   │   │   │   └── initialData.ts      # Dữ liệu kịch bản mẫu ban đầu
│   │   │   │   ├── types.ts                # Định nghĩa kiểu dữ liệu tuần tra
│   │   │   │   └── index.ts
│   │   │   │
│   │   │   ├── mapping/                    # Phân hệ SLAM Studio (Thiết kế bản đồ 2D)
│   │   │   │   ├── pages/
│   │   │   │   │   └── SlamStudioPage.tsx  # Phòng thu và chỉnh sửa bản đồ SLAM
│   │   │   │   ├── components/
│   │   │   │   │   ├── SlamCanvas.tsx      # Canvas vẽ lưới tọa độ, tường ảo, điểm waypoint
│   │   │   │   │   ├── SlamMapModal.tsx    # Modal chuyển đổi, nhập/xuất file bản đồ
│   │   │   │   │   ├── ConfigureRightSidebar.tsx # Cấu hình thuộc tính vùng, vật cản, trạm sạc
│   │   │   │   │   └── MonitorRightSidebar.tsx   # Giám sát tọa độ robot thực tế trên bản đồ
│   │   │   │   ├── data/
│   │   │   │   │   └── slamMapsData.ts     # Dữ liệu bản đồ các tầng (Tầng 1, Tầng 2...)
│   │   │   │   ├── utils/
│   │   │   │   │   └── slamPathfinding.ts  # Thuật toán tìm đường tránh vật cản (A*/Dijkstra)
│   │   │   │   ├── types.ts                # Kiểu dữ liệu bản đồ, zone, waypoint, tool
│   │   │   │   └── index.ts
│   │   │   │
│   │   │   ├── face/                       # Phân hệ Nhận diện Khuôn mặt AI
│   │   │   │   ├── pages/
│   │   │   │   │   └── FaceRecognitionPage.tsx # Quản lý danh sách Face ID (Authorized / Unknown)
│   │   │   │   └── index.ts
│   │   │   │
│   │   │   ├── fire/                       # Phân hệ Ma trận PCCC
│   │   │   │   ├── pages/
│   │   │   │   │   └── FireMatrixPage.tsx  # Bản đồ nhiệt, giám sát khí gas và khói lửa
│   │   │   │   └── index.ts
│   │   │   │
│   │   │   ├── incidents/                  # Phân hệ Sự cố An ninh
│   │   │   │   ├── pages/
│   │   │   │   │   └── IncidentsPage.tsx   # Bảng quản lý và phân tích sự cố an ninh AI
│   │   │   │   └── index.ts
│   │   │   │
│   │   │   ├── telemetry/                  # Phân hệ Giám sát ROS2 & Phần cứng
│   │   │   │   ├── pages/
│   │   │   │   │   └── TelemetryPage.tsx   # Bảng thông số kỹ thuật chi tiết của Robot
│   │   │   │   └── index.ts
│   │   │   │
│   │   │   ├── profile/                    # Phân hệ Hồ sơ Gia chủ
│   │   │   │   ├── pages/
│   │   │   │   │   └── UserProfilePage.tsx # Quản lý hồ sơ cá nhân, 2FA, phiên đăng nhập
│   │   │   │   └── index.ts
│   │   │   │
│   │   │   └── settings/                   # Phân hệ Cài đặt Hệ thống
│   │   │       ├── pages/
│   │   │       │   └── SettingsPage.tsx    # Cài đặt ngưỡng cảnh báo, còi báo động, Cloud sync
│   │   │       └── index.ts
│   │   │
│   │   ├── i18n/                           # Cấu hình đa ngôn ngữ i18next toàn cục (GIỮ NGUYÊN)
│   │   │   ├── index.ts                    # Hook `useAppTranslation`
│   │   │   └── translations.ts
│   │   ├── locales/                        # Từ điển song ngữ 12 namespaces (GIỮ NGUYÊN)
│   │   │   ├── en/                         # 12 files JSON + index.ts
│   │   │   └── vi/                         # 12 files JSON + index.ts
│   │   ├── types/                          # Kiểu dữ liệu toàn hệ thống Web OS (GIỮ NGUYÊN)
│   │   │   └── index.ts                    # UserProfile, Telemetry, Incidents, RBAC...
│   │   ├── App.tsx                         # Root component Web OS (Auth, ViewMode, Lang)
│   │   ├── main.tsx                        # Entry point ReactDOM gắn vào `#root`
│   │   └── index.css                       # Thiết lập CSS Tailwind v4 toàn cục
│   ├── .env.example                        # Mẫu biến môi trường
│   ├── .gitignore                          # Cấu hình Git ignore cho Web
│   ├── bun.lock                            # Khóa dependencies Bun runtime
│   ├── index.html                          # Template HTML chính
│   ├── metadata.json                       # Metadata cấu hình dự án
│   ├── package.json                        # Danh sách dependencies npm
│   ├── package-lock.json                   # Khóa phiên bản dependencies npm
│   ├── README.md                           # Tài liệu hướng dẫn phân hệ Web
│   ├── tsconfig.json                       # Cấu hình TypeScript
│   └── vite.config.ts                      # Cấu hình Vite bundler & alias
│
├── .gitignore                              # Git ignore chung cho toàn bộ Monorepo
├── README.md                               # Hướng dẫn tổng quan Monorepo
└── PROJECT_STRUCTURE.md                    # Tài liệu cấu trúc chi tiết dự án (Tệp này)
```

---

## 🔐 3. PHÂN QUYỀN TRUY CẬP NGƯỜI DÙNG (RBAC POLICY)

| Quyền hạn & Phân hệ | Gia Chủ (`admin` - Homeowner) | Thành Viên Gia Đình (`member` - Family Member) |
| :--- | :---: | :---: |
| **Đăng nhập Web OS (`/web`)** |  **Toàn quyền** | ❌ **Bị chặn truy cập** *(Hệ thống thông báo dùng Mobile App)* |
| **Đăng nhập Mobile App (`/mobile`)** |  **Được phép** |  **Được phép** |
| **Cấu hình Bản đồ SLAM & Tường ảo** |  Toàn quyền chỉnh sửa | ❌ Chỉ được xem (Read-only) |
| **Tạo lịch & Kịch bản tuần tra (Workflows)** |  Toàn quyền tạo & sửa | ❌ Bị vô hiệu hóa |
| **Cấu hình ngưỡng NPU & Báo động** |  Có quyền điều chỉnh | ❌ Không có quyền |
| **Xem Camera & Đàm thoại 2 chiều** |  Có |  Có |
| **Theo dõi trạng thái & Nhận thông báo sự cố** |  Có |  Có |
| **Kích hoạt tác vụ nhanh (Về dock sạc, Báo động)**|  Có |  Có |

---

## 🛠️ 4. BẢNG CÔNG NGHỆ SỬ DỤNG (TECH STACK)

| Phân hệ | Công nghệ chính | Thư viện & Công cụ bổ trợ |
| :--- | :--- | :--- |
| **Web Application** | React 19, TypeScript 5.8, Vite 6 | Tailwind CSS v4, Motion (Framer Motion 12), Lucide React, Canvas Confetti, Express |
| **Mobile Application** | React Native 0.74, Expo 51, TypeScript 5.1 | Lucide React Native, Babel Preset Expo, Expo Status Bar |
| **Đa Ngôn Ngữ (i18n)**| i18next 26, react-i18next 17 | `i18next-browser-languagedetector`, Mô hình 12 JSON Namespaces tách biệt |
| **Mô Phỏng & Robot** | HTML5 Canvas 2D, ROS2 Telemetry Mock | Thuật toán định tuyến A*/Dijkstra trên lưới điểm, LiDAR Scan Simulator |

---

## 🚀 5. HƯỚNG DẪN KHỞI CHẠY DỰ ÁN

### Chạy ứng dụng Web OS:
```bash
cd web
npm install
npm run dev
```
Truy cập địa chỉ: `http://localhost:3000`

### Kiểm tra tính toàn vẹn mã nguồn:
```bash
cd web
npm run lint    # Kiểm tra TypeScript typecheck (0 errors)
npm run build   # Đóng gói bản build production bằng Vite (0 errors)
```

---
*Tài liệu được sinh tự động và chuẩn hóa bởi hệ thống Antigravity AI Code Assistant.*
