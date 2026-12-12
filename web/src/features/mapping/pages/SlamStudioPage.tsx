import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { 
  Layers, 
  Ruler, 
  Crosshair, 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  RotateCw, 
  Home, 
  ChevronDown, 
  ChevronRight, 
  Bot, 
  MapPin, 
  CheckCircle2, 
  X, 
  Compass, 
  Navigation,
  Bell,
  Globe2,
  PanelRightClose,
  PanelRightOpen,
  Tag
} from 'lucide-react';
import { Language, RobotTelemetry } from '../../../types';
import { HouseDetail } from '../../../services/houseApi';
import { MapViewportSkeleton } from '../../../components/ui/SkeletonShimmer';
import { 
  mappingApi, 
  MapView, 
  ZoneView, 
  EndpointView, 
  ZoneCreateRequest, 
  ZoneUpdateRequest,
  EndpointCreateRequest,
  EndpointUpdateRequest
} from '../../../services/mappingApi';
import { PickedPose, PoseTool, SlamCanvas } from '../components/SlamCanvas';
import { RealisticMappingSidebar } from '../components/RealisticMappingSidebar';
import { MAPS_CATALOG, MapCatalogItem, DEFAULT_MAP_KEY } from '../data/mapsCatalog';
import { NoMapEmptyState } from '../components/NoMapEmptyState';
import { MapGeometry } from '../mapGeometry';
import {
  ClearanceField,
  computeClearanceField,
  findNearestWhitePoint,
  loadMapImageData,
  MapPixelBuffer,
  SAFE_CLEARANCE_M,
  safeAreaOverlayUrl,
  validateEndpointPlacement
} from '../utils/mapOccupancy';

