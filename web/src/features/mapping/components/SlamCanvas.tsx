import { useAppTranslation } from '../../../i18n';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { 
  Bot, 
  Truck, 
  MapPin, 
  BatteryCharging, 
  Target, 
  ShieldBan, 
  Gauge, 
  Boxes, 
  Move, 
  Compass,
  DoorOpen,
  Route,
  Zap,
  Sparkles,
  Play,
  Pause,
  RotateCcw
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
  PatrolLink,
  MapDoorway,
  LIDAR_RAY_FANS 
} from '../types';
import { FACTORY_DOORWAYS, calculateSmartPatrolPath, PathSegmentResult } from '../utils/slamPathfinding';

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'move';

interface SlamCanvasProps {
  canvasRef: React.RefObject<HTMLDivElement>;
  panOffset: { x: number; y: number };
  zoomLevel: number;
  mapRotation: number;
  isDragging: boolean;
  onCanvasClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  // Interaction tools
  topTab: 'monitor' | 'configure';
  activeConfigTool: string | null;
  activeDrawingTool: string;
  setActiveDrawingTool?: (tool: string) => void;
  setActiveConfigTool?: (tool: any) => void;
  selectedZone: SelectedZoneTarget | null;
  setSelectedZone: (target: SelectedZoneTarget | null) => void;
  // Layers visibility
  showOccupancyGrid: boolean;
  showLaserRays: boolean;
  showPointClouds: boolean;
  showKeepoutZones: boolean;
  showSpeedZones: boolean;
  showLanes: boolean;
  showWaypoints: boolean;
  showAnnotations: boolean;
  showPoiPins: boolean;
  showDocks: boolean;
  showVehicles: boolean;
  // Data & State Setters
  walls: WallLine[];
  setWalls?: React.Dispatch<React.SetStateAction<WallLine[]>>;
  pointCloudDots: { x: number; y: number; opacity: number }[];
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
  agvPose: { x: number; y: number; heading: number; speed: number };
  navGoal: { x: number; y: number; heading: number } | null;
  setNavGoal?: (goal: { x: number; y: number; heading: number } | null) => void;
  rulerPoints: { x: number; y: number }[];
  setRulerPoints?: (pts: { x: number; y: number }[]) => void;
  onToast: (msg: string) => void;
}

