# TÀI LIỆU THIẾT KẾ KIẾN TRÚC HỆ THỐNG ĐIỀU PHỐI KỊCH BẢN ĐỘNG (WORKFLOW ORCHESTRATOR) DỰA TRÊN KHÁI NIỆM STEP TYPE CỦA OTTO MOTORS CHO ROBOT QUẢN GIA CHUNG CƯ (HSMIBot)

---

## 1. TỔNG QUAN & BỐI CẢNH DỰ ÁN

### 1.1. Bối cảnh & Yêu cầu từ Giảng viên Hướng dẫn
Trong các hệ thống Robot Tự Hành (Autonomous Mobile Robot - AMR) công nghiệp hàng đầu thế giới (tiêu biểu là **OTTO Motors - Rockwell Automation**), quy trình làm việc không được cấu hình dưới dạng các điểm đi rời rạc, mà được trừu tượng hóa thành khái niệm **Workflows** bao gồm các **Jobs** và chuỗi các **Steps**.

Theo tài liệu chuẩn của OTTO Motors ([Concepts - Workflows](https://docs.ottomotors.com/en/127044-117663-concepts--workflows.html)):
> *"Trong môi trường công nghiệp/kho vận (Warehouse), hệ thống định nghĩa 4 Step Type cơ bản: `MOVE`, `LOAD`, `TRANSPORT`, `UNLOAD`. Mỗi loại Step Type sẽ được hệ thống gán cho các 'đối xử dành riêng' (dedicated behaviors and constraints) như giới hạn tốc độ, cảm biến tải trọng, dung sai góc tiếp cận và quy tắc an toàn."*

**Chỉ đạo then chốt từ Giảng viên:**
> *"Các em đọc kĩ thì sẽ thấy lưu ý khái niệm step type (MOVE, LOAD, TRANSPORT, UNLOAD) này được thiết kế và có các đối xử dành riêng cho Warehouse, nên khi áp vào bài của mình các em hoàn toàn thiết kế và định nghĩa ra step type dành riêng cho bài toán của mình. Mục đích là mình có thể tạo workflow động cho bài toán dựa trên STEP TYPE mà hệ thống mình xây dựng."*

### 1.2. Mục tiêu kỹ thuật của phân hệ HSMIBot Workflow Orchestrator
1. **Kế thừa & Chuyển đổi mô hình:** Kế thừa tư duy kiến trúc của OTTO Motors nhưng chuyển đổi từ môi trường *Kho vận công nghiệp* sang môi trường *Căn hộ chung cư thông minh*.
2. **Thiết kế hệ thống Step Type chuyên biệt:** Xây dựng danh mục 7 loại `STEP TYPE` độc lập phù hợp với bài toán Quản gia, An ninh và Chăm sóc gia đình.
3. **Cơ chế đối xử dành riêng (Dedicated Behaviors):** Mỗi Step Type mang theo tập tham số và logic xử lý an toàn đặc thù (góc quét thị giác, ngưỡng nồng độ khí gas, pha phục vụ nước/thuốc, cổng logic rẽ nhánh).
4. **Tạo Workflow động (Dynamic Workflow Engine):** Cho phép người dùng hoặc hệ thống tự động lắp ghép các Step Type bất kỳ thành các kịch bản đa dạng (Tuần tra ban đêm, Chế độ vắng nhà, Phục vụ gia chủ theo yêu cầu, Báo động khẩn cấp).

---

## 2. SO SÁNH ĐỐI CHIẾU KIẾN TRÚC: OTTO WAREHOUSE VS. HSMIBOT SMART HOME

Bảng đối chiếu kiến trúc kỹ thuật giữa hệ thống kho vận công nghiệp và hệ thống robot chung cư:

| Tiêu chí | OTTO Motors (Kho Bãi Công Nghiệp) | HSMIBot (Chung Cư Thông Minh) |
| :--- | :--- | :--- |
| **Không gian hoạt động** | Nhà xưởng, lối đi rộng, sàn phẳng công nghiệp | Căn hộ 60–120m², lối đi hẹp, đồ nội thất linh hoạt |
| **Mục tiêu cốt lõi** | Vận chuyển nguyên vật liệu, pallet, thùng hàng | Giám sát an ninh, phòng cháy nổ, phục vụ sinh hoạt |
| **Tác nhân tương tác** | Băng chuyền, xe nâng, công nhân nhà máy | Thành viên gia đình (người lớn, trẻ nhỏ, người già, thú cưng) |
| **Các Step Type chuẩn** | `MOVE`, `LOAD`, `TRANSPORT`, `UNLOAD` | `NAVIGATE`, `SECURITY_SCAN`, `ENVIRONMENT_SENSE`, `INTERACT_ALERT`, `SERVICE_DELIVER`, `CONDITIONAL_BRANCH`, `DOCK_CHARGE` |
| **Xử lý tải trọng (Payload)** | Nâng hạ pallet nặng 500kg - 1500kg | Khay nước uống, hộp thuốc men y tế, bưu kiện |
| **Logic rẽ nhánh** | Hàng đợi đơn hàng WMS/ERP | Trạng thái cảm biến thời gian thực (MQ-2 Gas, Camera FaceNet) |

---

## 3. ĐẶC TẢ CHI TIẾT 7 `STEP TYPE` DÀNH RIÊNG CHO HSMIBOT

Hệ thống đã định nghĩa và hiện thực hóa 7 Step Type chuyên biệt trong mã nguồn (`src/components/views/scheduler/WorkflowOrchestratorView.tsx`):

```
+-------------------------------------------------------------------------------+
|                       HSMIBOT DOMESTIC STEP TYPES                            |
+-------------------------------------------------------------------------------+
| 1. NAVIGATE           --> Tiếp cận Waypoint tọa độ với vận tốc & góc an toàn  |
| 2. SECURITY_SCAN      --> Quét 360°, nhận diện khuôn mặt FaceNet & người lạ    |
| 3. ENVIRONMENT_SENSE  --> Lấy mẫu nồng độ khí Gas MQ-2 & camera nhiệt FLIR    |
| 4. INTERACT_ALERT     --> Phát giọng nói tổng hợp, đèn rọi Spotlight, còi hú  |
| 5. SERVICE_DELIVER    --> Vận chuyển đồ gia dụng (LOAD - TRANSPORT - UNLOAD)  |
| 6. CONDITIONAL_BRANCH --> Cổng logic rẽ nhánh động: IF / THEN / ELSE          |
| 7. DOCK_CHARGE        --> Tiếp cận trạm sạc, căn chỉnh chân tiếp xúc, sạc pin |
+-------------------------------------------------------------------------------+
```

---

### 3.1. Step Type: `NAVIGATE` (Di Chuyển Tiếp Cận)
- **Bản chất kỹ thuật:** Tương đương với `MOVE` trong OTTO Motors, đảm nhận nhiệm vụ điều hướng robot di chuyển từ điểm hiện tại đến tọa độ đích (Waypoint).
- **Các đối xử dành riêng (Dedicated Treatments):**
  - **Tốc độ giới hạn (Speed Limit):** `0.3 m/s` đến `1.5 m/s` (mặc định trong nhà: `0.7 m/s`).
  - **Chiến lược tránh vật cản (Obstacle Avoidance Strategy):**
    - `dynamic_reroute`: Tính toán lại đường bao quanh vật cản (Nav2 Costmap Dynamic Obstacle Layer).
    - `yield_and_wait`: Dừng chờ 5s nếu phát hiện người đi ngang qua trước khi tiếp tục.
  - **Dung sai góc tiếp cận (Approach Heading Tolerance):** `±5°` đến `±15°`.

---

### 3.2. Step Type: `SECURITY_SCAN` (Quét An Ninh & Face ID)
- **Bản chất kỹ thuật:** Dừng tại các vị trí yết hầu (cửa chính ra vào, tâm phòng khách, ban công) để thực hiện giám sát quang học chủ động.
- **Các đối xử dành riêng (Dedicated Treatments):**
  - **Góc quét camera (Scan Angle):** 
    - `180°`: Quét góc mở tại cửa chính.
    - `270°`: Quét góc phòng ngủ/ban công.
    - `360°`: Xoay thân robot quét toàn cảnh không gian mở phòng khách.
  - **Mô hình AI Biometrics:**
    - Kích hoạt pipeline **FaceNet** đối chiếu khuôn mặt với danh sách Database gia chủ.
    - Phân loại: `Gia chủ (Whitelisted)`, `Khách quen`, `Người lạ (Stranger / Intruder)`.
  - **Hành vi khi phát hiện người lạ:**
    - `strangers_only`: Chỉ lưu ảnh snapshot và gửi thông báo cảnh báo mức 1 về ứng dụng di động nếu phát hiện người lạ chưa đăng ký.

---

### 3.3. Step Type: `ENVIRONMENT_SENSE` (Đo Cảm Biến Môi Trường)
- **Bản chất kỹ thuật:** Dành riêng cho bài toán an toàn chung cư: phát hiện sớm rò rỉ khí gas bếp, chập điện hoặc nguy cơ hỏa hoạn ban đêm.
- **Các đối xử dành riêng (Dedicated Treatments):**
  - **Thời gian dừng lấy mẫu (Dwell Sampling Time):** `15s` đến `60s` để dòng khí lưu thông qua buồng cảm biến.
  - **Cảm biến kích hoạt:**
    - **MQ-2 Gas / Smoke Sensor:** Đo nồng độ LPG, CO, Propane (đơn vị ppm). Ngưỡng cảnh báo mặc định: `> 400 ppm`.
    - **FLIR Thermal Radiometric Camera:** Quét các điểm nhiệt hồng ngoại bất thường quanh bếp và ổ cắm điện. Ngưỡng nhiệt cảnh báo mặc định: `> 60°C`.

---

### 3.4. Step Type: `INTERACT_ALERT` (Tương Tác & Cảnh Báo)
- **Bản chất kỹ thuật:** Điều khiển các thiết bị đầu ra âm thanh và ánh sáng trên thân robot để tương tác thân thiện hoặc kích hoạt răn đe.
- **Các đối xử dành riêng (Dedicated Treatments):**
  - **Chế độ tương tác (Interaction Mode):**
    - `greeting`: Phát âm thanh chào hỏi hoặc thông báo bằng giọng nói AI (Text-to-Speech), ví dụ: *"Kính mời gia chủ dùng nước và uống thuốc đúng giờ ạ!"*.
    - `spotlight`: Bật đèn pha LED rọi sáng hành lang khi trời tối.
    - `siren`: Hú còi báo động áp suất âm `105 dB` xua đuổi kẻ gian.
    - `sos`: Kích hoạt cảnh báo cấp độ cao nhất: chớp đèn đỏ, hú còi ngắt quãng và gửi tin nhắn SOS khẩn cấp tới Ban quản trị chung cư.

---

### 3.5. Step Type: `SERVICE_DELIVER` (Phục Vụ & Vận Chuyển Đồ Gia Dụng)
> **ĐÂY LÀ BẢN DỊCH HÓA TRỰC TIẾP CỦA CHUỖI `LOAD ➔ TRANSPORT ➔ UNLOAD` TỪ OTTO MOTORS SANG ROBOT CHUNG CƯ!**

Thay vì nâng hạ thùng hàng công nghiệp, robot chung cư sử dụng khay chở hàng thông minh để phục vụ gia đình:
- **Các pha con (Phases):**
  1. **`LOAD` (Nhận đồ tại điểm xuất phát):**
     - Robot di chuyển đến bàn bếp hoặc cửa ra vào.
     - Kích hoạt cảm biến tải trọng (Load Cell) dưới mặt khay.
     - Phát âm thanh sẵn sàng đón nhận khay nước, hộp thuốc men y tế hoặc bưu phẩm chuyển phát nhanh.
     - Đợi gia chủ hoặc người nhà đặt đồ lên khay và xác nhận.
  2. **`TRANSPORT` (Vận chuyển trong nhà):**
     - Giảm gia tốc tối đa (`max_accel < 0.3 m/s²`) và giới hạn tốc độ (`< 0.5 m/s`).
     - Sử dụng thuật toán làm mượt quỹ đạo (Jerk Minimization) nhằm triệt tiêu rung lắc cơ học, **đảm bảo không làm đổ chất lỏng (nước uống, súp lỏng) khi di chuyển**.
  3. **`UNLOAD` (Bàn giao tại điểm đến):**
     - Tiếp cận bàn phòng khách hoặc đầu giường ngủ người cao tuổi.
     - Dừng lại, quay mặt khay về phía gia chủ.
     - Kết hợp với `INTERACT_ALERT` phát lời mời nhận đồ và đợi cảm biến tải trọng giảm về `0 kg` mới kết thúc bước.

---

### 3.6. Step Type: `CONDITIONAL_BRANCH` (Cổng Logic Rẽ Nhánh)
- **Bản chất kỹ thuật:** Cho phép kịch bản không bị bó hẹp trong đường chạy cứng nhắc mà có khả năng đưa ra quyết định thông minh theo thời gian thực.
- **Các đối xử dành riêng (Dedicated Treatments):**
  - **Biểu thức điều kiện:** `[Sensor Source] [Operator] [Threshold] [Unit]`.
    - Ví dụ: `MQ-2 Smoke > 400 ppm` hoặc `Thermal Hotspot > 60 °C` hoặc `Stranger Detected == True`.
  - **Nhánh THEN (Khi điều kiện thỏa mãn - Có nguy cơ):** 
    - Chuyển hướng robot lập tức sang hành động khẩn cấp (Hú còi 105dB, gửi Push Notification SOS, chụp 5 ảnh hiện trường).
  - **Nhánh ELSE (Khi môi trường bình thường):** 
    - Tiếp tục lộ trình tuần tra và chuyển sang bước tiếp theo trong quy trình.

---

### 3.7. Step Type: `DOCK_CHARGE` (Cập Cảng & Sạc Pin Tự Động)
- **Bản chất kỹ thuật:** Bước kết thúc của mỗi chu trình tự hành.
- **Các đối xử dành riêng (Dedicated Treatments):**
  - Nhận diện mã ArUco Marker / IR Beam của Dock sạc.
  - Căn chỉnh chân tiếp xúc sạc với dung sai chính xác dưới `5 mm`.
  - Kích hoạt sạc thông minh (Fast Charge 80% hoặc Trickle Charge 100%).
  - Chạy tiến trình kiểm tra sức khỏe hệ thống (ROS2 Node Diagnostics, Battery Health, Camera Calibration).

---

## 4. CẤU TRÚC DỮ LIỆU & CODE ARCHITECTURE (TYPESCRIPT)

Cấu trúc đối tượng `WorkflowStepItem` được thiết kế chặt chẽ, hỗ trợ đầy đủ các tham số chuyên biệt của từng Step Type:

```typescript
export type StepType = 
  | 'NAVIGATE'          // Corresponds to MOVE in warehouse
  | 'SECURITY_SCAN'     // Domain-specific: 360 Camera, FaceNet Stranger Detection
  | 'ENVIRONMENT_SENSE' // Domain-specific: MQ-2 Gas/Smoke, FLIR Thermal Imaging
  | 'INTERACT_ALERT'    // Domain-specific: Voice Greeting, 105dB Siren, Spotlight
  | 'SERVICE_DELIVER'   // Corresponds to LOAD/TRANSPORT/UNLOAD: Delivering drinks, medicines, parcels
  | 'CONDITIONAL_BRANCH'// Decision logic gate IF/THEN/ELSE
  | 'DOCK_CHARGE';      // Docking, Alignment & Battery Recharging

export interface WorkflowStepItem {
  id: string;
  stepType: StepType;
  titleVI: string;
  titleEN: string;
  waypointId: string;
  waypointNameVI: string;
  waypointNameEN: string;
  x: number; // percentage coordinate on 2D map
  y: number; // percentage coordinate on 2D map
  actionVI: string;
  actionEN: string;
  dwellSeconds: number;
  speedLimit: number; // m/s
  sensors: ('camera' | 'thermal' | 'facenet' | 'gas_mq2' | 'siren')[];

  // Specific treatment parameters for domain-specific step types:
  deliveryConfig?: {
    phase: 'LOAD' | 'TRANSPORT' | 'UNLOAD';
    cargoItem: 'water_tray' | 'medicine_kit' | 'parcel';
    recipientRoomVI: string;
    recipientRoomEN: string;
  };
  securityConfig?: {
    scanAngle: '180' | '270' | '360';
    faceRecognitionMode: 'all' | 'strangers_only';
  };
  environmentConfig?: {
    gasThresholdPpm: number;
    thermalThresholdCelsius: number;
  };
  interactConfig?: {
    interactionMode: 'greeting' | 'spotlight' | 'siren' | 'sos';
    speechMessageVI: string;
    speechMessageEN: string;
  };
  condition?: {
    sensor: 'gas_mq2' | 'thermal' | 'motion';
    operator: '>' | '<' | '==';
    threshold: number;
    unit: string;
    thenActionVI: string;
    thenActionEN: string;
    elseActionVI: string;
    elseActionEN: string;
  };
}
```

---

## 5. CÁC KỊCH BẢN MẪU ĐIỂN HÌNH ĐÃ TÍCH HỢP TRONG ỨNG DỤNG

### Kịch Bản 1: Phục Vụ Giao Nước & Hộp Thuốc Cho Gia Chủ (Domestic Service Delivery)
*Minh chứng trực tiếp cho việc chuyển thể `LOAD / TRANSPORT / UNLOAD` sang chung cư:*
1. **Bước 1 [`NAVIGATE`]**: Di chuyển đến bàn bếp lấy khay nước (`wp_kitchen`).
2. **Bước 2 [`SERVICE_DELIVER - LOAD`]**: Kích hoạt cảm biến tải trọng khay chở, phát âm báo sẵn sàng nhận cốc nước & hộp thuốc men.
3. **Bước 3 [`SERVICE_DELIVER - TRANSPORT`]**: Vận chuyển khay đồ đến phòng khách, giới hạn tốc độ `0.5 m/s` chống sóng sánh nước.
4. **Bước 4 [`INTERACT_ALERT - UNLOAD Greeting`]**: Dừng tại bàn khách, phát giọng nói: *"Kính mời gia chủ dùng nước và uống thuốc đúng giờ ạ!"*.
5. **Bước 5 [`DOCK_CHARGE`]**: Trở về trạm sạc tự động và chuyển sang trạng thái chờ lệnh mới.

### Kịch Bản 2: Tuần Tra Toàn Diện & Kiểm Tra Cháy Nổ (Full Security & Fire Sweep)
1. **Bước 1 [`SECURITY_SCAN`]**: Cửa chính ra vào - Quét Face ID nhận diện người lạ (15s).
2. **Bước 2 [`SECURITY_SCAN`]**: Tâm phòng khách - Quay camera 360° kiểm tra toàn cảnh.
3. **Bước 3 [`ENVIRONMENT_SENSE`]**: Khu bếp - Dừng 30s lấy mẫu cảm biến khí gas MQ-2 & camera nhiệt FLIR.
4. **Bước 4 [`CONDITIONAL_BRANCH`]**: Cổng rẽ điều kiện: `IF Nồng độ Gas > 400 ppm HOẶC Nhiệt độ > 60°C -> Hú còi 105dB & Gửi SOS ELSE -> Tiếp tục`.
5. **Bước 5 [`DOCK_CHARGE`]**: Trở về trạm sạc tự động và chạy chẩn đoán ROS2.

### Kịch Bản 3: Kịch Bản Vắng Nhà (Away Mode Perimeter Patrol)
1. **Bước 1 [`SECURITY_SCAN`]**: Kiểm tra khóa cửa lùa ban công ngoài bằng camera hồng ngoại (20s).
2. **Bước 2 [`SECURITY_SCAN`]**: Quét an ninh phòng ngủ Master 270° kiểm tra chấn song cửa sổ.
3. **Bước 3 [`DOCK_CHARGE`]**: Trở về trạm sạc duy trì chế độ cảnh giới.

---

## 6. GIAO DIỆN NGƯỜI DÙNG (UI/UX IMPLEMENTATION)

1. **Thanh điều hướng Sub-tab:** Tích hợp trực tiếp tại phân hệ `PatrolSchedulerView` với 2 chế độ:
   - *Lịch Tuần Tra (Active Schedules)*
   - *Bộ Điều Phối Kịch Bản Động (Workflow Orchestrator)*
2. **Bộ tạo bước trực quan (Visual Step Pipeline):**
   - Nút `+ Thêm Bước Theo STEP TYPE` mở menu trực quan gồm 7 loại Step Type.
   - Các nút sắp xếp thứ tự bước (`▲ Lên`, `▼ Xuống`), xóa bước (`🗑 Xóa`).
   - Huy hiệu (Badge) màu sắc phân loại từng Step Type trực quan.
3. **Bản đồ 2D mặt bằng căn hộ (2D Interactive Route Canvas):**
   - Vẽ ranh giới các phòng (Phòng khách, Bếp, Cửa chính, Phòng ngủ).
   - Đường cong nối mềm (Bezier Spline) thể hiện lộ trình di chuyển.
   - Bộ mô phỏng chạy thử (**Dry Run Simulation**) với robot di chuyển theo thời gian thực.
4. **Bảng thanh tra cấu hình chuyên biệt (Step Type Inspector):**
   - Tự động thay đổi giao diện theo Step Type đang chọn (nhập góc quét camera, chọn pha LOAD/TRANSPORT/UNLOAD, nhập ngưỡng khí gas).
5. **Modal Giải Trình Kiến Trúc:**
   - Nút *"Phân Tích STEP TYPE (OTTO vs Quản Gia)"* hiển thị toàn bộ bảng so sánh và chỉ đạo của giảng viên để phục vụ thuyết minh, báo cáo đồ án.

---

## 7. KẾT LUẬN & ĐÁNH GIÁ KỸ THUẬT

Việc tiếp thu tài liệu của OTTO Motors và tái cấu trúc hệ thống theo khái niệm **Step Type** đã mang lại các giá trị vượt trội cho đồ án:
- **Tính học thuật cao:** Chứng minh được khả năng đọc hiểu tài liệu quốc tế chuyên ngành robotics và khả năng thích nghi lý thuyết vào bài toán thực tiễn.
- **Tính mở rộng (Extensibility):** Hệ thống không bị giới hạn trong vài kịch bản cố định, mà người dùng hay lập trình viên có thể mở rộng thêm các Step Type mới trong tương lai (ví dụ: `AIR_PURIFY`, `VOICE_TELEOP`, `CLEAN_SWEEP`) mà không phá vỡ kiến trúc cốt lõi.
- **Chuẩn hóa công nghiệp:** Đưa dự án đồ án sinh viên tiếp cận gần hơn với chuẩn điều phối đội xe (Fleet Orchestration) thực tế của các tập đoàn tự động hóa hàng đầu thế giới.
