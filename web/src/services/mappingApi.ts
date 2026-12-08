import { authApi, getApiBaseUrl } from './authApi';
import { readApiError } from './apiErrors';

export interface Point {
  x: number;
  y: number;
}

export type ZoneType = 'KEEP_OUT' | 'SPEED' | 'FREE_SPEED';
export type EndpointType = 'WAYPOINT' | 'CHARGER' | 'PARK' | 'EXIT';

export interface MapView {
  mapId: number;
  houseId: number;
  mapName: string;
  robotMapKey: string;
  frameId: string;
  status: string;
  resolution: number;
  originX: number;
  originY: number;
  originYaw: number;
  width: number;
  height: number;
  imageUrl: string;
  /** SHA-256 (lowercase hex) of the stored PGM; null when the Backend could not compute it yet. */
  imageSha256?: string | null;
}

/** One Map of the House list (GET /api/houses/{h}/maps): MapView + activation flags + counts. */
export interface HouseMapItem extends MapView {
  active: boolean;
  previousActive: boolean;
  zoneCount?: number | null;
  endpointCount?: number | null;
  groupCount?: number | null;
}

/** Latest House Map activation request (Backend memory only; null after a Backend restart). */
export interface MapActivationPending {
  mapId: number;
  requestId: string;
  /** PENDING while waiting; CONFIRMED once the Active Map changed; FAILED / EXPIRED leave it unchanged. */
  status: 'PENDING' | 'CONFIRMED' | 'FAILED' | 'EXPIRED' | string;
  /** OPERATION_ACK code or telemetry lastResult (e.g. MAP_APPLY_REQUESTED, MAP_HASH_MISMATCH). */
  code: string | null;
  sentAt: string | null;
}

/** GET /api/houses/{h}/maps/activation. Only the Backend decides when the Active Map changed. */
export interface MapActivationView {
  activeMapId: number | null;
  previousActiveMapId: number | null;
  pending: MapActivationPending | null;
  robotActiveMap: string | null;
  robotActiveMapSha256: string | null;
  consistent: boolean;
}

export interface ZoneView {
  zoneId: number;
  zoneKey: string;
  name: string;
  zoneType: ZoneType;
  frameId: string;
  wallFollowingEnabled: boolean;
  polygon: Point[];
}

export interface ZoneCreateRequest {
  name: string;
  zoneType: ZoneType;
  frameId?: string;
  wallFollowingEnabled?: boolean;
  polygon: Point[];
}

export interface ZoneUpdateRequest {
  name: string;
  zoneType: ZoneType;
  frameId?: string;
  wallFollowingEnabled?: boolean;
  polygon: Point[];
}

export interface EndpointView {
  zoneId?: number | null;
  zoneSequenceNo?: number | null;
  endpointId: number;
  endpointKey: string;
  name: string;
  endpointType: EndpointType;
  frameId: string;
  x: number;
  y: number;
  yaw: number;
  /** true when the point lies inside an ACTIVE KEEP_OUT zone */
  navigationBlocked?: boolean;
  navigationBlockReason?: 'INSIDE_KEEP_OUT' | string | null;
}

export interface EndpointCreateRequest {
  name: string;
  endpointType: EndpointType;
  frameId?: string;
  x: number;
  y: number;
  yaw?: number;
}

export interface EndpointUpdateRequest {
  name: string;
  endpointType: EndpointType;
  frameId?: string;
  x: number;
  y: number;
  yaw: number;
}

export interface EndpointGroupView {
  groupId: number;
  name: string;
  description?: string | null;
  endpointIds: number[];
}

export interface MapDependencies {
  mapId: number;
  zoneCount: number;
  activeZoneCount: number;
  endpointCount: number;
  activeEndpointCount: number;
  groupCount: number;
  activeGroupCount: number;
  robotCount: number;
  activeMissionCount: number;
  historyReferenceCount: number;
  references: Array<{ type: string; id: number; name: string; status: string }>;
  /** Workflows (any version) bound to this Map; they block deletion. Absent on older Backends. */
  workflowCount?: number;
}

export interface MapStatusRequest {
  status: 'INACTIVE';
  deactivateZones: boolean;
  detachInactiveRobots: boolean;
}



const mapMemoryCache = new Map<number, { data: MapView; time: number }>();
const mapByIdMemoryCache = new Map<number, { data: MapView; time: number }>();
const zonesMemoryCache = new Map<number, { data: ZoneView[]; time: number }>();
const endpointsMemoryCache = new Map<number, { data: EndpointView[]; time: number }>();
const mapDependenciesCache = new Map<number, { data: MapDependencies | null; time: number }>();
/** Session blob URLs for map PNG; keyed by mapId, versioned by imageSha256 when present. */
const mapImageUrlCache = new Map<number, { version: string; url: string }>();
const CACHE_TTL_MS = 300_000;

