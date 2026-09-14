import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { 
  Bell, 
  Globe, 
  Sparkles, 
  Layers, 
  Ruler, 
  Crosshair, 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  RotateCw,
  Eye,
  Settings2,
  Navigation,
  Map as MapIcon,
  Plus,
  ChevronDown
} from 'lucide-react';
import { Language } from '../../types';
import { 
  TopTab, 
  KeepoutZone, 
  SpeedZone, 
  TrafficLane, 
  Waypoint, 
  TextAnnotation, 
  DockStation, 
  WallLine, 
  CustomZone,
  SelectedZoneTarget,
  PatrolLink,
  FLOORPLAN_WALLS 
} from './slam/slamTypes';
import { calculateSmartPatrolPath } from './slam/slamPathfinding';
import { SlamCanvas } from './slam/SlamCanvas';
import { MonitorRightSidebar } from './slam/MonitorRightSidebar';
import { ConfigureRightSidebar, ConfigureTabId } from './slam/ConfigureRightSidebar';
import { INITIAL_SLAM_MAPS, SlamMap } from './slam/slamMapsData';
import { SlamMapModal } from './slam/SlamMapModal';

interface SlamStudioViewProps {
  lang: Language;
}

export const SlamStudioView: React.FC<SlamStudioViewProps> = ({ lang }) => {
  const isVI = lang === 'vi';

  // SLAM Multi-Maps State
  const [maps, setMaps] = useState<SlamMap[]>(() => {
    try {
      const saved = localStorage.getItem('hsmibot_slam_maps');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return INITIAL_SLAM_MAPS;
  });

  const [activeMapId, setActiveMapId] = useState<string>(() => {
    const saved = localStorage.getItem('hsmibot_active_slam_map_id');
    return saved || 'map-warehouse-l1';
  });

  const [isMapModalOpen, setIsMapModalOpen] = useState<boolean>(false);
  const [mapModalInitialTab, setMapModalInitialTab] = useState<'list' | 'create'>('list');

  const currentActiveMap = useMemo(() => {
    return maps.find(m => m.id === activeMapId) || maps[0] || INITIAL_SLAM_MAPS[0];
  }, [maps, activeMapId]);

  // Initial Map based on activeMapId
  const initialMap = useMemo(() => {
    const savedId = localStorage.getItem('hsmibot_active_slam_map_id');
    return maps.find(m => m.id === savedId) || maps[0] || INITIAL_SLAM_MAPS[0];
  }, []);

  // Top Mode Tab: 'monitor' | 'configure' (Persisted across F5 reload)
  const [topTab, setTopTab] = useState<TopTab>(() => {
    const saved = localStorage.getItem('hsmibot_slam_toptab') as TopTab;
    return (saved === 'monitor' || saved === 'configure') ? saved : 'monitor';
  });

  const handleSwitchTopTab = (tab: TopTab) => {
    setTopTab(tab);
    localStorage.setItem('hsmibot_slam_toptab', tab);
  };

  // Active right sidebar panels (Clicking toggle opens / closes)
  const [activeLayerTab, setActiveLayerTab] = useState<string | null>(null);
  const [activeConfigTool, setActiveConfigTool] = useState<ConfigureTabId | null>(null);
  const [activeDrawingTool, setActiveDrawingTool] = useState<string>('select');

  // Selected Zone for Inspection & Resize Handles
  const [selectedZone, setSelectedZone] = useState<SelectedZoneTarget | null>({
    id: 'kz-1',
    category: 'keepout'
  });

  // Floating Canvas Quick Tool: 'none' | 'ruler' | 'target'
  const [activeFloatingTool, setActiveFloatingTool] = useState<'none' | 'ruler' | 'target'>('none');
  const [rulerPoints, setRulerPoints] = useState<{ x: number; y: number }[]>([]);
  const [navGoal, setNavGoal] = useState<{ x: number; y: number; heading: number } | null>({
    x: 62,
    y: 42,
    heading: 45
  });

  // Layer Visibility Toggles (Monitor & Canvas)
  const [showOccupancyGrid, setShowOccupancyGrid] = useState<boolean>(true);
  const [showPointClouds, setShowPointClouds] = useState<boolean>(true);
  const [showLaserRays, setShowLaserRays] = useState<boolean>(true);
  const [showKeepoutZones, setShowKeepoutZones] = useState<boolean>(true);
  const [showSpeedZones, setShowSpeedZones] = useState<boolean>(true);
  const [showLanes, setShowLanes] = useState<boolean>(true);
  const [showWaypoints, setShowWaypoints] = useState<boolean>(true);
  const [showAnnotations, setShowAnnotations] = useState<boolean>(true);
  const [showPoiPins, setShowPoiPins] = useState<boolean>(true);
  const [showDocks, setShowDocks] = useState<boolean>(true);
  const [showVehicles, setShowVehicles] = useState<boolean>(true);

  // Map Pan, Zoom & Rotation
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [mapRotation, setMapRotation] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Map Data State (Initialized from active map)
  const [walls, setWalls] = useState<WallLine[]>(() => initialMap.walls);
  const [keepoutZones, setKeepoutZones] = useState<KeepoutZone[]>(() => initialMap.keepoutZones);
  const [speedZones, setSpeedZones] = useState<SpeedZone[]>(() => initialMap.speedZones);
  const [customZones, setCustomZones] = useState<CustomZone[]>(() => initialMap.customZones);
  const [trafficLanes, setTrafficLanes] = useState<TrafficLane[]>(() => initialMap.trafficLanes);
  const [waypoints, setWaypoints] = useState<Waypoint[]>(() => initialMap.waypoints);
  const [patrolLinks, setPatrolLinks] = useState<PatrolLink[]>(() => initialMap.patrolLinks);
  const [annotations, setAnnotations] = useState<TextAnnotation[]>(() => initialMap.annotations);
  const [dockStations, setDockStations] = useState<DockStation[]>(() => initialMap.dockStations);
  const [robotPose, setRobotPose] = useState<{ x: number; y: number; heading: number; speed: number }>(() => initialMap.robotPose);
  const [agvPose, setAgvPose] = useState<{ x: number; y: number; heading: number; speed: number }>(() => ({ ...initialMap.agvPose, speed: 0.6 }));

  // Patrol Connection Links & Smart Avoidance State
  const [autoBypassObstacles, setAutoBypassObstacles] = useState<boolean>(true);
  const [selectedWaypointId, setSelectedWaypointId] = useState<string | null>(null);
  const [isSimulatingPatrol, setIsSimulatingPatrol] = useState<boolean>(false);

  // Toast feedback state
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  }, []);

  // SLAM Map Switcher Handler
  const handleSelectMap = useCallback((mapId: string) => {
    const target = maps.find(m => m.id === mapId);
    if (!target) return;

    setActiveMapId(mapId);
    setWalls(target.walls);
    setKeepoutZones(target.keepoutZones);
    setSpeedZones(target.speedZones);
    setCustomZones(target.customZones);
    setTrafficLanes(target.trafficLanes);
    setWaypoints(target.waypoints);
    setPatrolLinks(target.patrolLinks);
    setAnnotations(target.annotations);
    setDockStations(target.dockStations);
    setRobotPose(target.robotPose);
    setAgvPose({ ...target.agvPose, speed: 0.6 });
    setSelectedWaypointId(null);
    setSelectedZone(null);
    setRulerPoints([]);
    setNavGoal(null);
    localStorage.setItem('hsmibot_active_slam_map_id', mapId);

    showToast(
      isVI 
        ? `🗺️ Đã chuyển sang bản đồ: ${target.nameVI}` 
        : `🗺️ Switched to SLAM map: ${target.name}`
    );
  }, [maps, isVI, showToast]);

  // Create New SLAM Map Handler
  const handleCreateMap = useCallback((newMap: SlamMap) => {
    const updated = [...maps, newMap];
    setMaps(updated);
    try {
      localStorage.setItem('hsmibot_slam_maps', JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }

    // Immediately switch to the new map
    setActiveMapId(newMap.id);
    setWalls(newMap.walls);
    setKeepoutZones(newMap.keepoutZones);
    setSpeedZones(newMap.speedZones);
    setCustomZones(newMap.customZones);
    setTrafficLanes(newMap.trafficLanes);
    setWaypoints(newMap.waypoints);
    setPatrolLinks(newMap.patrolLinks);
    setAnnotations(newMap.annotations);
    setDockStations(newMap.dockStations);
    setRobotPose(newMap.robotPose);
    setAgvPose({ ...newMap.agvPose, speed: 0.6 });
    setSelectedWaypointId(null);
    setSelectedZone(null);
    setRulerPoints([]);
    setNavGoal(null);
    localStorage.setItem('hsmibot_active_slam_map_id', newMap.id);

    showToast(
      isVI 
        ? `✨ Đã tạo & nạp bản đồ SLAM mới: ${newMap.nameVI}` 
        : `✨ Created & switched to new SLAM map: ${newMap.name}`
    );
  }, [maps, isVI, showToast]);

  // Delete Map Handler
  const handleDeleteMap = useCallback((mapId: string) => {
    if (mapId === activeMapId) {
      showToast(isVI ? 'Không thể xóa bản đồ đang hiển thị!' : 'Cannot delete active map!');
      return;
    }
    const updated = maps.filter(m => m.id !== mapId);
    setMaps(updated);
    try {
      localStorage.setItem('hsmibot_slam_maps', JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
    showToast(isVI ? 'Đã xóa bản đồ' : 'Map removed');
  }, [maps, activeMapId, isVI, showToast]);

  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // Mouse pan handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return; // Only main left click
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX - panOffset.x,
      y: e.clientY - panOffset.y
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setPanOffset({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const zoomDelta = e.deltaY < 0 ? 8 : -8;
    setZoomLevel(prev => Math.min(300, Math.max(30, prev + zoomDelta)));
  };

  // Canvas Click for Ruler / Nav Goal / Drawing
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * 100;
    const clickY = ((e.clientY - rect.top) / rect.height) * 100;

    if (activeFloatingTool === 'ruler') {
      if (rulerPoints.length >= 2) {
        setRulerPoints([{ x: clickX, y: clickY }]);
      } else {
        const next = [...rulerPoints, { x: clickX, y: clickY }];
        setRulerPoints(next);
        if (next.length === 2) {
          const dist = Math.hypot(
            ((next[1].x - next[0].x) / 100) * 80,
            ((next[1].y - next[0].y) / 100) * 60
          );
          showToast(isVI ? `📏 Khoảng cách đo được: ${dist.toFixed(2)} m` : `📏 Measured Distance: ${dist.toFixed(2)} m`);
        }
      }
      return;
    }

    if (activeFloatingTool === 'target') {
      setNavGoal({
        x: Math.round(clickX * 10) / 10,
        y: Math.round(clickY * 10) / 10,
        heading: 0
      });
      showToast(isVI ? `🎯 Đã gửi đích đến (Goal Pose): X=${clickX.toFixed(1)}%, Y=${clickY.toFixed(1)}%` : `🎯 Goal Pose Dispatched: X=${clickX.toFixed(1)}%, Y=${clickY.toFixed(1)}%`);
      setActiveFloatingTool('none');
      return;
    }
  };

  // Autonomous patrol simulation loop when user clicks Simulate / Play
  useEffect(() => {
    if (!isSimulatingPatrol || waypoints.length < 2) return;
    
    // Flatten the full multi-waypoint path
    let allPoints: { x: number; y: number }[] = [];
    if (patrolLinks.length > 0) {
      patrolLinks.forEach(link => {
        const fromWp = waypoints.find(w => w.id === link.fromId);
        const toWp = waypoints.find(w => w.id === link.toId);
        if (fromWp && toWp) {
          const seg = calculateSmartPatrolPath(fromWp, toWp, walls, keepoutZones, autoBypassObstacles);
          if (allPoints.length === 0) {
            allPoints.push(...seg.points);
          } else {
            allPoints.push(...seg.points.slice(1));
          }
        }
      });
    } else {
      for (let i = 0; i < waypoints.length; i++) {
        const fromWp = waypoints[i];
        const toWp = waypoints[(i + 1) % waypoints.length];
        const seg = calculateSmartPatrolPath(fromWp, toWp, walls, keepoutZones, autoBypassObstacles);
        if (allPoints.length === 0) {
          allPoints.push(...seg.points);
        } else {
          allPoints.push(...seg.points.slice(1));
        }
      }
    }

    if (allPoints.length < 2) return;

    let ptIdx = 0;
    let progress = 0;

    const interval = setInterval(() => {
      progress += 0.035;
      if (progress >= 1) {
        progress = 0;
        ptIdx = (ptIdx + 1) % (allPoints.length - 1);
      }
      const p1 = allPoints[ptIdx];
      const p2 = allPoints[ptIdx + 1] || allPoints[0];
      const curX = p1.x + (p2.x - p1.x) * progress;
      const curY = p1.y + (p2.y - p1.y) * progress;
      const angleDeg = Math.round(Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180 / Math.PI));

      setRobotPose({
        x: Number(curX.toFixed(1)),
        y: Number(curY.toFixed(1)),
        heading: (angleDeg + 360) % 360,
        speed: 0.55
      });
    }, 50);

    return () => clearInterval(interval);
  }, [isSimulatingPatrol, waypoints, patrolLinks, walls, keepoutZones, autoBypassObstacles]);

  // Dense SLAM Point Cloud Scatter Generator
  const pointCloudDots = useMemo(() => {
    const dots: { x: number; y: number; opacity: number }[] = [];
    walls.forEach(w => {
      const dist = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      const stepCount = Math.max(8, Math.floor(dist * 5));
      for (let i = 0; i <= stepCount; i++) {
        const t = i / stepCount;
        const bx = w.x1 + (w.x2 - w.x1) * t;
        const by = w.y1 + (w.y2 - w.y1) * t;
        dots.push({ x: bx, y: by, opacity: 0.95 });

        const jitter = (Math.random() - 0.5) * 0.7;
        const jitter2 = (Math.random() - 0.5) * 0.7;
        dots.push({ x: bx + jitter, y: by + jitter2, opacity: 0.65 });
        if (Math.random() > 0.6) {
          dots.push({ x: bx + jitter * 1.8, y: by + jitter2 * 1.8, opacity: 0.4 });
        }
      }
    });
    return dots;
  }, [walls]);

  return (
    <div className="w-full h-full min-h-screen bg-[#07090E] text-slate-100 flex flex-col overflow-hidden select-none font-['Plus_Jakarta_Sans',sans-serif]">
      
      {/* Toast Alert positioned at bottom of screen */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#121826]/95 backdrop-blur-md text-white px-5 py-2.5 rounded-xl shadow-2xl border border-sky-500/50 flex items-center space-x-3 text-xs font-bold animate-in fade-in slide-in-from-bottom-3 duration-200">
          <div className="w-6 h-6 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <span>{toastMsg}</span>
        </div>
      )}

      {/* =========================================================================
           TOP APP BAR:
           - ONLY 2 Tabs: "Monitor" (active blue underline) | "Configure"
           - Clean tabs with NO arrow buttons
           - Right: Notification Bell (with red dot) | Language Indicator
           ========================================================================= */}
      <header className="h-11 min-h-[44px] max-h-[44px] bg-[#0A0E17] border-b border-slate-800/80 px-6 flex items-center justify-between shadow-md shrink-0 z-30">
        
        {/* Left: 2 Tabs ONLY (Monitor / Configure) */}
        <div className="flex items-center space-x-8">
          <button
            onClick={() => {
              handleSwitchTopTab('monitor');
              setActiveConfigTool(null);
            }}
            className={`relative py-3 text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
              topTab === 'monitor'
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>{isVI ? 'Giám sát (Monitor)' : 'Monitor'}</span>
            {topTab === 'monitor' && (
              <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#1E88E5] rounded-full shadow-[0_0_8px_#1e88e5]" />
            )}
          </button>

          <button
            onClick={() => {
              handleSwitchTopTab('configure');
              setActiveLayerTab(null);
            }}
            className={`relative py-3 text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
              topTab === 'configure'
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>{isVI ? 'Cấu hình (Configure)' : 'Configure'}</span>
            {topTab === 'configure' && (
              <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#1E88E5] rounded-full shadow-[0_0_8px_#1e88e5]" />
            )}
          </button>
        </div>

        {/* Center/Right: SLAM Map Switcher & Add New SLAM Mapping Button */}
        <div className="flex items-center space-x-3">
          {/* Map Switcher Button */}
          <button
            onClick={() => {
              setMapModalInitialTab('list');
              setIsMapModalOpen(true);
            }}
            className="flex items-center space-x-2 px-3 py-1.5 bg-[#0D1527] hover:bg-[#131F37] border border-cyan-500/40 hover:border-cyan-400/80 rounded-lg text-xs transition cursor-pointer group shadow-lg shadow-cyan-950/50 active:scale-95"
            title={isVI ? "Xem danh sách và đổi bản đồ SLAM" : "View list and switch SLAM map"}
          >
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <MapIcon className="w-3.5 h-3.5 text-cyan-400 group-hover:rotate-6 transition-transform" />
            <div className="text-left font-mono">
              <span className="text-[10px] text-slate-400 block leading-tight">
                {isVI ? 'Bản đồ SLAM' : 'SLAM Map'}:
              </span>
              <span className="font-bold text-white text-xs block leading-tight truncate max-w-[130px] sm:max-w-[180px]">
                {isVI ? currentActiveMap.nameVI : currentActiveMap.name}
              </span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-white transition" />
          </button>

          {/* Add New SLAM Mapping Button */}
          <button
            onClick={() => {
              setMapModalInitialTab('create');
              setIsMapModalOpen(true);
            }}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-gradient-to-r from-sky-600 via-cyan-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white rounded-lg text-xs font-bold transition shadow-lg shadow-sky-600/30 cursor-pointer active:scale-95 border border-sky-400/40"
            title={isVI ? "Thêm mới SLAM mapping" : "Add new SLAM mapping"}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span className="hidden sm:inline">{isVI ? 'Thêm SLAM Map' : 'Add SLAM Map'}</span>
          </button>
        </div>

        {/* Right: Notification Bell with red dot & Language */}
        <div className="flex items-center space-x-4">
          <button 
            onClick={() => showToast(isVI ? 'Hệ thống SLAM & Đội xe AGV đang hoạt động tối ưu' : 'SLAM OS & AGV Fleet running normally')}
            className="relative p-1.5 text-slate-300 hover:text-white transition cursor-pointer"
            title={isVI ? "Thông báo hệ thống" : "System Notifications"}
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#E53935] ring-2 ring-[#0A0E17]" />
          </button>

          {/* Language Indicator */}
          <div className="flex items-center space-x-1.5 text-slate-300 text-xs font-medium bg-slate-900/60 px-2.5 py-1 rounded-lg border border-slate-800">
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span>{isVI ? 'Tiếng Việt' : 'English'}</span>
          </div>
        </div>
      </header>

      {/* =========================================================================
           MAIN WORKSPACE VIEWPORT (CANVAS + DYNAMIC RIGHT TABBAR)
           ========================================================================= */}
      <div className="flex-1 flex overflow-hidden relative">
        
        {/* VIEWPORT CANVAS (ACTIVE IN BOTH MODES) */}
        <div 
          ref={viewportRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          className="flex-1 relative bg-[#090C12] overflow-hidden flex flex-col justify-between select-none cursor-grab active:cursor-grabbing"
        >
          
          {/* =====================================================================
               FLOATING ROUND ACTION BUTTONS ON CANVAS (TOP-RIGHT)
               - Displayed ONLY in Monitor mode (Hidden in Configure mode)
               - Cyan circle stacked discs (Quick Layers Action)
               - Ruler measuring tool
               - Crosshair 2D Nav Goal Pose tool
               ===================================================================== */}
          {topTab === 'monitor' && (
            <div 
              className="absolute top-4 right-16 z-30 flex flex-col space-y-2.5 pointer-events-auto"
              onMouseDown={(e) => e.stopPropagation()}
            >
              {/* 0. SLAM Maps Manager (Switch / Add) */}
              <button
                onClick={() => {
                  setMapModalInitialTab('list');
                  setIsMapModalOpen(true);
                }}
                className="w-10 h-10 rounded-full bg-slate-900/90 hover:bg-slate-800 text-sky-400 hover:text-sky-300 flex items-center justify-center shadow-xl border border-sky-500/50 ring-2 ring-sky-500/20 transition-transform active:scale-95 cursor-pointer backdrop-blur-md"
                title={isVI ? `Đổi bản đồ SLAM (${currentActiveMap.nameVI})` : `Switch SLAM Map (${currentActiveMap.name})`}
              >
                <MapIcon className="w-5 h-5" />
              </button>

              {/* 1. Quick Layers Toggle */}
              <button
                onClick={() => {
                  const allOn = showPointClouds && showLaserRays && showKeepoutZones;
                  setShowPointClouds(!allOn);
                  setShowLaserRays(!allOn);
                  setShowKeepoutZones(!allOn);
                  showToast(allOn 
                    ? (isVI ? 'Đã tắt nhanh các lớp hiển thị' : 'Dimmed map layers') 
                    : (isVI ? 'Đã bật nhanh tất cả các lớp' : 'Restored all map layers')
                  );
                }}
                className="w-10 h-10 rounded-full bg-[#1EA7D8] hover:bg-[#1892BD] text-white flex items-center justify-center shadow-xl shadow-cyan-900/40 ring-2 ring-cyan-300/40 transition-transform active:scale-95 cursor-pointer"
                title={isVI ? "Bật / Tắt nhanh các lớp chính" : "Quick Toggle Primary Layers"}
              >
                <Layers className="w-5 h-5 text-white" />
              </button>

              {/* 2. Ruler Measuring Tool */}
              <button
                onClick={() => {
                  if (activeFloatingTool === 'ruler') {
                    setActiveFloatingTool('none');
                    setRulerPoints([]);
                    showToast(isVI ? "Đã tắt Thước đo" : "Ruler Mode Deactivated");
                  } else {
                    setActiveFloatingTool('ruler');
                    setRulerPoints([]);
                    showToast(isVI ? "📏 Chế độ Thước đo: Nhấp 2 điểm trên bản đồ để đo khoảng cách" : "📏 Ruler Mode: Click 2 points on map to measure distance");
                  }
                }}
                className={`w-10 h-10 rounded-full flex items-center justify-center shadow-xl backdrop-blur-md transition-transform active:scale-95 cursor-pointer border ${
                  activeFloatingTool === 'ruler'
                    ? 'bg-amber-500 text-white border-amber-300 ring-2 ring-amber-400/50 shadow-amber-500/30'
                    : 'bg-white/90 hover:bg-white text-slate-800 border-slate-300 hover:text-black'
                }`}
                title={isVI ? "Thước đo khoảng cách (Nhấp 2 điểm trên bản đồ)" : "Ruler Distance Measurement (Click 2 points)"}
              >
                <Ruler className="w-5 h-5" />
              </button>

              {/* 3. Target / 2D Nav Goal Pose Tool */}
              <button
                onClick={() => {
                  if (activeFloatingTool === 'target') {
                    setActiveFloatingTool('none');
                    showToast(isVI ? "Đã tắt chế độ Đích điều hướng" : "Nav Goal Mode Deactivated");
                  } else {
                    setActiveFloatingTool('target');
                    showToast(isVI ? "🎯 Chế độ Đích điều hướng: Nhấp chuột trên bản đồ để gửi 2D Goal Pose" : "🎯 Nav Goal: Click map to dispatch 2D Goal Pose");
                  }
                }}
                className={`w-10 h-10 rounded-full flex items-center justify-center shadow-xl backdrop-blur-md transition-transform active:scale-95 cursor-pointer border ${
                  activeFloatingTool === 'target'
                    ? 'bg-sky-500 text-white border-sky-300 ring-2 ring-sky-400/50 shadow-sky-500/30'
                    : 'bg-white/90 hover:bg-white text-slate-800 border-slate-300 hover:text-black'
                }`}
                title={isVI ? "Đặt đích đến 2D (Nav Goal Pose)" : "2D Nav Goal Pose"}
              >
                <Crosshair className="w-5 h-5" />
              </button>
            </div>
          )}

          {/* =====================================================================
               CENTRAL SLAM MAP CANVAS
               ===================================================================== */}
          <SlamCanvas
            canvasRef={canvasRef}
            panOffset={panOffset}
            zoomLevel={zoomLevel}
            mapRotation={mapRotation}
            isDragging={isDragging}
            onCanvasClick={handleCanvasClick}
            topTab={topTab}
            activeConfigTool={activeConfigTool}
            activeDrawingTool={activeDrawingTool}
            setActiveDrawingTool={setActiveDrawingTool}
            setActiveConfigTool={setActiveConfigTool}
            selectedZone={selectedZone}
            setSelectedZone={setSelectedZone}
            showOccupancyGrid={showOccupancyGrid}
            showLaserRays={showLaserRays}
            showPointClouds={showPointClouds}
            showKeepoutZones={showKeepoutZones}
            showSpeedZones={showSpeedZones}
            showLanes={showLanes}
            showWaypoints={showWaypoints}
            showAnnotations={showAnnotations}
            showPoiPins={showPoiPins}
            showDocks={showDocks}
            showVehicles={showVehicles}
            walls={walls}
            setWalls={setWalls}
            pointCloudDots={pointCloudDots}
            keepoutZones={keepoutZones}
            setKeepoutZones={setKeepoutZones}
            speedZones={speedZones}
            setSpeedZones={setSpeedZones}
            customZones={customZones}
            setCustomZones={setCustomZones}
            trafficLanes={trafficLanes}
            setTrafficLanes={setTrafficLanes}
            waypoints={waypoints}
            setWaypoints={setWaypoints}
            patrolLinks={patrolLinks}
            setPatrolLinks={setPatrolLinks}
            autoBypassObstacles={autoBypassObstacles}
            selectedWaypointId={selectedWaypointId}
            setSelectedWaypointId={setSelectedWaypointId}
            annotations={annotations}
            setAnnotations={setAnnotations}
            dockStations={dockStations}
            setDockStations={setDockStations}
            robotPose={robotPose}
            agvPose={agvPose}
            navGoal={navGoal}
            setNavGoal={setNavGoal}
            rulerPoints={rulerPoints}
            setRulerPoints={setRulerPoints}
            onToast={showToast}
          />

          {/* =====================================================================
               BOTTOM CANVAS TELEMETRY & VIEW CONTROLS BAR
               ===================================================================== */}
          <div 
            className="absolute bottom-4 left-6 right-16 z-30 flex items-center justify-between pointer-events-none"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {/* Left: Real-time Robot Telemetry Status */}
            <div className="bg-[#0B0F17]/90 backdrop-blur-md border border-slate-800/90 rounded-xl px-4 py-2 flex items-center space-x-4 text-xs pointer-events-auto shadow-2xl font-mono">
              <div className="flex items-center space-x-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-bold text-slate-200">SLAM 2D Online</span>
              </div>
              <button
                onClick={() => {
                  setMapModalInitialTab('list');
                  setIsMapModalOpen(true);
                }}
                className="flex items-center space-x-1.5 px-2 py-0.5 rounded-md bg-sky-950/70 border border-sky-700/60 text-sky-300 hover:text-white hover:border-sky-500 transition cursor-pointer"
                title={isVI ? "Bấm để đổi bản đồ SLAM" : "Click to switch SLAM map"}
              >
                <MapIcon className="w-3 h-3 text-sky-400" />
                <span className="font-bold text-[11px] truncate max-w-[130px]">
                  {isVI ? currentActiveMap.nameVI : currentActiveMap.name}
                </span>
              </button>
              <div className="text-slate-400 hidden sm:block">
                Pose: <span className="text-sky-400 font-bold">X:{robotPose.x}m Y:{robotPose.y}m</span>
              </div>
              <div className="text-slate-400 hidden md:block">
                Yaw: <span className="text-sky-400 font-bold">{robotPose.heading}°</span>
              </div>
              <div className="text-slate-400 hidden lg:block">
                Vel: <span className="text-emerald-400 font-bold">{robotPose.speed} m/s</span>
              </div>
              <div className="text-slate-400 hidden xl:block">
                Res: <span className="text-slate-200 font-bold">0.05m/px</span>
              </div>
            </div>

            {/* Right: Map Zoom & Pan Control Bar */}
            <div className="bg-[#0B0F17]/90 backdrop-blur-md border border-slate-800/90 rounded-xl px-3 py-1.5 flex items-center space-x-2 pointer-events-auto shadow-2xl text-xs">
              <button
                onClick={() => setZoomLevel(prev => Math.max(30, prev - 15))}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                title={isVI ? "Thu nhỏ" : "Zoom Out"}
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              
              <span className="font-mono font-bold text-slate-200 min-w-[45px] text-center">
                {zoomLevel}%
              </span>

              <button
                onClick={() => setZoomLevel(prev => Math.min(300, prev + 15))}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                title={isVI ? "Phóng to" : "Zoom In"}
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              <div className="w-[1px] h-4 bg-slate-800 mx-1" />

              <button
                onClick={() => setMapRotation(prev => (prev + 90) % 360)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                title={isVI ? "Xoay bản đồ 90°" : "Rotate 90°"}
              >
                <RotateCw className="w-4 h-4" />
              </button>

              <button
                onClick={() => {
                  setPanOffset({ x: 0, y: 0 });
                  setZoomLevel(100);
                  setMapRotation(0);
                  showToast(isVI ? "Đã đặt lại góc nhìn bản đồ" : "Map Viewport Reset");
                }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                title={isVI ? "Căn giữa bản đồ" : "Reset Center"}
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

        </div>

        {/* =========================================================================
             CONDITIONAL RIGHT SIDEBAR & VERTICAL TABBAR:
             - If topTab === 'monitor': Direct toggle icon bar (lit up = ON, dim = OFF, no sub-panel)
             - If topTab === 'configure': Expandable drawer with CAD tools & parameters
             ========================================================================= */}
        {topTab === 'monitor' ? (
          <MonitorRightSidebar
            lang={lang}
            showPointClouds={showPointClouds}
            setShowPointClouds={setShowPointClouds}
            showVehicles={showVehicles}
            setShowVehicles={setShowVehicles}
            showWaypoints={showWaypoints}
            setShowWaypoints={setShowWaypoints}
            showAnnotations={showAnnotations}
            setShowAnnotations={setShowAnnotations}
            showPoiPins={showPoiPins}
            setShowPoiPins={setShowPoiPins}
            showKeepoutZones={showKeepoutZones}
            setShowKeepoutZones={setShowKeepoutZones}
            showLanes={showLanes}
            setShowLanes={setShowLanes}
            showSpeedZones={showSpeedZones}
            setShowSpeedZones={setShowSpeedZones}
            showDocks={showDocks}
            setShowDocks={setShowDocks}
            showLaserRays={showLaserRays}
            setShowLaserRays={setShowLaserRays}
            onToast={showToast}
          />
        ) : (
          <ConfigureRightSidebar
            lang={lang}
            activeConfigTool={activeConfigTool}
            setActiveConfigTool={setActiveConfigTool}
            activeDrawingTool={activeDrawingTool}
            setActiveDrawingTool={setActiveDrawingTool}
            selectedZone={selectedZone}
            setSelectedZone={setSelectedZone}
            showOccupancyGrid={showOccupancyGrid}
            setShowOccupancyGrid={setShowOccupancyGrid}
            showPointClouds={showPointClouds}
            setShowPointClouds={setShowPointClouds}
            showLaserRays={showLaserRays}
            setShowLaserRays={setShowLaserRays}
            showKeepoutZones={showKeepoutZones}
            setShowKeepoutZones={setShowKeepoutZones}
            showSpeedZones={showSpeedZones}
            setShowSpeedZones={setShowSpeedZones}
            showLanes={showLanes}
            setShowLanes={setShowLanes}
            showWaypoints={showWaypoints}
            setShowWaypoints={setShowWaypoints}
            showAnnotations={showAnnotations}
            setShowAnnotations={setShowAnnotations}
            showPoiPins={showPoiPins}
            setShowPoiPins={setShowPoiPins}
            showDocks={showDocks}
            setShowDocks={setShowDocks}
            showVehicles={showVehicles}
            setShowVehicles={setShowVehicles}
            walls={walls}
            setWalls={setWalls}
            keepoutZones={keepoutZones}
            setKeepoutZones={setKeepoutZones}
            speedZones={speedZones}
            setSpeedZones={setSpeedZones}
            customZones={customZones}
            setCustomZones={setCustomZones}
            trafficLanes={trafficLanes}
            setTrafficLanes={setTrafficLanes}
            waypoints={waypoints}
            setWaypoints={setWaypoints}
            patrolLinks={patrolLinks}
            setPatrolLinks={setPatrolLinks}
            autoBypassObstacles={autoBypassObstacles}
            setAutoBypassObstacles={setAutoBypassObstacles}
            selectedWaypointId={selectedWaypointId}
            setSelectedWaypointId={setSelectedWaypointId}
            isSimulatingPatrol={isSimulatingPatrol}
            setIsSimulatingPatrol={setIsSimulatingPatrol}
            annotations={annotations}
            setAnnotations={setAnnotations}
            dockStations={dockStations}
            setDockStations={setDockStations}
            onToast={showToast}
          />
        )}

      </div>

      {/* SLAM Map Switcher & Creator Modal */}
      <SlamMapModal
        isOpen={isMapModalOpen}
        onClose={() => setIsMapModalOpen(false)}
        maps={maps}
        activeMapId={activeMapId}
        onSelectMap={handleSelectMap}
        onCreateMap={handleCreateMap}
        onDeleteMap={handleDeleteMap}
        lang={lang}
        initialTab={mapModalInitialTab}
      />
    </div>
  );
};
