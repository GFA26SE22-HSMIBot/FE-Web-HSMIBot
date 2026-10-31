import { ConfigurationSyncPanel } from '../components/ConfigurationSyncPanel';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { 
  Layers, 
  Ruler, 
  Crosshair, 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  RotateCw, 
  Download, 
  Home, 
  ChevronDown, 
  ChevronRight, 
  Bot, 
  MapPin, 
  CheckCircle2, 
  X, 
  Compass, 
  UploadCloud,
  Navigation,
  Bell,
  Globe2,
  PanelRightClose,
  PanelRightOpen
} from 'lucide-react';
import { Language, RobotTelemetry } from '../../../types';
import { HouseDetail } from '../../../services/houseApi';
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
import { SlamCanvas } from '../components/SlamCanvas';
import { RealisticMappingSidebar } from '../components/RealisticMappingSidebar';
import { MAPS_CATALOG, MapCatalogItem, DEFAULT_MAP_KEY } from '../data/mapsCatalog';
import { NoMapEmptyState } from '../components/NoMapEmptyState';
import { ImportMapModal } from '../components/ImportMapModal';
import { useLiveRobotStatus } from '../hooks/useLiveRobotStatus';
import { formatBatteryPercent } from '../../patrol/simulationWorkspace';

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

  // Track whether user intentionally switched to Demo Map
  const [isDemoSelected, setIsDemoSelected] = useState<boolean>(() => {
    return localStorage.getItem('hsmibot_user_selected_demo') === 'true';
  });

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

  // Live Backend Mapping Data State (null until loaded from backend)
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
    return null;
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
    return isDemo && saved && MAPS_CATALOG[saved] ? MAPS_CATALOG[saved].rasterUrl : null;
  });
  const [backendZones, setBackendZones] = useState<ZoneView[]>(() => {
    const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
    const saved = localStorage.getItem('hsmibot_active_map_key');
    return isDemo && saved && MAPS_CATALOG[saved] ? MAPS_CATALOG[saved].defaultZones : [];
  });
  const [draftZonePolygon, setDraftZonePolygon] = useState<{ x: number; y: number }[] | null>(null);
  const [draftEndpointPosition, setDraftEndpointPosition] = useState<{ x: number; y: number } | null>(null);
  const [backendEndpoints, setBackendEndpoints] = useState<EndpointView[]>(() => {
    const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
    const saved = localStorage.getItem('hsmibot_active_map_key');
    return isDemo && saved && MAPS_CATALOG[saved] ? MAPS_CATALOG[saved].defaultEndpoints : [];
  });
  const [isLoadingBackendMap, setIsLoadingBackendMap] = useState<boolean>(() => {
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

  // Layer Visibility
  const [showFurniture, setShowFurniture] = useState<boolean>(true);
  const [showDimensions, setShowDimensions] = useState<boolean>(true);
  const [showMetricGrid, setShowMetricGrid] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(true);
  const [showEndpoints, setShowEndpoints] = useState<boolean>(true);
  const [showCoordinateHud, setShowCoordinateHud] = useState<boolean>(true);
  const [isMapLayersOpen, setIsMapLayersOpen] = useState<boolean>(false);

  // Toast Notification
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const showToast = useCallback((msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMsg(msg);
    toastTimeoutRef.current = setTimeout(() => setToastMsg(null), 3500);
  }, []);

  // Pan & Zoom Viewport
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoomLevel, setZoomLevel] = useState<number>(0.9);
  const [mapRotation, setMapRotation] = useState<number>(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Floating Tools & Robot State
  const [activeFloatingTool, setActiveFloatingTool] = useState<'none' | 'ruler' | 'target'>('none');
  const [rulerPoints, setRulerPoints] = useState<{ x: number; y: number }[]>([]);
  const [navGoal, setNavGoal] = useState<{ x: number; y: number; heading: number } | null>(null);
  const [robotPose, setRobotPose] = useState<{ x: number; y: number; heading: number; speed: number }>(
    activeCatalog.defaultRobotPose
  );

  // On the House map the marker is the robot's real pose from telemetry (null until localized).
  const isLiveMap = !isDemoSelected && !!backendMap && activeMapKey !== 'no_map';
  const liveRobot = useLiveRobotStatus(effectiveHouse?.house.houseId ?? null, isLiveMap);
  const livePose = liveRobot.status?.pose;
  const displayedPose = isLiveMap
    ? (livePose ? { x: livePose.x, y: livePose.y, heading: livePose.yaw, speed: 0 } : null)
    : robotPose;
  const liveRobotLabel = (() => {
    const status = liveRobot.status;
    if (liveRobot.error) return isVI ? 'Lỗi tải trạng thái robot' : 'Robot status unavailable';
    if (!status) return isVI ? 'Nhà chưa có robot' : 'No robot in this house';
    if (!status.online) return isVI ? 'Robot offline' : 'Robot offline';
    if (!status.pose) return isVI ? 'Robot chưa định vị' : 'Robot not localized';
    return `LIVE${status.batteryVoltage != null ? ` · ${Number(status.batteryVoltage).toFixed(2)}V` : ''}`;
  })();
  const isLiveRobotHealthy = !!liveRobot.status?.online && !!livePose && !liveRobot.error;
  const livePlan = isLiveMap ? liveRobot.status?.plan?.points ?? null : null;
  const planRemainingM = livePlan && livePlan.length >= 2
    ? livePlan.slice(1).reduce((sum, point, i) => sum + Math.hypot(point.x - livePlan[i].x, point.y - livePlan[i].y), 0)
    : null;

  useEffect(() => {
    setActiveFloatingTool('none');
    setRulerPoints([]);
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
    await loadBackendMappingData(effectiveHouseId);
  }, [backendMap, isVI, effectiveHouseId, showToast]);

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
      showToast(isVI ? '👀 Chế độ xem: Chưa có bản đồ (Empty State)' : '👀 Viewing Empty Map State');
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
    showToast(isVI ? `Đã cập nhật bản đồ “${updatedMap.mapName}”.` : `Updated map “${updatedMap.mapName}”.`);
  };

  const handleMapDeleted = () => {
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

  // Load Backend Data
  const loadBackendMappingData = useCallback(async (hId: number) => {
    setIsLoadingBackendMap(true);
    try {
      const mapData = await mappingApi.getMap(hId).catch((err) => {
        console.warn('getMap failed:', err);
        return null;
      });

      if (mapData) {
        setBackendMap(mapData);
        try {
          sessionStorage.setItem(`hsmibot_house_${hId}_has_map`, 'true');
          sessionStorage.setItem(`hsmibot_house_${hId}_map_data`, JSON.stringify(mapData));
        } catch {}

        const targetMapId = mapData.mapId;
        const [imgBlobUrl, zonesData, epsData] = await Promise.all([
          mappingApi.getMapImageBlobUrl(targetMapId).catch(() => null),
          mappingApi.listZones(targetMapId).catch((err) => {
            console.warn('listZones failed:', err);
            return [];
          }),
          mappingApi.listEndpoints(targetMapId).catch((err) => {
            console.warn('listEndpoints failed:', err);
            return [];
          })
        ]);

        if (imgBlobUrl) {
          setMapRasterUrl(imgBlobUrl);
        }
        // Isolated to this specific map only! Empty if no zones/endpoints in DB.
        setBackendZones(zonesData || []);
        setBackendEndpoints(epsData || []);

        const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
        if (!isDemo && mapData.status === 'READY') {
          setIsDemoSelected(false);
          setActiveMapKey(mapData.robotMapKey || 'map_classroom_2');
        }
      } else {
        // Ngôi nhà này chưa có bản đồ trong Backend -> Hiển thị Empty State
        try {
          sessionStorage.setItem(`hsmibot_house_${hId}_has_map`, 'false');
          sessionStorage.removeItem(`hsmibot_house_${hId}_map_data`);
        } catch {}
        const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
        if (!isDemo) {
          setBackendMap(null);
          setActiveMapKey('no_map');
          setBackendZones([]);
          setBackendEndpoints([]);
        }
      }
    } catch (err) {
      console.error('Failed to load backend mapping data:', err);
    } finally {
      setIsLoadingBackendMap(false);
    }
  }, []);

  useEffect(() => {
    if (effectiveHouseId) {
      localStorage.removeItem('hsmibot_user_selected_demo');
      loadBackendMappingData(effectiveHouseId);
    }
  }, [effectiveHouseId, loadBackendMappingData]);

  // CRUD Handlers connected to Backend or Demo Simulation
  const handleCreateZone = async (req: ZoneCreateRequest) => {
    if (isDemoSelected || !backendMap) {
      // Demo map mode: create in local state
      const newZone: ZoneView = {
        zoneId: Date.now(),
        zoneKey: req.zoneKey,
        name: req.name,
        zoneType: req.zoneType,
        frameId: req.frameId || 'map',
        wallFollowingEnabled: req.wallFollowingEnabled ?? false,
        polygon: req.polygon
      };
      setBackendZones(prev => [...prev, newZone]);
      showToast(isVI ? `✨ Đã thêm vùng "${req.name}" vào bản đồ mẫu!` : `✨ Added zone "${req.name}" to sample map!`);
      return;
    }

    setIsSaving(true);
    try {
      const created = await mappingApi.createZone(backendMap.mapId, req);
      const updatedZones = await mappingApi.listZones(backendMap.mapId);
      setBackendZones(updatedZones);
      showToast(isVI ? `✨ Đã lưu vùng "${created.name}" vào Backend!` : `✨ Saved zone "${created.name}" to Backend!`);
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
    if (editingZoneId !== null) {
      setEditingZoneId(null);
      setDraftZonePolygon(null);
    }
    setActiveViewMode('configure');
  };

  const handleUpdateEndpoint = async (endpointId: number, req: EndpointUpdateRequest) => {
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
      const updatedEndpoints = await mappingApi.listEndpoints(backendMap.mapId);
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
      const updatedZones = await mappingApi.listZones(backendMap.mapId);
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
      // Re-fetch from DB to guarantee sync
      const updatedZones = await mappingApi.listZones(backendMap.mapId);
      setBackendZones(updatedZones);
      showToast(isVI ? `🗑️ Đã xóa vùng thành công khỏi Backend!` : `🗑️ Deleted zone from Backend!`);
    } catch (err: any) {
      console.error('handleDeleteZone failed:', err);
      showToast(`❌ Lỗi xóa vùng: ${err.message || 'Không thể xóa vùng khỏi Backend'}`);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateEndpoint = async (req: EndpointCreateRequest) => {
    if (isDemoSelected || !backendMap) {
      // Demo map mode: create in local state
      const newEp: EndpointView = {
        endpointId: Date.now(),
        endpointKey: req.endpointKey,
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
      const updatedEps = await mappingApi.listEndpoints(backendMap.mapId);
      setBackendEndpoints(updatedEps);
      showToast(isVI ? `📍 Đã lưu điểm "${created.name}" vào Backend!` : `📍 Saved point "${created.name}" to Backend!`);
    } catch (err: any) {
      console.error('handleCreateEndpoint failed:', err);
      showToast(`❌ Lỗi tạo điểm: ${err.message || 'Không thể tạo điểm'}`);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEndpointDraft = () => {
    const originX = backendMap ? Number(backendMap.originX) : activeCatalog.originX;
    const originY = backendMap ? Number(backendMap.originY) : activeCatalog.originY;
    const resolution = backendMap ? Number(backendMap.resolution) : activeCatalog.resolution;
    const widthM = (backendMap ? backendMap.width : activeCatalog.width) * resolution;
    const heightM = (backendMap ? backendMap.height : activeCatalog.height) * resolution;
    setDraftEndpointPosition({ x: originX + widthM / 2, y: originY + heightM / 2 });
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
      const updatedEps = await mappingApi.listEndpoints(backendMap.mapId);
      setBackendEndpoints(updatedEps);
      showToast(isVI ? `🗑️ Đã xóa điểm thành công khỏi Backend!` : `🗑️ Deleted point from Backend!`);
    } catch (err: any) {
      console.error('handleDeleteEndpoint failed:', err);
      showToast(`❌ Lỗi xóa điểm: ${err.message || 'Không thể xóa điểm khỏi Backend'}`);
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
      showToast(`Lỗi: ${err.message || 'Không thể export'}`);
    }
  };

  // Mouse Wheel Zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
    setZoomLevel(prev => Math.min(Math.max(0.4, prev * zoomFactor), 4.0));
  };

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
    fitMapToViewport(nextRotation);
  };

  const hasMap = Boolean(backendMap && (backendMap.status === 'READY' || backendMap.mapId)) || (activeMapKey !== 'no_map' && Boolean(MAPS_CATALOG[activeMapKey]));
  const isNoMap = !hasMap;

  return (
    <div className="flex flex-col h-full w-full bg-[#F8FAFC] text-slate-800 select-none overflow-hidden relative font-sans">
      <header className="h-16 min-h-[64px] max-h-[64px] bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0 z-40 sticky top-0 select-none">
        {/* Left: Compact Breadcrumbs & Selectors */}
        <div className="flex items-center gap-2">
          {/* House Selector */}
          {houses.length > 0 && (
            <div className="relative">
              <button
                onClick={() => {
                  setIsHouseDropdownOpen(!isHouseDropdownOpen);
                  setIsMapDropdownOpen(false);
                }}
                className="h-8.5 px-3 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                title="Chọn ngôi nhà"
              >
                <Home className="w-3.5 h-3.5 text-slate-500" />
                <span className="truncate max-w-[120px]">{effectiveHouse?.house.houseName || 'House A'}</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {isHouseDropdownOpen && (
                <div className="absolute left-0 mt-1.5 w-52 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-50 animate-in fade-in duration-150">
                  <div className="px-3 py-1 text-[10px] uppercase font-bold text-slate-400 font-mono border-b border-slate-100 mb-1">
                    Chọn Ngôi Nhà
                  </div>
                  {houses.map(h => (
                    <button
                      key={h.house.houseId}
                      onClick={() => {
                        if (onSelectHouse) onSelectHouse(h);
                        setIsHouseDropdownOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 transition cursor-pointer ${
                        effectiveHouseId === h.house.houseId ? 'text-sky-600 font-bold bg-sky-50/50' : 'text-slate-700'
                      }`}
                    >
                      <span className="truncate">{h.house.houseName}</span>
                      {effectiveHouseId === h.house.houseId && <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />

          {/* Map Selector */}
          <div className="relative">
            <button
              onClick={() => {
                setIsMapDropdownOpen(!isMapDropdownOpen);
                setIsHouseDropdownOpen(false);
              }}
              className={`h-8.5 px-3 border rounded-lg text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                activeMapKey === 'no_map'
                  ? 'bg-amber-50/90 hover:bg-amber-100/90 text-amber-900 border-amber-300'
                  : !isDemoSelected && backendMap
                  ? 'bg-emerald-50/70 hover:bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-sky-50/70 hover:bg-sky-50 text-sky-900 border-sky-200'
              }`}
              title="Đổi bản đồ robot trong ngôi nhà"
            >
              <div className={`w-2 h-2 rounded-full ${
                activeMapKey === 'no_map' 
                  ? 'bg-amber-500' 
                  : !isDemoSelected && backendMap 
                  ? 'bg-emerald-500 animate-pulse' 
                  : 'bg-sky-500'
              } shrink-0`} />
              <span className="truncate max-w-[200px] font-bold text-slate-800">
                {currentMapDisplayName}
              </span>
              {activeMapKey === 'no_map' && (
                <span className="px-1.5 py-0.5 rounded bg-amber-200/70 text-amber-900 text-[10px] font-bold">
                  EMPTY
                </span>
              )}
              {!isDemoSelected && backendMap && activeMapKey !== 'no_map' && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold font-mono">
                  LIVE
                </span>
              )}
              {isDemoSelected && activeMapKey !== 'no_map' && (
                <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold font-mono">
                  MẪU
                </span>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-0.5" />
            </button>

            {isMapDropdownOpen && (
              <div className="absolute left-0 mt-1.5 w-84 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 animate-in fade-in duration-150">
                {/* 1. Bản Đồ Của Ngôi Nhà (Đã tải lên / Backend) */}
                {backendMap && backendMap.mapId ? (
                  <div>
                    <div className="px-3 py-1 text-[10px] uppercase font-bold text-slate-400 font-mono border-b border-slate-100 mb-1 flex items-center justify-between">
                      <span>{isVI ? 'Bản Đồ Của Ngôi Nhà' : 'House Map'}</span>
                      <span className="text-emerald-700 font-bold text-[9px] px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200">
                        {isVI ? 'Đã lưu trên máy chủ' : 'Server Live'}
                      </span>
                    </div>

                    <button
                      onClick={handleSelectBackendMap}
                      className={`w-full px-3 py-2.5 text-left text-xs flex items-center justify-between hover:bg-emerald-50/50 transition cursor-pointer ${
                        !isDemoSelected && activeMapKey !== 'no_map'
                          ? 'text-emerald-800 font-bold bg-emerald-50/70 border-l-4 border-l-emerald-500'
                          : 'text-slate-700'
                      }`}
                    >
                      <div className="truncate pr-2">
                        <div className="font-extrabold truncate text-slate-900 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{backendMap.mapName}</span>
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700 font-mono">
                            LIVE
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono mt-0.5 pl-5">
                          {(backendMap.width * backendMap.resolution).toFixed(1)}m × {(backendMap.height * backendMap.resolution).toFixed(1)}m • {backendMap.robotMapKey}
                        </div>
                      </div>
                      {!isDemoSelected && activeMapKey !== 'no_map' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="px-3 py-2 text-xs text-slate-500 italic border-b border-slate-100">
                    {isVI ? 'Ngôi nhà này chưa có bản đồ riêng.' : 'This house has no custom map yet.'}
                  </div>
                )}

                {/* 2. Bản Đồ Mẫu (Demo) - Chỉ có 1 bản đồ mẫu duy nhất là Phòng Học Classroom 2 */}
                <div className="my-1 border-t border-slate-100" />
                <div className="px-3 py-1 text-[10px] uppercase font-bold text-slate-400 font-mono border-b border-slate-100 mb-1 flex items-center justify-between">
                  <span>{isVI ? 'Bản Đồ Mẫu' : 'Sample Map'}</span>
                  <span className="text-sky-600 font-normal">1 bản đồ mẫu</span>
                </div>

                {Object.values(MAPS_CATALOG).map(cat => (
                  <button
                    key={cat.key}
                    onClick={() => handleSwitchMap(cat.key)}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 transition cursor-pointer ${
                      isDemoSelected && activeMapKey === cat.key ? 'text-sky-700 font-bold bg-sky-50/60' : 'text-slate-700'
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="font-bold truncate text-slate-900">{cat.name} (Mẫu)</div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                        {cat.dimensionsText} • {cat.walkableAreaM2} m² • {cat.robotMapKey}
                      </div>
                    </div>
                    {isDemoSelected && activeMapKey === cat.key && <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />}
                  </button>
                ))}

                {/* 3. Empty State Testing Option */}
                <div className="my-1 border-t border-slate-100" />
                <button
                  onClick={() => handleSwitchMap('no_map')}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-amber-50/60 transition cursor-pointer ${
                    activeMapKey === 'no_map' ? 'text-amber-800 font-bold bg-amber-50' : 'text-slate-600'
                  }`}
                >
                  <div className="truncate pr-2">
                    <div className="font-semibold truncate flex items-center gap-1.5 text-amber-800">
                      <Compass className="w-3.5 h-3.5 text-amber-600" />
                      <span>{isVI ? '🚫 [Thử nghiệm] Chưa có bản đồ (Empty State)' : '🚫 [Test] No Map Empty State'}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 pl-5">
                      {isVI ? 'Mô phỏng nhà mới tạo: Hiện nút Quét SLAM & Tải file' : 'Simulate empty house: SLAM scan & Upload buttons'}
                    </div>
                  </div>
                  {activeMapKey === 'no_map' && <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Center: Map configuration context */}
        {!isNoMap && activeViewMode === 'configure' && (
          <div className="flex items-center gap-2">
            {activeViewMode === 'configure' && (
              <div className="hidden md:flex items-center gap-1.5 px-3 py-1 bg-sky-50 border border-sky-200/70 rounded-xl text-sky-800 text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse" />
                <span>{isVI ? 'Cấu hình phân vùng & điểm đến' : 'Zoning & Endpoints Studio'}</span>
              </div>
            )}

          </div>
        )}

        {/* Right: Mode-Specific Actions + System Controls */}
        <div className="flex items-center gap-2">
          {/* In Navigation mode: Robot Telemetry Pill */}
          {activeViewMode === 'navigate' && !isNoMap && (
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-slate-50 rounded-lg text-xs font-medium text-slate-700 border border-slate-200 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-semibold text-slate-800">
                {telemetry?.ros2Connected ? (isVI ? 'ROS2 Sẵn sàng' : 'ROS2 Ready') : (isVI ? 'ROS2 Kết nối' : 'ROS2 Link')}
              </span>
              <span className="text-slate-300">|</span>
              <span className="font-mono text-emerald-700 font-bold">🔋 {isLiveMap ? formatBatteryPercent(liveRobot.status?.batteryLevel) : (telemetry?.battery != null ? `${Math.round(telemetry.battery)}%` : '—')}</span>
            </div>
          )}

          {/* In Configure mode: Import & Export Buttons */}
          {activeViewMode === 'configure' && (
            <>
              <button
                onClick={() => setIsImportModalOpen(true)}
                className={`h-8.5 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-2xs cursor-pointer ${
                  isNoMap
                    ? 'bg-blue-600 hover:bg-blue-700 text-white border border-blue-600'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
                }`}
                title="Tải lên bản đồ từ máy tính (.yaml & .pgm)"
              >
                <UploadCloud className={`w-3.5 h-3.5 ${isNoMap ? 'text-white' : 'text-indigo-600'}`} />
                <span>{isVI ? 'Nhập Bản Đồ' : 'Import'}</span>
              </button>

              {!isNoMap && (
                <button
                  onClick={handleExportConfiguration}
                  className="h-8.5 px-3 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                  title="Xuất gói cấu hình robot (YAML/ZIP)"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isVI ? 'Xuất Cấu Hình' : 'Export'}</span>
                </button>
              )}
            </>
          )}

          {/* Language Switcher */}
          {onLanguageChange && (
            <div className="hidden sm:inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              <button
                onClick={() => onLanguageChange('vi')}
                className={`px-1.5 py-1 text-[11px] font-bold rounded-md transition ${lang === 'vi' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500'}`}
              >
                🇻🇳 VI
              </button>
              <button
                onClick={() => onLanguageChange('en')}
                className={`px-1.5 py-1 text-[11px] font-bold rounded-md transition ${lang === 'en' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500'}`}
              >
                🇺🇸 EN
              </button>
            </div>
          )}

          {/* Notifications Button */}
          {onOpenNotifications && (
            <button
              onClick={onOpenNotifications}
              className="relative h-8.5 w-8.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 transition cursor-pointer"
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
      {isLiveMap && effectiveHouse && liveRobot.status && (
        <ConfigurationSyncPanel
          houseId={effectiveHouse.house.houseId} robotId={liveRobot.status.robotId} owner={isHouseOwner}
          revision={JSON.stringify([backendMap, backendZones, backendEndpoints])} />
      )}


      {/* =========================================================================
          2. MAIN BODY (CANVAS VIEWPORT + RIGHT SIDEBAR)
          ========================================================================= */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Toast Alert */}
        {toastMsg && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-white border border-sky-500 text-slate-900 text-xs font-bold px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-150">
            <span>{toastMsg}</span>
            <button onClick={() => setToastMsg(null)} className="text-slate-400 hover:text-slate-700">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Canvas Interactive Viewport (Light Canvas Background) */}
        <div
          ref={viewportRef}
          className="flex-1 h-full overflow-hidden relative flex items-center justify-center bg-[#F1F5F9]"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          {isLoadingBackendMap ? (
            <div className="flex flex-col items-center justify-center space-y-3 z-10 text-slate-500 animate-in fade-in duration-150">
              <div className="w-9 h-9 border-3 border-sky-600 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs font-semibold text-slate-600">
                {isVI ? 'Đang kiểm tra dữ liệu bản đồ ngôi nhà...' : 'Checking house map...'}
              </span>
            </div>
          ) : activeMapKey === 'no_map' || !backendMap ? (
            <NoMapEmptyState
              lang={lang}
              onStartSlamScan={() => {
                showToast(
                  isVI
                    ? '🤖 Đang kết nối ROS2 Robot để bắt đầu phiên quét SLAM LiDAR...'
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

              {/* The Canvas Component */}
              <SlamCanvas
                mapRasterUrl={mapRasterUrl}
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
                showZones={showZones}
                showEndpoints={showEndpoints}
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
                onDraftEndpointPositionChange={setDraftEndpointPosition}
                isReadOnly={activeViewMode === 'navigate'}
              />

              {/* Floating Top-Right Canvas Control Toolbar (Modern Glassmorphic Pill) */}
              <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-xl p-1.5 shadow-lg text-slate-700 select-none">
                {/* 1. Target Nav Goal tool (Only in Navigation mode) */}
                {activeViewMode === 'navigate' && (
                  <button
                    onClick={() => {
                      const next = activeFloatingTool === 'target' ? 'none' : 'target';
                      setActiveFloatingTool(next);
                      if (next === 'target') showToast(isVI ? '🎯 Chế độ điều hướng: Click vị trí trên bản đồ để đặt mục tiêu' : '🎯 Navigation mode: Click map to set destination');
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      activeFloatingTool === 'target'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                    title="Đặt mục tiêu 2D Nav Goal cho robot"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{isVI ? 'Mục Tiêu' : 'Nav Goal'}</span>
                  </button>
                )}

                {activeViewMode === 'navigate' && (
                  <button
                    type="button"
                    onClick={() => setActiveViewMode('configure')}
                    className="h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 text-sky-700 hover:bg-sky-50 transition cursor-pointer"
                    title={isVI ? 'Mở cấu hình zone và endpoint' : 'Open zone and endpoint configuration'}
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{isVI ? 'Cấu hình' : 'Configure'}</span>
                  </button>
                )}

                {/* Measurement controls are kept in map configuration only. */}
                {activeViewMode === 'configure' && <button
                  onClick={() => {
                    const next = activeFloatingTool === 'ruler' ? 'none' : 'ruler';
                    setActiveFloatingTool(next);
                    if (next === 'ruler') showToast(isVI ? '📏 Chế độ thước đo: Click 2 điểm trên bản đồ để đo khoảng cách' : '📏 Ruler: Click 2 points to measure');
                  }}
                  className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    activeFloatingTool === 'ruler'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                  title="Thước đo khoảng cách (mét)"
                >
                  <Ruler className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isVI ? 'Thước Đo' : 'Ruler'}</span>
                </button>}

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
                      <span>Khu vực (Zones) <span className="text-slate-400">{backendZones.length}</span></span>
                      <input type="checkbox" checked={showZones} onChange={event => setShowZones(event.target.checked)} className="h-4 w-4 accent-sky-600" />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <span>Điểm đến (Endpoints) <span className="text-slate-400">{backendEndpoints.length}</span></span>
                      <input type="checkbox" checked={showEndpoints} onChange={event => setShowEndpoints(event.target.checked)} className="h-4 w-4 accent-rose-600" />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <span>Lưới & trục X/Y</span>
                      <input type="checkbox" checked={showMetricGrid} onChange={event => setShowMetricGrid(event.target.checked)} className="h-4 w-4 accent-emerald-600" />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <span>Thanh tọa độ X/Y</span>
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
                    <span className="font-bold">Robot Pose:</span>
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
                    <span className="text-slate-800 font-bold">[{activeCatalog.originX.toFixed(2)}, {activeCatalog.originY.toFixed(2)}]</span>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div className="text-emerald-700 text-[11px] font-bold">
                    {activeCatalog.resolution * 100}cm/pixel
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
            <RealisticMappingSidebar
              isCollapsed={isRightSidebarCollapsed}
              onToggleCollapse={handleToggleRightSidebar}
              backendMap={backendMap}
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
              onStartEndpointDraft={handleStartEndpointDraft}
              onCancelEndpointDraft={() => setDraftEndpointPosition(null)}
              onDraftEndpointPositionChange={setDraftEndpointPosition}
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
              showEndpoints={showEndpoints}
              setShowEndpoints={setShowEndpoints}
              onToast={showToast}
              isSaving={isSaving}
              activeViewMode={activeViewMode}
              onViewModeChange={setActiveViewMode}
              robotPose={displayedPose}
              navGoal={navGoal}
              onSetNavGoal={setNavGoal}
              onActivateTargetTool={() => {
                setActiveFloatingTool('target');
                showToast(isVI ? '🎯 Chế độ điều hướng: Click vị trí trên bản đồ để đặt mục tiêu' : '🎯 Click map to set target goal');
              }}
              telemetry={telemetry}
              isOwner={isHouseOwner}
              onMapUpdated={handleMapUpdated}
              onMapDeleted={handleMapDeleted}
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
          showToast(isVI ? '🎉 Bản đồ đã được nhập thành công!' : '🎉 Map imported successfully!');
          localStorage.removeItem('hsmibot_user_selected_demo');
          setIsDemoSelected(false);
          if (newMap) {
            setBackendMap(newMap);
            setActiveMapKey(newMap.robotMapKey || 'map_classroom_2');
          }
          loadBackendMappingData(effectiveHouseId);
        }}
      />
    </div>
  );
};

export { SlamStudioView as MappingPageView };
