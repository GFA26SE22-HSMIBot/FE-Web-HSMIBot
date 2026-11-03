> **Tài liệu bàn giao & kiến trúc phân hệ Web:** Xem chi tiết tại [docs/FE-WEB-PROJECT-HANDBOOK.md](docs/FE-WEB-PROJECT-HANDBOOK.md).  
> Manual configuration sync (2026-10-30): [implementation and later live runbook](docs/manual-configuration-sync.md). SAVE never sends Robot configuration; Sync Now requires an actual Robot ACK.

# HSMIBot Frontend Monorepo

Dự án giao diện điều khiển Robot thông minh HSMIBot (Smart Butler Robot) bao gồm 2 phân hệ chạy độc lập:

---

## 📁 Cấu Trúc Dự Án (Project Structure)

```text
FE-HSMIBot/
├── web/        # Ứng dụng Web OS (Vite + React 19 + Tailwind CSS)
│   ├── src/
│   ├── assets/
│   ├── docs/
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
└── mobile/     # Ứng dụng Di Động (React Native + Expo Framework)
    ├── src/
    ├── App.tsx
    ├── index.html
    ├── package.json
    └── README.md
```

---

## 🌐 1. Phân Hệ Web (`/web`)
Dành cho **Gia chủ (Admin / Homeowner)** và người quản trị hệ thống với đầy đủ tính năng:
- Bảng điều khiển giám sát thời gian thực (Dashboard & Live Teleop).
- Cấu hình & điều khiển bản đồ SLAM, Waypoints.
- Quản lý khuôn mặt AI (Face Recognition ID) và ma trận an toàn (Fire Matrix).
- Quản trị viên, cấu hình lịch tuần tra tự động (Patrol Scheduler).

### Chạy ứng dụng Web:
```bash
cd web
npm install
npm run dev
```

---

## 📱 2. Phân Hệ Mobile (`/mobile`)
Dành cho **Gia chủ (Homeowner)** và **Thành viên gia đình (Family Member)**:
- Dashboard nhanh: Pin, nhiệt độ, cảnh báo khẩn cấp, các tác vụ nhanh 1 chạm.
- Theo dõi Camera, điều hướng và thông báo tức thời.
- Hỗ trợ mô phỏng trực tiếp trên Web Browser hoặc ứng dụng Expo trên iOS/Android.

### Chạy ứng dụng Mobile:
```bash
cd mobile
npm install
npm run start
```
Hoặc mở file `mobile/index.html` trực tiếp trên trình duyệt để trải nghiệm bộ giả lập iPhone.

---

## 📖 3. Tài Liệu Kỹ Thuật (Documentation)
- **Kiến trúc i18n & Hướng dẫn đa ngôn ngữ**: Xem chi tiết tại [docs/I18N_ARCHITECTURE_GUIDE.md](docs/I18N_ARCHITECTURE_GUIDE.md).
- **Quy chuẩn kịch bản tuần tra (Workflows)**: Xem chi tiết tại [web/docs/OTTO_WORKFLOW_STEP_TYPES.md](web/docs/OTTO_WORKFLOW_STEP_TYPES.md).
