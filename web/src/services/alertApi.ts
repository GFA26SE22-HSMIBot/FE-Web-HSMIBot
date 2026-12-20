import { authApi } from './authApi';

const MAX_CONCURRENT_THUMBNAIL_REQUESTS = 4;
const MAX_CACHED_THUMBNAIL_URLS = 240;
const THUMBNAIL_CACHE_STORAGE_NAME = 'hsmibot-media-thumbnails-v1';
let activeThumbnailRequests = 0;
const thumbnailRequestQueue: Array<() => void> = [];
const thumbnailUrlCache = new Map<string, string>();
const thumbnailInflightRequests = new Map<string, Promise<string>>();

function getThumbnailCacheStorage(): CacheStorage | null {
  try {
    if (typeof window !== 'undefined' && 'caches' in window && window.caches) {
      return window.caches;
    }
  } catch {
    /* ignore restricted storage contexts */
  }
  return null;
}

async function readThumbnailFromCacheStorage(requestPath: string): Promise<string | null> {
  const storage = getThumbnailCacheStorage();
  if (!storage) return null;
  try {
    const cache = await storage.open(THUMBNAIL_CACHE_STORAGE_NAME);
    const match = await cache.match(requestPath);
    if (!match) return null;
    const blob = await match.blob();
    const contentType = (match.headers.get('content-type') || blob.type || '').split(';')[0].trim();
    if (!contentType.startsWith('image/') || blob.size === 0) {
      await cache.delete(requestPath);
      return null;
    }
    return cacheThumbnailUrl(requestPath, URL.createObjectURL(blob));
  } catch {
    return null;
  }
}

async function writeThumbnailToCacheStorage(requestPath: string, blob: Blob, contentType: string): Promise<void> {
  const storage = getThumbnailCacheStorage();
  if (!storage) return;
  try {
    const cache = await storage.open(THUMBNAIL_CACHE_STORAGE_NAME);
    const response = new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=86400',
      },
    });
    await cache.put(requestPath, response);
    const keys = await cache.keys();
    if (keys.length > MAX_CACHED_THUMBNAIL_URLS) {
      const overflow = keys.length - MAX_CACHED_THUMBNAIL_URLS;
      for (let i = 0; i < overflow; i += 1) {
        await cache.delete(keys[i]);
      }
    }
  } catch {
    /* ignore quota/private-mode errors */
  }
}

async function deleteThumbnailFromCacheStorage(requestPath: string): Promise<void> {
  const storage = getThumbnailCacheStorage();
  if (!storage) return;
  try {
    const cache = await storage.open(THUMBNAIL_CACHE_STORAGE_NAME);
    await cache.delete(requestPath);
  } catch {
    /* ignore */
  }
}

export function clearAlertThumbnailCaches(): void {
  for (const url of thumbnailUrlCache.values()) {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  }
  thumbnailUrlCache.clear();
  thumbnailInflightRequests.clear();
  const storage = getThumbnailCacheStorage();
  if (storage) {
    void storage.delete(THUMBNAIL_CACHE_STORAGE_NAME).catch(() => {});
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('hsmibot:session-expired', () => {
    clearAlertThumbnailCaches();
  });
}

function runThumbnailRequest<T>(request: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      activeThumbnailRequests += 1;
      const releaseSlot = () => {
        activeThumbnailRequests -= 1;
        thumbnailRequestQueue.shift()?.();
      };
      request().then(
        value => { resolve(value); releaseSlot(); },
        error => { reject(error); releaseSlot(); },
      );
    };

    if (activeThumbnailRequests < MAX_CONCURRENT_THUMBNAIL_REQUESTS) start();
    else thumbnailRequestQueue.push(start);
  });
}

function cacheThumbnailUrl(key: string, objectUrl: string): string {
  thumbnailUrlCache.set(key, objectUrl);
  while (thumbnailUrlCache.size > MAX_CACHED_THUMBNAIL_URLS) {
    const oldestKey = thumbnailUrlCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestUrl = thumbnailUrlCache.get(oldestKey);
    thumbnailUrlCache.delete(oldestKey);
    if (oldestUrl?.startsWith('blob:')) URL.revokeObjectURL(oldestUrl);
  }
  return objectUrl;
}

