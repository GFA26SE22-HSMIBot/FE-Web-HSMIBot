import { authApi } from './authApi';
import { readApiError } from './apiErrors';
import type { RobotMode } from './robotApi';
import type { LocalizationRequestView } from './navigationApi';
import type { MapView } from './mappingApi';

/** Every Mapping Studio POST returns the shared OPERATION request view (same registry as localization). */
export type OperationRequestView = LocalizationRequestView;

export type MappingOperation = 'START_MAPPING' | 'STOP_MAPPING' | 'SAVE_MAP' | 'APPLY_MAP' | 'ROLLBACK_MAP';

/** Metadata of the latest live OccupancyGrid preview the Gateway uploaded (map frame, metres). */
export interface MappingPreviewMeta {
  sequence: number;
  resolution: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  receivedAt: string | null;
  ageMs?: number | null;
}

export interface MappingHouseMapRef {
  mapId: number;
  /** map_id on the Robot. */
  robotMapKey: string;
  status: 'READY' | 'INACTIVE' | string;
  imageSha256?: string | null;
}

export interface MappingStudioStatus {
  robotId: number;
  /** Telemetry `mode` + Backend `live`; null when the Robot never reported one (NAVIGATION). */
  mode: RobotMode | null;
  preview: MappingPreviewMeta | null;
  /** House Active Map, null when the House has none. */
  houseMap: MappingHouseMapRef | null;
  /** True when live telemetry reports an activeMap other than the House Active Map robotMapKey. */
  mapMismatch: boolean;
}

/** A saved bundle the Gateway uploaded after SAVE_MAP, kept in Backend memory until promoted. */
export interface SavedMapView {
  name: string;
  resolution: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  receivedAt: string | null;
}

export interface MappingPreview {
  blob: Blob;
}

const base = (houseId: number, robotId: number) => `/api/houses/${houseId}/robots/${robotId}`;
const postJson = (body?: unknown): RequestInit => body === undefined
  ? { method: 'POST' }
  : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };

async function data<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok) throw await readApiError(response, fallback);
  const body = await response.json().catch(() => null);
  return (body?.data ?? body) as T;
}

export const mappingStudioApi = {
  async getStatus(houseId: number, robotId: number, signal?: AbortSignal): Promise<MappingStudioStatus> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/mapping/status`, { signal });
    return data<MappingStudioStatus>(response, 'Không thể tải trạng thái lập bản đồ.');
  },

  async startMapping(
    houseId: number,
    robotId: number,
    driveMode: 'AUTO' | 'MANUAL' = 'MANUAL',
  ): Promise<OperationRequestView> {
    const response = await authApi.authFetch(
      `${base(houseId, robotId)}/mapping/start`,
      postJson({ driveMode }),
    );
    return data<OperationRequestView>(response, 'Không thể gửi yêu cầu bắt đầu quét bản đồ.');
  },

  async stopMapping(houseId: number, robotId: number): Promise<OperationRequestView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/mapping/stop`, postJson());
    return data<OperationRequestView>(response, 'Không thể gửi yêu cầu dừng SLAM.');
  },

  async saveMap(houseId: number, robotId: number, name: string): Promise<OperationRequestView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/mapping/save`, postJson({ name }));
    return data<OperationRequestView>(response, 'Không thể gửi yêu cầu lưu bản đồ.');
  },

  /** Latest live preview as an image blob, or null when none exists yet (404 MAPPING_PREVIEW_NOT_FOUND). */
  async getPreview(houseId: number, robotId: number, signal?: AbortSignal): Promise<MappingPreview | null> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/mapping/preview`, { signal, cache: 'no-store' });
    if (response.status === 404) {
      const error = await readApiError(response, 'Chưa có dữ liệu bản đồ.');
      if (!error.code || error.code === 'MAPPING_PREVIEW_NOT_FOUND') return null;
      throw error;
    }
    if (!response.ok) throw await readApiError(response, 'Không thể tải bản đồ đang quét.');
    return { blob: await response.blob() };
  },

  async listSavedMaps(houseId: number, robotId: number, signal?: AbortSignal): Promise<SavedMapView[]> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/mapping/saved-maps`, { signal });
    const list = await data<SavedMapView[] | null>(response, 'Không thể tải danh sách bản đồ đã lưu.');
    return Array.isArray(list) ? list : [];
  },

  /** Registers the saved bundle as a NEW Map of the House (never deletes another Map); 409 MAP_KEY_EXISTS. */
  async registerSavedMap(houseId: number, robotId: number, name: string): Promise<MapView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/mapping/saved-maps/${encodeURIComponent(name)}/register`, postJson());
    return data<MapView>(response, 'Không thể đăng ký bản đồ vào House.');
  },

  async applyMap(houseId: number, robotId: number, name: string): Promise<OperationRequestView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/maps/apply`, postJson({ name }));
    return data<OperationRequestView>(response, 'Không thể gửi yêu cầu áp dụng bản đồ.');
  },

  async rollbackMap(houseId: number, robotId: number): Promise<OperationRequestView> {
    const response = await authApi.authFetch(`${base(houseId, robotId)}/maps/rollback`, postJson());
    return data<OperationRequestView>(response, 'Không thể gửi yêu cầu khôi phục bản đồ.');
  },
};
