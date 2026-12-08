import { authApi, getApiBaseUrl } from './authApi';
import { readApiError } from './apiErrors';

export type BlueprintPoint = {
  x: number; // 0..100% in SLAM raster X (0 = left pixel, 100 = right pixel)
  y: number; // 0..100% in SLAM raster Y (0 = top pixel, 100 = bottom pixel)
};

export type BlueprintRoomKind = 'room' | 'corridor' | 'polygon';

export interface BlueprintRoom {
  id: string;
  kind: BlueprintRoomKind;
  name: string;
  points: BlueprintPoint[];
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
  showArea?: boolean;
  labelRotationDeg?: number;
  locked?: boolean;
  visible?: boolean;
}

export interface BlueprintWall {
  id: string;
  name: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  color: string;
  dashed?: boolean;
  locked?: boolean;
  visible?: boolean;
}

export interface BlueprintDoor {
  id: string;
  name: string;
  x: number;
  y: number;
  lengthPct: number;
  angleDeg: number;
  swingDir: 1 | -1;
  doubleDoor?: boolean;
  color: string;
  locked?: boolean;
  visible?: boolean;
}

export interface BlueprintLabel {
  id: string;
  text: string;
  subtext?: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  backgroundColor?: string;
  rotationDeg?: number;
  locked?: boolean;
  visible?: boolean;
}

export type BlueprintSymbolKind =
  | 'sofa'
  | 'armchair'
  | 'chair'
  | 'table'
  | 'coffee_table'
  | 'desk'
  | 'meeting_table'
  | 'reception'
  | 'bed'
  | 'single_bed'
  | 'wardrobe'
  | 'cabinet'
  | 'tv'
  | 'kitchen'
  | 'fridge'
  | 'washing_machine'
  | 'wc'
  | 'sink'
  | 'bathtub'
  | 'charger'
  | 'ac'
  | 'plant'
  | 'stairs'
  | 'elevator'
  | 'medical_bed';

export interface BlueprintSymbol {
  id: string;
  symbolType: BlueprintSymbolKind;
  name: string;
  x: number;
  y: number;
  widthPct: number;
  heightPct: number;
  rotationDeg: number;
  color: string;
  showLabel?: boolean;
  locked?: boolean;
  visible?: boolean;
}

export interface BlueprintEditorPrefs {
  mapRotationDeg: number;
  alignAngleDeg: number;
  slamOpacity: number;
  gridEnabled: boolean;
  gridStepM: number;
  snapEnabled: boolean;
  cleanSlamWalls?: boolean;
  interiorObstacleOpacity?: number;
  hiddenSlamWallIds?: string[];
  wallSpurTrimPx?: number;
  erasedSlamPixels?: string[];
  showEndpoints: boolean;
  showZones: boolean;
  showRoomAreas: boolean;
  backgroundStyle: 'white' | 'grid' | 'slam';
}

export interface BlueprintDocumentV1 {
  version: 1;
  editorPrefs: BlueprintEditorPrefs;
  rooms: BlueprintRoom[];
  walls: BlueprintWall[];
  doors: BlueprintDoor[];
  labels: BlueprintLabel[];
  symbols: BlueprintSymbol[];
}

export interface BlueprintView {
  mapId: number;
  houseId: number;
  blueprintJson: string | null;
  draftBlueprintJson: string | null;
  draftStatus: 'APPLIED' | 'DRAFT' | string | null;
  appliedVersionId: number | null;
  latestVersionId: number | null;
  updatedAt: string | null;
}

export interface BlueprintVersionView {
  versionId: number;
  mapId: number;
  versionNo: number;
  status: 'APPLIED' | 'DRAFT' | string;
  title: string | null;
  blueprintJson: string;
  createdByAccountId: number;
  createdAt: string;
  currentApplied: boolean;
}

export interface SaveBlueprintRequest {
  blueprintJson: string;
  status?: 'APPLIED' | 'DRAFT';
  title?: string;
}