function resolveThumbnailPath(path: string): string {
  const normalized = path.trim();
  if (!normalized) throw new Error('Thiếu đường dẫn ảnh thu nhỏ.');

  const resolved = new URL(
    normalized.startsWith('/') ? normalized : `/${normalized}`,
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost',
  );
  if (!resolved.pathname.startsWith('/api/media/') || !resolved.pathname.endsWith('/thumbnail')) {
    throw new Error('Đường dẫn thumbnail không hợp lệ.');
  }
  return `${resolved.pathname}${resolved.search}`;
}

async function fetchThumbnailBlobUrl(path: string): Promise<string> {
  const requestPath = resolveThumbnailPath(path);
  const cached = thumbnailUrlCache.get(requestPath);
  if (cached) {
    // Refresh LRU position without creating a second object URL.
    thumbnailUrlCache.delete(requestPath);
    thumbnailUrlCache.set(requestPath, cached);
    return cached;
  }

  const inFlight = thumbnailInflightRequests.get(requestPath);
  if (inFlight) return inFlight;

  const request = (async () => {
    // Check L2 persistent browser CacheStorage first without occupying a network concurrency slot.
    const persisted = await readThumbnailFromCacheStorage(requestPath);
    if (persisted) return persisted;

    return runThumbnailRequest(async () => {
      const racedCache = thumbnailUrlCache.get(requestPath);
      if (racedCache) return racedCache;

      const response = await authApi.authFetch(requestPath, {
        method: 'GET',
        headers: { Accept: 'image/*' },
      });
      if (!response.ok) {
        throw new Error(`Không thể tải ảnh thu nhỏ (${response.status}).`);
      }

      const blob = await response.blob();
      const contentType = (response.headers.get('content-type') || blob.type || '').split(';')[0].trim();
      if (!contentType.startsWith('image/')) {
        throw new Error('API không trả về ảnh thu nhỏ hợp lệ.');
      }
      void writeThumbnailToCacheStorage(requestPath, blob, contentType);
      return cacheThumbnailUrl(requestPath, URL.createObjectURL(blob));
    });
  })();
  thumbnailInflightRequests.set(requestPath, request);
  try {
    return await request;
  } finally {
    if (thumbnailInflightRequests.get(requestPath) === request) {
      thumbnailInflightRequests.delete(requestPath);
    }
  }
}

export interface AlertEvidenceItem {
  mediaId: number;
  mediaType: 'IMAGE' | 'VIDEO' | string;
  evidenceRole?: string | null;
  sortOrder?: number | null;
  contentType?: string | null;
  fileSizeBytes?: number | null;
  thumbnailUrl?: string | null;
  contentUrl?: string | null;
  capturedAt?: string | null;
  uploadStatus?: 'PENDING' | 'UPLOADING' | 'AVAILABLE' | 'FAILED' | string | null;
}

export interface AlertSeverityHistoryItem {
  previousSeverity?: string | null;
  newSeverity: string;
  reason: string;
  sourceType?: string | null;
  changedAt: string;
}

export interface AlertLocationInfo {
  houseId?: number | null;
  houseName?: string | null;
  mapId?: number | null;
  mapName?: string | null;
  mapVersion?: string | null;
  zoneId?: number | null;
  zoneKey?: string | null;
  zoneName?: string | null;
  boundaryData?: string | null;
}

export interface AlertResponse {
  id: number;
  type: string;
  severity: string; // 'CRITICAL' | 'HIGH' | 'WARNING' | 'INFO'
  title: string;
  message: string;
  source: string; // 'ROBOT' | 'SENSOR' | 'SYSTEM' | 'MANUAL'
  status: string; // 'OPEN' | 'ACTIVE' | 'RESOLVED' | 'ACKNOWLEDGED'
  createdAt: string;
  readAt: string | null;
  evidence?: AlertEvidenceItem[];
  location?: AlertLocationInfo | null;
  category?: string | null;
  zoneNameSnapshot?: string | null;
  locationStatus?: string | null;
  locationSource?: string | null;
  positionX?: number | null;
  positionY?: number | null;
  robotYaw?: number | null;
  robotId?: number | null;
  locationTimestamp?: string | null;
  firstDetectedAt?: string | null;
  lastDetectedAt?: string | null;
  severityHistory?: AlertSeverityHistoryItem[];
}

