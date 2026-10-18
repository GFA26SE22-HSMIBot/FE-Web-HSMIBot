import { authApi } from './authApi';

export interface Point {
  x: number;
  y: number;
}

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
}

export interface ZoneView {
  zoneId: number;
  zoneKey: string;
  name: string;
  frameId: string;
  wallFollowingEnabled: boolean;
  polygon: Point[];
}

export interface ZoneCreateRequest {
  zoneKey: string;
  name: string;
  frameId?: string;
  wallFollowingEnabled?: boolean;
  polygon: Point[];
}

export interface ZoneUpdateRequest {
  name: string;
  frameId?: string;
  wallFollowingEnabled?: boolean;
  polygon: Point[];
}

export interface EndpointView {
  endpointId: number;
  endpointKey: string;
  name: string;
  frameId: string;
  x: number;
  y: number;
  yaw: number;
}

export interface EndpointCreateRequest {
  endpointKey: string;
  name: string;
  frameId?: string;
  x: number;
  y: number;
  yaw?: number;
}

const getApiBaseUrl = () => {
  return '';
};

export const mappingApi = {
  async getMap(houseId: number): Promise<MapView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải bản đồ (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async getMapImageBlobUrl(houseId: number): Promise<string> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/image`);
    if (!res.ok) {
      throw new Error(`Lỗi tải ảnh bản đồ (${res.status})`);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  async listZones(houseId: number): Promise<ZoneView[]> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/zones`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải danh sách vùng (${res.status})`);
    }
    const json = await res.json();
    return json.data || [];
  },

  async getZone(houseId: number, zoneId: number): Promise<ZoneView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/zones/${zoneId}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải thông tin vùng (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async createZone(houseId: number, req: ZoneCreateRequest): Promise<ZoneView> {
    const payload = {
      zoneKey: req.zoneKey,
      name: req.name,
      frameId: req.frameId || 'map',
      wallFollowingEnabled: req.wallFollowingEnabled ?? false,
      polygon: req.polygon
    };
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/zones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tạo vùng (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async updateZone(houseId: number, zoneId: number, req: ZoneUpdateRequest): Promise<ZoneView> {
    const payload = {
      name: req.name,
      frameId: req.frameId || 'map',
      wallFollowingEnabled: req.wallFollowingEnabled ?? false,
      polygon: req.polygon
    };
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/zones/${zoneId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi cập nhật vùng (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async deleteZone(houseId: number, zoneId: number): Promise<void> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/zones/${zoneId}`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi xóa vùng (${res.status})`);
    }
  },

  async listEndpoints(houseId: number): Promise<EndpointView[]> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/endpoints`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tải danh sách điểm (${res.status})`);
    }
    const json = await res.json();
    return json.data || [];
  },

  async createEndpoint(houseId: number, req: EndpointCreateRequest): Promise<EndpointView> {
    const payload = {
      endpointKey: req.endpointKey,
      name: req.name,
      frameId: req.frameId || 'map',
      x: req.x,
      y: req.y,
      yaw: req.yaw ?? 0.0
    };
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/endpoints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi tạo điểm (${res.status})`);
    }
    const json = await res.json();
    return json.data;
  },

  async deleteEndpoint(houseId: number, endpointId: number): Promise<void> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/endpoints/${endpointId}`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi xóa điểm (${res.status})`);
    }
  },

  async exportConfiguration(houseId: number): Promise<Blob> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/map/export`);
    if (!res.ok) {
      throw new Error(`Lỗi export cấu hình (${res.status})`);
    }
    return await res.blob();
  }
};