export const BLUEPRINT_UPDATED_EVENT = 'hsmibot:blueprint-updated';

const appliedBlueprintCache = new Map<number, { doc: BlueprintDocumentV1 | null; time: number }>();
const blueprintViewCache = new Map<number, { view: BlueprintView; time: number }>();
const CACHE_TTL_MS = 300_000;

export function createEmptyBlueprintDocument(
  partialPrefs?: Partial<BlueprintEditorPrefs>
): BlueprintDocumentV1 {
  return {
    version: 1,
    editorPrefs: {
      mapRotationDeg: 0,
      alignAngleDeg: 0,
      slamOpacity: 100,
      gridEnabled: false,
      gridStepM: 0.1,
      snapEnabled: true,
      cleanSlamWalls: true,
      interiorObstacleOpacity: 20,
      hiddenSlamWallIds: [],
      wallSpurTrimPx: 0,
      erasedSlamPixels: [],
      showEndpoints: false,
      showZones: false,
      showRoomAreas: true,
      backgroundStyle: 'white',
      ...partialPrefs,
    },
    rooms: [],
    walls: [],
    doors: [],
    labels: [],
    symbols: [],
  };
}

export function parseBlueprintDocument(raw: string | null | undefined): BlueprintDocumentV1 | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<BlueprintDocumentV1> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const defaults = createEmptyBlueprintDocument();
    const rawPrefs = (
      parsed.editorPrefs && typeof parsed.editorPrefs === 'object' ? parsed.editorPrefs : {}
    ) as Partial<BlueprintEditorPrefs>;
    const parsedObsOpacity =
      typeof rawPrefs.interiorObstacleOpacity === 'number' && Number.isFinite(rawPrefs.interiorObstacleOpacity)
        ? Math.max(0, Math.min(100, rawPrefs.interiorObstacleOpacity))
        : 20;
    const parsedHiddenWallIds = Array.isArray(rawPrefs.hiddenSlamWallIds)
      ? Array.from(
          new Set(
            rawPrefs.hiddenSlamWallIds
              .filter((id): id is string => typeof id === 'string')
              .map((id) => id.trim())
              .filter(Boolean)
          )
        )
      : [];
    const parsedSpurTrimPx =
      typeof rawPrefs.wallSpurTrimPx === 'number' && Number.isFinite(rawPrefs.wallSpurTrimPx)
        ? Math.max(0, Math.min(12, Math.round(rawPrefs.wallSpurTrimPx)))
        : 0;
    const parsedErasedPixels = Array.isArray(rawPrefs.erasedSlamPixels)
      ? Array.from(
          new Set(
            rawPrefs.erasedSlamPixels
              .filter((p): p is string => typeof p === 'string')
              .map((p) => p.trim())
              .filter((p) => /^\d+,\d+$/.test(p))
          )
        )
      : [];
    return {
      version: 1,
      editorPrefs: {
        ...defaults.editorPrefs,
        ...rawPrefs,
        interiorObstacleOpacity: parsedObsOpacity,
        hiddenSlamWallIds: parsedHiddenWallIds,
        wallSpurTrimPx: parsedSpurTrimPx,
        erasedSlamPixels: parsedErasedPixels,
      },
      rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
      walls: Array.isArray(parsed.walls) ? parsed.walls : [],
      doors: Array.isArray(parsed.doors) ? parsed.doors : [],
      labels: Array.isArray(parsed.labels) ? parsed.labels : [],
      symbols: Array.isArray(parsed.symbols) ? parsed.symbols : [],
    };
  } catch {
    return null;
  }
}

export function hasDrawableBlueprintContent(doc: BlueprintDocumentV1 | null | undefined): boolean {
  if (!doc) return false;
  return (
    doc.rooms.length > 0 ||
    doc.walls.length > 0 ||
    doc.doors.length > 0 ||
    doc.labels.length > 0 ||
    doc.symbols.length > 0
  );
}

