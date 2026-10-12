import { useAppTranslation } from '../../../i18n';
import React, { useState, useRef, useMemo, useCallback } from 'react';
import { 
  Bot, 
  BatteryCharging, 
  Target, 
  Move
} from 'lucide-react';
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
  PatrolLink
} from '../types';
import { calculateSmartPatrolPath, PathSegmentResult } from '../utils/slamPathfinding';

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'move';

interface SlamCanvasProps {
  topTab: 'monitor' | 'configure';
  activeConfigTool: string | null;
  setActiveConfigTool?: (tool: any) => void;
  activeDrawingTool: string;
  selectedZone: SelectedZoneTarget | null;
  setSelectedZone: (target: SelectedZoneTarget | null) => void;
  // Layers toggles
  showOccupancyGrid?: boolean;
  showLaserRays?: boolean; // Kept optional for backward compatibility (laser ray fans removed)
  showPointClouds: boolean; // Structural walls layer
  showKeepoutZones: boolean;
  showSpeedZones: boolean;
  showLanes: boolean;
  showWaypoints: boolean;
  showAnnotations: boolean;
  showPoiPins?: boolean;
  showDocks: boolean;
  showVehicles: boolean;
  // Map Data
  walls: WallLine[];
  setWalls?: React.Dispatch<React.SetStateAction<WallLine[]>>;
  pointCloudDots?: { x: number; y: number; opacity: number }[];
  keepoutZones: KeepoutZone[];
  setKeepoutZones?: React.Dispatch<React.SetStateAction<KeepoutZone[]>>;
  speedZones: SpeedZone[];
  setSpeedZones?: React.Dispatch<React.SetStateAction<SpeedZone[]>>;
  customZones: CustomZone[];
  setCustomZones?: React.Dispatch<React.SetStateAction<CustomZone[]>>;
  trafficLanes: TrafficLane[];
  setTrafficLanes?: React.Dispatch<React.SetStateAction<TrafficLane[]>>;
  waypoints: Waypoint[];
  setWaypoints?: React.Dispatch<React.SetStateAction<Waypoint[]>>;
  patrolLinks?: PatrolLink[];
  setPatrolLinks?: React.Dispatch<React.SetStateAction<PatrolLink[]>>;
  autoBypassObstacles?: boolean;
  selectedWaypointId?: string | null;
  setSelectedWaypointId?: (id: string | null) => void;
  annotations: TextAnnotation[];
  setAnnotations?: React.Dispatch<React.SetStateAction<TextAnnotation[]>>;
  dockStations: DockStation[];
  setDockStations?: React.Dispatch<React.SetStateAction<DockStation[]>>;
  robotPose: { x: number; y: number; heading: number; speed: number };
  agvPose?: { x: number; y: number; heading: number };
  // Pan & Zoom
  panOffset: { x: number; y: number };
  zoomLevel: number;
  mapRotation: number;
  isDragging: boolean;
  // Interactive Tools
  navGoal: { x: number; y: number; heading: number } | null;
  setNavGoal?: (goal: { x: number; y: number; heading: number } | null) => void;
  rulerPoints: { x: number; y: number }[];
  setRulerPoints: React.Dispatch<React.SetStateAction<{ x: number; y: number }[]>>;
  activeFloatingTool?: 'none' | 'ruler' | 'target';
  setActiveFloatingTool?: (tool: 'none' | 'ruler' | 'target') => void;
  onToast: (msg: string) => void;
}

