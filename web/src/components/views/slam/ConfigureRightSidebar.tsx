import React, { useState } from 'react';
import { 
  Layers, 
  Pencil, 
  MousePointer2,
  Map as MapIcon, 
  Sliders, 
  Video, 
  X, 
  Square, 
  ShieldBan, 
  Gauge, 
  Boxes, 
  Ruler, 
  Download, 
  Trash2, 
  Grid, 
  Move, 
  Copy, 
  Plus, 
  Compass, 
  CornerDownRight, 
  Eraser, 
  Maximize2,
  Target,
  Check,
  Route,
  Play,
  Pause,
  RotateCcw,
  Zap,
  Sparkles,
  DoorOpen
} from 'lucide-react';
import { Language } from '../../../types';
import { 
  KeepoutZone, 
  SpeedZone, 
  TrafficLane, 
  Waypoint, 
  TextAnnotation, 
  DockStation, 
  WallLine,
  CustomZone,
  SelectedZoneTarget,
  ZoneType,
  PatrolLink
} from './slamTypes';
import { FACTORY_DOORWAYS } from './slamPathfinding';

export type ConfigureTabId = 'layers' | 'select' | 'draw' | 'patrol' | 'map' | 'tuning' | 'sensors';

interface ConfigureRightSidebarProps {
  lang: Language;
  activeConfigTool: string | null;
  setActiveConfigTool: (tool: any) => void;
  activeDrawingTool: string;
  setActiveDrawingTool: (tool: string) => void;
  // Selected Zone
  selectedZone: SelectedZoneTarget | null;
  setSelectedZone: (target: SelectedZoneTarget | null) => void;
  // Map Layer States
  showOccupancyGrid?: boolean;
  setShowOccupancyGrid?: React.Dispatch<React.SetStateAction<boolean>>;
  showPointClouds: boolean;
  setShowPointClouds: React.Dispatch<React.SetStateAction<boolean>>;
  showLaserRays: boolean;
  setShowLaserRays: React.Dispatch<React.SetStateAction<boolean>>;
  showKeepoutZones: boolean;
  setShowKeepoutZones: React.Dispatch<React.SetStateAction<boolean>>;
  showSpeedZones: boolean;
  setShowSpeedZones: React.Dispatch<React.SetStateAction<boolean>>;
  showLanes: boolean;
  setShowLanes: React.Dispatch<React.SetStateAction<boolean>>;
  showWaypoints: boolean;
  setShowWaypoints: React.Dispatch<React.SetStateAction<boolean>>;
  showAnnotations: boolean;
  setShowAnnotations: React.Dispatch<React.SetStateAction<boolean>>;
  showPoiPins: boolean;
  setShowPoiPins: React.Dispatch<React.SetStateAction<boolean>>;
  showDocks: boolean;
  setShowDocks: React.Dispatch<React.SetStateAction<boolean>>;
  showVehicles: boolean;
  setShowVehicles: React.Dispatch<React.SetStateAction<boolean>>;
  // Map Data & setters
  walls: WallLine[];
  setWalls: React.Dispatch<React.SetStateAction<WallLine[]>>;
  keepoutZones: KeepoutZone[];
  setKeepoutZones: React.Dispatch<React.SetStateAction<KeepoutZone[]>>;
  speedZones: SpeedZone[];
  setSpeedZones: React.Dispatch<React.SetStateAction<SpeedZone[]>>;
  customZones: CustomZone[];
  setCustomZones: React.Dispatch<React.SetStateAction<CustomZone[]>>;
  trafficLanes: TrafficLane[];
  setTrafficLanes: React.Dispatch<React.SetStateAction<TrafficLane[]>>;
  waypoints: Waypoint[];
  setWaypoints: React.Dispatch<React.SetStateAction<Waypoint[]>>;
  patrolLinks?: PatrolLink[];
  setPatrolLinks?: React.Dispatch<React.SetStateAction<PatrolLink[]>>;
  autoBypassObstacles?: boolean;
  setAutoBypassObstacles?: React.Dispatch<React.SetStateAction<boolean>>;
  selectedWaypointId?: string | null;
  setSelectedWaypointId?: (id: string | null) => void;
  isSimulatingPatrol?: boolean;
  setIsSimulatingPatrol?: React.Dispatch<React.SetStateAction<boolean>>;
  annotations: TextAnnotation[];
  setAnnotations: React.Dispatch<React.SetStateAction<TextAnnotation[]>>;
  dockStations: DockStation[];
  setDockStations: React.Dispatch<React.SetStateAction<DockStation[]>>;
  onToast: (msg: string) => void;
}

