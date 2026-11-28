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
  MediaResponse,
  ListAlertsParams
} from '../../../services/alertApi';
import { HouseDetail } from '../../../services/houseApi';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';
import { EmergencyStatusPanel } from '../../emergency/EmergencyStatusPanel';
import { isFireSafetyAlert } from '../../emergency/emergencyState';
import { isFireAlertOpen, resolveFireAlertAndAwaitRealtime } from '../../emergency/resolveFireAlert';
import { useHouseEmergency } from '../../emergency/useHouseEmergency';

interface IncidentsViewProps {
  lang?: string;
  selectedHouse?: HouseDetail | null;
  incidents?: any[];
  onResolveIncident?: (id: string) => void;
  onDispatchRobot?: (incident: any) => void;
  initialAlertId?: number | null;
  onClearInitialAlertId?: () => void;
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
  return { list: fallback, total: fallback.length, pages: Math.max(1, Math.ceil(fallback.length / 24)) };
};

/** Human-readable alert type for Nhật ký sự cố badges. */
const formatAlertTypeLabel = (type: string, vi: boolean): string => {
  const key = (type || '').toUpperCase();
  if (key === 'UNKNOWN_PERSON') return vi ? 'Người lạ' : 'Stranger';
  if (key === 'FIRE_DETECTED' || key === 'FIRE') return vi ? 'Cháy' : 'Fire';
  if (key === 'SMOKE_DETECTED' || key === 'SMOKE') return vi ? 'Khói' : 'Smoke';
  if (key === 'TEMPERATURE' || key === 'HIGH_TEMPERATURE') return vi ? 'Nhiệt độ cao' : 'High Temperature';
  if (key === 'GAS' || key === 'GAS_LEAK') return vi ? 'Khí Gas' : 'Gas Leak';
  if (key === 'INTRUSION') return vi ? 'Xâm nhập' : 'Intrusion';
  if (key === 'OBSTACLE') return vi ? 'Vật cản' : 'Obstacle';
  if (key === 'SENSOR_ANOMALY') return vi ? 'Bất thường cảm biến' : 'Sensor Anomaly';
  if (key === 'ROBOT_STATUS') return vi ? 'Trạng thái robot' : 'Robot Status';
  if (key === 'SYSTEM') return vi ? 'Hệ thống' : 'System';
  return type || '—';
};

const formatSourceLabel = (source?: string, vi = true): string => {
  const s = (source || '').toUpperCase();
  if (s === 'ROBOT') return vi ? 'Robot tuần tra' : 'Patrol Robot';
  if (s === 'SENSOR') return vi ? 'Cảm biến môi trường' : 'Sensor';
  if (s === 'SYSTEM') return vi ? 'Hệ thống tự động' : 'System';
  if (s === 'MANUAL') return vi ? 'Người dùng' : 'Manual';
  return source || (vi ? 'Robot tuần tra' : 'Patrol Robot');
};

const formatUploadStatusLabel = (status?: string, vi = true): string => {
  const s = (status || '').toUpperCase();
  if (s === 'AVAILABLE') return vi ? 'Đã lưu trữ' : 'Available';
  if (s === 'PENDING' || s === 'UPLOADING') return vi ? 'Đang tải lên' : 'Uploading';
  if (s === 'FAILED') return vi ? 'Lỗi tải lên' : 'Upload Failed';
  if (s === 'MISSING') return vi ? 'Chưa có tệp' : 'File Missing';
  return status || '';
};

interface IncidentPageCacheEntry<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
}
const incidentsAlertPageCache = new Map<string, IncidentPageCacheEntry<AlertResponse>>();
const cardThumbnailCache = new Map<number, string>();
const mediaPlayableUrlCache = new Map<number, string>();

function clearIncidentsCachesForHouse(houseId: number | undefined) {
  const prefix = `${houseId || 'default'}_`;
  for (const key of [...incidentsAlertPageCache.keys()]) {
    if (key.startsWith(prefix)) incidentsAlertPageCache.delete(key);
  }
}

