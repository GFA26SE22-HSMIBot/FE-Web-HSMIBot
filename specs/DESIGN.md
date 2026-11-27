# HSMIBot OS — Design System & UI Specification

> **Dự án:** HSMIBot — Autonomous Smart Butler & Home Inspection Robot  
> **Phân hệ:** Web Application (`FE-Web-HSMIBot/web`)  
> **Cập nhật:** 2026-11-11  
> **Phong cách:** Modern Cyber-Clean, Glassmorphism tối giản, Dashboard IoT chuyên nghiệp  

---

## 1. Triết lý Thiết kế (Design Philosophy)

Giao diện **HSMIBot OS** được xây dựng theo phong cách **Cyber-Clean & Functional Minimalism**:
1. **Rõ ràng & Chính xác:** Dành cho hệ thống vận hành robot gia đình, dữ liệu trạng thái (pin, cảm biến, tọa độ) phải nổi bật, trực quan, không gây hiểu lầm.
2. **Phản hồi tức thì (Zero-Latency Feel):** Sử dụng các hiệu ứng chuyển cảnh mượt mà, khung xương Skeleton Shimmer và bộ đệm SWR để người dùng cảm thấy ứng dụng luôn phản hồi ngay lập tức.
3. **An toàn trực quan:** Các thao tác nguy hiểm (Dừng khẩn cấp, Xóa ảnh, Hủy nhiệm vụ) sử dụng sắc đỏ cảnh báo nổi bật kèm bước xác nhận kép.
4. **Tối ưu hóa Bàn Điều Khiển cho Gia Chủ (Owner-Centric Desktop Density):** Vì Web phục vụ độc quyền cho vai trò `OWNER`, bố cục được thiết kế với mật độ dữ liệu cao (High Information Density), hỗ trợ đa cột, Canvas 2D tương tác bản đồ, thanh công cụ kỹ thuật và bảng chuyển đổi phân quyền Sub-Tabs trực quan. Ngược lại, phía Mobile App phục vụ cho `MEMBER` sẽ ưu tiên giao diện đơn giản, một cột, nút bấm to và thông báo đẩy.

---

## 2. Bảng Màu Chuẩn (Color Palette & Tokens)

Hệ thống màu sắc tuân thủ bảng mã Tailwind CSS v4, được chuẩn hóa theo ngữ cảnh ngữ nghĩa (Semantic Tokens):

| Danh mục | Token Tailwind | Mã Hex | Ý nghĩa & Vùng áp dụng |
| :--- | :--- | :---: | :--- |
| **Primary / Brand** | `blue-600` / `indigo-600` | `#2563EB` / `#4F46E5` | Nút hành động chính, tab đang kích hoạt, điểm nhấn thương hiệu |
| **Primary Surface** | `blue-50` / `indigo-50` | `#EFF6FF` / `#EEF2FF` | Nền icon, badge trạng thái nhẹ, vùng chọn hover |
| **Accent / Sentinel** | `sky-500` / `cyan-500` | `#0EA5E9` / `#06B6D4` | Điểm nhấn radar quét, đường viền camera livestream |
| **Success / Online** | `emerald-500` / `emerald-600` | `#10B981` / `#059669` | Robot Online, Pin tốt, Media đã sao lưu Cloud (`AVAILABLE`) |
| **Success Surface** | `emerald-50` | `#ECFDF5` | Nền badge thành công, thông báo hoàn thành nhiệm vụ |
| **Warning / Attention** | `amber-500` / `amber-600` | `#F59E0B` / `#D97706` | Cảm biến cũ (`STALE`), Pin yếu, Media lưu cục bộ (`LOCAL_READY`) |
| **Warning Surface** | `amber-50` | `#FFFBEB` | Cảnh báo nhiệt độ tăng nhẹ, nhắc nhở đồng bộ dữ liệu |
| **Danger / Critical** | `rose-600` / `red-600` | `#E11D48` / `#DC2626` | Dừng khẩn cấp (`E-Stop`), Báo cháy (`CRITICAL`), Xóa dữ liệu |
| **Danger Surface** | `rose-50` | `#FFF1F2` | Khung cảnh báo khẩn cấp, banner mất an toàn |
| **Neutral Surface** | `slate-50` / `slate-100` | `#F8FAFC` / `#F1F5F9` | Nền trang tổng quan, vùng chứa phụ, thẻ phụ trợ |
| **Border / Divider** | `slate-200` / `slate-100` | `#E2E8F0` / `#F1F5F9` | Đường viền thẻ card, đường phân chia danh sách |
| **Text Primary** | `slate-900` | `#0F172A` | Tiêu đề chính, số liệu thống kê lớn, tên thành viên |
| **Text Secondary** | `slate-500` / `slate-600` | `#64748B` / `#475569` | Phụ đề, nhãn thời gian, mô tả bước nhiệm vụ |
| **Text Muted** | `slate-400` | `#94A3B8` | Placeholder tìm kiếm, nhãn phụ không kích hoạt |

