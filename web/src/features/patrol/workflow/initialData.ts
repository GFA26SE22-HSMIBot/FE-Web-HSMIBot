import { WorkflowDefinition, MissionInstance } from './workflowTypes';

export const INITIAL_WORKFLOWS: WorkflowDefinition[] = [
  {
    id: 'wf_mini_villa_patrol',
    name: 'Workflow 1: Tuần tra Tổng Thể Biệt Thự Mini (Sân Vườn -> Phòng Khách -> Phòng Ngủ 1)',
    nameVI: 'Workflow 1: Tuần tra Tổng Thể Biệt Thự Mini (Sân Vườn -> Phòng Khách -> Phòng Ngủ 1)',
    nameEN: 'Workflow 1: Mini Villa Comprehensive Patrol (Garden -> Living Room -> Bedroom 1)',
    description: 'Tuần tra an ninh tự động 5 bước: Sân vườn, Cửa chính, Phòng khách & Phòng ngủ 1 theo mặt bằng thực tế 5m x 6m',
    descriptionVI: 'Tuần tra an ninh tự động 5 bước: Sân vườn, Cửa chính, Phòng khách & Phòng ngủ 1 theo mặt bằng thực tế 5m x 6m',
    descriptionEN: 'Autonomous 5-step security patrol: Garden, Entrance, Living Room & Bedroom 1 on 5m x 6m mini villa floorplan',
    type: 'DEFAULT',
    status: 'ACTIVE',
    trigger: 'time',
    schedule: 'Hàng ngày, lúc 20:00',
    scheduleVI: 'Hàng ngày, lúc 20:00',
    scheduleEN: 'Daily at 20:00',
    updatedAt: 'Hôm nay lúc 14:00',
    updatedAtVI: 'Hôm nay lúc 14:00',
    updatedAtEN: 'Today at 14:00',
    steps: [
      {
        id: 'st_mv_1',
        order: 1,
        type: 'NAVIGATE',
        name: '1. Di chuyển ra Sân Vườn & Cửa Trước',
        endpointId: 'ep_garden',
        endpointName: 'Sân Vườn & Cửa Trước (5.00m x 1.00m)',
        x: 2.50,
        y: 0.60,
        dwellSeconds: 5,
        speedLimit: 0.8,
        configSummary: 'Điều hướng né vật cản đến: Sân Vườn & Cửa Trước'
      },
      {
        id: 'st_mv_2',
        order: 2,
        type: 'SECURITY_SCAN',
        name: '2. Quét Face ID nhận diện gia chủ tại Cửa Chính',
        endpointId: 'ep_entrance',
        endpointName: 'Cửa Chính Vào Nhà (Phòng Khách)',
        x: 2.30,
        y: 1.30,
        dwellSeconds: 15,
        speedLimit: 0,
        configSummary: '15s • Face ID 180° • Kiểm tra người lạ & chốt cửa',
        securityConfig: {
          scanMode: '180',
          faceRecognition: true,
          logUnknownPerson: true
        }
      },
      {
        id: 'st_mv_3',
        order: 3,
        type: 'NAVIGATE',
        name: '3. Tuần tra trung tâm Phòng Khách & Bàn Trà',
        endpointId: 'ep_living',
        endpointName: 'Phòng Khách & Bàn Trà (3.00m x 2.50m)',
        x: 1.90,
        y: 2.20,
        dwellSeconds: 20,
        speedLimit: 0.8,
        configSummary: '20s • Quét toàn cảnh 360° • Khu vực sofa & TV',
        securityConfig: {
          scanMode: '360',
          faceRecognition: true,
          logUnknownPerson: false
        }
      },
      {
        id: 'st_mv_4',
        order: 4,
        type: 'SECURITY_SCAN',
        name: '4. Kiểm tra an ninh Cửa Phòng Ngủ 1',
        endpointId: 'ep_bed1',
        endpointName: 'Phòng Ngủ 1 Master (2.00m x 2.50m)',
        x: 3.60,
        y: 3.00,
        dwellSeconds: 15,
        speedLimit: 0.7,
        configSummary: '15s • Tuần tra cửa & hành lang phòng ngủ',
        securityConfig: {
          scanMode: '180',
          faceRecognition: true,
          logUnknownPerson: true
        }
      },
      {
        id: 'st_mv_5',
        order: 5,
        type: 'DOCK_CHARGE',
        name: '5. Quay về Trạm Sạc Tự Động (Dock Base)',
        endpointId: 'ep_dock',
        endpointName: 'Trạm Sạc Tự Động (Dock Base)',
        x: 1.20,
        y: 1.50,
        dwellSeconds: 10,
        speedLimit: 0.5,
        configSummary: 'Cập cảng • Nạp pin tự động • Chẩn đoán ROS 2'
      }
    ]
  },
  {
    id: 'wf_fire_security',
    name: 'Workflow 2: Giám Sát Môi Trường & Báo Cháy (Bếp & Khu Ăn Uống)',
    nameVI: 'Workflow 2: Giám Sát Môi Trường & Báo Cháy (Bếp & Khu Ăn Uống)',
    nameEN: 'Workflow 2: Environmental Monitoring & Gas/Fire Sweep (Kitchen & Dining)',
    description: 'Quy trình kiểm tra an toàn khí gas MQ-2 và nhiệt độ tại khu vực bếp nấu và bàn ăn',
    descriptionVI: 'Quy trình kiểm tra an toàn khí gas MQ-2 và nhiệt độ tại khu vực bếp nấu và bàn ăn',
    descriptionEN: 'Safety inspection for MQ-2 gas leakage and temperature at kitchen stove and dining area',
    type: 'DEFAULT',
    status: 'ACTIVE',
    trigger: 'sensor_event',
    schedule: 'Định kỳ mỗi 2 giờ',
    scheduleVI: 'Định kỳ mỗi 2 giờ',
    scheduleEN: 'Every 2 hours',
    updatedAt: 'Hôm nay lúc 11:30',
    updatedAtVI: 'Hôm nay lúc 11:30',
    updatedAtEN: 'Today at 11:30',
    steps: [
      {
        id: 'st_fs_1',
        order: 1,
        type: 'NAVIGATE',
        name: '1. Di chuyển đến Khu Vực Bếp Nấu',
        endpointId: 'ep_kitchen',
        endpointName: 'Phòng Bếp & Bếp Nấu (3.00m x 2.00m)',
        x: 1.80,
        y: 4.80,
        dwellSeconds: 5,
        speedLimit: 0.7,
        configSummary: 'Điều hướng né thùng carton đến khu vực bếp'
      },
      {
        id: 'st_fs_2',
        order: 2,
        type: 'ENVIRONMENT_SENSE',
        name: '2. Đo nồng độ Khí Gas MQ-2 & Nhiệt độ Bếp',
        endpointId: 'ep_kitchen',
        endpointName: 'Cảm Biến Bếp Nấu',
        x: 1.80,
        y: 4.80,
        dwellSeconds: 20,
        speedLimit: 0,
        configSummary: '20s • Khí Gas MQ-2 < 300ppm • Nhiệt độ < 50°C',
        environmentConfig: {
          sensors: {
            gas: true,
            temperature: true,
            thermalCamera: true
          },
          gasThresholdPpm: 300,
          tempThresholdCelsius: 50
        }
      },
      {
        id: 'st_fs_3',
        order: 3,
        type: 'NAVIGATE',
        name: '3. Kiểm tra An toàn Khu Vực Bàn Ăn',
        endpointId: 'ep_dining',
        endpointName: 'Phòng Ăn & Bàn Ăn (3.00m x 2.00m)',
        x: 2.20,
        y: 3.80,
        dwellSeconds: 10,
        speedLimit: 0.6,
        configSummary: '10s • Kiểm tra vật cản & thiết bị điện cắm sạc'
      },
      {
        id: 'st_fs_4',
        order: 4,
        type: 'DOCK_CHARGE',
        name: '4. Quay về Trạm Sạc Hoàn Tất Giám Sát',
        endpointId: 'ep_dock',
        endpointName: 'Trạm Sạc Tự Động (Dock Base)',
        x: 1.20,
        y: 1.60,
        dwellSeconds: 10,
        speedLimit: 0.5,
        configSummary: 'Cập trạm sạc • Ghi nhận kết quả môi trường an toàn'
      }
    ]
  },
  {
    id: 'wf_guest_welcome',
    name: 'Workflow 3: Đón Tiếp & Dẫn Đường Khách (Sân Vườn -> Phòng Khách)',
    nameVI: 'Workflow 3: Đón Tiếp & Dẫn Đường Khách (Sân Vườn -> Phòng Khách)',
    nameEN: 'Workflow 3: Guest Welcome & Escort (Garden -> Living Room)',
    description: 'Kịch bản tự động khi có khách bấm chuông tại sân vườn: chào hỏi, dẫn đường và phục vụ',
    descriptionVI: 'Kịch bản tự động khi có khách bấm chuông tại sân vườn: chào hỏi, dẫn đường và phục vụ',
    descriptionEN: 'Concierge workflow triggered on doorbell: welcome guests, escort to living room sofa',
    type: 'DEFAULT',
    status: 'ACTIVE',
    trigger: 'sensor_event',
    schedule: 'Kích hoạt khi có chuông',
    scheduleVI: 'Kích hoạt khi có chuông',
    scheduleEN: 'Triggered on doorbell',
    updatedAt: 'Hôm nay',
    updatedAtVI: 'Hôm nay',
    updatedAtEN: 'Today',
    steps: [
      {
        id: 'st_gw_1',
        order: 1,
        type: 'NAVIGATE',
        name: '1. Tiến ra Sân Vườn đón khách',
        endpointId: 'ep_garden',
        endpointName: 'Cổng Sân Vườn (5.00m x 1.00m)',
        x: 2.50,
        y: 0.80,
        dwellSeconds: 5,
        speedLimit: 0.8,
        configSummary: 'Di chuyển ra lối vào sân vườn gặp khách'
      },
      {
        id: 'st_gw_2',
        order: 2,
        type: 'INTERACT_ALERT',
        name: '2. Phát lời chào mừng khách niềm nở',
        endpointId: 'ep_garden',
        endpointName: 'Cổng Sân Vườn',
        x: 2.50,
        y: 0.80,
        dwellSeconds: 8,
        speedLimit: 0,
        configSummary: 'Phát âm thanh: "Chào mừng quý khách đến thăm nhà! Xin mời quý khách vào phòng khách."'
      },
      {
        id: 'st_gw_3',
        order: 3,
        type: 'NAVIGATE',
        name: '3. Dẫn đường khách vào Sofa Phòng Khách',
        endpointId: 'ep_living',
        endpointName: 'Khu Sofa Phòng Khách (3.00m x 3.00m)',
        x: 1.80,
        y: 2.40,
        dwellSeconds: 10,
        speedLimit: 0.6,
        configSummary: 'Di chuyển trước dẫn lối khách vào vị trí sofa'
      },
      {
        id: 'st_gw_4',
        order: 4,
        type: 'SERVICE_DELIVER',
        name: '4. Mở menu điều khiển tiện ích thông minh',
        endpointId: 'ep_living',
        endpointName: 'Màn hình HSMIBot',
        x: 1.80,
        y: 2.40,
        dwellSeconds: 15,
        speedLimit: 0,
        configSummary: 'Hiển thị: Gọi đồ uống, bật điều hòa, chọn nhạc thư giãn'
      }
    ]
  },
  {
    id: 'wf_night_patrol',
    name: 'Workflow 4: Kiểm Tra An Ninh Toàn Bộ Nhà Ban Đêm & Khóa Cửa',
    nameVI: 'Workflow 4: Kiểm Tra An Ninh Toàn Bộ Nhà Ban Đêm & Khóa Cửa',
    nameEN: 'Workflow 4: Night Security Lockup & Perimeter Check',
    description: 'Kiểm tra chốt cửa chính, hành lang các phòng ngủ, rà soát thiết bị điện trước giờ ngủ',
    descriptionVI: 'Kiểm tra chốt cửa chính, hành lang các phòng ngủ, rà soát thiết bị điện trước giờ ngủ',
    descriptionEN: 'Night lockup inspection: entrance deadbolt, bedroom hallway, kitchen electrical check',
    type: 'DEFAULT',
    status: 'ACTIVE',
    trigger: 'time',
    schedule: 'Hàng đêm, lúc 23:00',
    scheduleVI: 'Hàng đêm, lúc 23:00',
    scheduleEN: 'Nightly at 23:00',
    updatedAt: 'Hôm qua',
    updatedAtVI: 'Hôm qua',
    updatedAtEN: 'Yesterday',
    steps: [
      {
        id: 'st_np_1',
        order: 1,
        type: 'NAVIGATE',
        name: '1. Kiểm tra Khóa Cửa Chính & Sân Vườn',
        endpointId: 'ep_entrance',
        endpointName: 'Cửa Chính Vào Nhà',
        x: 2.50,
        y: 1.40,
        dwellSeconds: 10,
        speedLimit: 0.7,
        configSummary: 'Xác nhận trạng thái chốt khóa thông minh cửa chính'
      },
      {
        id: 'st_np_2',
        order: 2,
        type: 'NAVIGATE',
        name: '2. Rà soát Hành Lang Phòng Ngủ 2 & Cửa WC',
        endpointId: 'ep_bed2',
        endpointName: 'Hành Lang Phòng Ngủ 2 (2.00m x 2.00m)',
        x: 3.50,
        y: 4.20,
        dwellSeconds: 12,
        speedLimit: 0.6,
        configSummary: 'Quét hồng ngoại kiểm tra chuyển động hành lang'
      },
      {
        id: 'st_np_3',
        order: 3,
        type: 'ENVIRONMENT_SENSE',
        name: '3. Kiểm tra Tắt Bếp Gas & Thiết Bị Điện',
        endpointId: 'ep_kitchen',
        endpointName: 'Khu Bếp & Thiết Bị Điện',
        x: 1.80,
        y: 4.80,
        dwellSeconds: 15,
        speedLimit: 0.6,
        configSummary: 'Kiểm tra an toàn nồng độ khí gas và nhiệt độ ban đêm'
      },
      {
        id: 'st_np_4',
        order: 4,
        type: 'DOCK_CHARGE',
        name: '4. Về Trạm Sạc Kích Hoạt Chế Độ Canh Gác Đêm',
        endpointId: 'ep_dock',
        endpointName: 'Trạm Sạc Tự Động (Dock Base)',
        x: 1.20,
        y: 1.60,
        dwellSeconds: 60,
        speedLimit: 0.4,
        configSummary: 'Cập dock sạc • Tắt đèn LED • Bật chế độ cảm biến âm thanh đêm'
      }
    ]
  }
];