export const SlamCanvas: React.FC<SlamCanvasProps> = ({
  canvasRef,
  panOffset,
  zoomLevel,
  mapRotation,
  isDragging,
  onCanvasClick,
  topTab,
  activeConfigTool,
  activeDrawingTool,
  setActiveDrawingTool,
  setActiveConfigTool,
  selectedZone,
  setSelectedZone,
  showOccupancyGrid,
  showLaserRays,
  showPointClouds,
  showKeepoutZones,
  showSpeedZones,
  showLanes,
  showWaypoints,
  showAnnotations,
  showPoiPins,
  showDocks,
  showVehicles,
  walls,
  setWalls,
  pointCloudDots,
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
  selectedWaypointId,
  setSelectedWaypointId,
  annotations,
  setAnnotations,
  dockStations,
  setDockStations,
  robotPose,
  agvPose,
  navGoal,
  setNavGoal,
  rulerPoints,
  setRulerPoints,
  onToast
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  // State for dragging/resizing a zone or wall or waypoint
  const [dragAction, setDragAction] = useState<{
    type: 'resize' | 'move' | 'wall_p1' | 'wall_p2' | 'wall_move' | 'waypoint_move';
    handle?: ResizeHandle;
    targetId: string;
    category: 'keepout' | 'speed' | 'custom' | 'wall' | 'waypoint';
    startX: number; // in % coords
    startY: number;
    initialZone?: { x: number; y: number; w: number; h: number };
    initialWall?: { x1: number; y1: number; x2: number; y2: number };
    initialWaypoint?: { x: number; y: number };
  } | null>(null);

  // State for drawing new shapes on canvas
  const [drawingState, setDrawingState] = useState<{
    tool: string;
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  } | null>(null);

  // Helper to convert screen mouse event to canvas percentage (0 to 100%)
  const getCanvasCoords = useCallback((e: React.MouseEvent | MouseEvent) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    return {
      x: Math.max(0, Math.min(100, Math.round(x * 10) / 10)),
      y: Math.max(0, Math.min(100, Math.round(y * 10) / 10))
    };
  }, [canvasRef]);

  // Find active selected zone data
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

  // Calculate smart collision-free bypass patrol paths between linked waypoints
  const computedPatrolPaths = useMemo<PathSegmentResult[]>(() => {
    if (!showWaypoints || waypoints.length < 2) return [];

    const effectiveLinks: Array<{ fromId: string; toId: string }> = [];
    
    if (patrolLinks && patrolLinks.length > 0) {
      effectiveLinks.push(...patrolLinks);
    } else {
      // Default sequential circuit loop: WP1 -> WP2 -> WP3 -> ... -> WP1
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

  // Start Resizing or Moving Handle for Rectangle Zones
  const handleStartResize = (e: React.MouseEvent, handle: ResizeHandle, z: { id: string; x: number; y: number; w: number; h: number }, category: 'keepout' | 'speed' | 'custom') => {
    e.stopPropagation();
    e.preventDefault();
    const coords = getCanvasCoords(e);
    setDragAction({
      type: handle === 'move' ? 'move' : 'resize',
      handle,
      targetId: z.id,
      category,
      startX: coords.x,
      startY: coords.y,
      initialZone: { x: z.x, y: z.y, w: z.w, h: z.h }
    });
  };

  // Start dragging Wall Endpoints (P1 / P2) or Wall Center Move
  const handleStartWallDrag = (e: React.MouseEvent, type: 'wall_p1' | 'wall_p2' | 'wall_move', wall: WallLine) => {
    e.stopPropagation();
    e.preventDefault();
    const coords = getCanvasCoords(e);
    setSelectedZone({ id: wall.id, category: 'wall' });
    setDragAction({
      type,
      targetId: wall.id,
      category: 'wall',
      startX: coords.x,
      startY: coords.y,
      initialWall: { x1: wall.x1, y1: wall.y1, x2: wall.x2, y2: wall.y2 }
    });
  };

  // Start dragging Waypoint node
  const handleStartWaypointDrag = (e: React.MouseEvent, wp: Waypoint) => {
    e.stopPropagation();
    e.preventDefault();
    const coords = getCanvasCoords(e);
    if (setSelectedWaypointId) setSelectedWaypointId(wp.id);
    setDragAction({
      type: 'waypoint_move',
      targetId: wp.id,
      category: 'waypoint',
      startX: coords.x,
      startY: coords.y,
      initialWaypoint: { x: wp.x, y: wp.y }
    });
  };

  // Canvas MouseDown for Drawing / Selection
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return; // only left click
    
    // In Configure mode with drawing tool active:
    if (topTab === 'configure') {
      if (['wall', 'vwall', 'keepout', 'custom', 'lane', 'waypoint', 'ruler'].includes(activeDrawingTool)) {
        e.stopPropagation();
        const coords = getCanvasCoords(e);

        if (activeDrawingTool === 'waypoint' && setWaypoints) {
          const newWpIndex = waypoints.length + 1;
          const newId = `wp-${Date.now()}`;
          const newWp: Waypoint = {
            id: newId,
            name: `WP-${newWpIndex < 10 ? '0' + newWpIndex : newWpIndex}`,
            x: coords.x,
            y: coords.y,
            dwellSec: 5,
            action: 'Inspection Check'
          };
          setWaypoints(prev => [...prev, newWp]);
          if (setPatrolLinks && waypoints.length > 0) {
            // Auto connect to the previous waypoint
            const lastWp = waypoints[waypoints.length - 1];
            setPatrolLinks(prev => [...prev, { fromId: lastWp.id, toId: newId }]);
          }
          if (setSelectedWaypointId) setSelectedWaypointId(newId);
          onToast(`Đã thêm điểm tuần tra: ${newWp.name}`);
          return;
        }

        setDrawingState({
          tool: activeDrawingTool,
          startX: coords.x,
          startY: coords.y,
          currentX: coords.x,
          currentY: coords.y
        });
        return;
      }
    }
  };

  // Global mouse move & up listeners for drag resize & drawing operations
  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      // 1. Dragging Wall / Zone / Waypoint
      if (dragAction) {
        const coords = getCanvasCoords(e);
        const dx = coords.x - dragAction.startX;
        const dy = coords.y - dragAction.startY;

        // 1.1 Waypoint Move
        if (dragAction.type === 'waypoint_move' && dragAction.initialWaypoint && setWaypoints) {
          const init = dragAction.initialWaypoint;
          const newX = Math.max(2, Math.min(98, Math.round((init.x + dx) * 10) / 10));
          const newY = Math.max(2, Math.min(98, Math.round((init.y + dy) * 10) / 10));
          setWaypoints(prev => prev.map(wp => wp.id === dragAction.targetId ? { ...wp, x: newX, y: newY } : wp));
          return;
        }

        // 1.2 Virtual Wall Dragging (P1, P2, Move)
        if (dragAction.category === 'wall' && dragAction.initialWall && setWalls) {
          const init = dragAction.initialWall;
          if (dragAction.type === 'wall_p1') {
            const newX1 = Math.max(2, Math.min(98, Math.round((init.x1 + dx) * 10) / 10));
            const newY1 = Math.max(2, Math.min(98, Math.round((init.y1 + dy) * 10) / 10));
            setWalls(prev => prev.map(w => w.id === dragAction.targetId ? { ...w, x1: newX1, y1: newY1 } : w));
          } else if (dragAction.type === 'wall_p2') {
            const newX2 = Math.max(2, Math.min(98, Math.round((init.x2 + dx) * 10) / 10));
            const newY2 = Math.max(2, Math.min(98, Math.round((init.y2 + dy) * 10) / 10));
            setWalls(prev => prev.map(w => w.id === dragAction.targetId ? { ...w, x2: newX2, y2: newY2 } : w));
          } else if (dragAction.type === 'wall_move') {
            const newX1 = Math.max(2, Math.min(98, Math.round((init.x1 + dx) * 10) / 10));
            const newY1 = Math.max(2, Math.min(98, Math.round((init.y1 + dy) * 10) / 10));
            const newX2 = Math.max(2, Math.min(98, Math.round((init.x2 + dx) * 10) / 10));
            const newY2 = Math.max(2, Math.min(98, Math.round((init.y2 + dy) * 10) / 10));
            setWalls(prev => prev.map(w => w.id === dragAction.targetId ? { ...w, x1: newX1, y1: newY1, x2: newX2, y2: newY2 } : w));
          }
          return;
        }

        // 1.3 Rectangle Zone Resizing / Move
        if (dragAction.initialZone) {
          const init = dragAction.initialZone;
          let newX = init.x;
          let newY = init.y;
          let newW = init.w;
          let newH = init.h;

          if (dragAction.type === 'move') {
            newX = Math.max(2, Math.min(98 - init.w, init.x + dx));
            newY = Math.max(2, Math.min(98 - init.h, init.y + dy));
          } else if (dragAction.handle) {
            switch (dragAction.handle) {
              case 'se':
                newW = Math.max(3, init.w + dx);
                newH = Math.max(3, init.h + dy);
                break;
              case 'e':
                newW = Math.max(3, init.w + dx);
                break;
              case 's':
                newH = Math.max(3, init.h + dy);
                break;
              case 'nw':
                newW = Math.max(3, init.w - dx);
                newH = Math.max(3, init.h - dy);
                newX = init.x + (init.w - newW);
                newY = init.y + (init.h - newH);
                break;
              case 'n':
                newH = Math.max(3, init.h - dy);
                newY = init.y + (init.h - newH);
                break;
              case 'w':
                newW = Math.max(3, init.w - dx);
                newX = init.x + (init.w - newW);
                break;
              case 'ne':
                newW = Math.max(3, init.w + dx);
                newH = Math.max(3, init.h - dy);
                newY = init.y + (init.h - newH);
                break;
              case 'sw':
                newW = Math.max(3, init.w - dx);
                newH = Math.max(3, init.h + dy);
                newX = init.x + (init.w - newW);
                break;
            }
          }

          newX = Math.round(newX * 10) / 10;
          newY = Math.round(newY * 10) / 10;
          newW = Math.round(newW * 10) / 10;
          newH = Math.round(newH * 10) / 10;

          if (dragAction.category === 'keepout' && setKeepoutZones) {
            setKeepoutZones(prev => prev.map(k => k.id === dragAction.targetId ? { ...k, x: newX, y: newY, w: newW, h: newH } : k));
          } else if (dragAction.category === 'speed' && setSpeedZones) {
            setSpeedZones(prev => prev.map(s => s.id === dragAction.targetId ? { ...s, x: newX, y: newY, w: newW, h: newH } : s));
          } else if (dragAction.category === 'custom' && setCustomZones) {
            setCustomZones(prev => prev.map(c => c.id === dragAction.targetId ? { ...c, x: newX, y: newY, w: newW, h: newH } : c));
          }
          return;
        }
      }

      // 2. Interactive drawing preview in progress
      if (drawingState) {
        const coords = getCanvasCoords(e);
        setDrawingState(prev => prev ? { ...prev, currentX: coords.x, currentY: coords.y } : null);
      }
    };

    const handleWindowMouseUp = (e: MouseEvent) => {
      if (dragAction) {
        setDragAction(null);
      }

      if (drawingState) {
        const coords = getCanvasCoords(e);
        const startX = drawingState.startX;
        const startY = drawingState.startY;
        const endX = coords.x;
        const endY = coords.y;
        const tool = drawingState.tool;

        setDrawingState(null);

        // Minimal distance threshold
        const dist = Math.hypot(endX - startX, endY - startY);
        if (dist < 1.5) return;

        if ((tool === 'wall' || tool === 'vwall') && setWalls) {
          const newId = `vwall_${Date.now()}`;
          const virtualCount = walls.filter(w => w.isVirtual).length + 1;
          const newW: WallLine = {
            id: newId,
            name: `Virtual Wall #${virtualCount}`,
            x1: startX,
            y1: startY,
            x2: endX,
            y2: endY,
            isVirtual: true,
            color: '#F43F5E',
            thickness: 2.5
          };
          setWalls(prev => [...prev, newW]);
          setSelectedZone({ id: newId, category: 'wall' });
          if (setActiveConfigTool) setActiveConfigTool('select');
          if (setActiveDrawingTool) setActiveDrawingTool('select');
          onToast(`Đã tạo Tường ảo mới (${Math.round(dist * 0.48)}m)`);
        } else if (tool === 'keepout' && setKeepoutZones) {
          const minX = Math.min(startX, endX);
          const minY = Math.min(startY, endY);
          const w = Math.max(3, Math.abs(endX - startX));
          const h = Math.max(3, Math.abs(endY - startY));
          const newId = `kz_${Date.now()}`;
          const newKz: KeepoutZone = {
            id: newId,
            name: `Keep-Out Zone #${keepoutZones.length + 1}`,
            x: minX,
            y: minY,
            w,
            h,
            reason: 'Obstacle Restricted Zone'
          };
          setKeepoutZones(prev => [...prev, newKz]);
          setSelectedZone({ id: newId, category: 'keepout' });
          if (setActiveConfigTool) setActiveConfigTool('select');
          if (setActiveDrawingTool) setActiveDrawingTool('select');
          onToast(`Đã vẽ vùng cấm mới: ${newKz.name}`);
        } else if (tool === 'custom' && setCustomZones) {
          const minX = Math.min(startX, endX);
          const minY = Math.min(startY, endY);
          const w = Math.max(3, Math.abs(endX - startX));
          const h = Math.max(3, Math.abs(endY - startY));
          const newId = `cz_${Date.now()}`;
          const newCz: CustomZone = {
            id: newId,
            name: `Custom Zone #${customZones.length + 1}`,
            type: 'custom',
            x: minX,
            y: minY,
            w,
            h,
            color: '#38BDF8',
            description: 'Khu vực người dùng vẽ'
          };
          setCustomZones(prev => [...prev, newCz]);
          setSelectedZone({ id: newId, category: 'custom' });
          if (setActiveConfigTool) setActiveConfigTool('select');
          if (setActiveDrawingTool) setActiveDrawingTool('select');
          onToast(`Đã vẽ khu vực tùy chỉnh: ${newCz.name}`);
        } else if (tool === 'lane' && setTrafficLanes) {
          const newLane: TrafficLane = {
            id: `lane_${Date.now()}`,
            name: `Traffic Lane #${trafficLanes.length + 1}`,
            x1: startX,
            y1: startY,
            x2: endX,
            y2: endY,
            direction: 'bidirectional',
            width: 1.8
          };
          setTrafficLanes(prev => [...prev, newLane]);
          onToast(`Đã vẽ làn đường phân luồng mới`);
        }
      }
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [dragAction, drawingState, getCanvasCoords, setKeepoutZones, setSpeedZones, setCustomZones, setWalls, setTrafficLanes, setWaypoints, setPatrolLinks, waypoints, walls, keepoutZones.length, customZones.length, trafficLanes.length, setSelectedZone, setActiveConfigTool, setActiveDrawingTool, setSelectedWaypointId, onToast]);

  // Click on zone element to select it when in Configure mode
  const handleZoneClick = (e: React.MouseEvent, id: string, category: 'keepout' | 'speed' | 'custom' | 'wall') => {
    if (topTab === 'configure') {
      e.stopPropagation();

      // If eraser tool is active, delete it
      if (activeDrawingTool === 'eraser') {
        if (category === 'wall' && setWalls) {
          setWalls(prev => prev.filter(w => w.id !== id));
          if (selectedZone?.id === id) setSelectedZone(null);
          onToast(`Đã xóa bức tường ${id}`);
          return;
        }
        if (category === 'keepout' && setKeepoutZones) {
          setKeepoutZones(prev => prev.filter(k => k.id !== id));
          if (selectedZone?.id === id) setSelectedZone(null);
          onToast(`Đã xóa vùng cấm ${id}`);
          return;
        }
        if (category === 'speed' && setSpeedZones) {
          setSpeedZones(prev => prev.filter(s => s.id !== id));
          if (selectedZone?.id === id) setSelectedZone(null);
          onToast(`Đã xóa vùng giảm tốc ${id}`);
          return;
        }
        if (category === 'custom' && setCustomZones) {
          setCustomZones(prev => prev.filter(c => c.id !== id));
          if (selectedZone?.id === id) setSelectedZone(null);
          onToast(`Đã xóa khu vực ${id}`);
          return;
        }
      }

      setSelectedZone({ id, category });
      if (setActiveConfigTool) {
        setActiveConfigTool('select');
      }
      if (setActiveDrawingTool) {
        setActiveDrawingTool('select');
      }
      onToast(`Đã chọn: ${category === 'wall' ? 'Tường ảo' : 'Khu vực'} ${id}`);
    }
  };

  return (
    <div
      ref={canvasRef}
      onClick={onCanvasClick}
      onMouseDown={handleCanvasMouseDown}
      className={`flex-1 w-full h-full relative ${
        topTab === 'configure' && activeDrawingTool === 'select' ? 'cursor-default' : 
        topTab === 'configure' && ['wall', 'vwall', 'keepout', 'custom', 'lane', 'waypoint'].includes(activeDrawingTool) ? 'cursor-crosshair' : ''
      }`}
      style={{
        transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel / 100}) rotate(${mapRotation}deg)`,
        transformOrigin: 'center center',
        transition: isDragging || dragAction || drawingState ? 'none' : 'transform 0.12s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
    >
      {/* 1. Explored Free Space Shading (Inside Rooms) */}
      {showOccupancyGrid && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-85 z-5">
          {/* Sân Vườn */}
          <rect x="6%" y="22%" width="11%" height="55%" fill="#0A1F17" />
          {/* Phòng Khách */}
          <rect x="17%" y="22%" width="33%" height="33%" fill="#0F172A" />
          {/* Phòng Ăn */}
          <rect x="50%" y="22%" width="22%" height="33%" fill="#111827" />
          {/* Phòng Bếp */}
          <rect x="72%" y="22%" width="22%" height="33%" fill="#1C1824" />
          {/* Phòng Ngủ 1 */}
          <rect x="17%" y="55%" width="33%" height="22%" fill="#131629" />
          {/* Phòng Ngủ 2 */}
          <rect x="50%" y="55%" width="22%" height="22%" fill="#16142B" />
          {/* Nhà Vệ Sinh - Khối đặc cấm vào */}
          <rect x="72%" y="55%" width="22%" height="22%" fill="#050811" />
          <rect x="74%" y="57%" width="18%" height="18%" fill="#0F172A" stroke="#EF4444" strokeWidth="0.8" strokeDasharray="3,3" opacity="0.6" />
        </svg>
      )}

      {/* 2. Realistic LiDAR Ray Fans radiating into empty space (White Laser Lines) */}
      {showLaserRays && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-10 transition-opacity duration-300">
          {LIDAR_RAY_FANS.map((fan, fanIdx) => {
            const lines = [];
            const angleStep = (fan.endAngleDeg - fan.startAngleDeg) / fan.rayCount;
            for (let i = 0; i <= fan.rayCount; i++) {
              const angle = (fan.startAngleDeg + i * angleStep) * (Math.PI / 180);
              const rayLength = fan.maxDistance * (0.85 + Math.sin(i * 1.5) * 0.15);
              const x2 = fan.cx + Math.cos(angle) * rayLength;
              const y2 = fan.cy + Math.sin(angle) * rayLength;
              lines.push(
                <line
                  key={`fan_${fanIdx}_ray_${i}`}
                  x1={`${fan.cx}%`}
                  y1={`${fan.cy}%`}
                  x2={`${x2}%`}
                  y2={`${y2}%`}
                  stroke="#FFFFFF"
                  strokeWidth="0.8"
                  strokeOpacity={fan.intensity * (0.6 + Math.random() * 0.4)}
                />
              );
            }
            return <g key={`fan_${fanIdx}`}>{lines}</g>;
          })}
        </svg>
      )}

      {/* 3. Dense SLAM Point Cloud Walls (Bright White Laser Hits) */}
      {showPointClouds && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-15 transition-opacity duration-300">
          {pointCloudDots.map((dot, i) => (
            <circle
              key={`pt_${i}`}
              cx={`${dot.x}%`}
              cy={`${dot.y}%`}
              r={i % 3 === 0 ? "1.2" : "0.9"}
              fill="#FFFFFF"
              fillOpacity={dot.opacity}
            />
          ))}

          {/* Crisp Physical Wall Structural Core Lines */}
          {walls.filter(w => !w.isVirtual).map((w, idx) => (
            <line
              key={w.id || `wall_${idx}`}
              x1={`${w.x1}%`}
              y1={`${w.y1}%`}
              x2={`${w.x2}%`}
              y2={`${w.y2}%`}
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          ))}
        </svg>
      )}


      {/* =========================================================================
          3.6 INTERACTIVE VIRTUAL WALLS LAYER (Glow Rose Coral laser lines)
          ========================================================================= */}
      <svg className="absolute inset-0 w-full h-full z-21 pointer-events-none">
        <defs>
          <filter id="laserGlowRose" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {walls.filter(w => w.isVirtual).map(w => {
          const isSelected = selectedZone?.id === w.id;
          const wallColor = w.color || '#F43F5E';
          const midX = (w.x1 + w.x2) / 2;
          const midY = (w.y1 + w.y2) / 2;
          const lengthM = (Math.hypot((w.x2 - w.x1) * 0.8, (w.y2 - w.y1) * 0.6)).toFixed(1);

          return (
            <g key={w.id} className="pointer-events-auto">
              {/* Invisible wide click target */}
              <line
                x1={`${w.x1}%`}
                y1={`${w.y1}%`}
                x2={`${w.x2}%`}
                y2={`${w.y2}%`}
                stroke="transparent"
                strokeWidth="20"
                strokeLinecap="round"
                className="cursor-pointer"
                onClick={(e) => handleZoneClick(e, w.id, 'wall')}
              />

              {/* Glowing Outer Laser Aura */}
              <line
                x1={`${w.x1}%`}
                y1={`${w.y1}%`}
                x2={`${w.x2}%`}
                y2={`${w.y2}%`}
                stroke={wallColor}
                strokeWidth={isSelected ? "7" : "4.5"}
                strokeOpacity={isSelected ? "0.6" : "0.35"}
                strokeLinecap="round"
                filter="url(#laserGlowRose)"
              />

              {/* Core Dashed Laser Beam */}
              <line
                x1={`${w.x1}%`}
                y1={`${w.y1}%`}
                x2={`${w.x2}%`}
                y2={`${w.y2}%`}
                stroke={isSelected ? "#FFF1F2" : wallColor}
                strokeWidth={isSelected ? "3.2" : "2.5"}
                strokeDasharray="6,4"
                strokeLinecap="round"
                className="cursor-pointer"
                onClick={(e) => handleZoneClick(e, w.id, 'wall')}
              />

              {/* Interactive Endpoint Drag Handles when Selected */}
              {isSelected && (
                <>
                  {/* P1 Handle */}
                  <g 
                    onMouseDown={(e) => handleStartWallDrag(e, 'wall_p1', w)}
                    className="cursor-crosshair"
                  >
                    <circle
                      cx={`${w.x1}%`}
                      cy={`${w.y1}%`}
                      r="7"
                      fill="#FFFFFF"
                      stroke="#E11D48"
                      strokeWidth="2.5"
                      className="hover:scale-125 transition-transform"
                    />
                    <text
                      x={`${w.x1}%`}
                      y={`${w.y1 - 2}%`}
                      fill="#FECDD3"
                      fontSize="7"
                      fontWeight="bold"
                      fontFamily="monospace"
                      textAnchor="middle"
                    >
                      P1
                    </text>
                  </g>

                  {/* P2 Handle */}
                  <g 
                    onMouseDown={(e) => handleStartWallDrag(e, 'wall_p2', w)}
                    className="cursor-crosshair"
                  >
                    <circle
                      cx={`${w.x2}%`}
                      cy={`${w.y2}%`}
                      r="7"
                      fill="#FFFFFF"
                      stroke="#E11D48"
                      strokeWidth="2.5"
                      className="hover:scale-125 transition-transform"
                    />
                    <text
                      x={`${w.x2}%`}
                      y={`${w.y2 - 2}%`}
                      fill="#FECDD3"
                      fontSize="7"
                      fontWeight="bold"
                      fontFamily="monospace"
                      textAnchor="middle"
                    >
                      P2
                    </text>
                  </g>

                  {/* Center Move Handle */}
                  <g 
                    onMouseDown={(e) => handleStartWallDrag(e, 'wall_move', w)}
                    className="cursor-move"
                  >
                    <circle
                      cx={`${midX}%`}
                      cy={`${midY + 3}%`}
                      r="5"
                      fill="#E11D48"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  </g>
                </>
              )}
            </g>
          );
        })}
      </svg>

      {/* Virtual Wall Labels (Positioned accurately in percentage coordinates) */}
      {walls.filter(w => w.isVirtual).map(w => {
        const isSelected = selectedZone?.id === w.id;
        const midX = (w.x1 + w.x2) / 2;
        const midY = (w.y1 + w.y2) / 2;
        const lengthM = (Math.hypot((w.x2 - w.x1) * 0.8, (w.y2 - w.y1) * 0.6)).toFixed(1);

        return (
          <div
            key={`vwall_lbl_${w.id}`}
            style={{ left: `${midX}%`, top: `${midY}%` }}
            onClick={(e) => handleZoneClick(e, w.id, 'wall')}
            className={`absolute -translate-x-1/2 -translate-y-1/2 z-22 px-2 py-0.5 rounded-md border text-[9px] font-mono font-bold cursor-pointer transition select-none ${
              isSelected 
                ? 'bg-rose-950/90 text-rose-200 border-rose-400 shadow-md ring-1 ring-rose-400/50' 
                : 'bg-[#2A0813]/85 text-rose-300 border-rose-600/70 hover:border-rose-400'
            }`}
          >
            ⚡ {w.name || 'V-Wall'} ({lengthM}m)
          </div>
        );
      })}

      {/* =========================================================================
          4. INTERACTIVE ZONES RENDERING LAYER (Keepout, Speed, Custom)
          ========================================================================= */}
      
      {/* 4.1 Keep-Out Zones */}
      {showKeepoutZones && (
        <svg className="absolute inset-0 w-full h-full z-20 transition-opacity duration-300 pointer-events-none">
          <defs>
            <pattern id="keepout-hatch-pattern" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#EF4444" strokeWidth="2.2" strokeOpacity="0.85" />
            </pattern>
          </defs>
          {keepoutZones.map(kz => {
            const isSelected = selectedZone?.id === kz.id;
            return (
              <g 
                key={kz.id} 
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleZoneClick(e, kz.id, 'keepout')}
              >
                <rect
                  x={`${kz.x}%`}
                  y={`${kz.y}%`}
                  width={`${kz.w}%`}
                  height={`${kz.h}%`}
                  fill="url(#keepout-hatch-pattern)"
                  fillOpacity="0.3"
                  stroke="#EF4444"
                  strokeWidth={isSelected ? "2.5" : "1.5"}
                  strokeDasharray="4,2"
                />
                <rect
                  x={`${kz.x}%`}
                  y={`${kz.y}%`}
                  width={`${kz.w}%`}
                  height={`${kz.h}%`}
                  fill="#7F1D1D"
                  fillOpacity="0.25"
                />
                {/* Zone Label */}
                <text
                  x={`${kz.x + kz.w / 2}%`}
                  y={`${kz.y + kz.h / 2}%`}
                  fill="#FCA5A5"
                  fontSize="9"
                  fontWeight="bold"
                  fontFamily="monospace"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="pointer-events-none drop-shadow-md"
                >
                  ⛔ {kz.name}
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {/* 4.2 Speed Zones */}
      {showSpeedZones && (
        <svg className="absolute inset-0 w-full h-full z-20 transition-opacity duration-300 pointer-events-none">
          <defs>
            <pattern id="speed-hatch-pattern" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#EAB308" strokeWidth="1.8" strokeOpacity="0.75" />
            </pattern>
          </defs>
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
                  fill="url(#speed-hatch-pattern)"
                  fillOpacity="0.25"
                  stroke="#EAB308"
                  strokeWidth={isSelected ? "2.5" : "1.5"}
                  strokeDasharray="5,3"
                />
                <rect
                  x={`${sz.x}%`}
                  y={`${sz.y}%`}
                  width={`${sz.w}%`}
                  height={`${sz.h}%`}
                  fill="#78350F"
                  fillOpacity="0.2"
                />
                {/* Zone Label */}
                <text
                  x={`${sz.x + sz.w / 2}%`}
                  y={`${sz.y + sz.h / 2}%`}
                  fill="#FEF08A"
                  fontSize="8.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="pointer-events-none drop-shadow-md"
                >
                  🐢 MAX {sz.maxSpeed}m/s
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {/* 4.3 Custom Zones */}
      <svg className="absolute inset-0 w-full h-full z-20 pointer-events-none">
        {customZones.map(cz => {
          const isSelected = selectedZone?.id === cz.id;
          const color = cz.color || '#38BDF8';
          return (
            <g 
              key={cz.id}
              className="pointer-events-auto cursor-pointer"
              onClick={(e) => handleZoneClick(e, cz.id, 'custom')}
            >
              <rect
                x={`${cz.x}%`}
                y={`${cz.y}%`}
                width={`${cz.w}%`}
                height={`${cz.h}%`}
                fill={color}
                fillOpacity="0.18"
                stroke={color}
                strokeWidth={isSelected ? "2.5" : "1.5"}
                strokeDasharray="4,2"
              />
              <text
                x={`${cz.x + cz.w / 2}%`}
                y={`${cz.y + cz.h / 2}%`}
                fill={color}
                fontSize="8.5"
                fontWeight="bold"
                fontFamily="monospace"
                textAnchor="middle"
                dominantBaseline="middle"
                className="pointer-events-none drop-shadow-md"
              >
                {cz.name}
              </text>
            </g>
          );
        })}
      </svg>

      {/* =========================================================================
          5. SELECTED ZONE RESIZE BOUNDING BOX & HANDLES (For Rectangles)
          ========================================================================= */}
      {selectedZoneData && selectedZoneData.category !== 'wall' && (
        <div 
          className="absolute inset-0 pointer-events-none z-30"
          style={{ transformOrigin: 'top left' }}
        >
          <div
            style={{
              left: `${selectedZoneData.x}%`,
              top: `${selectedZoneData.y}%`,
              width: `${selectedZoneData.w}%`,
              height: `${selectedZoneData.h}%`
            }}
            onMouseDown={(e) => handleStartResize(e, 'move', selectedZoneData, selectedZoneData.category)}
            className="absolute border-2 border-sky-400 bg-sky-400/10 pointer-events-auto cursor-move group shadow-[0_0_15px_rgba(56,189,248,0.4)]"
            title="Nhấp giữ để di chuyển khu vực"
          >
            {/* Center move indicator badge */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="bg-sky-950/90 text-sky-300 px-2 py-0.5 rounded text-[10px] font-mono font-bold flex items-center space-x-1 border border-sky-500/50 shadow-lg">
                <Move className="w-3 h-3" />
                <span>Move</span>
              </div>
            </div>

            {/* 8 Anchor Square Resize Handles */}
            <div
              onMouseDown={(e) => handleStartResize(e, 'nw', selectedZoneData, selectedZoneData.category)}
              className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-sky-500 rounded-sm shadow-md cursor-nwse-resize hover:scale-125 transition-transform z-40"
            />
            <div
              onMouseDown={(e) => handleStartResize(e, 'n', selectedZoneData, selectedZoneData.category)}
              className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-white border-2 border-sky-500 rounded-sm shadow-md cursor-ns-resize hover:scale-125 transition-transform z-40"
            />
            <div
              onMouseDown={(e) => handleStartResize(e, 'ne', selectedZoneData, selectedZoneData.category)}
              className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-sky-500 rounded-sm shadow-md cursor-nesw-resize hover:scale-125 transition-transform z-40"
            />
            <div
              onMouseDown={(e) => handleStartResize(e, 'e', selectedZoneData, selectedZoneData.category)}
              className="absolute top-1/2 -translate-y-1/2 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-sky-500 rounded-sm shadow-md cursor-ew-resize hover:scale-125 transition-transform z-40"
            />
            <div
              onMouseDown={(e) => handleStartResize(e, 'se', selectedZoneData, selectedZoneData.category)}
              className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-sky-500 rounded-sm shadow-md cursor-nwse-resize hover:scale-125 transition-transform z-40"
            />
            <div
              onMouseDown={(e) => handleStartResize(e, 's', selectedZoneData, selectedZoneData.category)}
              className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-white border-2 border-sky-500 rounded-sm shadow-md cursor-ns-resize hover:scale-125 transition-transform z-40"
            />
            <div
              onMouseDown={(e) => handleStartResize(e, 'sw', selectedZoneData, selectedZoneData.category)}
              className="absolute -bottom-1.5 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-sky-500 rounded-sm shadow-md cursor-nesw-resize hover:scale-125 transition-transform z-40"
            />
            <div
              onMouseDown={(e) => handleStartResize(e, 'w', selectedZoneData, selectedZoneData.category)}
              className="absolute top-1/2 -translate-y-1/2 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-sky-500 rounded-sm shadow-md cursor-ew-resize hover:scale-125 transition-transform z-40"
            />

            {/* Dimension overlay tooltip */}
            <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 bg-black/90 text-white text-[9px] font-mono px-1.5 py-0.5 rounded border border-slate-700 whitespace-nowrap pointer-events-none">
              {selectedZoneData.w}% × {selectedZoneData.h}% ({selectedZoneData.x}%, {selectedZoneData.y}%)
            </div>
          </div>
        </div>
      )}

      {/* 6. Traffic Lanes */}
      {showLanes && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-22 transition-opacity duration-300">
          {trafficLanes.map(lane => (
            <g key={lane.id}>
              <line
                x1={`${lane.x1}%`}
                y1={`${lane.y1}%`}
                x2={`${lane.x2}%`}
                y2={`${lane.y2}%`}
                stroke="#0EA5E9"
                strokeWidth="16"
                strokeOpacity="0.12"
                strokeLinecap="round"
              />
              <line
                x1={`${lane.x1}%`}
                y1={`${lane.y1}%`}
                x2={`${lane.x2}%`}
                y2={`${lane.y2}%`}
                stroke="#38BDF8"
                strokeWidth="2"
                strokeDasharray="6,4"
                strokeOpacity="0.8"
              />
            </g>
          ))}
        </svg>
      )}

      {/* =========================================================================
          7. WAYPOINT NODES & SMART COLLISION-AVOIDANCE PATROL PATHS (Configure Mode Only)
          ========================================================================= */}
      {topTab === 'configure' && showWaypoints && (
        <svg className="absolute inset-0 w-full h-full z-25 pointer-events-none">
          {/* Computed Smart Patrol Paths (Direct or Bypass around walls/keepout) */}
          {computedPatrolPaths.map((seg, segIdx) => {
            if (seg.points.length < 2) return null;

            return (
              <g key={`patrol_seg_${seg.fromId}_${seg.toId}_${segIdx}`}>
                {seg.points.map((pt, pIdx) => {
                  if (pIdx === seg.points.length - 1) return null;
                  const nextPt = seg.points[pIdx + 1];
                  return (
                    <g key={`seg_line_pair_${pIdx}`}>
                      {/* Glow underlay */}
                      <line
                        x1={`${pt.x}%`}
                        y1={`${pt.y}%`}
                        x2={`${nextPt.x}%`}
                        y2={`${nextPt.y}%`}
                        stroke={seg.isBlocked ? "#10B981" : "#0284C7"}
                        strokeWidth={seg.isBlocked ? "4.5" : "3.5"}
                        strokeOpacity="0.3"
                        strokeLinecap="round"
                      />

                      {/* Animated vector dash path */}
                      <line
                        x1={`${pt.x}%`}
                        y1={`${pt.y}%`}
                        x2={`${nextPt.x}%`}
                        y2={`${nextPt.y}%`}
                        stroke={seg.isBlocked ? "#34D399" : "#38BDF8"}
                        strokeWidth="2.2"
                        strokeDasharray={seg.isBlocked ? "6,4" : "4,3"}
                        strokeLinecap="round"
                        strokeOpacity="0.95"
                      />
                    </g>
                  );
                })}

                {/* Intermediate corridor bypass nodes */}
                {seg.points.map((pt, pIdx) => {
                  if (pIdx === 0 || pIdx === seg.points.length - 1) return null;
                  return (
                    <circle
                      key={`bypass_dot_${pIdx}`}
                      cx={`${pt.x}%`}
                      cy={`${pt.y}%`}
                      r="2.5"
                      fill="#34D399"
                      stroke="#FFFFFF"
                      strokeWidth="0.8"
                    />
                  );
                })}
              </g>
            );
          })}

          {/* Interactive Waypoint Nodes */}
          {waypoints.map((wp, i) => {
            const isSelected = selectedWaypointId === wp.id;
            return (
              <g 
                key={`wp_node_${wp.id}`} 
                className="pointer-events-auto cursor-grab active:cursor-grabbing"
                onMouseDown={(e) => handleStartWaypointDrag(e, wp)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (setSelectedWaypointId) setSelectedWaypointId(wp.id);
                  onToast(`Đã chọn Waypoint: ${wp.name}`);
                }}
              >
                {/* Outer halo */}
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

                {/* Core node */}
                <circle
                  cx={`${wp.x}%`}
                  cy={`${wp.y}%`}
                  r="6"
                  fill={isSelected ? "#38BDF8" : "#0284C7"}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />

                {/* Node order number */}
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

      {/* HTML Badges for Smart Bypass Doors in Configure Mode */}
      {topTab === 'configure' && showWaypoints && computedPatrolPaths.filter(s => s.isBlocked && s.points.length >= 2).map((seg, sIdx) => {
        const midPt = seg.points[Math.floor(seg.points.length / 2)];
        return (
          <div
            key={`patrol_bypass_badge_${seg.fromId}_${seg.toId}_${sIdx}`}
            style={{ left: `${midPt.x}%`, top: `${midPt.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-26 pointer-events-none px-2 py-0.5 rounded bg-[#06281E]/95 border border-emerald-500/80 text-[8px] font-mono font-bold text-emerald-400 whitespace-nowrap shadow-md select-none"
          >
            ⚡ Bypass Door ({seg.lengthMeters}m)
          </div>
        );
      })}

      {/* HTML Labels for Waypoint Nodes in Configure Mode */}
      {topTab === 'configure' && showWaypoints && waypoints.map((wp) => (
        <div
          key={`wp_lbl_${wp.id}`}
          style={{ left: `${wp.x}%`, top: `${wp.y + 2.8}%` }}
          onClick={(e) => {
            e.stopPropagation();
            if (setSelectedWaypointId) setSelectedWaypointId(wp.id);
            onToast(`Đã chọn Waypoint: ${wp.name}`);
          }}
          className={`absolute -translate-x-1/2 z-26 pointer-events-auto cursor-pointer px-1.5 py-0.5 rounded border text-[8.5px] font-mono font-bold whitespace-nowrap shadow-md select-none transition ${
            selectedWaypointId === wp.id
              ? 'bg-sky-950/95 border-sky-400 text-sky-200 ring-1 ring-sky-400/50'
              : 'bg-[#08101E]/90 border-sky-600/70 text-sky-300 hover:border-sky-400'
          }`}
        >
          {wp.name}
        </div>
      ))}

      {/* 8. Text Annotations Overlay */}
      {showAnnotations && annotations.map(ann => (
        <div
          key={ann.id}
          style={{ left: `${ann.x}%`, top: `${ann.y}%`, color: ann.color }}
          className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-25 bg-[#0B0F17]/85 px-2 py-0.5 rounded border border-slate-700/60 shadow-lg font-mono text-[10px] font-bold tracking-wide transition-opacity duration-300"
        >
          {ann.text}
        </div>
      ))}

      {/* 9. POI Fixed Stations */}
      {showPoiPins && (
        <div
          style={{ left: '50%', top: '60%' }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-25 flex flex-col items-center pointer-events-none transition-opacity duration-300"
        >
          <div className="w-5 h-5 rounded-full bg-violet-600 border border-white flex items-center justify-center text-white shadow-lg">
            <MapPin className="w-3 h-3 text-white" />
          </div>
          <span className="mt-0.5 px-1 rounded bg-black/80 text-[8px] font-mono text-violet-300">
            POI-Center
          </span>
        </div>
      )}

      {/* 10. Ruler Measurement Line */}
      {rulerPoints.length > 0 && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-30">
          {rulerPoints.map((pt, i) => (
            <circle
              key={`ruler_node_${i}`}
              cx={`${pt.x}%`}
              cy={`${pt.y}%`}
              r="5"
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
                  x="-32"
                  y="-11"
                  width="64"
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
                    ((rulerPoints[1].x - rulerPoints[0].x) / 100) * 80,
                    ((rulerPoints[1].y - rulerPoints[0].y) / 100) * 60
                  )).toFixed(2)}m
                </text>
              </g>
            </>
          )}
        </svg>
      )}

      {/* 11. 2D Navigation Goal Target */}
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

      {/* 12. Docking Stations */}
      {showDocks && dockStations.map(d => (
        <div
          key={d.id}
          style={{ left: `${d.x}%`, top: `${d.y}%` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center pointer-events-none transition-opacity duration-300"
        >
          <div className="w-7 h-7 rounded-lg bg-emerald-600/30 border border-emerald-400 flex items-center justify-center text-emerald-300 shadow-md">
            <BatteryCharging className="w-4 h-4" />
          </div>
          <span className="mt-1 px-1 rounded bg-black/80 text-[8px] font-mono text-emerald-300 border border-emerald-500/40">
            {d.name}
          </span>
        </div>
      ))}

      {/* 13. Live Fleet Robots / AGV Telemetry */}
      {showVehicles && (
        <>
          {/* AMR-01 */}
          <div
            style={{ left: `${robotPose.x}%`, top: `${robotPose.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center pointer-events-none transition-all duration-300"
          >
            <div className="w-7 h-7 rounded-xl bg-blue-600 border-2 border-white shadow-xl shadow-blue-500/60 flex items-center justify-center text-white">
              <Bot className="w-3.5 h-3.5" />
            </div>
            <span className="mt-0.5 px-1 py-0.2 rounded bg-black/90 text-[8px] font-mono font-bold text-sky-300 border border-sky-400/40">
              AMR-01
            </span>
          </div>

          {/* AGV-02 Heavy Pallet */}
          <div
            style={{ left: `${agvPose.x}%`, top: `${agvPose.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center pointer-events-none transition-all duration-300"
          >
            <div className="w-7 h-7 rounded-xl bg-indigo-600 border-2 border-white shadow-xl shadow-indigo-500/60 flex items-center justify-center text-white">
              <Truck className="w-3.5 h-3.5" />
            </div>
            <span className="mt-0.5 px-1 py-0.2 rounded bg-black/90 text-[8px] font-mono font-bold text-indigo-300 border border-indigo-400/40">
              AGV-02
            </span>
          </div>
        </>
      )}

      {/* 14. Live Drawing preview when dragging to create wall / zone / lane */}
      {drawingState && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-35">
          {drawingState.tool === 'wall' || drawingState.tool === 'vwall' || drawingState.tool === 'lane' ? (
            <line
              x1={`${drawingState.startX}%`}
              y1={`${drawingState.startY}%`}
              x2={`${drawingState.currentX}%`}
              y2={`${drawingState.currentY}%`}
              stroke={drawingState.tool === 'wall' || drawingState.tool === 'vwall' ? '#F43F5E' : '#38BDF8'}
              strokeWidth="3"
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