export const ConfigureRightSidebar: React.FC<ConfigureRightSidebarProps> = ({
  lang,
  activeConfigTool,
  setActiveConfigTool,
  activeDrawingTool,
  setActiveDrawingTool,
  selectedZone,
  setSelectedZone,
  showOccupancyGrid = true,
  setShowOccupancyGrid,
  showPointClouds,
  setShowPointClouds,
  showLaserRays,
  setShowLaserRays,
  showKeepoutZones,
  setShowKeepoutZones,
  showSpeedZones,
  setShowSpeedZones,
  showLanes,
  setShowLanes,
  showWaypoints,
  setShowWaypoints,
  showAnnotations,
  setShowAnnotations,
  showPoiPins,
  setShowPoiPins,
  showDocks,
  setShowDocks,
  showVehicles,
  setShowVehicles,
  walls,
  setWalls,
  keepoutZones,
  setKeepoutZones,
  speedZones,
  setSpeedZones,
  customZones,
  setCustomZones,
  trafficLanes,
  setTrafficLanes,
  waypoints,
  setWaypoints,
  patrolLinks = [],
  setPatrolLinks,
  autoBypassObstacles = true,
  setAutoBypassObstacles,
  selectedWaypointId,
  setSelectedWaypointId,
  isSimulatingPatrol = false,
  setIsSimulatingPatrol,
  annotations,
  setAnnotations,
  dockStations,
  setDockStations,
  onToast
}) => {
  const isVI = lang === 'vi';

  // Current active sub-tab (or null if collapsed)
  const activeTab: ConfigureTabId | null = (activeConfigTool as ConfigureTabId) || null;

  // Local state for toggles & parameters
  const [showVirtualWalls, setShowVirtualWalls] = useState<boolean>(true);
  const [showObstacleIcons, setShowObstacleIcons] = useState<boolean>(true);
  const [snapMode, setSnapMode] = useState<'snap5cm' | 'free'>('snap5cm');

  // Custom zone creation form state
  const [formZoneName, setFormZoneName] = useState('Zone D - Assembly');
  const [formZoneType, setFormZoneType] = useState<ZoneType>('restricted');
  const [formZoneColor, setFormZoneColor] = useState('#EF4444');

  // Patrol route builder state
  const [newFromWp, setNewFromWp] = useState<string>('');
  const [newToWp, setNewToWp] = useState<string>('');

  // SLAM tuning state
  const [scanMatcher, setScanMatcher] = useState('Correlative Scan Matcher (CSM)');
  const [maxRange, setMaxRange] = useState(25.0);
  const [loopClosureScore, setLoopClosureScore] = useState(0.65);
  const [gridResolution, setGridResolution] = useState(0.05);

  // Handle clicking icon in the rightmost vertical bar
  const handleIconClick = (tabId: ConfigureTabId) => {
    if (activeTab === tabId) {
      setActiveConfigTool(null);
    } else {
      setActiveConfigTool(tabId);
      if (tabId === 'select') {
        setActiveDrawingTool('select');
      }
    }
  };

  // Nav icons in vertical strip
  const navIcons = [
    {
      id: 'layers' as ConfigureTabId,
      icon: Layers,
      label: isVI ? 'Lớp bản đồ & Độ mờ' : 'Map Layers & Opacity'
    },
    {
      id: 'select' as ConfigureTabId,
      icon: MousePointer2,
      label: isVI ? 'Chọn & Kéo đổi kích thước / Tường ảo' : 'Select & Edit Zone / Wall'
    },
    {
      id: 'draw' as ConfigureTabId,
      icon: Pencil,
      label: isVI ? 'Công cụ vẽ & Tạo khu vực' : 'Map Drawing & Zone Tools'
    },
    {
      id: 'patrol' as ConfigureTabId,
      icon: Route,
      label: isVI ? 'Lộ trình tuần tra & Tránh vật cản' : 'Patrol Routes & Auto-Bypass'
    },
    {
      id: 'map' as ConfigureTabId,
      icon: MapIcon,
      label: isVI ? 'Thuộc tính bản đồ & Xuất' : 'Map Bounds & Export'
    },
    {
      id: 'tuning' as ConfigureTabId,
      icon: Sliders,
      label: isVI ? 'Cấu hình thuật toán SLAM' : 'SLAM Algorithm Tuning'
    },
    {
      id: 'sensors' as ConfigureTabId,
      icon: Video,
      label: isVI ? 'Luồng cảm biến & Camera' : 'Sensor Feeds & LiDAR Rays'
    }
  ];

  // Currently selected zone lookup
  const activeSelectedZoneData = React.useMemo(() => {
    if (!selectedZone) return null;
    if (selectedZone.category === 'wall') {
      const w = walls.find(wall => wall.id === selectedZone.id);
      if (!w) return null;
      const lengthMeters = (Math.hypot((w.x2 - w.x1) * 0.8, (w.y2 - w.y1) * 0.6)).toFixed(2);
      return {
        category: 'wall' as const,
        id: w.id,
        name: w.name || `Virtual Wall #${walls.filter(x => x.isVirtual).findIndex(x => x.id === w.id) + 1}`,
        type: isVI ? 'Virtual Wall (Tường ảo)' : 'Virtual Wall (Barrier)',
        x1: w.x1,
        y1: w.y1,
        x2: w.x2,
        y2: w.y2,
        x: Math.min(w.x1, w.x2),
        y: Math.min(w.y1, w.y2),
        w: Math.abs(w.x2 - w.x1),
        h: Math.abs(w.y2 - w.y1),
        color: w.color || '#F43F5E',
        thickness: w.thickness || 2.5,
        lengthMeters,
        reason: isVI ? 'Vách ngăn laser ảo cấm Robot/AGV đi qua' : 'Virtual laser barrier blocking vehicle navigation',
        speedLimit: 0
      };
    }
    if (selectedZone.category === 'keepout') {
      const kz = keepoutZones.find(k => k.id === selectedZone.id);
      if (!kz) return null;
      return {
        category: 'keepout' as const,
        id: kz.id,
        name: kz.name,
        type: 'Keep-Out (Vùng cấm)',
        x: kz.x,
        y: kz.y,
        w: kz.w,
        h: kz.h,
        color: '#EF4444',
        reason: kz.reason || '100% Obstacle Avoidance',
        speedLimit: 0
      };
    }
    if (selectedZone.category === 'speed') {
      const sz = speedZones.find(s => s.id === selectedZone.id);
      if (!sz) return null;
      return {
        category: 'speed' as const,
        id: sz.id,
        name: sz.name,
        type: 'Slow Speed (Vùng giảm tốc)',
        x: sz.x,
        y: sz.y,
        w: sz.w,
        h: sz.h,
        color: '#EAB308',
        reason: `Tốc độ giới hạn: ${sz.maxSpeed}m/s`,
        speedLimit: sz.maxSpeed
      };
    }
    if (selectedZone.category === 'custom') {
      const cz = customZones.find(c => c.id === selectedZone.id);
      if (!cz) return null;
      return {
        category: 'custom' as const,
        id: cz.id,
        name: cz.name,
        type: cz.type,
        x: cz.x,
        y: cz.y,
        w: cz.w,
        h: cz.h,
        color: cz.color || '#38BDF8',
        reason: cz.reason || cz.description || 'Khu vực người dùng',
        speedLimit: cz.speedLimit || 0
      };
    }
    return null;
  }, [selectedZone, walls, keepoutZones, speedZones, customZones, isVI]);

  // Update selected zone coordinates/size directly from inspector
  const handleUpdateSelectedZoneField = (field: string, val: any) => {
    if (!selectedZone) return;
    if (selectedZone.category === 'wall') {
      setWalls(prev => prev.map(w => w.id === selectedZone.id ? { ...w, [field]: val } : w));
    } else if (selectedZone.category === 'keepout') {
      setKeepoutZones(prev => prev.map(k => k.id === selectedZone.id ? { ...k, [field]: val } : k));
    } else if (selectedZone.category === 'speed') {
      setSpeedZones(prev => prev.map(s => s.id === selectedZone.id ? { ...s, [field]: val } : s));
    } else if (selectedZone.category === 'custom') {
      setCustomZones(prev => prev.map(c => c.id === selectedZone.id ? { ...c, [field]: val } : c));
    }
  };

  // Delete currently selected zone or virtual wall
  const handleDeleteSelectedZone = () => {
    if (!selectedZone) return;
    const targetId = selectedZone.id;
    if (selectedZone.category === 'wall') {
      setWalls(prev => prev.filter(w => w.id !== targetId));
      setSelectedZone(null);
      onToast(isVI ? 'Đã xóa bức tường ảo' : 'Deleted virtual wall');
    } else if (selectedZone.category === 'keepout') {
      setKeepoutZones(prev => prev.filter(k => k.id !== targetId));
      setSelectedZone(null);
      onToast(isVI ? 'Đã xóa vùng cấm Keep-out' : 'Deleted Keep-Out Zone');
    } else if (selectedZone.category === 'speed') {
      setSpeedZones(prev => prev.filter(s => s.id !== targetId));
      setSelectedZone(null);
      onToast(isVI ? 'Đã xóa vùng giảm tốc Speed Zone' : 'Deleted Speed Zone');
    } else if (selectedZone.category === 'custom') {
      setCustomZones(prev => prev.filter(c => c.id !== targetId));
      setSelectedZone(null);
      onToast(isVI ? 'Đã xóa khu vực Custom Zone' : 'Deleted Custom Zone');
    }
  };

  // Duplicate currently selected zone
  const handleDuplicateSelectedZone = () => {
    if (!selectedZone) return;
    if (selectedZone.category === 'wall') {
      const orig = walls.find(w => w.id === selectedZone.id);
      if (!orig) return;
      const newId = `vwall_${Date.now()}`;
      const newW: WallLine = {
        ...orig,
        id: newId,
        name: `${orig.name || 'Virtual Wall'} (Copy)`,
        x1: orig.x1 + 4,
        y1: orig.y1 + 4,
        x2: orig.x2 + 4,
        y2: orig.y2 + 4
      };
      setWalls(prev => [...prev, newW]);
      setSelectedZone({ id: newId, category: 'wall' });
      onToast(isVI ? 'Đã nhân bản bức tường ảo' : 'Duplicated virtual wall');
    } else if (selectedZone.category === 'keepout') {
      const orig = keepoutZones.find(k => k.id === selectedZone.id);
      if (!orig) return;
      const newId = `kz_${Date.now()}`;
      const newK: KeepoutZone = {
        ...orig,
        id: newId,
        name: `${orig.name} (Copy)`,
        x: orig.x + 3,
        y: orig.y + 3
      };
      setKeepoutZones(prev => [...prev, newK]);
      setSelectedZone({ id: newId, category: 'keepout' });
      onToast(isVI ? 'Đã nhân bản vùng cấm' : 'Duplicated Keep-out zone');
    }
  };

  // Quick Preset Add Handlers
  const handleQuickAddVirtualWall = () => {
    const newId = `vwall_${Date.now()}`;
    const virtualCount = walls.filter(w => w.isVirtual).length + 1;
    const newW: WallLine = {
      id: newId,
      name: `Virtual Wall #${virtualCount}`,
      x1: 30 + Math.round(Math.random() * 10),
      y1: 45 + Math.round(Math.random() * 10),
      x2: 45 + Math.round(Math.random() * 10),
      y2: 45 + Math.round(Math.random() * 10),
      isVirtual: true,
      color: '#F43F5E',
      thickness: 2.5
    };
    setWalls(prev => [...prev, newW]);
    setSelectedZone({ id: newId, category: 'wall' });
    setActiveConfigTool('select');
    setActiveDrawingTool('select');
    onToast(isVI ? `Đã thêm Tường ảo hồng: ${newW.name}` : `Added Virtual Wall: ${newW.name}`);
  };

  const handleQuickAddKeepout = () => {
    const newKz: KeepoutZone = {
      id: `kz_${Date.now()}`,
      name: `FORBIDDEN-${keepoutZones.length + 1}`,
      x: 35 + Math.round(Math.random() * 10),
      y: 50 + Math.round(Math.random() * 10),
      w: 12,
      h: 8,
      reason: '100% Obstacle Avoidance'
    };
    setKeepoutZones(prev => [...prev, newKz]);
    setSelectedZone({ id: newKz.id, category: 'keepout' });
    setActiveConfigTool('select');
    setActiveDrawingTool('select');
    onToast(isVI ? `Đã thêm vùng cấm Keep-Out` : `Added Keep-Out Zone`);
  };

  const handleQuickAddSlowSpeed = () => {
    const newSz: SpeedZone = {
      id: `sz_${Date.now()}`,
      name: `Speed Zone #${speedZones.length + 1}`,
      x: 25 + Math.round(Math.random() * 15),
      y: 45 + Math.round(Math.random() * 15),
      w: 16,
      h: 10,
      maxSpeed: 0.3
    };
    setSpeedZones(prev => [...prev, newSz]);
    setSelectedZone({ id: newSz.id, category: 'speed' });
    setActiveConfigTool('select');
    setActiveDrawingTool('select');
    onToast(isVI ? `Đã thêm vùng giảm tốc 0.3m/s` : `Added Speed Limit Zone 0.3m/s`);
  };

  const handleQuickAddOneWay = () => {
    const newL: TrafficLane = {
      id: `lane_${Date.now()}`,
      name: `One-Way Flow #${trafficLanes.length + 1}`,
      x1: 22 + Math.round(Math.random() * 10),
      y1: 52 + Math.round(Math.random() * 10),
      x2: 68 + Math.round(Math.random() * 10),
      y2: 52 + Math.round(Math.random() * 10),
      direction: 'forward',
      width: 1.8
    };
    setTrafficLanes(prev => [...prev, newL]);
    onToast(isVI ? `Đã thêm làn đường 1 chiều One-Way Lane` : `Added One-Way Traffic Lane`);
  };

  const handleQuickAddStorageRack = () => {
    const newCz: CustomZone = {
      id: `cz_${Date.now()}`,
      name: `Storage Rack #${customZones.length + 1}`,
      type: 'storage',
      x: 32 + Math.round(Math.random() * 15),
      y: 48 + Math.round(Math.random() * 15),
      w: 16,
      h: 9,
      color: '#10B981',
      description: 'Automated warehouse aisle'
    };
    setCustomZones(prev => [...prev, newCz]);
    setSelectedZone({ id: newCz.id, category: 'custom' });
    setActiveConfigTool('select');
    setActiveDrawingTool('select');
    onToast(isVI ? `Đã thêm kệ chứa hàng Storage Rack` : `Added Storage Rack Zone`);
  };

  const handleCreateCustomZoneFromForm = () => {
    const newCz: CustomZone = {
      id: `cz_${Date.now()}`,
      name: formZoneName.trim() || `Zone #${customZones.length + 1}`,
      type: formZoneType,
      x: 36 + Math.round(Math.random() * 12),
      y: 44 + Math.round(Math.random() * 12),
      w: 14,
      h: 10,
      color: formZoneColor,
      description: `Khu vực ${formZoneType}`
    };
    setCustomZones(prev => [...prev, newCz]);
    setSelectedZone({ id: newCz.id, category: 'custom' });
    setActiveConfigTool('select');
    setActiveDrawingTool('select');
    onToast(isVI ? `Đã thêm khu vực mới: ${newCz.name}` : `Added new zone: ${newCz.name}`);
  };

  // Add a new patrol connection link
  const handleAddPatrolLink = () => {
    if (!newFromWp || !newToWp || newFromWp === newToWp) {
      onToast(isVI ? 'Vui lòng chọn 2 điểm khác nhau để kết nối' : 'Select 2 distinct points to connect');
      return;
    }
    if (setPatrolLinks) {
      const exists = patrolLinks.some(l => l.fromId === newFromWp && l.toId === newToWp);
      if (exists) {
        onToast(isVI ? 'Đường nối này đã tồn tại' : 'Link already exists');
        return;
      }
      setPatrolLinks(prev => [...prev, { fromId: newFromWp, toId: newToWp }]);
      onToast(isVI ? `Đã kết nối ${newFromWp} ➔ ${newToWp}` : `Linked ${newFromWp} ➔ ${newToWp}`);
    }
  };

  // Auto create a circular closed loop circuit
  const handleAutoConnectCircuit = () => {
    if (!setPatrolLinks || waypoints.length < 2) return;
    const newLinks: PatrolLink[] = [];
    for (let i = 0; i < waypoints.length; i++) {
      const nextIdx = (i + 1) % waypoints.length;
      newLinks.push({ fromId: waypoints[i].id, toId: waypoints[nextIdx].id });
    }
    setPatrolLinks(newLinks);
    onToast(isVI ? 'Đã tạo vòng lộ trình tuần tra khép kín' : 'Generated closed-loop patrol circuit');
  };

  // Quick Add new waypoint
  const handleAddNewWaypoint = () => {
    const newWpIndex = waypoints.length + 1;
    const newId = `wp-${Date.now()}`;
    const newWp: Waypoint = {
      id: newId,
      name: `WP-${newWpIndex < 10 ? '0' + newWpIndex : newWpIndex}`,
      x: 35 + Math.round(Math.random() * 25),
      y: 40 + Math.round(Math.random() * 25),
      dwellSec: 5,
      action: 'Inspection Check'
    };
    setWaypoints(prev => [...prev, newWp]);
    if (setPatrolLinks && waypoints.length > 0) {
      const lastWp = waypoints[waypoints.length - 1];
      setPatrolLinks(prev => [...prev, { fromId: lastWp.id, toId: newId }]);
    }
    if (setSelectedWaypointId) setSelectedWaypointId(newId);
    onToast(isVI ? `Đã thêm điểm tuần tra: ${newWp.name}` : `Added waypoint: ${newWp.name}`);
  };

  const handleExportMap = () => {
    const yamlData = `image: map.pgm\nresolution: ${gridResolution}\norigin: [-12.500, -8.200, 0.000]\nnegate: 0\noccupied_thresh: 0.65\nfree_thresh: 0.196\n`;
    const blob = new Blob([yamlData], { type: 'text/yaml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'slam_factory_map.yaml';
    a.click();
    URL.revokeObjectURL(url);
    onToast(isVI ? 'Đã xuất gói ROS Map (map.yaml & map.pgm)' : 'Exported ROS Map package (map.yaml & map.pgm)');
  };

  return (
    <div 
      className="flex h-full shrink-0 z-40 select-none relative"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* =========================================================================
          DRAWER / SUB-PANEL (Appears to the LEFT of the icon bar when an icon is clicked)
          ========================================================================= */}
      {activeTab && (
        <div className="w-80 min-w-[320px] max-w-[320px] bg-[#070D18]/95 backdrop-blur-xl border-l border-r border-sky-500/30 flex flex-col h-full z-30 shadow-2xl relative animate-in fade-in slide-in-from-right-4 duration-200">
          
          {/* Decorative Drag Handle on the far left edge of the subpanel */}
          <div 
            className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-2.5 h-12 bg-[#0d1c33] border border-sky-500/40 rounded-l flex items-center justify-center cursor-pointer hover:bg-sky-900/60 transition"
            onClick={() => setActiveConfigTool(null)}
            title={isVI ? "Thu gọn thanh chức năng" : "Collapse panel"}
          >
            <div className="flex flex-col space-y-1">
              <span className="w-1 h-1 rounded-full bg-sky-400"></span>
              <span className="w-1 h-1 rounded-full bg-sky-400"></span>
              <span className="w-1 h-1 rounded-full bg-sky-400"></span>
            </div>
          </div>

          {/* ==========================================
              TAB 1: ALL MAP LAYERS & OPACITY
              ========================================== */}
          {activeTab === 'layers' && (
            <div className="flex flex-col h-full overflow-y-auto custom-scrollbar p-4 space-y-5">
              
              {/* Header with Layers Icon */}
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <div className="flex items-center space-x-2 text-sky-400">
                  <Layers className="w-4 h-4" />
                  <span className="text-xs font-bold tracking-wider uppercase text-slate-100 font-mono">
                    {isVI ? 'TẤT CẢ LỚP BẢN ĐỒ & ĐỘ MỜ' : 'ALL MAP LAYERS & OPACITY'}
                  </span>
                </div>
                <button
                  onClick={() => setActiveConfigTool(null)}
                  className="text-slate-500 hover:text-slate-200 transition p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Layer Checkbox List with Colored Bullets */}
              <div className="space-y-3 font-sans text-xs">
                
                {/* 1. Occupancy Grid */}
                <label className="flex items-center justify-between text-slate-200 hover:text-white cursor-pointer py-0.5 group">
                  <div className="flex items-center space-x-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 shadow-[0_0_8px_rgba(16,185,129,0.7)]" />
                    <span className="font-medium text-slate-200 group-hover:text-white">Occupancy Grid</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showOccupancyGrid}
                    onChange={(e) => {
                      if (setShowOccupancyGrid) setShowOccupancyGrid(e.target.checked);
                      onToast(e.target.checked ? 'Đã bật Occupancy Grid' : 'Đã ẩn Occupancy Grid');
                    }}
                    className="w-4 h-4 rounded bg-[#0e1828] border-slate-700 text-sky-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-sky-500"
                  />
                </label>

                {/* 2. Virtual Walls */}
                <label className="flex items-center justify-between text-slate-200 hover:text-white cursor-pointer py-0.5 group">
                  <div className="flex items-center space-x-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 shadow-[0_0_8px_rgba(244,63,94,0.7)]" />
                    <span className="font-medium text-slate-200 group-hover:text-white">Virtual Walls (Tường ảo hồng)</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showVirtualWalls}
                    onChange={(e) => {
                      setShowVirtualWalls(e.target.checked);
                      onToast(e.target.checked ? 'Đã bật Tường ảo' : 'Đã ẩn Tường ảo');
                    }}
                    className="w-4 h-4 rounded bg-[#0e1828] border-slate-700 text-sky-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-sky-500"
                  />
                </label>

                {/* 3. Keep-Out Zones */}
                <label className="flex items-center justify-between text-slate-200 hover:text-white cursor-pointer py-0.5 group">
                  <div className="flex items-center space-x-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 shadow-[0_0_8px_rgba(251,191,36,0.7)]" />
                    <span className="font-medium text-slate-200 group-hover:text-white">Keep-Out Zones (Vùng cấm)</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showKeepoutZones}
                    onChange={(e) => {
                      setShowKeepoutZones(e.target.checked);
                      onToast(e.target.checked ? 'Đã bật Vùng cấm Keep-out' : 'Đã ẩn Vùng cấm Keep-out');
                    }}
                    className="w-4 h-4 rounded bg-[#0e1828] border-slate-700 text-sky-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-sky-500"
                  />
                </label>

                {/* 4. Traffic Lanes */}
                <label className="flex items-center justify-between text-slate-200 hover:text-white cursor-pointer py-0.5 group">
                  <div className="flex items-center space-x-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shrink-0 shadow-[0_0_8px_rgba(14,165,233,0.7)]" />
                    <span className="font-medium text-slate-200 group-hover:text-white">Traffic Lanes (Làn phân luồng)</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showLanes}
                    onChange={(e) => {
                      setShowLanes(e.target.checked);
                      onToast(e.target.checked ? 'Đã bật Làn phân luồng' : 'Đã ẩn Làn phân luồng');
                    }}
                    className="w-4 h-4 rounded bg-[#0e1828] border-slate-700 text-sky-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-sky-500"
                  />
                </label>

                {/* 5. Waypoints & Patrol Route */}
                <label className="flex items-center justify-between text-slate-200 hover:text-white cursor-pointer py-0.5 group">
                  <div className="flex items-center space-x-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shrink-0 shadow-[0_0_8px_rgba(34,211,238,0.7)]" />
                    <span className="font-medium text-slate-200 group-hover:text-white">Patrol Route & Waypoints</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showWaypoints}
                    onChange={(e) => {
                      setShowWaypoints(e.target.checked);
                      onToast(e.target.checked ? 'Đã bật Tuyến đường tuần tra' : 'Đã ẩn Tuyến đường tuần tra');
                    }}
                    className="w-4 h-4 rounded bg-[#0e1828] border-slate-700 text-sky-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-sky-500"
                  />
                </label>

                {/* 6. LiDAR Laser Rays */}
                <label className="flex items-center justify-between text-slate-200 hover:text-white cursor-pointer py-0.5 group">
                  <div className="flex items-center space-x-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-400 shrink-0 shadow-[0_0_8px_rgba(251,146,60,0.7)]" />
                    <span className="font-medium text-slate-200 group-hover:text-white">LiDAR Laser Rays (Tia quét Laser)</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showLaserRays}
                    onChange={(e) => {
                      setShowLaserRays(e.target.checked);
                      onToast(e.target.checked ? (isVI ? 'Đã bật Tia quét Laser của Robot' : 'Enabled LiDAR Laser Rays') : (isVI ? 'Đã tắt Tia quét Laser' : 'Disabled Laser Rays'));
                    }}
                    className="w-4 h-4 rounded bg-[#0e1828] border-slate-700 text-sky-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-sky-500"
                  />
                </label>
              </div>

              {/* Grid Snapping */}
              <div className="border-t border-slate-800/90 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                    GRID SNAPPING
                  </span>
                  <span className="text-[10px] font-mono font-bold bg-sky-950/80 text-sky-400 border border-sky-600/50 px-2 py-0.5 rounded">
                    {snapMode === 'snap5cm' ? 'SNAP 5CM ACTIVE' : 'FREE DRAG ACTIVE'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      setSnapMode('snap5cm');
                      onToast(isVI ? 'Đã bật bắt dính lưới ROS 5cm' : 'Enabled 5cm Grid Snap');
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center space-x-1.5 transition cursor-pointer ${
                      snapMode === 'snap5cm'
                        ? 'bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.6)] font-bold'
                        : 'bg-[#111A2B] text-slate-400 hover:text-slate-200 hover:bg-[#18243A] border border-slate-800'
                    }`}
                  >
                    <Grid className="w-3.5 h-3.5" />
                    <span>Snap 5cm</span>
                  </button>

                  <button
                    onClick={() => {
                      setSnapMode('free');
                      onToast(isVI ? 'Đã bật kéo thả tự do' : 'Enabled Free Drag');
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center space-x-1.5 transition cursor-pointer ${
                      snapMode === 'free'
                        ? 'bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.6)] font-bold'
                        : 'bg-[#111A2B] text-slate-400 hover:text-slate-200 hover:bg-[#18243A] border border-slate-800'
                    }`}
                  >
                    <Move className="w-3.5 h-3.5" />
                    <span>Free Drag</span>
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* ==========================================
              TAB 2: ZONE & VIRTUAL WALL INSPECTOR (MOUSE POINTER ICON)
              ========================================== */}
          {activeTab === 'select' && (
            <div className="flex flex-col h-full overflow-y-auto custom-scrollbar p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <div className="flex items-center space-x-2 text-sky-400">
                  <MousePointer2 className="w-4 h-4" />
                  <span className="text-xs font-bold tracking-wider uppercase text-slate-100 font-mono">
                    {isVI ? 'CHI TIẾT & CHỈNH SỬA TƯỜNG / VÙNG' : 'ZONE & WALL INSPECTOR'}
                  </span>
                </div>
                <button onClick={() => setActiveConfigTool(null)} className="text-slate-500 hover:text-slate-200 p-1">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {activeSelectedZoneData ? (
                <div className="space-y-4 animate-in fade-in duration-150">
                  
                  {/* Selected Zone Card */}
                  <div className="bg-[#0C1424] border border-sky-500/40 rounded-xl p-3.5 space-y-3.5 shadow-lg shadow-sky-950/40">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-700/60">
                        {activeSelectedZoneData.type}
                      </span>
                      <span className="w-3.5 h-3.5 rounded-full shrink-0 shadow-md ring-1 ring-white/30" style={{ backgroundColor: activeSelectedZoneData.color }} />
                    </div>

                    {/* Zone / Wall Name Input (User Requested: "có thể di chuyển đổi tên của bức tường đó") */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono uppercase text-slate-400 font-bold">
                        {activeSelectedZoneData.category === 'wall' ? (isVI ? 'Tên bức tường ảo:' : 'Virtual Wall Name:') : (isVI ? 'Tên khu vực (Zone Name):' : 'Zone Name:')}
                      </label>
                      <input
                        type="text"
                        value={activeSelectedZoneData.name}
                        onChange={(e) => handleUpdateSelectedZoneField('name', e.target.value)}
                        className="w-full bg-[#070D18] border border-slate-700 focus:border-sky-500 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none font-bold shadow-inner"
                      />
                    </div>

                    {/* Color Picker for Wall */}
                    {activeSelectedZoneData.category === 'wall' && (
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-mono uppercase text-slate-400 font-bold">
                          {isVI ? 'Màu sắc tường ảo (Phân biệt với tường LiDAR trắng):' : 'Virtual Wall Color:'}
                        </label>
                        <div className="flex items-center space-x-2">
                          {[
                            { name: 'Rose', color: '#F43F5E' },
                            { name: 'Coral Red', color: '#EF4444' },
                            { name: 'Amber', color: '#F59E0B' },
                            { name: 'Purple', color: '#A855F7' },
                            { name: 'Sky', color: '#0EA5E9' },
                            { name: 'Emerald', color: '#10B981' }
                          ].map(c => (
                            <button
                              key={c.color}
                              type="button"
                              onClick={() => handleUpdateSelectedZoneField('color', c.color)}
                              className={`w-6 h-6 rounded-full transition-transform cursor-pointer flex items-center justify-center ${
                                activeSelectedZoneData.color === c.color ? 'scale-125 ring-2 ring-white shadow-lg' : 'hover:scale-110 opacity-75 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: c.color }}
                              title={c.name}
                            >
                              {activeSelectedZoneData.color === c.color && (
                                <Check className="w-3.5 h-3.5 text-white drop-shadow-md" />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* SPECIFIC CONTROLS FOR WALL */}
                    {activeSelectedZoneData.category === 'wall' ? (
                      <div className="space-y-2.5 font-mono text-[11px]">
                        {/* Length & Status indicator */}
                        <div className="bg-[#070D18] p-2 rounded-lg border border-slate-800 flex items-center justify-between">
                          <span className="text-slate-400 text-[10px] uppercase font-bold">
                            {isVI ? 'Chiều dài tường:' : 'Wall Length:'}
                          </span>
                          <span className="text-rose-400 font-bold text-xs">
                            {activeSelectedZoneData.lengthMeters} mét
                          </span>
                        </div>

                        {/* Wall Endpoints (x1, y1) & (x2, y2) */}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="bg-[#070D18] p-2 rounded-lg border border-slate-800 space-y-1">
                            <span className="text-slate-400 text-[10px] block font-bold text-sky-400">Điểm đầu 1 (P1):</span>
                            <div className="flex items-center space-x-1.5 text-xs">
                              <span className="text-slate-500">X1:</span>
                              <input
                                type="number"
                                step="0.5"
                                value={activeSelectedZoneData.x1}
                                onChange={(e) => handleUpdateSelectedZoneField('x1', Number(e.target.value))}
                                className="w-12 bg-transparent text-white font-bold outline-none"
                              />
                              <span className="text-slate-500">Y1:</span>
                              <input
                                type="number"
                                step="0.5"
                                value={activeSelectedZoneData.y1}
                                onChange={(e) => handleUpdateSelectedZoneField('y1', Number(e.target.value))}
                                className="w-12 bg-transparent text-white font-bold outline-none"
                              />
                            </div>
                          </div>

                          <div className="bg-[#070D18] p-2 rounded-lg border border-slate-800 space-y-1">
                            <span className="text-slate-400 text-[10px] block font-bold text-sky-400">Điểm cuối 2 (P2):</span>
                            <div className="flex items-center space-x-1.5 text-xs">
                              <span className="text-slate-500">X2:</span>
                              <input
                                type="number"
                                step="0.5"
                                value={activeSelectedZoneData.x2}
                                onChange={(e) => handleUpdateSelectedZoneField('x2', Number(e.target.value))}
                                className="w-12 bg-transparent text-white font-bold outline-none"
                              />
                              <span className="text-slate-500">Y2:</span>
                              <input
                                type="number"
                                step="0.5"
                                value={activeSelectedZoneData.y2}
                                onChange={(e) => handleUpdateSelectedZoneField('y2', Number(e.target.value))}
                                className="w-12 bg-transparent text-white font-bold outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Nudge / Shift Position Buttons */}
                        <div className="bg-[#070D18] p-2 rounded-lg border border-slate-800 space-y-1.5">
                          <span className="text-slate-400 text-[10px] block uppercase font-bold">
                            {isVI ? 'Di chuyển vị trí tường (Nudge):' : 'Nudge Position:'}
                          </span>
                          <div className="grid grid-cols-4 gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                handleUpdateSelectedZoneField('x1', activeSelectedZoneData.x1! - 2);
                                handleUpdateSelectedZoneField('x2', activeSelectedZoneData.x2! - 2);
                              }}
                              className="py-1 bg-[#121B2B] hover:bg-[#1A263D] text-slate-300 rounded text-[10px] font-bold border border-slate-700"
                            >
                              ← Trái
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleUpdateSelectedZoneField('x1', activeSelectedZoneData.x1! + 2);
                                handleUpdateSelectedZoneField('x2', activeSelectedZoneData.x2! + 2);
                              }}
                              className="py-1 bg-[#121B2B] hover:bg-[#1A263D] text-slate-300 rounded text-[10px] font-bold border border-slate-700"
                            >
                              Phải →
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleUpdateSelectedZoneField('y1', activeSelectedZoneData.y1! - 2);
                                handleUpdateSelectedZoneField('y2', activeSelectedZoneData.y2! - 2);
                              }}
                              className="py-1 bg-[#121B2B] hover:bg-[#1A263D] text-slate-300 rounded text-[10px] font-bold border border-slate-700"
                            >
                              ↑ Lên
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleUpdateSelectedZoneField('y1', activeSelectedZoneData.y1! + 2);
                                handleUpdateSelectedZoneField('y2', activeSelectedZoneData.y2! + 2);
                              }}
                              className="py-1 bg-[#121B2B] hover:bg-[#1A263D] text-slate-300 rounded text-[10px] font-bold border border-slate-700"
                            >
                              Xuống ↓
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Dimensions W x H and Coordinates X, Y for 2D Area Zones */
                      <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                        <div className="bg-[#070D18] p-2 rounded-lg border border-slate-800 space-y-1">
                          <span className="text-slate-400 text-[10px] block">Rộng (W):</span>
                          <div className="flex items-center space-x-1">
                            <input
                              type="number"
                              step="0.5"
                              value={activeSelectedZoneData.w}
                              onChange={(e) => handleUpdateSelectedZoneField('w', Math.max(2, Number(e.target.value)))}
                              className="w-14 bg-transparent text-white font-bold outline-none"
                            />
                            <span className="text-slate-500 text-[10px]">%</span>
                          </div>
                        </div>

                        <div className="bg-[#070D18] p-2 rounded-lg border border-slate-800 space-y-1">
                          <span className="text-slate-400 text-[10px] block">Cao (H):</span>
                          <div className="flex items-center space-x-1">
                            <input
                              type="number"
                              step="0.5"
                              value={activeSelectedZoneData.h}
                              onChange={(e) => handleUpdateSelectedZoneField('h', Math.max(2, Number(e.target.value)))}
                              className="w-14 bg-transparent text-white font-bold outline-none"
                            />
                            <span className="text-slate-500 text-[10px]">%</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Action buttons (User requested: "và có thể xóa tường vừa mới thêm đó luôn giúp tôi") */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        onClick={handleDuplicateSelectedZone}
                        className="py-2 px-3 bg-[#111A2B] hover:bg-[#18243A] text-slate-200 border border-slate-700 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-sky-400" />
                        <span>{isVI ? 'Nhân bản' : 'Duplicate'}</span>
                      </button>

                      <button
                        onClick={handleDeleteSelectedZone}
                        className="py-2 px-3 bg-red-950/70 hover:bg-red-900/90 text-red-300 border border-red-800/90 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer shadow-sm hover:shadow-red-900/40"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-red-400" />
                        <span>{activeSelectedZoneData.category === 'wall' ? (isVI ? 'Xóa tường này' : 'Delete Wall') : (isVI ? 'Xóa vùng' : 'Delete')}</span>
                      </button>
                    </div>

                  </div>

                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center p-6 bg-[#0C1424] border border-dashed border-slate-800 rounded-xl space-y-3 my-4">
                  <div className="w-12 h-12 rounded-full bg-sky-500/10 text-sky-400 flex items-center justify-center">
                    <MousePointer2 className="w-6 h-6 animate-pulse" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-slate-200">
                      {isVI ? 'Chưa chọn khu vực / tường nào' : 'No Zone / Wall Selected'}
                    </h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {isVI 
                        ? 'Hãy nhấp chuột vào một bức tường ảo màu hồng hoặc khu vực trên bản đồ để đổi tên, di chuyển vị trí hoặc xóa.'
                        : 'Click on any pink virtual wall or zone on map to rename, drag position, or delete.'
                      }
                    </p>
                  </div>
                </div>
              )}

              {/* All Map Virtual Walls Summary List */}
              <div className="space-y-3 pt-2 border-t border-slate-800/80">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold uppercase text-slate-400 tracking-wider">
                    {isVI ? 'DANH SÁCH TƯỜNG ẢO (VIRTUAL WALLS)' : 'VIRTUAL WALLS LIST'}
                  </span>
                  <span className="text-[10px] font-mono font-bold text-rose-400 bg-rose-950/80 px-1.5 py-0.5 rounded border border-rose-800/60">
                    {walls.filter(w => w.isVirtual).length} {isVI ? 'Tường' : 'Walls'}
                  </span>
                </div>
                
                <div className="space-y-1.5">
                  {walls.filter(w => w.isVirtual).map((vw, vIdx) => (
                    <div 
                      key={vw.id}
                      onClick={() => {
                        setSelectedZone({ id: vw.id, category: 'wall' });
                        setActiveDrawingTool('select');
                      }}
                      className={`p-2 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition ${
                        selectedZone?.id === vw.id 
                          ? 'bg-rose-950/70 border-rose-500 text-white font-bold shadow-md shadow-rose-950/50' 
                          : 'bg-[#0E1728] border-slate-800 text-slate-300 hover:bg-[#15233C]'
                      }`}
                    >
                      <div className="flex items-center space-x-2 truncate">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: vw.color || '#F43F5E' }} />
                        <span className="truncate">{vw.name || `Tường ảo #${vIdx + 1}`}</span>
                      </div>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <span className="text-[10px] font-mono text-rose-400 font-semibold">
                          {(Math.hypot((vw.x2 - vw.x1) * 0.8, (vw.y2 - vw.y1) * 0.6)).toFixed(1)}m
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setWalls(prev => prev.filter(w => w.id !== vw.id));
                            if (selectedZone?.id === vw.id) setSelectedZone(null);
                            onToast(isVI ? 'Đã xóa tường ảo' : 'Deleted virtual wall');
                          }}
                          className="p-1 text-slate-500 hover:text-red-400 transition"
                          title={isVI ? 'Xóa tường này' : 'Delete wall'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {walls.filter(w => w.isVirtual).length === 0 && (
                    <div className="text-center py-3 text-slate-500 text-[11px] font-mono border border-dashed border-slate-800 rounded-lg">
                      {isVI ? 'Chưa có tường ảo nào. Nhấp "+ Thêm Tường ảo" bên dưới.' : 'No virtual walls created yet.'}
                    </div>
                  )}

                  <button
                    onClick={handleQuickAddVirtualWall}
                    className="w-full py-2 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/60 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition mt-2 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isVI ? '+ Thêm Tường ảo mới' : '+ Add New Virtual Wall'}</span>
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* ==========================================
              TAB 3: MAP DRAWING & ZONE TOOLS
              ========================================== */}
          {activeTab === 'draw' && (
            <div className="flex flex-col h-full overflow-y-auto custom-scrollbar p-4 space-y-5">
              
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <div className="flex items-center space-x-2 text-sky-400">
                  <Pencil className="w-4 h-4" />
                  <span className="text-xs font-bold tracking-wider uppercase text-slate-100 font-mono">
                    MAP DRAWING & ZONE TOOLS
                  </span>
                </div>
                <button onClick={() => setActiveConfigTool(null)} className="text-slate-500 hover:text-slate-200 p-1">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 1. SELECT ACTIVE DRAWING TOOL */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-mono uppercase text-slate-400 font-bold tracking-wider block">
                  1. SELECT ACTIVE DRAWING TOOL
                </span>

                <div className="grid grid-cols-2 gap-2">
                  
                  {/* Select & Move Button */}
                  <button
                    onClick={() => {
                      setActiveDrawingTool('select');
                      setActiveConfigTool('select');
                      onToast(isVI ? 'Đã kích hoạt: Chọn & Kéo đổi kích thước khu vực / tường' : 'Activated: Select & Move Tool');
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                      activeDrawingTool === 'select'
                        ? 'bg-[#2B7FFF] text-white shadow-lg shadow-blue-600/30 ring-1 ring-blue-400'
                        : 'bg-[#111A2B] text-slate-300 hover:text-white hover:bg-[#18243A] border border-slate-800'
                    }`}
                  >
                    <MousePointer2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Select & Edit</span>
                  </button>

                  {/* Virtual Wall */}
                  <button
                    onClick={() => {
                      setActiveDrawingTool('wall');
                      onToast(isVI ? 'Đã chọn công cụ Vẽ tường ảo (Kéo trên bản đồ để tạo)' : 'Selected: Virtual Wall Tool (Drag to draw)');
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                      activeDrawingTool === 'wall'
                        ? 'bg-[#2B7FFF] text-white shadow-lg shadow-blue-600/30 ring-1 ring-blue-400'
                        : 'bg-[#111A2B] text-slate-300 hover:text-white hover:bg-[#18243A] border border-slate-800'
                    }`}
                  >
                    <CornerDownRight className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span className="truncate">Virtual Wall</span>
                  </button>

                  {/* Waypoint Adder */}
                  <button
                    onClick={() => {
                      setActiveDrawingTool('waypoint');
                      onToast(isVI ? 'Đã chọn: Nhấp vào bản đồ để thêm điểm tuần tra' : 'Selected: Click map to place Waypoint');
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                      activeDrawingTool === 'waypoint'
                        ? 'bg-[#2B7FFF] text-white shadow-lg shadow-blue-600/30 ring-1 ring-blue-400'
                        : 'bg-[#111A2B] text-slate-300 hover:text-white hover:bg-[#18243A] border border-slate-800'
                    }`}
                  >
                    <Target className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="truncate">+ Waypoint</span>
                  </button>

                  {/* Keep-Out Zone */}
                  <button
                    onClick={() => {
                      setActiveDrawingTool('keepout');
                      onToast(isVI ? 'Đã chọn công cụ Vẽ vùng cấm Keep-out' : 'Selected: Keep-Out Zone Tool');
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                      activeDrawingTool === 'keepout'
                        ? 'bg-[#2B7FFF] text-white shadow-lg shadow-blue-600/30 ring-1 ring-blue-400'
                        : 'bg-[#111A2B] text-slate-300 hover:text-white hover:bg-[#18243A] border border-slate-800'
                    }`}
                  >
                    <ShieldBan className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    <span className="truncate">Keep-Out Zone</span>
                  </button>

                  {/* Custom Zone */}
                  <button
                    onClick={() => {
                      setActiveDrawingTool('custom');
                      onToast(isVI ? 'Đã chọn công cụ Vẽ Custom Zone' : 'Selected: Custom Zone Tool');
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                      activeDrawingTool === 'custom'
                        ? 'bg-[#2B7FFF] text-white shadow-lg shadow-blue-600/30 ring-1 ring-blue-400'
                        : 'bg-[#111A2B] text-slate-300 hover:text-white hover:bg-[#18243A] border border-slate-800'
                    }`}
                  >
                    <Square className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">Custom Zone</span>
                  </button>

                  {/* Metric Ruler */}
                  <button
                    onClick={() => {
                      setActiveDrawingTool('ruler');
                      onToast(isVI ? 'Đã chọn Thước đo khoảng cách (Metric Ruler)' : 'Selected: Metric Ruler');
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                      activeDrawingTool === 'ruler'
                        ? 'bg-[#2B7FFF] text-white shadow-lg shadow-blue-600/30 ring-1 ring-blue-400'
                        : 'bg-[#111A2B] text-slate-300 hover:text-white hover:bg-[#18243A] border border-slate-800'
                    }`}
                  >
                    <Ruler className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">Metric Ruler</span>
                  </button>

                  {/* Eraser Tool */}
                  <button
                    onClick={() => {
                      setActiveDrawingTool('eraser');
                      onToast(isVI ? 'Đã chọn công cụ Tẩy / Xóa (Nhấp vào tường hoặc vùng để xóa)' : 'Selected: Eraser Tool');
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer col-span-2 ${
                      activeDrawingTool === 'eraser'
                        ? 'bg-[#2B7FFF] text-white shadow-lg shadow-blue-600/30 ring-1 ring-blue-400'
                        : 'bg-[#111A2B] text-slate-300 hover:text-white hover:bg-[#18243A] border border-slate-800'
                    }`}
                  >
                    <Eraser className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span className="truncate">{isVI ? 'Công cụ Tẩy / Xóa (Click để xóa)' : 'Eraser Tool (Click to delete)'}</span>
                  </button>

                </div>
              </div>

              {/* 2. QUICK ADD PRESET ZONES */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-mono uppercase text-slate-400 font-bold tracking-wider block">
                  2. QUICK ADD PRESET ZONES & WALLS
                </span>

                <div className="grid grid-cols-2 gap-2">
                  
                  {/* Virtual Wall (Rose) */}
                  <button
                    onClick={handleQuickAddVirtualWall}
                    className="bg-[#2D141E] hover:bg-[#3D1A29] border border-rose-900/60 p-2.5 rounded-xl text-left transition cursor-pointer active:scale-98 group shadow-sm"
                  >
                    <div className="flex items-center space-x-1.5 text-rose-400 text-xs font-bold">
                      <CornerDownRight className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Virtual Wall</span>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      {isVI ? 'Tường ảo laser' : 'Laser barrier'}
                    </span>
                  </button>

                  {/* Keep-Out (Red) */}
                  <button
                    onClick={handleQuickAddKeepout}
                    className="bg-[#2D161A] hover:bg-[#3D1E24] border border-red-900/60 p-2.5 rounded-xl text-left transition cursor-pointer active:scale-98 group shadow-sm"
                  >
                    <div className="flex items-center space-x-1.5 text-red-400 text-xs font-bold">
                      <ShieldBan className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Keep-Out</span>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      100% Avoidance
                    </span>
                  </button>

                  {/* Slow Speed (Yellow/Orange) */}
                  <button
                    onClick={handleQuickAddSlowSpeed}
                    className="bg-[#2D2314] hover:bg-[#3D301A] border border-amber-900/60 p-2.5 rounded-xl text-left transition cursor-pointer active:scale-98 group shadow-sm"
                  >
                    <div className="flex items-center space-x-1.5 text-amber-400 text-xs font-bold">
                      <Gauge className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Slow Speed</span>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Capped 0.3m/s
                    </span>
                  </button>

                  {/* One-Way Lane (Blue) */}
                  <button
                    onClick={handleQuickAddOneWay}
                    className="bg-[#122238] hover:bg-[#1A3150] border border-sky-900/60 p-2.5 rounded-xl text-left transition cursor-pointer active:scale-98 group shadow-sm"
                  >
                    <div className="flex items-center space-x-1.5 text-sky-400 text-xs font-bold">
                      <Compass className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">One-Way Lane</span>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Traffic flow
                    </span>
                  </button>
                </div>
              </div>

              {/* 3. CUSTOM ZONE CREATION FORM */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-mono uppercase text-slate-400 font-bold tracking-wider block">
                  3. CUSTOM ZONE CREATION FORM
                </span>

                <div className="bg-[#0C1424] border border-slate-800 rounded-xl p-3.5 space-y-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-slate-400 font-bold">
                      Zone Name
                    </label>
                    <input
                      type="text"
                      value={formZoneName}
                      onChange={(e) => setFormZoneName(e.target.value)}
                      placeholder="Zone D - Assembly"
                      className="w-full bg-[#070D18] border border-slate-700 focus:border-sky-500 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <label className="text-[10px] font-mono uppercase text-slate-400 font-bold">
                        Zone Type
                      </label>
                      <select
                        value={formZoneType}
                        onChange={(e) => setFormZoneType(e.target.value as ZoneType)}
                        className="w-full bg-[#070D18] border border-slate-700 focus:border-sky-500 rounded-lg px-2 py-1.5 text-xs text-white outline-none cursor-pointer"
                      >
                        <option value="restricted">Restricted</option>
                        <option value="slow_speed">Caution (Speed Limit)</option>
                        <option value="workstation">Workstation</option>
                        <option value="storage">Storage Rack</option>
                        <option value="charging">Charging Bay</option>
                        <option value="custom">Custom</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-mono uppercase text-slate-400 font-bold">
                        Color
                      </label>
                      <input
                        type="color"
                        value={formZoneColor}
                        onChange={(e) => setFormZoneColor(e.target.value)}
                        className="w-full h-8 bg-transparent cursor-pointer rounded border border-slate-700 p-0.5"
                      />
                    </div>
                  </div>

                  <button
                    onClick={handleCreateCustomZoneFromForm}
                    className="w-full py-2.5 bg-[#2B7FFF] hover:bg-[#206FE8] text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-2 transition shadow-lg shadow-blue-600/30 cursor-pointer active:scale-98 mt-1"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Add Zone to Map</span>
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* =========================================================================
              TAB 4: PATROL ROUTE BUILDER & SMART OBSTACLE AVOIDANCE (USER REQUIREMENT)
              ========================================================================= */}
          {activeTab === 'patrol' && (
            <div className="flex flex-col h-full overflow-y-auto custom-scrollbar p-4 space-y-4">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <div className="flex items-center space-x-2 text-cyan-400">
                  <Route className="w-4 h-4" />
                  <span className="text-xs font-bold tracking-wider uppercase text-slate-100 font-mono">
                    {isVI ? 'TẠO LỘ TRÌNH TUẦN TRA & TRÁNH TƯỜNG' : 'PATROL ROUTE & AUTO-BYPASS'}
                  </span>
                </div>
                <button onClick={() => setActiveConfigTool(null)} className="text-slate-500 hover:text-slate-200 p-1">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 1. AUTO-BYPASS OBSTACLE TOGGLE (Core User Requirement) */}
              <div className="bg-[#0C1A2E] border border-cyan-500/40 rounded-xl p-3 space-y-2 shadow-lg shadow-cyan-950/40">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Zap className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="text-xs font-bold text-slate-100">
                      {isVI ? 'Tự động tránh Tường & Vùng cấm' : 'Auto Bypass Obstacle Walls'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={autoBypassObstacles}
                    onChange={(e) => {
                      if (setAutoBypassObstacles) setAutoBypassObstacles(e.target.checked);
                      onToast(e.target.checked 
                        ? (isVI ? '⚡ Đã BẬT tính toán tự động tránh tường qua cửa' : 'Enabled Auto-Bypass via Doorways')
                        : (isVI ? 'Đã tắt tự động tránh tường' : 'Disabled Auto-Bypass')
                      );
                    }}
                    className="w-4 h-4 rounded bg-[#0e1828] border-slate-700 text-cyan-500 focus:ring-0 cursor-pointer accent-cyan-500"
                  />
                </div>
                <p className="text-[11px] text-cyan-200/80 leading-relaxed font-sans">
                  {isVI 
                    ? 'Khi nối 2 điểm mà đường thẳng bị dính tường hoặc vùng cấm, hệ thống tự động tìm đường tối ưu qua các cánh cửa phòng và hành lang để không bị kẹt.'
                    : 'When connecting points through walls or keep-out zones, the engine automatically calculates the optimal path through doorways and corridors.'
                  }
                </p>
              </div>

              {/* 2. SIMULATION CONTROLS */}
              <div className="bg-[#0C1424] border border-slate-800 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold uppercase text-slate-400 tracking-wider">
                    {isVI ? 'MÔ PHỎNG LỘ TRÌNH ROBOT' : 'PATROL SIMULATION'}
                  </span>
                  <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800/60">
                    {isSimulatingPatrol ? 'RUNNING' : 'STANDBY'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      if (setIsSimulatingPatrol) {
                        setIsSimulatingPatrol(prev => !prev);
                        onToast(!isSimulatingPatrol ? (isVI ? '▶ Bắt đầu mô phỏng Robot đi tuần tra' : 'Started Robot Patrol Simulation') : (isVI ? '⏸ Đã tạm dừng mô phỏng' : 'Paused Simulation'));
                      }
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer ${
                      isSimulatingPatrol
                        ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/40'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/30'
                    }`}
                  >
                    {isSimulatingPatrol ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isSimulatingPatrol ? (isVI ? 'Tạm dừng' : 'Pause') : (isVI ? 'Mô phỏng' : 'Simulate')}</span>
                  </button>

                  <button
                    onClick={handleAutoConnectCircuit}
                    className="py-2 px-3 bg-[#121B2B] hover:bg-[#18243A] text-sky-300 border border-slate-700 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
                    <span>{isVI ? 'Nối vòng lặp' : 'Loop Circuit'}</span>
                  </button>
                </div>
              </div>

              {/* 3. WAYPOINTS LIST & ADDER */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold uppercase text-slate-400 tracking-wider">
                    {isVI ? 'CÁC ĐIỂM TUẦN TRA (WAYPOINTS)' : 'WAYPOINTS LIST'}
                  </span>
                  <span className="text-[10px] font-mono font-bold text-cyan-400 bg-cyan-950/80 px-1.5 py-0.5 rounded border border-cyan-800/60">
                    {waypoints.length} Điểm
                  </span>
                </div>

                <div className="space-y-2">
                  {waypoints.map((wp, idx) => {
                    const isSelected = selectedWaypointId === wp.id;
                    return (
                      <div 
                        key={wp.id}
                        onClick={() => {
                          if (setSelectedWaypointId) setSelectedWaypointId(wp.id);
                        }}
                        className={`p-2.5 rounded-xl border text-xs space-y-2 cursor-pointer transition ${
                          isSelected 
                            ? 'bg-cyan-950/60 border-cyan-500 text-white shadow-md' 
                            : 'bg-[#0E1728] border-slate-800 text-slate-300 hover:bg-[#15233C]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <span className="w-5 h-5 rounded-full bg-cyan-600 text-white font-mono font-bold flex items-center justify-center text-[10px] shadow-sm">
                              {idx + 1}
                            </span>
                            <span className="font-bold text-white">{wp.name}</span>
                          </div>
                          <div className="flex items-center space-x-1.5">
                            <span className="text-[10px] font-mono text-cyan-400">
                              X:{wp.x}% Y:{wp.y}%
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setWaypoints(prev => prev.filter(w => w.id !== wp.id));
                                if (setPatrolLinks) {
                                  setPatrolLinks(prev => prev.filter(l => l.fromId !== wp.id && l.toId !== wp.id));
                                }
                                onToast(isVI ? `Đã xóa ${wp.name}` : `Deleted ${wp.name}`);
                              }}
                              className="p-1 text-slate-500 hover:text-red-400 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Inline Waypoint settings when selected */}
                        {isSelected && (
                          <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-[11px] font-mono">
                            <div>
                              <span className="text-slate-500 text-[10px] block">Dwell Time:</span>
                              <div className="flex items-center space-x-1">
                                <input
                                  type="number"
                                  value={wp.dwellSec}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    setWaypoints(prev => prev.map(w => w.id === wp.id ? { ...w, dwellSec: val } : w));
                                  }}
                                  className="w-12 bg-[#070D18] border border-slate-700 rounded px-1.5 py-0.5 text-white"
                                />
                                <span className="text-slate-500">giây</span>
                              </div>
                            </div>
                            <div>
                              <span className="text-slate-500 text-[10px] block">Nhiệm vụ:</span>
                              <input
                                type="text"
                                value={wp.action}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setWaypoints(prev => prev.map(w => w.id === wp.id ? { ...w, action: val } : w));
                                }}
                                className="w-full bg-[#070D18] border border-slate-700 rounded px-1.5 py-0.5 text-white"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <button
                    onClick={handleAddNewWaypoint}
                    className="w-full py-2 bg-cyan-950/40 hover:bg-cyan-900/60 text-cyan-300 border border-cyan-800/60 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isVI ? '+ Thêm điểm tuần tra mới' : '+ Add Waypoint'}</span>
                  </button>
                </div>
              </div>

              {/* 4. CONNECT TWO WAYPOINTS FORM (User Requirement: "có thể chọn điểm nào nối với điểm nào luôn") */}
              <div className="bg-[#0C1424] border border-slate-800 rounded-xl p-3.5 space-y-3">
                <span className="text-[11px] font-mono uppercase text-slate-400 font-bold tracking-wider block">
                  {isVI ? 'NỐI 2 ĐIỂM TUẦN TRA' : 'CONNECT TWO WAYPOINTS'}
                </span>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-slate-400 uppercase">Điểm xuất phát:</label>
                    <select
                      value={newFromWp}
                      onChange={(e) => setNewFromWp(e.target.value)}
                      className="w-full bg-[#070D18] border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs"
                    >
                      <option value="">-- Chọn điểm A --</option>
                      {waypoints.map(w => (
                        <option key={w.id} value={w.id}>{w.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-slate-400 uppercase">Điểm đến:</label>
                    <select
                      value={newToWp}
                      onChange={(e) => setNewToWp(e.target.value)}
                      className="w-full bg-[#070D18] border border-slate-700 rounded-lg px-2 py-1.5 text-white text-xs"
                    >
                      <option value="">-- Chọn điểm B --</option>
                      {waypoints.map(w => (
                        <option key={w.id} value={w.id}>{w.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  onClick={handleAddPatrolLink}
                  className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition shadow-lg shadow-blue-600/30 cursor-pointer"
                >
                  <Route className="w-3.5 h-3.5" />
                  <span>{isVI ? '🔗 Tạo đường nối giữa 2 điểm' : '🔗 Create Connection Link'}</span>
                </button>
              </div>

              {/* 5. DOORWAYS ON MAP (User Requirement: "các cái phòng thêm chỗ trống hiển thị cánh cửa cho robot có đường vào") */}
              <div className="bg-[#0C1424] border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 text-emerald-400 text-xs font-bold">
                    <DoorOpen className="w-4 h-4" />
                    <span>{isVI ? 'Cánh cửa phòng lưu thông' : 'Room Entrance Doorways'}</span>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950 px-1.5 py-0.5 rounded">
                    {FACTORY_DOORWAYS.length} Cửa mở
                  </span>
                </div>
                <div className="space-y-1 text-[11px] font-mono text-slate-300">
                  {FACTORY_DOORWAYS.map(door => (
                    <div key={door.id} className="flex justify-between items-center py-1 border-b border-slate-800/60 last:border-none">
                      <span className="text-slate-300">🚪 {door.name}</span>
                      <span className="text-emerald-400 text-[10px] font-bold">Clear (Rộng {door.width * 0.48}m)</span>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}

          {/* ==========================================
              TAB 5: MAP BOUNDS & METRICS
              ========================================== */}
          {activeTab === 'map' && (
            <div className="flex flex-col h-full overflow-y-auto custom-scrollbar p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <div className="flex items-center space-x-2 text-sky-400">
                  <MapIcon className="w-4 h-4" />
                  <span className="text-xs font-bold tracking-wider uppercase text-slate-100 font-mono">
                    {isVI ? 'THUỘC TÍNH BẢN ĐỒ ROS' : 'MAP BOUNDS & METRICS'}
                  </span>
                </div>
                <button onClick={() => setActiveConfigTool(null)} className="text-slate-500 hover:text-slate-200 p-1">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="bg-[#0C1424] border border-slate-800 rounded-xl p-3.5 space-y-2.5 font-mono text-xs">
                <div className="flex justify-between py-1 border-b border-slate-800/60">
                  <span className="text-slate-400">Resolution:</span>
                  <span className="text-sky-400 font-bold">0.05 m/pixel (5cm)</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/60">
                  <span className="text-slate-400">Dimensions:</span>
                  <span className="text-white font-bold">48.2m × 36.4m</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/60">
                  <span className="text-slate-400">Origin (X, Y, Yaw):</span>
                  <span className="text-white">[-12.5, -8.2, 0.0]</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">Total Waypoints:</span>
                  <span className="text-sky-400 font-bold">{waypoints.length} nodes</span>
                </div>
              </div>

              <button
                onClick={handleExportMap}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-2 transition shadow-lg shadow-emerald-900/30 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isVI ? 'Xuất Bản đồ ROS2 (YAML + PGM)' : 'Export ROS2 Map (YAML + PGM)'}</span>
              </button>
            </div>
          )}

          {/* ==========================================
              TAB 6: SLAM ALGORITHM TUNING
              ========================================== */}
          {activeTab === 'tuning' && (
            <div className="flex flex-col h-full overflow-y-auto custom-scrollbar p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <div className="flex items-center space-x-2 text-sky-400">
                  <Sliders className="w-4 h-4" />
                  <span className="text-xs font-bold tracking-wider uppercase text-slate-100 font-mono">
                    {isVI ? 'CẤU HÌNH THUẬT TOÁN SLAM' : 'SLAM ALGORITHM TUNING'}
                  </span>
                </div>
                <button onClick={() => setActiveConfigTool(null)} className="text-slate-500 hover:text-slate-200 p-1">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-3 font-sans text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Scan Matcher Method:</label>
                  <select 
                    value={scanMatcher}
                    onChange={(e) => setScanMatcher(e.target.value)}
                    className="w-full bg-[#070D18] border border-slate-700 rounded-lg p-2 text-white focus:border-sky-500 outline-none"
                  >
                    <option>Correlative Scan Matcher (CSM)</option>
                    <option>Ceres Non-Linear Solver</option>
                    <option>Iterative Closest Point (ICP)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">LiDAR Max Range (m):</span>
                    <span className="text-sky-400 font-mono font-bold">{maxRange.toFixed(1)}m</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="50"
                    step="0.5"
                    value={maxRange}
                    onChange={(e) => setMaxRange(Number(e.target.value))}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">Loop Closure Threshold:</span>
                    <span className="text-sky-400 font-mono font-bold">{loopClosureScore.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.3"
                    max="0.95"
                    step="0.05"
                    value={loopClosureScore}
                    onChange={(e) => setLoopClosureScore(Number(e.target.value))}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ==========================================
              TAB 7: SENSORS & LIDAR FEEDS
              ========================================== */}
          {activeTab === 'sensors' && (
            <div className="flex flex-col h-full overflow-y-auto custom-scrollbar p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <div className="flex items-center space-x-2 text-sky-400">
                  <Video className="w-4 h-4" />
                  <span className="text-xs font-bold tracking-wider uppercase text-slate-100 font-mono">
                    {isVI ? 'LUỒNG CẢM BIẾN & CAMERA' : 'SENSORS & CAMERA FEEDS'}
                  </span>
                </div>
                <button onClick={() => setActiveConfigTool(null)} className="text-slate-500 hover:text-slate-200 p-1">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="bg-[#0C1424] p-3 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-200">LiDAR 360° RPLidar S2</span>
                    <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950 px-1.5 py-0.5 rounded">ONLINE</span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono space-y-0.5">
                    <div>Rate: 25.0 Hz (18,400 pts/s)</div>
                    <div>FOV: 360° Horizontal</div>
                    <div>Laser Safety: Class 1 FDA</div>
                  </div>
                </div>

                <div className="bg-[#0C1424] p-3 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-200">Depth Camera RealSense D435i</span>
                    <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950 px-1.5 py-0.5 rounded">30 FPS</span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono space-y-0.5">
                    <div>RGB: 1920x1080 @ 30fps</div>
                    <div>Depth: 1280x720 active IR</div>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      )}

      {/* =========================================================================
          RIGHTMOST VERTICAL ICON STRIP (Permanent 52px width)
          ========================================================================= */}
      <div className="w-[52px] bg-[#0A0F1A] border-l border-slate-800/90 flex flex-col items-center py-3 space-y-2.5 z-40 shrink-0 select-none shadow-2xl">
        {navIcons.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleIconClick(item.id)}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all relative group cursor-pointer ${
                isActive 
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/40 ring-2 ring-blue-400/50' 
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
              }`}
              title={item.label}
            >
              <Icon className="w-4 h-4" />
              
              {/* Tooltip on hover */}
              <div className="fixed right-16 hidden group-hover:flex items-center z-50 bg-slate-900 text-white px-2.5 py-1 rounded-md text-[11px] font-medium shadow-xl whitespace-nowrap pointer-events-none border border-slate-700 animate-in fade-in duration-150">
                {item.label}
              </div>
            </button>
          );
        })}
      </div>

    </div>
  );
};
