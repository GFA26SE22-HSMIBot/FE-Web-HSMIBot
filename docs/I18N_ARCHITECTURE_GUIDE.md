# 🌐 Hướng Dẫn Kiến Trúc & Quy Chuẩn i18n (Internationalization) — HSMIBot Project

Tài liệu này đánh giá hiện trạng hệ thống đa ngôn ngữ (i18n), so sánh với chuẩn doanh nghiệp trong thực tế, và hướng dẫn chi tiết cách tổ chức, sử dụng và mở rộng hệ thống i18n cho dự án **HSMIBot OS (Web & Mobile)**.

---

## 1. 🔍 Đánh Giá Kiến Trúc Cũ vs Chuẩn Thực Tế (Production Grade)

### ❌ Những Hạn Chế Của Cách Làm Cũ:
1. **Tập tin nguyên khối khổng lồ (Giant Monolithic Dictionary)**: Toàn bộ từ khóa của tất cả các màn hình (Auth, SLAM, Telemetry, Patrol, Fire, Settings...) bị dồn chung vào một file `translations.ts` hơn 1,200 dòng. Khi dự án lớn lên, việc merge code gây conflict liên tục và rất khó tìm kiếm.
2. **Hardcoded Ternary rải rác (`lang === 'vi' ? 'A' : 'B'`)**: Hơn 1,000 đoạn code trong các view tự kiểm tra `lang === 'vi'`. Điều này vi phạm nguyên tắc DRY, khó tái sử dụng và **không thể mở rộng** khi cần thêm ngôn ngữ thứ 3 (như Tiếng Nhật `ja`, Tiếng Hàn `ko`).
3. **Prop-Drilling nghiêm trọng**: Phải truyền biến `lang: Language` và hàm `onLanguageChange` qua hàng chục tầng component cha - con.
4. **Không hỗ trợ tham số động & định dạng**: Thiếu tính năng nội suy biến (vd: `"Đã phát hiện {{count}} vật cản"`), không có chuẩn số ít/số nhiều (Pluralization).
5. **Không tối ưu cho dịch thuật tự động (TMS)**: Các công cụ dịch thuật chuyên nghiệp (như Crowdin, Lokalise, POEditor) yêu cầu các tệp `.json` phân tách theo module chứ không thể đọc trực tiếp object TypeScript phức tạp.

---

###  Kiến Trúc Mới Chuẩn Doanh Nghiệp (i18next + Namespace JSON):
- ✅ **Chuẩn công nghiệp**: Dựa trên nền tảng `i18next` + `react-i18next` (hơn 90% các dự án React chuyên nghiệp sử dụng).
- ✅ **Phân tách Namespaces**: Mỗi nghiệp vụ là một file JSON riêng biệt (`auth.json`, `slam.json`, `patrol.json`, `common.json`...).
- ✅ **Hook tiện lợi `useAppTranslation()` / `useTranslation()`**: Gọi dịch ở bất kỳ component nào mà **không cần truyền prop `lang` qua nhiều cấp**.
- ✅ **Tự động ghi nhớ & nhận diện**: Tự động lưu ngôn ngữ người dùng chọn vào `localStorage` (`hsmibot_lang`) và tự động nhận diện ngôn ngữ trình duyệt.
- ✅ **Tương thích ngược 100%**: Vẫn giữ bộ Adapter `translations[lang]` để đảm bảo code cũ không bị gián đoạn hay phát sinh lỗi.

---

## 2. 📁 Cấu Trúc Thư Mục Chuẩn

```text
web/src/
├── locales/                          # 📂 Chứa toàn bộ tài nguyên ngôn ngữ
│   ├── vi/                           # 🇻🇳 Tiếng Việt
│   │   ├── common.json               # Nhãn chung, nút bấm, trạng thái, modal, badges
│   │   ├── auth.json                 # Đăng nhập, đăng ký, quên mật khẩu, Face ID
│   │   ├── slam.json                 # SLAM Studio, tường ảo, vùng cấm, hiệu chuẩn dock
│   │   ├── patrol.json               # Điều phối lịch tuần tra, kịch bản tự động
│   │   ├── face.json                 # Nhận diện khuôn mặt AI, phân quyền truy cập
│   │   ├── fire.json                 # Ma trận cảm biến khói & nhiệt độ khẩn cấp
│   │   ├── telemetry.json            # Thông số ROS2, CPU, pin, cảm biến
│   │   ├── settings.json             # Cài đặt hệ thống, ngưỡng bảo mật
│   │   ├── user.json                 # Hồ sơ người dùng, phân quyền RBAC
│   │   └── index.ts                  # Gộp và export từ điển tiếng Việt
│   │
│   ├── en/                           # 🇬🇧 Tiếng Anh (cấu trúc tương tự)
│   │   ├── common.json
│   │   ├── auth.json
│   │   ├── slam.json
│   │   ├── patrol.json
│   │   ├── face.json
│   │   ├── fire.json
│   │   ├── telemetry.json
│   │   ├── settings.json
│   │   ├── user.json
│   │   └── index.ts
│   └── index.ts
│
├── i18n/                             # ⚙️ Cấu hình i18n & Hooks
│   ├── index.ts                      # Khởi tạo i18next instance & useAppTranslation hook
│   └── translations.ts               # Adapter tương thích ngược với code cũ
└── main.tsx                          # Import './i18n' để kích hoạt toàn cục
```

