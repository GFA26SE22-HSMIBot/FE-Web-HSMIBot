import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  DoorOpen,
  Download,
  Eraser,
  Hand,
  Hexagon,
  History,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  PenLine,
  Plus,
  RectangleHorizontal,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Square,
  Tag as TagIcon,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { Language } from '../../../types';
import { HouseDetail } from '../../../services';
import { mappingApi } from '../../../services/mappingApi';
import {
  BlueprintDocumentV1,
  BlueprintPoint,
  BlueprintSymbolKind,
  BlueprintVersionView,
  BlueprintView,
  createEmptyBlueprintDocument,
  dispatchBlueprintUpdated,
  mapBlueprintApi,
  parseBlueprintDocument,
} from '../../../services/mapBlueprintApi';
import { useHouseMaps } from '../hooks/useHouseMaps';
import { MapGeometry, mapSizeMetres } from '../mapGeometry';
import { ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import { loadMapImageData, MapPixelBuffer } from '../utils/mapOccupancy';
import {
  buildScreenAlignedRectPolygon,
  clampPct,
  cleanAndStraightenSlamRaster,
  computeSegmentLengthM,
  distanceToSegment,
  estimateDominantWallAngleDeg,
  isPointInPolygon,
  lockScreenAxisPoint,
  moveRoomEdge,
  normalizeDeg,
  SelectedObjectRef,
  snapBlueprintPoint,
  translateDoor,
  translateLabel,
  translateRoom,
  translateSymbol,
  translateWall,
} from '../utils/blueprintGeometry';
import {
  CustomBlueprintSvgLayer,
  FURNITURE_CATALOG,
  FurnitureCatalogItem,
  getSymbolLabel,
  getSymbolShortLabel,
  renderSymbolVectors,
} from '../components/CustomBlueprintSvgLayer';
import { Map2DEditorInspector } from '../components/Map2DEditorInspector';
import { Map2DVersionHistoryModal } from '../components/Map2DVersionHistoryModal';

export type EditorTool =
  | 'select'
  | 'pan'
  | 'trim_wall'
  | 'room'
  | 'corridor'
  | 'polygon'
  | 'wall'
  | 'door'
  | 'label'
  | 'symbol'
  | 'align_wall';

interface Map2DEditorPageProps {
  lang?: Language;
  selectedHouse: HouseDetail | null;
  externalSelectedMapId?: number | null;
  onSyncHeaderMaps?: (
    maps: { mapId: number; mapName: string; width: number; height: number; active: boolean }[],
    selectedMapId: number | null
  ) => void;
  onNavigateTab?: (tab: 'mapping_studio' | 'slam_studio' | 'map_management' | 'navigation') => void;
  onDirtyStateChange?: (dirty: boolean, saveDraft?: () => Promise<boolean>) => void;
}

function nextId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

async function decodePgmFileToRaster(file: File): Promise<{ url: string; buffer: MapPixelBuffer }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let idx = 0;
  const isWs = (b: number) => b === 32 || b === 9 || b === 10 || b === 13 || b === 12 || b === 11;
  const skipWsAndComments = () => {
    while (idx < bytes.length) {
      if (isWs(bytes[idx])) {
        idx++;
        continue;
      }
      if (bytes[idx] === 35 /* # */) {
        while (idx < bytes.length && bytes[idx] !== 10) idx++;
        continue;
      }
      break;
    }
  };
  const nextToken = () => {
    skipWsAndComments();
    const start = idx;
    while (idx < bytes.length && !isWs(bytes[idx]) && bytes[idx] !== 35) idx++;
    if (start === idx) throw new Error('Tệp ảnh bản đồ thiếu thông tin kích thước.');
    return new TextDecoder('ascii').decode(bytes.subarray(start, idx));
  };

  const format = nextToken();
  if (format !== 'P2' && format !== 'P5') {
    throw new Error('Định dạng tệp ảnh bản đồ (.pgm) chưa được hỗ trợ.');
  }
  const width = Number.parseInt(nextToken(), 10);
  const height = Number.parseInt(nextToken(), 10);
  const maxVal = Number.parseInt(nextToken(), 10);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || maxVal < 1 || maxVal > 65535) {
    throw new Error('Kích thước hoặc dữ liệu màu của tệp ảnh bản đồ không hợp lệ.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không thể xử lý tệp ảnh bản đồ trên trình duyệt.');

  const imgData = ctx.createImageData(width, height);
  const count = width * height;
  if (format === 'P5') {
    if (idx < bytes.length && isWs(bytes[idx])) {
      const c = bytes[idx++];
      if (c === 13 && idx < bytes.length && bytes[idx] === 10) idx++;
    }
    const wide = maxVal > 255;
    for (let i = 0; i < count; i++) {
      let raw = 205;
      if (wide && idx + 1 < bytes.length) {
        raw = (bytes[idx] << 8) | bytes[idx + 1];
        idx += 2;
      } else if (!wide && idx < bytes.length) {
        raw = bytes[idx++];
      }
      const v = Math.max(0, Math.min(255, Math.round((raw * 255) / maxVal)));
      const p = i * 4;
      imgData.data[p] = v;
      imgData.data[p + 1] = v;
      imgData.data[p + 2] = v;
      imgData.data[p + 3] = 255;
    }
  } else {
    for (let i = 0; i < count; i++) {
      const raw = Number.parseInt(nextToken(), 10);
      const v = Math.max(0, Math.min(255, Math.round(((Number.isFinite(raw) ? raw : 205) * 255) / maxVal)));
      const p = i * 4;
      imgData.data[p] = v;
      imgData.data[p + 1] = v;
      imgData.data[p + 2] = v;
      imgData.data[p + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Không thể chuyển đổi ảnh bản đồ để hiển thị.');
  const url = URL.createObjectURL(blob);
  return { url, buffer: { data: imgData.data, width, height } };
}

async function readLocalRasterFile(file: File): Promise<{ url: string; buffer: MapPixelBuffer | null }> {
  if (file.name.toLowerCase().endsWith('.pgm')) {
    return decodePgmFileToRaster(file);
  }
  const url = URL.createObjectURL(file);
  const buffer = await loadMapImageData(url);
  if (!buffer) {
    URL.revokeObjectURL(url);
    throw new Error('Không đọc được tệp ảnh bản đồ.');
  }
  return { url, buffer };
}

type DragInteraction =
  | { kind: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
  | { kind: 'draw_rect'; mode: 'room' | 'corridor'; start: BlueprintPoint; current: BlueprintPoint }
  | { kind: 'draw_wall'; start: BlueprintPoint; current: BlueprintPoint }
  | { kind: 'draw_door'; start: BlueprintPoint; current: BlueprintPoint }
  | { kind: 'move_object'; ref: SelectedObjectRef; lastPt: BlueprintPoint; snapshot: BlueprintDocumentV1 }
  | {
      kind: 'move_room_vertex';
      roomId: string;
      vertexIdx: number;
      snapshot: BlueprintDocumentV1;
      snapshotRoomPoints: BlueprintPoint[];
    }
  | {
      kind: 'move_room_edge';
      roomId: string;
      edgeIdx: number;
      snapshot: BlueprintDocumentV1;
      snapshotRoomPoints: BlueprintPoint[];
    }
  | { kind: 'move_wall_end'; wallId: string; end: 'start' | 'end'; snapshot: BlueprintDocumentV1 }
  | { kind: 'resize_symbol'; symbolId: string; axis: 'both' | 'x' | 'y'; snapshot: BlueprintDocumentV1 }
  | { kind: 'erase_slam_pixels'; snapshot: BlueprintDocumentV1 };

export const Map2DEditorPage: React.FC<Map2DEditorPageProps> = ({
  lang = 'vi',
  selectedHouse,
  externalSelectedMapId,
  onSyncHeaderMaps,
  onNavigateTab,
  onDirtyStateChange,
}) => {
  const vi = lang === 'vi';

  const toolButtons = useMemo(
    () => [
      { id: 'select' as const, label: vi ? 'Chọn' : 'Select', keyHint: 'V', icon: MousePointer2 },
      { id: 'pan' as const, label: vi ? 'Di chuyển góc nhìn' : 'Pan', keyHint: 'H', icon: Hand },
      { id: 'trim_wall' as const, label: vi ? 'Gọn tường' : 'Trim Walls', keyHint: 'E', icon: Eraser },
      { id: 'room' as const, label: vi ? 'Phòng' : 'Room', keyHint: 'R', icon: Square },
      { id: 'corridor' as const, label: vi ? 'Hành lang' : 'Corridor', keyHint: 'B', icon: RectangleHorizontal },
      { id: 'polygon' as const, label: vi ? 'Đa giác' : 'Polygon', keyHint: 'P', icon: Hexagon },
      { id: 'wall' as const, label: vi ? 'Tường' : 'Wall', keyHint: 'W', icon: PenLine },
      { id: 'door' as const, label: vi ? 'Cửa' : 'Door', keyHint: 'D', icon: DoorOpen },
      { id: 'label' as const, label: vi ? 'Nhãn' : 'Label', keyHint: 'T', icon: Type },
      { id: 'symbol' as const, label: vi ? 'Nội thất' : 'Furniture & Icons', keyHint: 'L', icon: TagIcon },
    ],
    [vi]
  );

  const furnitureCategories = useMemo(
    () => [
      { id: 'all' as const, label: vi ? 'Tất cả' : 'All' },
      { id: 'living' as const, label: vi ? 'Phòng khách & Làm việc' : 'Living & Office' },
      { id: 'bedroom' as const, label: vi ? 'Phòng ngủ & Tủ' : 'Bedroom & Storage' },
      { id: 'kitchen' as const, label: vi ? 'Bếp & Ăn' : 'Kitchen & Dining' },
      { id: 'bath' as const, label: vi ? 'WC & Tắm' : 'Bath & Restroom' },
      { id: 'utility' as const, label: vi ? 'Robot & Tiện ích' : 'Robot & Utilities' },
    ],
    [vi]
  );

  const houseId =
    selectedHouse?.house?.houseId ??
    (selectedHouse as { houseId?: number } | null)?.houseId ??
    null;
  const { maps, activeMapId, loading: mapsLoading, loaded: mapsLoaded } = useHouseMaps(houseId, true);

  const initialSelectedMapId = (() => {
    if (!maps.length) return null;
    if (externalSelectedMapId && maps.some((m) => m.mapId === externalSelectedMapId)) {
      return externalSelectedMapId;
    }
    return activeMapId && maps.some((m) => m.mapId === activeMapId)
      ? activeMapId
      : maps[0].mapId;
  })();
  const initialSelectedMap = initialSelectedMapId
    ? maps.find((m) => m.mapId === initialSelectedMapId) ?? null
    : null;
  const initialCachedRasterUrl = initialSelectedMapId
    ? mappingApi.getCachedMapImageBlobUrl(initialSelectedMapId, initialSelectedMap?.imageSha256)
    : null;
  const initialCachedBlueprintView = initialSelectedMapId
    ? mapBlueprintApi.getCachedBlueprintView(initialSelectedMapId)
    : null;

  const [selectedMapId, setSelectedMapId] = useState<number | null>(initialSelectedMapId);
  useEffect(() => {
    if (!maps.length) {
      setSelectedMapId(null);
      return;
    }
    if (externalSelectedMapId && maps.some((m) => m.mapId === externalSelectedMapId)) {
      setSelectedMapId(externalSelectedMapId);
      return;
    }
    setSelectedMapId((prev) => {
      if (prev && maps.some((m) => m.mapId === prev)) return prev;
      return activeMapId && maps.some((m) => m.mapId === activeMapId)
        ? activeMapId
        : maps[0].mapId;
    });
  }, [maps, activeMapId, externalSelectedMapId]);

  useEffect(() => {
    onSyncHeaderMaps?.(
      maps.map((m) => ({
        mapId: m.mapId,
        mapName: m.mapName,
        width: m.width,
        height: m.height,
        active: Boolean(m.active),
      })),
      selectedMapId
    );
  }, [maps, selectedMapId, onSyncHeaderMaps]);

  const selectedMap = useMemo(
    () => maps.find((m) => m.mapId === selectedMapId) ?? null,
    [maps, selectedMapId]
  );

  const geometry: MapGeometry = useMemo(
    () =>
      selectedMap
        ? {
            width: Math.max(1, selectedMap.width),
            height: Math.max(1, selectedMap.height),
            resolution: Number(selectedMap.resolution) || 0.05,
            originX: Number(selectedMap.originX) || 0,
            originY: Number(selectedMap.originY) || 0,
            originYaw: Number(selectedMap.originYaw) || 0,
          }
        : { width: 100, height: 100, resolution: 0.05, originX: 0, originY: 0, originYaw: 0 },
    [selectedMap]
  );

  const metricDimensions = useMemo(() => mapSizeMetres(geometry), [geometry]);

  // Raster image + cleaned 1:1 architectural SLAM walls (no exterior dark LiDAR blobs)
  const [mapRasterUrl, setMapRasterUrl] = useState<string | null>(initialCachedRasterUrl);
  const [rasterLoading, setRasterLoading] = useState(false);
  const [pixelBuffer, setPixelBuffer] = useState<MapPixelBuffer | null>(null);

  // Blueprint document & undo/redo state
  const [initialDoc] = useState<BlueprintDocumentV1>(() =>
    initialCachedBlueprintView
      ? parseBlueprintDocument(initialCachedBlueprintView.draftBlueprintJson || initialCachedBlueprintView.blueprintJson) ??
        createEmptyBlueprintDocument()
      : createEmptyBlueprintDocument()
  );
  const [doc, setDoc] = useState<BlueprintDocumentV1>(initialDoc);
  const [undoStack, setUndoStack] = useState<BlueprintDocumentV1[]>([]);
  const [redoStack, setRedoStack] = useState<BlueprintDocumentV1[]>([]);
  const [savedJsonSnapshot, setSavedJsonSnapshot] = useState<string>(() =>
    initialCachedBlueprintView ? JSON.stringify(initialDoc) : ''
  );
  const [blueprintMeta, setBlueprintMeta] = useState<BlueprintView | null>(initialCachedBlueprintView);

  const interiorObstacleOpacity = doc.editorPrefs.interiorObstacleOpacity ?? 20;
  const hiddenSlamWallIds = doc.editorPrefs.hiddenSlamWallIds ?? [];
  const wallSpurTrimPx = doc.editorPrefs.wallSpurTrimPx ?? 0;
  const erasedSlamPixels = doc.editorPrefs.erasedSlamPixels ?? [];
  const trimEditCount = hiddenSlamWallIds.length + erasedSlamPixels.length;
  const cleanedSlam = useMemo(
    () =>
      cleanAndStraightenSlamRaster(pixelBuffer, {
        interiorObstacleOpacity,
        hiddenWallIds: hiddenSlamWallIds,
        spurTrimPx: wallSpurTrimPx,
        erasedPixels: erasedSlamPixels,
      }),
    [pixelBuffer, interiorObstacleOpacity, hiddenSlamWallIds, wallSpurTrimPx, erasedSlamPixels]
  );
  const detectedAlignDeg = useMemo(
    () => estimateDominantWallAngleDeg(cleanedSlam.cleanedBuffer ?? pixelBuffer),
    [cleanedSlam.cleanedBuffer, pixelBuffer]
  );

  // Loading / saving / feedback state
  const [loadingBlueprint, setLoadingBlueprint] = useState(false);
  const [loadedBlueprintMapId, setLoadedBlueprintMapId] = useState<number | null>(
    initialCachedBlueprintView && initialSelectedMapId ? initialSelectedMapId : null
  );
  const [settledRasterMapId, setSettledRasterMapId] = useState<number | null>(
    initialCachedRasterUrl && initialSelectedMapId ? initialSelectedMapId : null
  );
  const activeMapRequestRef = useRef<number | null>(initialSelectedMapId);
  const [savingStatus, setSavingStatus] = useState<'DRAFT' | 'APPLIED' | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // History modal
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [versions, setVersions] = useState<BlueprintVersionView[]>([]);
  const [restoringVersionId, setRestoringVersionId] = useState<number | null>(null);

  // Editor tools & viewport state
  const [activeTool, setActiveTool] = useState<EditorTool>('select');
  const [activeSymbolKind, setActiveSymbolKind] = useState<BlueprintSymbolKind>('sofa');
  const [symbolCategory, setSymbolCategory] = useState<'all' | FurnitureCatalogItem['category']>('all');
  const [selected, setSelected] = useState<SelectedObjectRef | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Interactive drawing buffers
  const [drag, setDrag] = useState<DragInteraction | null>(null);
  const [polygonDraft, setPolygonDraft] = useState<BlueprintPoint[]>([]);
  const [hoverPt, setHoverPt] = useState<BlueprintPoint | null>(null);
  const [trimMode, setTrimMode] = useState<'pixel' | 'segment'>('pixel');
  const [trimBrushPx, setTrimBrushPx] = useState<1 | 2>(1);
  const [hoveredTrimPixel, setHoveredTrimPixel] = useState<{ x: number; y: number } | null>(null);
  const [hoveredSlamWallId, setHoveredSlamWallId] = useState<string | null>(null);
  const [snapIndicator, setSnapIndicator] = useState<BlueprintPoint | null>(null);
  const [alignPoints, setAlignPoints] = useState<BlueprintPoint[]>([]);
  const [spacePressed, setSpacePressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);
  const [shiftPressed, setShiftPressed] = useState(false);

  const rootContainerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const exportLayerRef = useRef<SVGGElement>(null);
  const rasterFileInputRef = useRef<HTMLInputElement>(null);
  const localRasterBlobRef = useRef<string | null>(null);
  const saveDraftRef = useRef<() => void>(() => {});

  const currentJson = useMemo(() => JSON.stringify(doc), [doc]);
  const isDirty = savedJsonSnapshot !== '' && currentJson !== savedJsonSnapshot;

  const pushToast = useCallback((type: 'ok' | 'err', text: string) => {
    setStatusMessage({ type, text });
  }, []);

  useEffect(() => {
    if (!statusMessage) return;
    const t = window.setTimeout(() => setStatusMessage(null), 4000);
    return () => window.clearTimeout(t);
  }, [statusMessage]);

  // Update doc with optional undo history recording
  const updateDoc = useCallback(
    (updater: (prev: BlueprintDocumentV1) => BlueprintDocumentV1, recordHistory = true) => {
      setDoc((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (recordHistory) {
          setUndoStack((u) => [...u.slice(-39), prev]);
          setRedoStack([]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const last = u[u.length - 1];
      setDoc((curr) => {
        setRedoStack((r) => [...r.slice(-39), curr]);
        return last;
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const last = r[r.length - 1];
      setDoc((curr) => {
        setUndoStack((u) => [...u.slice(-39), curr]);
        return last;
      });
      return r.slice(0, -1);
    });
  }, []);

  const loadMapData = useCallback(async (hId: number, mId: number, bypassCache = false) => {
    if (!bypassCache) {
      const cachedView = mapBlueprintApi.getCachedBlueprintView(mId);
      if (cachedView) {
        const loaded =
          parseBlueprintDocument(cachedView.draftBlueprintJson || cachedView.blueprintJson) ??
          createEmptyBlueprintDocument();
        setBlueprintMeta(cachedView);
        setDoc(loaded);
        setSavedJsonSnapshot(JSON.stringify(loaded));
        setUndoStack([]);
        setRedoStack([]);
        setSelected(null);
        setPolygonDraft([]);
        setLoadedBlueprintMapId(mId);
        setLoadingBlueprint(false);
        return;
      }
    }
    setLoadingBlueprint(true);
    try {
      const view = await mapBlueprintApi.getBlueprint(hId, mId);
      if (activeMapRequestRef.current !== mId) return;
      setBlueprintMeta(view);
      const loaded =
        parseBlueprintDocument(view.draftBlueprintJson || view.blueprintJson) ??
        createEmptyBlueprintDocument();
      setDoc(loaded);
      setSavedJsonSnapshot(JSON.stringify(loaded));
      setUndoStack([]);
      setRedoStack([]);
      setSelected(null);
      setPolygonDraft([]);
    } catch (err) {
      if (activeMapRequestRef.current !== mId) return;
      pushToast('err', err instanceof Error ? err.message : (vi ? 'Không tải được dữ liệu bản vẽ 2D.' : 'Failed to load 2D floorplan data.'));
    } finally {
      if (activeMapRequestRef.current === mId) {
        setLoadedBlueprintMapId(mId);
        setLoadingBlueprint(false);
      }
    }
  }, [pushToast, vi]);

  const selectedMapSha = selectedMap?.imageSha256 ?? null;

  // Fetch SLAM raster image + blueprint whenever selectedMapId changes
  useEffect(() => {
    if (localRasterBlobRef.current) {
      URL.revokeObjectURL(localRasterBlobRef.current);
      localRasterBlobRef.current = null;
    }
    if (!houseId || !selectedMapId) {
      activeMapRequestRef.current = null;
      setMapRasterUrl(null);
      setPixelBuffer(null);
      setRasterLoading(false);
      setLoadedBlueprintMapId(null);
      setSettledRasterMapId(null);
      return;
    }
    let cancelled = false;
    activeMapRequestRef.current = selectedMapId;
    const cachedRasterUrl = mappingApi.getCachedMapImageBlobUrl(selectedMapId, selectedMapSha);
    if (cachedRasterUrl) {
      setMapRasterUrl(cachedRasterUrl);
      setSettledRasterMapId(selectedMapId);
      setRasterLoading(false);
    } else {
      setRasterLoading(true);
    }

    mappingApi
      .getMapImageBlobUrl(selectedMapId, selectedMapSha)
      .then(async (url) => {
        if (cancelled) return;
        const buf = await loadMapImageData(url);
        if (cancelled) return;
        setPixelBuffer(buf);
        setMapRasterUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setMapRasterUrl(null);
          setPixelBuffer(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSettledRasterMapId(selectedMapId);
          setRasterLoading(false);
        }
      });

    void loadMapData(houseId, selectedMapId);

    return () => {
      cancelled = true;
      if (localRasterBlobRef.current) {
        URL.revokeObjectURL(localRasterBlobRef.current);
        localRasterBlobRef.current = null;
      }
    };
  }, [houseId, selectedMapId, selectedMapSha, loadMapData]);

  const handleLoadLocalRasterFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setRasterLoading(true);
      try {
        const { url, buffer } = await readLocalRasterFile(file);
        if (localRasterBlobRef.current) {
          URL.revokeObjectURL(localRasterBlobRef.current);
        }
        localRasterBlobRef.current = url;
        setMapRasterUrl(url);
        setPixelBuffer(buffer);
        pushToast('ok', vi ? `Đã nạp ảnh nền "${file.name}" làm mẫu theo đúng tỷ lệ.` : `Loaded background "${file.name}" as 1:1 template.`);
      } catch (err) {
        pushToast('err', err instanceof Error ? err.message : (vi ? 'Không thể đọc tệp ảnh bản đồ.' : 'Cannot read map image file.'));
      } finally {
        setRasterLoading(false);
      }
    },
    [pushToast, vi]
  );

  // Fit-to-frame stage dimensions preserving exact SLAM 1:1 width:height ratio
  const stageSize = useMemo(() => {
    const ratio = geometry.width / Math.max(1, geometry.height);
    const maxDim = 540;
    if (ratio >= 1) {
      return { w: maxDim, h: Math.round(maxDim / ratio) };
    }
    return { w: Math.round(maxDim * ratio), h: maxDim };
  }, [geometry.width, geometry.height]);

  const handleFitFrame = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const el = rootContainerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Delete selected item cleanly
  const handleDeleteSelected = useCallback(() => {
    if (!selected) return;
    updateDoc((prev) => ({
      ...prev,
      rooms: selected.type === 'room' ? prev.rooms.filter((r) => r.id !== selected.id) : prev.rooms,
      walls: selected.type === 'wall' ? prev.walls.filter((w) => w.id !== selected.id) : prev.walls,
      doors: selected.type === 'door' ? prev.doors.filter((d) => d.id !== selected.id) : prev.doors,
      labels: selected.type === 'label' ? prev.labels.filter((l) => l.id !== selected.id) : prev.labels,
      symbols: selected.type === 'symbol' ? prev.symbols.filter((s) => s.id !== selected.id) : prev.symbols,
    }));
    setSelected(null);
  }, [selected, updateDoc]);

  // Keyboard shortcuts matching screenshot hints
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if (e.code === 'Space' && !inInput) {
        e.preventDefault();
        setSpacePressed(true);
      }
      if (e.key === 'Alt') setAltPressed(true);
      if (e.key === 'Shift') setShiftPressed(true);

      if (inInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveDraftRef.current();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === 'Escape') {
        setPolygonDraft([]);
        setAlignPoints([]);
        setDrag(null);
        setActiveTool('select');
        return;
      }
      if (e.key === 'Enter' && activeTool === 'polygon' && polygonDraft.length >= 3) {
        e.preventDefault();
        const id = nextId('room');
        updateDoc((prev) => ({
          ...prev,
          rooms: [
            ...prev.rooms,
            {
              id,
              kind: 'polygon',
              name: `${vi ? 'Phòng' : 'Room'} ${prev.rooms.length + 1}`,
              points: polygonDraft,
              fillColor: '#dbeafe',
              strokeColor: '#1e3a8a',
              strokeWidth: 0.45,
              opacity: 0.78,
              showArea: true,
            },
          ],
        }));
        setPolygonDraft([]);
        setSelected({ type: 'room', id });
        setActiveTool('select');
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }

      const keyMap: Record<string, EditorTool> = {
        v: 'select',
        h: 'pan',
        e: 'trim_wall',
        r: 'room',
        b: 'corridor',
        p: 'polygon',
        w: 'wall',
        d: 'door',
        t: 'label',
        l: 'symbol',
      };
      const nextTool = keyMap[e.key.toLowerCase()];
      if (nextTool && !e.ctrlKey && !e.metaKey) {
        setPolygonDraft([]);
        setAlignPoints([]);
        setHoveredSlamWallId(null);
        setActiveTool(nextTool);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key === 'Alt') setAltPressed(false);
      if (e.key === 'Shift') setShiftPressed(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeTool, polygonDraft, selected, handleDeleteSelected, handleRedo, handleUndo, updateDoc]);

  const clientToSlamPct = useCallback((clientX: number, clientY: number): BlueprintPoint | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const transformed = pt.matrixTransform(ctm.inverse());
    return {
      x: clampPct(transformed.x),
      y: clampPct(transformed.y),
    };
  }, []);

  const resolveSnappedPoint = useCallback(
    (raw: BlueprintPoint, excludeId?: string): BlueprintPoint => {
      const snapOn = doc.editorPrefs.snapEnabled && !altPressed;
      const res = snapBlueprintPoint(raw, doc, geometry, {
        snapEnabled: snapOn,
        gridEnabled: doc.editorPrefs.gridEnabled,
        gridStepM: doc.editorPrefs.gridStepM,
        excludeId,
      });
      setSnapIndicator(res.snappedTo === 'vertex' ? res.point : null);
      return res.point;
    },
    [doc, geometry, altPressed]
  );

  // Commit Save Draft / Apply Map to Backend
  const handleSave = useCallback(
    async (targetStatus: 'DRAFT' | 'APPLIED'): Promise<boolean> => {
      if (!houseId || !selectedMapId) return false;
      setSavingStatus(targetStatus);
      try {
        const jsonString = JSON.stringify(doc);
        const view = await mapBlueprintApi.saveBlueprint(houseId, selectedMapId, {
          blueprintJson: jsonString,
          status: targetStatus,
          title:
            targetStatus === 'APPLIED'
              ? (vi
                  ? `Áp dụng bản đồ (${doc.rooms.length} phòng, ${doc.walls.length} tường)`
                  : `Apply map (${doc.rooms.length} rooms, ${doc.walls.length} walls)`)
              : (vi ? `Bản nháp (${doc.rooms.length} phòng)` : `Draft (${doc.rooms.length} rooms)`),
        });
        setBlueprintMeta(view);
        setSavedJsonSnapshot(jsonString);
        dispatchBlueprintUpdated(selectedMapId, doc);
        const navDeg = ((Math.round(doc.editorPrefs.mapRotationDeg / 90) * 90) % 360 + 360) % 360;
        try {
          localStorage.setItem(`hsmibot_map_rotation_${houseId}`, String(navDeg));
        } catch {
          /* ignore storage quota errors */
        }
        pushToast(
          'ok',
          targetStatus === 'APPLIED'
            ? (vi
                ? 'Đã áp dụng sơ đồ 2D lên toàn hệ thống theo đúng tỷ lệ bản đồ của robot.'
                : 'Applied 2D floorplan system-wide (1:1 scale with robot map).')
            : (vi ? 'Đã lưu nháp bản vẽ 2D vào máy chủ.' : 'Saved 2D floorplan draft to server.')
        );
        return true;
      } catch (err) {
        const apiErr = err instanceof Error ? err.message : (vi ? 'Không thể lưu bản vẽ 2D.' : 'Could not save 2D floorplan.');
        pushToast('err', apiErr);
        return false;
      } finally {
        setSavingStatus(null);
      }
    },
    [houseId, selectedMapId, doc, pushToast, vi]
  );

  useEffect(() => {
    onDirtyStateChange?.(isDirty, () => handleSave('DRAFT'));
  }, [isDirty, handleSave, onDirtyStateChange]);

  useEffect(() => {
    return () => {
      onDirtyStateChange?.(false);
    };
  }, [onDirtyStateChange]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  saveDraftRef.current = () => {
    if (savingStatus === null) void handleSave('DRAFT');
  };

  const handleHideSlamWallSegment = useCallback(
    (segmentId: string) => {
      updateDoc(
        (prev) => {
          const prevIds = prev.editorPrefs.hiddenSlamWallIds ?? [];
          if (prevIds.includes(segmentId)) return prev;
          return {
            ...prev,
            editorPrefs: {
              ...prev.editorPrefs,
              cleanSlamWalls: true,
              hiddenSlamWallIds: [...prevIds, segmentId],
            },
          };
        },
        true
      );
      setHoveredSlamWallId(null);
    },
    [updateDoc]
  );

  const handleResetSlamWallTrims = useCallback(() => {
    updateDoc(
      (prev) => ({
        ...prev,
        editorPrefs: {
          ...prev.editorPrefs,
          hiddenSlamWallIds: [],
          wallSpurTrimPx: 0,
          erasedSlamPixels: [],
        },
      }),
      true
    );
    setHoveredSlamWallId(null);
    setHoveredTrimPixel(null);
    pushToast('ok', vi ? 'Đã khôi phục toàn bộ nét tường gốc.' : 'Restored all original straightened walls.');
  }, [pushToast, updateDoc, vi]);

  const brushOriginFromPct = useCallback(
    (pt: BlueprintPoint): { x: number; y: number } => {
      if (trimBrushPx === 2 && geometry.width >= 2 && geometry.height >= 2) {
        return {
          x: Math.min(geometry.width - 2, Math.max(0, Math.round((pt.x / 100) * geometry.width - 1))),
          y: Math.min(geometry.height - 2, Math.max(0, Math.round((pt.y / 100) * geometry.height - 1))),
        };
      }
      return {
        x: Math.min(geometry.width - 1, Math.max(0, Math.floor((pt.x / 100) * geometry.width))),
        y: Math.min(geometry.height - 1, Math.max(0, Math.floor((pt.y / 100) * geometry.height))),
      };
    },
    [geometry.height, geometry.width, trimBrushPx]
  );

  const eraseSlamPixelsAt = useCallback(
    (pt: BlueprintPoint) => {
      const origin = brushOriginFromPct(pt);
      const additions: string[] = [];
      for (let dy = 0; dy < trimBrushPx; dy++) {
        for (let dx = 0; dx < trimBrushPx; dx++) {
          const px = origin.x + dx;
          const py = origin.y + dy;
          if (px >= 0 && px < geometry.width && py >= 0 && py < geometry.height) {
            additions.push(`${px},${py}`);
          }
        }
      }
      if (!additions.length) return;
      setDoc((prev) => {
        const existing = prev.editorPrefs.erasedSlamPixels ?? [];
        const existingSet = new Set(existing);
        const newKeys = additions.filter((k) => !existingSet.has(k));
        if (newKeys.length === 0) return prev;
        return {
          ...prev,
          editorPrefs: {
            ...prev.editorPrefs,
            cleanSlamWalls: true,
            erasedSlamPixels: [...existing, ...newKeys],
          },
        };
      });
    },
    [brushOriginFromPct, geometry.height, geometry.width, trimBrushPx]
  );

  const openVersionHistory = useCallback(async () => {
    if (!houseId || !selectedMapId) return;
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const list = await mapBlueprintApi.listVersions(houseId, selectedMapId);
      setVersions(list);
    } catch (err) {
      pushToast('err', err instanceof Error ? err.message : (vi ? 'Không tải được lịch sử phiên bản.' : 'Failed to load version history.'));
    } finally {
      setHistoryLoading(false);
    }
  }, [houseId, selectedMapId, pushToast, vi]);

  const handleLoadVersionIntoEditor = useCallback(
    (ver: BlueprintVersionView) => {
      const parsed = parseBlueprintDocument(ver.blueprintJson);
      if (!parsed) {
        pushToast('err', vi ? 'Phiên bản này không có dữ liệu bản vẽ hợp lệ.' : 'This version does not contain valid JSON data.');
        return;
      }
      updateDoc(() => parsed);
      setSelected(null);
      setHistoryOpen(false);
      pushToast(
        'ok',
        vi
          ? `Đã nạp phiên bản #${ver.versionNo} vào trình chỉnh sửa. Nhấn "Áp dụng bản đồ" để dùng.`
          : `Loaded version #${ver.versionNo} into editor. Click "Apply Map" to use.`
      );
    },
    [updateDoc, pushToast, vi]
  );

  const handleRestoreVersion = useCallback(
    async (ver: BlueprintVersionView) => {
      if (!houseId || !selectedMapId) return;
      setRestoringVersionId(ver.versionId);
      try {
        const view = await mapBlueprintApi.restoreVersion(houseId, selectedMapId, ver.versionId);
        setBlueprintMeta(view);
        const restored = parseBlueprintDocument(view.blueprintJson) ?? createEmptyBlueprintDocument();
        setDoc(restored);
        setSavedJsonSnapshot(JSON.stringify(restored));
        setSelected(null);
        setHistoryOpen(false);
        pushToast('ok', vi ? `Đã khôi phục & áp dụng phiên bản #${ver.versionNo}.` : `Restored & applied version #${ver.versionNo}.`);
      } catch (err) {
        pushToast('err', err instanceof Error ? err.message : (vi ? 'Lỗi khôi phục.' : 'Restore failed.'));
      } finally {
        setRestoringVersionId(null);
      }
    },
    [houseId, selectedMapId, pushToast, vi]
  );

  // Update map rotation cleanly inside editorPrefs
  const setMapRotation = useCallback(
    (deg: number) => {
      const normalized = normalizeDeg(deg);
      updateDoc(
        (prev) => ({
          ...prev,
          editorPrefs: { ...prev.editorPrefs, mapRotationDeg: normalized },
        }),
        false
      );
    },
    [updateDoc]
  );

  // Close & commit polygon when clicking starting vertex
  const closePolygonDraft = useCallback(
    (pts: BlueprintPoint[]) => {
      if (pts.length < 3) return;
      const id = nextId('room');
      updateDoc((prev) => ({
        ...prev,
        rooms: [
          ...prev.rooms,
          {
            id,
            kind: 'polygon',
            name: `${vi ? 'Phòng' : 'Room'} ${prev.rooms.length + 1}`,
            points: pts,
            fillColor: '#ede9fe',
            strokeColor: '#4c1d95',
            strokeWidth: 0.45,
            opacity: 0.78,
            showArea: true,
          },
        ],
      }));
      setPolygonDraft([]);
      setSelected({ type: 'room', id });
      setActiveTool('select');
    },
    [updateDoc, vi]
  );

  // Mouse handlers on viewport
  const handleViewportMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (previewMode) return;
    if (e.button === 1 || spacePressed || activeTool === 'pan') {
      e.preventDefault();
      setDrag({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      });
      return;
    }

    if (e.button !== 0) return;
    const rawPt = clientToSlamPct(e.clientX, e.clientY);
    if (!rawPt) return;

    if (activeTool === 'trim_wall' && !previewMode && trimMode === 'pixel' && !spacePressed) {
      setHoveredTrimPixel(brushOriginFromPct(rawPt));
    }

    if (drag?.kind === 'erase_slam_pixels') {
      eraseSlamPixelsAt(rawPt);
      return;
    }
    const pt = resolveSnappedPoint(rawPt);

    if (activeTool === 'trim_wall') {
      if (trimMode === 'pixel') {
        const snapshot = doc;
        eraseSlamPixelsAt(rawPt);
        setDrag({ kind: 'erase_slam_pixels', snapshot });
      }
      return;
    }

    if (activeTool === 'align_wall') {
      const next = [...alignPoints, rawPt];
      if (next.length < 2) {
        setAlignPoints(next);
        return;
      }
      const [a, b] = next;
      const dxPhys = ((b.x - a.x) / 100) * geometry.width;
      const dyPhys = ((b.y - a.y) / 100) * geometry.height;
      const rawAngle = (Math.atan2(dyPhys, dxPhys) * 180) / Math.PI;
      const targetAxis = Math.round(rawAngle / 90) * 90;
      const newRot = normalizeDeg(targetAxis - rawAngle);
      setMapRotation(newRot);
      setAlignPoints([]);
      setActiveTool('select');
      pushToast('ok', vi ? `Đã căn thẳng bản đồ (${newRot}°) theo tường vừa chọn.` : `Straightened map (${newRot}°) along selected wall.`);
      return;
    }

    if (activeTool === 'room' || activeTool === 'corridor') {
      setDrag({ kind: 'draw_rect', mode: activeTool, start: pt, current: pt });
      return;
    }

    if (activeTool === 'wall') {
      setDrag({ kind: 'draw_wall', start: pt, current: pt });
      return;
    }

    if (activeTool === 'door') {
      setDrag({ kind: 'draw_door', start: pt, current: pt });
      return;
    }

    if (activeTool === 'polygon') {
      if (polygonDraft.length >= 3) {
        const first = polygonDraft[0];
        if (Math.hypot(pt.x - first.x, pt.y - first.y) < 1.8) {
          closePolygonDraft(polygonDraft);
          return;
        }
      }
      setPolygonDraft((prev) => [...prev, pt]);
      return;
    }

    if (activeTool === 'label') {
      const id = nextId('lbl');
      updateDoc((prev) => ({
        ...prev,
        labels: [
          ...prev.labels,
          {
            id,
            text: `${vi ? 'Khu vực' : 'Area'} ${prev.labels.length + 1}`,
            x: pt.x,
            y: pt.y,
            fontSize: 1.5,
            color: '#0f172a',
            backgroundColor: '#ffffff',
          },
        ],
      }));
      setSelected({ type: 'label', id });
      setActiveTool('select');
      return;
    }

    if (activeTool === 'symbol') {
      const stamp = FURNITURE_CATALOG.find((s) => s.kind === activeSymbolKind) ?? FURNITURE_CATALOG[0];
      const id = nextId('sym');
      updateDoc((prev) => ({
        ...prev,
        symbols: [
          ...prev.symbols,
          {
            id,
            symbolType: stamp.kind,
            name: getSymbolShortLabel(stamp, lang),
            x: pt.x,
            y: pt.y,
            widthPct: stamp.defaultW,
            heightPct: stamp.defaultH,
            rotationDeg: 0,
            color: stamp.color,
            showLabel: true,
          },
        ],
      }));
      setSelected({ type: 'symbol', id });
      setActiveTool('select');
      return;
    }

    // Select mode fallback hit-test on empty canvas click
    if (activeTool === 'select') {
      // Check walls/doors/labels/rooms if event bubbled up to viewport
      const hitWall = doc.walls.find(
        (w) => w.visible !== false && distanceToSegment(rawPt, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }) < 1.5
      );
      if (hitWall) {
        setSelected({ type: 'wall', id: hitWall.id });
        setDrag({ kind: 'move_object', ref: { type: 'wall', id: hitWall.id }, lastPt: rawPt, snapshot: doc });
        return;
      }
      const hitRoom = [...doc.rooms].reverse().find((r) => r.visible !== false && isPointInPolygon(rawPt, r.points));
      if (hitRoom) {
        setSelected({ type: 'room', id: hitRoom.id });
        setDrag({ kind: 'move_object', ref: { type: 'room', id: hitRoom.id }, lastPt: rawPt, snapshot: doc });
        return;
      }
      setSelected(null);
    }
  };

  const handleObjectSelect = (ref: SelectedObjectRef, e: React.MouseEvent | React.PointerEvent) => {
    if (previewMode || activeTool !== 'select' || spacePressed) return;
    setSelected(ref);
    const pt = clientToSlamPct(e.clientX, e.clientY);
    if (!pt) return;
    setDrag({ kind: 'move_object', ref, lastPt: pt, snapshot: doc });
  };

  const handleViewportMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (drag?.kind === 'pan') {
      setPan({
        x: drag.origPanX + (e.clientX - drag.startClientX),
        y: drag.origPanY + (e.clientY - drag.startClientY),
      });
      return;
    }

    const rawPt = clientToSlamPct(e.clientX, e.clientY);
    if (!rawPt) return;

    if (activeTool === 'trim_wall' && !previewMode && trimMode === 'pixel' && !spacePressed) {
      setHoveredTrimPixel(brushOriginFromPct(rawPt));
    }

    if (drag?.kind === 'erase_slam_pixels') {
      eraseSlamPixelsAt(rawPt);
      return;
    }

    if (drag?.kind === 'move_object') {
      const dx = rawPt.x - drag.lastPt.x;
      const dy = rawPt.y - drag.lastPt.y;
      setDrag({ ...drag, lastPt: rawPt });
      setDoc((prev) => {
        const { type, id } = drag.ref;
        if (type === 'room') {
          return {
            ...prev,
            rooms: prev.rooms.map((r) => (r.id === id && !r.locked ? translateRoom(r, dx, dy) : r)),
          };
        }
        if (type === 'wall') {
          return {
            ...prev,
            walls: prev.walls.map((w) => (w.id === id && !w.locked ? translateWall(w, dx, dy) : w)),
          };
        }
        if (type === 'door') {
          return {
            ...prev,
            doors: prev.doors.map((d) => (d.id === id && !d.locked ? translateDoor(d, dx, dy) : d)),
          };
        }
        if (type === 'label') {
          return {
            ...prev,
            labels: prev.labels.map((l) => (l.id === id && !l.locked ? translateLabel(l, dx, dy) : l)),
          };
        }
        return {
          ...prev,
          symbols: prev.symbols.map((s) => (s.id === id && !s.locked ? translateSymbol(s, dx, dy) : s)),
        };
      });
      return;
    }

    if (drag?.kind === 'move_room_vertex') {
      const snapped = resolveSnappedPoint(rawPt, drag.roomId);
      setDoc((prev) => ({
        ...prev,
        rooms: prev.rooms.map((r) => {
          if (r.id !== drag.roomId) return r;
          if (r.kind !== 'polygon' && drag.snapshotRoomPoints.length === 4) {
            const anchor = drag.snapshotRoomPoints[(drag.vertexIdx + 2) % 4];
            return {
              ...r,
              points: buildScreenAlignedRectPolygon(
                anchor,
                snapped,
                prev.editorPrefs.mapRotationDeg,
                geometry
              ),
            };
          }
          return {
            ...r,
            points: r.points.map((p, idx) => (idx === drag.vertexIdx ? snapped : p)),
          };
        }),
      }));
      return;
    }

    if (drag?.kind === 'move_room_edge') {
      const snapped = resolveSnappedPoint(rawPt, drag.roomId);
      setDoc((prev) => ({
        ...prev,
        rooms: prev.rooms.map((r) =>
          r.id === drag.roomId
            ? {
                ...r,
                points: moveRoomEdge(drag.snapshotRoomPoints, drag.edgeIdx, snapped, geometry),
              }
            : r
        ),
      }));
      return;
    }

    if (drag?.kind === 'move_wall_end') {
      const snapped = resolveSnappedPoint(rawPt, drag.wallId);
      setDoc((prev) => ({
        ...prev,
        walls: prev.walls.map((w) =>
          w.id === drag.wallId
            ? drag.end === 'start'
              ? { ...w, x1: snapped.x, y1: snapped.y }
              : { ...w, x2: snapped.x, y2: snapped.y }
            : w
        ),
      }));
      return;
    }

    if (drag?.kind === 'resize_symbol') {
      const safeW = Math.max(1, geometry.width || 100);
      const safeH = Math.max(1, geometry.height || 100);
      const aspectScaleY = safeW / safeH;
      setDoc((prev) => ({
        ...prev,
        symbols: prev.symbols.map((s) => {
          if (s.id !== drag.symbolId) return s;
          const rx = rawPt.x - s.x;
          const ry = (rawPt.y - s.y) / aspectScaleY;
          const rad = ((s.rotationDeg || 0) * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const lx = rx * cos + ry * sin;
          const ly = -rx * sin + ry * cos;
          const nextW = Math.max(1.5, Math.min(60, Number((Math.abs(lx) * 2).toFixed(2))));
          const nextH = Math.max(1.5, Math.min(60, Number((Math.abs(ly) * 2).toFixed(2))));
          return {
            ...s,
            widthPct: drag.axis === 'y' ? s.widthPct : nextW,
            heightPct: drag.axis === 'x' ? s.heightPct : nextH,
          };
        }),
      }));
      return;
    }

    const snapped = resolveSnappedPoint(rawPt);
    setHoverPt(snapped);

    if (drag?.kind === 'draw_rect') {
      setDrag({ ...drag, current: snapped });
    } else if (drag?.kind === 'draw_wall' || drag?.kind === 'draw_door') {
      const constrained = shiftPressed
        ? lockScreenAxisPoint(drag.start, snapped, doc.editorPrefs.mapRotationDeg, geometry)
        : snapped;
      setDrag({ ...drag, current: constrained });
    }
  };

  const handleViewportMouseUp = () => {
    if (!drag) return;

    if (
      drag.kind === 'move_object' ||
      drag.kind === 'move_room_vertex' ||
      drag.kind === 'move_room_edge' ||
      drag.kind === 'move_wall_end' ||
      drag.kind === 'resize_symbol' ||
      drag.kind === 'erase_slam_pixels'
    ) {
      const snapshotJson = JSON.stringify(drag.snapshot);
      if (snapshotJson !== JSON.stringify(doc)) {
        setUndoStack((u) => [...u.slice(-39), drag.snapshot]);
        setRedoStack([]);
      }
      setDrag(null);
      return;
    }

    if (drag.kind === 'draw_rect') {
      const poly = buildScreenAlignedRectPolygon(
        drag.start,
        drag.current,
        doc.editorPrefs.mapRotationDeg,
        geometry
      );
      const wM = computeSegmentLengthM(poly[0], poly[1], geometry.width, geometry.height, geometry.resolution);
      const hM = computeSegmentLengthM(poly[1], poly[2], geometry.width, geometry.height, geometry.resolution);
      if (wM >= 0.15 && hM >= 0.15) {
        const id = nextId(drag.mode);
        const palette = [
          { fill: '#dbeafe', stroke: '#1e3a8a' },
          { fill: '#fce7f3', stroke: '#831843' },
          { fill: '#fef3c7', stroke: '#78350f' },
          { fill: '#dcfce7', stroke: '#14532d' },
          { fill: '#ede9fe', stroke: '#4c1d95' },
        ];
        const swatch =
          drag.mode === 'corridor'
            ? { fill: '#f1f5f9', stroke: '#334155' }
            : palette[doc.rooms.length % palette.length];
        updateDoc((prev) => ({
          ...prev,
          rooms: [
            ...prev.rooms,
            {
              id,
              kind: drag.mode,
              name:
                drag.mode === 'corridor'
                  ? `${vi ? 'Hành lang' : 'Corridor'} ${prev.rooms.filter((r) => r.kind === 'corridor').length + 1}`
                  : `${vi ? 'Phòng' : 'Room'} ${String(prev.rooms.filter((r) => r.kind !== 'corridor').length + 1).padStart(2, '0')}`,
              points: poly,
              fillColor: swatch.fill,
              strokeColor: swatch.stroke,
              strokeWidth: 0.45,
              opacity: 0.78,
              showArea: true,
            },
          ],
        }));
        setSelected({ type: 'room', id });
        setActiveTool('select');
      }
      setDrag(null);
      return;
    }

    if (drag.kind === 'draw_wall') {
      const lenM = computeSegmentLengthM(
        drag.start,
        drag.current,
        geometry.width,
        geometry.height,
        geometry.resolution
      );
      if (lenM >= 0.12) {
        const id = nextId('wall');
        updateDoc((prev) => ({
          ...prev,
          walls: [
            ...prev.walls,
            {
              id,
              name: `${vi ? 'Tường' : 'Wall'} ${prev.walls.length + 1}`,
              x1: drag.start.x,
              y1: drag.start.y,
              x2: drag.current.x,
              y2: drag.current.y,
              thickness: 0.7,
              color: '#0f172a',
            },
          ],
        }));
        setSelected({ type: 'wall', id });
      }
      setDrag(null);
      return;
    }

    if (drag.kind === 'draw_door') {
      const dxPct = drag.current.x - drag.start.x;
      const dyPct = drag.current.y - drag.start.y;
      const rawDist = Math.hypot(dxPct, dyPct);
      const lengthPct = rawDist >= 1.5 ? Math.min(20, rawDist) : 6.5;
      const dxPhys = (dxPct / 100) * geometry.width;
      const dyPhys = (dyPct / 100) * geometry.height;
      const angleDeg = rawDist >= 1.5 ? (Math.atan2(dyPhys, dxPhys) * 180) / Math.PI : -doc.editorPrefs.mapRotationDeg;
      const id = nextId('door');
      updateDoc((prev) => ({
        ...prev,
        doors: [
          ...prev.doors,
          {
            id,
            name: `${vi ? 'Cửa' : 'Door'} ${prev.doors.length + 1}`,
            x: drag.start.x,
            y: drag.start.y,
            lengthPct: Number(lengthPct.toFixed(2)),
            angleDeg: Number(angleDeg.toFixed(1)),
            swingDir: 1,
            color: '#d97706',
          },
        ],
      }));
      setSelected({ type: 'door', id });
      setDrag(null);
      return;
    }

    setDrag(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom((z) => Math.max(0.35, Math.min(4.5, Number((z * factor).toFixed(2)))));
  };

  // Export clean 1:1 PNG directly from SVG vectors
  const handleExportPng = useCallback(() => {
    const groupEl = exportLayerRef.current;
    if (!groupEl) return;
    const exportW = 1600;
    const exportH = Math.max(400, Math.round(exportW * (geometry.height / Math.max(1, geometry.width))));

    const serializer = new XMLSerializer();
    const layerMarkup = serializer.serializeToString(groupEl);
    const svgString = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${exportW}" height="${exportH}" viewBox="0 0 100 100" preserveAspectRatio="none">
        <rect x="0" y="0" width="100" height="100" fill="#ffffff" />
        ${layerMarkup}
      </svg>
    `.trim();

    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = exportW;
      canvas.height = exportH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, exportW, exportH);
        ctx.drawImage(img, 0, 0, exportW, exportH);
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            const dlUrl = URL.createObjectURL(pngBlob);
            const a = document.createElement('a');
            a.href = dlUrl;
            a.download = `floorplan-2d-${selectedMap?.robotMapKey || 'map'}-1to1.png`;
            a.click();
            URL.revokeObjectURL(dlUrl);
          }
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, [geometry.height, geometry.width, selectedMap?.robotMapKey]);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `blueprint-2d-${selectedMap?.robotMapKey || 'map'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [doc, selectedMap?.robotMapKey]);

  const handleImportJson = useCallback(
    (file: File) => {
      file.text().then((txt) => {
        const parsed = parseBlueprintDocument(txt);
        if (!parsed) {
          pushToast('err', vi ? 'Tệp đã chọn không đúng định dạng sơ đồ 2D.' : 'Invalid 2D floorplan JSON format.');
          return;
        }
        updateDoc(() => parsed);
        setSelected(null);
        pushToast('ok', vi ? 'Đã nạp sơ đồ 2D từ tệp bản vẽ.' : 'Imported 2D floorplan from JSON file.');
      });
    },
    [pushToast, updateDoc, vi]
  );

  // Selected room/wall/symbol for editing vertex & corner handles
  const activeSelectedRoom = selected?.type === 'room' ? doc.rooms.find((r) => r.id === selected.id) : undefined;
  const activeSelectedWall = selected?.type === 'wall' ? doc.walls.find((w) => w.id === selected.id) : undefined;
  const activeSelectedSymbol = selected?.type === 'symbol' ? doc.symbols.find((s) => s.id === selected.id) : undefined;
  const displayedRasterUrl =
    doc.editorPrefs.cleanSlamWalls !== false && cleanedSlam.dataUrl ? cleanedSlam.dataUrl : mapRasterUrl;

  if (!houseId) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        {vi
          ? 'Vui lòng chọn ngôi nhà trước khi chỉnh giao diện bản đồ 2D.'
          : 'Please select a house before opening the 2D floorplan editor.'}
      </div>
    );
  }

  const isInitialMapDataLoading =
    mapsLoading ||
    !mapsLoaded ||
    (maps.length > 0 &&
      (selectedMapId === null ||
        loadingBlueprint ||
        rasterLoading ||
        loadedBlueprintMapId !== selectedMapId ||
        settledRasterMapId !== selectedMapId));

  // YouTube / Facebook-style Skeleton Shimmer while SLAM map list, 2D blueprint JSON, and SLAM background image finish loading
  if (isInitialMapDataLoading) {
    return (
      <div
        className="h-[calc(100vh-4rem)] flex flex-col bg-slate-50 overflow-hidden select-none"
        aria-busy="true"
        aria-label={vi ? 'Đang tải bản đồ 2D...' : 'Loading 2D floorplan...'}
      >
        {/* Top Action Bar Skeleton */}
        <div className="bg-white border-b border-slate-200 px-5 py-2 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <ShimmerBlock className="h-6 w-28 rounded-full" />
            <ShimmerBlock className="hidden sm:block h-3.5 w-48 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <ShimmerBlock className="h-7 w-20 rounded-lg" />
            <ShimmerBlock className="h-7 w-20 rounded-lg" />
            <ShimmerBlock className="h-7 w-24 rounded-lg" />
            <ShimmerBlock className="h-7 w-32 rounded-lg" />
          </div>
        </div>

        {/* Toolbar Row 1 Skeleton */}
        <div className="bg-white border-b border-slate-200 px-5 py-2 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-hidden">
            {[72, 80, 72, 88, 76, 68, 64, 68, 108].map((w, idx) => (
              <div
                key={idx}
                style={{ width: w }}
                className="h-7 rounded-lg shrink-0 animate-shimmer"
              />
            ))}
          </div>
          <ShimmerBlock className="h-7 w-24 rounded-lg shrink-0" />
        </div>

        {/* Toolbar Row 2 Skeleton */}
        <div className="bg-white border-b border-slate-200 px-5 py-1.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <ShimmerBlock className="h-6 w-16 rounded" />
            <ShimmerBlock className="h-6 w-16 rounded" />
            <span className="h-4 w-px bg-slate-200" />
            <ShimmerBlock className="h-6 w-48 rounded" />
            <ShimmerBlock className="h-6 w-28 rounded" />
            <ShimmerBlock className="h-6 w-28 rounded" />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ShimmerBlock className="h-6 w-24 rounded" />
            <ShimmerBlock className="h-6 w-16 rounded" />
          </div>
        </div>

        {/* Main Split Workspace Skeleton: Center Canvas + Right Inspector */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="px-4 py-2 bg-slate-100/80 border-b border-slate-200/80 flex items-center gap-2">
              <ShimmerBlock className="h-3 w-20 rounded" />
              <ShimmerBlock className="h-3 w-64 rounded" />
            </div>

            <div className="flex-1 bg-[#f1f5f9] flex items-center justify-center p-6">
              <div className="w-[460px] max-w-full aspect-square max-h-full bg-white rounded-xl border border-slate-200/90 shadow-md p-6 flex flex-col justify-between">
                <div className="grid grid-cols-12 gap-3 h-2/5">
                  <div className="col-span-5 rounded-lg bg-slate-100 border border-slate-200/80 p-3 flex flex-col justify-center items-center gap-1.5">
                    <ShimmerBlock className="h-2.5 w-16 rounded" />
                    <ShimmerBlock className="h-2 w-10 rounded" />
                  </div>
                  <div className="col-span-7 rounded-lg bg-slate-50 border border-slate-200/80 p-3 flex flex-col justify-center items-center gap-1.5">
                    <ShimmerBlock className="h-2.5 w-20 rounded" />
                    <ShimmerBlock className="h-2 w-12 rounded" />
                  </div>
                </div>
                <ShimmerBlock className="h-6 rounded my-3" />
                <div className="grid grid-cols-12 gap-3 h-2/5">
                  <div className="col-span-7 rounded-lg bg-slate-50 border border-slate-200/80 p-3 flex flex-col justify-center items-center gap-1.5">
                    <ShimmerBlock className="h-2.5 w-24 rounded" />
                    <ShimmerBlock className="h-2 w-14 rounded" />
                  </div>
                  <div className="col-span-5 rounded-lg bg-slate-100 border border-slate-200/80 p-3 flex flex-col justify-center items-center gap-1.5">
                    <ShimmerBlock className="h-2.5 w-14 rounded" />
                    <ShimmerBlock className="h-2 w-10 rounded" />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border-t border-slate-200 px-5 py-2.5 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-4">
                <ShimmerBlock className="h-4 w-36 rounded" />
                <ShimmerBlock className="h-4 w-28 rounded" />
                <ShimmerBlock className="h-4 w-36 rounded" />
              </div>
              <ShimmerBlock className="h-3.5 w-44 rounded" />
            </div>
          </div>

          {/* Right Inspector Panel Skeleton */}
          <aside className="hidden lg:flex w-80 bg-white border-l border-slate-200 flex-col p-4 space-y-5 shrink-0">
            <div className="flex items-center justify-between">
              <ShimmerBlock className="h-3.5 w-20 rounded" />
              <ShimmerBlock className="h-5 w-16 rounded-full" />
            </div>
            <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-5 flex flex-col items-center gap-2.5">
              <ShimmerBlock className="w-10 h-10 rounded-full" />
              <ShimmerBlock className="h-3.5 w-36 rounded" />
              <ShimmerBlock className="h-2.5 w-48 rounded" />
              <ShimmerBlock className="h-7 w-24 rounded-lg mt-1" />
            </div>
            <div className="rounded-xl border border-slate-200/70 bg-slate-50/50 p-3.5 space-y-2.5">
              <ShimmerBlock className="h-3 w-36 rounded" />
              <ShimmerBlock className="h-3 w-48 rounded" />
              <ShimmerBlock className="h-2.5 w-full rounded-full" />
            </div>
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <ShimmerBlock className="h-3.5 w-28 rounded" />
                <ShimmerBlock className="h-4 w-5 rounded-full" />
              </div>
              {[0, 1, 2].map((r) => (
                <ShimmerBlock key={r} className="h-8 w-full rounded-lg" />
              ))}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  if (!mapsLoading && maps.length === 0) {
    return (
      <div className="p-10 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-slate-200 m-6">
        <Hexagon className="w-10 h-10 text-slate-300 mb-3" />
        <h2 className="text-base font-bold text-slate-900">
          {vi ? 'Ngôi nhà chưa có bản đồ nào' : 'No floor maps found for this house'}
        </h2>
        <p className="text-xs text-slate-500 mt-1 max-w-md">
          {vi
            ? 'Hãy quét bản đồ mới bằng Robot ở mục Quét bản đồ hoặc tải bản đồ lên trước khi vẽ giao diện 2D.'
            : 'Scan a floor map using your Robot in Mapping Studio or upload a map before drawing 1:1 2D floorplans.'}
        </p>
        {onNavigateTab && (
          <button
            type="button"
            onClick={() => onNavigateTab('mapping_studio')}
            className="mt-4 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 cursor-pointer"
          >
            {vi ? 'Đi tới Quét bản đồ' : 'Go to Mapping Studio'}
          </button>
        )}
      </div>
    );
  }

  return (
    <div ref={rootContainerRef} className="h-[calc(100vh-4rem)] flex flex-col bg-slate-50 overflow-hidden animate-in fade-in duration-200">
      {/* Compact Studio Action Bar (title & Source SLAM selector are integrated in top Header) */}
      <div className="bg-white border-b border-slate-200 px-5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          {/* Mobile fallback SLAM selector (desktop uses top Header) */}
          <div className="flex md:hidden items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500">
              {vi ? 'Bản đồ nền:' : 'Base Map:'}
            </span>
            <select
              value={selectedMapId ?? ''}
              onChange={(e) => setSelectedMapId(Number(e.target.value))}
              className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
            >
              {maps.map((m) => (
                <option key={m.mapId} value={m.mapId}>
                  {m.mapName} ({m.width}×{m.height}){m.active ? (vi ? ' ★ Đang dùng' : ' ★ Active') : ''}
                </option>
              ))}
            </select>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
              isDirty
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : blueprintMeta?.blueprintJson
                ? 'bg-sky-50 text-sky-700 border border-sky-200'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isDirty ? 'bg-emerald-500' : blueprintMeta?.blueprintJson ? 'bg-sky-600' : 'bg-slate-400'
              }`}
            />
            {isDirty
              ? (vi ? 'Có thay đổi chưa lưu' : 'Unsaved changes')
              : blueprintMeta?.draftStatus === 'DRAFT'
              ? (vi ? 'Đang mở bản nháp' : 'Editing draft')
              : blueprintMeta?.blueprintJson
              ? (vi ? 'Đã áp dụng' : '1:1 Applied')
              : (vi ? 'Chưa có bản vẽ' : 'No floorplan')}
          </span>

          <span className="hidden sm:inline text-[11px] text-slate-400">
            {doc.rooms.length} {vi ? 'phòng' : 'rooms'} · {doc.walls.length} {vi ? 'tường' : 'walls'} · {doc.doors.length} {vi ? 'cửa' : 'doors'} · {doc.symbols.length} {vi ? 'nội thất' : 'furniture'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => void openVersionHistory()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            {vi ? 'Lịch sử' : 'History'}
          </button>

          <button
            type="button"
            disabled={loadingBlueprint}
            onClick={() => houseId && selectedMapId && void loadMapData(houseId, selectedMapId, true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingBlueprint ? 'animate-spin' : ''}`} />
            {vi ? 'Tải lại' : 'Reload'}
          </button>

          <button
            type="button"
            disabled={savingStatus !== null}
            onClick={() => void handleSave('DRAFT')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {savingStatus === 'DRAFT' ? (vi ? 'Đang lưu...' : 'Saving...') : (vi ? 'Lưu nháp' : 'Save Draft')}
          </button>

          <button
            type="button"
            disabled={savingStatus !== null}
            onClick={() => void handleSave('APPLIED')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            {savingStatus === 'APPLIED' ? (vi ? 'Đang áp dụng...' : 'Applying...') : (vi ? 'Áp dụng bản đồ' : 'Apply Map')}
          </button>
        </div>
      </div>

      {/* Toolbar Row 1: Drawing Tools + Xem trước */}
      <div className="bg-white border-b border-slate-200 px-5 py-1.5 flex items-center justify-between gap-2 overflow-x-auto shrink-0">
        <div className="flex items-center gap-1">
          {toolButtons.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id && !previewMode;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setPreviewMode(false);
                  setPolygonDraft([]);
                  setAlignPoints([]);
                  setHoveredSlamWallId(null);
                  if (tool.id === 'trim_wall' && doc.editorPrefs.cleanSlamWalls === false) {
                    updateDoc(
                      (prev) => ({
                        ...prev,
                        editorPrefs: { ...prev.editorPrefs, cleanSlamWalls: true },
                      }),
                      false
                    );
                  }
                  setActiveTool(tool.id);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-sky-50 text-sky-700 border border-sky-300 shadow-2xs'
                    : 'text-slate-700 hover:bg-slate-100 border border-transparent'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-sky-600' : 'text-slate-500'}`} />
                <span>{tool.label}</span>
                {tool.id === 'trim_wall' && trimEditCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                    -{trimEditCount}
                  </span>
                )}
                <kbd className="text-[10px] font-mono text-slate-400">{tool.keyHint}</kbd>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {previewMode && (
            <button
              type="button"
              onClick={handleExportPng}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {vi ? 'Tải ảnh mặt bằng' : 'Export 1:1 PNG'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPreviewMode((p) => !p)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
              previewMode
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${previewMode ? 'bg-emerald-400' : 'bg-slate-400'}`} />
            {vi ? 'Xem trước' : 'Preview'}
          </button>
        </div>
      </div>

      {/* Visual Furniture & Icon Palette Bar when Furniture/Symbol tool is selected */}
      {activeTool === 'symbol' && !previewMode && (
        <div className="bg-sky-50/70 border-b border-sky-200/80 px-5 py-2 flex flex-col gap-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-sky-900 mr-1">
                {vi ? 'Chọn mẫu nội thất để đặt lên bản đồ:' : 'Choose a furniture item or icon to place on the map:'}
              </span>
              {furnitureCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSymbolCategory(cat.id)}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                    symbolCategory === cat.id
                      ? 'bg-sky-600 text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-sky-700 font-medium">
              {vi
                ? 'Chọn một mẫu nội thất rồi nhấp lên vị trí bất kỳ trên bản đồ (sẽ được lưu cùng sơ đồ 2D)'
                : 'Select an icon, then click anywhere on the map to place it (persisted to backend)'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {FURNITURE_CATALOG.filter((item) => symbolCategory === 'all' || item.category === symbolCategory).map((item) => {
              const isChosen = activeSymbolKind === item.kind;
              return (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => setActiveSymbolKind(item.kind)}
                  className={`flex flex-col items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl border min-w-[74px] shrink-0 transition cursor-pointer ${
                    isChosen
                      ? 'bg-white border-sky-500 ring-2 ring-sky-200 text-sky-900 shadow-xs'
                      : 'bg-white/90 border-slate-200 hover:border-sky-300 hover:bg-white text-slate-700'
                  }`}
                >
                  <svg viewBox="-5.5 -4.5 11 9" className="w-8 h-6 overflow-visible">
                    {renderSymbolVectors({ symbolType: item.kind, color: item.color }, 4.2, 3.0)}
                  </svg>
                  <span className="text-[10px] font-semibold whitespace-nowrap">{getSymbolShortLabel(item, lang)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Toolbar Row 2: Undo/Redo, Zoom, Rotate Map & Wall Straighten */}
      <div className="bg-white border-b border-slate-200 px-5 py-1.5 flex items-center justify-between gap-3 flex-wrap shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              {vi ? 'Hoàn tác' : 'Undo'}
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
              {vi ? 'Làm lại' : 'Redo'}
            </button>
          </div>

          <span className="h-4 w-px bg-slate-200" />

          {/* Rotation + Wall Alignment */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-600">{vi ? 'Xoay bản đồ' : 'Rotate map'}</span>
            <button
              type="button"
              onClick={() => setMapRotation(doc.editorPrefs.mapRotationDeg - 1)}
              className="p-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
              title={vi ? 'Xoay trái 1°' : 'Rotate left 1°'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              step={0.1}
              min={-180}
              max={180}
              value={doc.editorPrefs.mapRotationDeg}
              onChange={(e) => setMapRotation(Number(e.target.value) || 0)}
              className="w-16 px-1.5 py-1 rounded border border-slate-200 text-center font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => setMapRotation(doc.editorPrefs.mapRotationDeg + 1)}
              className="p-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
              title={vi ? 'Xoay phải 1°' : 'Rotate right 1°'}
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={-180}
              max={180}
              step={0.5}
              value={doc.editorPrefs.mapRotationDeg}
              onChange={(e) => setMapRotation(Number(e.target.value))}
              className="w-24 accent-sky-600 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setMapRotation(doc.editorPrefs.mapRotationDeg - 90)}
              className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
            >
              -90°
            </button>
            <button
              type="button"
              onClick={() => setMapRotation(doc.editorPrefs.mapRotationDeg + 90)}
              className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
            >
              +90°
            </button>
            <button
              type="button"
              onClick={() => setMapRotation(0)}
              className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
            >
              {vi ? 'Về 0°' : 'Reset 0°'}
            </button>

            <button
              type="button"
              onClick={() => setMapRotation(detectedAlignDeg)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-[11px] font-bold cursor-pointer"
              title={vi ? 'Tự động nhận diện hướng tường chính từ bản đồ để xoay thẳng' : 'Automatically detect dominant wall angle from the base map to straighten'}
            >
              <Sparkles className="w-3 h-3" />
              {vi ? `Căn thẳng (${detectedAlignDeg}°)` : `Align (${detectedAlignDeg}°)`}
            </button>

            <button
              type="button"
              onClick={() => {
                setPreviewMode(false);
                setAlignPoints([]);
                setActiveTool((t) => (t === 'align_wall' ? 'select' : 'align_wall'));
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                activeTool === 'align_wall'
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Crosshair className="w-3 h-3" />
              {activeTool === 'align_wall'
                ? alignPoints.length === 0
                  ? (vi ? 'Chấm điểm 1 trên tường...' : 'Pick point 1 on wall...')
                  : (vi ? 'Chấm điểm 2 trên tường...' : 'Pick point 2 on wall...')
                : (vi ? '+ Căn theo tường' : '+ Align with wall')}
            </button>

            <label className="inline-flex items-center gap-1.5 ml-1 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={doc.editorPrefs.gridEnabled}
                onChange={(e) =>
                  updateDoc(
                    (prev) => ({
                      ...prev,
                      editorPrefs: { ...prev.editorPrefs, gridEnabled: e.target.checked },
                    }),
                    false
                  )
                }
                className="accent-sky-600"
              />
              {vi ? 'Lưới căn' : 'Grid'}
            </label>
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 text-xs">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.15).toFixed(2))))}
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            title={vi ? 'Thu nhỏ' : 'Zoom out'}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="px-2 py-1 rounded border border-slate-200 bg-white font-mono text-[11px] font-semibold min-w-[48px] cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4.5, Number((z + 0.15).toFixed(2))))}
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            title={vi ? 'Phóng to' : 'Zoom in'}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitFrame}
            className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer ml-1"
          >
            {vi ? 'Vừa khung' : 'Fit'}
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            title={vi ? 'Toàn màn hình' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Center Canvas + Right Inspector */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Sub-hint bar over canvas */}
          <div className="px-4 py-1.5 bg-slate-100/80 border-b border-slate-200/80 flex items-center justify-between gap-3 flex-wrap text-[11px] text-slate-500">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-600" />
                {previewMode
                  ? (vi ? 'Chế độ xem trước 2D hoàn chỉnh' : 'Full 2D Floorplan Preview')
                  : toolButtons.find((t) => t.id === activeTool)?.label || (vi ? 'Căn theo tường' : 'Align with wall')}
              </span>
              <span>·</span>
              <span>
                {previewMode
                  ? (vi ? 'Bản đồ mặt bằng sạch dễ nhìn (tỷ lệ khớp với Robot)' : 'Clean floorplan for end users (1:1 coordinates with robot)')
                  : activeTool === 'trim_wall'
                  ? trimMode === 'pixel'
                    ? (vi
                        ? 'Bấm hoặc kéo lên đúng mẩu nhô nhỏ để tẩy (không ảnh hưởng tường chính) · Ctrl+Z để hoàn tác · Nhấn Lưu nháp hoặc Áp dụng bản đồ'
                        : 'Click or drag over tiny protruding nubs to erase only those pixels · Ctrl+Z to undo · Save Draft or Apply Map')
                    : (vi
                        ? 'Rê chuột vào đoạn tường nhô ra (viền cam) và bấm để xóa cả đoạn · Ctrl+Z để hoàn tác · Nhấn Lưu nháp hoặc Áp dụng bản đồ'
                        : 'Hover highlighted wall segments (amber) and click to remove · Ctrl+Z to undo · Save Draft or Apply Map')
                  : activeTool === 'polygon'
                  ? (vi ? 'Nhấp đặt từng đỉnh vùng · Bấm lại điểm đầu hoặc Enter để hoàn tất' : 'Click to place polygon vertices · Click first vertex or Enter to close room')
                  : activeTool === 'wall'
                  ? (vi ? 'Kéo vẽ đoạn tường theo bản đồ gốc · Giữ Shift để vẽ thẳng hàng' : 'Drag to draw wall along raw map · Hold Shift to lock ortho axis')
                  : activeTool === 'door'
                  ? (vi ? 'Nhấp hoặc kéo đặt bản lề cửa & hướng mở' : 'Click or drag to place door hinge & swing direction')
                  : activeTool === 'symbol'
                  ? (vi ? 'Chọn đồ nội thất phía trên rồi nhấp đặt lên vị trí cần vẽ' : 'Select furniture/sofa above, then click to place on map')
                  : activeTool === 'align_wall'
                  ? (vi ? 'Chấm 2 điểm dọc theo một bức tường nghiêng trên bản đồ để xoay thẳng' : 'Click 2 points along a tilted wall on the base map to straighten')
                  : (vi ? 'Chọn, kéo di chuyển hoặc kéo góc để thay đổi kích thước' : 'Select, drag to move or drag corner resize handles')}
              </span>
            </div>

            {activeTool === 'trim_wall' && !previewMode && (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTrimMode('pixel');
                      setHoveredSlamWallId(null);
                    }}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer transition ${
                      trimMode === 'pixel' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {vi ? 'Tẩy mẩu nhỏ' : 'Erase nubs'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTrimMode('segment');
                      setHoveredTrimPixel(null);
                    }}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer transition ${
                      trimMode === 'segment' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {vi ? 'Xóa cả đoạn' : 'Remove segment'}
                  </button>
                </div>

                {trimMode === 'pixel' && (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
                    <span className="pl-1.5 text-[10px] font-semibold text-slate-500">{vi ? 'Cỡ tẩy:' : 'Size:'}</span>
                    {([1, 2] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setTrimBrushPx(sz)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer ${
                          trimBrushPx === sz ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {sz}px
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2 py-0.5">
                  <span className="font-semibold text-slate-600">{vi ? 'Cắt mẩu ngắn:' : 'Auto-trim:'}</span>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    step={1}
                    value={wallSpurTrimPx}
                    onChange={(e) =>
                      updateDoc(
                        (prev) => ({
                          ...prev,
                          editorPrefs: {
                            ...prev.editorPrefs,
                            cleanSlamWalls: true,
                            wallSpurTrimPx: Number(e.target.value),
                          },
                        }),
                        true
                      )
                    }
                    className="w-20 accent-sky-600 cursor-pointer"
                  />
                  <span className="font-mono font-semibold text-slate-700 min-w-[68px]">
                    {wallSpurTrimPx === 0
                      ? (vi ? 'Tắt' : 'Off')
                      : `${wallSpurTrimPx}px (~${(wallSpurTrimPx * geometry.resolution).toFixed(2)}m)`}
                  </span>
                </div>

                {(trimEditCount > 0 || wallSpurTrimPx > 0) && (
                  <button
                    type="button"
                    onClick={handleResetSlamWallTrims}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {vi ? 'Khôi phục tường gốc' : 'Restore walls'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setHoveredSlamWallId(null);
                    setHoveredTrimPixel(null);
                    setActiveTool('select');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  {vi ? 'Xong' : 'Done'}
                </button>
              </div>
            )}

            {polygonDraft.length > 0 && (
              <button
                type="button"
                onClick={() => setPolygonDraft([])}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-rose-600 font-semibold cursor-pointer"
              >
                <Eraser className="w-3 h-3" />
                {vi ? `Hủy đa giác (${polygonDraft.length} đỉnh)` : `Cancel polygon (${polygonDraft.length} vertices)`}
              </button>
            )}
          </div>

          {/* Interactive 1:1 Viewport */}
          <div
            ref={viewportRef}
            onWheel={handleWheel}
            onMouseDown={handleViewportMouseDown}
            onMouseMove={handleViewportMouseMove}
            onMouseUp={handleViewportMouseUp}
            onMouseLeave={() => {
              setHoveredTrimPixel(null);
              if (drag?.kind === 'pan') setDrag(null);
              else if (drag?.kind === 'erase_slam_pixels') handleViewportMouseUp();
            }}
            className={`relative flex-1 overflow-hidden select-none bg-[#f1f5f9] ${
              spacePressed || activeTool === 'pan'
                ? 'cursor-grab active:cursor-grabbing'
                : activeTool === 'select'
                ? 'cursor-default'
                : 'cursor-crosshair'
            }`}
          >
            <div
              className="w-full h-full flex items-center justify-center"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
            >
              <div
                className="relative map-paper shadow-lg border border-slate-300/90"
                style={{
                  width: stageSize.w,
                  height: stageSize.h,
                  transform: `rotate(${doc.editorPrefs.mapRotationDeg}deg)`,
                  transformOrigin: 'center center',
                }}
              >
                {/* SLAM Raster Image Background (1:1 Template - filtered & straightened) */}
                {displayedRasterUrl && (
                  <img
                    src={displayedRasterUrl}
                    alt={selectedMap?.mapName || (vi ? 'Bản đồ nền' : 'Base floor map')}
                    draggable={false}
                    className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                    style={{
                      opacity: doc.editorPrefs.slamOpacity / 100,
                      imageRendering: 'pixelated',
                    }}
                  />
                )}

                {/* 1:1 Vector SVG Coordinate Layer */}
                <svg
                  ref={svgRef}
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full overflow-visible"
                >
                  {/* Metric alignment grid */}
                  {!previewMode && doc.editorPrefs.gridEnabled && (
                    <g className="pointer-events-none" opacity={0.38}>
                      {(() => {
                        const stepM = Math.max(0.25, doc.editorPrefs.gridStepM || 0.5);
                        const lines: React.ReactNode[] = [];
                        const countX = Math.floor(metricDimensions.widthM / stepM);
                        const countY = Math.floor(metricDimensions.heightM / stepM);
                        for (let i = 1; i < Math.min(80, countX); i++) {
                          const xPct = ((i * stepM) / metricDimensions.widthM) * 100;
                          lines.push(
                            <line key={`gx-${i}`} x1={xPct} y1={0} x2={xPct} y2={100} stroke="#0284c7" strokeWidth={0.14} />
                          );
                        }
                        for (let j = 1; j < Math.min(80, countY); j++) {
                          const yPct = ((j * stepM) / metricDimensions.heightM) * 100;
                          lines.push(
                            <line key={`gy-${j}`} x1={0} y1={yPct} x2={100} y2={yPct} stroke="#0284c7" strokeWidth={0.14} />
                          );
                        }
                        return lines;
                      })()}
                    </g>
                  )}

                  {/* User-drawn 2D Architectural Vector Layer (also cloned cleanly for 1:1 PNG export) */}
                  <g ref={exportLayerRef}>
                    <CustomBlueprintSvgLayer
                      blueprint={doc}
                      mapWidth={geometry.width}
                      mapHeight={geometry.height}
                      resolution={geometry.resolution}
                      showFurniture
                      showRoomAreas={doc.editorPrefs.showRoomAreas}
                      interactive={!previewMode && activeTool === 'select'}
                      selectedRef={previewMode ? null : selected}
                      onSelectObject={handleObjectSelect}
                      counterRotateLabelsDeg={doc.editorPrefs.mapRotationDeg}
                      isVI={vi}
                    />
                  </g>

                  {/* Vertex, Edge & Corner Edit Handles on selected Room/Wall/Symbol */}
                  {!previewMode && activeTool === 'select' && activeSelectedRoom && !activeSelectedRoom.locked && (
                    <>
                      {activeSelectedRoom.kind !== 'polygon' &&
                        activeSelectedRoom.points.length === 4 &&
                        activeSelectedRoom.points.map((pt, idx) => {
                          const next = activeSelectedRoom.points[(idx + 1) % 4];
                          const mx = (pt.x + next.x) / 2;
                          const my = (pt.y + next.y) / 2;
                          return (
                            <rect
                              key={`re-${idx}`}
                              x={mx - 0.85}
                              y={my - 0.85}
                              width={1.7}
                              height={1.7}
                              rx={0.35}
                              fill="#e0f2fe"
                              stroke="#0284c7"
                              strokeWidth={0.3}
                              className="cursor-grab"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setDrag({
                                  kind: 'move_room_edge',
                                  roomId: activeSelectedRoom.id,
                                  edgeIdx: idx,
                                  snapshot: doc,
                                  snapshotRoomPoints: activeSelectedRoom.points,
                                });
                              }}
                            />
                          );
                        })}
                      {activeSelectedRoom.points.map((pt, idx) => (
                        <circle
                          key={`rv-${idx}`}
                          cx={pt.x}
                          cy={pt.y}
                          r={0.95}
                          fill="#ffffff"
                          stroke="#0284c7"
                          strokeWidth={0.35}
                          className="cursor-move"
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setDrag({
                              kind: 'move_room_vertex',
                              roomId: activeSelectedRoom.id,
                              vertexIdx: idx,
                              snapshot: doc,
                              snapshotRoomPoints: activeSelectedRoom.points,
                            });
                          }}
                        />
                      ))}
                    </>
                  )}

                  {!previewMode && activeTool === 'select' && activeSelectedWall && !activeSelectedWall.locked && (
                    <>
                      {(['start', 'end'] as const).map((endKey) => {
                        const vx = endKey === 'start' ? activeSelectedWall.x1 : activeSelectedWall.x2;
                        const vy = endKey === 'start' ? activeSelectedWall.y1 : activeSelectedWall.y2;
                        return (
                          <circle
                            key={`we-${endKey}`}
                            cx={vx}
                            cy={vy}
                            r={1.0}
                            fill="#ffffff"
                            stroke="#0284c7"
                            strokeWidth={0.35}
                            className="cursor-move"
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              setDrag({
                                kind: 'move_wall_end',
                                wallId: activeSelectedWall.id,
                                end: endKey,
                                snapshot: doc,
                              });
                            }}
                          />
                        );
                      })}
                    </>
                  )}

                  {!previewMode &&
                    activeTool === 'select' &&
                    activeSelectedSymbol &&
                    !activeSelectedSymbol.locked &&
                    (() => {
                      const hw = Math.max(0.8, (activeSelectedSymbol.widthPct || 4) / 2);
                      const hh = Math.max(0.8, (activeSelectedSymbol.heightPct || 3) / 2);
                      const aspectScaleY = Math.max(1, geometry.width) / Math.max(1, geometry.height);
                      const corners: [number, number][] = [
                        [-hw, -hh],
                        [hw, -hh],
                        [hw, hh],
                        [-hw, hh],
                      ];
                      const edges: { cx: number; cy: number; axis: 'x' | 'y'; cursor: string }[] = [
                        { cx: 0, cy: -hh, axis: 'y', cursor: 'cursor-ns-resize' },
                        { cx: 0, cy: hh, axis: 'y', cursor: 'cursor-ns-resize' },
                        { cx: -hw, cy: 0, axis: 'x', cursor: 'cursor-ew-resize' },
                        { cx: hw, cy: 0, axis: 'x', cursor: 'cursor-ew-resize' },
                      ];
                      return (
                        <g
                          transform={`translate(${activeSelectedSymbol.x}, ${activeSelectedSymbol.y}) scale(1, ${aspectScaleY}) rotate(${activeSelectedSymbol.rotationDeg || 0})`}
                        >
                          {corners.map(([cx, cy], idx) => (
                            <rect
                              key={`sc-${idx}`}
                              x={cx - 0.55}
                              y={cy - 0.55}
                              width={1.1}
                              height={1.1}
                              rx={0.2}
                              fill="#ffffff"
                              stroke="#0284c7"
                              strokeWidth={0.28}
                              className="cursor-nwse-resize"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setDrag({
                                  kind: 'resize_symbol',
                                  symbolId: activeSelectedSymbol.id,
                                  axis: 'both',
                                  snapshot: doc,
                                });
                              }}
                            />
                          ))}
                          {edges.map((ed, idx) => (
                            <rect
                              key={`se-${idx}`}
                              x={ed.cx - 0.48}
                              y={ed.cy - 0.48}
                              width={0.96}
                              height={0.96}
                              rx={0.48}
                              fill="#e0f2fe"
                              stroke="#0284c7"
                              strokeWidth={0.25}
                              className={ed.cursor}
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setDrag({
                                  kind: 'resize_symbol',
                                  symbolId: activeSelectedSymbol.id,
                                  axis: ed.axis,
                                  snapshot: doc,
                                });
                              }}
                            />
                          ))}
                        </g>
                      );
                    })()}

                  {/* Live Rubber-band Previews */}
                  {drag?.kind === 'draw_rect' && (() => {
                    const poly = buildScreenAlignedRectPolygon(
                      drag.start,
                      drag.current,
                      doc.editorPrefs.mapRotationDeg,
                      geometry
                    );
                    return (
                      <polygon
                        points={poly.map((p) => `${p.x},${p.y}`).join(' ')}
                        fill={drag.mode === 'corridor' ? 'rgba(148,163,184,0.35)' : 'rgba(14,165,233,0.22)'}
                        stroke="#0284c7"
                        strokeWidth={0.4}
                        strokeDasharray="1.2 0.8"
                        className="pointer-events-none"
                      />
                    );
                  })()}

                  {drag?.kind === 'draw_wall' && (
                    <g className="pointer-events-none">
                      <line
                        x1={drag.start.x}
                        y1={drag.start.y}
                        x2={drag.current.x}
                        y2={drag.current.y}
                        stroke="#0284c7"
                        strokeWidth={0.7}
                        strokeLinecap="round"
                      />
                      <text
                        x={(drag.start.x + drag.current.x) / 2}
                        y={(drag.start.y + drag.current.y) / 2 - 1.5}
                        fontSize={1.3}
                        fontWeight="700"
                        fill="#0284c7"
                        textAnchor="middle"
                        transform={`rotate(${-doc.editorPrefs.mapRotationDeg}, ${(drag.start.x + drag.current.x) / 2}, ${(drag.start.y + drag.current.y) / 2 - 1.5})`}
                      >
                        {computeSegmentLengthM(
                          drag.start,
                          drag.current,
                          geometry.width,
                          geometry.height,
                          geometry.resolution
                        ).toFixed(2)}{' '}
                        m
                      </text>
                    </g>
                  )}

                  {drag?.kind === 'draw_door' && (
                    <line
                      x1={drag.start.x}
                      y1={drag.start.y}
                      x2={drag.current.x}
                      y2={drag.current.y}
                      stroke="#d97706"
                      strokeWidth={0.45}
                      strokeDasharray="0.9 0.5"
                      className="pointer-events-none"
                    />
                  )}

                  {/* Active Polygon Draft */}
                  {polygonDraft.length > 0 && (
                    <g className="pointer-events-none">
                      <polyline
                        points={[...polygonDraft, ...(hoverPt ? [hoverPt] : [])]
                          .map((p) => `${p.x},${p.y}`)
                          .join(' ')}
                        fill="none"
                        stroke="#0284c7"
                        strokeWidth={0.4}
                      />
                      {polygonDraft.map((p, idx) => (
                        <circle
                          key={`pd-${idx}`}
                          cx={p.x}
                          cy={p.y}
                          r={idx === 0 && polygonDraft.length >= 3 ? 1.15 : 0.7}
                          fill={idx === 0 && polygonDraft.length >= 3 ? '#10b981' : '#ffffff'}
                          stroke="#0284c7"
                          strokeWidth={0.3}
                        />
                      ))}
                    </g>
                  )}

                  {/* Wall Align Marks */}
                  {alignPoints.map((p, i) => (
                    <circle key={`al-${i}`} cx={p.x} cy={p.y} r={1.1} fill="#ef4444" stroke="#ffffff" strokeWidth={0.3} />
                  ))}

                  {/* Pinpoint Pixel Eraser Preview Square */}
                  {!previewMode &&
                    activeTool === 'trim_wall' &&
                    trimMode === 'pixel' &&
                    hoveredTrimPixel &&
                    doc.editorPrefs.cleanSlamWalls !== false && (
                      <rect
                        data-testid="trim-pixel-cursor"
                        x={(hoveredTrimPixel.x / geometry.width) * 100}
                        y={(hoveredTrimPixel.y / geometry.height) * 100}
                        width={(trimBrushPx / geometry.width) * 100}
                        height={(trimBrushPx / geometry.height) * 100}
                        fill="rgba(239, 68, 68, 0.38)"
                        stroke="#ef4444"
                        strokeWidth={0.22}
                        className="pointer-events-none"
                      />
                    )}

                  {/* Interactive Click-to-Remove Protruding SLAM Wall Overlay */}
                  {!previewMode &&
                    activeTool === 'trim_wall' &&
                    trimMode === 'segment' &&
                    doc.editorPrefs.cleanSlamWalls !== false &&
                    cleanedSlam.wallSegments.length > 0 && (
                      <g data-testid="trim-wall-overlay">
                        {cleanedSlam.wallSegments.map((seg) => {
                          const isHovered = hoveredSlamWallId === seg.id;
                          return (
                            <g key={seg.id}>
                              {(isHovered || seg.isSpur) && (
                                <line
                                  x1={seg.x1Pct}
                                  y1={seg.y1Pct}
                                  x2={seg.x2Pct}
                                  y2={seg.y2Pct}
                                  stroke={isHovered ? '#ef4444' : 'rgba(245, 158, 11, 0.72)'}
                                  strokeWidth={isHovered ? 1.8 : 1.2}
                                  strokeLinecap="round"
                                  strokeDasharray={!isHovered && seg.isSpur ? '1.2 0.8' : undefined}
                                  className="pointer-events-none"
                                />
                              )}
                              <line
                                x1={seg.x1Pct}
                                y1={seg.y1Pct}
                                x2={seg.x2Pct}
                                y2={seg.y2Pct}
                                stroke="transparent"
                                strokeWidth={2.6}
                                strokeLinecap="round"
                                className="cursor-pointer"
                                onMouseEnter={() => setHoveredSlamWallId(seg.id)}
                                onMouseLeave={() =>
                                  setHoveredSlamWallId((cur) => (cur === seg.id ? null : cur))
                                }
                                onMouseDown={(e) => {
                                  if (e.button === 0 && !spacePressed) e.stopPropagation();
                                }}
                                onClick={(e) => {
                                  if (spacePressed) return;
                                  e.stopPropagation();
                                  handleHideSlamWallSegment(seg.id);
                                }}
                              />
                            </g>
                          );
                        })}
                      </g>
                    )}

                  {/* Vertex Snap Ring */}
                  {!previewMode && snapIndicator && (
                    <circle
                      cx={snapIndicator.x}
                      cy={snapIndicator.y}
                      r={1.3}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth={0.35}
                      className="pointer-events-none"
                    />
                  )}
                </svg>

                {/* Empty SLAM Raster Fallback Placeholder */}
                {!previewMode && !mapRasterUrl && !rasterLoading && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
                    <div
                      className="pointer-events-auto bg-white/90 backdrop-blur-xs border border-dashed border-slate-300 rounded-xl px-4 py-3 shadow-xs max-w-xs"
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      <p className="text-[11px] font-semibold text-slate-700">
                        {vi ? 'Chưa tải được ảnh bản đồ nền từ hệ thống' : 'Could not load base map image from server'}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5 mb-2.5">
                        {vi
                          ? 'Bạn có thể chọn trực tiếp tệp ảnh bản đồ (.pgm hoặc .png) để lót nền vẽ.'
                          : 'You can load a local .pgm or .png file as a 1:1 reference background.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => rasterFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold cursor-pointer shadow-2xs"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {vi ? 'Tải ảnh bản đồ' : 'Load .pgm/.png'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Controls + Metric Size + Shortcuts */}
          <div className="bg-white border-t border-slate-200 px-5 py-2 flex flex-col gap-1 shrink-0">
            <div className="flex items-center justify-between flex-wrap gap-4 text-xs">
              <div className="flex items-center gap-5 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600">{vi ? 'Bản đồ gốc' : 'Raw map'}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={doc.editorPrefs.slamOpacity}
                    onChange={(e) =>
                      updateDoc(
                        (prev) => ({
                          ...prev,
                          editorPrefs: { ...prev.editorPrefs, slamOpacity: Number(e.target.value) },
                        }),
                        false
                      )
                    }
                    className="w-28 accent-sky-600 cursor-pointer"
                  />
                  <span className="font-mono text-slate-600 w-9">{doc.editorPrefs.slamOpacity}%</span>
                  <input
                    ref={rasterFileInputRef}
                    type="file"
                    accept=".pgm,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={(e) => void handleLoadLocalRasterFile(e)}
                  />
                  <button
                    type="button"
                    onClick={() => rasterFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    title={vi ? 'Tải ảnh bản đồ (.pgm hoặc .png) từ máy tính để lót nền' : 'Load .pgm or .png file from your computer as 1:1 background'}
                  >
                    <Upload className="w-3 h-3 text-sky-600" />
                    {vi ? 'Tải ảnh bản đồ' : 'Load .pgm/.png'}
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={doc.editorPrefs.snapEnabled}
                    onChange={(e) =>
                      updateDoc(
                        (prev) => ({
                          ...prev,
                          editorPrefs: { ...prev.editorPrefs, snapEnabled: e.target.checked },
                        }),
                        false
                      )
                    }
                    className="accent-sky-600"
                  />
                  {vi ? 'Bắt dính' : 'Snap'}
                </label>

                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={doc.editorPrefs.cleanSlamWalls !== false}
                    onChange={(e) =>
                      updateDoc(
                        (prev) => ({
                          ...prev,
                          editorPrefs: { ...prev.editorPrefs, cleanSlamWalls: e.target.checked },
                        }),
                        false
                      )
                    }
                    className="accent-sky-600"
                  />
                  {vi ? 'Làm thẳng & nối vuông góc tường' : 'Orthogonal 90° & 1:1 walls'}
                </label>

                {doc.editorPrefs.cleanSlamWalls !== false && (
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-600">{vi ? 'Độ rõ chi tiết nền' : 'Obstacle opacity'}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={doc.editorPrefs.interiorObstacleOpacity ?? 20}
                      onChange={(e) =>
                        updateDoc(
                          (prev) => ({
                            ...prev,
                            editorPrefs: {
                              ...prev.editorPrefs,
                              interiorObstacleOpacity: Number(e.target.value),
                            },
                          }),
                          false
                        )
                      }
                      className="w-24 accent-sky-600 cursor-pointer"
                    />
                    <span className="font-mono text-slate-600 w-8">
                      {doc.editorPrefs.interiorObstacleOpacity ?? 20}%
                    </span>
                  </div>
                )}
              </div>

              <div className="font-mono text-xs text-slate-500">
                {metricDimensions.widthM.toFixed(2)} × {metricDimensions.heightM.toFixed(2)} m
                {!vi && (
                  <span className="ml-2 text-slate-400">
                    ({geometry.width}×{geometry.height} px · {geometry.resolution} m/px)
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-center gap-4 text-[10px] text-slate-400 pt-0.5 border-t border-slate-100">
              <span>{vi ? 'Cuộn chuột để thu/phóng' : 'Scroll to zoom'}</span>
              <span>{vi ? 'Giữ Space + kéo bản đồ' : 'Space + drag to pan'}</span>
              <span>{vi ? 'Giữ Shift: vẽ thẳng hàng' : 'Shift: lock ortho'}</span>
              <span>{vi ? 'Giữ Alt: tắt bắt dính' : 'Alt: disable snap'}</span>
              <span>{vi ? 'Esc: hủy nét đang vẽ' : 'Esc: cancel drawing'}</span>
            </div>
          </div>
        </div>

        {/* Right Inspector Sidebar */}
        <Map2DEditorInspector
          lang={lang}
          doc={doc}
          geometry={geometry}
          selected={selected}
          onSelect={(ref) => {
            setPreviewMode(false);
            setActiveTool('select');
            setSelected(ref);
          }}
          onStartDrawRoom={() => {
            setPreviewMode(false);
            setActiveTool('room');
          }}
          onOpenTrimWalls={() => {
            setPreviewMode(false);
            setSelected(null);
            setHoveredSlamWallId(null);
            updateDoc(
              (prev) =>
                prev.editorPrefs.cleanSlamWalls === false
                  ? { ...prev, editorPrefs: { ...prev.editorPrefs, cleanSlamWalls: true } }
                  : prev,
              false
            );
            setActiveTool('trim_wall');
          }}
          trimmedSpurCount={cleanedSlam.trimmedSpurCount}
          onResetTrimWalls={handleResetSlamWallTrims}
          onUpdateDoc={updateDoc}
          onDeleteSelected={handleDeleteSelected}
          onExportPng={handleExportPng}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onClearAll={() => {
            updateDoc((prev) => ({
              ...prev,
              rooms: [],
              walls: [],
              doors: [],
              labels: [],
              symbols: [],
            }));
            setSelected(null);
          }}
        />
      </div>

      {/* Version History & Restore Modal */}
      <Map2DVersionHistoryModal
        lang={lang}
        open={historyOpen}
        loading={historyLoading}
        versions={versions}
        busyId={restoringVersionId}
        geometry={geometry}
        mapRasterUrl={mapRasterUrl}
        pixelBuffer={pixelBuffer}
        mapName={selectedMap?.mapName}
        onClose={() => setHistoryOpen(false)}
        onLoadIntoEditor={handleLoadVersionIntoEditor}
        onRestoreAndApply={handleRestoreVersion}
      />

      {/* Bottom-right Completion Toast Notification */}
      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-[200] flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl border backdrop-blur-md text-xs font-semibold max-w-sm ${
            statusMessage.type === 'ok'
              ? 'bg-emerald-950/95 text-emerald-50 border-emerald-700/70'
              : 'bg-rose-950/95 text-rose-50 border-rose-700/70'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              statusMessage.type === 'ok' ? 'bg-emerald-400' : 'bg-rose-400'
            }`}
          />
          <span className="leading-snug">{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="ml-1 p-0.5 rounded hover:bg-white/10 text-white/70 hover:text-white cursor-pointer"
            title={vi ? 'Đóng thông báo' : 'Close notification'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
