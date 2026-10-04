import { WorkflowDefinition, MissionInstance } from './workflowTypes';

export const INITIAL_WORKFLOWS: WorkflowDefinition[] = [
  {
    id: 'wf_mini_villa_patrol',
    name: 'Tuần Tra Toàn Diện Biệt Thự Mini (Demo HSMIBot)',
    nameVI: 'Tuần Tra Toàn Diện Biệt Thự Mini (Demo HSMIBot)',
    nameEN: 'Mini Villa Comprehensive Patrol (HSMIBot Demo)',
    description: 'Quy trình tuần tra 5 trạm thực tế theo mặt bằng Biệt thự mini 3m x 5m + Sân vườn (Cửa chính -> Phòng Khách -> Bếp & Cảm biến Gas -> Phòng Ngủ 1 -> Về Trạm Sạc)',
    descriptionVI: 'Quy trình tuần tra 5 trạm thực tế theo mặt bằng Biệt thự mini 3m x 5m + Sân vườn (Cửa chính -> Phòng Khách -> Bếp & Cảm biến Gas -> Phòng Ngủ 1 -> Về Trạm Sạc)',
    descriptionEN: '5-station real patrol workflow on 3m x 5m Mini Villa + Garden blueprint (Entrance -> Living Room -> Kitchen & Gas Sensor -> Bedroom 1 -> Auto Dock)',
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
        type: 'SECURITY_SCAN',
        name: 'Kiểm tra Cửa Chính & Sân Vườn (Face ID)',
        endpointId: 'ep_garden',
        endpointName: 'Sân Vườn & Cửa Trước (5m x 1m)',
        x: 12.0,
        y: 38.0,
        dwellSeconds: 15,
        speedLimit: 0.8,
        configSummary: '15s • Face ID 180° • Cửa chính',
        securityConfig: {
          scanMode: '180',
          faceRecognition: true,
          logUnknownPerson: true
        }
      },
      {
        id: 'st_mv_2',
        order: 2,
        type: 'SECURITY_SCAN',
        name: 'Quét an ninh 360° Phòng Khách & Kệ TV',
        endpointId: 'ep_living',
        endpointName: 'Phòng Khách & Bàn Trà (3m x 3m)',
        x: 33.0,
        y: 38.0,
        dwellSeconds: 20,
        speedLimit: 0.8,
        configSummary: '20s • Quét 360° • Bàn trà & TV',
        securityConfig: {
          scanMode: '360',
          faceRecognition: true,
          logUnknownPerson: false
        }
      },
      {
        id: 'st_mv_3',
        order: 3,
        type: 'ENVIRONMENT_SENSE',
        name: 'Đo cảm biến nồng độ Gas MQ-2 & Nhiệt độ Bếp',
        endpointId: 'ep_kitchen',
        endpointName: 'Phòng Bếp & Cảm Biến Gas (3m x 2m)',
        x: 83.0,
        y: 38.0,
        dwellSeconds: 25,
        speedLimit: 0.6,
        configSummary: '25s • Gas MQ-2 > 400ppm • Temp > 60°C',
        environmentConfig: {
          sensors: {
            gas: true,
            temperature: true,
            thermalCamera: true
          },
          gasThresholdPpm: 400,
          tempThresholdCelsius: 60
        }
      },
      {
        id: 'st_mv_4',
        order: 4,
        type: 'SECURITY_SCAN',
        name: 'Kiểm tra an ninh cửa Phòng Ngủ 1',
        endpointId: 'ep_bed1',
        endpointName: 'Phòng Ngủ 1 Master (3m x 2m)',
        x: 33.0,
        y: 66.0,
        dwellSeconds: 15,
        speedLimit: 0.7,
        configSummary: '15s • Tuần tra cửa & hành lang',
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
        name: 'Quay về Trạm Sạc nạp pin & chẩn đoán',
        endpointId: 'ep_dock',
        endpointName: 'Trạm Sạc Tự Động (Dock Base)',
        x: 22.0,
        y: 28.0,
        dwellSeconds: 10,
        speedLimit: 0.5,
        configSummary: 'Cập cảng • Nạp pin tự động • ROS2 chẩn đoán'
      }
    ]
  },
  {
    id: 'wf_fire_security',
    name: 'Tuần Tra Toàn Diện & Kiểm Tra Cháy Nổ',
    nameVI: 'Tuần Tra Toàn Diện & Kiểm Tra Cháy Nổ',
    nameEN: 'Comprehensive Patrol & Fire Hazard Sweep',
    description: 'Quy trình tuần tra toàn diện 5 điểm chốt kết hợp nhận diện khuôn mặt và cảm biến nhiệt/khí gas',
    descriptionVI: 'Quy trình tuần tra toàn diện 5 điểm chốt kết hợp nhận diện khuôn mặt và cảm biến nhiệt/khí gas',
    descriptionEN: '5-checkpoint comprehensive patrol combining face recognition and thermal/gas sensor verification',
    type: 'DEFAULT',
    status: 'ACTIVE',
    trigger: 'time',
    schedule: 'Every day, 22:00',
    scheduleVI: 'Hàng ngày, lúc 22:00',
    scheduleEN: 'Daily at 22:00',
    updatedAt: 'Hôm nay lúc 14:30',
    updatedAtVI: 'Hôm nay lúc 14:30',
    updatedAtEN: 'Today at 14:30',
    steps: [
      {
        id: 'st_1',
        order: 1,
        type: 'SECURITY_SCAN',
        name: 'Kiểm tra an ninh cửa chính + Face ID',
        endpointId: 'ep_entrance',
        endpointName: 'Cửa Chính',
        x: 12.0,
        y: 38.0,
        dwellSeconds: 15,
        speedLimit: 0.8,
        configSummary: '15s • FaceNet Scan • Log Unknown',
        securityConfig: {
          scanMode: '180',
          faceRecognition: true,
          logUnknownPerson: true
        }
      },
      {
        id: 'st_2',
        order: 2,
        type: 'SECURITY_SCAN',
        name: 'Quét toàn cảnh phòng khách 360°',
        endpointId: 'ep_living',
        endpointName: 'Phòng Khách',
        x: 33.0,
        y: 38.0,
        dwellSeconds: 20,
        speedLimit: 0.8,
        configSummary: '20s • Panoramic 360° • Optical sweep',
        securityConfig: {
          scanMode: '360',
          faceRecognition: true,
          logUnknownPerson: false
        }
      },
      {
        id: 'st_3',
        order: 3,
        type: 'ENVIRONMENT_SENSE',
        name: 'Đo cảm biến nồng độ khí gas và nhiệt độ bếp',
        endpointId: 'ep_kitchen',
        endpointName: 'Khu Bếp',
        x: 83.0,
        y: 38.0,
        dwellSeconds: 30,
        speedLimit: 0.6,
        configSummary: '30s • Gas > 400ppm • Temp > 60°C',
        environmentConfig: {
          sensors: {
            gas: true,
            temperature: true,
            thermalCamera: true
          },
          gasThresholdPpm: 400,
          tempThresholdCelsius: 60
        }
      },
      {
        id: 'st_4',
        order: 4,
        type: 'CONDITIONAL_BRANCH',
        name: 'Đánh giá nguy cơ cháy nổ',
        endpointId: 'ep_kitchen',
        endpointName: 'Khu Bếp',
        x: 83.0,
        y: 38.0,
        dwellSeconds: 5,
        speedLimit: 0.5,
        configSummary: 'IF Gas > 400ppm OR Temp > 60°C',
        conditionalConfig: {
          ifCondition: 'Gas > 400 ppm',
          secondCondition: 'Temperature > 60°C',
          thenAction: 'Trigger Fire Alert & SOS Siren',
          elseAction: 'Continue Workflow'
        }
      },
      {
        id: 'st_5',
        order: 5,
        type: 'DOCK_CHARGE',
        name: 'Trở về trạm sạc tự động & chẩn đoán ROS2',
        endpointId: 'ep_dock',
        endpointName: 'Charging Station',
        x: 22.0,
        y: 28.0,
        dwellSeconds: 60,
        speedLimit: 0.5,
        configSummary: 'Auto-Dock • Target 100% • ROS2 Diagnostics',
        dockConfig: {
          stationEndpoint: 'Trạm Sạc Tự Động',
          autoDock: true,
          batteryThreshold: 20,
          diagnostics: true
        }
      }
    ]
  },
  {
    id: 'wf_away_patrol',
    name: 'Tuần Tra Chu Vi Vắng Nhà',
    nameVI: 'Tuần Tra Chu Vi Vắng Nhà',
    nameEN: 'Away Mode Perimeter Patrol',
    description: 'Chế độ phòng vệ khi gia chủ vắng nhà, tăng cường giám sát cửa sổ ban công và phòng ngủ Master',
    descriptionVI: 'Chế độ phòng vệ khi gia chủ vắng nhà, tăng cường giám sát cửa sổ ban công và phòng ngủ Master',
    descriptionEN: 'Perimeter defense when homeowner is away, monitoring balcony windows and master bedroom',
    type: 'DEFAULT',
    status: 'INACTIVE',
    trigger: 'away_mode',
    schedule: 'When Away Mode is enabled',
    scheduleVI: 'Khi bật Chế độ vắng nhà',
    scheduleEN: 'When Away Mode is enabled',
    updatedAt: 'Hôm qua lúc 19:15',
    updatedAtVI: 'Hôm qua lúc 19:15',
    updatedAtEN: 'Yesterday at 19:15',
    steps: [
      {
        id: 'st_away_1',
        order: 1,
        type: 'SECURITY_SCAN',
        name: 'Kiểm tra khóa cửa ban công',
        endpointId: 'ep_balcony',
        endpointName: 'Ban Công Ngoài',
        x: 12.0,
        y: 38.0,
        dwellSeconds: 20,
        speedLimit: 0.7,
        configSummary: '20s • IR Lock Inspection',
        securityConfig: {
          scanMode: '180',
          faceRecognition: false,
          logUnknownPerson: true
        }
      },
      {
        id: 'st_away_2',
        order: 2,
        type: 'SECURITY_SCAN',
        name: 'Quét phòng ngủ Master 270°',
        endpointId: 'ep_master',
        endpointName: 'Phòng Ngủ Master',
        x: 33.0,
        y: 66.0,
        dwellSeconds: 20,
        speedLimit: 0.7,
        configSummary: '20s • Window & Motion verification',
        securityConfig: {
          scanMode: '270',
          faceRecognition: true,
          logUnknownPerson: true
        }
      },
      {
        id: 'st_away_3',
        order: 3,
        type: 'DOCK_CHARGE',
        name: 'Trở về trạm chờ lệnh',
        endpointId: 'ep_dock',
        endpointName: 'Charging Station',
        x: 22.0,
        y: 28.0,
        dwellSeconds: 60,
        speedLimit: 0.5,
        configSummary: 'Auto-Dock • Sentry Standby',
        dockConfig: {
          stationEndpoint: 'Trạm Sạc Tự Động',
          autoDock: true,
          batteryThreshold: 20,
          diagnostics: false
        }
      }
    ]
  },
  {
    id: 'wf_service_delivery',
    name: 'Phục Vụ: Giao Nước & Hộp Thuốc Cho Gia Chủ',
    nameVI: 'Phục Vụ: Giao Nước & Hộp Thuốc Cho Gia Chủ',
    nameEN: 'Room Service: Water Tray & Medicine Delivery',
    description: 'Điều phối robot vận chuyển khay nước ấm và thuốc từ bếp đến phòng khách phục vụ gia chủ',
    descriptionVI: 'Điều phối robot vận chuyển khay nước ấm và thuốc từ bếp đến phòng khách phục vụ gia chủ',
    descriptionEN: 'Robot transport of warm water tray and medicine from kitchen to living room',
    type: 'DEFAULT',
    status: 'ACTIVE',
    trigger: 'manual',
    schedule: 'On-demand Mobile Dispatch',
    scheduleVI: 'Theo yêu cầu điều phối',
    scheduleEN: 'On-demand Mobile Dispatch',
    updatedAt: '2 ngày trước',
    updatedAtVI: '2 ngày trước',
    updatedAtEN: '2 days ago',
    steps: [
      {
        id: 'st_srv_1',
        order: 1,
        type: 'NAVIGATE',
        name: 'Di chuyển đến bàn bếp lấy đồ',
        endpointId: 'ep_kitchen',
        endpointName: 'Khu Bếp',
        x: 83.0,
        y: 38.0,
        dwellSeconds: 10,
        speedLimit: 0.7,
        configSummary: 'Speed 0.7m/s • Dynamic Reroute',
        navigateConfig: {
          maxSpeed: 0.7,
          obstacleStrategy: 'dynamic_reroute',
          headingTolerance: '±5°'
        }
      },
      {
        id: 'st_srv_2',
        order: 2,
        type: 'SERVICE_DELIVER',
        name: 'Nhận khay nước & thuốc men (LOAD)',
        endpointId: 'ep_kitchen',
        endpointName: 'Khu Bếp',
        x: 83.0,
        y: 38.0,
        dwellSeconds: 25,
        speedLimit: 0.4,
        configSummary: 'Phase: LOAD • Water Tray • Stabilization',
        serviceConfig: {
          phase: 'LOAD',
          cargoItem: 'water_tray',
          stabilization: true
        }
      },
      {
        id: 'st_srv_3',
        order: 3,
        type: 'SERVICE_DELIVER',
        name: 'Vận chuyển đến phòng khách (TRANSPORT)',
        endpointId: 'ep_living',
        endpointName: 'Phòng Khách',
        x: 33.0,
        y: 38.0,
        dwellSeconds: 10,
        speedLimit: 0.5,
        configSummary: 'Phase: TRANSPORT • Anti-spill max 0.5m/s',
        serviceConfig: {
          phase: 'TRANSPORT',
          cargoItem: 'water_tray',
          stabilization: true
        }
      },
      {
        id: 'st_srv_4',
        order: 4,
        type: 'INTERACT_ALERT',
        name: 'Mời gia chủ nhận đồ (UNLOAD)',
        endpointId: 'ep_living',
        endpointName: 'Phòng Khách',
        x: 33.0,
        y: 38.0,
        dwellSeconds: 30,
        speedLimit: 0.4,
        configSummary: 'Voice greeting • Volume 80dB',
        interactConfig: {
          mode: 'greeting',
          speechMessage: 'Kính mời gia chủ dùng nước và uống thuốc đúng giờ ạ!',
          volumeDb: 80
        }
      },
      {
        id: 'st_srv_5',
        order: 5,
        type: 'DOCK_CHARGE',
        name: 'Hoàn tất phục vụ, về trạm sạc',
        endpointId: 'ep_dock',
        endpointName: 'Charging Station',
        x: 22.0,
        y: 28.0,
        dwellSeconds: 60,
        speedLimit: 0.5,
        configSummary: 'Auto-Dock • Ready Standby',
        dockConfig: {
          stationEndpoint: 'Trạm Sạc Tự Động',
          autoDock: true,
          batteryThreshold: 20,
          diagnostics: true
        }
      }
    ]
  },
  {
    id: 'wf_night_security',
    name: 'Tuần Tra Ban Đêm Sentry',
    nameVI: 'Tuần Tra Ban Đêm Sentry',
    nameEN: 'Night Watch Sentry Patrol',
    description: 'Kịch bản an ninh ca đêm tĩnh lặng, di chuyển chậm giảm tiếng ồn, quét phòng khách và ban công',
    descriptionVI: 'Kịch bản an ninh ca đêm tĩnh lặng, di chuyển chậm giảm tiếng ồn, quét phòng khách và ban công',
    descriptionEN: 'Silent night security patrol with reduced noise, scanning living room and balcony latch',
    type: 'DEFAULT',
    status: 'ACTIVE',
    trigger: 'time',
    schedule: '01:00 AM Daily',
    scheduleVI: '01:00 hàng ngày',
    scheduleEN: '01:00 AM Daily',
    updatedAt: '3 giờ trước',
    updatedAtVI: '3 giờ trước',
    updatedAtEN: '3 hours ago',
    steps: [
      {
        id: 'st_np_1',
        order: 1,
        type: 'SECURITY_SCAN',
        name: 'Tuần tra tĩnh lặng phòng khách 360°',
        endpointId: 'ep_living',
        endpointName: 'Phòng Khách',
        x: 32,
        y: 32,
        dwellSeconds: 20,
        speedLimit: 0.4,
        configSummary: '20s • Silent IR Sweep',
        securityConfig: {
          scanMode: '360',
          faceRecognition: true,
          logUnknownPerson: true
        }
      },
      {
        id: 'st_np_2',
        order: 2,
        type: 'SECURITY_SCAN',
        name: 'Kiểm tra chốt an toàn ban công ngoài',
        endpointId: 'ep_balcony',
        endpointName: 'Ban Công Ngoài',
        x: 14,
        y: 44,
        dwellSeconds: 15,
        speedLimit: 0.5,
        configSummary: '15s • Latch IR Vision',
        securityConfig: {
          scanMode: '180',
          faceRecognition: false,
          logUnknownPerson: true
        }
      },
      {
        id: 'st_np_3',
        order: 3,
        type: 'ENVIRONMENT_SENSE',
        name: 'Đo cảm biến rò rỉ khí gas ca đêm',
        endpointId: 'ep_kitchen',
        endpointName: 'Khu Bếp',
        x: 83.0,
        y: 38.0,
        dwellSeconds: 20,
        speedLimit: 0.5,
        configSummary: '20s • Gas < 150ppm Nominal',
        environmentConfig: {
          sensors: { gas: true, temperature: true, thermalCamera: false },
          gasThresholdPpm: 350,
          tempThresholdCelsius: 55
        }
      },
      {
        id: 'st_np_4',
        order: 4,
        type: 'DOCK_CHARGE',
        name: 'Trở về dock sạc chế độ sạc ban đêm',
        endpointId: 'ep_dock',
        endpointName: 'Charging Station',
        x: 22.0,
        y: 28.0,
        dwellSeconds: 60,
        speedLimit: 0.4,
        configSummary: 'Night Charge • LED Dimmed',
        dockConfig: {
          stationEndpoint: 'Trạm Sạc Tự Động',
          autoDock: true,
          batteryThreshold: 30,
          diagnostics: true
        }
      }
    ]
  },
  {
    id: 'wf_bedtime_check',
    name: 'Kiểm Tra Trước Khi Đi Ngủ',
    nameVI: 'Kiểm Tra Trước Khi Đi Ngủ',
    nameEN: 'Bedtime Safety Check',
    description: 'Quy trình kiểm tra nhanh trước giấc ngủ: van bếp gas, khóa cửa chính và sạc pin sẵn sàng',
    descriptionVI: 'Quy trình kiểm tra nhanh trước giấc ngủ: van bếp gas, khóa cửa chính và sạc pin sẵn sàng',
    descriptionEN: 'Quick pre-sleep verification of kitchen gas valve, front door lock, and overnight charging',
    type: 'CUSTOM',
    status: 'ACTIVE',
    trigger: 'manual',
    schedule: 'Manual / On-demand',
    scheduleVI: 'Thủ công / Theo yêu cầu',
    scheduleEN: 'Manual / On-demand',
    updatedAt: 'Hôm nay lúc 21:00',
    updatedAtVI: 'Hôm nay lúc 21:00',
    updatedAtEN: 'Today at 21:00',
    steps: [
      {
        id: 'st_btc_1',
        order: 1,
        type: 'ENVIRONMENT_SENSE',
        name: 'Kiểm tra bếp đã tắt lửa và không rò gas',
        endpointId: 'ep_kitchen',
        endpointName: 'Khu Bếp',
        x: 83.0,
        y: 38.0,
        dwellSeconds: 25,
        speedLimit: 0.6,
        configSummary: '25s • Gas MQ-2 & Thermal check',
        environmentConfig: {
          sensors: { gas: true, temperature: true, thermalCamera: true },
          gasThresholdPpm: 300,
          tempThresholdCelsius: 50
        }
      },
      {
        id: 'st_btc_2',
        order: 2,
        type: 'SECURITY_SCAN',
        name: 'Xác nhận then chốt cửa chính đã khóa',
        endpointId: 'ep_entrance',
        endpointName: 'Cửa Chính',
        x: 12.0,
        y: 38.0,
        dwellSeconds: 15,
        speedLimit: 0.6,
        configSummary: '15s • Smart Lock Optical Verify',
        securityConfig: {
          scanMode: '180',
          faceRecognition: false,
          logUnknownPerson: true
        }
      },
      {
        id: 'st_btc_3',
        order: 3,
        type: 'DOCK_CHARGE',
        name: 'Cắm sạc qua đêm',
        endpointId: 'ep_dock',
        endpointName: 'Charging Station',
        x: 22.0,
        y: 28.0,
        dwellSeconds: 60,
        speedLimit: 0.5,
        configSummary: 'Auto-Dock • Overnight trickle',
        dockConfig: {
          stationEndpoint: 'Trạm Sạc Tự Động',
          autoDock: true,
          batteryThreshold: 20,
          diagnostics: false
        }
      }
    ]
  },
  {
    id: 'wf_kitchen_check',
    name: 'Kiểm Tra An Toàn Bếp & Khói Chiều',
    nameVI: 'Kiểm Tra An Toàn Bếp & Khói Chiều',
    nameEN: 'Afternoon Kitchen & Smoke Safety Check',
    description: 'Quy trình kiểm tra nhiệt độ bếp gas FLIR và nồng độ khí hóa lỏng MQ-2 vào buổi chiều',
    descriptionVI: 'Quy trình kiểm tra nhiệt độ bếp gas FLIR và nồng độ khí hóa lỏng MQ-2 vào buổi chiều',
    descriptionEN: 'Afternoon inspection of kitchen FLIR temperature and MQ-2 gas concentration',
    type: 'CUSTOM',
    status: 'ACTIVE',
    trigger: 'time',
    schedule: '03:30 PM (Sat, Sun)',
    scheduleVI: '15:30 (Thứ Bảy, Chủ Nhật)',
    scheduleEN: '03:30 PM (Sat, Sun)',
    updatedAt: 'Hôm qua lúc 15:30',
    updatedAtVI: 'Hôm qua lúc 15:30',
    updatedAtEN: 'Yesterday at 15:30',
    steps: [
      {
        id: 'st_kc_1',
        order: 1,
        type: 'ENVIRONMENT_SENSE',
        name: 'Đo nồng độ khí gas MQ-2 & nhiệt độ FLIR',
        endpointId: 'ep_kitchen',
        endpointName: 'Khu Bếp',
        x: 83.0,
        y: 38.0,
        dwellSeconds: 45,
        speedLimit: 0.5,
        configSummary: '45s • MQ-2 Gas & FLIR Thermal scan',
        environmentConfig: {
          sensors: { gas: true, temperature: true, thermalCamera: true },
          gasThresholdPpm: 350,
          tempThresholdCelsius: 55
        }
      },
      {
        id: 'st_kc_2',
        order: 2,
        type: 'SECURITY_SCAN',
        name: 'Kiểm tra máy lọc không khí và thông gió',
        endpointId: 'ep_living',
        endpointName: 'Phòng Khách',
        x: 33.0,
        y: 38.0,
        dwellSeconds: 20,
        speedLimit: 0.6,
        configSummary: '20s • Air Quality & Dust verify',
        securityConfig: {
          scanMode: '180',
          faceRecognition: false,
          logUnknownPerson: false
        }
      },
      {
        id: 'st_kc_3',
        order: 3,
        type: 'DOCK_CHARGE',
        name: 'Về trạm sạc tự động',
        endpointId: 'ep_dock',
        endpointName: 'Charging Station',
        x: 22.0,
        y: 28.0,
        dwellSeconds: 60,
        speedLimit: 0.5,
        configSummary: 'Auto-Dock • Routine return',
        dockConfig: {
          stationEndpoint: 'Trạm Sạc Tự Động',
          autoDock: true,
          batteryThreshold: 20,
          diagnostics: true
        }
      }
    ]
  },
  {
    id: 'wf_nursery_monitor',
    name: 'Canh Gác Phòng Trẻ Em & Cũi',
    nameVI: 'Canh Gác Phòng Trẻ Em & Cũi',
    nameEN: 'Nursery & Crib Quiet Monitor',
    description: 'Chế độ giám sát tĩnh lặng phòng ngủ trẻ em, phát hiện âm thanh tiếng khóc và kiểm tra nhiệt độ phòng',
    descriptionVI: 'Chế độ giám sát tĩnh lặng phòng ngủ trẻ em, phát hiện âm thanh tiếng khóc và kiểm tra nhiệt độ phòng',
    descriptionEN: 'Quiet nursery monitoring with infant cry audio detection and room temperature sampling',
    type: 'CUSTOM',
    status: 'ACTIVE',
    trigger: 'time',
    schedule: '10:30 PM Daily',
    scheduleVI: '22:30 hàng ngày',
    scheduleEN: '10:30 PM Daily',
    updatedAt: '2 ngày trước',
    updatedAtVI: '2 ngày trước',
    updatedAtEN: '2 days ago',
    steps: [
      {
        id: 'st_nm_1',
        order: 1,
        type: 'SECURITY_SCAN',
        name: 'Chế độ yên lặng & kiểm tra cũi trẻ em',
        endpointId: 'ep_master',
        endpointName: 'Phòng Trẻ Em',
        x: 61.0,
        y: 66.0,
        dwellSeconds: 30,
        speedLimit: 0.3,
        configSummary: '30s • Stealth Mode • Baby Cry Audio Filter',
        securityConfig: {
          scanMode: '180',
          faceRecognition: false,
          logUnknownPerson: false
        }
      },
      {
        id: 'st_nm_2',
        order: 2,
        type: 'ENVIRONMENT_SENSE',
        name: 'Đo nhiệt độ và độ ẩm phòng trẻ em',
        endpointId: 'ep_master',
        endpointName: 'Phòng Trẻ Em',
        x: 61.0,
        y: 66.0,
        dwellSeconds: 20,
        speedLimit: 0.3,
        configSummary: '20s • Ambient Temp: 24-26°C optimal',
        environmentConfig: {
          sensors: { gas: false, temperature: true, thermalCamera: false },
          gasThresholdPpm: 200,
          tempThresholdCelsius: 28
        }
      },
      {
        id: 'st_nm_3',
        order: 3,
        type: 'DOCK_CHARGE',
        name: 'Về dock sạc không tiếng động',
        endpointId: 'ep_dock',
        endpointName: 'Charging Station',
        x: 22.0,
        y: 28.0,
        dwellSeconds: 60,
        speedLimit: 0.3,
        configSummary: 'Silent Auto-Dock • Dimmed LEDs',
        dockConfig: {
          stationEndpoint: 'Trạm Sạc Tự Động',
          autoDock: true,
          batteryThreshold: 30,
          diagnostics: false
        }
      }
    ]
  }
];