export interface NotificationResponse {
  id: number;
  alertId: number;
  title: string;
  deliveryChannel: string; // 'IN_APP' | 'PUSH' | 'EMAIL' | 'SMS'
  deliveryStatus: string; // 'SENT' | 'DELIVERED' | 'PENDING' | 'FAILED'
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  robotId?: number | null;
  location?: AlertLocationInfo | null;
  locationStatus?: string | null;
  locationSource?: string | null;
  locationTimestamp?: string | null;
  evidence?: AlertEvidenceItem[];
}

export interface MediaResponse {
  id: number;
  mediaType: 'IMAGE' | 'VIDEO';
  fileName: string;
  mimeType: string;
  fileSize: number;
  filePath?: string | null;
  thumbnailPath?: string | null;
  duration?: number | null;
  alertId?: number | null;
  missionEventId?: number | null;
  capturedAt?: string | null;
  createdAt: string;
  uploadStatus?: 'PENDING' | 'AVAILABLE' | 'FAILED' | string | null;
  uploadError?: string | null;
  uploadedAt?: string | null;
  objectKey?: string | null;
  storageUrl?: string | null;
  uploadAttempt?: number | null;
  lastUploadAttemptAt?: string | null;
}

export interface MediaDownloadUrlResponse {
  url: string;
  expiresAt: string;
}

export interface MediaRequest {
  mediaType: 'IMAGE' | 'VIDEO';
  fileName: string;
  mimeType: string;
  fileSize: number;
  filePath?: string | null;
  thumbnailPath?: string | null;
  duration?: number | null;
  alertId?: number | null;
  missionEventId?: number | null;
}

export interface ListAlertsParams {
  houseId?: number;
  type?: string;
  severity?: string;
  status?: string;
  from?: string; // ISO LocalDateTime
  to?: string;   // ISO LocalDateTime
  unread?: boolean;
  page?: number;
  size?: number;
  sort?: string;
}

export interface ListNotificationsParams {
  houseId?: number;
  status?: string;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
  sort?: string;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first?: boolean;
  last?: boolean;
  empty?: boolean;
}

function parsePageResponse<T>(resJson: any): PageResponse<T> {
  const data = resJson?.data !== undefined ? resJson.data : resJson;
  if (!data) {
    return { content: [], totalElements: 0, totalPages: 0, size: 20, number: 0, empty: true };
  }
  const content = Array.isArray(data.content)
    ? data.content
    : Array.isArray(data.items)
    ? data.items
    : Array.isArray(data)
    ? data
    : [];
  return {
    content,
    totalElements: typeof data.totalElements === 'number' ? data.totalElements : content.length,
    totalPages: typeof data.totalPages === 'number' ? data.totalPages : (content.length > 0 ? 1 : 0),
    size: typeof data.size === 'number' ? data.size : 20,
    number: typeof data.number === 'number' ? data.number : (typeof data.page === 'number' ? data.page : 0),
    first: data.first ?? true,
    last: data.last ?? true,
    empty: data.empty ?? (content.length === 0),
  };
}

