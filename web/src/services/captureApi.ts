import { authApi } from './authApi';
import type { MediaResponse } from './alertApi';

export interface CaptureLocalManifest {
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  durationSeconds?: number | null;
}

export type CaptureStatus = 'QUEUED' | 'CAPTURING' | 'LOCAL_READY' | 'FAILED' | 'CANCELED' | string;
export type MediaUploadStatus = 'PENDING' | 'UPLOADING' | 'AVAILABLE' | 'FAILED' | 'MISSING' | 'DELETED' | string;
export type CaptureOrigin = 'USER' | 'ROBOT' | string;
export type CaptureCancellationReason = 'USER_CANCELED' | 'QUEUE_EXPIRED' | string;

export interface CaptureView {
  requestId: string;
  houseId: number;
  robotId: number;
  mode: 'SNAPSHOT' | 'VIDEO' | string;
  durationSeconds?: number | null;
  origin: CaptureOrigin;
  captureStatus: CaptureStatus;
  claimToken?: string | null;
  errorCode?: string | null;
  localManifest?: CaptureLocalManifest | null;
  createdAt: string;
  updatedAt?: string | null;
  queueExpiresAt?: string | null;
  cancellationReason?: CaptureCancellationReason | null;
  media?: MediaResponse | null;
}

export interface ListCapturesOptions {
  page?: number;
  size?: number;
  mode?: string;
  status?: string;
  from?: string;
  to?: string;
  search?: string;
  signal?: AbortSignal;
}

export interface CapturePage {
  items: CaptureView[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  fromIndex?: number;
  toIndex?: number;
}

export interface CreateCaptureRequest {
  requestId: string;
  mode: 'SNAPSHOT' | 'VIDEO';
  durationSeconds?: number;
}

export class CaptureApiError extends Error {
  code: string;
  status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'CaptureApiError';
    this.code = code;
    this.status = status;
  }
}

async function handleResponse<T>(res: Response, defaultMessage: string): Promise<T> {
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const code = body?.code || (res.status === 404 ? 'NOT_FOUND' : 'API_ERROR');
    const msg = body?.message || defaultMessage;
    throw new CaptureApiError(msg, code, res.status);
  }
  return (body?.data !== undefined ? body.data : body) as T;
}

export const captureApi = {
  /**
   * Liệt kê danh sách các capture jobs của Robot trong House
   * Sắp xếp mới nhất trước.
   * Method: GET /api/houses/{houseId}/robots/{robotId}/captures?page=0&size=20
   */
  async listCaptures(
    houseId: number,
    robotId: number,
    pageOrOptions: number | ListCapturesOptions = 0,
    size = 20,
    signal?: AbortSignal
  ): Promise<CapturePage> {
    let p = 0;
    let s = 20;
    let mode: string | undefined;
    let status: string | undefined;
    let from: string | undefined;
    let to: string | undefined;
    let search: string | undefined;
    let sig = signal;

    if (typeof pageOrOptions === 'object' && pageOrOptions !== null) {
      p = pageOrOptions.page ?? 0;
      s = pageOrOptions.size ?? 20;
      mode = pageOrOptions.mode;
      status = pageOrOptions.status;
      from = pageOrOptions.from;
      to = pageOrOptions.to;
      search = pageOrOptions.search;
      sig = pageOrOptions.signal ?? signal;
    } else {
      p = Number(pageOrOptions) || 0;
      s = size;
    }

    const q = new URLSearchParams();
    q.set('page', String(p));
    q.set('size', String(s));
    if (mode) q.set('mode', mode);
    if (status) q.set('status', status);
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (search) q.set('search', search);

    const res = await authApi.authFetch(
      `/api/houses/${houseId}/robots/${robotId}/captures?${q.toString()}`,
      { method: 'GET', signal: sig }
    );
    return handleResponse<CapturePage>(res, 'Không thể tải danh sách hình ảnh/video từ Robot.');
  },

  /**
   * Xem chi tiết trạng thái của một capture job
   * Method: GET /api/houses/{houseId}/robots/{robotId}/captures/{requestId}
   */
  async getCapture(
    houseId: number,
    robotId: number,
    requestId: string,
    signal?: AbortSignal
  ): Promise<CaptureView> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/robots/${robotId}/captures/${encodeURIComponent(requestId)}`,
      { method: 'GET', signal }
    );
    return handleResponse<CaptureView>(res, 'Không thể tải chi tiết capture.');
  },

  /**
   * Hủy một capture job đang ở trạng thái QUEUED (chưa được Robot claim)
   * Method: POST /api/houses/{houseId}/robots/{robotId}/captures/{requestId}/cancel
   */
  async cancelCapture(
    houseId: number,
    robotId: number,
    requestId: string
  ): Promise<CaptureView> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/robots/${robotId}/captures/${encodeURIComponent(requestId)}/cancel`,
      { method: 'POST' }
    );
    return handleResponse<CaptureView>(res, 'Không thể hủy yêu cầu capture.');
  },

  /**
   * Tải nội dung file hình ảnh/video nhị phân (Blob URL) với Bearer JWT
   * Method: GET /api/media/{mediaId}/content
   */
  async fetchMediaContentBlobUrl(mediaId: number, signal?: AbortSignal): Promise<string> {
    const res = await authApi.authFetch(`/api/media/${mediaId}/content`, {
      method: 'GET',
      signal,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      const code = body?.code || (res.status === 404 ? 'MEDIA_NOT_AVAILABLE' : 'MEDIA_FETCH_ERROR');
      const msg = body?.message || 'Không thể tải nội dung hình ảnh/video.';
      throw new CaptureApiError(msg, code, res.status);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  /**
   * Tải thumbnail JPEG nhẹ (Backend resize tối đa 640px, cache trên VPS) với Bearer JWT.
   * Method: GET /api/media/{mediaId}/thumbnail
   */
  async fetchMediaThumbnailBlobUrl(mediaId: number, signal?: AbortSignal): Promise<string> {
    const res = await authApi.authFetch(`/api/media/${mediaId}/thumbnail`, {
      method: 'GET',
      signal,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      const code = body?.code || (res.status === 404 ? 'MEDIA_NOT_AVAILABLE' : 'MEDIA_THUMBNAIL_ERROR');
      const msg = body?.message || 'Không thể tải ảnh thu nhỏ.';
      throw new CaptureApiError(msg, code, res.status);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  /**
   * Xóa bản sao Media trên VPS (chỉ OWNER, không ảnh hưởng bản lưu trên Robot / AI)
   * Method: DELETE /api/media/{mediaId}
   */
  async deleteMedia(mediaId: number): Promise<void> {
    const res = await authApi.authFetch(`/api/media/${mediaId}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) {
      const body = await res.json().catch(() => null);
      const code = body?.code || 'DELETE_FAILED';
      const msg = body?.message || 'Không thể xóa bản media trên VPS.';
      throw new CaptureApiError(msg, code, res.status);
    }
  },

  /**
   * Tạo yêu cầu capture độc lập (dành cho client/FE nếu cần kích hoạt thủ công)
   * Method: POST /api/houses/{houseId}/robots/{robotId}/captures
   */
  async createCapture(
    houseId: number,
    robotId: number,
    data: CreateCaptureRequest
  ): Promise<CaptureView> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/robots/${robotId}/captures`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }
    );
    return handleResponse<CaptureView>(res, 'Không thể tạo yêu cầu capture.');
  },
};