export const INITIAL_ACTIVE_MISSION: MissionInstance = {
  id: 'MISSION #1024',
  workflowId: 'wf_fire_security',
  workflowName: 'Tuần Tra Toàn Diện & Kiểm Tra Cháy Nổ',
  robotId: 'robot_alpha_01',
  robotName: 'HSMIBot Alpha Sentry',
  status: 'RUNNING',
  progress: 60,
  currentStepIndex: 3,
  currentStepType: 'ENVIRONMENT_SENSE',
  currentEndpoint: 'Khu Bếp',
  startedAt: '22:03',
  eta: '22:07',
  stepProgress: [
    {
      order: 1,
      type: 'SECURITY_SCAN',
      name: 'Kiểm tra an ninh cửa chính + Face ID',
      endpoint: 'Cửa Chính',
      status: 'completed',
      timestamp: '22:03:45',
      detail: 'FaceNet: Đã nhận diện gia chủ (Bảo Khang), không có người lạ'
    },
    {
      order: 2,
      type: 'SECURITY_SCAN',
      name: 'Quét toàn cảnh phòng khách 360°',
      endpoint: 'Phòng Khách',
      status: 'completed',
      timestamp: '22:04:30',
      detail: 'Camera 360°: Không phát hiện chuyển động khả nghi'
    },
    {
      order: 3,
      type: 'ENVIRONMENT_SENSE',
      name: 'Đo cảm biến nồng độ khí gas và nhiệt độ bếp',
      endpoint: 'Khu Bếp',
      status: 'running',
      timestamp: '22:05:10',
      detail: 'Đang lấy mẫu: MQ-2 Gas: 85 ppm (An toàn), Nhiệt độ: 31.5°C'
    },
    {
      order: 4,
      type: 'CONDITIONAL_BRANCH',
      name: 'Đánh giá nguy cơ cháy nổ',
      endpoint: 'Khu Bếp',
      status: 'pending',
      detail: 'Chờ kết quả lấy mẫu cảm biến bước 03'
    },
    {
      order: 5,
      type: 'DOCK_CHARGE',
      name: 'Trở về trạm sạc tự động & chẩn đoán ROS2',
      endpoint: 'Charging Station',
      status: 'pending',
      detail: 'Dự kiến sạc pin lúc 22:07'
    }
  ]
};