---

## 3. Hệ thống Typography

- **Phông chữ chủ đạo:** `Plus Jakarta Sans`, kết hợp hệ phông dự phòng: `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`.
- **Thang kích thước văn bản:**

| Lớp văn bản | Class Tailwind | Cỡ chữ / Line Height | Độ đậm (Weight) | Ứng dụng |
| :--- | :--- | :---: | :---: | :--- |
| **Display / Metric** | `text-3xl font-extrabold` | 30px / 36px | 800 | Chỉ số đo lường lớn, phần trăm pin tổng quát |
| **Page Title** | `text-xl font-bold` | 20px / 28px | 700 | Tiêu đề đầu trang (Page Header) |
| **Section Header** | `text-lg font-semibold` | 18px / 26px | 600 | Tiêu đề phân đoạn, tiêu đề bảng điều khiển |
| **Card Title** | `text-base font-semibold` | 16px / 24px | 600 | Tiêu đề thẻ media, tên bản đồ, tên thành viên |
| **Body Text** | `text-sm font-normal` | 14px / 20px | 400 | Nội dung văn bản thông thường, mô tả thông báo |
| **Input / Button** | `text-sm font-medium` | 14px / 20px | 500 | Chữ trên nút bấm, ô nhập liệu biểu mẫu |
| **Badge / Caption** | `text-xs font-semibold` | 12px / 16px | 600 | Nhãn trạng thái, thẻ phân loại, thời gian chụp |
| **Micro Subtitle** | `text-[11px] font-medium` | 11px / 14px | 500 | Tọa độ $x,y$, thông số FPS, dung lượng file |

---

## 4. Quy chuẩn Thành phần Giao diện (Component Patterns)

### 4.1. Thẻ Chứa (Cards & Containers)
- **Bo góc (Border Radius):** Bo tròn mềm mại `rounded-3xl` (24px) đối với thẻ nội dung lớn và `rounded-2xl` (16px) đối với thẻ con.
- **Đường viền:** `border border-slate-100 dark:border-slate-800`.
- **Đổ bóng:** `shadow-2xs` hoặc `shadow-sm`, khi hover tăng nhẹ `hover:shadow-md hover:border-slate-200 transition-all duration-200`.

### 4.2. Nút Bấm (Buttons)
- **Primary Button:** Nền xanh `bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl px-4 py-2.5 shadow-sm active:scale-[0.98] transition-all`.
- **Secondary / Ghost Button:** Nền trắng/xám `bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl px-4 py-2.5`.
- **Danger Button:** `bg-rose-600 hover:bg-rose-700 text-white font-medium rounded-xl px-4 py-2.5 shadow-sm`.
- **Trạng thái Đang xử lý (Loading State):** Hiển thị vòng xoay tròn SVG `animate-spin h-4 w-4 text-white mr-2`, tự động vô hiệu hóa nút (`disabled:opacity-60 disabled:cursor-not-allowed`).

### 4.3. Huy hiệu Trạng thái (Status Badges)
Mọi trạng thái đều dùng cấu trúc huy hiệu viên thuốc (`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold`):
- **Trực tuyến / Đã lưu VPS:** `bg-emerald-50 text-emerald-700 border border-emerald-200/60` (Chấm tròn xanh phát xung `animate-ping` nhẹ).
- **Lưu trên Robot / Chờ xử lý:** `bg-amber-50 text-amber-700 border border-amber-200/60`.
- **Ngoại tuyến / Lỗi / Hủy:** `bg-rose-50 text-rose-700 border border-rose-200/60`.
- **Dữ liệu cũ (Stale):** `bg-slate-100 text-slate-600 border border-slate-200`.

### 4.4. Cửa sổ Nổi (Modal Dialogs)
- **Lớp nền mờ (Backdrop):** `fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4`.
- **Khung nội dung (Dialog Body):** `bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 scale-100 animate-in fade-in zoom-in-95 duration-200`.
- **Hành vi tương tác:** Bắt buộc hỗ trợ phím `Escape` để đóng và click ra ngoài backdrop để thoát an toàn.

### 4.5. Thông báo Nổi (Toast Notifications)
- **Vị trí cố định:** Góc dưới cùng bên phải màn hình `fixed bottom-6 right-6 z-[9999] flex flex-col gap-2.5 max-w-md pointer-events-none`.
- **Cấu trúc Toast:** `pointer-events-auto bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border p-4 flex items-start gap-3`.
- **Tự động đóng:** Tự biến mất sau $4000\text{ ms}$, có nút $X$ để đóng thủ công tức thì.

---

## 5. Quy chuẩn Khung xương Tải dữ liệu (Skeleton Shimmer Specification)

Tuyệt đối không sử dụng màn hình trắng hoặc xoay vòng tròn đơn điệu gây chán nản cho người dùng. Mọi danh sách tải dữ liệu đều áp dụng **Skeleton Shimmer**:

### 5.1. Hiệu ứng Shimmer
```css
/* Gradient lướt sóng nhẹ nhàng */
.skeleton-shimmer {
  background: linear-gradient(
    90deg,
    rgba(241, 245, 249, 1) 0%,
    rgba(226, 232, 240, 1) 50%,
    rgba(241, 245, 249, 1) 100%
  );
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
}
```

### 5.2. Khung xương Lưới Thẻ Ảnh/Video (Capture Grid Skeleton)
- **Số lượng mặc định:** Render đúng **16 thẻ Skeleton** mô phỏng tỉ lệ trang 4x4.
- **Tỉ lệ khung hình (Aspect Ratio):** Ô thumbnail giữ đúng tỉ lệ video 16:9 (`aspect-video rounded-xl bg-slate-200 animate-pulse`).
- **Thanh mô phỏng:** 2 vạch thanh chữ nhật mô phỏng tiêu đề và thời gian chụp (`h-4 bg-slate-200 rounded-md w-3/4` và `h-3 bg-slate-200 rounded-md w-1/2`).

### 5.3. Khung xương Hàng Danh sách Thành viên (Member List Skeleton)
- Mô phỏng ảnh tròn đại diện đại diện `w-12 h-12 rounded-full bg-slate-200 animate-pulse`.
- Khối văn bản 2 hàng: `h-4 w-32 bg-slate-200 rounded` và `h-3 w-48 bg-slate-100 rounded`.
- Nút bấm giả lập góc phải `h-9 w-20 bg-slate-100 rounded-xl`.

---

## 6. Quy chuẩn Trạng thái Trống (Guarded Empty State)

- **Nguyên tắc an toàn số 1:** Không bao giờ hiển thị trạng thái trống ("Chưa có dữ liệu", "Total 0 records") trong $0.5\text{ s}$ đầu tiên khi dữ liệu đang nạp từ máy chủ.
- **Điều kiện hiển thị bắt buộc:**
  ```tsx
  {hasLoadedOnce && data.length === 0 && !loading && (
    <EmptyState
      icon={<PhotoIcon className="w-12 h-12 text-slate-300" />}
      title="Chưa có dữ liệu ghi nhận"
      description="Khi Robot thực hiện tuần tra hoặc chụp ảnh, dữ liệu sẽ hiển thị tại đây."
      actionButton={<Button onClick={handleRefresh}>Làm mới</Button>}
    />
  )}
  ```
- **Thiết kế khối trống:** Khung viền nét đứt mờ `border-2 border-dashed border-slate-200 rounded-3xl p-12 text-center flex flex-col items-center justify-center`.

---

## 7. Tiêu Chuẩn Copywriting & Thuật Ngữ Giao Diện Khách Hàng (Customer-Centric Copywriting Standards)

1. **Không hiển thị ID kỹ thuật:** Khách hàng quan tâm đến kết quả, không quan tâm đến mã bản ghi cơ sở dữ liệu (Database Primary Keys). Ẩn hoàn toàn các ký hiệu `#id`, `#alertId`, `#missionId`, `#zoneId`, `#endpointId`.
2. **Loại bỏ biệt ngữ kỹ sư:** Thay thế các thuật ngữ như `Workflow`, `Backend ghi nhận`, `MIME Type`, `Metadata`, `Pose/Yaw` bằng từ ngữ sinh hoạt thông thường: `Thời gian ghi nhận`, `Định dạng tệp`, `Vị trí`, v.v.
3. **Ánh xạ Enum thân thiện:** Mọi trạng thái hệ thống phải hiển thị dưới dạng nhãn dễ hiểu (`Cần xử lý`, `Đã an toàn`, `Robot tuần tra`, `Cảm biến môi trường`, `Đã lưu trữ`).

---

## 8. Quy chuẩn Thiết kế Trang Cảnh báo & Chi tiết Sự cố (Alerts Card Grid & Split-View Modal)

1. **Lưới Card Cảnh báo (4x6 Grid — 24 cards/trang):**
   - Sử dụng bố cục `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4` với khung ảnh `aspect-video` ở phần đầu mỗi card để người dùng nhìn thấy ngay hình ảnh sự cố.
   - Bấm vào card để mở Modal chi tiết và tự động đánh dấu **Đã đọc** (không hiển thị nút "Xem chi tiết" thừa).
2. **Modal Chi tiết 2 cột (Split-View) & Lightbox:**
   - **Cột trái (`md:col-span-7`, nền tối `bg-slate-950`):** Khung trình chiếu ảnh/video bằng chứng cỡ lớn, hỗ trợ bấm để phóng to toàn màn hình (Lightbox) và dải thumbnail chuyển đổi khi có nhiều tệp. Không hiển thị tên file kỹ thuật hay URL thô.
   - **Cột phải (`md:col-span-5`, nền trắng):** Tiêu đề, huy hiệu Mức độ/Phân loại, nội dung chi tiết, lưới thông tin 2x2 (Trạng thái, Nguồn phát, Thời gian, Trạng thái xem) và nút **Đóng**.
