import type { CaptureView } from '../../services/captureApi';

/**
 * Creates an inline SVG data URI representing a camera surveillance HUD frame
 */
function createCameraSvg(title: string, zone: string, timestamp: string, color = '#0284C7'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0f172a" />
        <stop offset="100%" stop-color="#1e293b" />
      </linearGradient>
      <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#334155" stroke-width="0.5" stroke-opacity="0.3" />
      </pattern>
    </defs>
    <rect width="640" height="360" fill="url(#bg)" />
    <rect width="640" height="360" fill="url(#grid)" />
    
    <!-- Target Crosshairs -->
    <circle cx="320" cy="180" r="50" fill="none" stroke="${color}" stroke-width="1.5" stroke-opacity="0.6" stroke-dasharray="6,4" />
    <circle cx="320" cy="180" r="4" fill="${color}" />
    <line x1="240" y1="180" x2="300" y2="180" stroke="${color}" stroke-width="1.5" stroke-opacity="0.7" />
    <line x1="340" y1="180" x2="400" y2="180" stroke="${color}" stroke-width="1.5" stroke-opacity="0.7" />
    <line x1="320" y1="100" x2="320" y2="160" stroke="${color}" stroke-width="1.5" stroke-opacity="0.7" />
    <line x1="320" y1="200" x2="320" y2="260" stroke="${color}" stroke-width="1.5" stroke-opacity="0.7" />
    
    <!-- Camera Frame Corners -->
    <path d="M 20 50 L 20 20 L 50 20" fill="none" stroke="${color}" stroke-width="3" />
    <path d="M 620 50 L 620 20 L 590 20" fill="none" stroke="${color}" stroke-width="3" />
    <path d="M 20 310 L 20 340 L 50 340" fill="none" stroke="${color}" stroke-width="3" />
    <path d="M 620 310 L 620 340 L 590 340" fill="none" stroke="${color}" stroke-width="3" />
    
    <!-- Camera HUD Info -->
    <rect x="25" y="25" width="8" height="8" rx="4" fill="#ef4444">
      <animate attributeName="opacity" values="1;0.2;1" dur="1.5s" repeatCount="indefinite" />
    </rect>
    <text x="40" y="33" fill="#f8fafc" font-family="monospace" font-size="11" font-weight="bold">REC / HSMIBOT-01</text>
    <text x="40" y="48" fill="#94a3b8" font-family="sans-serif" font-size="10">${title} • ${zone}</text>
    
    <!-- Timestamp & Battery bottom overlay -->
    <rect x="20" y="320" width="600" height="24" rx="4" fill="#020617" fill-opacity="0.6" />
    <text x="30" y="336" fill="#38bdf8" font-family="monospace" font-size="11">${timestamp}</text>
    <text x="500" y="336" fill="#10b981" font-family="monospace" font-size="11">BAT: 88% | 1080p</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface MockCaptureItem extends CaptureView {
  previewUrl?: string;
  locationName: string;
}

const NOW = Date.now();
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

export const MOCK_CAPTURES_DATA: MockCaptureItem[] = [
  // 1. Hôm nay (Today) - 5 items
  {
    requestId: '00000000-0000-4000-8000-000000000101',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'USER',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 15 * 60 * 1000).toISOString(),
    updatedAt: new Date(NOW - 14 * 60 * 1000).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 245800,
      sha256: 'a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0'
    },
    media: {
      id: 801,
      fileName: 'capture-00000101.jpg',
      mediaType: 'IMAGE',
      fileSize: 245800,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 14 * 60 * 1000).toISOString()
    },
    locationName: 'Phòng khách (Zone A)',
    previewUrl: createCameraSvg('CHỤP THỦ CÔNG', 'Phòng Khách', '2026-11-10 12:05:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000102',
    houseId: 3,
    robotId: 9,
    mode: 'VIDEO',
    durationSeconds: 10,
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 45 * 60 * 1000).toISOString(),
    updatedAt: new Date(NOW - 43 * 60 * 1000).toISOString(),
    localManifest: {
      mimeType: 'video/mp4',
      sizeBytes: 8450120,
      sha256: 'b2c3d4e5f6a17890123456789abcdef0123456789abcdef0123456789abcdef1',
      durationSeconds: 10.02
    },
    media: {
      id: 802,
      fileName: 'patrol-evidence-00000102.mp4',
      mediaType: 'VIDEO',
      fileSize: 8450120,
      mimeType: 'video/mp4',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 43 * 60 * 1000).toISOString()
    },
    locationName: 'Cửa ra vào chính (Entrance)',
    previewUrl: createCameraSvg('TUẦN TRA AN NINH', 'Cửa Chính', '2026-11-10 11:35:00 UTC', '#f59e0b')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000103',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 2 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 2 * HOUR + 30000).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 198000,
      sha256: 'c3d4e5f6a1b27890123456789abcdef0123456789abcdef0123456789abcdef2'
    },
    media: {
      id: 803,
      fileName: 'capture-00000103.jpg',
      mediaType: 'IMAGE',
      fileSize: 198000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 2 * HOUR).toISOString()
    },
    locationName: 'Khu vực bếp & phòng ăn',
    previewUrl: createCameraSvg('CẢNH BÁO NHIỆT ĐỘ', 'Nhà Bếp', '2026-11-10 10:15:00 UTC', '#ef4444')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000104',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'USER',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 3 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 3 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 215000,
      sha256: 'd4e5f6a1b2c37890123456789abcdef0123456789abcdef0123456789abcdef3'
    },
    media: {
      id: 804,
      fileName: 'capture-00000104.jpg',
      mediaType: 'IMAGE',
      fileSize: 215000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 3 * HOUR).toISOString()
    },
    locationName: 'Hành lang tầng 1',
    previewUrl: createCameraSvg('KIỂM TRA BẢN ĐỒ', 'Hành Lang', '2026-11-10 09:20:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000105',
    houseId: 3,
    robotId: 9,
    mode: 'VIDEO',
    durationSeconds: 5,
    origin: 'USER',
    captureStatus: 'CAPTURING',
    createdAt: new Date(NOW - 5 * 60 * 1000).toISOString(),
    updatedAt: new Date(NOW - 4 * 60 * 1000).toISOString(),
    media: {
      id: 805,
      fileName: 'capture-00000105.mp4',
      mediaType: 'VIDEO',
      fileSize: 0,
      mimeType: 'video/mp4',
      uploadStatus: 'PENDING',
      createdAt: new Date(NOW - 5 * 60 * 1000).toISOString()
    },
    locationName: 'Sân trước biệt thự',
    previewUrl: createCameraSvg('ĐANG QUAY PHIM...', 'Sân Trước', '2026-11-10 12:15:00 UTC', '#a855f7')
  },

  // 2. Hôm qua (Yesterday) - 6 items
  {
    requestId: '00000000-0000-4000-8000-000000000201',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 1 * DAY - 2 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 1 * DAY - 2 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 312000,
      sha256: 'e5f6a1b2c3d47890123456789abcdef0123456789abcdef0123456789abcdef4'
    },
    media: {
      id: 806,
      fileName: 'capture-00000201.jpg',
      mediaType: 'IMAGE',
      fileSize: 312000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 1 * DAY - 2 * HOUR).toISOString()
    },
    locationName: 'Gara xe hơi',
    previewUrl: createCameraSvg('TUẦN ĐÊM ĐỊNH KỲ', 'Gara', '2026-11-09 22:00:00 UTC', '#06b6d4')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000202',
    houseId: 3,
    robotId: 9,
    mode: 'VIDEO',
    durationSeconds: 15,
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 1 * DAY - 5 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 1 * DAY - 5 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'video/mp4',
      sizeBytes: 12400000,
      sha256: 'f6a1b2c3d4e57890123456789abcdef0123456789abcdef0123456789abcdef5',
      durationSeconds: 15.0
    },
    media: {
      id: 807,
      fileName: 'patrol-00000202.mp4',
      mediaType: 'VIDEO',
      fileSize: 12400000,
      mimeType: 'video/mp4',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 1 * DAY - 5 * HOUR).toISOString()
    },
    locationName: 'Ban công phía sau',
    previewUrl: createCameraSvg('PHÁT HIỆN CHUYỂN ĐỘNG', 'Ban Công', '2026-11-09 19:15:00 UTC', '#f59e0b')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000203',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'USER',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 1 * DAY - 8 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 1 * DAY - 8 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 184500,
      sha256: 'a2b3c4d5e6f17890123456789abcdef0123456789abcdef0123456789abcdef6'
    },
    media: {
      id: 808,
      fileName: 'capture-00000203.jpg',
      mediaType: 'IMAGE',
      fileSize: 184500,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 1 * DAY - 8 * HOUR).toISOString()
    },
    locationName: 'Phòng làm việc',
    previewUrl: createCameraSvg('YÊU CẦU NGƯỜI DÙNG', 'Phòng Làm Việc', '2026-11-09 16:30:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000204',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'ROBOT',
    captureStatus: 'FAILED',
    errorCode: 'CAMERA_FRAME_TIMEOUT',
    createdAt: new Date(NOW - 1 * DAY - 10 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 1 * DAY - 10 * HOUR).toISOString(),
    media: {
      id: 809,
      fileName: 'failed-capture-00000204.jpg',
      mediaType: 'IMAGE',
      fileSize: 0,
      mimeType: 'image/jpeg',
      uploadStatus: 'FAILED',
      createdAt: new Date(NOW - 1 * DAY - 10 * HOUR).toISOString()
    },
    locationName: 'Khu vực cầu thang',
    previewUrl: createCameraSvg('LỖI CAMERA FRAME', 'Cầu Thang', '2026-11-09 14:00:00 UTC', '#ef4444')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000205',
    houseId: 3,
    robotId: 9,
    mode: 'VIDEO',
    durationSeconds: 5,
    origin: 'USER',
    captureStatus: 'CANCELED',
    cancellationReason: 'USER_CANCELED',
    createdAt: new Date(NOW - 1 * DAY - 12 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 1 * DAY - 12 * HOUR).toISOString(),
    media: {
      id: 810,
      fileName: 'canceled-00000205.mp4',
      mediaType: 'VIDEO',
      fileSize: 0,
      mimeType: 'video/mp4',
      uploadStatus: 'DELETED',
      createdAt: new Date(NOW - 1 * DAY - 12 * HOUR).toISOString()
    },
    locationName: 'Phòng đọc sách',
    previewUrl: createCameraSvg('ĐÃ HỦY BỞI NGƯỜI DÙNG', 'Phòng Đọc Sách', '2026-11-09 12:00:00 UTC', '#64748b')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000206',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 1 * DAY - 16 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 1 * DAY - 16 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 275000,
      sha256: 'b3c4d5e6f1a27890123456789abcdef0123456789abcdef0123456789abcdef7'
    },
    media: {
      id: 811,
      fileName: 'capture-00000206.jpg',
      mediaType: 'IMAGE',
      fileSize: 275000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 1 * DAY - 16 * HOUR).toISOString()
    },
    locationName: 'Phòng khách (Zone B)',
    previewUrl: createCameraSvg('KIỂM SOÁT ÁNH SÁNG', 'Phòng Khách B', '2026-11-09 08:00:00 UTC')
  },

  // 3. 3-5 ngày trước (3-5 days ago) - 8 items
  {
    requestId: '00000000-0000-4000-8000-000000000301',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 3 * DAY).toISOString(),
    updatedAt: new Date(NOW - 3 * DAY).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 231000,
      sha256: 'c4d5e6f1a2b37890123456789abcdef0123456789abcdef0123456789abcdef8'
    },
    media: {
      id: 812,
      fileName: 'capture-00000301.jpg',
      mediaType: 'IMAGE',
      fileSize: 231000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 3 * DAY).toISOString()
    },
    locationName: 'Hành lang tầng 2',
    previewUrl: createCameraSvg('TUẦN TRA TỰ ĐỘNG', 'Tầng 2', '2026-11-07 15:30:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000302',
    houseId: 3,
    robotId: 9,
    mode: 'VIDEO',
    durationSeconds: 8,
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 3 * DAY - 4 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 3 * DAY - 4 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'video/mp4',
      sizeBytes: 6700000,
      sha256: 'd5e6f1a2b3c47890123456789abcdef0123456789abcdef0123456789abcdef9',
      durationSeconds: 8.01
    },
    media: {
      id: 813,
      fileName: 'video-00000302.mp4',
      mediaType: 'VIDEO',
      fileSize: 6700000,
      mimeType: 'video/mp4',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 3 * DAY - 4 * HOUR).toISOString()
    },
    locationName: 'Cửa ra ban công tầng 2',
    previewUrl: createCameraSvg('QUAN SÁT CỬA SỔ', 'Ban Công T2', '2026-11-07 11:30:00 UTC', '#0284c7')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000303',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'USER',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 4 * DAY).toISOString(),
    updatedAt: new Date(NOW - 4 * DAY).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 289000,
      sha256: 'e6f1a2b3c4d57890123456789abcdef0123456789abcdef0123456789abcdefa'
    },
    media: {
      id: 814,
      fileName: 'capture-00000303.jpg',
      mediaType: 'IMAGE',
      fileSize: 289000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 4 * DAY).toISOString()
    },
    locationName: 'Sân thượng & Giếng trời',
    previewUrl: createCameraSvg('CHỤP ĐỊNH KỲ', 'Sân Thượng', '2026-11-06 14:00:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000304',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 4 * DAY - 6 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 4 * DAY - 6 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 175000,
      sha256: 'f1a2b3c4d5e67890123456789abcdef0123456789abcdef0123456789abcdefb'
    },
    media: {
      id: 815,
      fileName: 'capture-00000304.jpg',
      mediaType: 'IMAGE',
      fileSize: 175000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 4 * DAY - 6 * HOUR).toISOString()
    },
    locationName: 'Phòng ngủ Master',
    previewUrl: createCameraSvg('TUẦN TRA AWAY MODE', 'Phòng Ngủ Master', '2026-11-06 08:00:00 UTC', '#10b981')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000305',
    houseId: 3,
    robotId: 9,
    mode: 'VIDEO',
    durationSeconds: 12,
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 5 * DAY).toISOString(),
    updatedAt: new Date(NOW - 5 * DAY).toISOString(),
    localManifest: {
      mimeType: 'video/mp4',
      sizeBytes: 9800000,
      sha256: '1a2b3c4d5e6f7890123456789abcdef0123456789abcdef0123456789abcdefc',
      durationSeconds: 12.0
    },
    media: {
      id: 816,
      fileName: 'video-00000305.mp4',
      mediaType: 'VIDEO',
      fileSize: 9800000,
      mimeType: 'video/mp4',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 5 * DAY).toISOString()
    },
    locationName: 'Hành lang phía Đông',
    previewUrl: createCameraSvg('KIỂM TRA CẢM BIẾN', 'Hành Lang Đông', '2026-11-05 16:20:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000306',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'USER',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 5 * DAY - 3 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 5 * DAY - 3 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 205000,
      sha256: '2b3c4d5e6f1a7890123456789abcdef0123456789abcdef0123456789abcdefd'
    },
    media: {
      id: 817,
      fileName: 'capture-00000306.jpg',
      mediaType: 'IMAGE',
      fileSize: 205000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 5 * DAY - 3 * HOUR).toISOString()
    },
    locationName: 'Trạm sạc Robot Dock',
    previewUrl: createCameraSvg('ROBOT VỀ DOCK SẠC', 'Trạm Sạc', '2026-11-05 13:20:00 UTC', '#10b981')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000307',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 5 * DAY - 7 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 5 * DAY - 7 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 195000,
      sha256: '3c4d5e6f1a2b7890123456789abcdef0123456789abcdef0123456789abcdefe'
    },
    media: {
      id: 818,
      fileName: 'capture-00000307.jpg',
      mediaType: 'IMAGE',
      fileSize: 195000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 5 * DAY - 7 * HOUR).toISOString()
    },
    locationName: 'Phòng gym / thể thao',
    previewUrl: createCameraSvg('TUẦN TRA ĐỊNH KỲ', 'Phòng Gym', '2026-11-05 09:20:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000308',
    houseId: 3,
    robotId: 9,
    mode: 'VIDEO',
    durationSeconds: 6,
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 5 * DAY - 10 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 5 * DAY - 10 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'video/mp4',
      sizeBytes: 5200000,
      sha256: '4d5e6f1a2b3c7890123456789abcdef0123456789abcdef0123456789abcdeff',
      durationSeconds: 6.0
    },
    media: {
      id: 819,
      fileName: 'video-00000308.mp4',
      mediaType: 'VIDEO',
      fileSize: 5200000,
      mimeType: 'video/mp4',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 5 * DAY - 10 * HOUR).toISOString()
    },
    locationName: 'Cửa sau vườn',
    previewUrl: createCameraSvg('KIỂM TRA CỬA SAU', 'Cửa Sau Vườn', '2026-11-05 06:20:00 UTC')
  },

  // 4. 1-2 tuần trước (1-2 weeks ago) - 9 items
  {
    requestId: '00000000-0000-4000-8000-000000000401',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'USER',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 8 * DAY).toISOString(),
    updatedAt: new Date(NOW - 8 * DAY).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 250000,
      sha256: '5e6f1a2b3c4d7890123456789abcdef0123456789abcdef0123456789abcdef0'
    },
    media: {
      id: 820,
      fileName: 'capture-00000401.jpg',
      mediaType: 'IMAGE',
      fileSize: 250000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 8 * DAY).toISOString()
    },
    locationName: 'Khu vực hồ cá koi',
    previewUrl: createCameraSvg('HỒ CÁ SÂN VƯỜN', 'Hồ Cá Koi', '2026-11-02 15:00:00 UTC', '#06b6d4')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000402',
    houseId: 3,
    robotId: 9,
    mode: 'VIDEO',
    durationSeconds: 10,
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 9 * DAY).toISOString(),
    updatedAt: new Date(NOW - 9 * DAY).toISOString(),
    localManifest: {
      mimeType: 'video/mp4',
      sizeBytes: 8100000,
      sha256: '6f1a2b3c4d5e7890123456789abcdef0123456789abcdef0123456789abcdef1',
      durationSeconds: 10.0
    },
    media: {
      id: 821,
      fileName: 'video-00000402.mp4',
      mediaType: 'VIDEO',
      fileSize: 8100000,
      mimeType: 'video/mp4',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 9 * DAY).toISOString()
    },
    locationName: 'Lối vào gara phụ',
    previewUrl: createCameraSvg('TUẦN TRA LỐI PHỤ', 'Lối Gara', '2026-11-01 10:00:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000403',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 10 * DAY).toISOString(),
    updatedAt: new Date(NOW - 10 * DAY).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 210000,
      sha256: '7a1b2c3d4e5f7890123456789abcdef0123456789abcdef0123456789abcdef2'
    },
    media: {
      id: 822,
      fileName: 'capture-00000403.jpg',
      mediaType: 'IMAGE',
      fileSize: 210000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 10 * DAY).toISOString()
    },
    locationName: 'Khu vực giặt phơi',
    previewUrl: createCameraSvg('KIỂM TRA KHU GIẶT', 'Giặt Phơi', '2026-10-31 16:40:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000404',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'USER',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 11 * DAY).toISOString(),
    updatedAt: new Date(NOW - 11 * DAY).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 230000,
      sha256: '8b2c3d4e5f6a7890123456789abcdef0123456789abcdef0123456789abcdef3'
    },
    media: {
      id: 823,
      fileName: 'capture-00000404.jpg',
      mediaType: 'IMAGE',
      fileSize: 230000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 11 * DAY).toISOString()
    },
    locationName: 'Phòng kho tầng hầm',
    previewUrl: createCameraSvg('KIỂM TRA HẦM', 'Phòng Kho', '2026-10-30 11:20:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000405',
    houseId: 3,
    robotId: 9,
    mode: 'VIDEO',
    durationSeconds: 15,
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 12 * DAY).toISOString(),
    updatedAt: new Date(NOW - 12 * DAY).toISOString(),
    localManifest: {
      mimeType: 'video/mp4',
      sizeBytes: 11200000,
      sha256: '9c3d4e5f6a1b7890123456789abcdef0123456789abcdef0123456789abcdef4',
      durationSeconds: 15.01
    },
    media: {
      id: 824,
      fileName: 'video-00000405.mp4',
      mediaType: 'VIDEO',
      fileSize: 11200000,
      mimeType: 'video/mp4',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 12 * DAY).toISOString()
    },
    locationName: 'Khu vực cổng bảo vệ',
    previewUrl: createCameraSvg('GIÁM SÁT CỔNG CHÍNH', 'Cổng Bảo Vệ', '2026-10-29 17:00:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000406',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 13 * DAY).toISOString(),
    updatedAt: new Date(NOW - 13 * DAY).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 260000,
      sha256: '0d4e5f6a1b2c7890123456789abcdef0123456789abcdef0123456789abcdef5'
    },
    media: {
      id: 825,
      fileName: 'capture-00000406.jpg',
      mediaType: 'IMAGE',
      fileSize: 260000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 13 * DAY).toISOString()
    },
    locationName: 'Sảnh đón tiếp khách',
    previewUrl: createCameraSvg('TUẦN TRA BUỔI TỐI', 'Sảnh Đón Tiếp', '2026-10-28 20:00:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000407',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'USER',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 14 * DAY).toISOString(),
    updatedAt: new Date(NOW - 14 * DAY).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 220000,
      sha256: '1e5f6a1b2c3d7890123456789abcdef0123456789abcdef0123456789abcdef6'
    },
    media: {
      id: 826,
      fileName: 'capture-00000407.jpg',
      mediaType: 'IMAGE',
      fileSize: 220000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 14 * DAY).toISOString()
    },
    locationName: 'Phòng ngủ khách (Guest room)',
    previewUrl: createCameraSvg('KIỂM TRA ĐỊNH KỲ', 'Phòng Khách', '2026-10-27 15:00:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000408',
    houseId: 3,
    robotId: 9,
    mode: 'VIDEO',
    durationSeconds: 10,
    origin: 'ROBOT',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 14 * DAY - 4 * HOUR).toISOString(),
    updatedAt: new Date(NOW - 14 * DAY - 4 * HOUR).toISOString(),
    localManifest: {
      mimeType: 'video/mp4',
      sizeBytes: 7900000,
      sha256: '2f6a1b2c3d4e7890123456789abcdef0123456789abcdef0123456789abcdef7',
      durationSeconds: 10.0
    },
    media: {
      id: 827,
      fileName: 'video-00000408.mp4',
      mediaType: 'VIDEO',
      fileSize: 7900000,
      mimeType: 'video/mp4',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 14 * DAY - 4 * HOUR).toISOString()
    },
    locationName: 'Lối đi bên hông nhà',
    previewUrl: createCameraSvg('TUẦN TRA NGOẠI THẤT', 'Lối Đi Hông', '2026-10-27 11:00:00 UTC')
  },
  {
    requestId: '00000000-0000-4000-8000-000000000409',
    houseId: 3,
    robotId: 9,
    mode: 'SNAPSHOT',
    origin: 'USER',
    captureStatus: 'LOCAL_READY',
    createdAt: new Date(NOW - 15 * DAY).toISOString(),
    updatedAt: new Date(NOW - 15 * DAY).toISOString(),
    localManifest: {
      mimeType: 'image/jpeg',
      sizeBytes: 240000,
      sha256: '3a1b2c3d4e5f7890123456789abcdef0123456789abcdef0123456789abcdef8'
    },
    media: {
      id: 828,
      fileName: 'capture-00000409.jpg',
      mediaType: 'IMAGE',
      fileSize: 240000,
      mimeType: 'image/jpeg',
      uploadStatus: 'AVAILABLE',
      createdAt: new Date(NOW - 15 * DAY).toISOString()
    },
    locationName: 'Sân thượng phía trước',
    previewUrl: createCameraSvg('KIỂM TRA BẢN ĐỒ SLAM', 'Sân Thượng Trước', '2026-10-26 14:00:00 UTC')
  }
];