---

## 3. 🛠️ Hướng Dẫn Sử Dụng Chi Tiết

### Cách 1: Sử dụng Hook `useAppTranslation` (Khuyên Dùng)

Không cần truyền `lang` từ component cha:

```tsx
import React from 'react';
import { useAppTranslation } from '../i18n';

export const MyComponent: React.FC = () => {
  const { t, currentLang, isVI, setLanguage } = useAppTranslation();

  return (
    <div className="p-4">
      {/* 1. Lấy từ khóa trực tiếp */}
      <h1 className="text-xl font-bold">{t('brandName')}</h1>
      
      {/* 2. Dùng theo namespace cụ thể (tăng tính rõ ràng) */}
      <p>{t('auth:loginSubtext')}</p>
      
      {/* 3. Đổi ngôn ngữ trực tiếp */}
      <div className="flex gap-2 mt-4">
        <button 
          onClick={() => setLanguage('vi')}
          className={isVI ? 'font-bold text-blue-600' : ''}
        >
          Tiếng Việt
        </button>
        <button 
          onClick={() => setLanguage('en')}
          className={!isVI ? 'font-bold text-blue-600' : ''}
        >
          English
        </button>
      </div>
    </div>
  );
};
```

---

### Cách 2: Sử dụng Tham Số Động (Interpolation)

Khi cần chèn biến động vào câu dịch (ví dụ: tên người dùng, số lượng thiết bị):

**1. Khai báo trong file JSON (`src/locales/vi/common.json`):**
```json
{
  "welcomeUser": "Xin chào, {{name}}!",
  "robotBatteryAlert": "Robot đang ở mức pin {{percent}}%, cần về dock sạc sau {{minutes}} phút."
}
```

**2. Khai báo trong file JSON (`src/locales/en/common.json`):**
```json
{
  "welcomeUser": "Welcome, {{name}}!",
  "robotBatteryAlert": "Robot battery is at {{percent}}%, returning to dock in {{minutes}} minutes."
}
```

**3. Sử dụng trong Component:**
```tsx
const { t } = useAppTranslation();

return (
  <div>
    <h2>{t('welcomeUser', { name: 'Bảo Khang' })}</h2>
    <p>{t('robotBatteryAlert', { percent: 18, minutes: 5 })}</p>
  </div>
);
```

---

### Cách 3: Xử lý Số ít / Số nhiều (Pluralization)

**1. Trong `common.json` (Tiếng Anh):**
```json
{
  "incidentCount_one": "{{count}} incident detected",
  "incidentCount_other": "{{count}} incidents detected"
}
```

**2. Trong Component:**
```tsx
t('incidentCount', { count: 1 }); // "1 incident detected"
t('incidentCount', { count: 5 }); // "5 incidents detected"
```

---

## 4. ➕ Quy Trình Thêm Ngôn Ngữ Mới (Ví dụ: Tiếng Nhật `ja`)

1. **Bước 1**: Tạo thư mục mới `web/src/locales/ja/`.
2. **Bước 2**: Sao chép các file JSON từ `web/src/locales/en/` sang `web/src/locales/ja/` và dịch nội dung sang tiếng Nhật.
3. **Bước 3**: Tạo file `web/src/locales/ja/index.ts` tương tự như `vi` và `en`.
4. **Bước 4**: Thêm `ja` vào `resources` trong `web/src/i18n/index.ts`:
   ```ts
   import { ja } from '../locales/ja';

   export const resources = {
     vi: { translation: vi, ... },
     en: { translation: en, ... },
     ja: { translation: ja, ... }, // <- Thêm ở đây
   };
   ```
5. **Bước 5**: Cập nhật type `Language` trong `web/src/types/index.ts`:
   ```ts
   export type Language = 'vi' | 'en' | 'ja';
   ```

---

## 5. 📱 Áp Dụng Cho Phân Hệ Mobile (React Native + Expo)

Để đồng bộ trải nghiệm trên Mobile:
1. `mobile/src/locales/` có thể chia sẻ cùng cấu trúc JSON với `web/src/locales/`.
2. Trên Mobile sử dụng `i18next` + `react-i18next` kết hợp cùng `AsyncStorage` để lưu ngôn ngữ thay cho `localStorage`.

---

## 6. 📋 Quy Tắc Đặt Tên Key (Naming Conventions)

| Tiêu chuẩn | Quy tắc | Ví dụ |
|---|---|---|
| **Định dạng key** | `camelCase` | `emergencyStopBtn`, `currentBattery` |
| **Hành động nút bấm** | Tiền tố `btn` hoặc `action` | `btnSaveConfig`, `actionStartPatrol` |
| **Tiêu đề & Nhãn** | Hậu tố `Title`, `Subtitle`, `Label` | `slamStudioTitle`, `zoneNameLabel` |
| **Trạng thái** | Tiền tố `status` | `statusConnected`, `statusWarning` |
| **Thông báo lỗi / Toast** | Hậu tố `Error`, `Toast`, `Alert` | `serialNotFoundError`, `mapSavedToast` |