export const alertApi = {
  /**
   * Liệt kê cảnh báo của tài khoản hiện tại với hỗ trợ lọc & phân trang
   * Method: GET /api/alerts
   */
  async listAlerts(params?: ListAlertsParams): Promise<PageResponse<AlertResponse>> {
    const q = new URLSearchParams();
    if (typeof params?.houseId === 'number') q.set('houseId', String(params.houseId));
    if (params?.type && params.type !== 'all') q.set('type', params.type);
    if (params?.severity && params.severity !== 'all') q.set('severity', params.severity);
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (typeof params?.unread === 'boolean') q.set('unread', String(params.unread));
    if (typeof params?.page === 'number') q.set('page', String(params.page));
    if (typeof params?.size === 'number') q.set('size', String(params.size));
    if (params?.sort) q.set('sort', params.sort);

    const queryStr = q.toString() ? `?${q.toString()}` : '';
    const res = await authApi.authFetch(`/api/alerts${queryStr}`, { method: 'GET' });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải danh sách cảnh báo.');
    }

    return parsePageResponse<AlertResponse>(resJson);
  },

  /**
   * Xem chi tiết cảnh báo theo ID
   * Method: GET /api/alerts/{id}
   */
  async getAlert(id: number): Promise<AlertResponse> {
    const res = await authApi.authFetch(`/api/alerts/${id}`, { method: 'GET' });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không tìm thấy cảnh báo hoặc không có quyền truy cập.');
    }

    return resJson?.data !== undefined ? resJson.data : resJson;
  },

  /**
   * Đánh dấu cảnh báo đã đọc
   * Method: PUT /api/alerts/{id}/read
   */
  async markAlertRead(id: number): Promise<AlertResponse> {
    const res = await authApi.authFetch(`/api/alerts/${id}/read`, { method: 'PUT' });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể cập nhật trạng thái đã đọc của cảnh báo.');
    }

    return resJson?.data !== undefined ? resJson.data : resJson;
  },

  /**
   * Đánh dấu tất cả cảnh báo đã đọc
   * Method: PUT /api/alerts/read-all
   */
  async markAllAlertsRead(houseId?: number): Promise<{ markedCount: number }> {
    const q = new URLSearchParams();
    if (typeof houseId === 'number') q.set('houseId', String(houseId));
    const queryStr = q.toString() ? `?${q.toString()}` : '';
    const res = await authApi.authFetch(`/api/alerts/read-all${queryStr}`, { method: 'PUT' });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể đánh dấu tất cả cảnh báo là đã đọc.');
    }

    return resJson?.data !== undefined ? resJson.data : resJson;
  },

  /**
   * Đánh dấu cảnh báo chưa đọc
   * Method: DELETE /api/alerts/{id}/read
   */
  /**
   * Đếm số lượng cảnh báo chưa đọc của tài khoản hiện tại
   * Method: GET /api/alerts/unread-count
   */
  async getUnreadCount(): Promise<number> {
    const res = await authApi.authFetch('/api/alerts/unread-count', { method: 'GET' });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể lấy số lượng cảnh báo chưa đọc.');
    }

    const payload = resJson?.data !== undefined ? resJson.data : resJson;
    return typeof payload?.unreadCount === 'number' ? payload.unreadCount : 0;
  },

  async markAlertUnread(id: number): Promise<AlertResponse> {
    const res = await authApi.authFetch(`/api/alerts/${id}/read`, { method: 'DELETE' });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể đánh dấu cảnh báo là chưa đọc.');
    }

    return resJson?.data !== undefined ? resJson.data : resJson;
  },

  /**
   * Xem lịch sử thông báo nhận được
   * Method: GET /api/notifications
   */
  async listNotificationHistory(params?: ListNotificationsParams): Promise<PageResponse<NotificationResponse>> {
    const q = new URLSearchParams();
    if (typeof params?.houseId === 'number') q.set('houseId', String(params.houseId));
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (typeof params?.page === 'number') q.set('page', String(params.page));
    if (typeof params?.size === 'number') q.set('size', String(params.size));
    if (params?.sort) q.set('sort', params.sort);

    const queryStr = q.toString() ? `?${q.toString()}` : '';
    const res = await authApi.authFetch(`/api/notifications${queryStr}`, { method: 'GET' });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải lịch sử thông báo.');
    }

    return parsePageResponse<NotificationResponse>(resJson);
  },

  /**
   * Liệt kê danh sách media gắn liền với cảnh báo
   * Method: GET /api/media/alert/{alertId}
   */
  async listMediaByAlert(alertId: number): Promise<MediaResponse[]> {
    const res = await authApi.authFetch(`/api/media/alert/${alertId}`, { method: 'GET' });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải danh sách media của cảnh báo.');
    }

    const data = resJson?.data !== undefined ? resJson.data : resJson;
    return Array.isArray(data) ? data : [];
  },

  /**
   * Liệt kê danh sách media gắn liền với mission event
   * Method: GET /api/media/event/{eventId}
   */
  async listMediaByEvent(eventId: number): Promise<MediaResponse[]> {
    const res = await authApi.authFetch(`/api/media/event/${eventId}`, { method: 'GET' });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải danh sách media của sự kiện tuần tra.');
    }

    const data = resJson?.data !== undefined ? resJson.data : resJson;
    return Array.isArray(data) ? data : [];
  },

  /**
   * Tạo URL tải xuống có chữ ký ngắn hạn cho media riêng tư
   * Method: GET /api/media/{id}/download-url?expiresIn=...
   */
  async getMediaDownloadUrl(id: number, expiresIn: number = 900): Promise<MediaDownloadUrlResponse> {
    const res = await authApi.authFetch(`/api/media/${id}/download-url?expiresIn=${expiresIn}`, {
      method: 'GET',
    });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tạo liên kết tải media.');
    }

    const data = resJson?.data !== undefined ? resJson.data : resJson;
    return data as MediaDownloadUrlResponse;
  },

  /**
   * Tải nội dung nhị phân của media riêng tư (blob URL)
   * Method: GET /api/media/{id}/content
   */
  async fetchMediaContentBlobUrl(id: number, mimeHint?: string): Promise<string> {
    const res = await authApi.authFetch(`/api/media/${id}/content`, { method: 'GET' });
    if (!res.ok) {
      const resJson = await res.json().catch(() => null);
      throw new Error(resJson?.message || 'Không thể tải nội dung media.');
    }
    const raw = await res.blob();
    const headerType = (res.headers.get('content-type') || raw.type || '').split(';')[0].trim();
    const type = mimeHint || headerType || raw.type || 'application/octet-stream';
    const blob = type && type !== raw.type ? new Blob([raw], { type }) : raw;
    return URL.createObjectURL(blob);
  },

  /** Kiểm tra blob URL thumbnail đã có sẵn trong cache (không gọi network). */
  getCachedThumbnailBlobUrl(path: string): string | undefined {
    try {
      return thumbnailUrlCache.get(resolveThumbnailPath(path));
    } catch {
      return undefined;
    }
  },

  /** Xóa entry thumbnail khỏi cache nếu blob không còn hợp lệ. */
  invalidateCachedThumbnailUrl(path: string): void {
    try {
      const requestPath = resolveThumbnailPath(path);
      const existing = thumbnailUrlCache.get(requestPath);
      thumbnailUrlCache.delete(requestPath);
      if (existing?.startsWith('blob:')) URL.revokeObjectURL(existing);
      void deleteThumbnailFromCacheStorage(requestPath);
    } catch {
      /* ignore invalid path */
    }
  },

  /** Làm ấm cache ảnh thumbnail ngầm cho danh sách path hợp lệ (bỏ qua nếu đã có). */
  prefetchMediaThumbnails(paths: string[]): void {
    for (const raw of paths) {
      if (!raw) continue;
      void fetchThumbnailBlobUrl(raw).catch(() => undefined);
    }
  },

  /** Tải thumbnail qua endpoint thumbnail riêng, có Bearer auth và giới hạn concurrency. */
  async fetchMediaThumbnailBlobUrl(path: string): Promise<string> {
    return fetchThumbnailBlobUrl(path);
  },

  /**
   * Giải quyết URL xem/tải cho MediaResponse hoặc mediaId:
   * Tải trực tiếp /api/media/{id}/content (có Bearer JWT) -> fallback filePath công khai nếu có.
   */
  async resolveMediaPlayableUrl(mediaOrId: MediaResponse | number): Promise<string> {
    const id = typeof mediaOrId === 'number' ? mediaOrId : mediaOrId.id;
    const mimeHint =
      typeof mediaOrId === 'object'
        ? (mediaOrId.mimeType
          || (mediaOrId.mediaType === 'VIDEO' ? 'video/mp4' : mediaOrId.mediaType === 'IMAGE' ? 'image/jpeg' : undefined))
        : undefined;
    try {
      return await this.fetchMediaContentBlobUrl(id, mimeHint);
    } catch (err) {
      if (typeof mediaOrId === 'object' && mediaOrId.filePath && /^https?:\/\/|^data:/i.test(mediaOrId.filePath)) {
        return mediaOrId.filePath;
      }
      throw err;
    }
  },

  /**
   * Tạo metadata media tham chiếu
   * Method: POST /api/media
   */
  async createMediaMetadata(req: MediaRequest): Promise<MediaResponse> {
    const res = await authApi.authFetch('/api/media', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tạo metadata media.');
    }

    return resJson?.data !== undefined ? resJson.data : resJson;
  },

  /**
   * Xóa metadata media theo ID
   * Method: DELETE /api/media/{id}
   */
  async deleteMediaMetadata(id: number): Promise<void> {
    const res = await authApi.authFetch(`/api/media/${id}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) {
      const resJson = await res.json().catch(() => null);
      throw new Error(resJson?.message || 'Không thể xóa metadata media.');
    }
  },
};