export const SlamCanvas: React.FC<SlamCanvasProps> = ({
  topTab,
  activeDrawingTool,
  selectedZone,
  setSelectedZone,
  showOccupancyGrid = true,
  showPointClouds = true,
  showKeepoutZones = true,
  showSpeedZones = true,
  showLanes = true,
  showWaypoints = true,
  showAnnotations = true,
  showDocks = true,
  showVehicles = true,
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
  autoBypassObstacles = true,
  selectedWaypointId,
  setSelectedWaypointId,
  dockStations,
  robotPose,
  panOffset,
  zoomLevel,
  mapRotation,
  isDragging,
  navGoal,
  setNavGoal,
  rulerPoints,
  setRulerPoints,
  activeFloatingTool = 'none',
  setActiveFloatingTool,
  onToast
}) => {
  const { isVI } = useAppTranslation();
  const canvasRef = useRef<HTMLDivElement>(null);

  // Dragging/resizing state for walls/zones/waypoints
  const [dragAction, setDragAction] = useState<{
    type: 'resize' | 'move' | 'wall_p1' | 'wall_p2' | 'wall_move' | 'waypoint_move';
    handle?: ResizeHandle;
    targetId: string;
    category: 'keepout' | 'speed' | 'custom' | 'wall' | 'waypoint';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    wallP1?: { x: number; y: number };
    wallP2?: { x: number; y: number };
  } | null>(null);

  // In-progress creation state
  const [drawingState, setDrawingState] = useState<{
    tool: string;
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  } | null>(null);

  // Helper to convert mouse event to canvas percentage coords (0 - 100)
  const getCanvasCoords = useCallback((e: React.MouseEvent | MouseEvent) => {
    if (!canvasRef.current) return { x: 50, y: 50 };
    const rect = canvasRef.current.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;
    const clampedX = Math.max(0, Math.min(100, rawX));
    const clampedY = Math.max(0, Math.min(100, rawY));
    return {
      x: Math.round(clampedX * 10) / 10,
      y: Math.round(clampedY * 10) / 10
    };
  }, []);

  // Selected Zone Details
  const selectedZoneData = useMemo(() => {
    if (!selectedZone) return null;
    if (selectedZone.category === 'wall') {
      const w = walls.find(wall => wall.id === selectedZone.id);
      return w ? { ...w, category: 'wall' as const } : null;
    }
    if (selectedZone.category === 'keepout') {
      const z = keepoutZones.find(k => k.id === selectedZone.id);
      return z ? { ...z, category: 'keepout' as const, color: '#EF4444' } : null;
    }
    if (selectedZone.category === 'speed') {
      const z = speedZones.find(s => s.id === selectedZone.id);
      return z ? { ...z, category: 'speed' as const, color: '#EAB308' } : null;
    }
    if (selectedZone.category === 'custom') {
      const z = customZones.find(c => c.id === selectedZone.id);
      return z ? { ...z, category: 'custom' as const, color: z.color || '#38BDF8' } : null;
    }
    return null;
  }, [selectedZone, walls, keepoutZones, speedZones, customZones]);

  // Patrol Path Segments calculation
  const computedPatrolPaths = useMemo<PathSegmentResult[]>(() => {
    if (!showWaypoints || waypoints.length < 2) return [];

    const effectiveLinks: Array<{ fromId: string; toId: string }> = [];
    if (patrolLinks && patrolLinks.length > 0) {
      effectiveLinks.push(...patrolLinks);
    } else {
      for (let i = 0; i < waypoints.length; i++) {
        const nextIdx = (i + 1) % waypoints.length;
        effectiveLinks.push({ fromId: waypoints[i].id, toId: waypoints[nextIdx].id });
      }
    }

    const results: PathSegmentResult[] = [];
    for (const link of effectiveLinks) {
      const fromWp = waypoints.find(w => w.id === link.fromId);
      const toWp = waypoints.find(w => w.id === link.toId);
      if (fromWp && toWp) {
        const segment = calculateSmartPatrolPath(fromWp, toWp, walls, keepoutZones, autoBypassObstacles);
        results.push(segment);
      }
    }
    return results;
  }, [showWaypoints, waypoints, patrolLinks, walls, keepoutZones, autoBypassObstacles]);

  // Click handler on canvas
  const onCanvasClick = useCallback((e: React.MouseEvent) => {
    const coords = getCanvasCoords(e);

    // Floating Ruler Mode
    if (activeFloatingTool === 'ruler') {
      setRulerPoints(prev => {
        if (prev.length >= 2) return [coords];
        const next = [...prev, coords];
        if (next.length === 2) {
          const distM = (Math.hypot((next[1].x - next[0].x) * 0.88, (next[1].y - next[0].y) * 0.55)).toFixed(2);
          onToast(isVI ? `📏 Khoảng cách thực tế: ${distM} m` : `📏 Distance measured: ${distM} m`);
        }
        return next;
      });
      return;
    }

    // Floating 2D Nav Goal Mode
    if (activeFloatingTool === 'target') {
      if (setNavGoal) {
        setNavGoal({ x: coords.x, y: coords.y, heading: 0 });
        onToast(isVI ? `🎯 Đã đặt mục tiêu 2D Nav Goal tại (${coords.x.toFixed(1)}%, ${coords.y.toFixed(1)}%)` : `🎯 Target Pose set at (${coords.x.toFixed(1)}%, ${coords.y.toFixed(1)}%)`);
      }
      return;
    }

    // Configure Waypoint Tool
    if (topTab === 'configure' && activeDrawingTool === 'waypoint' && setWaypoints) {
      const newWpId = `wp-${Date.now().toString().slice(-4)}`;
      const newWp: Waypoint = {
        id: newWpId,
        name: `WP-${String(waypoints.length + 1).padStart(2, '0')}`,
        x: coords.x,
        y: coords.y,
        dwellSec: 5,
        action: 'Patrol Check'
      };
      setWaypoints([...waypoints, newWp]);
      if (setSelectedWaypointId) setSelectedWaypointId(newWpId);
      onToast(isVI ? `📍 Đã thêm điểm tuần tra: ${newWp.name}` : `📍 Added Waypoint: ${newWp.name}`);
      return;
    }

    // Deselect if clicked empty area in Configure mode
    if (topTab === 'configure' && activeDrawingTool === 'select' && !dragAction) {
      setSelectedZone(null);
      if (setSelectedWaypointId) setSelectedWaypointId(null);
    }
  }, [
    activeFloatingTool, 
    topTab, 
    activeDrawingTool, 
    dragAction, 
    getCanvasCoords, 
    setRulerPoints, 
    setNavGoal, 
    waypoints, 
    setWaypoints, 
    setSelectedWaypointId, 
    setSelectedZone, 
    onToast, 
    isVI
  ]);

  // Mouse Down for interactive creation
  const handleCanvasMouseDown = useCallback((e: React.MouseEvent) => {
    if (topTab !== 'configure' || activeFloatingTool !== 'none') return;

    if (['wall', 'vwall', 'keepout', 'speed', 'custom', 'lane'].includes(activeDrawingTool)) {
      e.stopPropagation();
      const coords = getCanvasCoords(e);
      setDrawingState({
        tool: activeDrawingTool,
        startX: coords.x,
        startY: coords.y,
        currentX: coords.x,
        currentY: coords.y
      });
    }
  }, [topTab, activeFloatingTool, activeDrawingTool, getCanvasCoords]);

  // Click on a Zone/Wall
  const handleZoneClick = useCallback((e: React.MouseEvent, id: string, category: 'keepout' | 'speed' | 'custom' | 'wall') => {
    e.stopPropagation();
    if (topTab === 'configure') {
      setSelectedZone({ id, category });
      if (setSelectedWaypointId) setSelectedWaypointId(null);
    }
  }, [topTab, setSelectedZone, setSelectedWaypointId]);

  // Smooth Bezier curved trajectory path for Waypoints
  const svgPathD = useMemo(() => {
    if (!showWaypoints || waypoints.length < 2) return '';
    const pts = waypoints;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      const midX = (curr.x + next.x) / 2;
      const midY = (curr.y + next.y) / 2;
      d += ` Q ${curr.x} ${curr.y}, ${midX} ${midY}`;
    }
    d += ` T ${pts[0].x} ${pts[0].y}`;
    return d;
  }, [showWaypoints, waypoints]);

  return (
    <div
      ref={canvasRef}
      onClick={onCanvasClick}
      onMouseDown={handleCanvasMouseDown}
      className={`flex-1 w-full h-full relative select-none ${
        topTab === 'configure' && ['wall', 'vwall', 'keepout', 'speed', 'custom', 'lane', 'waypoint'].includes(activeDrawingTool)
          ? 'cursor-crosshair'
          : 'cursor-default'
      }`}
      style={{
        transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel / 100}) rotate(${mapRotation}deg)`,
        transformOrigin: 'center center',
        transition: isDragging || dragAction || drawingState ? 'none' : 'transform 0.12s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
    >
      {/* =========================================================================
          1. HIGH-TECH CARTESIAN GRID & METRIC SCALE
          ========================================================================= */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-0 opacity-40">
        <defs>
          {/* Minor 0.2m grid */}
          <pattern id="slamMinorGrid" width="2%" height="2%" patternUnits="userSpaceOnUse">
            <path d="M 2% 0 L 0 0 0 2%" fill="none" stroke="#1E293B" strokeWidth="0.5" />
          </pattern>
          {/* Major 1.0m grid */}
          <pattern id="slamMajorGrid" width="10%" height="10%" patternUnits="userSpaceOnUse">
            <path d="M 10% 0 L 0 0 0 10%" fill="none" stroke="#334155" strokeWidth="0.8" />
          </pattern>
          {/* Obstacle Costmap Inflation Glow Filter */}
          <filter id="costmapInflationGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <rect width="100%" height="100%" fill="url(#slamMinorGrid)" />
        <rect width="100%" height="100%" fill="url(#slamMajorGrid)" />
      </svg>

      {/* =========================================================================
          2. OCCUPANCY GRID: EXPLORED ROOMS (8M X 5M VILLA HORIZONTAL FLOORPLAN)
          ========================================================================= */}
      {showOccupancyGrid && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-5">
          {/* Sân Vườn (1m x 5m: X: 6..17, Y: 22..77) */}
          <rect x="6%" y="22%" width="11%" height="55%" rx="2" fill="#064E3B" fillOpacity="0.14" stroke="#10B981" strokeWidth="0.8" strokeDasharray="3,3" />

          {/* Phòng Khách (3m x 3m: X: 17..50, Y: 22..55) */}
          <rect x="17%" y="22%" width="33%" height="33%" rx="2" fill="#0284C7" fillOpacity="0.1" stroke="#38BDF8" strokeWidth="0.8" strokeDasharray="3,3" />

          {/* Phòng Ăn (2m x 3m: X: 50..72, Y: 22..55) */}
          <rect x="50%" y="22%" width="22%" height="33%" rx="2" fill="#1E293B" fillOpacity="0.25" stroke="#64748B" strokeWidth="0.8" strokeDasharray="3,3" />

          {/* Phòng Bếp (2m x 3m: X: 72..94, Y: 22..55) */}
          <rect x="72%" y="22%" width="22%" height="33%" rx="2" fill="#C2410C" fillOpacity="0.12" stroke="#F97316" strokeWidth="0.8" strokeDasharray="3,3" />

          {/* Phòng Ngủ 1 (Master) (3m x 2m: X: 17..50, Y: 55..77) */}
          <rect x="17%" y="55%" width="33%" height="22%" rx="2" fill="#312E81" fillOpacity="0.16" stroke="#818CF8" strokeWidth="0.8" strokeDasharray="3,3" />

          {/* Phòng Ngủ 2 (2m x 2m: X: 50..72, Y: 55..77) */}
          <rect x="50%" y="55%" width="22%" height="22%" rx="2" fill="#4C1D95" fillOpacity="0.16" stroke="#8B5CF6" strokeWidth="0.8" strokeDasharray="3,3" />

          {/* Nhà Vệ Sinh - KHỐI ĐẶC CẤM VÀO (NO DETAILS, SOLID HAZARD BLOCK) */}
          <rect x="72%" y="55%" width="22%" height="22%" fill="#0A0E1A" stroke="#EF4444" strokeWidth="1.5" />
          <rect x="73.5%" y="56.5%" width="19%" height="19%" fill="#1E1015" fillOpacity="0.8" stroke="#EF4444" strokeWidth="0.8" strokeDasharray="4,2" />
          
          {/* Warning Hazard Diagonal Stripes in WC */}
          <g stroke="#EF4444" strokeWidth="1" strokeOpacity="0.25">
            <line x1="74%" y1="58%" x2="78%" y2="56.5%" />
            <line x1="74%" y1="64%" x2="84%" y2="56.5%" />
            <line x1="74%" y1="70%" x2="90%" y2="56.5%" />
            <line x1="76%" y1="75%" x2="92%" y2="60%" />
            <line x1="82%" y1="75%" x2="92%" y2="67%" />
            <line x1="88%" y1="75%" x2="92%" y2="72%" />
          </g>

          {/* Solid Restroom Warning Badge */}
          <g transform="translate(0, 0)">
            <rect x="76%" y="63%" width="14%" height="5.5%" rx="3" fill="#450A0A" stroke="#EF4444" strokeWidth="1" />
            <text x="83%" y="66.5%" fill="#FCA5A5" fontSize="10" fontWeight="bold" fontFamily="monospace" textAnchor="middle" dominantBaseline="middle">
              ⛔ CẤM VÀO (NO ENTRY)
            </text>
          </g>
        </svg>
      )}

      {/* =========================================================================
          3. MINIMALIST ARCHITECTURAL FURNITURE FIXTURES (Clean silhouettes)
          ========================================================================= */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-10" fill="#0F172A" stroke="#334155" strokeWidth="0.8">
        {/* Sofa in Living Room */}
        <rect x="25%" y="32%" width="14%" height="4%" rx="1" stroke="#38BDF8" strokeOpacity="0.5" />
        <rect x="28%" y="38%" width="8%" height="3.5%" rx="1" fill="#0A101D" stroke="#38BDF8" strokeOpacity="0.4" />
        {/* TV Console */}
        <rect x="46%" y="24%" width="2%" height="12%" rx="0.5" fill="#1E293B" />
        {/* Dining Table & Chairs in Dining Room */}
        <rect x="56%" y="32%" width="10%" height="8%" rx="1" stroke="#64748B" strokeOpacity="0.6" />
        {/* Kitchen Counters */}
        <rect x="74%" y="24%" width="18%" height="4.5%" rx="1" stroke="#F97316" strokeOpacity="0.6" />
        <circle cx="81%" cy="26.2%" r="1%" fill="#F97316" fillOpacity="0.7" stroke="#EA580C" />
        <circle cx="85%" cy="26.2%" r="1%" fill="#F97316" fillOpacity="0.7" stroke="#EA580C" />
        {/* Beds in Bedrooms */}
        <rect x="23%" y="60%" width="12%" height="12%" rx="1.5" stroke="#818CF8" strokeOpacity="0.6" />
        <rect x="56%" y="61%" width="9%" height="11%" rx="1" stroke="#8B5CF6" strokeOpacity="0.6" />
      </svg>

      {/* =========================================================================
          4. STRUCTURAL SLAM OBSTACLE WALLS WITH NAV2 COSTMAP INFLATION
          ========================================================================= */}
      {showPointClouds && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-15">
          {/* Subtle Nav2 Costmap Inflation Aura (0.2m safety buffer around physical walls) */}
          <g stroke="#00F0FF" strokeWidth="6" strokeOpacity="0.12" strokeLinecap="round" filter="url(#costmapInflationGlow)">
            {walls.filter(w => !w.isVirtual).map((w, idx) => (
              <line key={`inf_${w.id || idx}`} x1={`${w.x1}%`} y1={`${w.y1}%`} x2={`${w.x2}%`} y2={`${w.y2}%`} />
            ))}
          </g>

          {/* Crisp Structural Core Walls */}
          <g stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round">
            {walls.filter(w => !w.isVirtual).map((w, idx) => (
              <line key={`core_${w.id || idx}`} x1={`${w.x1}%`} y1={`${w.y1}%`} x2={`${w.x2}%`} y2={`${w.y2}%`} />
            ))}
          </g>

          {/* Architectural Doorway Swing Arcs */}
          {/* Entrance Door Arc */}
          <path d="M 17% 34% A 8% 8% 0 0 1 25% 42%" fill="none" stroke="#38BDF8" strokeWidth="0.8" strokeDasharray="2,2" strokeOpacity="0.8" />
          {/* Bedroom 1 Door Arc */}
          <path d="M 30% 55% A 6% 6% 0 0 1 36% 61%" fill="none" stroke="#818CF8" strokeWidth="0.8" strokeDasharray="2,2" strokeOpacity="0.8" />
          {/* Bedroom 2 Door Arc */}
          <path d="M 58% 55% A 6% 6% 0 0 1 64% 61%" fill="none" stroke="#8B5CF6" strokeWidth="0.8" strokeDasharray="2,2" strokeOpacity="0.8" />
        </svg>
      )}

      {/* =========================================================================
          5. OTTO BLUE HIGHWAY TRAFFIC LANES (Horizontal Corridors)
          ========================================================================= */}
      {showLanes && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-18">
          {/* Main East-West Corridor (Khách - Ăn - Bếp) */}
          <rect x="17%" y="35%" width="70%" height="6%" fill="#0284C7" fillOpacity="0.15" rx="2" />
          {/* Corridor branch to Bedrooms */}
          <rect x="31%" y="41%" width="4%" height="25%" fill="#0284C7" fillOpacity="0.12" rx="1.5" />
          <rect x="59%" y="41%" width="4%" height="25%" fill="#0284C7" fillOpacity="0.12" rx="1.5" />

          {/* Traffic Flow Chevrons */}
          <g fill="#0284C7" fillOpacity="0.75">
            <path d="M 28% 36.5% L 30% 38% L 28% 39.5% Z" />
            <path d="M 45% 36.5% L 47% 38% L 45% 39.5% Z" />
            <path d="M 68% 36.5% L 70% 38% L 68% 39.5% Z" />
            <path d="M 32% 48% L 33% 50% L 34% 48% Z" />
            <path d="M 60% 48% L 61% 50% L 62% 48% Z" />
          </g>
        </svg>
      )}

      {/* =========================================================================
          6. INTERACTIVE VIRTUAL WALLS (Configure Mode / Display)
          ========================================================================= */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-20">
        {walls.filter(w => w.isVirtual).map(w => {
          const isSelected = selectedZone?.id === w.id;
          const wallColor = w.color || '#F43F5E';
          return (
            <g key={w.id} className="pointer-events-auto">
              {/* Wide click target */}
              <line
                x1={`${w.x1}%`}
                y1={`${w.y1}%`}
                x2={`${w.x2}%`}
                y2={`${w.y2}%`}
                stroke="transparent"
                strokeWidth="16"
                className="cursor-pointer"
                onClick={(e) => handleZoneClick(e, w.id, 'wall')}
              />
              {/* Outer Laser Aura */}
              <line
                x1={`${w.x1}%`}
                y1={`${w.y1}%`}
                x2={`${w.x2}%`}
                y2={`${w.y2}%`}
                stroke={wallColor}
                strokeWidth={isSelected ? "6" : "3.5"}
                strokeOpacity={isSelected ? "0.6" : "0.35"}
                strokeLinecap="round"
              />
              {/* Dashed Core Beam */}
              <line
                x1={`${w.x1}%`}
                y1={`${w.y1}%`}
                x2={`${w.x2}%`}
                y2={`${w.y2}%`}
                stroke={isSelected ? "#FFF1F2" : wallColor}
                strokeWidth="2.2"
                strokeDasharray="6,4"
                strokeLinecap="round"
              />
            </g>
          );
        })}
      </svg>

      {/* =========================================================================
          7. SPEED LIMIT ZONES
          ========================================================================= */}
      {showSpeedZones && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-20">
          {speedZones.map(sz => {
            const isSelected = selectedZone?.id === sz.id;
            return (
              <g 
                key={sz.id}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleZoneClick(e, sz.id, 'speed')}
              >
                <rect
                  x={`${sz.x}%`}
                  y={`${sz.y}%`}
                  width={`${sz.w}%`}
                  height={`${sz.h}%`}
                  fill="#78350F"
                  fillOpacity="0.2"
                  stroke="#EAB308"
                  strokeWidth={isSelected ? "2" : "1.2"}
                  strokeDasharray="4,3"
                  rx="1.5"
                />
                <text
                  x={`${sz.x + sz.w / 2}%`}
                  y={`${sz.y + sz.h / 2}%`}
                  fill="#FEF08A"
                  fontSize="8.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                  textAnchor="middle"
                  dominantBaseline="middle"
                >
                  🐢 MAX {sz.maxSpeed}m/s
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {/* =========================================================================
          8. SMOOTH NAV2 BEZIER CURVED TRAJECTORY PATH & WAYPOINTS
          ========================================================================= */}
      {showWaypoints && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-24">
          {/* Trajectory glow underlay */}
          {svgPathD && (
            <path
              d={svgPathD}
              fill="none"
              stroke="#0284C7"
              strokeWidth="2.5"
              strokeOpacity="0.4"
              strokeDasharray="4,3"
            />
          )}

          {/* Cyan Centerline */}
          {svgPathD && (
            <path
              d={svgPathD}
              fill="none"
              stroke="#00F0FF"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeDasharray="5,4"
            />
          )}

          {/* 5 Numbered Station Waypoint Pins */}
          {waypoints.map((wp, i) => {
            const isSelected = selectedWaypointId === wp.id;
            return (
              <g 
                key={`wp_${wp.id}`} 
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  if (setSelectedWaypointId) setSelectedWaypointId(wp.id);
                  onToast(`Đã chọn Waypoint ${i + 1}: ${wp.name}`);
                }}
              >
                {/* Glowing Outer Ring */}
                <circle
                  cx={`${wp.x}%`}
                  cy={`${wp.y}%`}
                  r={isSelected ? "11" : "8"}
                  fill={isSelected ? "#38BDF8" : "#0284C7"}
                  fillOpacity="0.25"
                  stroke={isSelected ? "#38BDF8" : "#0284C7"}
                  strokeWidth={isSelected ? "2" : "1"}
                  strokeDasharray={isSelected ? "3,2" : undefined}
                />
                {/* Core Pin */}
                <circle
                  cx={`${wp.x}%`}
                  cy={`${wp.y}%`}
                  r="6"
                  fill={isSelected ? "#0284C7" : "#0369A1"}
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
                {/* Waypoint Number */}
                <text
                  x={`${wp.x}%`}
                  y={`${wp.y}%`}
                  fill="#FFFFFF"
                  fontSize="7.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {i + 1}
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {/* =========================================================================
          9. CHARGING DOCK STATION (Phòng Khách X: 22, Y: 28)
          ========================================================================= */}
      {showDocks && dockStations.map(d => (
        <div
          key={d.id}
          style={{ left: `${d.x}%`, top: `${d.y}%` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-22 flex items-center space-x-1.5 px-2 py-1 rounded-lg bg-[#271804]/90 border border-amber-500/80 shadow-lg pointer-events-none backdrop-blur-xs select-none"
        >
          <div className="w-4 h-4 rounded bg-amber-500/20 border border-amber-400 flex items-center justify-center text-amber-300">
            <BatteryCharging className="w-3 h-3 text-amber-300 animate-pulse" />
          </div>
          <span className="text-[9px] font-mono font-bold text-amber-300 tracking-wide">
            ⚡ HOME DOCK (24V)
          </span>
        </div>
      ))}

      {/* =========================================================================
          10. UNIFIED PROMINENT ARCHITECTURAL ROOM NAME BADGES (One per room)
          ========================================================================= */}
      {showAnnotations && (
        <div className="absolute inset-0 pointer-events-none z-23 select-none">
          {/* Sân Vườn */}
          <div
            style={{ left: '11.5%', top: '49.5%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 transform -rotate-90 px-2.5 py-0.5 rounded-md bg-[#064E3B]/90 border border-emerald-400/80 text-[10px] font-mono font-bold text-emerald-300 shadow-md whitespace-nowrap"
          >
            SÂN VƯỜN (1m x 5m)
          </div>

          {/* Phòng Khách */}
          <div
            style={{ left: '36%', top: '26.5%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-0.5 rounded-md bg-[#0F172A]/90 border border-sky-400/80 text-[10px] font-mono font-bold text-sky-300 shadow-md whitespace-nowrap"
          >
            PHÒNG KHÁCH (3m x 3m)
          </div>

          {/* Phòng Ăn */}
          <div
            style={{ left: '61%', top: '26.5%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-0.5 rounded-md bg-[#0F172A]/90 border border-slate-400/80 text-[10px] font-mono font-bold text-slate-200 shadow-md whitespace-nowrap"
          >
            PHÒNG ĂN (2m x 3m)
          </div>

          {/* Phòng Bếp */}
          <div
            style={{ left: '83%', top: '46.5%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-0.5 rounded-md bg-[#1E1B4B]/90 border border-orange-400/80 text-[10px] font-mono font-bold text-orange-300 shadow-md whitespace-nowrap"
          >
            PHÒNG BẾP (2m x 3m)
          </div>

          {/* Phòng Ngủ 1 (Master) */}
          <div
            style={{ left: '33.5%', top: '58.5%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-0.5 rounded-md bg-[#1E1B4B]/90 border border-indigo-400/80 text-[10px] font-mono font-bold text-indigo-200 shadow-md whitespace-nowrap"
          >
            PHÒNG NGỦ 1 (3m x 2m)
          </div>

          {/* Phòng Ngủ 2 */}
          <div
            style={{ left: '61%', top: '58.5%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-0.5 rounded-md bg-[#1E1B4B]/90 border border-purple-400/80 text-[10px] font-mono font-bold text-purple-200 shadow-md whitespace-nowrap"
          >
            PHÒNG NGỦ 2 (2m x 2m)
          </div>
        </div>
      )}

      {/* =========================================================================
          11. LIVE AMR ROBOT & SENSING RADIUS (Realistic differential AGV)
          ========================================================================= */}
      {showVehicles && (
        <div
          style={{ left: `${robotPose.x}%`, top: `${robotPose.y}%` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none transition-all duration-300"
        >
          {/* Subtle Local 360° LiDAR Sensing Radius Circle (Realistic Cartographer sensing range) */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border border-sky-400/30 bg-sky-400/5 animate-pulse pointer-events-none" />

          {/* AMR Chassis Body */}
          <div className="relative w-8 h-8 rounded-xl bg-gradient-to-br from-slate-900 to-blue-950 border-2 border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.6)] flex items-center justify-center text-cyan-300">
            {/* Center Rotating LiDAR Disc */}
            <div className="w-3.5 h-3.5 rounded-full bg-slate-900 border border-cyan-400/80 flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#06b6d4]" />
            </div>

            {/* Heading Pointer Arrow */}
            <div
              style={{ transform: `rotate(${robotPose.heading - 90}deg)` }}
              className="absolute -top-1 w-2 h-2 border-t-2 border-r-2 border-cyan-300 transform rotate-45"
            />
          </div>

          {/* Robot Label Pill */}
          <div className="mt-1 px-1.5 py-0.5 rounded bg-black/90 text-[8px] font-mono font-bold text-cyan-300 border border-cyan-500/40 shadow whitespace-nowrap text-center">
            AMR-01 • ONLINE
          </div>
        </div>
      )}

      {/* =========================================================================
          12. RULER MEASUREMENT TOOL (Interactive 2-point measurement)
          ========================================================================= */}
      {rulerPoints.length > 0 && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-30">
          {rulerPoints.map((pt, i) => (
            <circle
              key={`ruler_pt_${i}`}
              cx={`${pt.x}%`}
              cy={`${pt.y}%`}
              r="4.5"
              fill="#F59E0B"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          ))}
          {rulerPoints.length === 2 && (
            <>
              <line
                x1={`${rulerPoints[0].x}%`}
                y1={`${rulerPoints[0].y}%`}
                x2={`${rulerPoints[1].x}%`}
                y2={`${rulerPoints[1].y}%`}
                stroke="#F59E0B"
                strokeWidth="2.5"
                strokeDasharray="4,4"
              />
              <g
                transform={`translate(${((rulerPoints[0].x + rulerPoints[1].x) / 200) * 100}%, ${((rulerPoints[0].y + rulerPoints[1].y) / 200) * 100}%)`}
              >
                <rect
                  x="-30"
                  y="-11"
                  width="60"
                  height="22"
                  rx="6"
                  fill="#78350F"
                  stroke="#F59E0B"
                  strokeWidth="1.5"
                />
                <text
                  x="0"
                  y="4"
                  textAnchor="middle"
                  fill="#FEF3C7"
                  fontSize="10"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {(Math.hypot(
                    ((rulerPoints[1].x - rulerPoints[0].x) / 100) * 8.0,
                    ((rulerPoints[1].y - rulerPoints[0].y) / 100) * 5.0
                  )).toFixed(2)}m
                </text>
              </g>
            </>
          )}
        </svg>
      )}

      {/* =========================================================================
          13. 2D NAVIGATION GOAL TARGET (Interactive pose target)
          ========================================================================= */}
      {navGoal && (
        <div
          style={{ left: `${navGoal.x}%`, top: `${navGoal.y}%` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-25 flex items-center justify-center pointer-events-none"
        >
          <div className="w-8 h-8 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-400 shadow-[0_0_15px_#10b981] animate-pulse">
            <Target className="w-4 h-4" />
          </div>
        </div>
      )}

      {/* =========================================================================
          14. LIVE DRAWING PREVIEW (When creating walls/zones in Configure mode)
          ========================================================================= */}
      {drawingState && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-35">
          {drawingState.tool === 'wall' || drawingState.tool === 'vwall' || drawingState.tool === 'lane' ? (
            <line
              x1={`${drawingState.startX}%`}
              y1={`${drawingState.startY}%`}
              x2={`${drawingState.currentX}%`}
              y2={`${drawingState.currentY}%`}
              stroke={drawingState.tool === 'wall' || drawingState.tool === 'vwall' ? '#F43F5E' : '#38BDF8'}
              strokeWidth="2.5"
              strokeDasharray="5,4"
            />
          ) : (
            <rect
              x={`${Math.min(drawingState.startX, drawingState.currentX)}%`}
              y={`${Math.min(drawingState.startY, drawingState.currentY)}%`}
              width={`${Math.abs(drawingState.currentX - drawingState.startX)}%`}
              height={`${Math.abs(drawingState.currentY - drawingState.startY)}%`}
              fill={drawingState.tool === 'keepout' ? '#EF4444' : '#38BDF8'}
              fillOpacity="0.25"
              stroke={drawingState.tool === 'keepout' ? '#EF4444' : '#38BDF8'}
              strokeWidth="2"
              strokeDasharray="4,3"
            />
          )}
        </svg>
      )}
    </div>
  );
};