function mapImageVersion(mapId: number, imageSha256?: string | null): string {
  return `${mapId}:${imageSha256 || 'unknown'}`;
}

function revokeMapImageCache(mapId?: number) {
  if (mapId != null) {
    const hit = mapImageUrlCache.get(mapId);
    if (hit) {
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(hit.url);
      }
      mapImageUrlCache.delete(mapId);
    }
    return;
  }
  for (const hit of mapImageUrlCache.values()) {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(hit.url);
    }
  }
  mapImageUrlCache.clear();
}

export const mappingApi = {
  clearCache(houseId?: number, mapId?: number) {
    if (houseId) mapMemoryCache.delete(houseId);
    if (mapId) {
      mapByIdMemoryCache.delete(mapId);
      zonesMemoryCache.delete(mapId);
      endpointsMemoryCache.delete(mapId);
      mapDependenciesCache.delete(mapId);
      revokeMapImageCache(mapId);
    }
    if (!houseId && !mapId) {
      mapMemoryCache.clear();
      mapByIdMemoryCache.clear();
      zonesMemoryCache.clear();
      endpointsMemoryCache.clear();
      mapDependenciesCache.clear();
      revokeMapImageCache();
    }
  },

  getCachedMapById(mapId: number): MapView | null {
    const cached = mapByIdMemoryCache.get(mapId);
    if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
      return cached.data;
    }
    return null;
  },

  getCachedMapImageBlobUrl(mapId: number, imageSha256?: string | null): string | null {
    const hit = mapImageUrlCache.get(mapId);
    if (!hit) return null;
    if (!imageSha256 || hit.version === mapImageVersion(mapId, imageSha256)) {
      return hit.url;
    }
    return null;
  },

  getCachedZones(mapId: number): ZoneView[] | null {
    const cached = zonesMemoryCache.get(mapId);
    if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
      return cached.data;
    }
    return null;
  },

  getCachedEndpoints(mapId: number): EndpointView[] | null {
    const cached = endpointsMemoryCache.get(mapId);
    if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
      return cached.data;
    }
    return null;
  },

  getCachedMapDependencies(mapId: number): MapDependencies | null | undefined {
    const cached = mapDependenciesCache.get(mapId);
    if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
      return cached.data;
    }
    return undefined;
  },

  async getMap(houseId: number): Promise<MapView> {
    const cached = mapMemoryCache.get(houseId);
    if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
      return cached.data;
    }
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải bản đồ (${res.status})`);
    }
    const json = await res.json();
    mapMemoryCache.set(houseId, { data: json.data, time: Date.now() });
    return json.data;
  },

  async getHouseMap(houseId: number): Promise<MapView> {
    return this.getMap(houseId);
  },

  /** All Maps of the House; selecting one for viewing never changes the Active Map. */
  async listHouseMaps(houseId: number, signal?: AbortSignal): Promise<HouseMapItem[]> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/maps`, { signal });
    if (!res.ok) throw await readApiError(res, `Lỗi tải danh sách bản đồ (${res.status})`);
    const json = await res.json().catch(() => null);
    const list = json?.data ?? json;
    return Array.isArray(list) ? list : [];
  },

  /** The House Active Map, or null when none is set (404 ACTIVE_MAP_NOT_SET). */
  async getActiveMap(houseId: number, signal?: AbortSignal): Promise<MapView | null> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/maps/active`, { signal });
    if (res.status === 404) {
      const error = await readApiError(res, 'Nhà chưa có Active Map.');
      if (!error.code || error.code === 'ACTIVE_MAP_NOT_SET') return null;
      throw error;
    }
    if (!res.ok) throw await readApiError(res, `Lỗi tải Active Map (${res.status})`);
    const json = await res.json().catch(() => null);
    return (json?.data ?? json) as MapView;
  },

  async getActivation(houseId: number, signal?: AbortSignal): Promise<MapActivationView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/maps/activation`, { signal });
    if (!res.ok) throw await readApiError(res, `Lỗi tải trạng thái kích hoạt bản đồ (${res.status})`);
    const json = await res.json().catch(() => null);
    return (json?.data ?? json) as MapActivationView;
  },

  /**
   * OWNER: asks the Robot to apply this Map. 202 = APPLY_MAP sent, `pending` PENDING until telemetry confirms;
   * 200 = House without a Robot, the Map is already the Active Map. Both return the activation view.
   */
  async activateMap(houseId: number, mapId: number): Promise<MapActivationView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/maps/${mapId}/activate`, { method: 'POST' });
    if (!res.ok) throw await readApiError(res, `Không thể kích hoạt bản đồ (${res.status})`);
    mapMemoryCache.delete(houseId);
    const json = await res.json().catch(() => null);
    return (json?.data ?? json) as MapActivationView;
  },

  /** OWNER: re-activates previousActiveMapId through the same gated path (409 NO_PREVIOUS_MAP). */
  async rollbackActiveMap(houseId: number): Promise<MapActivationView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/maps/rollback`, { method: 'POST' });
    if (!res.ok) throw await readApiError(res, `Không thể khôi phục Active Map trước (${res.status})`);
    mapMemoryCache.delete(houseId);
    const json = await res.json().catch(() => null);
    return (json?.data ?? json) as MapActivationView;
  },

  /** Map metadata by ID (map-scoped, checks the Map's House). */
  async getMapById(mapId: number, signal?: AbortSignal): Promise<MapView> {
    const cached = mapByIdMemoryCache.get(mapId);
    if (!signal && cached && Date.now() - cached.time < CACHE_TTL_MS) {
      return cached.data;
    }
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}`, { signal });
    if (!res.ok) throw await readApiError(res, `Lỗi tải bản đồ (${res.status})`);
    const json = await res.json().catch(() => null);
    const data = (json?.data ?? json) as MapView;
    mapByIdMemoryCache.set(mapId, { data, time: Date.now() });
    return data;
  },

  /**
   * PNG blob URL for the map raster. Reuses an in-memory Object URL for the same mapId+SHA
   * within this browser tab so Navigation remounts do not re-download the image.
   */
  async getMapImageBlobUrl(mapId: number, imageSha256?: string | null): Promise<string> {
    const version = mapImageVersion(mapId, imageSha256);
    const hit = mapImageUrlCache.get(mapId);
    if (hit && (!imageSha256 || hit.version === version)) return hit.url;

    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/image`);
    if (!res.ok) {
      throw new Error(`Lỗi tải ảnh bản đồ (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    if (hit && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(hit.url);
    }
    mapImageUrlCache.set(mapId, { version, url });
    return url;
  },

  async listZones(mapId: number, bypassCache = false): Promise<ZoneView[]> {
    if (!bypassCache) {
      const cached = zonesMemoryCache.get(mapId);
      if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
        return cached.data;
      }
    }
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/zones`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải danh sách vùng (${res.status})`);
    }
    const json = await res.json();
    const data = json.data || [];
    zonesMemoryCache.set(mapId, { data, time: Date.now() });
    return data;
  },

  async zoneEndpoints(mapId: number, zoneId: number, signal?: AbortSignal): Promise<EndpointView[]> {
    const response = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/zones/${zoneId}/endpoints`, { signal });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.message || `Không tải được điểm tuần tra (${response.status}).`);
    return body?.data ?? body;
  },

  async replaceZoneEndpoints(mapId: number, zoneId: number, endpointIds: number[]): Promise<EndpointView[]> {
    const response = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/zones/${zoneId}/endpoints`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpointIds }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.message || `Không lưu được điểm tuần tra (${response.status}).`);
    zonesMemoryCache.delete(mapId);
    endpointsMemoryCache.delete(mapId);
    return body?.data ?? body;
  },

  async getZone(mapId: number, zoneId: number): Promise<ZoneView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/zones/${zoneId}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải thông tin vùng (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async createZone(mapId: number, req: ZoneCreateRequest): Promise<ZoneView> {
    const payload = {
      name: req.name,
      zoneType: req.zoneType,
      frameId: req.frameId || 'map',
      wallFollowingEnabled: req.wallFollowingEnabled ?? false,
      polygon: req.polygon
    };
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/zones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tạo vùng (${res.status})`);
    }
    zonesMemoryCache.delete(mapId);
    const json = await res.json();
    return json.data;
  },

  async updateZone(mapId: number, zoneId: number, req: ZoneUpdateRequest): Promise<ZoneView> {
    const payload = {
      name: req.name,
      zoneType: req.zoneType,
      frameId: req.frameId || 'map',
      wallFollowingEnabled: req.wallFollowingEnabled ?? false,
      polygon: req.polygon
    };
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/zones/${zoneId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi cập nhật vùng (${res.status})`);
    }
    zonesMemoryCache.delete(mapId);
    const json = await res.json();
    return json.data;
  },

  async deleteZone(mapId: number, zoneId: number): Promise<void> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/zones/${zoneId}`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi xóa vùng (${res.status})`);
    }
    zonesMemoryCache.delete(mapId);
  },

  async listEndpoints(mapId: number, bypassCache = false): Promise<EndpointView[]> {
    if (!bypassCache) {
      const cached = endpointsMemoryCache.get(mapId);
      if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
        return cached.data;
      }
    }
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoints`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải danh sách điểm (${res.status})`);
    }
    const json = await res.json();
    const data = json.data || [];
    endpointsMemoryCache.set(mapId, { data, time: Date.now() });
    return data;
  },

  async getEndpoint(mapId: number, endpointId: number): Promise<EndpointView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoints/${endpointId}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải thông tin điểm (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async listEndpointGroups(mapId: number): Promise<EndpointGroupView[]> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoint-groups`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải nhóm điểm (${res.status})`);
    }
    const json = await res.json();
    return json.data || [];
  },

  async getEndpointGroup(mapId: number, groupId: number): Promise<EndpointGroupView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoint-groups/${groupId}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải nhóm điểm (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async createEndpointGroup(mapId: number, body: { name: string; description?: string | null }): Promise<EndpointGroupView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoint-groups`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tạo nhóm điểm (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async updateEndpointGroup(mapId: number, groupId: number, body: { name: string; description?: string | null }): Promise<EndpointGroupView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoint-groups/${groupId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi cập nhật nhóm điểm (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async deleteEndpointGroup(mapId: number, groupId: number): Promise<void> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoint-groups/${groupId}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi xóa nhóm điểm (${res.status})`);
    }
  },

  async setEndpointGroupMembers(mapId: number, groupId: number, endpointIds: number[]): Promise<EndpointGroupView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoint-groups/${groupId}/members`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpointIds })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi cập nhật các điểm trong nhóm (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async renameMap(mapId: number, mapName: string): Promise<MapView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapName })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi đổi tên bản đồ (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async getMapDependencies(mapId: number, bypassCache = false): Promise<MapDependencies | null> {
    if (!bypassCache) {
      const cached = mapDependenciesCache.get(mapId);
      if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
        return cached.data;
      }
    }
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/dependencies`);
    if (res.status === 403 || res.status === 404) {
      mapDependenciesCache.set(mapId, { data: null, time: Date.now() });
      return null;
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải ràng buộc bản đồ (HTTP ${res.status})`);
    }
    const json = await res.json();
    const data = (json.data ?? null) as MapDependencies | null;
    mapDependenciesCache.set(mapId, { data, time: Date.now() });
    return data;
  },

  async deactivateMap(mapId: number, body: MapStatusRequest): Promise<MapView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/status`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi vô hiệu hóa bản đồ (${res.status})`);
    }
    mapByIdMemoryCache.delete(mapId);
    mapDependenciesCache.delete(mapId);
    const json = await res.json();
    return json.data;
  },

  async deleteMap(mapId: number): Promise<void> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}`, { method: 'DELETE' });
    if (!res.ok) throw await readApiError(res, `Lỗi xóa bản đồ (${res.status})`);
    mapByIdMemoryCache.delete(mapId);
    zonesMemoryCache.delete(mapId);
    endpointsMemoryCache.delete(mapId);
    mapDependenciesCache.delete(mapId);
    revokeMapImageCache(mapId);
    mapMemoryCache.clear();
  },

  async createEndpoint(mapId: number, req: EndpointCreateRequest): Promise<EndpointView> {
    const payload = {
      name: req.name,
      endpointType: req.endpointType,
      frameId: req.frameId || 'map',
      x: req.x,
      y: req.y,
      yaw: req.yaw ?? 0.0
    };
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tạo điểm (${res.status})`);
    }
    endpointsMemoryCache.delete(mapId);
    const json = await res.json();
    return json.data;
  },

  async updateEndpoint(mapId: number, endpointId: number, req: EndpointUpdateRequest): Promise<EndpointView> {
    const payload = {
      name: req.name,
      endpointType: req.endpointType,
      frameId: req.frameId || 'map',
      x: req.x,
      y: req.y,
      yaw: req.yaw
    };
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoints/${endpointId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi cập nhật điểm (${res.status})`);
    }
    endpointsMemoryCache.delete(mapId);
    const json = await res.json();
    return json.data;
  },

  async deleteEndpoint(mapId: number, endpointId: number): Promise<void> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/endpoints/${endpointId}`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi xóa điểm (${res.status})`);
    }
    endpointsMemoryCache.delete(mapId);
  },

  async exportConfiguration(mapId: number): Promise<Blob> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/maps/${mapId}/export`);
    if (!res.ok) {
      throw new Error(`Lỗi export cấu hình (${res.status})`);
    }
    return await res.blob();
  },

  async importMap(houseId: number, formData: FormData): Promise<MapView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/import`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw await readApiError(res, `Lỗi tải lên bản đồ (${res.status})`);
    mapMemoryCache.delete(houseId);
    mapByIdMemoryCache.clear();
    revokeMapImageCache();
    const json = await res.json();
    return json.data;
  }
};