export function dispatchBlueprintUpdated(mapId: number, appliedDoc: BlueprintDocumentV1 | null): void {
  appliedBlueprintCache.set(mapId, { doc: appliedDoc, time: Date.now() });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BLUEPRINT_UPDATED_EVENT, { detail: { mapId, appliedDoc } }));
  }
}

export function invalidateBlueprintCache(mapId?: number): void {
  if (typeof mapId === 'number') {
    appliedBlueprintCache.delete(mapId);
    blueprintViewCache.delete(mapId);
  } else {
    appliedBlueprintCache.clear();
    blueprintViewCache.clear();
  }
}

export const mapBlueprintApi = {
  getCachedAppliedBlueprint(mapId: number): BlueprintDocumentV1 | null | undefined {
    const cached = appliedBlueprintCache.get(mapId);
    if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
      return cached.doc;
    }
    return undefined;
  },

  getCachedBlueprintView(mapId: number): BlueprintView | null {
    const cached = blueprintViewCache.get(mapId);
    if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
      return cached.view;
    }
    return null;
  },

  async getBlueprint(houseId: number, mapId: number, signal?: AbortSignal): Promise<BlueprintView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/maps/${mapId}/blueprint`, { signal });
    if (!res.ok) throw await readApiError(res, `Lỗi tải bản vẽ 2D (${res.status})`);
    const json = await res.json().catch(() => null);
    const view = (json?.data ?? json) as BlueprintView;
    const now = Date.now();
    const parsed = parseBlueprintDocument(view?.draftBlueprintJson || view?.blueprintJson);
    appliedBlueprintCache.set(mapId, { doc: parsed, time: now });
    blueprintViewCache.set(mapId, { view, time: now });
    return view;
  },

  async getAppliedBlueprintCached(houseId: number, mapId: number, signal?: AbortSignal): Promise<BlueprintDocumentV1 | null> {
    const cached = appliedBlueprintCache.get(mapId);
    if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
      return cached.doc;
    }
    const view = await this.getBlueprint(houseId, mapId, signal);
    return parseBlueprintDocument(view?.draftBlueprintJson || view?.blueprintJson);
  },

  async saveBlueprint(
    houseId: number,
    mapId: number,
    req: SaveBlueprintRequest
  ): Promise<BlueprintView> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/maps/${mapId}/blueprint`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw await readApiError(res, `Không thể lưu bản vẽ 2D (${res.status})`);
    const json = await res.json().catch(() => null);
    const view = (json?.data ?? json) as BlueprintView;
    const appliedDoc = parseBlueprintDocument(view?.draftBlueprintJson || view?.blueprintJson);
    blueprintViewCache.set(mapId, { view, time: Date.now() });
    dispatchBlueprintUpdated(mapId, appliedDoc);
    return view;
  },

  async listVersions(houseId: number, mapId: number, signal?: AbortSignal): Promise<BlueprintVersionView[]> {
    const res = await authApi.authFetch(`${getApiBaseUrl()}/api/houses/${houseId}/maps/${mapId}/blueprint/versions`, { signal });
    if (!res.ok) throw await readApiError(res, `Lỗi tải lịch sử bản vẽ 2D (${res.status})`);
    const json = await res.json().catch(() => null);
    const list = json?.data ?? json;
    return Array.isArray(list) ? list : [];
  },

  async restoreVersion(houseId: number, mapId: number, versionId: number): Promise<BlueprintView> {
    const res = await authApi.authFetch(
      `${getApiBaseUrl()}/api/houses/${houseId}/maps/${mapId}/blueprint/versions/${versionId}/restore`,
      { method: 'POST' }
    );
    if (!res.ok) throw await readApiError(res, `Không thể khôi phục phiên bản (${res.status})`);
    const json = await res.json().catch(() => null);
    const view = (json?.data ?? json) as BlueprintView;
    const appliedDoc = parseBlueprintDocument(view?.draftBlueprintJson || view?.blueprintJson);
    blueprintViewCache.set(mapId, { view, time: Date.now() });
    dispatchBlueprintUpdated(mapId, appliedDoc);
    return view;
  },
};