export const MISSION_HISTORY = [
  {
    id: 'MISSION #1023',
    workflowName: 'Tuần Tra Chu Vi Vắng Nhà',
    workflowNameVI: 'Tuần Tra Chu Vi Vắng Nhà',
    workflowNameEN: 'Away Mode Perimeter Patrol',
    robotName: 'HSMIBot Alpha Sentry',
    trigger: 'Sự kiện Vắng Nhà',
    triggerVI: 'Sự kiện Vắng Nhà',
    triggerEN: 'Away Mode Event',
    status: 'COMPLETED',
    startedAt: '18:30:12',
    duration: '04m 15s',
    durationVI: '04p 15g',
    durationEN: '04m 15s',
    outcome: 'Hoàn thành 3/3 bước, môi trường an toàn',
    outcomeVI: 'Hoàn thành 3/3 bước, môi trường an toàn',
    outcomeEN: 'Completed 3/3 steps, environment secure'
  },
  {
    id: 'MISSION #1022',
    workflowName: 'Phục Vụ: Giao Nước & Hộp Thuốc Cho Gia Chủ',
    workflowNameVI: 'Phục Vụ: Giao Nước & Hộp Thuốc Cho Gia Chủ',
    workflowNameEN: 'Room Service: Water Tray & Medicine Delivery',
    robotName: 'HSMIBot Beta Companion',
    trigger: 'Yêu cầu Thủ công',
    triggerVI: 'Yêu cầu Thủ công',
    triggerEN: 'Manual Request',
    status: 'COMPLETED',
    startedAt: '14:15:00',
    duration: '03m 40s',
    durationVI: '03p 40g',
    durationEN: '03m 40s',
    outcome: 'Đã giao nước và thuốc tại Bàn Phòng Khách',
    outcomeVI: 'Đã giao nước và thuốc tại Bàn Phòng Khách',
    outcomeEN: 'Delivered water tray and medicine to Living Room Table'
  },
  {
    id: 'MISSION #1021',
    workflowName: 'Tuần Tra Toàn Diện & Kiểm Tra Cháy Nổ',
    workflowNameVI: 'Tuần Tra Toàn Diện & Kiểm Tra Cháy Nổ',
    workflowNameEN: 'Comprehensive Patrol & Fire Hazard Sweep',
    robotName: 'HSMIBot Alpha Sentry',
    trigger: 'Cron 08:00',
    triggerVI: 'Lịch 08:00',
    triggerEN: 'Cron 08:00',
    status: 'COMPLETED',
    startedAt: '08:00:05',
    duration: '05m 20s',
    durationVI: '05p 20g',
    durationEN: '05m 20s',
    outcome: 'Bình thường, hoàn thành an toàn',
    outcomeVI: 'Bình thường, hoàn thành an toàn',
    outcomeEN: 'Normal, completed successfully'
  },
  {
    id: 'MISSION #1020',
    workflowName: 'Tuần Tra Toàn Diện & Kiểm Tra Cháy Nổ',
    workflowNameVI: 'Tuần Tra Toàn Diện & Kiểm Tra Cháy Nổ',
    workflowNameEN: 'Comprehensive Patrol & Fire Hazard Sweep',
    robotName: 'HSMIBot Alpha Sentry',
    trigger: 'Cron 22:00',
    triggerVI: 'Lịch 22:00',
    triggerEN: 'Cron 22:00',
    status: 'COMPLETED',
    startedAt: '22:00:00',
    duration: '05m 12s',
    durationVI: '05p 12g',
    durationEN: '05m 12s',
    outcome: 'Bình thường, hoàn thành an toàn',
    outcomeVI: 'Bình thường, hoàn thành an toàn',
    outcomeEN: 'Normal, completed successfully'
  }
];
