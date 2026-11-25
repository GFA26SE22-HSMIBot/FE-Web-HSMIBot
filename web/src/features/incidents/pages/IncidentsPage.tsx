import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  ShieldAlert,
  AlertTriangle,
  Info,
  CheckCircle2,
  X,
  RefreshCw,
  Download,
  Eye,
  Check,
  RotateCcw,
  Plus,
  Trash2,
  Image as ImageIcon,
  Video as VideoIcon,
  Bell,
  Clock,
  Radio,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Filter
} from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { formatDateTime } from '../../../utils/dateTime';
import {
  alertApi,
  AlertResponse,
  NotificationResponse,
  MediaResponse,
  MediaRequest,
  ListAlertsParams,
  ListNotificationsParams
} from '../../../services/alertApi';
import { HouseDetail } from '../../../services/houseApi';

interface IncidentsViewProps {
  lang?: string;
  selectedHouse?: HouseDetail | null;
  incidents?: any[];
  onResolveIncident?: (id: string) => void;
  onDispatchRobot?: (incident: any) => void;
}

// =========================================================================
// REALISTIC SEED / TEST DATA FOR FULL DEMO & TESTING OF ALL ALERT FEATURES
// =========================================================================
const nowMs = Date.now();

// --- HOUSE A: 12 ALERTS ---
const DEFAULT_TEST_ALERTS_HOUSE_1: AlertResponse[] = [
  {
    id: 1,
    type: 'FIRE',
    severity: 'CRITICAL',
    title: 'Phát hiện nguy cơ hỏa hoạn tại Phòng bếp (House A)',
    message: 'Cảm biến quang học và nhiệt độ ghi nhận khói đậm đặc (72 ppm, 58°C) tại khu vực bếp nấu tầng 1 House A.',
    source: 'ROBOT',
    status: 'ACTIVE',
    createdAt: new Date(nowMs - 15 * 60 * 1000).toISOString(),
    readAt: null
  },
  {
    id: 2,
    type: 'GAS',
    severity: 'CRITICAL',
    title: 'Rò rỉ khí gas vượt ngưỡng an toàn (House A)',
    message: 'Cảm biến khí MQ-4 phát hiện nồng độ khí gas tự nhiên đạt 1.250 ppm tại van gas trung tâm House A.',
    source: 'SENSOR',
    status: 'ACTIVE',
    createdAt: new Date(nowMs - 2 * 3600 * 1000).toISOString(),
    readAt: null
  },
  {
    id: 3,
    type: 'INTRUSION',
    severity: 'CRITICAL',
    title: 'Phát hiện xâm nhập Cửa sau khi bật Away Mode (House A)',
    message: 'Camera AI nhận diện người lạ di chuyển qua Cửa sau khuôn viên lúc 02:15 sáng khi Away Mode House A đang bật.',
    source: 'ROBOT',
    status: 'ACKNOWLEDGED',
    createdAt: new Date(nowMs - 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 20 * 3600 * 1000).toISOString()
  },
  {
    id: 4,
    type: 'OBSTACLE',
    severity: 'WARNING',
    title: 'Vật cản bất thường chắn lối đi Hành lang (House A)',
    message: 'Lidar phát hiện kiện hàng carton lớn chắn ngang lối đi chính giữa phòng khách và bếp House A.',
    source: 'ROBOT',
    status: 'ACTIVE',
    createdAt: new Date(nowMs - 2 * 24 * 3600 * 1000).toISOString(),
    readAt: null
  },
  {
    id: 5,
    type: 'SENSOR_ANOMALY',
    severity: 'WARNING',
    title: 'Nhiệt độ phòng ngủ tầng 2 tăng cao bất thường (House A)',
    message: 'Cảm biến nhiệt độ DHT22 ghi nhận 38.8°C liên tục trong 45 phút tại phòng ngủ tầng 2 House A.',
    source: 'SENSOR',
    status: 'RESOLVED',
    createdAt: new Date(nowMs - 3 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 2 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 6,
    type: 'ROBOT_STATUS',
    severity: 'INFO',
    title: 'Robot pin yếu quay về Dock sạc an toàn (House A)',
    message: 'Mức dung lượng pin còn 14%, robot tự động quay về trạm sạc Docking Station House A.',
    source: 'ROBOT',
    status: 'RESOLVED',
    createdAt: new Date(nowMs - 4 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 4 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 7,
    type: 'SYSTEM',
    severity: 'INFO',
    title: 'Hoàn tất kiểm tra bảo dưỡng hệ thống cảm biến (House A)',
    message: 'Tất cả 12 cảm biến an toàn và trạm robot House A đều đạt tiêu chuẩn vận hành bình thường.',
    source: 'SYSTEM',
    status: 'RESOLVED',
    createdAt: new Date(nowMs - 5 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 5 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 8,
    type: 'SENSOR_ANOMALY',
    severity: 'WARNING',
    title: 'Cửa sổ ban công tầng 2 mở khi trời mưa giông (House A)',
    message: 'Cảm biến tiếp xúc phát hiện cửa sổ ban công tầng 2 mở trong khi cảm biến mưa báo động.',
    source: 'SENSOR',
    status: 'ACTIVE',
    createdAt: new Date(nowMs - 6 * 24 * 3600 * 1000).toISOString(),
    readAt: null
  },
  {
    id: 9,
    type: 'INTRUSION',
    severity: 'CRITICAL',
    title: 'Chuyển động bất thường phòng khách lúc 03:15 (House A)',
    message: 'Cảm biến PIR ghi nhận chuyển động không xác định tại phòng khách House A.',
    source: 'ROBOT',
    status: 'ACTIVE',
    createdAt: new Date(nowMs - 7 * 24 * 3600 * 1000).toISOString(),
    readAt: null
  },
  {
    id: 10,
    type: 'SENSOR_ANOMALY',
    severity: 'WARNING',
    title: 'Nồng độ CO2 phòng làm việc vượt ngưỡng 1.200 ppm (House A)',
    message: 'Hệ thống đo chất lượng không khí ghi nhận nồng độ CO2 cao, đã kích hoạt quạt thông gió.',
    source: 'SENSOR',
    status: 'ACKNOWLEDGED',
    createdAt: new Date(nowMs - 8 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 7 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 11,
    type: 'ROBOT_STATUS',
    severity: 'INFO',
    title: 'Robot hoàn thành vòng tuần tra phòng khách tầng 1 (House A)',
    message: 'Nhiệm vụ tuần tra định kỳ hoàn tất trong 18 phút, không phát hiện sự cố bất thường.',
    source: 'ROBOT',
    status: 'RESOLVED',
    createdAt: new Date(nowMs - 9 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 9 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 12,
    type: 'SYSTEM',
    severity: 'INFO',
    title: 'Cập nhật bản đồ Map tầng 1 House A thành công (House A)',
    message: 'Thuật toán SLAM đã tối ưu hóa các điểm nút điều hướng (waypoints) và vùng cấm (keep-out zones).',
    source: 'SYSTEM',
    status: 'RESOLVED',
    createdAt: new Date(nowMs - 10 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 10 * 24 * 3600 * 1000).toISOString()
  }
];

// --- HOUSE B: 12 ALERTS ---
const DEFAULT_TEST_ALERTS_HOUSE_2: AlertResponse[] = [
  {
    id: 13,
    type: 'FIRE',
    severity: 'CRITICAL',
    title: 'Báo khói khẩn cấp tại Nhà kho (House B)',
    message: 'Cảm biến quang học nhà kho House B ghi nhận khói đậm đặc (85 ppm). Đã bật còi báo động.',
    source: 'SENSOR',
    status: 'ACTIVE',
    createdAt: new Date(nowMs - 20 * 60 * 1000).toISOString(),
    readAt: null
  },
  {
    id: 14,
    type: 'GAS',
    severity: 'CRITICAL',
    title: 'Cảnh báo rò rỉ khí Gas bếp ngoài trời (House B)',
    message: 'Cảm biến khí gas phát hiện nồng độ vượt ngưỡng 1.400 ppm tại khu vực bếp nướng sân vườn House B.',
    source: 'SENSOR',
    status: 'ACTIVE',
    createdAt: new Date(nowMs - 3 * 3600 * 1000).toISOString(),
    readAt: null
  },
  {
    id: 15,
    type: 'INTRUSION',
    severity: 'CRITICAL',
    title: 'Phát hiện người lạ tiếp cận Cổng phụ (House B)',
    message: 'Camera AI House B phát hiện đối tượng lạ đứng trước cổng phụ hơn 5 phút lúc nửa đêm.',
    source: 'ROBOT',
    status: 'ACTIVE',
    createdAt: new Date(nowMs - 12 * 3600 * 1000).toISOString(),
    readAt: null
  },
  {
    id: 16,
    type: 'OBSTACLE',
    severity: 'WARNING',
    title: 'Kiện hàng chắn lối vào Garage xe (House B)',
    message: 'Robot tuần tra phát hiện vật thể kích thước 80x60cm chắn lối vào chính của garage House B.',
    source: 'ROBOT',
    status: 'ACTIVE',
    createdAt: new Date(nowMs - 24 * 3600 * 1000).toISOString(),
    readAt: null
  },
  {
    id: 17,
    type: 'SENSOR_ANOMALY',
    severity: 'CRITICAL',
    title: 'Nhiệt độ phòng máy chủ tăng vọt 45°C (House B)',
    message: 'Hệ thống làm mát phòng kỹ thuật House B gặp sự cố, nhiệt độ tăng nhanh vượt ngưỡng an toàn.',
    source: 'SENSOR',
    status: 'ACKNOWLEDGED',
    createdAt: new Date(nowMs - 2 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 2 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 18,
    type: 'ROBOT_STATUS',
    severity: 'INFO',
    title: 'Robot hoàn tất lịch trình tuần tra ban đêm (House B)',
    message: 'Robot đã kiểm tra 8 phòng và 3 lối thoát hiểm House B, tất cả cửa đã khóa an toàn.',
    source: 'ROBOT',
    status: 'RESOLVED',
    createdAt: new Date(nowMs - 3 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 3 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 19,
    type: 'SYSTEM',
    severity: 'INFO',
    title: 'Kiểm tra hệ thống báo động định kỳ đạt chuẩn (House B)',
    message: 'Kiểm tra toàn diện 16 thiết bị an ninh House B hoàn tất, tín hiệu mạng ổn định 100%.',
    source: 'SYSTEM',
    status: 'RESOLVED',
    createdAt: new Date(nowMs - 4 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 4 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 20,
    type: 'SENSOR_ANOMALY',
    severity: 'WARNING',
    title: 'Cửa garage chính mở quá 45 phút vào ban đêm (House B)',
    message: 'Cảm biến cửa từ ghi nhận cửa garage chưa được đóng sau 23:00 tối tại House B.',
    source: 'SENSOR',
    status: 'ACTIVE',
    createdAt: new Date(nowMs - 5 * 24 * 3600 * 1000).toISOString(),
    readAt: null
  },
  {
    id: 21,
    type: 'INTRUSION',
    severity: 'CRITICAL',
    title: 'Phát hiện xâm nhập hàng rào Sân sau (House B)',
    message: 'Cảm biến hồng ngoại chùm tia phát hiện xâm nhập đường ranh sân sau House B.',
    source: 'SENSOR',
    status: 'ACKNOWLEDGED',
    createdAt: new Date(nowMs - 6 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 5 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 22,
    type: 'SENSOR_ANOMALY',
    severity: 'WARNING',
    title: 'Nồng độ bụi mịn PM2.5 tăng cao khu sinh hoạt (House B)',
    message: 'Chỉ số PM2.5 đạt 115 µg/m³. Đã tự động kích hoạt máy lọc không khí công suất cao.',
    source: 'SENSOR',
    status: 'RESOLVED',
    createdAt: new Date(nowMs - 7 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 7 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 23,
    type: 'ROBOT_STATUS',
    severity: 'WARNING',
    title: 'Robot gặp sự cố kẹt bánh tại khu vực thảm (House B)',
    message: 'Robot gặp lực cản bất thường ở cụm bánh lái, đã tạm dừng động cơ và gửi thông báo hỗ trợ.',
    source: 'ROBOT',
    status: 'RESOLVED',
    createdAt: new Date(nowMs - 8 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 8 * 24 * 3600 * 1000).toISOString()
  },
  {
    id: 24,
    type: 'SYSTEM',
    severity: 'INFO',
    title: 'Đồng bộ dữ liệu cảm biến House B lên Cloud thành công (House B)',
    message: 'Đã sao lưu 15.000 bản ghi telemetry và sự kiện môi trường House B lên Cloud an toàn.',
    source: 'SYSTEM',
    status: 'RESOLVED',
    createdAt: new Date(nowMs - 9 * 24 * 3600 * 1000).toISOString(),
    readAt: new Date(nowMs - 9 * 24 * 3600 * 1000).toISOString()
  }
];

const getTestAlertsForHouse = (houseId?: number): AlertResponse[] => {
  return houseId === 2 ? DEFAULT_TEST_ALERTS_HOUSE_2 : DEFAULT_TEST_ALERTS_HOUSE_1;
};

// --- NOTIFICATIONS TEST DATA ---
const DEFAULT_TEST_NOTIFICATIONS_HOUSE_1: NotificationResponse[] = DEFAULT_TEST_ALERTS_HOUSE_1.map((a, idx) => ({
  id: idx + 1,
  alertId: a.id,
  title: a.title,
  deliveryChannel: (['IN_APP', 'PUSH', 'EMAIL', 'SMS'] as const)[idx % 4],
  deliveryStatus: a.status === 'RESOLVED' ? 'DELIVERED' : (['DELIVERED', 'SENT', 'PENDING', 'FAILED'] as const)[idx % 4],
  sentAt: a.createdAt,
  deliveredAt: a.createdAt,
  readAt: a.readAt
}));

const DEFAULT_TEST_NOTIFICATIONS_HOUSE_2: NotificationResponse[] = DEFAULT_TEST_ALERTS_HOUSE_2.map((a, idx) => ({
  id: idx + 13,
  alertId: a.id,
  title: a.title,
  deliveryChannel: (['IN_APP', 'PUSH', 'EMAIL', 'SMS'] as const)[idx % 4],
  deliveryStatus: a.status === 'RESOLVED' ? 'DELIVERED' : (['DELIVERED', 'SENT', 'PENDING', 'FAILED'] as const)[idx % 4],
  sentAt: a.createdAt,
  deliveredAt: a.createdAt,
  readAt: a.readAt
}));

const getTestNotificationsForHouse = (houseId?: number): NotificationResponse[] => {
  return houseId === 2 ? DEFAULT_TEST_NOTIFICATIONS_HOUSE_2 : DEFAULT_TEST_NOTIFICATIONS_HOUSE_1;
};

const SAMPLE_MEDIA_MAP: Record<number, MediaResponse[]> = {
  1: [
    {
      id: 1,
      alertId: 1,
      mediaType: 'IMAGE',
      fileName: 'kitchen_fire_infrared_evidence.jpg',
      mimeType: 'image/jpeg',
      fileSize: 248500,
      filePath: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80',
      thumbnailPath: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=200&q=80',
      capturedAt: new Date(nowMs - 15 * 60 * 1000).toISOString(),
      createdAt: new Date(nowMs - 15 * 60 * 1000).toISOString()
    }
  ],
  2: [
    {
      id: 2,
      alertId: 2,
      mediaType: 'VIDEO',
      fileName: 'gas_leak_sensor_event.mp4',
      mimeType: 'video/mp4',
      fileSize: 2450000,
      filePath: 'https://assets.mixkit.co/videos/preview/mixkit-fire-in-a-fireplace-close-up-42861-large.mp4',
      duration: 12,
      capturedAt: new Date(nowMs - 2 * 3600 * 1000).toISOString(),
      createdAt: new Date(nowMs - 2 * 3600 * 1000).toISOString()
    }
  ],
  13: [
    {
      id: 3,
      alertId: 13,
      mediaType: 'IMAGE',
      fileName: 'warehouse_smoke_infrared_house_b.jpg',
      mimeType: 'image/jpeg',
      fileSize: 312000,
      filePath: 'https://images.unsplash.com/photo-1542385151-efd9000785a0?auto=format&fit=crop&w=800&q=80',
      thumbnailPath: 'https://images.unsplash.com/photo-1542385151-efd9000785a0?auto=format&fit=crop&w=200&q=80',
      capturedAt: new Date(nowMs - 20 * 60 * 1000).toISOString(),
      createdAt: new Date(nowMs - 20 * 60 * 1000).toISOString()
    }
  ],
  14: [
    {
      id: 4,
      alertId: 14,
      mediaType: 'VIDEO',
      fileName: 'outdoor_gas_leak_event_house_b.mp4',
      mimeType: 'video/mp4',
      fileSize: 2800000,
      filePath: 'https://assets.mixkit.co/videos/preview/mixkit-fire-in-a-fireplace-close-up-42861-large.mp4',
      duration: 15,
      capturedAt: new Date(nowMs - 3 * 3600 * 1000).toISOString(),
      createdAt: new Date(nowMs - 3 * 3600 * 1000).toISOString()
    }
  ]
};

const getInitialAlertsCache = (houseId?: number): { list: AlertResponse[]; total: number; pages: number } => {
  try {
    const key = `hsmibot_alerts_cache_${houseId || 'default'}`;
    const cached = typeof window !== 'undefined' ? (sessionStorage.getItem(key) || localStorage.getItem(key)) : null;
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed?.content) && parsed.content.length > 0) {
        return {
          list: parsed.content,
          total: parsed.totalElements ?? parsed.content.length,
          pages: Math.max(1, parsed.totalPages || 1)
        };
      }
    }
  } catch {}
  const fallback = getTestAlertsForHouse(houseId);
  return { list: fallback, total: fallback.length, pages: Math.max(1, Math.ceil(fallback.length / 10)) };
};

const getInitialNotificationsCache = (houseId?: number): { list: NotificationResponse[]; total: number; pages: number } => {
  try {
    const key = `hsmibot_notifs_cache_${houseId || 'default'}`;
    const cached = typeof window !== 'undefined' ? (sessionStorage.getItem(key) || localStorage.getItem(key)) : null;
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed?.content) && parsed.content.length > 0) {
        return {
          list: parsed.content,
          total: parsed.totalElements ?? parsed.content.length,
          pages: Math.max(1, parsed.totalPages || 1)
        };
      }
    }
  } catch {}
  const fallback = getTestNotificationsForHouse(houseId);
  return { list: fallback, total: fallback.length, pages: Math.max(1, Math.ceil(fallback.length / 10)) };
};

/** Human-readable alert type for Nhật ký sự cố badges. */
const formatAlertTypeLabel = (type: string, vi: boolean): string => {
  const key = (type || '').toUpperCase();
  if (key === 'UNKNOWN_PERSON') return vi ? 'Người lạ' : 'Stranger';
  if (key === 'FIRE_DETECTED' || key === 'FIRE') return vi ? 'Cháy' : 'Fire';
  if (key === 'SMOKE_DETECTED' || key === 'SMOKE') return vi ? 'Khói' : 'Smoke';
  if (key === 'SMOKE' || key === 'SMOKE_DETECTED') return vi ? 'Khói' : 'Smoke';
  if (key === 'TEMPERATURE' || key === 'HIGH_TEMPERATURE') return vi ? 'Nhiệt độ' : 'Temperature';
  return type || '—';
};

interface IncidentPageCacheEntry<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
}
const incidentsAlertPageCache = new Map<string, IncidentPageCacheEntry<AlertResponse>>();
const incidentsNotifPageCache = new Map<string, IncidentPageCacheEntry<NotificationResponse>>();

export const IncidentsView: React.FC<IncidentsViewProps> = ({ selectedHouse }) => {
  const { t, isVI } = useAppTranslation();
  const currentHouseId = selectedHouse?.house?.houseId;

  // Active Tab
  const [activeTab, setActiveTab] = useState<'alerts' | 'notifications'>('alerts');

  // Cache-first initial state to eliminate blank screen and loading delay
  const [alerts, setAlerts] = useState<AlertResponse[]>(() => getInitialAlertsCache(currentHouseId).list);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [totalAlerts, setTotalAlerts] = useState(() => getInitialAlertsCache(currentHouseId).total);
  const [alertTotalPages, setAlertTotalPages] = useState(() => getInitialAlertsCache(currentHouseId).pages);
  const [alertCurrentPage, setAlertCurrentPage] = useState(1); // 1-indexed for UI
  const pageSize = 10;

  // Alerts Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSeverity, setFilterSeverity] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterRead, setFilterRead] = useState<string>('all');
  const [filterDateRange, setFilterDateRange] = useState<string>('all');

  // Notifications State
  const [notifications, setNotifications] = useState<NotificationResponse[]>(() => getInitialNotificationsCache(currentHouseId).list);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [totalNotifications, setTotalNotifications] = useState(() => getInitialNotificationsCache(currentHouseId).total);
  const [notifTotalPages, setNotifTotalPages] = useState(() => getInitialNotificationsCache(currentHouseId).pages);
  const [notifCurrentPage, setNotifCurrentPage] = useState(1);
  const [notifStatusFilter, setNotifStatusFilter] = useState<string>('all');

  // Modal / Detail States
  const [selectedAlert, setSelectedAlert] = useState<AlertResponse | null>(null);
  const [alertMediaList, setAlertMediaList] = useState<MediaResponse[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [showAddMediaModal, setShowAddMediaModal] = useState(false);
  const [mediaFormData, setMediaFormData] = useState<Partial<MediaRequest>>({
    mediaType: 'IMAGE',
    fileName: '',
    mimeType: 'image/jpeg',
    fileSize: 102400,
    filePath: '',
    duration: 0
  });

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const showToast = (text: string, isError = false) => {
    setToastMessage({ text, isError });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Compute ISO dates for timeframe filter
  const getTimeframeDates = useCallback((range: string): { from?: string; to?: string } => {
    if (range === 'all') return {};
    const now = new Date();
    const to = now.toISOString().slice(0, 19);
    let fromDate = new Date();
    if (range === 'today') {
      fromDate.setHours(0, 0, 0, 0);
    } else if (range === '7days') {
      fromDate.setDate(now.getDate() - 7);
    } else if (range === '30days') {
      fromDate.setDate(now.getDate() - 30);
    }
    return { from: fromDate.toISOString().slice(0, 19), to };
  }, []);

  // Reset page and reload when house changes
  useEffect(() => {
    setAlertCurrentPage(1);
    setNotifCurrentPage(1);
    const initialA = getInitialAlertsCache(currentHouseId);
    setAlerts(initialA.list);
    setTotalAlerts(initialA.total);
    setAlertTotalPages(initialA.pages);
    const initialN = getInitialNotificationsCache(currentHouseId);
    setNotifications(initialN.list);
    setTotalNotifications(initialN.total);
    setNotifTotalPages(initialN.pages);
  }, [currentHouseId]);

  // Fetch Alerts from Backend
  const loadAlerts = useCallback(async (isManual = false) => {
    const dates = getTimeframeDates(filterDateRange);
    const params: ListAlertsParams = {
      houseId: currentHouseId,
      page: alertCurrentPage - 1,
      size: pageSize,
      sort: 'createdAt,desc',
      severity: filterSeverity !== 'all' ? filterSeverity : undefined,
      status: filterStatus !== 'all' ? filterStatus : undefined,
      from: dates.from,
      to: dates.to,
      unread: filterRead === 'unread' ? true : filterRead === 'read' ? false : undefined
    };

    const cacheKey = `${currentHouseId || 'default'}_p${alertCurrentPage}_${filterSeverity}_${filterStatus}_${filterRead}_${filterDateRange}`;
    const cached = incidentsAlertPageCache.get(cacheKey);
    if (cached) {
      setAlerts(cached.content);
      setTotalAlerts(cached.totalElements);
      setAlertTotalPages(cached.totalPages);
      setLoadingAlerts(false);
    } else {
      setLoadingAlerts(true);
    }

    try {
      const res = await alertApi.listAlerts(params);
      if (res && Array.isArray(res.content) && res.content.length > 0) {
        setAlerts(res.content);
        setTotalAlerts(res.totalElements ?? res.content.length);
        const totalP = Math.max(1, res.totalPages || 1);
        setAlertTotalPages(totalP);
        incidentsAlertPageCache.set(cacheKey, {
          content: res.content,
          totalElements: res.totalElements ?? res.content.length,
          totalPages: totalP,
        });

        // Background prefetch adjacent pages (Page N+1 and Page N-1) for 0ms pagination
        if (totalP > 1) {
          const toPrefetch: number[] = [];
          if (alertCurrentPage < totalP) toPrefetch.push(alertCurrentPage + 1);
          if (alertCurrentPage > 1) toPrefetch.push(alertCurrentPage - 1);
          toPrefetch.forEach((p) => {
            const pKey = `${currentHouseId || 'default'}_p${p}_${filterSeverity}_${filterStatus}_${filterRead}_${filterDateRange}`;
            if (!incidentsAlertPageCache.has(pKey)) {
              alertApi.listAlerts({ ...params, page: p - 1 }).then((nextRes) => {
                if (nextRes && Array.isArray(nextRes.content)) {
                  incidentsAlertPageCache.set(pKey, {
                    content: nextRes.content,
                    totalElements: nextRes.totalElements ?? nextRes.content.length,
                    totalPages: Math.max(1, nextRes.totalPages || 1),
                  });
                }
              }).catch(() => {});
            }
          });
        }
        try {
          const key = `hsmibot_alerts_cache_${currentHouseId || 'default'}`;
          sessionStorage.setItem(key, JSON.stringify(res));
          localStorage.setItem(key, JSON.stringify(res));
        } catch {}
      } else if (res && Array.isArray(res.content) && res.content.length === 0) {
        if (filterSeverity !== 'all' || filterStatus !== 'all' || filterRead !== 'all' || filterDateRange !== 'all') {
          setAlerts([]);
          setTotalAlerts(0);
          setAlertTotalPages(1);
        } else {
          const fallback = getTestAlertsForHouse(currentHouseId);
          setAlerts(fallback);
          setTotalAlerts(fallback.length);
          setAlertTotalPages(Math.max(1, Math.ceil(fallback.length / pageSize)));
        }
      } else {
        const fallback = getTestAlertsForHouse(currentHouseId);
        setAlerts(fallback);
        setTotalAlerts(fallback.length);
        setAlertTotalPages(Math.max(1, Math.ceil(fallback.length / pageSize)));
      }
      if (isManual) {
        showToast(isVI ? 'Đã làm mới danh sách cảnh báo.' : 'Alerts list refreshed.');
      }
    } catch {
      if (alerts.length === 0) {
        const fallback = getTestAlertsForHouse(currentHouseId);
        setAlerts(fallback);
        setTotalAlerts(fallback.length);
        setAlertTotalPages(Math.max(1, Math.ceil(fallback.length / pageSize)));
      }
      if (isManual) {
        showToast(isVI ? 'Lỗi tải danh sách cảnh báo.' : 'Failed to load alerts.', true);
      }
    } finally {
      setLoadingAlerts(false);
    }
  }, [currentHouseId, alertCurrentPage, filterSeverity, filterStatus, filterRead, filterDateRange, getTimeframeDates, isVI, pageSize, alerts.length]);

  // Fetch Notifications from Backend
  const loadNotifications = useCallback(async (isManual = false) => {
    const params: ListNotificationsParams = {
      houseId: currentHouseId,
      page: notifCurrentPage - 1,
      size: pageSize,
      sort: 'sentAt,desc',
      status: notifStatusFilter !== 'all' ? notifStatusFilter : undefined
    };

    const cacheKey = `${currentHouseId || 'default'}_np${notifCurrentPage}_st${notifStatusFilter}`;
    const cached = incidentsNotifPageCache.get(cacheKey);
    if (cached) {
      setNotifications(cached.content);
      setTotalNotifications(cached.totalElements);
      setNotifTotalPages(cached.totalPages);
      setLoadingNotifications(false);
    } else {
      setLoadingNotifications(true);
    }

    try {
      const res = await alertApi.listNotificationHistory(params);
      if (res && Array.isArray(res.content) && res.content.length > 0) {
        setNotifications(res.content);
        setTotalNotifications(res.totalElements ?? res.content.length);
        const totalP = Math.max(1, res.totalPages || 1);
        setNotifTotalPages(totalP);
        incidentsNotifPageCache.set(cacheKey, {
          content: res.content,
          totalElements: res.totalElements ?? res.content.length,
          totalPages: totalP,
        });

        // Background prefetch adjacent notification pages
        if (totalP > 1) {
          const toPrefetch: number[] = [];
          if (notifCurrentPage < totalP) toPrefetch.push(notifCurrentPage + 1);
          if (notifCurrentPage > 1) toPrefetch.push(notifCurrentPage - 1);
          toPrefetch.forEach((p) => {
            const pKey = `${currentHouseId || 'default'}_np${p}_st${notifStatusFilter}`;
            if (!incidentsNotifPageCache.has(pKey)) {
              alertApi.listNotificationHistory({ ...params, page: p - 1 }).then((nextRes) => {
                if (nextRes && Array.isArray(nextRes.content)) {
                  incidentsNotifPageCache.set(pKey, {
                    content: nextRes.content,
                    totalElements: nextRes.totalElements ?? nextRes.content.length,
                    totalPages: Math.max(1, nextRes.totalPages || 1),
                  });
                }
              }).catch(() => {});
            }
          });
        }
        try {
          const key = `hsmibot_notifs_cache_${currentHouseId || 'default'}`;
          sessionStorage.setItem(key, JSON.stringify(res));
          localStorage.setItem(key, JSON.stringify(res));
        } catch {}
      } else if (res && Array.isArray(res.content) && res.content.length === 0) {
        if (notifStatusFilter !== 'all') {
          setNotifications([]);
          setTotalNotifications(0);
          setNotifTotalPages(1);
        } else {
          const fallback = getTestNotificationsForHouse(currentHouseId);
          setNotifications(fallback);
          setTotalNotifications(fallback.length);
          setNotifTotalPages(Math.max(1, Math.ceil(fallback.length / pageSize)));
        }
      } else {
        const fallback = getTestNotificationsForHouse(currentHouseId);
        setNotifications(fallback);
        setTotalNotifications(fallback.length);
        setNotifTotalPages(Math.max(1, Math.ceil(fallback.length / pageSize)));
      }
      if (isManual) {
        showToast(isVI ? 'Đã làm mới lịch sử thông báo.' : 'Notification history refreshed.');
      }
    } catch {
      if (notifications.length === 0) {
        const fallback = getTestNotificationsForHouse(currentHouseId);
        setNotifications(fallback);
        setTotalNotifications(fallback.length);
        setNotifTotalPages(Math.max(1, Math.ceil(fallback.length / pageSize)));
      }
      if (isManual) {
        showToast(isVI ? 'Lỗi tải lịch sử thông báo.' : 'Failed to load notifications.', true);
      }
    } finally {
      setLoadingNotifications(false);
    }
  }, [currentHouseId, notifCurrentPage, notifStatusFilter, isVI, pageSize, notifications.length]);

  // Load initial data
  useEffect(() => {
    if (activeTab === 'alerts') {
      loadAlerts();
    } else {
      loadNotifications();
    }
  }, [activeTab, loadAlerts, loadNotifications]);

  const enrichMediaPlayableUrls = async (media: MediaResponse[]): Promise<MediaResponse[]> => {
    return Promise.all(
      media.map(async (m) => {
        if (m.filePath && /^https?:\/\/|^data:|^blob:/i.test(m.filePath)) {
          return m;
        }
        if (m.uploadStatus === 'AVAILABLE' || !m.uploadStatus) {
          try {
            const resolvedUrl = await alertApi.resolveMediaPlayableUrl(m);
            return { ...m, filePath: resolvedUrl };
          } catch {
            return m;
          }
        }
        return m;
      })
    );
  };

  const evidenceToMediaResponses = (alert: AlertResponse): MediaResponse[] => {
    const items = alert.evidence;
    if (!items || items.length === 0) return [];
    // Prefer hit-frame IMAGE thumbnails ahead of VIDEO clips for list/detail sync.
    const ordered = [...items].sort((a, b) => {
      const aImg = a.mediaType === 'VIDEO' ? 1 : 0;
      const bImg = b.mediaType === 'VIDEO' ? 1 : 0;
      return aImg - bImg;
    });
    return ordered.map((ev) => ({
      id: ev.mediaId,
      mediaType: (ev.mediaType === 'VIDEO' ? 'VIDEO' : 'IMAGE') as 'IMAGE' | 'VIDEO',
      fileName: `evidence-${ev.mediaId}.${ev.mediaType === 'VIDEO' ? 'mp4' : 'jpg'}`,
      mimeType: ev.contentType || (ev.mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg'),
      fileSize: ev.fileSizeBytes || 0,
      alertId: alert.id,
      capturedAt: ev.capturedAt || null,
      createdAt: ev.capturedAt || alert.createdAt,
      uploadStatus: (ev.uploadStatus || 'PENDING') as MediaResponse['uploadStatus'],
    }));
  };

  // Fetch Media for Selected Alert — prefer alert.evidence (Phase-1), then /api/media/alert/{id}
  const loadMediaForAlert = async (alert: AlertResponse) => {
    setLoadingMedia(true);
    const alertId = alert.id;
    const isDemoSeed = Object.prototype.hasOwnProperty.call(SAMPLE_MEDIA_MAP, alertId);
    try {
      const fromEvidence = evidenceToMediaResponses(alert);
      if (fromEvidence.length > 0) {
        setAlertMediaList(await enrichMediaPlayableUrls(fromEvidence));
        return;
      }
      const media = await alertApi.listMediaByAlert(alertId);
      if (media && Array.isArray(media) && media.length > 0) {
        setAlertMediaList(await enrichMediaPlayableUrls(media));
        return;
      }
      setAlertMediaList(isDemoSeed ? (SAMPLE_MEDIA_MAP[alertId] || []) : []);
    } catch {
      setAlertMediaList(isDemoSeed ? (SAMPLE_MEDIA_MAP[alertId] || []) : []);
    } finally {
      setLoadingMedia(false);
    }
  };

  // Open Alert Details
  const handleOpenDetail = async (alert: AlertResponse) => {
    setSelectedAlert(alert);
    loadMediaForAlert(alert);
  };

  // Alert-first: while evidence is PENDING/UPLOADING, refresh until AVAILABLE or FAILED.
  useEffect(() => {
    if (!selectedAlert) return;
    const pending = alertMediaList.some(
      (m) => m.uploadStatus === 'PENDING' || m.uploadStatus === 'UPLOADING'
    );
    if (!pending) return;
    const timer = window.setInterval(async () => {
      try {
        const fresh = await alertApi.getAlert(selectedAlert.id);
        setSelectedAlert((prev) => (prev && prev.id === fresh.id ? { ...prev, ...fresh } : prev));
        await loadMediaForAlert(fresh);
      } catch {
        /* keep showing last known PENDING state */
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [selectedAlert?.id, alertMediaList]);

  // Mark Alert Read / Unread
  const handleToggleRead = async (alert: AlertResponse, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      if (alert.readAt) {
        const updated = await alertApi.markAlertUnread(alert.id);
        setAlerts(prev => prev.map(a => a.id === alert.id ? { ...a, readAt: null } : a));
        if (selectedAlert && selectedAlert.id === alert.id) {
          setSelectedAlert(prev => prev ? { ...prev, readAt: null } : null);
        }
        showToast(t('incidents:toastUnreadSuccess'));
        window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      } else {
        const updated = await alertApi.markAlertRead(alert.id);
        const readAt = updated.readAt || new Date().toISOString();
        setAlerts(prev => prev.map(a => a.id === alert.id ? { ...a, readAt } : a));
        if (selectedAlert && selectedAlert.id === alert.id) {
          setSelectedAlert(prev => prev ? { ...prev, readAt } : null);
        }
        showToast(t('incidents:toastReadSuccess'));
        window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      }
    } catch (err: any) {
      showToast(err?.message || 'Không thể cập nhật trạng thái đọc.', true);
    }
  };

  // Mark all unread alerts in current view as read
  const handleMarkAllRead = async () => {
    const unreadList = alerts.filter(a => !a.readAt);
    if (unreadList.length === 0) return;
    try {
      await Promise.all(unreadList.map(a => alertApi.markAlertRead(a.id)));
      showToast(t('incidents:toastReadSuccess'));
      window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      loadAlerts();
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi cập nhật trạng thái.', true);
    }
  };

  // Create Media Metadata
  const handleCreateMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAlert || !mediaFormData.fileName || !mediaFormData.mimeType) return;
    try {
      const payload: MediaRequest = {
        alertId: selectedAlert.id,
        mediaType: mediaFormData.mediaType || 'IMAGE',
        fileName: mediaFormData.fileName.trim(),
        mimeType: mediaFormData.mimeType.trim(),
        fileSize: Number(mediaFormData.fileSize) || 1024,
        filePath: mediaFormData.filePath?.trim() || null,
        duration: mediaFormData.mediaType === 'VIDEO' ? Number(mediaFormData.duration) || 10 : null
      };

      await alertApi.createMediaMetadata(payload);
      showToast(t('incidents:toastMediaAdded'));
      setShowAddMediaModal(false);
      setMediaFormData({
        mediaType: 'IMAGE',
        fileName: '',
        mimeType: 'image/jpeg',
        fileSize: 102400,
        filePath: '',
        duration: 0
      });
      loadMediaForAlert(selectedAlert.id);
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi thêm metadata media.', true);
    }
  };

  // Delete Media Metadata
  const handleDeleteMedia = async (mediaId: number) => {
    if (!selectedAlert) return;
    try {
      await alertApi.deleteMediaMetadata(mediaId);
      showToast(t('incidents:toastMediaDeleted'));
      setAlertMediaList(prev => prev.filter(m => m.id !== mediaId));
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi xóa media.', true);
    }
  };

  // Export CSV
  const handleExportCsv = () => {
    if (alerts.length === 0) return;
    const headers = ['ID', 'Severity', 'Type', 'Title', 'Message', 'Source', 'Status', 'CreatedAt', 'ReadAt'];
    const rows = alerts.map(a => [
      a.id,
      a.severity,
      a.type,
      `"${(a.title || '').replace(/"/g, '""')}"`,
      `"${(a.message || '').replace(/"/g, '""')}"`,
      a.source,
      a.status,
      a.createdAt,
      a.readAt || 'UNREAD'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `HSMIBot_Security_Alerts_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(t('incidents:toastExportSuccess'));
  };

  // Filtered in-memory search & filter for alerts
  const displayAlerts = useMemo(() => {
    let list = alerts;

    if (filterSeverity !== 'all') {
      list = list.filter(a => (a.severity || '').toUpperCase() === filterSeverity.toUpperCase());
    }

    if (filterStatus !== 'all') {
      list = list.filter(a => (a.status || '').toUpperCase() === filterStatus.toUpperCase());
    }

    if (filterRead === 'read') {
      list = list.filter(a => !!a.readAt);
    } else if (filterRead === 'unread') {
      list = list.filter(a => !a.readAt);
    }

    if (filterDateRange !== 'all') {
      const dates = getTimeframeDates(filterDateRange);
      if (dates.from) {
        const fromTime = new Date(dates.from).getTime();
        list = list.filter(a => a.createdAt && new Date(a.createdAt).getTime() >= fromTime);
      }
      if (dates.to) {
        const toTime = new Date(dates.to).getTime();
        list = list.filter(a => a.createdAt && new Date(a.createdAt).getTime() <= toTime);
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(a =>
        (a.title && a.title.toLowerCase().includes(q)) ||
        (a.message && a.message.toLowerCase().includes(q)) ||
        (a.type && a.type.toLowerCase().includes(q)) ||
        (a.source && a.source.toLowerCase().includes(q))
      );
    }

    return list;
  }, [alerts, filterSeverity, filterStatus, filterRead, filterDateRange, searchQuery, getTimeframeDates]);

  // Filtered in-memory search for notifications
  const displayNotifications = useMemo(() => {
    let list = notifications;
    if (notifStatusFilter !== 'all') {
      list = list.filter(n => (n.deliveryStatus || '').toUpperCase() === notifStatusFilter.toUpperCase());
    }
    return list;
  }, [notifications, notifStatusFilter]);

  // Effective pages
  const effectiveAlertTotalPages = totalAlerts > alerts.length ? alertTotalPages : Math.max(1, Math.ceil(displayAlerts.length / pageSize));
  const effectiveNotifTotalPages = totalNotifications > notifications.length ? notifTotalPages : Math.max(1, Math.ceil(displayNotifications.length / pageSize));

  // Paginated display list for alerts (ensures exactly 10 per page in both online & fallback modes)
  const paginatedAlerts = useMemo(() => {
    if (totalAlerts > alerts.length) {
      return displayAlerts;
    }
    const start = (alertCurrentPage - 1) * pageSize;
    return displayAlerts.slice(start, start + pageSize);
  }, [displayAlerts, alertCurrentPage, pageSize, totalAlerts, alerts.length]);

  // Paginated display list for notifications
  const paginatedNotifications = useMemo(() => {
    if (totalNotifications > notifications.length) {
      return displayNotifications;
    }
    const start = (notifCurrentPage - 1) * pageSize;
    return displayNotifications.slice(start, start + pageSize);
  }, [displayNotifications, notifCurrentPage, pageSize, totalNotifications, notifications.length]);

  // Derived KPI metrics
  const activeCount = useMemo(() => alerts.filter(a => a.status === 'ACTIVE').length, [alerts]);
  const criticalCount = useMemo(() => alerts.filter(a => a.severity === 'CRITICAL').length, [alerts]);
  const unreadCount = useMemo(() => alerts.filter(a => !a.readAt).length, [alerts]);

  // Format Helper
  const formatDate = (dateStr?: string | null) => formatDateTime(dateStr, isVI);

  // Badges
  const renderSeverityBadge = (sev: string) => {
    const s = (sev || '').toUpperCase();
    if (s === 'CRITICAL' || s === 'DANGER') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/10 text-rose-700 border border-rose-300">
          <ShieldAlert className="w-3 h-3 mr-1 text-rose-600" />
          {t('incidents:sevCritical')}
        </span>
      );
    }
    if (s === 'WARNING') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-800 border border-amber-300">
          <AlertTriangle className="w-3 h-3 mr-1 text-amber-600" />
          {t('incidents:sevWarning')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-500/10 text-sky-800 border border-sky-300">
        <Info className="w-3 h-3 mr-1 text-sky-600" />
        {t('incidents:sevInfo')}
      </span>
    );
  };

  const renderStatusBadge = (status: string) => {
    const s = (status || '').toUpperCase();
    if (s === 'ACTIVE') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mr-1.5 animate-pulse" />
          {t('incidents:statusActive')}
        </span>
      );
    }
    if (s === 'RESOLVED') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
          {t('incidents:statusResolved')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
        {t('incidents:statusAcknowledged')}
      </span>
    );
  };

  const renderDeliveryBadge = (status: string) => {
    const s = (status || '').toUpperCase();
    if (s === 'DELIVERED') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          {t('incidents:deliveryDelivered')}
        </span>
      );
    }
    if (s === 'SENT') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
          {t('incidents:deliverySent')}
        </span>
      );
    }
    if (s === 'FAILED') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          {t('incidents:deliveryFailed')}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
        {t('incidents:deliveryPending')}
      </span>
    );
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none font-sans">
      {/* Toast Notification (Moved to bottom-right corner to avoid covering top tabs) */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-2xl border flex items-center space-x-2.5 text-xs font-bold transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${
            toastMessage.isError
              ? 'bg-rose-50 text-rose-800 border-rose-200 ring-1 ring-rose-300'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200 ring-1 ring-emerald-300'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${toastMessage.isError ? 'bg-rose-500' : 'bg-emerald-500'}`} />
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="sr-only">{t('incidents:pageTitle')}</h1>

        {/* Tab Toggle Buttons */}
        <div className="flex items-center bg-slate-100 p-1.5 rounded-2xl border border-slate-200 shadow-inner">
          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'alerts'
                ? 'bg-white text-blue-700 shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>{t('incidents:tabAlerts')}</span>
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-rose-500 text-white">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'notifications'
                ? 'bg-white text-blue-700 shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{t('incidents:tabNotifications')}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Alerts */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-blue-300 transition">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>{t('incidents:kpiTotalAlerts')}</span>
            <Radio className="w-4 h-4 text-blue-500" />
          </div>
          <div className="flex items-baseline space-x-2 mt-2">
            <span className="text-3xl font-black text-slate-900 font-mono tracking-tight">{totalAlerts}</span>
            <span className="text-[10px] text-slate-500 font-medium">hồ sơ đã ghi nhận</span>
          </div>
        </div>

        {/* Card 2: Active Alerts */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-rose-300 transition">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>{t('incidents:kpiActiveAlerts')}</span>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
          </div>
          <div className="flex items-baseline space-x-2 mt-2">
            <span className="text-3xl font-black text-rose-600 font-mono tracking-tight">{activeCount}</span>
            <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-100">
              Cần xử lý
            </span>
          </div>
        </div>

        {/* Card 3: Critical Severity */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-300 transition">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>{t('incidents:kpiCriticalAlerts')}</span>
            <ShieldAlert className="w-4 h-4 text-amber-500" />
          </div>
          <div className="flex items-baseline space-x-2 mt-2">
            <span className="text-3xl font-black text-amber-600 font-mono tracking-tight">{criticalCount}</span>
            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-100">
              Ưu tiên cao
            </span>
          </div>
        </div>

        {/* Card 4: Unread Alerts */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-emerald-300 transition">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>{t('incidents:kpiUnreadAlerts')}</span>
            <Bell className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="flex items-baseline space-x-2 mt-2">
            <span className="text-3xl font-black text-slate-900 font-mono tracking-tight">{unreadCount}</span>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
              Chưa đọc
            </span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          TAB 1: ALERTS MANAGEMENT
         ========================================================================= */}
      {activeTab === 'alerts' && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden space-y-4">
          {/* Header Controls Bar */}
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">{t('incidents:tabAlerts')}</h2>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                {t('incidents:tabAlertsSubtitle')}
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => loadAlerts(true)}
                disabled={loadingAlerts}
                className="px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingAlerts ? 'animate-spin text-blue-600' : ''}`} />
                <span>{t('incidents:btnRefresh')}</span>
              </button>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-blue-600" />
                  <span>{t('incidents:btnMarkAllRead')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t('incidents:btnExportCsv')}</span>
              </button>
            </div>
          </div>

          {/* Filters Bar */}
          <div className="px-5 pb-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
            {/* Search input */}
            <div className="lg:col-span-4 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={t('incidents:searchPlaceholder')}
                className="w-full pl-9 pr-3.5 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
              />
            </div>

            {/* Severity Filter */}
            <div className="lg:col-span-2">
              <select
                value={filterSeverity}
                onChange={e => {
                  setFilterSeverity(e.target.value);
                  setAlertCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:outline-hidden cursor-pointer"
              >
                <option value="all">{t('incidents:filterAllSeverities')}</option>
                <option value="CRITICAL">{t('incidents:sevCritical')}</option>
                <option value="WARNING">{t('incidents:sevWarning')}</option>
                <option value="INFO">{t('incidents:sevInfo')}</option>
              </select>
            </div>

            {/* Status Filter */}
            <div className="lg:col-span-2">
              <select
                value={filterStatus}
                onChange={e => {
                  setFilterStatus(e.target.value);
                  setAlertCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:outline-hidden cursor-pointer"
              >
                <option value="all">{t('incidents:filterAllStatuses')}</option>
                <option value="ACTIVE">{t('incidents:statusActive')}</option>
                <option value="RESOLVED">{t('incidents:statusResolved')}</option>
                <option value="ACKNOWLEDGED">{t('incidents:statusAcknowledged')}</option>
              </select>
            </div>

            {/* Read / Unread Filter */}
            <div className="lg:col-span-2">
              <select
                value={filterRead}
                onChange={e => {
                  setFilterRead(e.target.value);
                  setAlertCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:outline-hidden cursor-pointer"
              >
                <option value="all">{t('incidents:filterAllRead')}</option>
                <option value="unread">{t('incidents:filterUnreadOnly')}</option>
                <option value="read">{t('incidents:filterReadOnly')}</option>
              </select>
            </div>

            {/* Date Range Filter */}
            <div className="lg:col-span-2">
              <select
                value={filterDateRange}
                onChange={e => {
                  setFilterDateRange(e.target.value);
                  setAlertCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:outline-hidden cursor-pointer"
              >
                <option value="all">{t('incidents:filterAllDates')}</option>
                <option value="today">{t('incidents:filterToday')}</option>
                <option value="7days">{t('incidents:filter7Days')}</option>
                <option value="30days">{t('incidents:filter30Days')}</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-y border-slate-200/80 font-mono text-[10px] text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 font-bold">{t('incidents:thId')}</th>
                  <th className="py-3 px-3 font-bold">{t('incidents:thSeverity')}</th>
                  <th className="py-3 px-3 font-bold">{t('incidents:thType')}</th>
                  <th className="py-3 px-4 font-bold">{t('incidents:thTitleContent')}</th>
                  <th className="py-3 px-3 font-bold">{t('incidents:thSource')}</th>
                  <th className="py-3 px-3 font-bold text-center">{t('incidents:thStatus')}</th>
                  <th className="py-3 px-4 font-bold">{t('incidents:thTime')}</th>
                  <th className="py-3 px-3 font-bold text-center">{t('incidents:thReadState')}</th>
                  <th className="py-3 px-4 font-bold text-right">{t('incidents:thActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingAlerts && alerts.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400 font-medium">
                      <div className="flex items-center justify-center space-x-2">
                        <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                        <span>{t('incidents:loading')}</span>
                      </div>
                    </td>
                  </tr>
                ) : paginatedAlerts.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400 font-medium">
                      {t('incidents:noAlertsFound')}
                    </td>
                  </tr>
                ) : (
                  paginatedAlerts.map(alert => (
                    <tr
                      key={alert.id}
                      onClick={() => handleOpenDetail(alert)}
                      className={`hover:bg-blue-50/40 transition cursor-pointer group ${
                        !alert.readAt ? 'bg-sky-50/20 font-semibold' : ''
                      }`}
                    >
                      {/* ID */}
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-500">#{alert.id}</td>

                      {/* Severity */}
                      <td className="py-3.5 px-3 whitespace-nowrap">{renderSeverityBadge(alert.severity)}</td>

                      {/* Type */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {formatAlertTypeLabel(alert.type, isVI)}
                        </span>
                      </td>

                      {/* Title & Message */}
                      <td className="py-3.5 px-4 max-w-sm">
                        <div className="font-bold text-slate-900 line-clamp-1">{alert.title}</div>
                        <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5 font-normal">
                          {alert.message}
                        </div>
                      </td>

                      {/* Source */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                          {alert.source || 'ROBOT'}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">{renderStatusBadge(alert.status)}</td>

                      {/* Timestamp */}
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {formatDate(alert.createdAt)}
                      </td>

                      {/* Read Toggle */}
                      <td
                        className="py-3.5 px-3 text-center whitespace-nowrap"
                        onClick={e => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={e => handleToggleRead(alert, e)}
                          title={alert.readAt ? t('incidents:btnMarkUnread') : t('incidents:btnMarkRead')}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                            alert.readAt
                              ? 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                              : 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700 shadow-xs'
                          }`}
                        >
                          {alert.readAt ? t('incidents:badgeRead') : t('incidents:badgeUnread')}
                        </button>
                      </td>

                      {/* Actions */}
                      <td
                        className="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={e => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(alert)}
                          className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-lg text-xs font-bold transition flex items-center space-x-1 inline-flex cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{t('incidents:btnViewDetails')}</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-mono">
            <div>
              {t('incidents:paginationShowing')} <strong className="text-slate-900">{paginatedAlerts.length}</strong> / {t('incidents:paginationTotal')}{' '}
              <strong className="text-slate-900">{totalAlerts}</strong> {t('incidents:paginationAlerts')}
            </div>

            <div className="flex items-center space-x-1">
              <button
                type="button"
                disabled={alertCurrentPage <= 1}
                onClick={() => setAlertCurrentPage(p => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1 bg-blue-50 text-blue-700 font-bold rounded-lg border border-blue-200">
                {alertCurrentPage} / {effectiveAlertTotalPages}
              </span>
              <button
                type="button"
                disabled={alertCurrentPage >= effectiveAlertTotalPages}
                onClick={() => setAlertCurrentPage(p => Math.min(effectiveAlertTotalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: NOTIFICATIONS DELIVERY HISTORY
         ========================================================================= */}
      {activeTab === 'notifications' && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden space-y-4">
          {/* Header Controls Bar */}
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">{t('incidents:tabNotifications')}</h2>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                {t('incidents:tabNotificationsSubtitle')}
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <select
                value={notifStatusFilter}
                onChange={e => {
                  setNotifStatusFilter(e.target.value);
                  setNotifCurrentPage(1);
                }}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:outline-hidden cursor-pointer"
              >
                <option value="all">{t('incidents:filterAll')}</option>
                <option value="DELIVERED">{t('incidents:deliveryDelivered')}</option>
                <option value="SENT">{t('incidents:deliverySent')}</option>
                <option value="PENDING">{t('incidents:deliveryPending')}</option>
                <option value="FAILED">{t('incidents:deliveryFailed')}</option>
              </select>

              <button
                type="button"
                onClick={() => loadNotifications(true)}
                disabled={loadingNotifications}
                className="px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingNotifications ? 'animate-spin text-blue-600' : ''}`} />
                <span>{t('incidents:btnRefresh')}</span>
              </button>
            </div>
          </div>

          {/* Notifications Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-y border-slate-200/80 font-mono text-[10px] text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 font-bold">{t('incidents:thRecipientId')}</th>
                  <th className="py-3 px-3 font-bold">{t('incidents:thAlertId')}</th>
                  <th className="py-3 px-4 font-bold">{t('incidents:thTitleContent')}</th>
                  <th className="py-3 px-3 font-bold">{t('incidents:thDeliveryChannel')}</th>
                  <th className="py-3 px-3 font-bold text-center">{t('incidents:thDeliveryStatus')}</th>
                  <th className="py-3 px-4 font-bold">{t('incidents:thSentAt')}</th>
                  <th className="py-3 px-4 font-bold">{t('incidents:thDeliveredAt')}</th>
                  <th className="py-3 px-4 font-bold">{t('incidents:thReadAt')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingNotifications && notifications.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                      <div className="flex items-center justify-center space-x-2">
                        <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                        <span>{t('incidents:loading')}</span>
                      </div>
                    </td>
                  </tr>
                ) : paginatedNotifications.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                      {t('incidents:noNotificationsFound')}
                    </td>
                  </tr>
                ) : (
                  paginatedNotifications.map(item => (
                    <tr key={item.id} className="hover:bg-slate-50 transition">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-500">#{item.id}</td>
                      <td className="py-3.5 px-3 font-mono font-bold text-blue-600">#{item.alertId}</td>
                      <td className="py-3.5 px-4 font-bold text-slate-900 max-w-sm">{item.title}</td>
                      <td className="py-3.5 px-3">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {item.deliveryChannel}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        {renderDeliveryBadge(item.deliveryStatus)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {formatDate(item.sentAt)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {formatDate(item.deliveredAt)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {item.readAt ? (
                          <span className="text-emerald-600 font-bold">{formatDate(item.readAt)}</span>
                        ) : (
                          <span className="text-slate-400 font-normal">{t('incidents:badgeUnread')}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-mono">
            <div>
              {t('incidents:paginationShowing')} <strong className="text-slate-900">{paginatedNotifications.length}</strong> / {t('incidents:paginationTotal')}{' '}
              <strong className="text-slate-900">{totalNotifications}</strong> {t('incidents:paginationNotifications')}
            </div>

            <div className="flex items-center space-x-1">
              <button
                type="button"
                disabled={notifCurrentPage <= 1}
                onClick={() => setNotifCurrentPage(p => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1 bg-blue-50 text-blue-700 font-bold rounded-lg border border-blue-200">
                {notifCurrentPage} / {effectiveNotifTotalPages}
              </span>
              <button
                type="button"
                disabled={notifCurrentPage >= effectiveNotifTotalPages}
                onClick={() => setNotifCurrentPage(p => Math.min(effectiveNotifTotalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ALERT DETAIL & MEDIA MODAL
         ========================================================================= */}
      {selectedAlert && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto animate-in fade-in"
          onClick={() => setSelectedAlert(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-3xl w-full overflow-hidden my-8 space-y-0"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-base font-black text-slate-900">{selectedAlert.title}</h3>
                    {renderSeverityBadge(selectedAlert.severity)}
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    {t('incidents:modalIncidentCode')}: #{selectedAlert.id} • {formatAlertTypeLabel(selectedAlert.type, isVI)} • {formatDate(selectedAlert.createdAt)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedAlert(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              {/* Message Banner */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1.5">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  {t('incidents:modalAlertMessage')}
                </div>
                <p className="text-xs text-slate-800 leading-relaxed font-medium">{selectedAlert.message}</p>
              </div>

              {/* Status & Attributes Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thStatus')}</div>
                  <div className="mt-1">{renderStatusBadge(selectedAlert.status)}</div>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thSource')}</div>
                  <div className="text-xs font-bold text-slate-800 mt-1">{selectedAlert.source || 'ROBOT'}</div>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thReadState')}</div>
                  <div className="text-xs font-bold text-slate-800 mt-1">
                    {selectedAlert.readAt ? (
                      <span className="text-emerald-600 font-bold">{t('incidents:badgeRead')}</span>
                    ) : (
                      <span className="text-rose-600 font-bold">{t('incidents:badgeUnread')}</span>
                    )}
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thTime')}</div>
                  <div className="text-[11px] font-mono font-semibold text-slate-800 mt-1">
                    {formatDate(selectedAlert.createdAt)}
                  </div>
                </div>
              </div>

              {/* Media Attachments Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <ImageIcon className="w-4 h-4 text-slate-600" />
                    <span className="text-xs font-extrabold text-slate-900">{t('incidents:modalSectionMedia')}</span>
                    <span className="text-xs text-slate-400 font-mono">({alertMediaList.length})</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAddMediaModal(true)}
                    className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold transition flex items-center space-x-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('incidents:btnAddMedia')}</span>
                  </button>
                </div>

                {loadingMedia ? (
                  <div className="py-8 text-center text-slate-400 font-medium flex items-center justify-center space-x-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                    <span>{t('incidents:loading')}</span>
                  </div>
                ) : alertMediaList.length === 0 ? (
                  <div className="p-6 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-center text-xs text-slate-500 font-medium">
                    {t('incidents:modalNoMedia')}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {alertMediaList.map(media => (
                      <div
                        key={media.id}
                        className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-2.5 hover:border-slate-300 transition"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-center space-x-2">
                            {media.mediaType === 'VIDEO' ? (
                              <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                                <VideoIcon className="w-4 h-4" />
                              </div>
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                <ImageIcon className="w-4 h-4" />
                              </div>
                            )}
                            <div>
                              <div className="text-xs font-bold text-slate-800 line-clamp-1">{media.fileName}</div>
                              <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                                <span>{media.mediaType} • {((media.fileSize || 0) / 1024).toFixed(1)} KB</span>
                                {media.uploadStatus && (
                                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                    media.uploadStatus === 'AVAILABLE'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : media.uploadStatus === 'FAILED'
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                                  }`}>
                                    {media.uploadStatus}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteMedia(media.id)}
                            title={t('incidents:btnDeleteMedia')}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Real Media Preview for Evidence */}
                        {media.mediaType === 'IMAGE' && media.filePath && (
                          <div className="relative rounded-xl overflow-hidden aspect-video bg-black/5 border border-slate-200">
                            <img
                              src={media.filePath}
                              alt={media.fileName}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          </div>
                        )}
                        {media.mediaType === 'VIDEO' && media.filePath && (
                          <div className="relative rounded-xl overflow-hidden aspect-video bg-black border border-slate-200">
                            <video
                              src={media.filePath}
                              controls
                              className="w-full h-full object-cover"
                              preload="metadata"
                            />
                          </div>
                        )}

                        {media.filePath && (
                          <div className="text-[10px] font-mono text-slate-500 bg-white p-2 rounded-lg border border-slate-200 line-clamp-1 flex items-center justify-between">
                            <span className="truncate">URL: {media.filePath}</span>
                            <a
                              href={media.filePath}
                              target="_blank"
                              rel="noreferrer"
                              className="ml-1 text-blue-600 hover:text-blue-800 shrink-0"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <button
                type="button"
                onClick={e => handleToggleRead(selectedAlert, e)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                  selectedAlert.readAt
                    ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-600/20'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{selectedAlert.readAt ? t('incidents:btnMarkUnread') : t('incidents:btnMarkRead')}</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedAlert(null)}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                {t('incidents:btnClose')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ADD MEDIA METADATA MODAL (POST /api/media)
         ========================================================================= */}
      {showAddMediaModal && selectedAlert && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setShowAddMediaModal(false)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-extrabold text-slate-900">{t('incidents:modalAddMediaTitle')}</h3>
              <button
                type="button"
                onClick={() => setShowAddMediaModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateMedia} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">{t('incidents:modalMediaType')}</label>
                <select
                  value={mediaFormData.mediaType}
                  onChange={e =>
                    setMediaFormData(prev => ({
                      ...prev,
                      mediaType: e.target.value as 'IMAGE' | 'VIDEO',
                      mimeType: e.target.value === 'VIDEO' ? 'video/mp4' : 'image/jpeg'
                    }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 focus:bg-white focus:outline-hidden"
                >
                  <option value="IMAGE">{isVI ? 'Ảnh chụp' : 'Photo'}</option>
                  <option value="VIDEO">{isVI ? 'Video clip' : 'Video clip'}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">{t('incidents:modalMediaFileName')}</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. security_snapshot_20261016.jpg"
                  value={mediaFormData.fileName}
                  onChange={e => setMediaFormData(prev => ({ ...prev, fileName: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">{t('incidents:modalMimeType')}</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. image/jpeg, image/png, video/mp4"
                  value={mediaFormData.mimeType}
                  onChange={e => setMediaFormData(prev => ({ ...prev, mimeType: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">{t('incidents:modalFileSize')}</label>
                  <input
                    type="number"
                    min="1"
                    value={mediaFormData.fileSize}
                    onChange={e => setMediaFormData(prev => ({ ...prev, fileSize: Number(e.target.value) }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono focus:bg-white focus:outline-hidden"
                  />
                </div>

                {mediaFormData.mediaType === 'VIDEO' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">{t('incidents:modalDuration')}</label>
                    <input
                      type="number"
                      min="1"
                      value={mediaFormData.duration}
                      onChange={e => setMediaFormData(prev => ({ ...prev, duration: Number(e.target.value) }))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono focus:bg-white focus:outline-hidden"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">{t('incidents:modalFilePath')}</label>
                <input
                  type="text"
                  placeholder="https://... hoặc /storage/media/..."
                  value={mediaFormData.filePath}
                  onChange={e => setMediaFormData(prev => ({ ...prev, filePath: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:outline-hidden"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddMediaModal(false)}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                >
                  {t('incidents:btnCancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition shadow-md shadow-blue-600/20 cursor-pointer"
                >
                  {t('incidents:btnSaveMedia')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export { IncidentsView as IncidentsPage };