function nextDemoKey(prefix: 'ZONE' | 'EP', keys: string[]) {
  const pattern = new RegExp(`^${prefix}_(\\d+)$`);
  const highest = keys.reduce((max, key) => {
    const match = pattern.exec(key);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `${prefix}_${String(highest + 1).padStart(4, '0')}`;
}

/** Reads a persisted boolean layer toggle from storage with a safe fallback. */
export function readStoredLayerFlag(key: string, defaultValue: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {}
  return defaultValue;
}

function usePersistedLayerToggle(key: string, defaultValue: boolean): [boolean, (next: boolean) => void] {
  const [value, setValue] = useState<boolean>(() => readStoredLayerFlag(key, defaultValue));
  const setPersisted = useCallback((next: boolean) => {
    setValue(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {}
  }, [key]);
  return [value, setPersisted];
}
import { ImportMapModal } from '../components/ImportMapModal';
import { useLiveRobotStatus } from '../hooks/useLiveRobotStatus';
import { useHouseMaps } from '../hooks/useHouseMaps';
import { deleteBlock, readStoredMapId, resolveSelectedMapId, robotMapMismatch, selectedMapBanner, storeMapId } from '../multiMap';
import { codeMessage } from '../../../services/apiErrors';
import {
  BLUEPRINT_UPDATED_EVENT,
  BlueprintDocumentV1,
  hasDrawableBlueprintContent,
  mapBlueprintApi,
} from '../../../services/mapBlueprintApi';

export interface SlamStudioViewProps {
  lang: Language;
  selectedHouse?: HouseDetail | null;
  houses?: HouseDetail[];
  onSelectHouse?: (h: HouseDetail) => void;
  telemetry?: RobotTelemetry;
  onOpenNotifications?: () => void;
  pendingInvitationsCount?: number;
  onLanguageChange?: (lang: Language) => void;
  viewMode?: 'navigate' | 'configure';
  onNavigateTab?: (tab: 'navigation' | 'slam_studio') => void;
}

export const SlamStudioView: React.FC<SlamStudioViewProps> = ({
  lang,
  selectedHouse = null,
  houses = [],
  onSelectHouse,
  telemetry,
  onOpenNotifications,
  pendingInvitationsCount = 0,
  onLanguageChange,
  viewMode,
  onNavigateTab
}) => {
  const isVI = lang === 'vi';
  const [internalViewMode, setInternalViewMode] = useState<'navigate' | 'configure'>(viewMode || 'navigate');
  const activeViewMode = viewMode ?? internalViewMode;

  const setActiveViewMode = (mode: 'navigate' | 'configure') => {
    setInternalViewMode(mode);
    if (onNavigateTab) {
      onNavigateTab(mode === 'navigate' ? 'navigation' : 'slam_studio');
    }
  };

  useEffect(() => {
    if (viewMode) {
      setInternalViewMode(viewMode);
    }
  }, [viewMode]);

  // Effective House Selection
  const effectiveHouse = useMemo(() => {
    if (selectedHouse) return selectedHouse;
    if (houses.length > 0) return houses[0];
    return null;
  }, [selectedHouse, houses]);

  const effectiveHouseId = effectiveHouse?.house.houseId || 1;
  const isHouseOwner = effectiveHouse?.membership.role === 'OWNER';

  // Multi-Map: navigate always shows the House Active Map; configure shows the map selected for
  // viewing/editing (FE state, per house). Selecting never changes the Active Map.
  const realHouseId = effectiveHouse?.house.houseId ?? null;
  const houseMaps = useHouseMaps(realHouseId, realHouseId !== null);
  const [selectedMapId, setSelectedMapId] = useState<number | null>(() => {
    if (!realHouseId || !houseMaps.loaded) return null;
    return resolveSelectedMapId(houseMaps.maps, readStoredMapId(localStorage, realHouseId), houseMaps.activeMapId);
  });
  const prevRealHouseIdRef = useRef<number | null>(realHouseId);
  useEffect(() => {
    if (prevRealHouseIdRef.current !== realHouseId) {
      prevRealHouseIdRef.current = realHouseId;
      setSelectedMapId(null);
    }
  }, [realHouseId]);
  useEffect(() => {
    if (!realHouseId || !houseMaps.loaded) return;
    setSelectedMapId(prev => resolveSelectedMapId(houseMaps.maps, prev ?? readStoredMapId(localStorage, realHouseId), houseMaps.activeMapId));
  }, [realHouseId, houseMaps.loaded, houseMaps.maps, houseMaps.activeMapId]);
  const selectHouseMap = (mapId: number) => {
    if (!realHouseId) return;
    setSelectedMapId(mapId);
    storeMapId(localStorage, realHouseId, mapId);
  };
  const displayedMapId = activeViewMode === 'navigate' ? houseMaps.activeMapId : selectedMapId;
  const activeMapMissing = activeViewMode === 'navigate' && houseMaps.loaded && houseMaps.maps.length > 0 && houseMaps.activeMapId == null;

  // Track whether user intentionally switched to Demo Map
  const [isDemoSelected, setIsDemoSelected] = useState<boolean>(() => {
    return localStorage.getItem('hsmibot_user_selected_demo') === 'true';
  });
  const initialCachedMap = useMemo(() => {
    if (isDemoSelected || displayedMapId == null) return null;
    return mappingApi.getCachedMapById(displayedMapId);
  }, []);

  // Active Selected Map Key State (Supports Multiple Maps per House)
  const [activeMapKey, setActiveMapKey] = useState<string>(() => {
    const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
    const saved = localStorage.getItem('hsmibot_active_map_key');
    if (isDemo && saved && MAPS_CATALOG[saved]) {
      return saved;
    }
    return 'map_classroom_2';
  });

  const activeCatalog = useMemo(() => {
    return MAPS_CATALOG[activeMapKey] || MAPS_CATALOG[DEFAULT_MAP_KEY];
  }, [activeMapKey]);

  // Right Sidebar Collapse State
  const [isRightSidebarCollapsed, setIsRightSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('hsmibot_right_sidebar_collapsed') === 'true';
  });

  const handleToggleRightSidebar = () => {
    setIsRightSidebarCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('hsmibot_right_sidebar_collapsed', String(next));
      return next;
    });
  };

  // Live Backend Mapping Data State (hydrated from cache when preloaded)
  const [backendMap, setBackendMap] = useState<MapView | null>(() => {
    const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
    const saved = localStorage.getItem('hsmibot_active_map_key');
    if (isDemo && saved && MAPS_CATALOG[saved]) {
      const cat = MAPS_CATALOG[saved];
      return {
        mapId: saved === 'map_classroom' ? 2 : 1,
        houseId: effectiveHouseId,
        mapName: cat.name,
        robotMapKey: cat.robotMapKey,
        frameId: cat.frameId,
        status: 'READY',
        resolution: cat.resolution,
        originX: cat.originX,
        originY: cat.originY,
        originYaw: cat.originYaw,
        width: cat.width,
        height: cat.height,
        imageUrl: cat.rasterUrl
      };
    }
    return initialCachedMap;
  });

  // Display Name in Navbar: Shows backendMap.mapName when active, otherwise catalog name
  const currentMapDisplayName = useMemo(() => {
    if (activeMapKey === 'no_map') {
      return isVI ? 'Chưa có bản đồ' : 'No Map';
    }
    if (!isDemoSelected && backendMap && backendMap.mapName) {
      return backendMap.mapName;
    }
    return activeCatalog.name;
  }, [activeMapKey, isDemoSelected, backendMap, activeCatalog.name, isVI]);

  const [mapRasterUrl, setMapRasterUrl] = useState<string | null>(() => {
    const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
    const saved = localStorage.getItem('hsmibot_active_map_key');
    if (isDemo && saved && MAPS_CATALOG[saved]) {
      return MAPS_CATALOG[saved].rasterUrl;
    }
    return initialCachedMap
      ? mappingApi.getCachedMapImageBlobUrl(initialCachedMap.mapId, initialCachedMap.imageSha256)
      : null;
  });

  const mapGeometry = useMemo<MapGeometry>(() => {
    const originX = backendMap ? Number(backendMap.originX) : activeCatalog.originX;
    const originY = backendMap ? Number(backendMap.originY) : activeCatalog.originY;
    const resolution = backendMap ? Number(backendMap.resolution) : activeCatalog.resolution;
    const width = backendMap ? backendMap.width : activeCatalog.width;
    const height = backendMap ? backendMap.height : activeCatalog.height;
    const originYaw = backendMap ? Number(backendMap.originYaw) : activeCatalog.originYaw;
    return { originX, originY, resolution, width, height, originYaw };
  }, [backendMap, activeCatalog]);

  const [mapPixelBuffer, setMapPixelBuffer] = useState<MapPixelBuffer | null>(null);

  useEffect(() => {
    if (!mapRasterUrl) {
      setMapPixelBuffer(null);
      return;
    }
    let cancelled = false;
    loadMapImageData(mapRasterUrl).then((buf) => {
      if (!cancelled) setMapPixelBuffer(buf);
    });
    return () => {
      cancelled = true;
    };
  }, [mapRasterUrl]);

  const [isSafeAreaEnabled, setIsSafeAreaEnabled] = useState<boolean>(() => localStorage.getItem('hsmibot_endpoint_safe_area') !== 'false');
  const handleToggleSafeArea = (enabled: boolean) => {
    setIsSafeAreaEnabled(enabled);
    localStorage.setItem('hsmibot_endpoint_safe_area', String(enabled));
  };
  // Defer EDT + overlay off the first paint so Navigation can show the map before clearance finishes.
  const [clearanceField, setClearanceField] = useState<ClearanceField | null>(null);
  useEffect(() => {
    if (!mapPixelBuffer) {
      setClearanceField(null);
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(() => {
      if (cancelled) return;
      setClearanceField(computeClearanceField(mapGeometry, mapPixelBuffer));
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [mapGeometry, mapPixelBuffer]);
  const activeClearance = isSafeAreaEnabled ? clearanceField : null;
  const [safeAreaUrl, setSafeAreaUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!activeClearance) {
      setSafeAreaUrl(null);
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(() => {
      if (!cancelled) setSafeAreaUrl(safeAreaOverlayUrl(activeClearance));
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [activeClearance]);
  const [backendZones, setBackendZones] = useState<ZoneView[]>(() => {
    const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
    const saved = localStorage.getItem('hsmibot_active_map_key');
    if (isDemo && saved && MAPS_CATALOG[saved]) return MAPS_CATALOG[saved].defaultZones;
    return (initialCachedMap ? mappingApi.getCachedZones(initialCachedMap.mapId) : null) ?? [];
  });
  const [draftZonePolygon, setDraftZonePolygon] = useState<{ x: number; y: number }[] | null>(null);
  const [draftEndpointPosition, setDraftEndpointPosition] = useState<{ x: number; y: number } | null>(null);
  const [draftEndpointYaw, setDraftEndpointYaw] = useState<number>(0);
  const [backendEndpoints, setBackendEndpoints] = useState<EndpointView[]>(() => {
    const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
    const saved = localStorage.getItem('hsmibot_active_map_key');
    if (isDemo && saved && MAPS_CATALOG[saved]) return MAPS_CATALOG[saved].defaultEndpoints;
    return (initialCachedMap ? mappingApi.getCachedEndpoints(initialCachedMap.mapId) : null) ?? [];
  });
  const [isLoadingBackendMap, setIsLoadingBackendMap] = useState<boolean>(() => {
    if (initialCachedMap) return false;
    if (typeof window !== 'undefined') {
      const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
      if (isDemo) return false;
      const flag = sessionStorage.getItem(`hsmibot_house_${effectiveHouseId}_has_map`);
      if (flag === 'false') return false;
    }
    return true;
  });
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Selected Zone / Endpoint
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [editingZoneId, setEditingZoneId] = useState<number | null>(null);
  const [selectedEndpointId, setSelectedEndpointId] = useState<number | null>(null);
  const selectedEndpointIdRef = useRef<number | null>(null);

  // Layer Visibility & Shared 2D Map Display Mode (Human Blueprint vs Robot SLAM vs Overlay)
  const [mapDisplayMode, setMapDisplayMode] = useState<'human' | 'slam' | 'overlay'>(() => {
    const saved = localStorage.getItem('hsmibot_2d_map_display_mode');
    if (saved === 'slam') return 'slam';
    return 'human';
  });
  const handleSelectMapDisplayMode = (mode: 'human' | 'slam' | 'overlay') => {
    setMapDisplayMode(mode);
    localStorage.setItem('hsmibot_2d_map_display_mode', mode);
  };

  // Load saved custom 2D blueprint for active backendMap; hide Map 2D tab if none exists
  const [customBlueprintDoc, setCustomBlueprintDoc] = useState<BlueprintDocumentV1 | null>(() => {
    if (!initialCachedMap) return null;
    const cachedDoc = mapBlueprintApi.getCachedAppliedBlueprint(initialCachedMap.mapId);
    return cachedDoc !== undefined ? cachedDoc : null;
  });
  useEffect(() => {
    const hId = backendMap?.houseId;
    const mId = backendMap?.mapId;
    if (isDemoSelected || !hId || !mId) {
      setCustomBlueprintDoc(null);
      return;
    }
    const controller = new AbortController();
    mapBlueprintApi
      .getAppliedBlueprintCached(hId, mId, controller.signal)
      .then((doc) => {
        if (!controller.signal.aborted) setCustomBlueprintDoc(doc);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCustomBlueprintDoc(null);
      });

    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ mapId?: number; appliedDoc?: BlueprintDocumentV1 | null }>).detail;
      if (detail?.mapId === mId) {
        setCustomBlueprintDoc(detail.appliedDoc ?? null);
      }
    };
    window.addEventListener(BLUEPRINT_UPDATED_EVENT, onUpdated);
    return () => {
      controller.abort();
      window.removeEventListener(BLUEPRINT_UPDATED_EVENT, onUpdated);
    };
  }, [isDemoSelected, backendMap?.houseId, backendMap?.mapId]);

  const hasCustomMap2D = Boolean(
    !isDemoSelected &&
      customBlueprintDoc &&
      (hasDrawableBlueprintContent(customBlueprintDoc) ||
        customBlueprintDoc.editorPrefs?.cleanSlamWalls !== false)
  );
  const effectiveMapDisplayMode: 'human' | 'slam' | 'overlay' = !hasCustomMap2D ? 'slam' : mapDisplayMode;
  const [showFurniture, setShowFurniture] = usePersistedLayerToggle('hsmibot_layer_furniture', true);
  const [showDimensions, setShowDimensions] = usePersistedLayerToggle('hsmibot_layer_dimensions', true);
  const [showMetricGrid, setShowMetricGrid] = usePersistedLayerToggle('hsmibot_layer_metric_grid', true);
  const [showZones, setShowZones] = usePersistedLayerToggle('hsmibot_layer_zones', true);
  const [showZoneLabels, setShowZoneLabels] = usePersistedLayerToggle('hsmibot_layer_zone_labels', true);
  const [showEndpoints, setShowEndpoints] = usePersistedLayerToggle('hsmibot_layer_endpoints', true);
  const [showEndpointLabels, setShowEndpointLabels] = usePersistedLayerToggle('hsmibot_show_endpoint_labels', true);
  // Separate visibility for Map 2D in Navigation mode (defaults to false for a clean architectural floorplan)
  const [showZonesIn2DNav, setShowZonesIn2DNav] = usePersistedLayerToggle('hsmibot_layer_2d_nav_zones', false);
  const [showEndpointsIn2DNav, setShowEndpointsIn2DNav] = usePersistedLayerToggle('hsmibot_layer_2d_nav_endpoints', false);
  const [showCoordinateHud, setShowCoordinateHud] = usePersistedLayerToggle('hsmibot_layer_coordinate_hud', true);
  const anyMapLabelsVisible = showEndpointLabels || showZoneLabels;
  const handleToggleAllLabels = () => {
    const next = !anyMapLabelsVisible;
    setShowEndpointLabels(next);
    setShowZoneLabels(next);
  };

  const isNav2D = activeViewMode === 'navigate' && effectiveMapDisplayMode === 'human';
  const effectiveShowZones = isNav2D ? showZonesIn2DNav : showZones;
  const effectiveShowEndpoints = isNav2D ? showEndpointsIn2DNav : showEndpoints;
  const [isMapLayersOpen, setIsMapLayersOpen] = useState<boolean>(false);

  // Toast Notification
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const showToast = useCallback((msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMsg(msg);
    toastTimeoutRef.current = setTimeout(() => setToastMsg(null), 3500);
  }, []);

  const getStoredMapRotation = (houseId: number | string): number => {
    if (typeof window === "undefined") return 0;
    try {
      const raw = localStorage.getItem(`hsmibot_map_rotation_${houseId}`);
      if (raw !== null) {
        const parsed = parseFloat(raw);
        if (Number.isFinite(parsed)) {
          return ((parsed % 360) + 360) % 360;
        }
      }
    } catch {}
    return 0;
  };

  // Pan & Zoom Viewport
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoomLevel, setZoomLevel] = useState<number>(0.9);
  const [mapRotation, setMapRotation] = useState<number>(() => getStoredMapRotation(effectiveHouseId));
  const viewportRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Floating Tools & Robot State
  const [activeFloatingTool, setActiveFloatingTool] = useState<'none' | 'ruler' | 'target'>('none');
  const [rulerPoints, setRulerPoints] = useState<{ x: number; y: number }[]>([]);
  const [navGoal, setNavGoal] = useState<{ x: number; y: number; heading: number } | null>(null);
  const [poseTool, setPoseTool] = useState<PoseTool>('none');
  const [draftPose, setDraftPose] = useState<PickedPose | null>(null);
  const [activeGoalPose, setActiveGoalPose] = useState<PickedPose | null>(null);
  const [robotPose, setRobotPose] = useState<{ x: number; y: number; heading: number; speed: number }>(
    activeCatalog.defaultRobotPose
  );

  // On the House map the marker is the robot's real pose from telemetry (null until localized).
  const isLiveMap = !isDemoSelected && !!backendMap && activeMapKey !== 'no_map';
  const liveRobot = useLiveRobotStatus(effectiveHouse?.house.houseId ?? null, isLiveMap);
  // The live pose is in the frame of the Active Map: never draw it on another map.
  const legacyMaps = !!houseMaps.error && houseMaps.maps.length === 0;
  const showsActiveMap = !!backendMap && (legacyMaps || backendMap.mapId === houseMaps.activeMapId);
  const livePose = showsActiveMap ? liveRobot.status?.pose : null;
  const displayedPose = isLiveMap
    ? (livePose ? { x: livePose.x, y: livePose.y, heading: livePose.yaw, speed: 0 } : null)
    : robotPose;
  const mapMismatch = activeViewMode === 'navigate' && showsActiveMap ? robotMapMismatch(houseMaps.activeMap, liveRobot.status?.mode) : null;
  const viewingBanner = activeViewMode === 'configure' && isLiveMap ? selectedMapBanner(backendMap, houseMaps.activeMap) : null;
  const liveRobotLabel = (() => {
    const status = liveRobot.status;
    if (liveRobot.error) return isVI ? 'Lỗi tải trạng thái robot' : 'Robot status unavailable';
    if (!status) return isVI ? 'Nhà chưa có robot' : 'No robot in this house';
    if (!status.online) return isVI ? 'Robot ngoại tuyến' : 'Robot offline';
    if (!status.pose) return isVI ? 'Robot chưa định vị' : 'Robot not localized';
    const level = status.batteryLevel;
    const pct = status.online && level != null && Number.isFinite(Number(level))
      ? Math.max(0, Math.min(100, Math.round(Number(level))))
      : null;
    return `${isVI ? 'Trực tiếp' : 'LIVE'}${pct != null ? ` · ${pct}%` : ''}`;
  })();
  const isLiveRobotHealthy = !!liveRobot.status?.online && !!livePose && !liveRobot.error;
  const livePlan = isLiveMap && showsActiveMap ? liveRobot.status?.plan?.points ?? null : null;
  const planRemainingM = livePlan && livePlan.length >= 2
    ? livePlan.slice(1).reduce((sum, point, i) => sum + Math.hypot(point.x - livePlan[i].x, point.y - livePlan[i].y), 0)
    : null;

  useEffect(() => {
    setActiveFloatingTool('none');
    setRulerPoints([]);
    setPoseTool('none');
    setDraftPose(null);
    if (activeViewMode === 'navigate') {
      setDraftZonePolygon(null);
      setDraftEndpointPosition(null);
      setEditingZoneId(null);
      setSelectedZoneId(null);
      setSelectedEndpointId(null);
      setIsMapLayersOpen(false);
    }
  }, [activeViewMode]);

  // Dropdown States
  const [isHouseDropdownOpen, setIsHouseDropdownOpen] = useState<boolean>(false);
  const [isMapDropdownOpen, setIsMapDropdownOpen] = useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const editingZone = backendZones.find(zone => zone.zoneId === editingZoneId) || null;

  // Handler for Switching to Live House Map
  const handleSelectBackendMap = useCallback(async () => {
    if (!backendMap) return;
    setDraftZonePolygon(null);
    setDraftEndpointPosition(null);
    setEditingZoneId(null);
    setSelectedZoneId(null);
    setIsDemoSelected(false);
    localStorage.removeItem('hsmibot_user_selected_demo');
    setActiveMapKey(backendMap.robotMapKey || 'map_classroom_2');
    setIsMapDropdownOpen(false);
    showToast(isVI ? `✨ Đã chọn bản đồ của nhà: ${backendMap.mapName}` : `✨ Switched to house map: ${backendMap.mapName}`);
    await loadBackendMappingData(effectiveHouseId, displayedMapId);
  }, [backendMap, isVI, effectiveHouseId, showToast, displayedMapId]);

  // Handler for Switching Maps
  const handleSwitchMap = (mapKey: string) => {
    setDraftZonePolygon(null);
    setDraftEndpointPosition(null);
    setEditingZoneId(null);
    setSelectedZoneId(null);
    if (mapKey === 'backend') {
      handleSelectBackendMap();
      return;
    }
    if (mapKey === 'no_map') {
      setIsDemoSelected(false);
      setActiveMapKey('no_map');
      setBackendMap(null);
      setBackendZones([]);
      setBackendEndpoints([]);
      setIsMapDropdownOpen(false);
      localStorage.setItem('hsmibot_active_map_key', 'no_map');
      localStorage.removeItem('hsmibot_user_selected_demo');
      showToast(isVI ? '👀 Xem thử giao diện khi chưa có bản đồ' : '👀 Viewing Empty Map State');
      return;
    }
    setIsDemoSelected(true);
    localStorage.setItem('hsmibot_user_selected_demo', 'true');
    const cat = MAPS_CATALOG[mapKey];
    if (!cat) return;
    setActiveMapKey(mapKey);
    localStorage.setItem('hsmibot_active_map_key', mapKey);
    setMapRasterUrl(cat.rasterUrl);
    setBackendZones(cat.defaultZones);
    setBackendEndpoints(cat.defaultEndpoints);
    setRobotPose(cat.defaultRobotPose);
    setNavGoal(null);
    setRulerPoints([]);
    setSelectedZoneId(null);
    setSelectedEndpointId(null);
    setPanOffset({ x: 0, y: 0 });
    setZoomLevel(0.9);
    setIsMapDropdownOpen(false);
    showToast(isVI ? `✨ Đã chuyển sang bản đồ mẫu: ${cat.name}` : `✨ Switched to sample map: ${cat.name}`);
  };

  const handleMapUpdated = (updatedMap: MapView) => {
    setBackendMap(updatedMap);
    setActiveMapKey(updatedMap.robotMapKey || activeMapKey);
    void houseMaps.refresh();
    showToast(isVI ? `Đã cập nhật bản đồ “${updatedMap.mapName}”.` : `Updated map “${updatedMap.mapName}”.`);
  };

  const handleMapDeleted = () => {
    if (realHouseId) storeMapId(localStorage, realHouseId, null);
    setSelectedMapId(null);
    void houseMaps.refresh();
    setBackendMap(null);
    setBackendZones([]);
    setBackendEndpoints([]);
    setSelectedZoneId(null);
    setSelectedEndpointId(null);
    setDraftZonePolygon(null);
    setDraftEndpointPosition(null);
    setIsDemoSelected(false);
    setActiveMapKey('no_map');
    setMapRasterUrl(null);
    localStorage.setItem('hsmibot_active_map_key', 'no_map');
    localStorage.removeItem('hsmibot_user_selected_demo');
    showToast(isVI ? 'Đã xóa bản đồ.' : 'Map deleted.');
  };

  // Load Backend Data of ONE map (Active Map in navigate, selected map in configure).
  const loadSeq = useRef(0);
  const visibleMapIdRef = useRef<number | null>(initialCachedMap?.mapId ?? null);
  const loadBackendMappingData = useCallback(async (hId: number, mapId: number | null, legacyDiscovery = false) => {
    const seq = ++loadSeq.current;
    // Keep the current canvas when refreshing the same map (tab remount / activation poll).
    if (visibleMapIdRef.current == null || visibleMapIdRef.current !== mapId) {
      setIsLoadingBackendMap(true);
    }
    try {
      // legacyDiscovery: the House map list is unavailable, fall back to GET /houses/{h}/map.
      const request = mapId != null ? mappingApi.getMapById(mapId) : legacyDiscovery ? mappingApi.getMap(hId) : null;
      const mapData = request ? await request.catch((err) => {
        console.warn('loading map failed:', err);
        return null;
      }) : null;
      if (seq !== loadSeq.current) return;

      if (mapData) {
        try {
          sessionStorage.setItem(`hsmibot_house_${hId}_has_map`, 'true');
          sessionStorage.setItem(`hsmibot_house_${hId}_map_data`, JSON.stringify(mapData));
        } catch {}

        // Paint metadata first so skeleton clears before PNG/zones finish (image may still be loading).
        setBackendMap(mapData);
        visibleMapIdRef.current = mapData.mapId;
        const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
        if (!isDemo && mapData.status === 'READY') {
          setIsDemoSelected(false);
          setActiveMapKey(mapData.robotMapKey || 'map_classroom_2');
        }
        if (seq === loadSeq.current) setIsLoadingBackendMap(false);

        const targetMapId = mapData.mapId;
        const [imgBlobUrl, zonesData, epsData] = await Promise.all([
          mappingApi.getMapImageBlobUrl(targetMapId, mapData.imageSha256).catch(() => null),
          mappingApi.listZones(targetMapId).catch((err) => {
            console.warn('listZones failed:', err);
            return [];
          }),
          mappingApi.listEndpoints(targetMapId).catch((err) => {
            console.warn('listEndpoints failed:', err);
            return [];
          })
        ]);
        if (seq !== loadSeq.current) return;

        setMapRasterUrl(imgBlobUrl);
        // Isolated to this specific map only! Empty if no zones/endpoints in DB.
        setBackendZones(zonesData || []);
        setBackendEndpoints(epsData || []);
      } else {
        // Ngôi nhà này chưa có bản đồ trong Backend -> Hiển thị Empty State
        try {
          sessionStorage.setItem(`hsmibot_house_${hId}_has_map`, 'false');
          sessionStorage.removeItem(`hsmibot_house_${hId}_map_data`);
        } catch {}
        const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
        if (!isDemo) {
          setBackendMap(null);
          visibleMapIdRef.current = null;
          setMapRasterUrl(null);
          setActiveMapKey('no_map');
          setBackendZones([]);
          setBackendEndpoints([]);
        }
      }
    } catch (err) {
      console.error('Failed to load backend mapping data:', err);
    } finally {
      if (seq === loadSeq.current) setIsLoadingBackendMap(false);
    }
  }, []);

  useEffect(() => {
    if (effectiveHouseId) {
      localStorage.removeItem('hsmibot_user_selected_demo');
      const savedRot = getStoredMapRotation(effectiveHouseId);
      setMapRotation(savedRot);
    }
  }, [effectiveHouseId]);

  // Switching map (or Active Map / view mode): drop every selection/draft of the previous map, then refetch.
  useEffect(() => {
    if (!realHouseId) { setIsLoadingBackendMap(false); return; }
    if (!houseMaps.loaded) return;
    setSelectedZoneId(null);
    setEditingZoneId(null);
    setSelectedEndpointId(null);
    selectedEndpointIdRef.current = null;
    setDraftZonePolygon(null);
    setDraftEndpointPosition(null);
    setDraftPose(null);
    setPoseTool('none');
    setActiveGoalPose(null);
    void loadBackendMappingData(effectiveHouseId, displayedMapId, !!houseMaps.error && houseMaps.maps.length === 0);
  }, [realHouseId, effectiveHouseId, displayedMapId, houseMaps.loaded, houseMaps.error, loadBackendMappingData]);

  // CRUD Handlers connected to Backend or Demo Simulation
  const handleCreateZone = async (req: ZoneCreateRequest) => {
    if (isDemoSelected || !backendMap) {
      // Demo map mode: create in local state
      const newZone: ZoneView = {
        zoneId: Date.now(),
        zoneKey: nextDemoKey('ZONE', backendZones.map(zone => zone.zoneKey)),
        name: req.name,
        zoneType: req.zoneType,
        frameId: req.frameId || 'map',
        wallFollowingEnabled: req.wallFollowingEnabled ?? false,
        polygon: req.polygon
      };
      setBackendZones(prev => [...prev, newZone]);
      showToast(isVI ? `✨ Đã thêm vùng "${req.name}" vào bản đồ mẫu!` : `✨ Added zone "${req.name}" to sample map!`);
      return newZone;
    }

    setIsSaving(true);
    try {
      const created = await mappingApi.createZone(backendMap.mapId, req);
      const updatedZones = await mappingApi.listZones(backendMap.mapId, true);
      setBackendZones(updatedZones);
      showToast(isVI ? `✨ Đã lưu vùng "${created.name}" thành công!` : `✨ Saved zone "${created.name}" successfully!`);
      return created;
    } catch (err: any) {
      console.error('handleCreateZone failed:', err);
      showToast(`❌ Lỗi tạo vùng: ${err.message || 'Không thể tạo vùng'}`);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectZone = (zoneId: number | null) => {
    selectedEndpointIdRef.current = null;
    if (activeViewMode === 'navigate') {
      setSelectedZoneId(zoneId);
      setSelectedEndpointId(null);
      return;
    }
    // Do not replace or discard a new-zone draft when another saved zone is clicked.
    if (zoneId !== null && draftZonePolygon && editingZoneId === null) return;
    setSelectedZoneId(zoneId);
    setActiveViewMode('configure');
    setSelectedEndpointId(null);
    setDraftEndpointPosition(null);
    if (zoneId === null) {
      setEditingZoneId(null);
      setDraftZonePolygon(null);
      return;
    }
    const zone = backendZones.find(item => item.zoneId === zoneId);
    if (!zone) return;
    setEditingZoneId(zoneId);
    setDraftZonePolygon(zone.polygon.map(point => ({ ...point })));
  };

  const handleSelectEndpoint = async (endpointId: number) => {
    let endpoint = backendEndpoints.find(item => item.endpointId === endpointId);
    if (!endpoint) return;
    selectedEndpointIdRef.current = endpointId;
    setSelectedEndpointId(endpointId);
    setSelectedZoneId(null);
    if (!isDemoSelected && backendMap) {
      try {
        const detailedEndpoint = await mappingApi.getEndpoint(backendMap.mapId, endpointId);
        endpoint = detailedEndpoint;
        setBackendEndpoints(current => current.map(item => item.endpointId === endpointId ? detailedEndpoint : item));
      } catch (error) {
        console.warn('getEndpoint failed; using the endpoint already loaded in the map list.', error);
      }
      if (selectedEndpointIdRef.current !== endpointId) return;
    }
    if (activeViewMode === 'navigate') return;
    setDraftEndpointPosition({ x: endpoint.x, y: endpoint.y });
    setDraftEndpointYaw(endpoint.yaw || 0);
    if (editingZoneId !== null) {
      setEditingZoneId(null);
      setDraftZonePolygon(null);
    }
    setActiveViewMode('configure');
  };

  const handleUpdateEndpoint = async (endpointId: number, req: EndpointUpdateRequest) => {
    const val = validateEndpointPlacement(mapGeometry, mapPixelBuffer, activeClearance, req.x, req.y, isVI);
    if (!val.valid) {
      showToast(val.message || (isVI ? '❌ Điểm đặt phải nằm trong khu vực robot di chuyển được!' : '❌ Waypoint must be located in white area!'));
      throw new Error(val.message || 'Invalid endpoint location');
    }

    if (isDemoSelected || !backendMap) {
      setBackendEndpoints(prev => prev.map(endpoint => endpoint.endpointId === endpointId
        ? { ...endpoint, name: req.name, endpointType: req.endpointType, frameId: req.frameId || 'map', x: req.x, y: req.y, yaw: req.yaw }
        : endpoint));
      showToast(isVI ? `Đã cập nhật vị trí điểm "${req.name}".` : `Updated endpoint "${req.name}".`);
      return;
    }

    setIsSaving(true);
    try {
      await mappingApi.updateEndpoint(backendMap.mapId, endpointId, req);
      const updatedEndpoints = await mappingApi.listEndpoints(backendMap.mapId, true);
      setBackendEndpoints(updatedEndpoints);
      showToast(isVI ? `Đã lưu vị trí mới của điểm "${req.name}".` : `Saved the new position for "${req.name}".`);
    } catch (err: any) {
      console.error('handleUpdateEndpoint failed:', err);
      showToast(`Lỗi cập nhật điểm: ${err.message || 'Không thể cập nhật điểm'}`);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateZone = async (zoneId: number, req: ZoneUpdateRequest) => {
    if (isDemoSelected || !backendMap) {
      setBackendZones(prev => prev.map(zone => zone.zoneId === zoneId
        ? { ...zone, name: req.name, zoneType: req.zoneType, frameId: req.frameId || 'map', wallFollowingEnabled: req.wallFollowingEnabled ?? false, polygon: req.polygon }
        : zone));
      showToast(isVI ? `Đã cập nhật vùng "${req.name}".` : `Updated zone "${req.name}".`);
      return;
    }

    setIsSaving(true);
    try {
      await mappingApi.updateZone(backendMap.mapId, zoneId, req);
      const updatedZones = await mappingApi.listZones(backendMap.mapId, true);
      setBackendZones(updatedZones);
      showToast(isVI ? `Đã cập nhật vùng "${req.name}".` : `Updated zone "${req.name}".`);
    } catch (err: any) {
      console.error('handleUpdateZone failed:', err);
      showToast(`Lỗi cập nhật vùng: ${err.message || 'Không thể cập nhật vùng'}`);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartZoneDraft = () => {
    setEditingZoneId(null);
    setSelectedZoneId(null);
    setDraftEndpointPosition(null);
    setSelectedEndpointId(null);
    const originX = backendMap ? Number(backendMap.originX) : activeCatalog.originX;
    const originY = backendMap ? Number(backendMap.originY) : activeCatalog.originY;
    const widthM = (backendMap ? backendMap.width : activeCatalog.width) * (backendMap ? Number(backendMap.resolution) : activeCatalog.resolution);
    const heightM = (backendMap ? backendMap.height : activeCatalog.height) * (backendMap ? Number(backendMap.resolution) : activeCatalog.resolution);
    const centerX = originX + widthM / 2;
    const centerY = originY + heightM / 2;
    const halfWidth = Math.min(0.75, widthM * 0.2);
    const halfHeight = Math.min(0.5, heightM * 0.2);
    setDraftZonePolygon([
      { x: centerX - halfWidth, y: centerY - halfHeight },
      { x: centerX + halfWidth, y: centerY - halfHeight },
      { x: centerX + halfWidth, y: centerY + halfHeight },
      { x: centerX - halfWidth, y: centerY + halfHeight }
    ]);
  };

  const handleDeleteZone = async (zoneId: number) => {
    if (editingZoneId === zoneId) {
      setEditingZoneId(null);
      setDraftZonePolygon(null);
    }
    if (isDemoSelected || !backendMap) {
      // Demo map mode: delete from local state
      setBackendZones(prev => prev.filter(z => z.zoneId !== zoneId));
      if (selectedZoneId === zoneId) setSelectedZoneId(null);
      showToast(isVI ? `🗑️ Đã xóa vùng khỏi bản đồ mẫu!` : `🗑️ Deleted zone from sample map!`);
      return;
    }

    setIsSaving(true);
    try {
      await mappingApi.deleteZone(backendMap.mapId, zoneId);
      if (selectedZoneId === zoneId) setSelectedZoneId(null);
      // Immediately filter from state
      setBackendZones(prev => prev.filter(z => z.zoneId !== zoneId));
      // Re-fetch from DB to guarantee sync with cache bypass
      const updatedZones = await mappingApi.listZones(backendMap.mapId, true);
      setBackendZones(updatedZones);
      showToast(isVI ? `🗑️ Đã xóa khu vực thành công!` : `🗑️ Deleted zone from Backend!`);
    } catch (err: any) {
      console.error('handleDeleteZone failed:', err);
      // If BE already deleted it (e.g. 404 or "không thuộc Map"), remove from state and invalidate cache
      if (err.message?.includes('không thuộc Map') || err.message?.includes('not found') || err.message?.includes('404')) {
        setBackendZones(prev => prev.filter(z => z.zoneId !== zoneId));
        if (selectedZoneId === zoneId) setSelectedZoneId(null);
        mappingApi.clearCache(undefined, backendMap.mapId);
        showToast(isVI ? `🗑️ Đã xóa vùng khỏi bản đồ!` : `🗑️ Zone removed from map!`);
        return;
      }
      showToast(`❌ Không thể xóa khu vực: ${err.message || 'Vui lòng thử lại.'}`);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateEndpoint = async (req: EndpointCreateRequest) => {
    const val = validateEndpointPlacement(mapGeometry, mapPixelBuffer, activeClearance, req.x, req.y, isVI);
    if (!val.valid) {
      showToast(val.message || (isVI ? '❌ Điểm đặt phải nằm trong khu vực robot di chuyển được!' : '❌ Waypoint must be located in white area!'));
      throw new Error(val.message || 'Invalid endpoint location');
    }

    if (isDemoSelected || !backendMap) {
      // Demo map mode: create in local state
      const newEp: EndpointView = {
        endpointId: Date.now(),
        endpointKey: nextDemoKey('EP', backendEndpoints.map(endpoint => endpoint.endpointKey)),
        name: req.name,
        endpointType: req.endpointType,
        frameId: req.frameId || 'map',
        x: req.x,
        y: req.y,
        yaw: req.yaw
      };
      setBackendEndpoints(prev => [...prev, newEp]);
      showToast(isVI ? `📍 Đã thêm điểm "${req.name}" vào bản đồ mẫu!` : `📍 Added point "${req.name}" to sample map!`);
      return;
    }

    setIsSaving(true);
    try {
      const created = await mappingApi.createEndpoint(backendMap.mapId, req);
      const updatedEps = await mappingApi.listEndpoints(backendMap.mapId, true);
      setBackendEndpoints(updatedEps);
      showToast(isVI ? `📍 Đã lưu điểm "${created.name}" thành công!` : `📍 Saved point "${created.name}" successfully!`);
    } catch (err: any) {
      console.error('handleCreateEndpoint failed:', err);
      showToast(`❌ Lỗi tạo điểm: ${err.message || 'Không thể tạo điểm'}`);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEndpointDraft = () => {
    setDraftZonePolygon(null);
    setSelectedZoneId(null);
    setEditingZoneId(null);
    const originX = mapGeometry.originX;
    const originY = mapGeometry.originY;
    const resolution = mapGeometry.resolution;
    const widthM = mapGeometry.width * resolution;
    const heightM = mapGeometry.height * resolution;
    const centerX = originX + widthM / 2;
    const centerY = originY + heightM / 2;

    // Automatically locate a valid white pixel so draft endpoint never spawns on wall or outside
    const safePos = findNearestWhitePoint(mapGeometry, mapPixelBuffer, centerX, centerY, activeClearance);
    setDraftEndpointPosition(safePos);
    setDraftEndpointYaw(0);
    setSelectedEndpointId(null);
    setShowEndpoints(true);
  };

  const handleDeleteEndpoint = async (endpointId: number) => {
    if (isDemoSelected || !backendMap) {
      // Demo map mode: delete from local state
      setBackendEndpoints(prev => prev.filter(e => e.endpointId !== endpointId));
      if (selectedEndpointId === endpointId) setSelectedEndpointId(null);
      showToast(isVI ? `🗑️ Đã xóa điểm khỏi bản đồ mẫu!` : `🗑️ Deleted point from sample map!`);
      return;
    }

    setIsSaving(true);
    try {
      await mappingApi.deleteEndpoint(backendMap.mapId, endpointId);
      if (selectedEndpointId === endpointId) setSelectedEndpointId(null);
      setBackendEndpoints(prev => prev.filter(e => e.endpointId !== endpointId));
      const updatedEps = await mappingApi.listEndpoints(backendMap.mapId, true);
      setBackendEndpoints(updatedEps);
      showToast(isVI ? `🗑️ Đã xóa điểm thành công!` : `🗑️ Deleted point successfully!`);
    } catch (err: any) {
      console.error('handleDeleteEndpoint failed:', err);
      if (err.message?.includes('không thuộc Map') || err.message?.includes('not found') || err.message?.includes('404')) {
        setBackendEndpoints(prev => prev.filter(e => e.endpointId !== endpointId));
        if (selectedEndpointId === endpointId) setSelectedEndpointId(null);
        mappingApi.clearCache(undefined, backendMap.mapId);
        showToast(isVI ? `🗑️ Đã xóa điểm khỏi bản đồ!` : `🗑️ Point removed from map!`);
        return;
      }
      showToast(`❌ Lỗi xóa điểm: ${err.message || 'Không thể xóa điểm'}`);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportConfiguration = async () => {
    if (!backendMap) return;
    try {
      showToast(isVI ? '⏳ Đang tải tệp cấu hình robot...' : '⏳ Downloading robot config...');
      const blob = await mappingApi.exportConfiguration(backendMap.mapId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${backendMap.robotMapKey || 'map'}_config_house_${effectiveHouseId}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(isVI ? '✅ Đã tải cấu hình robot (ZIP) thành công!' : '✅ Downloaded robot config package!');
    } catch (err: any) {
      showToast(`Lỗi: ${err.message || (isVI ? 'Không thể xuất tệp bản đồ.' : 'Export failed')}`);
    }
  };

  // Mouse Wheel Zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
    setZoomLevel(prev => Math.min(Math.max(0.3, prev * zoomFactor), 4.0));
  };

  // Native non-passive wheel listener for smooth zooming on both navigate & configure modes
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
      setZoomLevel(prev => Math.min(Math.max(0.3, prev * zoomFactor), 4.0));
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
    };
  }, []);

  // Mouse Drag Pan
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX - panOffset.x, y: e.clientY - panOffset.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPanOffset({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y
    });
  };

  const handleMouseUp = () => setIsDragging(false);

  const resetView = () => {
    setPanOffset({ x: 0, y: 0 });
    setZoomLevel(0.9);
    setMapRotation(0);
    try {
      localStorage.setItem(`hsmibot_map_rotation_${effectiveHouseId}`, "0");
    } catch {}
  };

  const fitMapToViewport = (rotation = mapRotation) => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const mapWidth = backendMap?.width ?? activeCatalog.width;
    const mapHeight = backendMap?.height ?? activeCatalog.height;
    const canvasWidth = 600;
    const canvasHeight = (mapHeight / mapWidth) * canvasWidth;
    const isQuarterTurn = Math.abs(Math.round(rotation / 90)) % 2 === 1;
    const rotatedWidth = isQuarterTurn ? canvasHeight : canvasWidth;
    const rotatedHeight = isQuarterTurn ? canvasWidth : canvasHeight;
    const availableWidth = Math.max(120, viewport.clientWidth - 48);
    // Leave room for the floating toolbar and a little breathing space.
    const availableHeight = Math.max(120, viewport.clientHeight - 96);
    const fitScale = Math.min(availableWidth / rotatedWidth, availableHeight / rotatedHeight, 4);

    setPanOffset({ x: 0, y: 0 });
    setZoomLevel(Math.max(0.2, fitScale));
  };

  const rotateMapClockwise = () => {
    const nextRotation = (mapRotation + 90) % 360;
    setMapRotation(nextRotation);
    try {
      localStorage.setItem(`hsmibot_map_rotation_${effectiveHouseId}`, String(nextRotation));
    } catch {}
    fitMapToViewport(nextRotation);
  };

  // Tự động căn chỉnh vừa khung nhìn khi vào lại bản đồ nếu có góc xoay đã lưu
  useEffect(() => {
    if (mapRotation !== 0) {
      const timer = setTimeout(() => {
        fitMapToViewport(mapRotation);
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [backendMap?.mapId, activeMapKey]);

  const hasMap = Boolean(backendMap && (backendMap.status === 'READY' || backendMap.mapId)) || (activeMapKey !== 'no_map' && Boolean(MAPS_CATALOG[activeMapKey]));
  const isNoMap = !hasMap;

  return (
    <div className="flex flex-col h-full w-full bg-[#F8FAFC] text-slate-800 select-none overflow-hidden relative font-sans">
      <header className="h-16 min-h-[64px] max-h-[64px] bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0 z-40 sticky top-0 select-none">
        {/* Left: Option 1 Unified Tab Header + Map Selector */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 shadow-2xs ${
              activeViewMode === 'navigate'
                ? 'bg-sky-50 border-sky-200/80 text-sky-600'
                : 'bg-indigo-50 border-indigo-200/80 text-indigo-600'
            }`}
          >
            {activeViewMode === 'navigate' ? (
              <Navigation className="w-5 h-5" />
            ) : (
              <Layers className="w-5 h-5" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate leading-tight">
                {activeViewMode === 'navigate'
                  ? (isVI ? 'Điều hướng bản đồ' : 'Map Navigation')
                  : (isVI ? 'Cấu hình bản đồ' : 'Map Configuration')}
              </h1>

              {/* Map Static Badge */}
              <div
                className={`h-6 px-2.5 border rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 ${
                  activeMapKey === 'no_map'
                    ? 'bg-amber-50/90 text-amber-900 border-amber-300'
                    : !isDemoSelected && backendMap
                    ? 'bg-emerald-50/80 text-emerald-900 border-emerald-200'
                    : 'bg-sky-50/80 text-sky-900 border-sky-200'
                }`}
              >
                <div className={`w-1.5 h-1.5 rounded-full ${
                  activeMapKey === 'no_map' 
                    ? 'bg-amber-500' 
                    : !isDemoSelected && backendMap 
                    ? 'bg-emerald-500 animate-pulse' 
                    : 'bg-sky-500'
                } shrink-0`} />
                <span className="truncate max-w-[160px] font-bold text-slate-800">
                  {currentMapDisplayName}
                </span>
                {!isDemoSelected && backendMap && activeMapKey !== 'no_map' && showsActiveMap && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                    {isVI ? 'Đang dùng' : 'ACTIVE'}
                  </span>
                )}
              </div>

              {/* House map picker: configure edits the selected map; navigate is always the Active Map. */}
              {!isDemoSelected && activeViewMode === 'configure' && houseMaps.maps.length > 1 && (
                <select
                  value={selectedMapId ?? ''}
                  onChange={event => selectHouseMap(Number(event.target.value))}
                  className="h-6 rounded-full border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700"
                  aria-label={isVI ? 'Chọn bản đồ để xem/chỉnh sửa' : 'Select map to view/edit'}
                  title={isVI ? 'Chọn bản đồ để xem/sửa (không đổi bản đồ chính)' : 'Select a map to view/edit (does not change the Active Map)'}
                >
                  {[...houseMaps.maps].sort((a, b) => a.mapId - b.mapId).map((item, index) => (
                    <option key={item.mapId} value={item.mapId}>
                      {isVI
                        ? `Bản đồ ${index + 1}: ${item.mapName}${item.mapId === houseMaps.activeMapId ? ' (Đang dùng)' : ''}`
                        : `Map ${index + 1}: ${item.mapName}${item.mapId === houseMaps.activeMapId ? ' (Active)' : ''}`}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <p className="text-[11px] text-slate-500 truncate mt-0.5 leading-tight">
              {effectiveHouse?.house.houseName ? `${effectiveHouse.house.houseName} · ` : ''}
              {activeViewMode === 'navigate'
                ? (isVI ? 'Điều khiển vị trí đích và theo dõi lộ trình di chuyển của Robot' : 'Dispatch target poses and monitor live Robot navigation')
                : (isVI ? 'Thiết lập phòng, điểm đến và trạm sạc trên bản đồ' : 'Configure rooms, waypoints, and charging stations on the map')}
            </p>
          </div>
        </div>

        {/* Right: Robot Status + VI-EN + Bell */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Robot Active Status Pill pushed right next to VI-EN */}
          <div
            className={`hidden sm:flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              (isLiveMap ? Boolean(liveRobot.status?.online) : Boolean(telemetry?.ros2Connected))
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                : 'bg-rose-50 text-rose-700 border-rose-200/80'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                (isLiveMap ? Boolean(liveRobot.status?.online) : Boolean(telemetry?.ros2Connected))
                  ? 'bg-emerald-500 animate-pulse'
                  : 'bg-rose-500'
              }`}
            />
            <span>
              {(isLiveMap ? Boolean(liveRobot.status?.online) : Boolean(telemetry?.ros2Connected))
                ? (isVI ? 'Robot sẵn sàng' : 'Robot Ready')
                : (isVI ? 'Robot ngoại tuyến' : 'Robot Offline')}
            </span>
          </div>

          {/* Language Switcher */}
          {onLanguageChange && (
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                onClick={() => onLanguageChange('vi')}
                className={`px-2 py-1 text-[11px] font-bold rounded-md transition cursor-pointer ${
                  lang === 'vi' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🇻🇳 VI
              </button>
              <button
                onClick={() => onLanguageChange('en')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                  lang === 'en' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🇺🇸 EN
              </button>
            </div>
          )}

          {/* Notifications Button */}
          {onOpenNotifications && (
            <button
              onClick={onOpenNotifications}
              className="relative p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-900 transition border border-slate-200 cursor-pointer"
              title="Thông báo"
            >
              <Bell className="w-4 h-4" />
              {pendingInvitationsCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center animate-pulse">
                  {pendingInvitationsCount}
                </span>
              )}
            </button>
          )}
        </div>
      </header>


      {/* =========================================================================
          2. MAIN BODY (CANVAS VIEWPORT + RIGHT SIDEBAR)
          ========================================================================= */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Canvas Interactive Viewport (Light Canvas Background) */}
        <div
          ref={viewportRef}
          className="flex-1 h-full overflow-hidden relative flex items-center justify-center bg-[#F1F5F9]"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onWheel={handleWheel}
        >

          {isLoadingBackendMap ? (
            <div className="w-full h-full p-4 z-10 flex items-center justify-center">
              <MapViewportSkeleton
                className="w-full h-full max-h-[560px]"
                ariaLabel={isVI ? 'Đang kiểm tra dữ liệu bản đồ ngôi nhà...' : 'Checking house map...'}
              />
            </div>
          ) : activeMapMissing && !isDemoSelected ? (
            <div className="z-10 max-w-md rounded-2xl border border-amber-300 bg-white p-6 text-center shadow-xs space-y-3" role="alert">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><Navigation className="h-6 w-6" /></div>
              <h3 className="text-sm font-bold text-slate-900">{isVI ? 'Nhà chưa chọn bản đồ chính' : 'No Active Map'}</h3>
              <p className="text-xs leading-5 text-slate-600">
                {codeMessage('ACTIVE_MAP_NOT_SET')}
                {isVI ? ' Chế độ điều hướng, đi tới điểm và đặt vị trí ban đầu chỉ hoạt động trên bản đồ chính; sau khi kích hoạt cần xác định lại vị trí Robot.' : ''}
              </p>
              <a href="#map_management" className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700">
                {isVI ? 'Mở Quản lý bản đồ' : 'Open Map Management'}
              </a>
            </div>
          ) : activeMapKey === 'no_map' || !backendMap ? (
            <NoMapEmptyState
              lang={lang}
              onStartSlamScan={() => {
                showToast(
                  isVI
                    ? '🤖 Đang kết nối với Robot để bắt đầu quét bản đồ...'
                    : '🤖 Connecting to ROS2 Robot for SLAM LiDAR scan...'
                );
              }}
              onOpenImportModal={() => setIsImportModalOpen(true)}
              onLoadDemoMap={(mapKey) => {
                handleSwitchMap(mapKey === 'classroom_2' ? 'map_classroom_2' : mapKey);
              }}
            />
          ) : (
            <>
              {/* Subtle Architectural Dot Grid */}
              <div 
                className="absolute inset-0 pointer-events-none opacity-40"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.4) 1px, transparent 0)',
                  backgroundSize: '24px 24px'
                }}
              />

              {(viewingBanner || mapMismatch) && !isDemoSelected && (
                <div className="absolute left-1/2 top-16 z-30 w-[min(32rem,calc(100%-2rem))] -translate-x-1/2 rounded-xl border border-amber-300 bg-amber-50/95 px-3 py-2 text-[11px] font-semibold leading-5 text-amber-900 shadow-md pointer-events-auto"
                  role="status" onMouseDown={event => event.stopPropagation()}>
                  {viewingBanner ?? mapMismatch}
                </div>
              )}

              {/* The Canvas Component */}
              <SlamCanvas
                mapRasterUrl={mapRasterUrl}
                mapPixelBuffer={mapPixelBuffer}
                clearanceField={activeClearance}
                safeAreaUrl={safeAreaUrl}
                isVI={isVI}
                backendMap={backendMap}
                catalogItem={activeCatalog}
                backendZones={backendZones}
                backendEndpoints={backendEndpoints}
                selectedZoneId={selectedZoneId}
                onSelectBackendZone={handleSelectZone}
                selectedEndpointId={selectedEndpointId}
                onSelectBackendEndpoint={handleSelectEndpoint}
                showFurniture={showFurniture}
                showDimensions={showDimensions}
                showMetricGrid={showMetricGrid}
                showZones={effectiveShowZones}
                showZoneLabels={showZoneLabels}
                showEndpoints={effectiveShowEndpoints}
                showEndpointLabels={showEndpointLabels}
                mapDisplayMode={effectiveMapDisplayMode}
                hasCustomBlueprint={hasCustomMap2D}
                customBlueprint={isDemoSelected ? null : customBlueprintDoc}
                panOffset={panOffset}
                zoomLevel={zoomLevel}
                mapRotation={mapRotation}
                isDragging={isDragging}
                robotPose={displayedPose}
                isRobotLive={isLiveMap}
                robotPlan={livePlan}
                onRobotPoseChange={isLiveMap ? undefined : (pose) => setRobotPose({ ...pose, speed: pose.speed ?? robotPose.speed })}
                navGoal={navGoal}
                setNavGoal={setNavGoal}
                activeFloatingTool={activeFloatingTool}
                rulerPoints={rulerPoints}
                setRulerPoints={setRulerPoints}
                onToast={showToast}
                draftZonePolygon={draftZonePolygon}
                draftZoneLabel={editingZone?.name || 'Vùng mới'}
                onDraftZonePolygonChange={setDraftZonePolygon}
                draftEndpointPosition={draftEndpointPosition}
                draftEndpointLabel={backendEndpoints.find(endpoint => endpoint.endpointId === selectedEndpointId)?.name || 'Điểm mới'}
                draftEndpointYaw={draftEndpointYaw}
                onDraftEndpointPositionChange={setDraftEndpointPosition}
                onDraftEndpointYawChange={setDraftEndpointYaw}
                isReadOnly={activeViewMode === 'navigate'}
                poseTool={activeViewMode === 'navigate' && isLiveMap ? poseTool : 'none'}
                draftPose={draftPose}
                onDraftPoseChange={setDraftPose}
                activeGoalPose={activeViewMode === 'navigate' && isLiveMap ? activeGoalPose : null}
              />

              {/* Floating Top-Right Canvas Control Toolbar (Modern Glassmorphic Pill) */}
              <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-xl p-1.5 shadow-lg text-slate-700 select-none">
                {/* Shared Map Mode Switcher: Map 2D (Human) vs Map Robot (SLAM) */}
                <div className="flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
                  {hasCustomMap2D && (
                    <button
                      type="button"
                      onClick={() => handleSelectMapDisplayMode('human')}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                        effectiveMapDisplayMode === 'human'
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                      title={isVI ? 'Bản đồ 2D kiến trúc thẳng đẹp từ Chỉnh giao diện 2D' : 'Clean 2D architectural floorplan'}
                    >
                      {isVI ? 'Bản đồ 2D' : '2D Map'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSelectMapDisplayMode('slam')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                      effectiveMapDisplayMode === 'slam'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title={isVI ? 'Bản đồ quét gốc từ cảm biến của Robot' : 'Raw Robot LiDAR occupancy map'}
                  >
                    {isVI ? 'Bản đồ quét' : 'Robot Map'}
                  </button>
                </div>

                <div className="h-5 w-px bg-slate-200 mx-0.5" />

                <button
                  type="button"
                  onClick={() => setIsMapLayersOpen(open => !open)}
                  className={`h-8 w-8 rounded-lg flex items-center justify-center transition cursor-pointer ${
                    isMapLayersOpen ? 'bg-sky-100 text-sky-700' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                  title={isVI ? 'Hiển thị lớp bản đồ' : 'Map layer visibility'}
                  aria-label={isVI ? 'Hiển thị lớp bản đồ' : 'Map layer visibility'}
                  aria-expanded={isMapLayersOpen}
                >
                  <Layers className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleToggleAllLabels}
                  className={`px-2 h-8 rounded-lg flex items-center gap-1 text-xs font-bold transition cursor-pointer ${
                    anyMapLabelsVisible
                      ? 'bg-sky-50 text-sky-700 border border-sky-200/80 hover:bg-sky-100'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                  title={isVI ? 'Bật / tắt toàn bộ nhãn tên điểm & vùng (rê chuột vẫn xem được chi tiết)' : 'Toggle all endpoint & zone labels (hover always previews)'}
                  aria-label={isVI ? 'Bật hoặc tắt nhãn tên điểm và vùng' : 'Toggle endpoint and zone labels'}
                  aria-pressed={anyMapLabelsVisible}
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isVI ? 'Nhãn' : 'Labels'}</span>
                </button>

                <button
                  type="button"
                  onClick={rotateMapClockwise}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                  title={isVI ? 'Xoay bản đồ 90° theo chiều kim đồng hồ' : 'Rotate map 90° clockwise'}
                  aria-label={isVI ? 'Xoay bản đồ 90° theo chiều kim đồng hồ' : 'Rotate map 90° clockwise'}
                >
                  <RotateCw className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => fitMapToViewport()}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                  title={isVI ? 'Căn vừa bản đồ trong khung nhìn' : 'Fit map to viewport'}
                  aria-label={isVI ? 'Căn vừa bản đồ trong khung nhìn' : 'Fit map to viewport'}
                >
                  <Maximize2 className="w-4 h-4" />
                </button>

                {/* Vertical Divider */}
                <div className="h-5 w-px bg-slate-200 mx-0.5" />

                {/* 3. Zoom Out */}
                <button
                  onClick={() => setZoomLevel(prev => Math.max(0.4, prev * 0.85))}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                  title="Thu nhỏ bản đồ"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>

                {/* 4. Reset View 100% */}
                <button
                  onClick={resetView}
                  className="px-2 h-8 text-xs font-mono font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                  title="Khôi phục góc nhìn 100%"
                >
                  {Math.round(zoomLevel * 100)}%
                </button>

                {/* 5. Zoom In */}
                <button
                  onClick={() => setZoomLevel(prev => Math.min(4.0, prev * 1.15))}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                  title="Phóng to bản đồ"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>

                {/* Vertical Divider */}
                <div className="h-5 w-px bg-slate-200 mx-0.5" />

                {/* 6. Toggle Right Sidebar Button */}
                <button
                  onClick={handleToggleRightSidebar}
                  className={`h-8 w-8 rounded-lg flex items-center justify-center transition cursor-pointer ${
                    isRightSidebarCollapsed
                      ? 'text-sky-600 bg-sky-50 hover:bg-sky-100 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                  title={isRightSidebarCollapsed ? (isVI ? 'Mở bảng điều khiển bên phải' : 'Open side panel') : (isVI ? 'Thu gọn bảng điều khiển bên phải' : 'Collapse side panel')}
                >
                  {isRightSidebarCollapsed ? (
                    <PanelRightOpen className="w-4 h-4" />
                  ) : (
                    <PanelRightClose className="w-4 h-4" />
                  )}
                </button>
              </div>

              {isMapLayersOpen && (
                <div className="absolute top-[3.75rem] right-4 z-30 w-64 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-xl backdrop-blur-md pointer-events-auto">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      <Layers className="h-4 w-4 text-sky-600" />
                      {isVI ? 'Lớp hiển thị' : 'Map layers'}
                    </div>
                    <button type="button" onClick={() => setIsMapLayersOpen(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={isVI ? 'Đóng' : 'Close'}>
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <span>{isVI ? 'Khu vực' : 'Zones'} <span className="text-slate-400">{backendZones.length}</span></span>
                      <input
                        type="checkbox"
                        checked={effectiveShowZones}
                        onChange={event => {
                          if (isNav2D) {
                            setShowZonesIn2DNav(event.target.checked);
                          } else {
                            setShowZones(event.target.checked);
                          }
                        }}
                        className="h-4 w-4 accent-sky-600"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <span>{isVI ? 'Tên khu vực' : 'Zone names'}</span>
                      <input
                        type="checkbox"
                        checked={showZoneLabels}
                        onChange={event => setShowZoneLabels(event.target.checked)}
                        className="h-4 w-4 accent-sky-600"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <span>{isVI ? 'Điểm đến' : 'Waypoints'} <span className="text-slate-400">{backendEndpoints.length}</span></span>
                      <input
                        type="checkbox"
                        checked={effectiveShowEndpoints}
                        onChange={event => {
                          if (isNav2D) {
                            setShowEndpointsIn2DNav(event.target.checked);
                          } else {
                            setShowEndpoints(event.target.checked);
                          }
                        }}
                        className="h-4 w-4 accent-rose-600"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <span>{isVI ? 'Tên điểm đến' : 'Point names'}</span>
                      <input
                        type="checkbox"
                        checked={showEndpointLabels}
                        onChange={event => setShowEndpointLabels(event.target.checked)}
                        className="h-4 w-4 accent-sky-600"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <span>{isVI ? 'Vùng an toàn đặt điểm' : 'Endpoint safe area'} <span className="text-slate-400">≥ {SAFE_CLEARANCE_M} m</span></span>
                      <input type="checkbox" checked={isSafeAreaEnabled} onChange={event => handleToggleSafeArea(event.target.checked)} className="h-4 w-4 accent-emerald-600" />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <span>{isVI ? 'Lưới đo khoảng cách (m)' : 'Metric grid'}</span>
                      <input type="checkbox" checked={showMetricGrid} onChange={event => setShowMetricGrid(event.target.checked)} className="h-4 w-4 accent-emerald-600" />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <span>{isVI ? 'Thanh thông tin Robot' : 'Robot status bar'}</span>
                      <input type="checkbox" checked={showCoordinateHud} onChange={event => setShowCoordinateHud(event.target.checked)} className="h-4 w-4 accent-emerald-600" />
                    </label>
                  </div>
                </div>
              )}

              {/* Bottom Floating Telemetry & Metric Coordinate HUD (Light Glass Badge) */}
              {showCoordinateHud && <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2 pointer-events-none">
                <div className="bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-xl px-3.5 py-2 flex items-center gap-3 text-xs font-mono shadow-md text-slate-700">
                  <div className="flex items-center gap-1.5 text-sky-700">
                    <Bot className="w-3.5 h-3.5" />
                    <span className="font-bold">{isVI ? 'Vị trí Robot:' : 'Robot Position:'}</span>
                    <span className="font-semibold">
                      {displayedPose
                        ? `[${displayedPose.x.toFixed(2)}m, ${displayedPose.y.toFixed(2)}m, ${(displayedPose.heading * 57.3).toFixed(1)}°]`
                        : '—'}
                    </span>
                  </div>
                  {isLiveMap && (
                    <>
                      <span className="text-slate-300">|</span>
                      <span className={`text-[11px] font-bold ${isLiveRobotHealthy ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {liveRobotLabel}
                      </span>
                      {planRemainingM !== null && (
                        <>
                          <span className="text-slate-300">|</span>
                          <span className="text-[11px] font-bold text-sky-700">
                            {isVI ? `Đang đi · còn ~${planRemainingM.toFixed(1)} m` : `Navigating · ~${planRemainingM.toFixed(1)} m left`}
                          </span>
                        </>
                      )}
                    </>
                  )}
                  <span className="text-slate-300">|</span>
                  <div className="text-slate-500 text-[11px]">
                    <span>Gốc: </span>
                    <span className="text-slate-800 font-bold">[{(backendMap ? Number(backendMap.originX) : activeCatalog.originX).toFixed(2)}, {(backendMap ? Number(backendMap.originY) : activeCatalog.originY).toFixed(2)}]</span>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div className="text-emerald-700 text-[11px] font-bold">
                    {((backendMap ? Number(backendMap.resolution) : activeCatalog.resolution) * 100).toFixed(0)} {isVI ? 'cm/ô' : 'cm/cell'}
                  </div>
                </div>
              </div>}
            </>
          )}
        </div>

        {/* Right Sidebar: Clean & Realistic Robot Configuration (Only visible when map exists) */}
        {!isNoMap && (
          <div className={`transition-all duration-300 ease-in-out shrink-0 ${
            isRightSidebarCollapsed ? 'w-0 overflow-hidden' : 'w-80 min-w-[320px] max-w-[320px]'
          }`}>
            {/* map={showsActiveMap ? backendMap : null} */}
            <RealisticMappingSidebar
              isCollapsed={isRightSidebarCollapsed}
              onToggleCollapse={handleToggleRightSidebar}
              backendMap={backendMap}
              mapGeometry={mapGeometry}
              mapPixelBuffer={mapPixelBuffer}
              clearanceField={clearanceField}
              isSafeAreaEnabled={isSafeAreaEnabled}
              onToggleSafeArea={handleToggleSafeArea}
              catalogItem={activeCatalog}
              houseName={effectiveHouse?.house.houseName || 'House A'}
              onSwitchMap={handleSwitchMap}
              isDemoSelected={isDemoSelected}
              backendZones={backendZones}
              backendEndpoints={backendEndpoints}
              selectedZoneId={selectedZoneId}
              onSelectZone={handleSelectZone}
              selectedEndpointId={selectedEndpointId}
              onSelectEndpoint={(endpointId) => {
                if (endpointId !== null) handleSelectEndpoint(endpointId);
                else {
                  selectedEndpointIdRef.current = null;
                  setSelectedEndpointId(null);
                  setDraftEndpointPosition(null);
                }
              }}
              onCreateZone={handleCreateZone}
              onUpdateZone={handleUpdateZone}
              editingZone={editingZone}
              draftZonePolygon={draftZonePolygon}
              onStartZoneDraft={handleStartZoneDraft}
              onCancelZoneDraft={() => {
                setDraftZonePolygon(null);
                setEditingZoneId(null);
                setSelectedZoneId(null);
              }}
              onDeleteZone={handleDeleteZone}
              onCreateEndpoint={handleCreateEndpoint}
              onUpdateEndpoint={handleUpdateEndpoint}
              draftEndpointPosition={draftEndpointPosition}
              draftEndpointYaw={draftEndpointYaw}
              onStartEndpointDraft={handleStartEndpointDraft}
              onCancelEndpointDraft={() => { setDraftEndpointPosition(null); setDraftEndpointYaw(0); }}
              onDraftEndpointPositionChange={setDraftEndpointPosition}
              onDraftEndpointYawChange={setDraftEndpointYaw}
              onDeleteEndpoint={handleDeleteEndpoint}
              onExportConfiguration={handleExportConfiguration}
              showFurniture={showFurniture}
              setShowFurniture={setShowFurniture}
              showDimensions={showDimensions}
              setShowDimensions={setShowDimensions}
              showMetricGrid={showMetricGrid}
              setShowMetricGrid={setShowMetricGrid}
              showZones={showZones}
              setShowZones={setShowZones}
              showZoneLabels={showZoneLabels}
              setShowZoneLabels={setShowZoneLabels}
              showEndpoints={showEndpoints}
              setShowEndpoints={setShowEndpoints}
              showEndpointLabels={showEndpointLabels}
              setShowEndpointLabels={setShowEndpointLabels}
              showCoordinateHud={showCoordinateHud}
              setShowCoordinateHud={setShowCoordinateHud}
              navigationOps={activeViewMode === 'navigate' && effectiveHouse ? {
                isVI,
                houseId: effectiveHouse.house.houseId,
                robot: isLiveMap ? liveRobot.status : null,
                map: showsActiveMap ? backendMap : null,
                mapBlockReason: isDemoSelected ? (isVI ? 'Bản đồ mẫu không hỗ trợ điều khiển robot thực tế.' : 'Demo map does not support real robot control.') : mapMismatch,
                role: effectiveHouse.membership?.role ?? null,
                tool: poseTool,
                onToolChange: setPoseTool,
                draftPose,
                onDraftPoseChange: setDraftPose,
                onActiveGoalChange: setActiveGoalPose,
                clearanceField: showsActiveMap ? activeClearance : null,
              } : undefined}
              onToast={showToast}
              isSaving={isSaving}
              activeViewMode={activeViewMode}
              onViewModeChange={setActiveViewMode}
              robotPose={displayedPose}
              navGoal={navGoal}
              onSetNavGoal={setNavGoal}
              onActivateTargetTool={() => {
                setActiveFloatingTool('target');
                showToast(isVI ? '🎯 Nhấn vào một vị trí trên bản đồ để đưa robot tới đó' : '🎯 Click map to set target goal');
              }}
              telemetry={telemetry}
              isOwner={isHouseOwner}
              onMapUpdated={handleMapUpdated}
              onMapDeleted={handleMapDeleted}
              deleteBlockedReason={(() => {
                const item = houseMaps.maps.find(entry => entry.mapId === backendMap?.mapId);
                return item ? deleteBlock(item, isHouseOwner, houseMaps.activation) : null;
              })()}
            />
          </div>
        )}
      </div>

      {/* Import Map Modal */}
      <ImportMapModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        lang={lang}
        houseId={effectiveHouseId}
        houseName={effectiveHouse?.house.houseName || 'Ngôi nhà'}
        onImportSuccess={(newMap) => {
          setDraftZonePolygon(null);
          setDraftEndpointPosition(null);
          setEditingZoneId(null);
          setSelectedZoneId(null);
          showToast(isVI ? '🎉 Đã thêm bản đồ mới vào nhà. Bản đồ chính hiện tại vẫn giữ nguyên.' : '🎉 Map added. The Active Map did not change.');
          localStorage.removeItem('hsmibot_user_selected_demo');
          setIsDemoSelected(false);
          if (newMap?.mapId) selectHouseMap(newMap.mapId);
          void houseMaps.refresh();
        }}
      />

      {/* Toast Alert: Fixed on top of all modals, sidebars and map */}
      {toastMsg && (
        <div
          className={`fixed bottom-6 right-6 z-[200] max-w-sm px-4 py-3 rounded-2xl shadow-2xl border flex items-center gap-3 text-xs font-bold transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 pointer-events-auto ${
            toastMsg.startsWith('❌') || toastMsg.toLowerCase().includes('thất bại') || toastMsg.toLowerCase().includes('failed') || toastMsg.toLowerCase().includes('lỗi')
              ? 'bg-rose-50 text-rose-800 border-rose-200 ring-1 ring-rose-300'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200 ring-1 ring-emerald-300'
          }`}
        >
          <span className="flex-1 leading-snug">{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-slate-400 hover:text-slate-700 cursor-pointer p-0.5 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export { SlamStudioView as MappingPageView };
