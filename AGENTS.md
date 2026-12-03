# HSMIBot Web Frontend — AI Agent Instructions & Context Ingestion

> **Dự án:** HSMIBot — Autonomous Smart Butler & Home Inspection Robot  
> **Phân hệ:** Web Application (`FE-Web-HSMIBot/web`)  
> **Cập nhật:** 2026-11-11  
> **Áp dụng cho:** Tất cả các AI Coding Assistants (Google Antigravity, Cursor, Claude Code, GitHub Copilot)

Tệp này được cấu hình để tự động tiêm ngữ cảnh (Context Ingestion) vào các AI Coding Assistant. Bất cứ khi nào làm việc trong thư mục `FE-Web-HSMIBot`, AI bắt buộc phải tuân thủ quy trình sau:

---

## 1. Quy Trình Bắt Buộc Trước Khi Viết Code (Pre-Execution Protocol)

Trước khi thực hiện bất kỳ thay đổi nào vào mã nguồn, AI **PHẢI** đọc và ghi nhớ các tài liệu kỹ thuật sau:
1. **[RULES.md](specs/RULES.md):** Quy tắc an toàn và các điều cấm kỵ (Tuyệt đối KHÔNG tự ý commit/merge, KHÔNG mock data, KHÔNG trim password, KHÔNG bypass RBAC, KHÔNG cache dữ liệu an toàn E-Stop/Teleop).
2. **[ARCHITECTURE.md](specs/ARCHITECTURE.md):** Kiến trúc Feature-Sliced, cơ chế làm mới phiên tự động, bộ đệm SWR In-Memory Caching và giải mã bản đồ Canvas 2D.
3. **[DESIGN.md](specs/DESIGN.md):** Hệ thống thiết kế Cyber-Clean, bảng màu chuẩn, khung xương Skeleton Shimmer và quy chuẩn Empty State không chớp nháy.

---

## 2. Điều Cấm Kỵ Tuyệt Đối Dành Cho AI (Strict Guardrails)

- **LUÔN TẠO NHÁNH MỚI TRƯỚC KHI COMMIT & PUSH (CẤM PUSH THẲNG VÀO MAIN):** Bất cứ khi nào người dùng yêu cầu commit & push, AI bắt buộc phải tạo nhánh mới (`feat/...`, `fix/...`), commit trên nhánh đó và push nhánh mới lên remote kèm đường link tạo Pull Request. Tuyệt đối không commit/push thẳng vào nhánh `main`. Không tự ý commit/push nếu người dùng chưa ra lệnh.
- **KHÔNG CHỚP NHÁY (ZERO FOUC):** Luôn áp dụng cờ `hasLoadedOnce` và render Skeleton Shimmer ngay từ tick mount đầu tiên. Không bao giờ hiển thị khối rỗng "Chưa có dữ liệu" khi đang nạp từ server.
- **XÁC MINH TOÀN DIỆN:** Trước khi thông báo hoàn thành một tính năng, luôn chạy:
  ```powershell
  npm run test   # Phải đạt 100% tests PASS (không có test fail)
  npm run build  # Phải biên dịch thành công 0 lỗi
  ```

---

## 3. Quy Trình Sau Khi Hoàn Thành Nhiệm Vụ (Post-Execution Protocol)

Sau khi hoàn thành công việc và xác nhận kiểm thử thành công:
1. Cập nhật trạng thái công việc tương ứng trong **[TASKS.md](specs/TASKS.md)** (`[x]`).
2. Cập nhật nhật ký phát triển và lỗi đã khắc phục trong **[PROGRESS.md](specs/PROGRESS.md)**.
3. Báo cáo lại ngắn gọn cho Người dùng những file đã thay đổi và chờ Người dùng kiểm tra trực quan.

## 4. Deploy sau merge `main` (standing order 2026-11-23)

Sau khi PR FE đã merge vào `main`, agent **phải tự deploy** lên VPS (không chờ nhắc):
1. Ưu tiên workflow `Deploy frontend to VPS`.
2. Nếu Actions bị billing chặn: SSH `root@100.118.254.28` port `6266`, key `~/.ssh/id_ed25519`, chạy  
   `DEPLOY_PATH=/opt/hsmibot/FE-Web-HSMIBot bash /opt/hsmibot/FE-Web-HSMIBot/deploy/deploy-hsmibot-frontend`.
3. Xác nhận `git -C /opt/hsmibot/FE-Web-HSMIBot rev-parse HEAD` khớp `origin/main`.

## 5. Quy chuẩn Ngôn ngữ Khách hàng & Trải nghiệm Tải trang (Customer-First UI)

- **Ngôn ngữ phổ thông, thuần ngôn ngữ đang chọn:** Web UI phục vụ khách hàng sử dụng sản phẩm, không phải kỹ sư phát triển. Tuyệt đối tránh lộ thuật ngữ kỹ thuật (`Nav2`, `COMMAND_ACK`, `BE`, `API`, `QUEUED`, `ACTIVE`, `goal`, `snapshot`, `Run ID`, `leftOperand`, `eventType`) hoặc chêm từ tiếng Anh trong ngoặc kiểu `công việc (Task)`, `bước (Step)`, `Mission Navigation nhanh`, `liên kết nhiệm vụ`. Không gắn pill trạng thái dư thừa như `"Hệ thống Trực tuyến"` ở màn hình đăng nhập.
- **Ẩn ID nội bộ & hộp thoại thân thiện:** Không hiển thị mã ID kỹ thuật không cần thiết trên thẻ/chi tiết (ví dụ `Chỉ định Robot #id` trên thẻ lịch trình, `Robot ID` trong chi tiết nhiệm vụ). Các hộp thoại xác nhận dùng bo góc rộng (`rounded-3xl`), icon đúng ngữ nghĩa (`activate`/`deactivate`/`archive`/`delete`) và mô tả tác động bằng tiếng Việt/Anh tự nhiên.
- **Placeholder tối giản:** Placeholder trong ô nhập phải thật ngắn gọn (VD: `Tìm quy trình…`, `Nhập tên lịch trình`) hoặc bỏ hẳn nếu nhãn trường đã rõ ràng; không đưa ví dụ chuỗi mã hóa hay câu giải thích dài vào placeholder.
- **Skeleton Shimmer dùng chung (kiểu YouTube):** Dùng lại component trong `web/src/components/ui/SkeletonShimmer.tsx` (`.animate-shimmer`) cho mọi trạng thái tải dữ liệu lần đầu — bao gồm cả danh sách tab **và phần xem chi tiết / lịch sử modal** khi chưa có dữ liệu cache — thay vì spinner `"Đang tải…"`.