export const INITIAL_ACTIVE_MISSION: MissionInstance = {
  id: 'MISSION #1024',
  workflowId: 'wf_mini_villa_patrol',
  workflowName: 'Workflow 1: Tuần tra Tổng Thể Biệt Thự Mini',
  robotId: 'robot_alpha_01',
  robotName: 'HSMIBot Alpha Sentry',
  status: 'RUNNING',
  progress: 60,
  currentStepIndex: 2,
  currentStepType: 'SECURITY_SCAN',
  currentEndpoint: 'Phòng Khách',
  startedAt: '20:00',
  eta: '20:05',
  stepProgress: [
    {
      order: 1,
      type: 'NAVIGATE',
      name: 'Di chuyển ra Sân Vườn & Cửa Trước',
      endpoint: 'Sân Vườn',
      status: 'completed',
      timestamp: '20:00:30',
      detail: 'Đã đến sân vườn, tầm nhìn LiDAR quang đãng'
    },
    {
      order: 2,
      type: 'SECURITY_SCAN',
      name: 'Quét Face ID nhận diện gia chủ tại Cửa Chính',
      endpoint: 'Cửa Chính',
      status: 'completed',
      timestamp: '20:01:15',
      detail: 'FaceNet: Nhận diện thành công, không có người lạ'
    },
    {
      order: 3,
      type: 'NAVIGATE',
      name: 'Tuần tra trung tâm Phòng Khách & Bàn Trà',
      endpoint: 'Phòng Khách',
      status: 'running',
      timestamp: '20:02:00',
      detail: 'Đang tuần tra quanh bàn trà và khu vực sofa'
    },
    {
      order: 4,
      type: 'SECURITY_SCAN',
      name: 'Kiểm tra an ninh Cửa Phòng Ngủ 1',
      endpoint: 'Phòng Ngủ 1',
      status: 'pending',
      detail: 'Chờ đến lượt thực hiện'
    },
    {
      order: 5,
      type: 'DOCK_CHARGE',
      name: 'Quay về Trạm Sạc Tự Động',
      endpoint: 'Trạm Sạc',
      status: 'pending',
      detail: 'Dự kiến sạc pin lúc 20:05'
    }
  ]
};