const AlertCardThumbnail: React.FC<{ alert: AlertResponse; isVI: boolean }> = ({ alert, isVI }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(() => {
    const cached = cardThumbnailCache.get(alert.id);
    if (cached && cached !== 'NONE') return cached;
    const sample = SAMPLE_MEDIA_MAP[alert.id]?.find(m => m.mediaType === 'IMAGE') || SAMPLE_MEDIA_MAP[alert.id]?.[0];
    if (sample?.thumbnailPath || sample?.filePath) return sample.thumbnailPath || sample.filePath || null;
    return null;
  });
  const [isVideo, setIsVideo] = useState<boolean>(() => {
    const items = alert.evidence;
    if (items && items.length > 0) {
      return items.every(ev => ev.mediaType === 'VIDEO');
    }
    return false;
  });

  useEffect(() => {
    let active = true;
    const cached = cardThumbnailCache.get(alert.id);
    // 'NONE' must not permanently block retry — JPEG often becomes AVAILABLE after alert.created.
    if (cached && cached !== 'NONE') {
      setThumbUrl(cached);
      return;
    }

    const resolveThumb = async () => {
      try {
        const items = alert.evidence;
        if (items && items.length > 0) {
          const imgEv = items.find(ev => ev.mediaType === 'IMAGE') || items[0];
          if (imgEv.mediaType === 'VIDEO' && active) {
            setIsVideo(true);
          }
          if (imgEv.thumbnailUrl && /^https?:\/\/|^data:|^blob:/i.test(imgEv.thumbnailUrl)) {
            cardThumbnailCache.set(alert.id, imgEv.thumbnailUrl);
            if (active) setThumbUrl(imgEv.thumbnailUrl);
            return;
          }
          const status = (imgEv.uploadStatus || '').toUpperCase();
          if (status === 'PENDING' || status === 'UPLOADING') {
            // Do not cache failure — silent refresh / evidence update will retry.
            cardThumbnailCache.delete(alert.id);
            return;
          }
          if (status === 'AVAILABLE' || !status) {
            const url = await alertApi.resolveMediaPlayableUrl(imgEv.mediaId);
            cardThumbnailCache.set(alert.id, url);
            if (active) setThumbUrl(url);
            return;
          }
          // FAILED / UNAVAILABLE: show placeholder but allow later evidence attach to retry.
          cardThumbnailCache.delete(alert.id);
          return;
        }

        if (Object.prototype.hasOwnProperty.call(SAMPLE_MEDIA_MAP, alert.id)) {
          const sample = SAMPLE_MEDIA_MAP[alert.id]?.[0];
          const url = sample?.thumbnailPath || sample?.filePath;
          if (url) {
            cardThumbnailCache.set(alert.id, url);
            if (active) setThumbUrl(url);
            return;
          }
        }

        if (alert.evidence === undefined || alert.evidence.length === 0) {
          const mediaList = await alertApi.listMediaByAlert(alert.id);
          if (mediaList && mediaList.length > 0) {
            const img = mediaList.find(m => m.mediaType === 'IMAGE') || mediaList[0];
            if (img.mediaType === 'VIDEO' && active) setIsVideo(true);
            if (img.filePath && /^https?:\/\/|^data:|^blob:/i.test(img.filePath)) {
              cardThumbnailCache.set(alert.id, img.filePath);
              if (active) setThumbUrl(img.filePath);
              return;
            }
            const st = (img.uploadStatus || '').toUpperCase();
            if (st === 'PENDING' || st === 'UPLOADING') {
              cardThumbnailCache.delete(alert.id);
              return;
            }
            if (st === 'AVAILABLE' || !st) {
              const url = await alertApi.resolveMediaPlayableUrl(img.id);
              cardThumbnailCache.set(alert.id, url);
              if (active) setThumbUrl(url);
              return;
            }
          }
        }
        cardThumbnailCache.delete(alert.id);
      } catch {
        cardThumbnailCache.delete(alert.id);
      }
    };

    resolveThumb();
    return () => { active = false; };
  }, [alert.id, alert.evidence]);

  // When JPEG upload finishes after alert.created, refresh evidence so the card gets a real thumb.
  useEffect(() => {
    const pending = (alert.evidence || []).some(ev => {
      const s = (ev.uploadStatus || '').toUpperCase();
      return s === 'PENDING' || s === 'UPLOADING';
    });
    if (!pending || thumbUrl) return;
    let attempts = 0;
    const timer = window.setInterval(async () => {
      attempts += 1;
      if (attempts > 12) {
        window.clearInterval(timer);
        return;
      }
      try {
        const mediaList = await alertApi.listMediaByAlert(alert.id);
        const img = mediaList.find(m => m.mediaType === 'IMAGE' && (m.uploadStatus === 'AVAILABLE' || !m.uploadStatus));
        if (!img) return;
        const url = img.filePath && /^https?:\/\/|^data:|^blob:/i.test(img.filePath)
          ? img.filePath
          : await alertApi.resolveMediaPlayableUrl(img.id);
        cardThumbnailCache.set(alert.id, url);
        setThumbUrl(url);
        window.clearInterval(timer);
      } catch {
        /* keep placeholder until next attempt */
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [alert.id, alert.evidence, thumbUrl]);

  if (thumbUrl && !isVideo) {
    return (
      <img
        src={thumbUrl}
        alt={alert.title}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        loading="lazy"
      />
    );
  }

  if (thumbUrl && isVideo) {
    return (
      <div className="relative w-full h-full bg-slate-900">
        <video
          src={thumbUrl}
          className="w-full h-full object-cover opacity-85"
          muted
          preload="metadata"
        />
        <div className="absolute inset-0 flex items-center justify-center bg-black/25">
          <div className="w-10 h-10 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-lg">
            <VideoIcon className="w-5 h-5" />
          </div>
        </div>
      </div>
    );
  }

  const sev = (alert.severity || '').toUpperCase();
  const isCritical = sev === 'CRITICAL' || sev === 'DANGER';
  const isWarning = sev === 'WARNING';
  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-center p-4 ${
        isCritical
          ? 'bg-linear-to-br from-rose-50 via-red-50 to-orange-50 text-rose-400'
          : isWarning
          ? 'bg-linear-to-br from-amber-50 via-yellow-50 to-orange-50 text-amber-400'
          : 'bg-linear-to-br from-slate-50 via-sky-50 to-blue-50 text-sky-400'
      }`}
    >
      {isCritical ? (
        <ShieldAlert className="w-9 h-9 mb-1.5 opacity-80" />
      ) : isWarning ? (
        <AlertTriangle className="w-9 h-9 mb-1.5 opacity-80" />
      ) : (
        <Info className="w-9 h-9 mb-1.5 opacity-80" />
      )}
      <span className="text-[10px] font-semibold text-slate-400">
        {isVI ? 'Cảnh báo từ hệ thống' : 'System alert'}
      </span>
    </div>
  );
};

export const IncidentsView: React.FC<IncidentsViewProps> = ({
  selectedHouse,
  initialAlertId,
  onClearInitialAlertId,
  onResolveIncident,
}) => {
  const { t, isVI } = useAppTranslation();
  const currentHouseId = selectedHouse?.house?.houseId;
  const isOwner = selectedHouse?.membership?.role === 'OWNER';
  const { snapshot: houseEmergency, refresh: refreshEmergency } = useHouseEmergency(currentHouseId ?? null);
  const [resolveBusy, setResolveBusy] = useState(false);
  const [resolvePendingRealtime, setResolvePendingRealtime] = useState(false);

  // Cache-first initial state to eliminate blank screen and loading delay
  const [alerts, setAlerts] = useState<AlertResponse[]>(() => getInitialAlertsCache(currentHouseId).list);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [totalAlerts, setTotalAlerts] = useState(() => getInitialAlertsCache(currentHouseId).total);
  const [alertTotalPages, setAlertTotalPages] = useState(() => getInitialAlertsCache(currentHouseId).pages);
  const [alertCurrentPage, setAlertCurrentPage] = useState(1); // 1-indexed for UI
  const pageSize = 24;

  // Alerts Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSeverity, setFilterSeverity] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterRead, setFilterRead] = useState<string>('all');
  const [filterDateRange, setFilterDateRange] = useState<string>('all');

  // Modal / Detail States
  const [selectedAlert, setSelectedAlert] = useState<AlertResponse | null>(null);
  const [alertMediaList, setAlertMediaList] = useState<MediaResponse[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);

  useEffect(() => {
    if (initialAlertId) {
      alertApi.getAlert(initialAlertId)
        .then(alert => {
          setSelectedAlert(alert);
          loadMediaForAlert(alert);
          onClearInitialAlertId?.();
        })
        .catch(() => {
          const found = alerts.find(a => a.id === initialAlertId);
          if (found) {
            setSelectedAlert(found);
            loadMediaForAlert(found);
          }
          onClearInitialAlertId?.();
        });
    }
  }, [initialAlertId, alerts, onClearInitialAlertId]);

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
    const initialA = getInitialAlertsCache(currentHouseId);
    setAlerts(initialA.list);
    setTotalAlerts(initialA.total);
    setAlertTotalPages(initialA.pages);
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

  // Load initial data
  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  // Realtime alerts sync: created, read, read_all, deleted
  useEffect(() => {
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (!detail) return;
      if (currentHouseId != null && detail.houseId !== currentHouseId) return;

      if (detail.eventType === 'alert.deleted') {
        clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
        const rawIds = detail.data?.alertIds;
        const deletedIds = Array.isArray(rawIds) ? rawIds.map(Number) : [];
        if (selectedAlert && deletedIds.includes(Number(selectedAlert.id))) {
          setSelectedAlert(null);
        }
        void loadAlerts(true);
        return;
      }

      if (detail.eventType === 'alert.created') {
        clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
        void loadAlerts(false);
        return;
      }

      if (detail.eventType === 'alert.updated') {
        const alertId = Number(detail.data?.alertId);
        if (!Number.isFinite(alertId)) return;
        const severity = detail.data?.severity != null ? String(detail.data.severity) : undefined;
        const title = detail.data?.title != null ? String(detail.data.title) : undefined;
        const message = detail.data?.message != null ? String(detail.data.message) : undefined;
        const status = detail.data?.status != null ? String(detail.data.status) : undefined;
        const zoneNameSnapshot = detail.data?.zoneNameSnapshot != null ? String(detail.data.zoneNameSnapshot) : undefined;
        const locationStatus = detail.data?.locationStatus != null ? String(detail.data.locationStatus) : undefined;
        const category = detail.data?.category != null ? String(detail.data.category) : undefined;
        const positionX = detail.data?.positionX != null ? Number(detail.data.positionX) : undefined;
        const positionY = detail.data?.positionY != null ? Number(detail.data.positionY) : undefined;
        const patch = (a: AlertResponse): AlertResponse => ({
          ...a,
          ...(severity !== undefined ? { severity } : {}),
          ...(title !== undefined ? { title } : {}),
          ...(message !== undefined ? { message } : {}),
          ...(status !== undefined ? { status } : {}),
          ...(zoneNameSnapshot !== undefined ? { zoneNameSnapshot } : {}),
          ...(locationStatus !== undefined ? { locationStatus } : {}),
          ...(category !== undefined ? { category } : {}),
          ...(positionX !== undefined && Number.isFinite(positionX) ? { positionX } : {}),
          ...(positionY !== undefined && Number.isFinite(positionY) ? { positionY } : {}),
        });
        setAlerts(prev => {
          const idx = prev.findIndex(a => a.id === alertId);
          if (idx < 0) {
            clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
            void loadAlerts(false);
            return prev;
          }
          return prev.map(a => (a.id === alertId ? patch(a) : a));
        });
        setSelectedAlert(prev => {
          if (!prev || prev.id !== alertId) return prev;
          // Refresh detail so severity history stays in sync with REST.
          void alertApi.getAlert(alertId).then(fresh => setSelectedAlert(fresh)).catch(() => undefined);
          return patch(prev);
        });
        clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
        return;
      }

      if (detail.eventType === 'alert.read') {
        const alertId = Number(detail.data?.alertId);
        const isRead = Boolean(detail.data?.read);
        const readAt = isRead ? (String(detail.data?.readAt || '') || new Date().toISOString()) : null;
        if (Number.isFinite(alertId)) {
          setAlerts(prev => prev.map(a => (a.id === alertId ? { ...a, readAt } : a)));
          setSelectedAlert(prev => (prev && prev.id === alertId ? { ...prev, readAt } : prev));
        }
        clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
        return;
      }

      if (detail.eventType === 'alert.read_all') {
        const readAt = String(detail.data?.readAt || '') || new Date().toISOString();
        setAlerts(prev => prev.map(a => ({ ...a, readAt: a.readAt || readAt })));
        setSelectedAlert(prev => (prev ? { ...prev, readAt: prev.readAt || readAt } : prev));
        clearIncidentsCachesForHouse(currentHouseId ?? detail.houseId);
      }
    };
    window.addEventListener(REALTIME_EVENT, onRealtime);
    return () => window.removeEventListener(REALTIME_EVENT, onRealtime);
  }, [currentHouseId, loadAlerts, selectedAlert]);

  const enrichMediaPlayableUrls = async (media: MediaResponse[]): Promise<MediaResponse[]> => {
    return Promise.all(
      media.map(async (m) => {
        if (m.filePath && /^https?:\/\/|^data:|^blob:/i.test(m.filePath)) {
          return m;
        }
        const cachedUrl = mediaPlayableUrlCache.get(m.id);
        if (cachedUrl) {
          return { ...m, filePath: cachedUrl };
        }
        if (m.uploadStatus === 'AVAILABLE' || !m.uploadStatus) {
          try {
            const resolvedUrl = await alertApi.resolveMediaPlayableUrl(m);
            mediaPlayableUrlCache.set(m.id, resolvedUrl);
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
      filePath: ev.contentUrl || ev.thumbnailUrl || undefined,
      thumbnailPath: ev.thumbnailUrl || undefined,
      alertId: alert.id,
      capturedAt: ev.capturedAt || null,
      createdAt: ev.capturedAt || alert.createdAt,
      uploadStatus: (ev.uploadStatus || 'PENDING') as MediaResponse['uploadStatus'],
    }));
  };

  // Fetch Media for Selected Alert — prefer alert.evidence (Phase-1), then /api/media/alert/{id}
  const loadMediaForAlert = async (alert: AlertResponse, silent = false) => {
    if (!silent) {
      setLoadingMedia(true);
    }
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
      if (!silent) {
        setAlertMediaList(isDemoSeed ? (SAMPLE_MEDIA_MAP[alertId] || []) : []);
      }
    } finally {
      if (!silent) {
        setLoadingMedia(false);
      }
    }
  };

  // Open Alert Details & auto-mark as read
  const handleOpenDetail = async (alert: AlertResponse) => {
    const nowIso = new Date().toISOString();
    const wasUnread = !alert.readAt;
    const optimisticAlert = wasUnread ? { ...alert, readAt: nowIso } : alert;
    setActiveMediaIndex(0);
    setSelectedAlert(optimisticAlert);
    loadMediaForAlert(optimisticAlert);

    if (wasUnread) {
      setAlerts(prev => prev.map(a => (a.id === alert.id ? { ...a, readAt: nowIso } : a)));
      try {
        const updated = await alertApi.markAlertRead(alert.id);
        const confirmedReadAt = updated.readAt || nowIso;
        setAlerts(prev => prev.map(a => (a.id === alert.id ? { ...a, readAt: confirmedReadAt } : a)));
        setSelectedAlert(prev => (prev && prev.id === alert.id ? { ...prev, readAt: confirmedReadAt } : prev));
        window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      } catch {
        /* keep optimistic state or let next refresh sync */
      }
    }
  };

  const hasPendingMedia = useMemo(
    () => alertMediaList.some((m) => m.uploadStatus === 'PENDING' || m.uploadStatus === 'UPLOADING'),
    [alertMediaList]
  );

  // Alert-first: while evidence is PENDING/UPLOADING, silently refresh up to 15 times (60s) without flashing loader.
  useEffect(() => {
    if (!selectedAlert || !hasPendingMedia) return;
    let attempts = 0;
    const maxAttempts = 15;
    const timer = window.setInterval(async () => {
      attempts += 1;
      if (attempts > maxAttempts) {
        window.clearInterval(timer);
        return;
      }
      try {
        const fresh = await alertApi.getAlert(selectedAlert.id);
        setSelectedAlert((prev) => (prev && prev.id === fresh.id ? { ...prev, ...fresh } : prev));
        await loadMediaForAlert(fresh, true);
      } catch {
        /* keep showing last known PENDING state */
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [selectedAlert?.id, hasPendingMedia]);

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
    try {
      await alertApi.markAllAlertsRead(currentHouseId ?? undefined);
      showToast(t('incidents:toastReadSuccess'));
      window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      loadAlerts();
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi cập nhật trạng thái.', true);
    }
  };

  const handleResolveFire = async () => {
    if (!selectedAlert || !currentHouseId || !isOwner) return;
    if (!isFireSafetyAlert(selectedAlert) || !isFireAlertOpen(selectedAlert)) return;
    const confirmed = window.confirm(
      isVI
        ? 'Tôi xác nhận đã xử lý sự cố cháy và kiểm tra khu vực an toàn. Robot chỉ được khôi phục khi hệ thống xác nhận qua realtime.'
        : 'I confirm the fire is handled and the area is checked. The robot resumes only after realtime confirmation.',
    );
    if (!confirmed) return;
    setResolveBusy(true);
    setResolvePendingRealtime(false);
    try {
      const result = await resolveFireAlertAndAwaitRealtime(selectedAlert.id, currentHouseId, {
        missionIdHint: houseEmergency?.missionId ?? null,
      });
      setSelectedAlert(result.alert);
      setAlerts((prev) => prev.map((a) => (a.id === result.alert.id ? { ...a, ...result.alert } : a)));
      if (result.outcome === 'resolve_pending_realtime' || result.outcome === 'timeout') {
        setResolvePendingRealtime(true);
        showToast(
          isVI
            ? 'Đã gửi xác nhận — đang chờ robot/nhiệm vụ cập nhật qua realtime…'
            : 'Resolve submitted — waiting for realtime mission/robot update…',
        );
      } else {
        showToast(isVI ? 'Sự cố đã được xác nhận xử lý.' : 'Incident marked resolved.');
      }
      onResolveIncident?.(String(selectedAlert.id));
      refreshEmergency();
      window.dispatchEvent(new CustomEvent('hsmibot:alerts-updated'));
      void loadAlerts(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Không thể xác nhận xử lý sự cố.', true);
    } finally {
      setResolveBusy(false);
    }
  };

  const linkedEmergency = useMemo(() => {
    if (!selectedAlert || !houseEmergency?.parsed?.active) return null;
    const em = houseEmergency.parsed.emergency;
    if (em?.alertId === selectedAlert.id) return houseEmergency;
    if (em?.alertIds?.includes(selectedAlert.id)) return houseEmergency;
    return null;
  }, [selectedAlert, houseEmergency]);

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

  // Effective pages
  const effectiveAlertTotalPages = totalAlerts > alerts.length ? alertTotalPages : Math.max(1, Math.ceil(displayAlerts.length / pageSize));

  // Paginated display list for alerts (24 cards per page: 4x6 grid)
  const paginatedAlerts = useMemo(() => {
    if (totalAlerts > alerts.length) {
      return displayAlerts;
    }
    const start = (alertCurrentPage - 1) * pageSize;
    return displayAlerts.slice(start, start + pageSize);
  }, [displayAlerts, alertCurrentPage, pageSize, totalAlerts, alerts.length]);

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
          CRITICAL
        </span>
      );
    }
    if (s === 'HIGH') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-500/10 text-orange-800 border border-orange-300">
          <AlertTriangle className="w-3 h-3 mr-1 text-orange-600" />
          HIGH
        </span>
      );
    }
    if (s === 'WARNING') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-800 border border-amber-300">
          <AlertTriangle className="w-3 h-3 mr-1 text-amber-600" />
          WARNING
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

  const locationLabel = (alert: AlertResponse) => {
    const name = alert.zoneNameSnapshot || alert.location?.zoneName;
    if (name) return isVI ? `Khu vực robot ghi nhận: ${name}` : `Robot-recorded area: ${name}`;
    if (alert.locationStatus === 'UNNAMED') {
      return isVI ? 'Khu vực robot ghi nhận: khu vực chưa được đặt tên' : 'Robot-recorded area: unnamed';
    }
    if (alert.locationStatus === 'UNKNOWN' || (!name && alert.positionX == null)) {
      return isVI ? 'Khu vực robot ghi nhận: chưa xác định' : 'Robot-recorded area: unknown';
    }
    return isVI ? 'Khu vực robot ghi nhận: khu vực chưa được đặt tên' : 'Robot-recorded area: unnamed';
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

      <h1 className="sr-only">{t('incidents:pageTitle')}</h1>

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
          ALERTS CARD GRID (24 cards / page: 4x6)
         ========================================================================= */}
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
                <option value="HIGH">HIGH</option>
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

          {/* 4x6 Card Grid (24 cards / page) */}
          <div className="px-5 pb-2">
            {loadingAlerts && alerts.length === 0 ? (
              <div className="py-16 text-center text-slate-400 font-medium">
                <div className="flex items-center justify-center space-x-2">
                  <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                  <span>{t('incidents:loading')}</span>
                </div>
              </div>
            ) : paginatedAlerts.length === 0 ? (
              <div className="py-16 text-center text-slate-400 font-medium bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                {t('incidents:noAlertsFound')}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {paginatedAlerts.map(alert => {
                  const isUnread = !alert.readAt;
                  return (
                    <div
                      key={alert.id}
                      onClick={() => handleOpenDetail(alert)}
                      className={`group rounded-2xl border overflow-hidden flex flex-col justify-between transition-all duration-200 cursor-pointer hover:shadow-lg hover:-translate-y-0.5 ${
                        isUnread
                          ? 'bg-sky-50/30 border-blue-300 ring-1 ring-blue-500/20 shadow-xs'
                          : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                      }`}
                    >
                      {/* Top Image Preview */}
                      <div className="relative aspect-video w-full overflow-hidden bg-slate-100 border-b border-slate-100">
                        <AlertCardThumbnail alert={alert} isVI={isVI} />

                        {/* Top-Left: Severity */}
                        <div className="absolute top-2.5 left-2.5 z-10 shadow-xs">
                          {renderSeverityBadge(alert.severity)}
                        </div>

                        {/* Top-Right: Unread / Read pill */}
                        <div
                          className="absolute top-2.5 right-2.5 z-10"
                          onClick={e => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={e => handleToggleRead(alert, e)}
                            title={isUnread ? t('incidents:btnMarkRead') : t('incidents:btnMarkUnread')}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shadow-xs transition cursor-pointer flex items-center space-x-1 ${
                              isUnread
                                ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                                : 'bg-white/90 backdrop-blur-xs text-slate-600 border-slate-200 hover:bg-white'
                            }`}
                          >
                            {isUnread && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                            <span>{isUnread ? t('incidents:badgeUnread') : t('incidents:badgeRead')}</span>
                          </button>
                        </div>

                        {/* Bottom-Left: Alert Type */}
                        <div className="absolute bottom-2 left-2.5 z-10">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/75 backdrop-blur-xs text-white shadow-xs">
                            {formatAlertTypeLabel(alert.type, isVI)}
                          </span>
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
                        <div className="space-y-1">
                          <h3 className="text-xs font-extrabold text-slate-900 line-clamp-1 group-hover:text-blue-700 transition-colors">
                            {alert.title}
                          </h3>
                          <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                            {alert.message}
                          </p>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-slate-100">
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold truncate max-w-[52%]">
                              {formatSourceLabel(alert.source, isVI)}
                            </span>
                            <span className="font-mono text-slate-400 flex items-center space-x-1 shrink-0">
                              <Clock className="w-3 h-3" />
                              <span>{formatDate(alert.createdAt)}</span>
                            </span>
                          </div>
                          {(alert.zoneNameSnapshot || alert.location?.zoneName || alert.locationStatus) && (
                            <div className="text-[10px] text-slate-500 truncate" title={locationLabel(alert)}>
                              {alert.zoneNameSnapshot || alert.location?.zoneName
                                || (alert.locationStatus === 'UNNAMED'
                                  ? (isVI ? 'Khu vực chưa đặt tên' : 'Unnamed area')
                                  : (isVI ? 'Khu vực chưa xác định' : 'Area unknown'))}
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-1">
                            {renderStatusBadge(alert.status)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pagination */}
          <div className="p-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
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
              <span className="px-3 py-1 bg-blue-50 text-blue-700 font-bold rounded-lg border border-blue-200 font-mono">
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

      {/* =========================================================================
          ALERT DETAIL & MEDIA MODAL (MODERN 2-COLUMN SPLIT-VIEW)
         ========================================================================= */}
      {selectedAlert && (() => {
        const safeIndex = Math.min(activeMediaIndex, Math.max(0, alertMediaList.length - 1));
        const activeMedia = alertMediaList[safeIndex];
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto animate-in fade-in"
            onClick={() => setSelectedAlert(null)}
          >
            <div
              className="bg-white rounded-3xl border border-slate-200/80 shadow-2xl max-w-4xl w-full overflow-hidden my-4 grid grid-cols-1 md:grid-cols-12"
              onClick={e => e.stopPropagation()}
            >
              {/* LEFT COLUMN: Visual Evidence Showcase */}
              <div className="md:col-span-7 bg-slate-950 flex flex-col justify-between relative min-h-[280px] md:min-h-[460px]">
                {/* Top Overlay Bar */}
                <div className="absolute top-3.5 left-3.5 right-3.5 z-10 flex items-center justify-between pointer-events-none">
                  <div className="flex items-center space-x-2 pointer-events-auto">
                    {activeMedia && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-900/75 backdrop-blur-md text-white border border-white/15 flex items-center space-x-1.5">
                        {activeMedia.mediaType === 'VIDEO' ? (
                          <VideoIcon className="w-3.5 h-3.5 text-sky-400" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        <span>{activeMedia.mediaType === 'VIDEO' ? 'Video' : (isVI ? 'Hình ảnh bằng chứng' : 'Photo evidence')}</span>
                      </span>
                    )}
                    {activeMedia?.uploadStatus && activeMedia.uploadStatus !== 'AVAILABLE' && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border backdrop-blur-md ${
                        activeMedia.uploadStatus === 'FAILED'
                          ? 'bg-rose-500/80 text-white border-rose-400'
                          : 'bg-amber-500/80 text-white border-amber-400'
                      }`}>
                        {formatUploadStatusLabel(activeMedia.uploadStatus, isVI)}
                      </span>
                    )}
                  </div>

                  {activeMedia && (
                    <div className="flex items-center space-x-1.5 pointer-events-auto">
                      {activeMedia.mediaType === 'IMAGE' && activeMedia.filePath && (
                        <button
                          type="button"
                          onClick={() => setLightboxImage({ url: activeMedia.filePath!, title: selectedAlert.title })}
                          className="px-2.5 py-1 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white text-[11px] font-bold border border-white/15 flex items-center space-x-1 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{isVI ? 'Phóng to' : 'Zoom'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          handleDeleteMedia(activeMedia.id);
                          setActiveMediaIndex(0);
                        }}
                        title={t('incidents:btnDeleteMedia')}
                        className="p-1.5 rounded-full bg-slate-900/75 hover:bg-rose-600 text-slate-300 hover:text-white border border-white/15 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Main Media Display */}
                <div className="flex-1 flex items-center justify-center p-3">
                  {loadingMedia ? (
                    <div className="flex flex-col items-center space-y-2 text-slate-400 text-xs">
                      <RefreshCw className="w-6 h-6 animate-spin text-blue-400" />
                      <span>{t('incidents:loading')}</span>
                    </div>
                  ) : !activeMedia || !activeMedia.filePath ? (
                    <div className="flex flex-col items-center justify-center text-center p-8 space-y-3">
                      <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-400">
                        <ImageIcon className="w-8 h-8 opacity-60" />
                      </div>
                      <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                        {t('incidents:modalNoMedia')}
                      </p>
                    </div>
                  ) : activeMedia.mediaType === 'VIDEO' ? (
                    <video
                      src={activeMedia.filePath}
                      controls
                      className="w-full max-h-[400px] rounded-2xl object-contain bg-black"
                      preload="metadata"
                    />
                  ) : (
                    <div
                      onClick={() => setLightboxImage({ url: activeMedia.filePath!, title: selectedAlert.title })}
                      className="w-full h-full flex items-center justify-center cursor-zoom-in group/hero"
                      title={isVI ? 'Nhấn để phóng to ảnh' : 'Click to enlarge'}
                    >
                      <img
                        src={activeMedia.filePath}
                        alt={selectedAlert.title}
                        className="w-full max-h-[400px] object-contain rounded-2xl group-hover/hero:scale-[1.02] transition-transform duration-300"
                      />
                    </div>
                  )}
                </div>

                {/* Thumbnail Strip (if multiple attachments) */}
                {alertMediaList.length > 1 && (
                  <div className="px-4 pb-3.5 pt-2 border-t border-white/10 flex items-center space-x-2 overflow-x-auto">
                    {alertMediaList.map((m, idx) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setActiveMediaIndex(idx)}
                        className={`relative w-14 h-10 rounded-lg overflow-hidden border-2 shrink-0 transition cursor-pointer ${
                          idx === safeIndex ? 'border-blue-500 ring-2 ring-blue-500/40' : 'border-white/15 opacity-60 hover:opacity-100'
                        }`}
                      >
                        {m.mediaType === 'IMAGE' && m.filePath ? (
                          <img src={m.filePath} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full bg-slate-800 flex items-center justify-center text-white">
                            <VideoIcon className="w-4 h-4" />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: Clean Alert Details */}
              <div className="md:col-span-5 flex flex-col justify-between bg-white">
                <div className="p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[75vh]">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {renderSeverityBadge(selectedAlert.severity)}
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                          {formatAlertTypeLabel(selectedAlert.type, isVI)}
                        </span>
                      </div>
                      <h3 className="text-lg font-extrabold text-slate-900 leading-snug">
                        {selectedAlert.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedAlert(null)}
                      className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Message */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      {t('incidents:modalAlertMessage')}
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed font-medium">
                      {selectedAlert.message}
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-orange-50/70 border border-orange-200/80">
                    <div className="text-[10px] font-bold text-orange-700/70 uppercase tracking-wider">
                      {isVI ? 'Khu vực' : 'Location'}
                    </div>
                    <div className="text-xs font-semibold text-slate-800 mt-1.5">{locationLabel(selectedAlert)}</div>
                    {selectedAlert.positionX != null && selectedAlert.positionY != null && (
                      <div className="text-[10px] font-mono text-slate-500 mt-1">
                        x={Number(selectedAlert.positionX).toFixed(2)} m, y={Number(selectedAlert.positionY).toFixed(2)} m
                      </div>
                    )}
                  </div>

                  {/* 2x2 Info Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thStatus')}</div>
                      <div className="mt-1.5">{renderStatusBadge(selectedAlert.status)}</div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thSource')}</div>
                      <div className="text-xs font-bold text-slate-800 mt-1.5">
                        {formatSourceLabel(selectedAlert.source, isVI)}
                        {selectedAlert.category ? ` · ${selectedAlert.category}` : ''}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thTime')}</div>
                      <div className="text-[11px] font-mono font-semibold text-slate-800 mt-1.5">
                        {formatDate(selectedAlert.firstDetectedAt || selectedAlert.createdAt)}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">{t('incidents:thReadState')}</div>
                      <div className="text-xs font-bold mt-1.5">
                        {selectedAlert.readAt ? (
                          <span className="text-emerald-600">{t('incidents:badgeRead')}</span>
                        ) : (
                          <span className="text-rose-600">{t('incidents:badgeUnread')}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {linkedEmergency && (
                    <EmergencyStatusPanel
                      vi={isVI}
                      parsed={linkedEmergency.parsed}
                      missionStatus={linkedEmergency.missionStatus}
                      resolvePending={resolvePendingRealtime}
                    />
                  )}

                  {!!selectedAlert.severityHistory?.length && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {isVI ? 'Lịch sử mức độ' : 'Severity history'}
                      </div>
                      <ul className="space-y-2">
                        {selectedAlert.severityHistory.map((h, i) => (
                          <li key={`${h.changedAt}-${i}`} className="text-xs text-slate-700">
                            <span className="font-mono text-[10px] text-slate-500 mr-2">
                              {formatDate(h.changedAt)}
                            </span>
                            <span className="font-bold">{h.previousSeverity ? `${h.previousSeverity} → ` : ''}{h.newSeverity}</span>
                            <span className="text-slate-500"> — {h.reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-end gap-2">
                  {isOwner && selectedAlert && isFireSafetyAlert(selectedAlert) && isFireAlertOpen(selectedAlert) && (
                    <button
                      type="button"
                      disabled={resolveBusy}
                      onClick={() => void handleResolveFire()}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
                    >
                      {resolveBusy
                        ? (isVI ? 'Đang xác nhận…' : 'Confirming…')
                        : (isVI ? 'Đã xử lý sự cố & kiểm tra khu vực' : 'Incident handled & area checked')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedAlert(null)}
                    className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
                  >
                    {t('incidents:btnClose')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* =========================================================================
          FULLSCREEN IMAGE LIGHTBOX
         ========================================================================= */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8 animate-in fade-in"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-5 right-5 p-2.5 rounded-full bg-white/10 hover:bg-white/25 text-white transition cursor-pointer"
            title={t('incidents:btnClose')}
          >
            <X className="w-6 h-6" />
          </button>
          <div
            className="max-w-5xl max-h-[90vh] flex flex-col items-center space-y-3"
            onClick={e => e.stopPropagation()}
          >
            <img
              src={lightboxImage.url}
              alt={lightboxImage.title}
              className="max-w-full max-h-[82vh] object-contain rounded-2xl shadow-2xl border border-white/10"
            />
            <span className="text-xs text-slate-300 font-medium">{lightboxImage.title}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export { IncidentsView as IncidentsPage };
