# HSMIBot - System Documentation (Tài Liệu Kỹ Thuật Dự Án)

Thư mục này chứa các tài liệu thiết kế kiến trúc, nghiên cứu lý thuyết và đặc tả tính năng của dự án **Robot Quản Gia Chung Cư (HSMIBot AMR)**.

## Danh Sách Tài Liệu

- **[`OTTO_WORKFLOW_STEP_TYPES.md`](./OTTO_WORKFLOW_STEP_TYPES.md)**: 
  - **Tài liệu cốt lõi:** Thiết kế kiến trúc Hệ thống Điều phối Kịch bản Động (Workflow Orchestrator) dựa trên khái niệm **Step Type** của OTTO Motors (Rockwell Automation).
  - So sánh chi tiết giữa Step Type trong Kho hàng (`MOVE`, `LOAD`, `TRANSPORT`, `UNLOAD`) và Step Type trong Chung cư (`NAVIGATE`, `SECURITY_SCAN`, `ENVIRONMENT_SENSE`, `INTERACT_ALERT`, `SERVICE_DELIVER`, `CONDITIONAL_BRANCH`, `DOCK_CHARGE`).
  - Đặc tả các "đối xử dành riêng" (dedicated behaviors & parameters), mã nguồn TypeScript và kịch bản thực thi.

---
*Dự án Robot Quản Gia Chung Cư Thông Minh (HSMIBot) - Năm 2026*