export const MISSION_HISTORY = [
  {
    id: 'MISSION #1023',
    workflowName: 'Workflow 2: Giám Sát Môi Trường & Báo Cháy',
    workflowNameVI: 'Workflow 2: Giám Sát Môi Trường & Báo Cháy',
    workflowNameEN: 'Workflow 2: Environmental Monitoring & Gas/Fire Sweep',
    robotName: 'HSMIBot Alpha Sentry',
    trigger: 'Định kỳ 2 giờ',
    triggerVI: 'Định kỳ 2 giờ',
    triggerEN: 'Every 2 hours',
    status: 'COMPLETED',
    startedAt: '18:00:00',
    duration: '03m 15s',
    durationVI: '03p 15g',
    durationEN: '03m 15s',
    outcome: 'Hoàn thành 4/4 bước, khí Gas 85ppm (An toàn)',
    outcomeVI: 'Hoàn thành 4/4 bước, khí Gas 85ppm (An toàn)',
    outcomeEN: 'Completed 4/4 steps, Gas MQ-2 85ppm (Safe)'
  },
  {
    id: 'MISSION #1022',
    workflowName: 'Workflow 3: Đón Tiếp & Dẫn Đường Khách',
    workflowNameVI: 'Workflow 3: Đón Tiếp & Dẫn Đường Khách',
    workflowNameEN: 'Workflow 3: Guest Welcome & Escort',
    robotName: 'HSMIBot Alpha Sentry',
    trigger: 'Chuông cửa',
    triggerVI: 'Chuông cửa',
    triggerEN: 'Doorbell',
    status: 'COMPLETED',
    startedAt: '15:20:00',
    duration: '02m 45s',
    durationVI: '02p 45g',
    durationEN: '02m 45s',
    outcome: 'Đã đón khách vào sofa phòng khách an toàn',
    outcomeVI: 'Đã đón khách vào sofa phòng khách an toàn',
    outcomeEN: 'Welcomed guest into living room sofa safely'
  },
  {
    id: 'MISSION #1021',
    workflowName: 'Workflow 4: Kiểm Tra An Ninh Toàn Bộ Nhà Ban Đêm',
    workflowNameVI: 'Workflow 4: Kiểm Tra An Ninh Toàn Bộ Nhà Ban Đêm',
    workflowNameEN: 'Workflow 4: Night Security Lockup & Perimeter Check',
    robotName: 'HSMIBot Alpha Sentry',
    trigger: 'Lịch 23:00',
    triggerVI: 'Lịch 23:00',
    triggerEN: 'Schedule 23:00',
    status: 'COMPLETED',
    startedAt: '23:00:00',
    duration: '04m 10s',
    durationVI: '04p 10g',
    durationEN: '04m 10s',
    outcome: 'Cửa chính đã khóa, bếp an toàn, robot đã về dock',
    outcomeVI: 'Cửa chính đã khóa, bếp an toàn, robot đã về dock',
    outcomeEN: 'Entrance locked, kitchen safe, robot docked'
  }
];
