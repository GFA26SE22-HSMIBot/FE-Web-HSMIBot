import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Plus, 
  ShieldBan, 
  PenTool, 
  Zap, 
  Move, 
  Trash2, 
  Edit3, 
  Check, 
  X, 
  Bot, 
  MapPin, 
  Sliders, 
  RotateCcw, 
  AlertTriangle, 
  Sparkles, 
  Layers, 
  ChevronRight,
  Maximize2,
  CheckCircle2,
  HelpCircle,
  Eye,
  Info,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  RefreshCw
} from 'lucide-react';
import { MapZone, MapWall, Waypoint, RobotPosition, MobileLanguage, MobileUserProfile } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface MapEditScreenProps {
  user: MobileUserProfile;
  lang: MobileLanguage;
  initialZones: MapZone[];
  initialWalls: MapWall[];
  initialWaypoints: Waypoint[];
  robotPosition: RobotPosition;
  backRequestTrigger?: number;
  onSave: (updatedZones: MapZone[], updatedWalls: MapWall[], updatedWaypoints: Waypoint[]) => void;
  onCancel: () => void;
}

export const MapEditScreen: React.FC<MapEditScreenProps> = ({
  user,
  lang,
  initialZones,
  initialWalls,
  initialWaypoints,
  robotPosition,
  backRequestTrigger = 0,
  onSave,
  onCancel
}) => {
  const t = mobileTranslations[lang];

  // Editable State
  const [zones, setZones] = useState<MapZone[]>(initialZones);
  const [walls, setWalls] = useState<MapWall[]>(initialWalls);
  const [waypoints, setWaypoints] = useState<Waypoint[]>(initialWaypoints);

  // Selection state (can select either a zone or a wall)
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(zones[1]?.id || null);
  const [selectedWallId, setSelectedWallId] = useState<string | null>(null);

  // Modals
  const [showToolsDrawer, setShowToolsDrawer] = useState<boolean>(false);
  const [showConfirmSaveModal, setShowConfirmSaveModal] = useState<boolean>(false);
  const [showUnsavedChangesModal, setShowUnsavedChangesModal] = useState<boolean>(false);
  const [showAddZoneModal, setShowAddZoneModal] = useState<boolean>(false);
  const [showAddWallModal, setShowAddWallModal] = useState<boolean>(false);
  const [editingItemName, setEditingItemName] = useState<{ type: 'zone' | 'wall'; id: string; name: string } | null>(null);

  // Add Zone Form inputs
  const [newZoneName, setNewZoneName] = useState<string>('');
  const [newZoneType, setNewZoneType] = useState<'patrol_allowed' | 'restricted'>('patrol_allowed');
  const [newZoneWidth, setNewZoneWidth] = useState<number>(35);
  const [newZoneHeight, setNewZoneHeight] = useState<number>(28);

  // Add Wall Form inputs
  const [newWallName, setNewWallName] = useState<string>('');
  const [newWallOrientation, setNewWallOrientation] = useState<'vertical' | 'horizontal'>('vertical');

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Determine if there are unsaved changes
  const hasUnsavedChanges = useMemo(() => {
    return (
      JSON.stringify(zones) !== JSON.stringify(initialZones) ||
      JSON.stringify(walls) !== JSON.stringify(initialWalls) ||
      JSON.stringify(waypoints) !== JSON.stringify(initialWaypoints)
    );
  }, [zones, walls, waypoints, initialZones, initialWalls, initialWaypoints]);

  // Intercept Back Button from Mobile Header
  const prevTriggerRef = useRef<number>(backRequestTrigger);
  useEffect(() => {
    if (backRequestTrigger > prevTriggerRef.current) {
      prevTriggerRef.current = backRequestTrigger;
      if (hasUnsavedChanges) {
        setShowUnsavedChangesModal(true);
      } else {
        onCancel();
      }
    }
  }, [backRequestTrigger, hasUnsavedChanges, onCancel]);

  // Canvas Reference for Touch/Pointer Drag Math
  const mapCanvasRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef<{
    targetType: 'zone' | 'wall';
    id: string;
    actionType: 'move' | 'resize-se';
    startX: number;
    startY: number;
    initialX: number;
    initialY: number;
    initialW: number;
    initialH: number;
  } | null>(null);

  // Synchronize Waypoints with Zones when zones change
  const syncWaypointForZone = (zoneId: string, zx: number, zy: number, zw: number, zh: number, zName: string) => {
    setWaypoints((prev) => {
      const exists = prev.some((wp) => wp.zoneId === zoneId);
      if (!exists) return prev;
      return prev.map((wp) => {
        if (wp.zoneId === zoneId) {
          return {
            ...wp,
            nameVI: zName,
            nameEN: zName,
            x: Math.round(zx + zw / 2),
            y: Math.round(zy + zh / 2)
          };
        }
        return wp;
      });
    });
  };

  // Drag and Resize Pointer Events Handler for ZONES
  const handlePointerDownZone = (e: React.PointerEvent, zoneId: string, actionType: 'move' | 'resize-se') => {
    e.stopPropagation();
    setSelectedZoneId(zoneId);
    setSelectedWallId(null);

    const zone = zones.find((z) => z.id === zoneId);
    if (!zone || !mapCanvasRef.current) return;

    (e.target as HTMLElement).setPointerCapture(e.pointerId);

    isDraggingRef.current = {
      targetType: 'zone',
      id: zoneId,
      actionType: actionType,
      startX: e.clientX,
      startY: e.clientY,
      initialX: zone.x,
      initialY: zone.y,
      initialW: zone.width,
      initialH: zone.height
    };
  };

  // Drag and Resize Pointer Events Handler for WALLS (TƯỜNG CŨNG CÓ THỂ KÉO DI CHUYỂN & CO GIÃN)
  const handlePointerDownWall = (e: React.PointerEvent, wallId: string, actionType: 'move' | 'resize-se') => {
    e.stopPropagation();
    setSelectedWallId(wallId);
    setSelectedZoneId(null);

    const wall = walls.find((w) => w.id === wallId);
    if (!wall || !mapCanvasRef.current) return;

    (e.target as HTMLElement).setPointerCapture(e.pointerId);

    isDraggingRef.current = {
      targetType: 'wall',
      id: wallId,
      actionType: actionType,
      startX: e.clientX,
      startY: e.clientY,
      initialX: wall.x ?? wall.x1 ?? 10,
      initialY: wall.y ?? wall.y1 ?? 10,
      initialW: wall.width ?? (Math.max(4, Math.abs((wall.x2 || 0) - (wall.x1 || 0)))),
      initialH: wall.height ?? (Math.max(4, Math.abs((wall.y2 || 0) - (wall.y1 || 0))))
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current || !mapCanvasRef.current) return;

    const drag = isDraggingRef.current;
    const rect = mapCanvasRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const deltaXPercent = ((e.clientX - drag.startX) / rect.width) * 100;
    const deltaYPercent = ((e.clientY - drag.startY) / rect.height) * 100;

    if (drag.targetType === 'zone') {
      if (drag.actionType === 'move') {
        const newX = Math.min(88, Math.max(2, Math.round(drag.initialX + deltaXPercent)));
        const newY = Math.min(88, Math.max(2, Math.round(drag.initialY + deltaYPercent)));

        setZones((prev) =>
          prev.map((z) => {
            if (z.id === drag.id) {
              syncWaypointForZone(z.id, newX, newY, z.width, z.height, z.name);
              return { ...z, x: newX, y: newY };
            }
            return z;
          })
        );
      } else if (drag.actionType === 'resize-se') {
        const newW = Math.min(80, Math.max(10, Math.round(drag.initialW + deltaXPercent)));
        const newH = Math.min(80, Math.max(10, Math.round(drag.initialH + deltaYPercent)));

        setZones((prev) =>
          prev.map((z) => {
            if (z.id === drag.id) {
              syncWaypointForZone(z.id, z.x, z.y, newW, newH, z.name);
              return { ...z, width: newW, height: newH };
            }
            return z;
          })
        );
      }
    } else if (drag.targetType === 'wall') {
      // DRAG & RESIZE FOR WALLS
      if (drag.actionType === 'move') {
        const newX = Math.min(94, Math.max(2, Math.round(drag.initialX + deltaXPercent)));
        const newY = Math.min(94, Math.max(2, Math.round(drag.initialY + deltaYPercent)));

        setWalls((prev) =>
          prev.map((w) => {
            if (w.id === drag.id) {
              return { ...w, x: newX, y: newY };
            }
            return w;
          })
        );
      } else if (drag.actionType === 'resize-se') {
        const newW = Math.min(90, Math.max(2, Math.round(drag.initialW + deltaXPercent)));
        const newH = Math.min(90, Math.max(2, Math.round(drag.initialH + deltaYPercent)));

        setWalls((prev) =>
          prev.map((w) => {
            if (w.id === drag.id) {
              return { ...w, width: newW, height: newH };
            }
            return w;
          })
        );
      }
    }
  };

  const handlePointerUp = () => {
    isDraggingRef.current = null;
  };

  // Add Zone Handler
  const handleCreateZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newZoneName.trim()) return;

    const isRestricted = newZoneType === 'restricted';
    const zoneId = `zone_${Date.now()}`;
    const posX = Math.floor(Math.random() * 25) + 25;
    const posY = Math.floor(Math.random() * 25) + 25;

    const newZone: MapZone = {
      id: zoneId,
      name: newZoneName.trim(),
      type: newZoneType,
      x: posX,
      y: posY,
      width: newZoneWidth,
      height: newZoneHeight,
      color: isRestricted ? '#ef4444' : '#10b981'
    };

    setZones((prev) => [...prev, newZone]);
    setSelectedZoneId(zoneId);
    setSelectedWallId(null);

    // Sync Waypoint Realtime if patrol allowed
    if (!isRestricted) {
      const newWp: Waypoint = {
        id: `wp_${zoneId}`,
        nameVI: newZoneName.trim(),
        nameEN: newZoneName.trim(),
        x: Math.round(posX + newZoneWidth / 2),
        y: Math.round(posY + newZoneHeight / 2),
        zoneId: zoneId,
        status: 'pending'
      };
      setWaypoints((prev) => [...prev, newWp]);
    }

    setShowAddZoneModal(false);
    setNewZoneName('');
    showToast(
      lang === 'vi'
        ? `✅ Đã tạo khu vực "${newZone.name}"! Bạn có thể kéo thả trực tiếp trên bản đồ.`
        : `✅ Zone "${newZone.name}" created! Drag directly on canvas to reposition.`
    );
  };

  // Add Custom Wall Handler
  const handleCreateWall = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWallName.trim()) return;

    const wallId = `wall_custom_${Date.now()}`;
    const isVert = newWallOrientation === 'vertical';

    const newWall: MapWall = {
      id: wallId,
      name: newWallName.trim(),
      type: 'custom',
      x: 48,
      y: 20,
      width: isVert ? 3 : 36,
      height: isVert ? 36 : 3
    };

    setWalls((prev) => [...prev, newWall]);
    setSelectedWallId(wallId);
    setSelectedZoneId(null);
    setShowAddWallModal(false);
    setNewWallName('');
    showToast(
      lang === 'vi'
        ? `🧱 Đã tạo tường cản tùy chỉnh "${newWall.name}". Bạn có thể kéo để di chuyển và kéo góc để co giãn!`
        : `🧱 Created custom obstacle wall "${newWall.name}". Drag to move or resize!`
    );
  };

  // Rename Zone or Wall
  const handleSaveRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItemName || !editingItemName.name.trim()) return;

    const { type, id, name } = editingItemName;
    if (type === 'zone') {
      setZones((prev) =>
        prev.map((z) => (z.id === id ? { ...z, name: name.trim() } : z))
      );
      setWaypoints((prev) =>
        prev.map((wp) =>
          wp.zoneId === id
            ? { ...wp, nameVI: name.trim(), nameEN: name.trim() }
            : wp
        )
      );
      showToast(lang === 'vi' ? 'Đã đổi tên khu vực' : 'Zone renamed successfully');
    } else {
      setWalls((prev) =>
        prev.map((w) => (w.id === id ? { ...w, name: name.trim() } : w))
      );
      showToast(lang === 'vi' ? 'Đã đổi tên tường cản' : 'Wall renamed successfully');
    }
    setEditingItemName(null);
  };

  // Delete Zone
  const handleDeleteZone = (zoneId: string) => {
    if (zoneId === 'zone_dock') {
      showToast(lang === 'vi' ? '⚠️ Không thể xóa trạm sạc mặc định!' : '⚠️ Cannot delete default dock station!');
      return;
    }
    setZones((prev) => prev.filter((z) => z.id !== zoneId));
    setWaypoints((prev) => prev.filter((wp) => wp.zoneId !== zoneId));
    if (selectedZoneId === zoneId) setSelectedZoneId(null);
    showToast(lang === 'vi' ? 'Đã xóa khu vực' : 'Zone removed');
  };

  // Delete Wall
  const handleDeleteWall = (wallId: string) => {
    setWalls((prev) => prev.filter((w) => w.id !== wallId));
    if (selectedWallId === wallId) setSelectedWallId(null);
    showToast(lang === 'vi' ? 'Đã xóa tường cản' : 'Wall removed');
  };

  // Step resize for Zones
  const handleZoneStepResize = (deltaW: number, deltaH: number) => {
    if (!selectedZoneId) return;
    setZones((prev) =>
      prev.map((z) => {
        if (z.id === selectedZoneId) {
          const nw = Math.min(80, Math.max(10, z.width + deltaW));
          const nh = Math.min(80, Math.max(10, z.height + deltaH));
          syncWaypointForZone(z.id, z.x, z.y, nw, nh, z.name);
          return { ...z, width: nw, height: nh };
        }
        return z;
      })
    );
  };

  // Step move for Zones
  const handleZoneStepMove = (deltaX: number, deltaY: number) => {
    if (!selectedZoneId) return;
    setZones((prev) =>
      prev.map((z) => {
        if (z.id === selectedZoneId) {
          const nx = Math.min(88, Math.max(2, z.x + deltaX));
          const ny = Math.min(88, Math.max(2, z.y + deltaY));
          syncWaypointForZone(z.id, nx, ny, z.width, z.height, z.name);
          return { ...z, x: nx, y: ny };
        }
        return z;
      })
    );
  };

  // Step resize for Walls (TƯỜNG: Co giãn kích thước dài / dày)
  const handleWallStepResize = (deltaW: number, deltaH: number) => {
    if (!selectedWallId) return;
    setWalls((prev) =>
      prev.map((w) => {
        if (w.id === selectedWallId) {
          const nw = Math.min(90, Math.max(2, (w.width ?? 3) + deltaW));
          const nh = Math.min(90, Math.max(2, (w.height ?? 3) + deltaH));
          return { ...w, width: nw, height: nh };
        }
        return w;
      })
    );
  };

  // Step move for Walls (TƯỜNG: Di chuyển tọa độ)
  const handleWallStepMove = (deltaX: number, deltaY: number) => {
    if (!selectedWallId) return;
    setWalls((prev) =>
      prev.map((w) => {
        if (w.id === selectedWallId) {
          const nx = Math.min(94, Math.max(2, (w.x ?? 0) + deltaX));
          const ny = Math.min(94, Math.max(2, (w.y ?? 0) + deltaY));
          return { ...w, x: nx, y: ny };
        }
        return w;
      })
    );
  };

  // Toggle Wall Orientation (Xoay Ngang <-> Dọc)
  const handleToggleWallOrientation = () => {
    if (!selectedWallId) return;
    setWalls((prev) =>
      prev.map((w) => {
        if (w.id === selectedWallId) {
          const currW = w.width ?? 3;
          const currH = w.height ?? 30;
          return { ...w, width: currH, height: currW };
        }
        return w;
      })
    );
    showToast(lang === 'vi' ? '🔄 Đã xoay chiều tường (Ngang / Dọc)' : '🔄 Swapped wall orientation');
  };

  const selectedZone = zones.find((z) => z.id === selectedZoneId);
  const selectedWall = walls.find((w) => w.id === selectedWallId);

  return (
    <div className="min-h-full p-4 space-y-4 pb-28 select-none bg-slate-50 text-slate-900 relative">
      
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-14 left-4 right-4 z-50 bg-white/95 border border-emerald-200 text-emerald-950 px-4 py-3 rounded-2xl shadow-xl shadow-emerald-500/10 flex items-center gap-3 backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold leading-snug flex-1">{toastMessage}</span>
        </div>
      )}

      {/* Top Action Bar: Tools Drawer Button & Confirm Save Button */}
      <div className="flex items-center justify-between gap-2">
        
        {/* Button to Open Drawing Tools Drawer */}
        <button
          type="button"
          onClick={() => setShowToolsDrawer(true)}
          className="flex-1 py-2.5 px-3 bg-white hover:bg-slate-50 border border-slate-300 rounded-2xl text-xs font-bold text-slate-800 flex items-center justify-between shadow-2xs transition active:scale-98 cursor-pointer"
        >
          <div className="flex items-center space-x-2">
            <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
              <PenTool className="w-3.5 h-3.5" />
            </div>
            <span>{lang === 'vi' ? 'Công Cụ Vẽ & Thêm Khu Vực' : 'Drawing & Zone Tools'}</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        {/* Primary Save / Confirm Button */}
        <button
          type="button"
          onClick={() => setShowConfirmSaveModal(true)}
          className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs rounded-2xl shadow-md shadow-blue-500/20 flex items-center space-x-1.5 transition active:scale-95 cursor-pointer shrink-0"
        >
          <Check className="w-4 h-4" />
          <span>{lang === 'vi' ? 'Xác Nhận' : 'Confirm'}</span>
        </button>

      </div>

      {/* Instructions Pill */}
      <div className="p-2.5 bg-blue-50/80 border border-blue-200 rounded-2xl flex items-center justify-between text-blue-900 text-[11px] font-medium">
        <div className="flex items-center space-x-2">
          <Info className="w-4 h-4 text-blue-600 shrink-0" />
          <span>
            {lang === 'vi' 
              ? 'Chạm & Kéo trực tiếp khu vực hoặc tường để di chuyển. Kéo góc dưới-phải để co giãn kích thước.' 
              : 'Touch & Drag zones or walls to move. Drag the bottom-right handle to resize.'}
          </span>
        </div>
      </div>

      {/* 2D Interactive SLAM Editor Canvas */}
      <div 
        ref={mapCanvasRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="relative aspect-4/3 rounded-3xl overflow-hidden bg-slate-950 border-2 border-slate-800 shadow-xl p-3 select-none touch-none"
      >
        {/* Grid Background */}
        <div className="w-full h-full rounded-2xl border border-slate-800 bg-[radial-gradient(#334155_1.5px,transparent_1.5px)] [background-size:18px_18px] relative overflow-hidden">
          
          {/* Outer Boundary Wall (Scanned by LiDAR) */}
          <div className="absolute inset-2 border-2 border-slate-700/80 rounded-xl pointer-events-none" />

          {/* 1. SCANNED WALLS & CUSTOM WALLS (TOUCH DRAG & RESIZE ACTIVE!) */}
          {walls.map((wall) => {
            const isScanned = wall.type === 'scanned';
            const isSelected = selectedWallId === wall.id;
            const wallLeft = wall.x ?? wall.x1 ?? 10;
            const wallTop = wall.y ?? wall.y1 ?? 10;
            const wallW = wall.width ?? (Math.max(4, Math.abs((wall.x2 || 0) - (wall.x1 || 0))));
            const wallH = wall.height ?? (Math.max(4, Math.abs((wall.y2 || 0) - (wall.y1 || 0))));

            return (
              <div
                key={wall.id}
                onPointerDown={(e) => handlePointerDownWall(e, wall.id, 'move')}
                style={{
                  left: `${wallLeft}%`,
                  top: `${wallTop}%`,
                  width: `${wallW}%`,
                  height: `${wallH}%`,
                  minWidth: '6px',
                  minHeight: '6px'
                }}
                className={`absolute z-20 cursor-grab active:cursor-grabbing rounded-full transition-shadow touch-none ${
                  isScanned
                    ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.7)] ring-1 ring-sky-300'
                    : 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.9)] ring-1 ring-amber-300'
                } ${isSelected ? 'ring-2 ring-white scale-102 shadow-2xl' : ''}`}
              >
                {/* Wall Label Tag */}
                <div className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap flex items-center gap-1 pointer-events-none">
                  <span className={`text-[7px] font-mono font-bold px-1.5 py-0.5 rounded shadow-xs border ${
                    isScanned
                      ? 'bg-slate-900 text-sky-300 border-sky-500/40'
                      : 'bg-amber-950 text-amber-300 border-amber-500/60'
                  }`}>
                    {wall.name}
                  </span>
                </div>

                {/* DRAG RESIZE HANDLE FOR WALL (SE corner) */}
                {isSelected && (
                  <div
                    onPointerDown={(e) => handlePointerDownWall(e, wall.id, 'resize-se')}
                    className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full bg-amber-600 text-white border-2 border-white flex items-center justify-center cursor-nwse-resize shadow-lg z-30 animate-pulse pointer-events-auto"
                    title="Kéo góc này để co giãn chiều dài/chiều dày của tường"
                  >
                    <Maximize2 className="w-2.5 h-2.5 rotate-90" />
                  </div>
                )}
              </div>
            );
          })}

          {/* 2. CUSTOM ZONES (Allowed = Green Dashed, Restricted = Red Dashed, Dock = Blue) */}
          {zones.map((zone) => {
            const isSelected = selectedZoneId === zone.id;
            const isRestricted = zone.type === 'restricted';
            const isDock = zone.type === 'dock';

            return (
              <div
                key={zone.id}
                onPointerDown={(e) => handlePointerDownZone(e, zone.id, 'move')}
                style={{
                  left: `${zone.x}%`,
                  top: `${zone.y}%`,
                  width: `${zone.width}%`,
                  height: `${zone.height}%`
                }}
                className={`absolute rounded-xl transition-shadow cursor-grab active:cursor-grabbing z-10 flex flex-col justify-between p-1.5 touch-none ${
                  isDock
                    ? 'border-2 border-dashed border-sky-400 bg-sky-500/20'
                    : isRestricted
                    ? 'border-2 border-dashed border-red-500 bg-red-500/20'
                    : 'border-2 border-dashed border-emerald-400 bg-emerald-500/20'
                } ${isSelected ? 'ring-2 ring-white shadow-xl shadow-blue-500/30' : ''}`}
              >
                {/* Zone Header with Name & Edit Icon */}
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-[8px] font-mono font-bold px-1 rounded shadow-xs truncate max-w-[80%] ${
                    isDock 
                      ? 'bg-sky-700 text-white' 
                      : isRestricted 
                      ? 'bg-red-700 text-white' 
                      : 'bg-emerald-700 text-white'
                  }`}>
                    {zone.name}
                  </span>

                  {/* Edit Name Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingItemName({ type: 'zone', id: zone.id, name: zone.name });
                    }}
                    className="w-4 h-4 rounded bg-slate-900/80 text-white flex items-center justify-center hover:bg-blue-600 transition cursor-pointer shrink-0"
                    title="Chỉnh sửa tên khu vực"
                  >
                    <Edit3 className="w-2.5 h-2.5" />
                  </button>
                </div>

                {/* Footer Info & Drag Hint */}
                <div className="text-[7px] font-mono font-bold flex items-center justify-between opacity-90">
                  <span className={isRestricted ? 'text-red-300' : isDock ? 'text-sky-300' : 'text-emerald-300'}>
                    {isDock ? '⚡ DOCK' : isRestricted ? '⛔ NO-GO' : '🛡️ PATROL'}
                  </span>
                  <span className="text-slate-300">
                    {zone.width}x{zone.height}%
                  </span>
                </div>

                {/* DRAG RESIZE HANDLE AT BOTTOM RIGHT (SE) */}
                {isSelected && (
                  <div
                    onPointerDown={(e) => handlePointerDownZone(e, zone.id, 'resize-se')}
                    className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full bg-blue-600 text-white border-2 border-white flex items-center justify-center cursor-nwse-resize shadow-lg z-30 animate-pulse pointer-events-auto"
                    title="Kéo góc này để điều chỉnh kích thước"
                  >
                    <Maximize2 className="w-2.5 h-2.5 rotate-90" />
                  </div>
                )}

              </div>
            );
          })}

          {/* 3. ROBOT LIVE POSITION (Always visible in edit mode) */}
          <div 
            style={{ left: `${robotPosition.x}%`, top: `${robotPosition.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none transition-all duration-700"
          >
            <div className="relative flex items-center justify-center">
              <span className="animate-ping absolute inline-flex h-8 w-8 rounded-full bg-emerald-400 opacity-60"></span>
              <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg border-2 border-white">
                <Bot className="w-3.5 h-3.5" />
              </div>
              <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[7px] font-mono font-bold px-1 rounded bg-slate-900 text-emerald-400 border border-emerald-400/40">
                ROBOT LIVE
              </span>
            </div>
          </div>

        </div>

        {/* Canvas HUD */}
        <div className="absolute top-5 left-5 right-5 flex items-center justify-between pointer-events-none">
          <div className="bg-slate-950/80 backdrop-blur-xs text-white text-[9px] font-mono px-2.5 py-1 rounded-xl border border-white/10 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping"></span>
            <span>MAP EDITOR • TOUCH & DRAG ACTIVE</span>
          </div>

          <div className="bg-slate-950/80 backdrop-blur-xs text-white text-[9px] font-mono px-2.5 py-1 rounded-xl border border-white/10">
            {zones.length} Zones • {walls.length} Walls
          </div>
        </div>

      </div>

      {/* Selected Zone Quick Controls & Renaming */}
      {selectedZone && (
        <div className="bg-white rounded-3xl p-4 border border-blue-200 shadow-2xs space-y-3 animate-in fade-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs">
                <Move className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center space-x-1.5">
                  <h4 className="text-xs font-black text-slate-900 truncate max-w-[180px]">
                    {selectedZone.name}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setEditingItemName({ type: 'zone', id: selectedZone.id, name: selectedZone.name })}
                    className="text-blue-600 hover:text-blue-700 p-1 cursor-pointer"
                    title="Đổi tên"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 font-medium">
                  {lang === 'vi' ? 'Kích thước & tinh chỉnh nhanh' : 'Size & quick step resizing'}
                </p>
              </div>
            </div>

            {selectedZone.id !== 'zone_dock' && (
              <button
                type="button"
                onClick={() => handleDeleteZone(selectedZone.id)}
                className="px-2 py-1 text-red-600 bg-red-50 hover:bg-red-100 rounded-xl text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Xóa' : 'Delete'}</span>
              </button>
            )}
          </div>

          {/* Step resizing buttons */}
          <div className="grid grid-cols-4 gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleZoneStepResize(-4, 0)}
              className="py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer"
            >
              - Rộng
            </button>
            <button
              type="button"
              onClick={() => handleZoneStepResize(4, 0)}
              className="py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer"
            >
              + Rộng
            </button>
            <button
              type="button"
              onClick={() => handleZoneStepResize(0, -4)}
              className="py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer"
            >
              - Cao
            </button>
            <button
              type="button"
              onClick={() => handleZoneStepResize(0, 4)}
              className="py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer"
            >
              + Cao
            </button>
          </div>

          {/* Step Move Buttons */}
          <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px] font-medium text-slate-500">
            <span>{lang === 'vi' ? 'Dời vị trí:' : 'Nudge move:'}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleZoneStepMove(0, -3)}
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold transition cursor-pointer"
                title="Lên"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleZoneStepMove(-3, 0)}
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold transition cursor-pointer"
                title="Trái"
              >
                <ChevronRight className="w-3.5 h-3.5 rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => handleZoneStepMove(0, 3)}
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold transition cursor-pointer"
                title="Xuống"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleZoneStepMove(3, 0)}
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold transition cursor-pointer"
                title="Phải"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selected Wall Controls (TƯỜNG CŨNG CÓ THỂ ĐỔI TÊN, CO GIÃN, DI CHUYỂN, XOAY NGANG/DỌC) */}
      {selectedWall && (
        <div className="bg-white rounded-3xl p-4 border border-amber-200 shadow-2xs space-y-3 animate-in fade-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-xs">
                <PenTool className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center space-x-1.5">
                  <h4 className="text-xs font-black text-slate-900 truncate max-w-[180px]">
                    {selectedWall.name}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setEditingItemName({ type: 'wall', id: selectedWall.id, name: selectedWall.name })}
                    className="text-amber-600 hover:text-amber-700 p-1 cursor-pointer"
                    title="Đổi tên tường cản"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[10px] text-amber-700 font-medium">
                  {selectedWall.type === 'scanned' 
                    ? (lang === 'vi' ? 'Tường quét Laser LiDAR (Cyan)' : 'LiDAR Scanned Wall')
                    : (lang === 'vi' ? 'Tường cản ảo tự tạo (Màu hổ phách)' : 'Custom Obstacle Wall')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Rotate Horizontal / Vertical Button */}
              <button
                type="button"
                onClick={handleToggleWallOrientation}
                className="px-2 py-1 text-amber-800 bg-amber-100 hover:bg-amber-200 rounded-xl text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                title="Xoay ngang / dọc"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{lang === 'vi' ? 'Xoay' : 'Rotate'}</span>
              </button>

              {/* Delete Wall (for custom walls) */}
              {selectedWall.type === 'custom' && (
                <button
                  type="button"
                  onClick={() => handleDeleteWall(selectedWall.id)}
                  className="px-2 py-1 text-red-600 bg-red-50 hover:bg-red-100 rounded-xl text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Xóa' : 'Delete'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Wall Step Resizing Buttons (Dài / Dày) */}
          <div className="grid grid-cols-4 gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleWallStepResize(-3, 0)}
              className="py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer"
            >
              - Dài/Rộng
            </button>
            <button
              type="button"
              onClick={() => handleWallStepResize(3, 0)}
              className="py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer"
            >
              + Dài/Rộng
            </button>
            <button
              type="button"
              onClick={() => handleWallStepResize(0, -3)}
              className="py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer"
            >
              - Dày/Cao
            </button>
            <button
              type="button"
              onClick={() => handleWallStepResize(0, 3)}
              className="py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer"
            >
              + Dày/Cao
            </button>
          </div>

          {/* Wall Step Movement Buttons */}
          <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px] font-medium text-slate-500">
            <span>{lang === 'vi' ? 'Dời vị trí tường:' : 'Nudge wall:'}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleWallStepMove(0, -3)}
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold transition cursor-pointer"
                title="Lên"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleWallStepMove(-3, 0)}
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold transition cursor-pointer"
                title="Trái"
              >
                <ChevronRight className="w-3.5 h-3.5 rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => handleWallStepMove(0, 3)}
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold transition cursor-pointer"
                title="Xuống"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleWallStepMove(3, 0)}
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold transition cursor-pointer"
                title="Phải"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. DRAWING TOOLS MODAL / DRAWER (CHỌN PHƯƠNG THỨC VẼ APP CUNG CẤP)        */}
      {/* ========================================================================= */}
      {showToolsDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 border border-slate-200 shadow-2xl space-y-4">
            
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <PenTool className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    {lang === 'vi' ? 'Phương Thức Hỗ Trợ Vẽ Bản Đồ' : 'Map Drawing & Zoning Tools'}
                  </h3>
                  <p className="text-[10px] text-slate-500 font-medium">
                    {lang === 'vi' ? 'Chọn loại khu vực hoặc vật cản muốn thêm' : 'Select zone or barrier tool to add'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowToolsDrawer(false)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 pt-1">
              
              {/* Option 1: Allowed Zone (Khu vực di chuyển / tuần tra nét đứt xanh) */}
              <button
                type="button"
                onClick={() => {
                  setShowToolsDrawer(false);
                  setNewZoneType('patrol_allowed');
                  setNewZoneName(lang === 'vi' ? `Khu Vực Hợp Lệ ${zones.length + 1}` : `Patrol Zone ${zones.length + 1}`);
                  setShowAddZoneModal(true);
                }}
                className="w-full p-3.5 rounded-2xl border border-emerald-300 bg-emerald-50/70 hover:bg-emerald-100 flex items-center justify-between transition cursor-pointer text-left group"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
                      <span>{lang === 'vi' ? '+ Khu Vực Hợp Lệ (Allowed)' : '+ Allowed Patrol Zone'}</span>
                    </div>
                    <div className="text-[10px] text-emerald-700 font-medium">
                      {lang === 'vi' ? 'Đường nét đứt xanh • Cho phép robot tuần tra' : 'Green dashed • Syncs to waypoints'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-600 group-hover:translate-x-0.5 transition" />
              </button>

              {/* Option 2: Restricted Zone (Khu vực cấm nét đứt đỏ) */}
              <button
                type="button"
                onClick={() => {
                  setShowToolsDrawer(false);
                  setNewZoneType('restricted');
                  setNewZoneName(lang === 'vi' ? `Khu Vực Cấm ${zones.length + 1}` : `No-Go Area ${zones.length + 1}`);
                  setShowAddZoneModal(true);
                }}
                className="w-full p-3.5 rounded-2xl border border-red-300 bg-red-50/70 hover:bg-red-100 flex items-center justify-between transition cursor-pointer text-left group"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <ShieldBan className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-red-950 flex items-center gap-1.5">
                      <span>{lang === 'vi' ? '+ Khu Vực Cấm (No-Go)' : '+ Restricted No-Go Zone'}</span>
                    </div>
                    <div className="text-[10px] text-red-700 font-medium">
                      {lang === 'vi' ? 'Đường nét đứt đỏ • Robot tự động tránh' : 'Red dashed • Virtual forbidden area'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-red-600 group-hover:translate-x-0.5 transition" />
              </button>

              {/* Option 3: Custom Obstacle Wall (Tường vật cản tự tạo màu hổ phách) */}
              <button
                type="button"
                onClick={() => {
                  setShowToolsDrawer(false);
                  setNewWallName(lang === 'vi' ? `Tường Ngăn ${walls.filter(w => w.type === 'custom').length + 1}` : `Barrier ${walls.filter(w => w.type === 'custom').length + 1}`);
                  setShowAddWallModal(true);
                }}
                className="w-full p-3.5 rounded-2xl border border-amber-300 bg-amber-50/70 hover:bg-amber-100 flex items-center justify-between transition cursor-pointer text-left group"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <PenTool className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                      <span>{lang === 'vi' ? '+ Tường / Vật Cản Tùy Chỉnh' : '+ Custom Obstacle Wall'}</span>
                    </div>
                    <div className="text-[10px] text-amber-700 font-medium">
                      {lang === 'vi' ? 'Dải màu hổ phách • Kéo di chuyển & co giãn tùy ý' : 'Amber line • Drag to move & resize'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-amber-600 group-hover:translate-x-0.5 transition" />
              </button>

            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. CONFIRM SAVE MODAL (KHI ẤN NÚT "XÁC NHẬN" TRÊN HEADER)                 */}
      {/* ========================================================================= */}
      {showConfirmSaveModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 border border-slate-200 shadow-2xl space-y-4 animate-in zoom-in-95">
            
            <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-base font-black text-slate-900">
                {lang === 'vi' ? 'Xác Nhận Lưu Bản Đồ SLAM?' : 'Confirm & Save SLAM Map?'}
              </h3>
              <p className="text-xs text-slate-500 font-medium leading-relaxed">
                {lang === 'vi' 
                  ? 'Bản đồ mới sẽ được đồng bộ ngay lập tức vào bộ nhớ điều hướng Nav2 của Robot HSMIBot.' 
                  : 'New zones and custom barriers will be synchronized to HSMIBot Nav2 navigation.'}
              </p>
            </div>

            {/* Map Changes Summary */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-1.5 font-medium">
              <div className="flex justify-between text-slate-700">
                <span>{lang === 'vi' ? 'Tổng số khu vực:' : 'Total Zones:'}</span>
                <span className="font-bold font-mono">{zones.length} khu vực</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>{lang === 'vi' ? 'Tường cản / vật cản:' : 'Total Walls & Barriers:'}</span>
                <span className="font-bold font-mono">{walls.length} tường</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>{lang === 'vi' ? 'Điểm tuần tra đồng bộ:' : 'Patrol Waypoints:'}</span>
                <span className="font-bold font-mono">{waypoints.length} điểm</span>
              </div>
            </div>

            {/* Action Buttons: Agree vs Cancel */}
            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmSaveModal(false)}
                className="flex-1 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy & Tiếp Tục Sửa' : 'Cancel & Edit'}
              </button>
              
              <button
                type="button"
                onClick={() => {
                  setShowConfirmSaveModal(false);
                  onSave(zones, walls, waypoints);
                }}
                className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs shadow-lg shadow-blue-500/25 transition cursor-pointer"
              >
                {lang === 'vi' ? 'Đồng Ý Lưu' : 'Approve & Save'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. UNSAVED CHANGES MODAL (KHI BẤM NÚT QUAY LẠI TRÊN HEADER MÀ CÓ THAY ĐỔI) */}
      {/* ========================================================================= */}
      {showUnsavedChangesModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 border border-slate-200 shadow-2xl space-y-4 animate-in zoom-in-95 relative">
            
            {/* Top Close Button (X) to stay in edit mode */}
            <button
              type="button"
              onClick={() => setShowUnsavedChangesModal(false)}
              className="absolute top-4 right-4 w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition cursor-pointer"
              title="Ở lại tiếp tục chỉnh sửa"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto shadow-inner">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-base font-black text-slate-900">
                {lang === 'vi' ? 'Thay Đổi Chưa Được Lưu!' : 'Unsaved Map Changes!'}
              </h3>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                {lang === 'vi' 
                  ? 'Bạn đã thực hiện thay đổi trên bản đồ (di chuyển vị trí hoặc co giãn khu vực/tường). Bạn có muốn xác nhận và lưu các thay đổi này trước khi thoát không?' 
                  : 'You have modified zones or wall barriers. Would you like to save these changes before leaving?'}
              </p>
            </div>

            <div className="pt-2 space-y-2">
              {/* Button: CÓ (LƯU & THOÁT) */}
              <button
                type="button"
                onClick={() => {
                  setShowUnsavedChangesModal(false);
                  onSave(zones, walls, waypoints);
                }}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs shadow-lg shadow-blue-500/25 transition cursor-pointer flex items-center justify-center space-x-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{lang === 'vi' ? 'Có (Xác Nhận & Lưu Thay Đổi)' : 'Yes (Save & Exit)'}</span>
              </button>

              <div className="flex gap-2">
                {/* Button: KHÔNG (HỦY BỎ & RA NGOÀI LUÔN) */}
                <button
                  type="button"
                  onClick={() => {
                    setShowUnsavedChangesModal(false);
                    onCancel();
                  }}
                  className="flex-1 py-2.5 rounded-2xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs transition cursor-pointer border border-red-200"
                >
                  {lang === 'vi' ? 'Không (Bỏ Thay Đổi)' : 'No (Discard)'}
                </button>

                {/* Button: Ở LẠI (TIẾP TỤC EDIT) */}
                <button
                  type="button"
                  onClick={() => setShowUnsavedChangesModal(false)}
                  className="flex-1 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer border border-slate-200"
                >
                  {lang === 'vi' ? 'Ở Lại Chỉnh Sửa' : 'Stay & Edit'}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. MODAL: TẠO KHU VỰC MỚI (CHỌN TÊN, KÍCH THƯỚC)                         */}
      {/* ========================================================================= */}
      {showAddZoneModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 border border-slate-200 shadow-2xl space-y-4">
            
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  newZoneType === 'restricted' ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'
                }`}>
                  {newZoneType === 'restricted' ? <ShieldBan className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </div>
                <h3 className="text-sm font-black text-slate-900">
                  {newZoneType === 'restricted' 
                    ? (lang === 'vi' ? 'Thêm Khu Vực Cấm' : 'Add Restricted Zone') 
                    : (lang === 'vi' ? 'Thêm Khu Vực Hợp Lệ' : 'Add Patrol Zone')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddZoneModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateZone} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  {lang === 'vi' ? 'Tên Khu Vực' : 'Zone Name'}
                </label>
                <input
                  type="text"
                  required
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                  placeholder={lang === 'vi' ? 'VD: Phòng Ngủ Master, Ban Công' : 'e.g. Master Bedroom, Balcony'}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:border-blue-600 shadow-2xs"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-slate-700">
                  <span>{lang === 'vi' ? 'Kích thước ban đầu' : 'Initial Size'}</span>
                  <span className="font-mono text-blue-600">{newZoneWidth}% x {newZoneHeight}%</span>
                </div>
                <input 
                  type="range" 
                  min="15" 
                  max="60" 
                  value={newZoneWidth} 
                  onChange={(e) => setNewZoneWidth(Number(e.target.value))}
                  className="w-full accent-blue-600" 
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddZoneModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
                >
                  {lang === 'vi' ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/25 transition cursor-pointer"
                >
                  {lang === 'vi' ? 'Tạo Khu Vực' : 'Create Zone'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. MODAL: TẠO TƯỜNG CẢN TÙY CHỈNH (CÓ CHỌN HƯỚNG NGANG/DỌC)               */}
      {/* ========================================================================= */}
      {showAddWallModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 border border-slate-200 shadow-2xl space-y-4">
            
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <PenTool className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black text-slate-900">
                  {lang === 'vi' ? 'Tạo Tường Cản Tùy Chỉnh' : 'Add Custom Obstacle Wall'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddWallModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateWall} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  {lang === 'vi' ? 'Tên Tường / Vật Cản' : 'Obstacle Wall Name'}
                </label>
                <input
                  type="text"
                  required
                  value={newWallName}
                  onChange={(e) => setNewWallName(e.target.value)}
                  placeholder={lang === 'vi' ? 'VD: Vách Kính, Tủ Đồ Chơi' : 'e.g. Glass Barrier, Toy Storage'}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:border-blue-600 shadow-2xs"
                />
              </div>

              {/* Orientation Selection */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700">
                  {lang === 'vi' ? 'Chiều Hướng Ban Đầu' : 'Initial Orientation'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewWallOrientation('vertical')}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      newWallOrientation === 'vertical'
                        ? 'bg-amber-100 text-amber-900 border-amber-400 shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {lang === 'vi' ? 'Dọc (Vertical)' : 'Vertical'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewWallOrientation('horizontal')}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      newWallOrientation === 'horizontal'
                        ? 'bg-amber-100 text-amber-900 border-amber-400 shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {lang === 'vi' ? 'Ngang (Horizontal)' : 'Horizontal'}
                  </button>
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-[11px] leading-tight">
                  {lang === 'vi'
                    ? 'Bạn có thể kéo trực tiếp để di chuyển và kéo góc để co giãn kích thước tường cản.'
                    : 'You can drag to reposition and drag the corner handle to resize.'}
                </span>
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddWallModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
                >
                  {lang === 'vi' ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-md shadow-amber-500/25 transition cursor-pointer"
                >
                  {lang === 'vi' ? 'Thêm Tường Cản' : 'Add Wall'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. MODAL: ĐỔI TÊN KHU VỰC HOẶC TƯỜNG CẢN                                  */}
      {/* ========================================================================= */}
      {editingItemName && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 border border-slate-200 shadow-2xl space-y-4">
            
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <Edit3 className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black text-slate-900">
                  {editingItemName.type === 'zone' 
                    ? (lang === 'vi' ? 'Đổi Tên Khu Vực' : 'Rename Zone') 
                    : (lang === 'vi' ? 'Đổi Tên Tường Cản' : 'Rename Wall')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingItemName(null)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRename} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  {lang === 'vi' ? 'Tên Mới' : 'New Name'}
                </label>
                <input
                  type="text"
                  required
                  value={editingItemName.name}
                  onChange={(e) => setEditingItemName({ ...editingItemName, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:border-blue-600 shadow-2xs"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItemName(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
                >
                  {lang === 'vi' ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/25 transition cursor-pointer"
                >
                  {lang === 'vi' ? 'Lưu Tên Mới' : 'Save Name'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
};
