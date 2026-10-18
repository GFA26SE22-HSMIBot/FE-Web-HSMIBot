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
  Sparkles,
  Bot,
  MapPin,
  CheckCircle2,
  X,
  Compass,
  UploadCloud
} from 'lucide-react';
import { Language, HouseDetail } from '../../../types';
import { 
  mappingApi, 
  MapView, 
  ZoneView, 
  EndpointView, 
  ZoneCreateRequest, 
  EndpointCreateRequest 
} from '../../../services/mappingApi';
import { SlamCanvas } from '../components/SlamCanvas';
import { RealisticMappingSidebar, MapDisplayMode } from '../components/RealisticMappingSidebar';
import { MAPS_CATALOG, MapCatalogItem, DEFAULT_MAP_KEY } from '../data/mapsCatalog';
import { NoMapEmptyState } from '../components/NoMapEmptyState';
import { ImportMapModal } from '../components/ImportMapModal';

interface SlamStudioViewProps {
  lang: Language;
  selectedHouse?: HouseDetail | null;
  houses?: HouseDetail[];
  onSelectHouse?: (h: HouseDetail) => void;
}

export const SlamStudioView: React.FC<SlamStudioViewProps> = ({
  lang,
  selectedHouse = null,
  houses = [],
  onSelectHouse
}) => {
  const isVI = lang === 'vi';

  // Effective House Selection
  const effectiveHouse = useMemo(() => {
    if (selectedHouse) return selectedHouse;
    if (houses.length > 0) return houses[0];
    return null;
  }, [selectedHouse, houses]);

  const effectiveHouseId = effectiveHouse?.house.houseId || 1;

  // Active Selected Map Key State (Supports Multiple Maps per House)
  const [activeMapKey, setActiveMapKey] = useState<string>(() => {
    const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
    const saved = localStorage.getItem('hsmibot_active_map_key');
    if (isDemo && saved && MAPS_CATALOG[saved]) {
      return saved;
    }
    return 'no_map';
  });

  const activeCatalog = useMemo(() => {
    return MAPS_CATALOG[activeMapKey] || MAPS_CATALOG[DEFAULT_MAP_KEY];
  }, [activeMapKey]);

  // 3-Mode Map Display State
  const [mapDisplayMode, setMapDisplayMode] = useState<MapDisplayMode>(() => {
    const saved = localStorage.getItem('hsmibot_map_display_mode') as MapDisplayMode;
    return (saved === 'robot' || saved === 'architectural' || saved === 'hybrid') ? saved : 'architectural';
  });

  const handleSwitchMapDisplayMode = (mode: MapDisplayMode) => {
    setMapDisplayMode(mode);
    localStorage.setItem('hsmibot_map_display_mode', mode);
  };

  const [hybridRasterOpacity, setHybridRasterOpacity] = useState<number>(0.65);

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
  const [backendEndpoints, setBackendEndpoints] = useState<EndpointView[]>(() => {
    const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
    const saved = localStorage.getItem('hsmibot_active_map_key');
    return isDemo && saved && MAPS_CATALOG[saved] ? MAPS_CATALOG[saved].defaultEndpoints : [];
  });
  const [isLoadingBackendMap, setIsLoadingBackendMap] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Selected Zone / Endpoint
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [selectedEndpointId, setSelectedEndpointId] = useState<number | null>(null);

  // Layer Visibility
  const [showFurniture, setShowFurniture] = useState<boolean>(true);
  const [showDimensions, setShowDimensions] = useState<boolean>(true);
  const [showMetricGrid, setShowMetricGrid] = useState<boolean>(true);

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
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Floating Tools & Robot State
  const [activeFloatingTool, setActiveFloatingTool] = useState<'none' | 'ruler' | 'target'>('none');
  const [rulerPoints, setRulerPoints] = useState<{ x: number; y: number }[]>([]);
  const [navGoal, setNavGoal] = useState<{ x: number; y: number; heading: number } | null>(null);
  const [robotPose, setRobotPose] = useState<{ x: number; y: number; heading: number; speed: number }>(
    activeCatalog.defaultRobotPose
  );

  // Dropdown States
  const [isHouseDropdownOpen, setIsHouseDropdownOpen] = useState<boolean>(false);
  const [isMapDropdownOpen, setIsMapDropdownOpen] = useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);

  // Handler for Switching Maps
  const handleSwitchMap = (mapKey: string) => {
    if (mapKey === 'no_map') {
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
    localStorage.setItem('hsmibot_user_selected_demo', 'true');
    const cat = MAPS_CATALOG[mapKey];
    if (!cat) return;
    setActiveMapKey(mapKey);
    localStorage.setItem('hsmibot_active_map_key', mapKey);
    setMapRasterUrl(cat.rasterUrl);
    setBackendZones(cat.defaultZones);
    setBackendEndpoints(cat.defaultEndpoints);
    setRobotPose(cat.defaultRobotPose);
    setBackendMap({
      mapId: mapKey === 'map_classroom' ? 2 : 1,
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
    });
    setNavGoal(null);
    setRulerPoints([]);
    setSelectedZoneId(null);
    setSelectedEndpointId(null);
    setPanOffset({ x: 0, y: 0 });
    setZoomLevel(0.9);
    setIsMapDropdownOpen(false);
    showToast(isVI ? `✨ Đã chuyển sang: ${cat.name}` : `✨ Switched to: ${cat.name}`);
  };

  // Load Backend Data
  const loadBackendMappingData = useCallback(async (hId: number) => {
    setIsLoadingBackendMap(true);
    try {
      const [mapData, imgBlobUrl, zonesData, epsData] = await Promise.all([
        mappingApi.getMap(hId).catch((err) => {
          console.warn('getMap failed:', err);
          return null;
        }),
        mappingApi.getMapImageBlobUrl(hId).catch(() => null),
        mappingApi.listZones(hId).catch((err) => {
          console.warn('listZones failed:', err);
          return null;
        }),
        mappingApi.listEndpoints(hId).catch((err) => {
          console.warn('listEndpoints failed:', err);
          return null;
        })
      ]);

      if (mapData) {
        setBackendMap(mapData);
        if (imgBlobUrl) {
          setMapRasterUrl(imgBlobUrl);
        }
      } else {
        // Ngôi nhà này chưa có bản đồ trong Backend -> Hiển thị Empty State
        const isDemo = localStorage.getItem('hsmibot_user_selected_demo') === 'true';
        if (!isDemo) {
          setBackendMap(null);
          setActiveMapKey('no_map');
          setBackendZones([]);
          setBackendEndpoints([]);
        }
      }
      // When zonesData is returned (even empty array []), sync with real DB!
      if (zonesData !== null && mapData) setBackendZones(zonesData);
      if (epsData !== null && mapData) setBackendEndpoints(epsData);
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

  // CRUD Handlers connected to Backend
  const handleCreateZone = async (req: ZoneCreateRequest) => {
    if (!effectiveHouseId) throw new Error('Chưa chọn ngôi nhà.');
    setIsSaving(true);
    try {
      const created = await mappingApi.createZone(effectiveHouseId, req);
      await loadBackendMappingData(effectiveHouseId);
      showToast(isVI ? `✨ Đã lưu vùng "${created.name}" vào Backend!` : `✨ Saved zone "${created.name}" to Backend!`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteZone = async (zoneId: number) => {
    if (!effectiveHouseId) throw new Error('Chưa chọn ngôi nhà.');
    setIsSaving(true);
    try {
      await mappingApi.deleteZone(effectiveHouseId, zoneId);
      if (selectedZoneId === zoneId) setSelectedZoneId(null);
      // Immediately filter from state
      setBackendZones(prev => prev.filter(z => z.zoneId !== zoneId));
      // Re-fetch from DB to guarantee sync
      await loadBackendMappingData(effectiveHouseId);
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
    if (!effectiveHouseId) throw new Error('Chưa chọn ngôi nhà.');
    setIsSaving(true);
    try {
      const created = await mappingApi.createEndpoint(effectiveHouseId, req);
      await loadBackendMappingData(effectiveHouseId);
      showToast(isVI ? `📍 Đã lưu điểm "${created.name}" vào Backend!` : `📍 Saved point "${created.name}" to Backend!`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEndpoint = async (endpointId: number) => {
    if (!effectiveHouseId) throw new Error('Chưa chọn ngôi nhà.');
    setIsSaving(true);
    try {
      await mappingApi.deleteEndpoint(effectiveHouseId, endpointId);
      if (selectedEndpointId === endpointId) setSelectedEndpointId(null);
      setBackendEndpoints(prev => prev.filter(e => e.endpointId !== endpointId));
      await loadBackendMappingData(effectiveHouseId);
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
    if (!effectiveHouseId) return;
    try {
      showToast(isVI ? '⏳ Đang tải tệp cấu hình robot...' : '⏳ Downloading robot config...');
      const blob = await mappingApi.exportConfiguration(effectiveHouseId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `map_classroom_2_config_house_${effectiveHouseId}.zip`;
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

  const isNoMap = !isLoadingBackendMap && (activeMapKey === 'no_map' || !backendMap);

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
                  : 'bg-sky-50/70 hover:bg-sky-50 text-sky-900 border-sky-200'
              }`}
              title="Đổi bản đồ robot trong ngôi nhà"
            >
              <div className={`w-2 h-2 rounded-full ${activeMapKey === 'no_map' ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'} shrink-0`} />
              <span className="truncate max-w-[180px] font-bold">
                {activeMapKey === 'no_map' ? (isVI ? 'Chưa có bản đồ' : 'No Map') : activeCatalog.name}
              </span>
              {activeMapKey !== 'no_map' ? (
                <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 text-[10px] font-mono font-medium">
                  {activeCatalog.walkableAreaM2} m²
                </span>
              ) : (
                <span className="px-1.5 py-0.5 rounded bg-amber-200/70 text-amber-900 text-[10px] font-bold">
                  EMPTY
                </span>
              )}
              <ChevronDown className="w-3 h-3 text-slate-500 ml-0.5" />
            </button>

            {isMapDropdownOpen && (
              <div className="absolute left-0 mt-1.5 w-80 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 animate-in fade-in duration-150">
                <div className="px-3 py-1 text-[10px] uppercase font-bold text-slate-400 font-mono border-b border-slate-100 mb-1 flex items-center justify-between">
                  <span>Bản Đồ Trong Ngôi Nhà</span>
                  <span className="text-sky-600 font-normal">{Object.keys(MAPS_CATALOG).length} bản đồ mẫu</span>
                </div>
                {Object.values(MAPS_CATALOG).map(cat => (
                  <button
                    key={cat.key}
                    onClick={() => handleSwitchMap(cat.key)}
                    className={`w-full px-3 py-2.5 text-left text-xs flex items-center justify-between hover:bg-slate-50 transition cursor-pointer ${
                      activeMapKey === cat.key ? 'text-sky-700 font-bold bg-sky-50/60' : 'text-slate-700'
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="font-bold truncate text-slate-900">{cat.name}</div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                        {cat.dimensionsText} • {cat.walkableAreaM2} m² • {cat.robotMapKey}
                      </div>
                    </div>
                    {activeMapKey === cat.key && <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />}
                  </button>
                ))}

                {/* Empty State Testing Option */}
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

        {/* Center: Sleek Segmented Mode Switcher (Only visible when map exists) */}
        {!isNoMap && (
          <div className="flex items-center bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 shadow-xs">
            <button
              onClick={() => handleSwitchMapDisplayMode('robot')}
              className={`h-7.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                mapDisplayMode === 'robot'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Bot className={`w-3.5 h-3.5 ${mapDisplayMode === 'robot' ? 'text-sky-600' : 'text-slate-400'}`} />
              <span>Robot SLAM</span>
            </button>

            <button
              onClick={() => handleSwitchMapDisplayMode('architectural')}
              className={`h-7.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                mapDisplayMode === 'architectural'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Layers className={`w-3.5 h-3.5 ${mapDisplayMode === 'architectural' ? 'text-sky-600' : 'text-slate-400'}`} />
              <span>{isVI ? 'Bản Vẽ CAD' : 'Vector CAD'}</span>
            </button>

            <button
              onClick={() => handleSwitchMapDisplayMode('hybrid')}
              className={`h-7.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                mapDisplayMode === 'hybrid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 ${mapDisplayMode === 'hybrid' ? 'text-sky-600' : 'text-slate-400'}`} />
              <span>{isVI ? 'Kết Hợp' : 'Hybrid'}</span>
            </button>
          </div>
        )}

        {/* Right: Grouped Tools & Action */}
        <div className="flex items-center gap-2">
          {/* Measurement & Nav Target Tools (Only visible when map exists) */}
          {!isNoMap && (
            <div className="flex items-center bg-slate-50 p-0.5 rounded-lg border border-slate-200">
              <button
                onClick={() => {
                  const next = activeFloatingTool === 'ruler' ? 'none' : 'ruler';
                  setActiveFloatingTool(next);
                  if (next === 'ruler') showToast(isVI ? '📏 Chế độ thước đo: Click 2 điểm để đo khoảng cách' : '📏 Ruler: Click 2 points to measure');
                }}
                className={`h-7.5 w-7.5 rounded-md flex items-center justify-center transition cursor-pointer ${
                  activeFloatingTool === 'ruler'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                }`}
                title="Thước đo khoảng cách mét"
              >
                <Ruler className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => {
                  const next = activeFloatingTool === 'target' ? 'none' : 'target';
                  setActiveFloatingTool(next);
                  if (next === 'target') showToast(isVI ? '🎯 Chế độ điều hướng: Click vị trí để đặt mục tiêu' : '🎯 Target: Click map to set goal');
                }}
                className={`h-7.5 w-7.5 rounded-md flex items-center justify-center transition cursor-pointer ${
                  activeFloatingTool === 'target'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                }`}
                title="Đặt mục tiêu 2D Nav Goal cho robot"
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Zoom Controls (Only visible when map exists) */}
          {!isNoMap && (
            <div className="flex items-center bg-slate-50 p-0.5 rounded-lg border border-slate-200">
              <button
                onClick={() => setZoomLevel(prev => Math.max(0.4, prev * 0.85))}
                className="h-7.5 w-7.5 rounded-md flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-200/50 transition cursor-pointer"
                title="Thu nhỏ"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={resetView}
                className="px-2 h-7.5 text-[11px] font-mono text-slate-600 hover:text-slate-900 hover:bg-slate-200/50 rounded-md transition cursor-pointer"
                title="Khôi phục góc nhìn 100%"
              >
                {Math.round(zoomLevel * 100)}%
              </button>

              <button
                onClick={() => setZoomLevel(prev => Math.min(4.0, prev * 1.15))}
                className="h-7.5 w-7.5 rounded-md flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-200/50 transition cursor-pointer"
                title="Phóng to"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Import Map Button */}
          <button
            onClick={() => setIsImportModalOpen(true)}
            className={`h-8.5 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-2xs cursor-pointer ml-0.5 ${
              isNoMap
                ? 'bg-blue-600 hover:bg-blue-700 text-white border border-blue-600'
                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
            }`}
            title="Tải lên bản đồ từ máy tính (.yaml & .pgm)"
          >
            <UploadCloud className={`w-3.5 h-3.5 ${isNoMap ? 'text-white' : 'text-indigo-600'}`} />
            <span>{isVI ? 'Nhập Bản Đồ' : 'Import'}</span>
          </button>

          {/* Primary Action Button (Only visible when map exists) */}
          {!isNoMap && (
            <button
              onClick={handleExportConfiguration}
              className="h-8.5 px-3 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-xs cursor-pointer ml-0.5"
              title="Xuất gói cấu hình robot (YAML/ZIP)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isVI ? 'Xuất Cấu Hình' : 'Export'}</span>
            </button>
          )}
        </div>
      </header>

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
                mapDisplayMode={mapDisplayMode}
                hybridRasterOpacity={hybridRasterOpacity}
                mapRasterUrl={mapRasterUrl}
                backendMap={backendMap}
                catalogItem={activeCatalog}
                backendZones={backendZones}
                backendEndpoints={backendEndpoints}
                selectedZoneId={selectedZoneId}
                onSelectBackendZone={(zId) => setSelectedZoneId(zId)}
                selectedEndpointId={selectedEndpointId}
                onSelectBackendEndpoint={(epId) => setSelectedEndpointId(epId)}
                showFurniture={showFurniture}
                showDimensions={showDimensions}
                showMetricGrid={showMetricGrid}
                panOffset={panOffset}
                zoomLevel={zoomLevel}
                mapRotation={mapRotation}
                isDragging={isDragging}
                robotPose={robotPose}
                navGoal={navGoal}
                setNavGoal={setNavGoal}
                activeFloatingTool={activeFloatingTool}
                rulerPoints={rulerPoints}
                setRulerPoints={setRulerPoints}
                onToast={showToast}
              />

              {/* Bottom Floating Telemetry & Metric Coordinate HUD (Light Glass Badge) */}
              <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2 pointer-events-none">
                <div className="bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-xl px-3.5 py-2 flex items-center gap-3 text-xs font-mono shadow-md text-slate-700">
                  <div className="flex items-center gap-1.5 text-sky-700">
                    <Bot className="w-3.5 h-3.5" />
                    <span className="font-bold">Robot Pose:</span>
                    <span className="font-semibold">[{robotPose.x.toFixed(2)}m, {robotPose.y.toFixed(2)}m, {(robotPose.heading * 57.3).toFixed(1)}°]</span>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div className="text-slate-500 text-[11px]">
                    <span>Gốc: </span>
                    <span className="text-slate-800 font-bold">[{activeCatalog.originX.toFixed(2)}, {activeCatalog.originY.toFixed(2)}]</span>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div className="text-emerald-700 text-[11px] font-bold">
                    {activeCatalog.resolution * 100}cm/pixel • {activeCatalog.walkableAreaM2} m²
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Sidebar: Clean & Realistic Robot Configuration (Only visible when map exists) */}
        {!isNoMap && (
          <RealisticMappingSidebar
            backendMap={backendMap}
            catalogItem={activeCatalog}
            houseName={effectiveHouse?.house.houseName || 'House A'}
            onSwitchMap={handleSwitchMap}
            backendZones={backendZones}
            backendEndpoints={backendEndpoints}
            mapDisplayMode={mapDisplayMode}
            setMapDisplayMode={handleSwitchMapDisplayMode}
            hybridRasterOpacity={hybridRasterOpacity}
            setHybridRasterOpacity={setHybridRasterOpacity}
            selectedZoneId={selectedZoneId}
            onSelectZone={setSelectedZoneId}
            selectedEndpointId={selectedEndpointId}
            onSelectEndpoint={setSelectedEndpointId}
            onCreateZone={handleCreateZone}
            onDeleteZone={handleDeleteZone}
            onCreateEndpoint={handleCreateEndpoint}
            onDeleteEndpoint={handleDeleteEndpoint}
            onExportConfiguration={handleExportConfiguration}
            showFurniture={showFurniture}
            setShowFurniture={setShowFurniture}
            showDimensions={showDimensions}
            setShowDimensions={setShowDimensions}
            showMetricGrid={showMetricGrid}
            setShowMetricGrid={setShowMetricGrid}
            onToast={showToast}
            isSaving={isSaving}
          />
        )}
      </div>

      {/* Import Map Modal */}
      <ImportMapModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        lang={lang}
        houseId={effectiveHouseId}
        houseName={effectiveHouse?.house.houseName || 'Ngôi nhà'}
        onImportSuccess={() => {
          showToast(isVI ? '🎉 Bản đồ đã được nhập thành công!' : '🎉 Map imported successfully!');
          handleSwitchMap('map_classroom_2');
          loadBackendMappingData(effectiveHouseId);
        }}
      />
    </div>
  );
};
