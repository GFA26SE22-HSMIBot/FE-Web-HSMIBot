import { useAppTranslation } from '../../../i18n';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  MapPin, 
  Navigation, 
  Layers,
  Bot,
  Radio,
  Power,
  Crosshair,
  Gauge,
  Thermometer,
  Ruler,
  Plus,
  Minus,
  Zap,
  Wrench,
  Shield,
  Coffee,
  Route,
  RotateCcw,
  Sparkles,
  Home,
  Bed,
  Utensils,
  BookOpen,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Sliders,
  Gamepad2,
  Volume2,
  AlertCircle
} from 'lucide-react';
import { Language, MapWaypoint } from '../../../types';
import { translations } from '../../../i18n/translations';

interface NavigationMapViewProps {
  lang: Language;
}

type ButlerActivity = 'patrol' | 'charging' | 'standby' | 'diagnostics';

export interface HomeRoomZone {
  id: string;
  key: string;
  nameVI: string;
  nameEN: string;
  type: 'dock' | 'living' | 'bedroom' | 'study' | 'kitchen' | 'foyer' | 'patio';
  color: string;
  borderColor: string;
  textColor: string;
  rect: { x: number; y: number; width: number; height: number };
  icon: string;
}

export const NavigationMapView: React.FC<NavigationMapViewProps> = ({ lang }) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  // isVI provided by useAppTranslation

  // Smart Butler Activities State
  const [currentActivity, setCurrentActivity] = useState<ButlerActivity>('patrol');
  const [isAvailable, setIsAvailable] = useState<boolean>(true);


  // Layer Visibility Controls
  const [layers, setLayers] = useState({
    lidarRays: true,
    zones: true,
    corridors: true,
    bezierPaths: true,
    staticObstacles: true,
    gridMesh: true
  });
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);

  // Butler Robot Position & Kinematics (Percentage Coordinates on 1440x840 viewbox)
  // Standard Cartesian/SVG: 0 deg = Facing Right (+X), 90 deg = Facing Down (+Y), 180 deg = Facing Left (-X), 270 deg = Facing Up (-Y)
  const [robotPos, setRobotPos] = useState({ x: 25.0, y: 15.5, angle: 0 });
  const [isNavigating, setIsNavigating] = useState(false);
  const [linearSpeed, setLinearSpeed] = useState<number>(0.8); // m/s
  const [activeKey, setActiveKey] = useState<'up' | 'down' | 'left' | 'right' | 'stop' | null>(null);
  const [lastActionText, setLastActionText] = useState<string>(t('common:readyForControl'));
  const [actionCounter, setActionCounter] = useState<number>(0);

  // Editable Home Room Zones State - Mini Villa 8m x 5m Landscape (Width 8.00m, Height 5.00m)
  const [homeZones, setHomeZones] = useState<HomeRoomZone[]>([
    {
      id: 'zone_garden',
      key: 'garden',
      nameVI: 'Sân Vườn & Cây Cảnh (1.00m x 5.00m)',
      nameEN: 'Garden & Patio (1.00m x 5.00m)',
      type: 'patio',
      color: '#064E3B',
      borderColor: '#10B981',
      textColor: '#6EE7B7',
      rect: { x: 160, y: 70, width: 140, height: 700 },
      icon: 'sparkles'
    },
    {
      id: 'zone_living',
      key: 'living',
      nameVI: 'Phòng Khách (3.00m x 3.00m)',
      nameEN: 'Living Room (3.00m x 3.00m)',
      type: 'living',
      color: '#111827',
      borderColor: '#38BDF8',
      textColor: '#7DD3FC',
      rect: { x: 300, y: 70, width: 420, height: 420 },
      icon: 'home'
    },
    {
      id: 'zone_dining',
      key: 'dining',
      nameVI: 'Phòng Ăn (2.00m x 3.00m)',
      nameEN: 'Dining Area (2.00m x 3.00m)',
      type: 'study',
      color: '#0F172A',
      borderColor: '#64748B',
      textColor: '#94A3B8',
      rect: { x: 720, y: 70, width: 280, height: 420 },
      icon: 'utensils'
    },
    {
      id: 'zone_kitchen',
      key: 'kitchen',
      nameVI: 'Phòng Bếp & Gas (2.00m x 3.00m)',
      nameEN: 'Kitchen & Gas (2.00m x 3.00m)',
      type: 'kitchen',
      color: '#1E1B4B',
      borderColor: '#F97316',
      textColor: '#FDBA74',
      rect: { x: 1000, y: 70, width: 280, height: 420 },
      icon: 'utensils'
    },
    {
      id: 'zone_bed1',
      key: 'bed1',
      nameVI: 'Phòng Ngủ 1 (3.00m x 2.00m)',
      nameEN: 'Master Bedroom 1 (3.00m x 2.00m)',
      type: 'bedroom',
      color: '#131B2B',
      borderColor: '#818CF8',
      textColor: '#C7D2FE',
      rect: { x: 300, y: 490, width: 420, height: 280 },
      icon: 'bed'
    },
    {
      id: 'zone_bed2',
      key: 'bed2',
      nameVI: 'Phòng Ngủ 2 (2.00m x 2.00m)',
      nameEN: 'Bedroom 2 (2.00m x 2.00m)',
      type: 'bedroom',
      color: '#172033',
      borderColor: '#6366F1',
      textColor: '#A5B4FC',
      rect: { x: 720, y: 490, width: 280, height: 280 },
      icon: 'bed'
    },
    {
      id: 'zone_wc',
      key: 'wc',
      nameVI: 'Nhà Vệ Sinh (Cấm vào)',
      nameEN: 'Restroom (No Entry)',
      type: 'foyer',
      color: '#0B132B',
      borderColor: '#475569',
      textColor: '#EF4444',
      rect: { x: 1000, y: 490, width: 280, height: 280 },
      icon: 'compass'
    },
    {
      id: 'zone_dock',
      key: 'dock',
      nameVI: 'Trạm Sạc Tự Động (Dock Base)',
      nameEN: 'Smart Charging Dock',
      type: 'dock',
      color: '#713F12',
      borderColor: '#EAB308',
      textColor: '#FDE047',
      rect: { x: 320, y: 90, width: 90, height: 80 },
      icon: 'zap'
    }
  ]);

  // Click-to-Dispatch Target
  const [dispatchTarget, setDispatchTarget] = useState<{
    xPct: number;
    yPct: number;
    xMeters: number;
    yMeters: number;
    zoneName: string;
  } | null>(null);

  const [dispatchStatus, setDispatchStatus] = useState<string | null>(null);

  // Preset Waypoints for Mini Villa Blueprint (Strictly inside navigable rooms, NO WC)
  const [waypoints] = useState<MapWaypoint[]>([
    { id: 'wp_dock', nameVI: 'Trạm Sạc Tự Động (Dock Base)', nameEN: 'Smart Charging Dock', x: 25.0, y: 15.5, type: 'dock' },
    { id: 'wp_garden', nameVI: 'Sân Vườn & Cửa Trước', nameEN: 'Garden & Main Entrance', x: 16.0, y: 50.0, type: 'patrol_point' },
    { id: 'wp_living', nameVI: 'Bàn Trà Phòng Khách', nameEN: 'Living Room Coffee Table', x: 35.4, y: 38.0, type: 'checkpoint' },
    { id: 'wp_dining', nameVI: 'Bàn Ăn Gia Đình', nameEN: 'Dining Room Table', x: 59.7, y: 38.0, type: 'checkpoint' },
    { id: 'wp_kitchen', nameVI: 'Bếp Nấu & Cảm Biến Gas', nameEN: 'Kitchen Stove & Gas Sensor', x: 79.2, y: 38.0, type: 'patrol_point' },
    { id: 'wp_bed1', nameVI: 'Phòng Ngủ 1 Master', nameEN: 'Master Bedroom 1', x: 35.4, y: 75.0, type: 'patrol_point' },
    { id: 'wp_bed2', nameVI: 'Phòng Ngủ 2', nameEN: 'Bedroom 2', x: 59.7, y: 75.0, type: 'patrol_point' },
  ]);

  const [selectedWaypoint, setSelectedWaypoint] = useState<MapWaypoint | null>(waypoints[0]);

  // =========================================================================
  // REAL-TIME MOTION CONTROLLER: STEP & CONTINUOUS DRIVE
  // =========================================================================
  const stepMotion = useCallback((action: 'forward' | 'backward' | 'turn_left' | 'turn_right' | 'stop') => {
    setActionCounter(c => c + 1);

    if (action === 'stop') {
      setIsNavigating(false);
      setActiveKey('stop');
      setLastActionText(t('common:emergencyStopped'));
      setTimeout(() => setActiveKey(null), 300);
      return;
    }

    setIsNavigating(true);

    setRobotPos(prev => {
      let nextX = prev.x;
      let nextY = prev.y;
      let nextAngle = prev.angle;

      // Noticeable step size in percentage (approx 3% - 4% per step)
      const stepPct = linearSpeed * 3.8;

      switch (action) {
        case 'forward': {
          const rad = (prev.angle * Math.PI) / 180;
          nextX += Math.cos(rad) * stepPct;
          nextY += Math.sin(rad) * stepPct;
          setActiveKey('up');
          setLastActionText(t('common:movingForward'));
          break;
        }
        case 'backward': {
          const rad = (prev.angle * Math.PI) / 180;
          nextX -= Math.cos(rad) * stepPct;
          nextY -= Math.sin(rad) * stepPct;
          setActiveKey('down');
          setLastActionText(t('common:movingBackward'));
          break;
        }
        case 'turn_left':
          nextAngle = (prev.angle - 30 + 360) % 360;
          setActiveKey('left');
          setLastActionText(t('common:turningLeft30'));
          break;
        case 'turn_right':
          nextAngle = (prev.angle + 30) % 360;
          setActiveKey('right');
          setLastActionText(t('common:turningRight30'));
          break;
      }

      // Constrain within floorplan boundary limits (10% to 90%)
      nextX = Math.min(Math.max(nextX, 12), 88);
      nextY = Math.min(Math.max(nextY, 8), 88);

      return {
        x: Number(nextX.toFixed(2)),
        y: Number(nextY.toFixed(2)),
        angle: Math.round(nextAngle)
      };
    });
  }, [linearSpeed, isVI]);

  // Continuous driving on mouse/touch hold
  const holdIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const startContinuousDrive = (action: 'forward' | 'backward' | 'turn_left' | 'turn_right') => {
    stepMotion(action);
    if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    holdIntervalRef.current = setInterval(() => {
      stepMotion(action);
    }, 130);
  };

  const stopContinuousDrive = () => {
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
    setActiveKey(null);
  };

  // Keyboard Event Listener for Real-time WASD / Arrow Keys Control
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid intercepting when user is typing in text input
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      let handled = false;
      const key = e.key.toLowerCase();

      if (key === 'arrowup' || key === 'w') {
        stepMotion('forward');
        handled = true;
      } else if (key === 'arrowdown' || key === 's') {
        stepMotion('backward');
        handled = true;
      } else if (key === 'arrowleft' || key === 'a') {
        stepMotion('turn_left');
        handled = true;
      } else if (key === 'arrowright' || key === 'd') {
        stepMotion('turn_right');
        handled = true;
      } else if (key === ' ' || key === 'spacebar') {
        stepMotion('stop');
        handled = true;
      }

      if (handled) {
        e.preventDefault();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      setActiveKey(null);
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    };
  }, [stepMotion]);

  // Click on Map to set target
  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1));
    const yPct = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1));

    // Calculate simulated meter coordinates (Origin at villa top-left: x from 0m to 8m, y from 0m to 5m)
    const xMeters = Number(Math.max(0, Math.min(8, ((xPct - 11.1) / 77.8) * 8.0)).toFixed(2));
    const yMeters = Number(Math.max(0, Math.min(5, ((yPct - 8.3) / 83.3) * 5.0)).toFixed(2));

    // Match Zone Name from dynamic zones list
    let matchedZone = t('common:transitCorridor');
    
    if (xPct >= 11.1 && xPct <= 20.8) {
      const z = homeZones.find(item => item.id === 'zone_garden');
      if (z) matchedZone = isVI ? z.nameVI : z.nameEN;
    } else if (xPct > 20.8 && xPct <= 50.0 && yPct <= 58.3) {
      if (xPct <= 28.5 && yPct <= 20.2) {
        const z = homeZones.find(item => item.id === 'zone_dock');
        if (z) matchedZone = isVI ? z.nameVI : z.nameEN;
      } else {
        const z = homeZones.find(item => item.id === 'zone_living');
        if (z) matchedZone = isVI ? z.nameVI : z.nameEN;
      }
    } else if (xPct > 50.0 && xPct <= 69.4 && yPct <= 58.3) {
      const z = homeZones.find(item => item.id === 'zone_dining');
      if (z) matchedZone = isVI ? z.nameVI : z.nameEN;
    } else if (xPct > 69.4 && xPct <= 88.9 && yPct <= 58.3) {
      const z = homeZones.find(item => item.id === 'zone_kitchen');
      if (z) matchedZone = isVI ? z.nameVI : z.nameEN;
    } else if (xPct > 20.8 && xPct <= 50.0 && yPct > 58.3) {
      const z = homeZones.find(item => item.id === 'zone_bed1');
      if (z) matchedZone = isVI ? z.nameVI : z.nameEN;
    } else if (xPct > 50.0 && xPct <= 69.4 && yPct > 58.3) {
      const z = homeZones.find(item => item.id === 'zone_bed2');
      if (z) matchedZone = isVI ? z.nameVI : z.nameEN;
    } else if (xPct > 69.4 && xPct <= 88.9 && yPct > 58.3) {
      const z = homeZones.find(item => item.id === 'zone_wc');
      if (z) matchedZone = isVI ? z.nameVI : z.nameEN;
    }

    setDispatchTarget({
      xPct,
      yPct,
      xMeters,
      yMeters,
      zoneName: matchedZone
    });
  };

  // Confirm Dispatch to Target
  const handleConfirmDispatch = () => {
    if (!dispatchTarget || !isAvailable) return;

    setCurrentActivity('patrol');
    setIsNavigating(true);
    setDispatchStatus(
      isVI 
        ? `Quản gia đang di chuyển đến [${dispatchTarget.zoneName} (${dispatchTarget.xMeters}m, ${dispatchTarget.yMeters}m)]`
        : `Butler is heading to [${dispatchTarget.zoneName} (${dispatchTarget.xMeters}m, ${dispatchTarget.yMeters}m)]`
    );

    const targetPos = { 
      x: dispatchTarget.xPct, 
      y: dispatchTarget.yPct, 
      angle: Math.round(Math.atan2(dispatchTarget.yPct - robotPos.y, dispatchTarget.xPct - robotPos.x) * (180 / Math.PI)) 
    };
    setDispatchTarget(null);

    setTimeout(() => {
      setRobotPos(targetPos);
      setIsNavigating(false);
      setDispatchStatus(t('common:butlerSuccessfullyArrivedAtTarget'));
    }, 1200);
  };

  // Send Robot back to dock
  const handleReturnDock = () => {
    const dockWp = waypoints.find(w => w.id === 'wp_dock');
    if (dockWp) {
      handleDispatchToWaypoint(dockWp);
      setCurrentActivity('charging');
    }
  };

  // Dispatch to Preset Waypoint
  const handleDispatchToWaypoint = (wp: MapWaypoint) => {
    setSelectedWaypoint(wp);
    setIsNavigating(true);
    setDispatchStatus(
      isVI
        ? `Đang điều phối Butler-01 tới [${wp.nameVI}]...`
        : `Navigating Butler-01 to [${wp.nameEN}]...`
    );

    const targetPos = {
      x: wp.x,
      y: wp.y,
      angle: Math.round(Math.atan2(wp.y - robotPos.y, wp.x - robotPos.x) * (180 / Math.PI))
    };

    setTimeout(() => {
      setRobotPos(targetPos);
      setIsNavigating(false);
      setDispatchStatus(
        isVI
          ? `Quản gia đã đến [${wp.nameVI}] an toàn!`
          : `Butler reached [${wp.nameEN}] safely!`
      );
    }, 1200);
  };

  // Emergency Stop
  const handleEStop = () => {
    stepMotion('stop');
    setCurrentActivity('standby');
    setDispatchStatus(t('common:emergencyStopTriggered'));
  };

  return (
    <div className="w-full h-full flex flex-col space-y-3 bg-[#0B0F17] text-slate-100 p-3 select-none overflow-hidden font-sans">
      
      {/* =========================================================================
           1. TOP COMMAND BAR: STATUS & MODE TABS
           ========================================================================= */}
      <div className="flex items-center justify-between bg-[#111827] border border-slate-800 px-4 py-2.5 rounded-2xl shadow-xl shrink-0">
        
        {/* Left: Branding & 2 Mode Tabs */}
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/25">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-xs font-black text-white uppercase tracking-wider font-mono">
                  HSMIBot SMART BUTLER
                </h1>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono text-[9px] font-bold">
                  ROS2 ACTIVE
                </span>
              </div>
              <div className="text-[10px] text-sky-400 font-mono font-medium">
                {t('common:2dVillaMapSmartButler')}
              </div>
            </div>
          </div>

          <div className="h-6 w-px bg-slate-800"></div>

          {/* Navigation Mode Indicator */}
          <div className="flex items-center space-x-1.5 bg-[#0B0F17] px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-bold text-sky-400">
            <Navigation className="w-3.5 h-3.5" />
            <span>{t('common:liveNavigationTeleop')}</span>
          </div>
        </div>

        {/* Center: Butler Status Badge */}
        <div className="flex items-center space-x-3 bg-[#151D2A] border border-slate-700/60 px-3.5 py-1.5 rounded-full shadow-inner">
          <div className="flex items-center space-x-2">
            <span className={`w-2 h-2 rounded-full ${isAvailable ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
            <span className="text-xs font-mono font-bold text-white tracking-wide">Butler-01 [PRO]</span>
          </div>
          <span className="text-slate-600 font-mono text-xs">|</span>
          <div className="flex items-center space-x-1.5 text-xs font-mono font-bold text-sky-400">
            <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-500/40 text-[10px] uppercase">
              {currentActivity === 'patrol' && (t('common:patrolling'))}
              {currentActivity === 'charging' && (t('common:charging_1'))}
              {currentActivity === 'standby' && (t('common:standby'))}
              {currentActivity === 'diagnostics' && (t('common:diagnostics'))}
            </span>
          </div>
          <span className="text-slate-600 font-mono text-xs">|</span>
          <span className={`text-xs font-mono font-bold ${isAvailable ? 'text-emerald-400' : 'text-amber-400'}`}>
            {isAvailable ? (t('common:onduty')) : (t('common:offduty'))}
          </span>
        </div>

        {/* Right: Quick Emergency Stop */}
        <div className="flex items-center space-x-2">
          {dispatchStatus && (
            <div className="px-3 py-1 bg-sky-950/80 border border-sky-500/40 rounded-xl text-xs font-bold text-sky-300 animate-pulse flex items-center space-x-1.5 max-w-[220px]">
              <Radio className="w-3.5 h-3.5 text-sky-400 shrink-0 animate-spin" />
              <span className="truncate">{dispatchStatus}</span>
            </div>
          )}

          <button
            onClick={handleEStop}
            className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-black tracking-wider uppercase transition shadow-md shadow-red-600/30 flex items-center space-x-1.5 cursor-pointer active:scale-95"
          >
            <Power className="w-3.5 h-3.5" />
            <span>{t('common:estop')}</span>
          </button>
        </div>
      </div>

      {/* =========================================================================
           2. MAIN WORKSPACE: 2D SMART HOME MAP + SIDE CONFIGURATION PANEL
           ========================================================================= */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-3 min-h-0 overflow-hidden">
        
        {/* LEFT: 2D HOME FLOORPLAN MAP CANVAS (8 or 9 Columns) */}
        <div className="xl:col-span-8 2xl:col-span-9 relative bg-[#0F141E] border border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between">
          
          {/* Top Canvas Bar: Real-time Coordinate Readout & Movement Toast */}
          <div className="absolute top-3 left-3 z-20 flex items-center space-x-3 bg-[#111827]/95 border border-cyan-500/50 px-3.5 py-1.5 rounded-xl backdrop-blur text-xs font-mono shadow-2xl">
            <div className="w-4 h-4 flex items-center justify-center text-cyan-400 border-r border-slate-700 pr-2 mr-1">
              <Crosshair className="w-3.5 h-3.5" />
            </div>
            <div className="text-slate-300 font-semibold space-x-2">
              <span>X: <strong className="text-cyan-300 font-bold">{Math.max(0, Math.min(8, ((robotPos.x - 11.1) / 77.8) * 8.0)).toFixed(2)} m</strong></span>
              <span className="text-slate-600">|</span>
              <span>Y: <strong className="text-cyan-300 font-bold">{Math.max(0, Math.min(5, ((robotPos.y - 8.3) / 83.3) * 5.0)).toFixed(2)} m</strong></span>
              <span className="text-slate-600">|</span>
              <span className="text-yellow-400 font-bold">θ: {robotPos.angle}°</span>
            </div>
            <div className="hidden sm:flex items-center space-x-1.5 pl-2 border-l border-slate-700 text-[11px] text-emerald-400 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
              <span>{lastActionText}</span>
            </div>
          </div>

          {/* Top-Right Floating Toolbars */}
          <div className="absolute top-3 right-3 z-20 flex flex-col space-y-2">
            
            {/* Layer Visibility Menu Button */}
            <div className="relative">
              <button 
                onClick={() => setShowLayerMenu(!showLayerMenu)}
                className={`w-10 h-10 rounded-xl border flex items-center justify-center backdrop-blur transition shadow-xl cursor-pointer ${
                  showLayerMenu 
                    ? 'bg-sky-600 border-sky-400 text-white' 
                    : 'bg-[#151D2A]/90 hover:bg-[#1E293B] border-slate-700/80 text-sky-400'
                }`}
                title={t('common:mapLayers')}
              >
                <Layers className="w-4 h-4" />
              </button>

              {/* Floating Layer Dropdown */}
              {showLayerMenu && (
                <div className="absolute right-12 top-0 w-64 bg-[#111827] border border-slate-700 rounded-2xl p-3.5 shadow-2xl space-y-2 text-xs font-mono z-30">
                  <div className="text-[11px] font-bold text-white border-b border-slate-800 pb-1.5 flex items-center justify-between">
                    <span>{t('common:mapLayers_1')}</span>
                    <button onClick={() => setShowLayerMenu(false)} className="text-slate-400 hover:text-white">✕</button>
                  </div>
                  
                  <label className="flex items-center justify-between text-slate-300 hover:text-white cursor-pointer py-1">
                    <span>{t('common:360LidarLaserRays')}</span>
                    <input 
                      type="checkbox" 
                      checked={layers.lidarRays} 
                      onChange={(e) => setLayers({ ...layers, lidarRays: e.target.checked })} 
                      className="accent-sky-500 rounded cursor-pointer" 
                    />
                  </label>

                  <label className="flex items-center justify-between text-slate-300 hover:text-white cursor-pointer py-1">
                    <span>{t('common:roomBoundingZones')}</span>
                    <input 
                      type="checkbox" 
                      checked={layers.zones} 
                      onChange={(e) => setLayers({ ...layers, zones: e.target.checked })} 
                      className="accent-sky-500 rounded cursor-pointer" 
                    />
                  </label>

                  <label className="flex items-center justify-between text-slate-300 hover:text-white cursor-pointer py-1">
                    <span>{t('common:transitCorridors')}</span>
                    <input 
                      type="checkbox" 
                      checked={layers.corridors} 
                      onChange={(e) => setLayers({ ...layers, corridors: e.target.checked })} 
                      className="accent-sky-500 rounded cursor-pointer" 
                    />
                  </label>

                  <label className="flex items-center justify-between text-slate-300 hover:text-white cursor-pointer py-1">
                    <span>{t('common:nav2BezierPaths')}</span>
                    <input 
                      type="checkbox" 
                      checked={layers.bezierPaths} 
                      onChange={(e) => setLayers({ ...layers, bezierPaths: e.target.checked })} 
                      className="accent-sky-500 rounded cursor-pointer" 
                    />
                  </label>

                  <label className="flex items-center justify-between text-slate-300 hover:text-white cursor-pointer py-1">
                    <span>{t('common:furnitureObstacles')}</span>
                    <input 
                      type="checkbox" 
                      checked={layers.staticObstacles} 
                      onChange={(e) => setLayers({ ...layers, staticObstacles: e.target.checked })} 
                      className="accent-sky-500 rounded cursor-pointer" 
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Center-on-Robot Crosshair */}
            <button 
              onClick={() => {
                setZoomLevel(1);
                setDispatchStatus(t('common:centeredFloorplanOnButlerBot'));
              }}
              className="w-10 h-10 rounded-xl bg-[#151D2A]/90 hover:bg-[#1E293B] border border-slate-700/80 text-emerald-400 hover:text-emerald-300 flex items-center justify-center backdrop-blur transition shadow-xl cursor-pointer"
              title={t('common:followButler')}
            >
              <Crosshair className="w-4 h-4" />
            </button>

            {/* Zoom In & Out */}
            <div className="flex flex-col rounded-xl bg-[#151D2A]/90 border border-slate-700/80 overflow-hidden shadow-xl">
              <button 
                onClick={() => setZoomLevel(prev => Math.min(prev + 0.15, 1.6))}
                className="w-10 h-9 hover:bg-[#1E293B] text-slate-300 hover:text-white flex items-center justify-center transition border-b border-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={() => setZoomLevel(prev => Math.max(prev - 0.15, 0.85))}
                className="w-10 h-9 hover:bg-[#1E293B] text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* SVG 2D HOME FLOORPLAN (ViewBox 0 0 1440 840) */}
          <div className="w-full h-full flex items-center justify-center p-2 overflow-hidden cursor-crosshair">
            <svg 
              onClick={handleMapClick}
              viewBox="0 0 1440 840" 
              className="w-full h-full object-contain transition-transform duration-300 select-none"
              style={{ transform: `scale(${zoomLevel})` }}
              fill="none" 
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                {/* Background Grid Pattern */}
                <pattern id="homeGridPattern" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#161F2E" strokeWidth="0.75" />
                  <circle cx="0" cy="0" r="1" fill="#243247" />
                </pattern>

                {/* Robot Halo Radial Glow */}
                <radialGradient id="butlerActiveGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#00F0FF" stopOpacity="0.5" />
                  <stop offset="70%" stopColor="#0284C7" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* 0. Canvas Background */}
              <rect width="1440" height="840" fill="#0B0F17" />
              {layers.gridMesh && <rect width="1440" height="840" fill="url(#homeGridPattern)" />}

              {/* 1. Villa Outer Structural Wall Footprint (8.00m x 5.00m Landscape) */}
              <g stroke="#64748B" strokeWidth="3" fill="#0B132B">
                {/* Outer House Wall */}
                <rect x="160" y="70" width="1120" height="700" rx="6" />
                
                {/* Sân Vườn Dividing Wall at X = 300 */}
                <line x1="300" y1="70" x2="300" y2="230" stroke="#64748B" strokeWidth="3.5" />
                <line x1="300" y1="330" x2="300" y2="770" stroke="#64748B" strokeWidth="3.5" />
                {/* Main Double Entrance Door Swing Arc (Y: 230 to 330) */}
                <path d="M 300 230 A 100 100 0 0 1 400 330" stroke="#38BDF8" strokeWidth="1.8" strokeDasharray="4,4" fill="none" />
                <line x1="300" y1="230" x2="400" y2="330" stroke="#38BDF8" strokeWidth="2.5" />

                {/* Main Horizontal Dividing Wall (Separates Top 3m and Bottom 2m at Y = 490) */}
                <line x1="300" y1="490" x2="470" y2="490" stroke="#64748B" strokeWidth="3.5" />
                {/* Door 1 (Ngủ 1) Swing Arc (X: 470 to 550) */}
                <path d="M 470 490 A 80 80 0 0 1 550 570" stroke="#818CF8" strokeWidth="1.8" strokeDasharray="4,4" fill="none" />
                <line x1="470" y1="490" x2="550" y2="570" stroke="#818CF8" strokeWidth="2.5" />

                {/* Middle segment between Ngủ 1 & Ngủ 2 doors */}
                <line x1="550" y1="490" x2="810" y2="490" stroke="#64748B" strokeWidth="3.5" />
                {/* Door 2 (Ngủ 2) Swing Arc (X: 810 to 890) */}
                <path d="M 810 490 A 80 80 0 0 1 890 570" stroke="#818CF8" strokeWidth="1.8" strokeDasharray="4,4" fill="none" />
                <line x1="810" y1="490" x2="890" y2="570" stroke="#818CF8" strokeWidth="2.5" />

                {/* Solid closed wall along Nhà Vệ Sinh (X: 890 to 1280) - NO DOOR, ROBOT FORBIDDEN */}
                <line x1="890" y1="490" x2="1280" y2="490" stroke="#64748B" strokeWidth="4" />

                {/* Vertical Dividing Wall between Khách & Ăn (X = 720, Y: 70 to 490 with open archway) */}
                <line x1="720" y1="70" x2="720" y2="210" stroke="#64748B" strokeWidth="3" />
                <line x1="720" y1="350" x2="720" y2="490" stroke="#64748B" strokeWidth="3" />

                {/* Vertical Dividing Wall between Ngủ 1 & Ngủ 2 (X = 720, Y: 490 to 770) */}
                <line x1="720" y1="490" x2="720" y2="770" stroke="#64748B" strokeWidth="3" />

                {/* Vertical Dividing Wall between Ngủ 2 & Nhà Vệ Sinh (X = 1000, Y: 490 to 770) */}
                <line x1="1000" y1="490" x2="1000" y2="770" stroke="#64748B" strokeWidth="3.5" />

                {/* Low Counter partition between Ăn & Bếp (X = 1000, Y: 70 to 350) */}
                <line x1="1000" y1="70" x2="1000" y2="350" stroke="#F97316" strokeWidth="2.5" strokeDasharray="5,5" opacity="0.6" />

                {/* Windows (Cửa sổ kính) */}
                <rect x="420" y="67" width="140" height="6" fill="#38BDF8" stroke="#38BDF8" strokeWidth="1" />
                <rect x="790" y="67" width="120" height="6" fill="#38BDF8" stroke="#38BDF8" strokeWidth="1" />
                <rect x="1277" y="160" width="6" height="140" fill="#38BDF8" stroke="#38BDF8" strokeWidth="1" />
                <rect x="440" y="767" width="140" height="6" fill="#38BDF8" stroke="#38BDF8" strokeWidth="1" />
                <rect x="800" y="767" width="120" height="6" fill="#38BDF8" stroke="#38BDF8" strokeWidth="1" />
              </g>

              {/* 2. LAYER 1: DENSE 360° LIDAR LASER SCAN RAYS & SLAM CLOUD (Horizontal, No Rays in WC) */}
              {layers.lidarRays && (
                <g opacity="0.8">
                  {/* Laser Scan Rays from Central Hallway bouncing off Villa Walls */}
                  <g stroke="#1E293B" strokeWidth="0.6">
                    {/* From Garden into Living Room */}
                    <path d="M 230 280 L 160 120 M 230 280 L 160 200 M 230 280 L 160 380 M 230 280 L 160 520 M 230 280 L 160 680 M 230 280 L 300 120 M 230 280 L 300 450" />
                    {/* From Living Room 360° fan */}
                    <path d="M 510 320 L 300 150 M 510 320 L 300 240 M 510 320 L 300 380 M 510 320 L 400 70 M 510 320 L 520 70 M 510 320 L 640 70 M 510 320 L 720 150 M 510 320 L 720 250" />
                    {/* Rays through door into Ngủ 1 */}
                    <path d="M 510 320 L 380 560 M 510 320 L 440 650 M 510 320 L 520 770 M 510 320 L 620 770 M 510 320 L 700 680" />
                    {/* From Dining Area */}
                    <path d="M 860 320 L 720 180 M 860 320 L 780 70 M 860 320 L 880 70 M 860 320 L 960 70 M 860 320 L 1000 180 M 860 320 L 1000 280" />
                    {/* Rays through door into Ngủ 2 */}
                    <path d="M 860 320 L 760 560 M 860 320 L 820 680 M 860 320 L 880 770 M 860 320 L 950 720" />
                    {/* From Kitchen Area */}
                    <path d="M 1140 320 L 1050 70 M 1140 320 L 1180 70 M 1140 320 L 1280 120 M 1140 320 L 1280 240 M 1140 320 L 1280 380 M 1140 320 L 1280 470" />
                  </g>
                  {/* Point Cloud Sparkles on Walls */}
                  <g fill="#38BDF8" opacity="0.6">
                    <circle cx="160" cy="180" r="1.2" /><circle cx="160" cy="350" r="1.2" /><circle cx="160" cy="550" r="1.2" />
                    <circle cx="300" cy="140" r="1.2" /><circle cx="300" cy="400" r="1.2" /><circle cx="300" cy="620" r="1.2" />
                    <circle cx="480" cy="70" r="1.2" /><circle cx="620" cy="70" r="1.2" /><circle cx="850" cy="70" r="1.2" /><circle cx="1120" cy="70" r="1.2" />
                    <circle cx="1280" cy="180" r="1.2" /><circle cx="1280" cy="350" r="1.2" /><circle cx="1280" cy="550" r="1.2" />
                    <circle cx="480" cy="770" r="1.2" /><circle cx="620" cy="770" r="1.2" /><circle cx="850" cy="770" r="1.2" />
                    <circle cx="720" cy="140" r="1.2" /><circle cx="720" cy="620" r="1.2" /><circle cx="1000" cy="620" r="1.2" />
                  </g>
                </g>
              )}

              {/* 3. LAYER 2: DYNAMICALLY EDITABLE HOME ROOM ZONES */}
              {layers.zones && (
                <g>
                  {homeZones.map((zone) => {
                    const { rect, color, borderColor, textColor } = zone;
                    const zoneDisplayName = isVI ? zone.nameVI : zone.nameEN;

                    return (
                      <g key={zone.id}>
                        {/* Zone Bounding Box */}
                        <rect 
                          x={rect.x} 
                          y={rect.y} 
                          width={rect.width} 
                          height={rect.height} 
                          fill={color} 
                          fillOpacity={zone.type === 'dock' ? 0.35 : zone.type === 'patio' ? 0.2 : 0.4} 
                          stroke={borderColor} 
                          strokeWidth={zone.type === 'dock' ? 1.8 : 1.4} 
                          strokeDasharray={zone.type === 'dock' ? '4,4' : '6,6'} 
                          rx="4" 
                        />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* 4. STATIC FURNITURE & BLUEPRINT FIXTURES (No WC Fixtures!) */}
              {layers.staticObstacles && (
                <g fill="#1E293B" stroke="#475569" strokeWidth="1.2">
                  {/* SÂN VƯỜN: Chậu cây cảnh & bồn hoa */}
                  <circle cx="230" cy="130" r="22" fill="#064E3B" stroke="#10B981" strokeWidth="1.8" />
                  <circle cx="230" cy="130" r="10" fill="#10B981" />
                  <circle cx="230" cy="710" r="22" fill="#064E3B" stroke="#10B981" strokeWidth="1.8" />
                  <circle cx="230" cy="710" r="10" fill="#10B981" />
                  <circle cx="230" cy="420" r="15" fill="#064E3B" stroke="#10B981" strokeWidth="1.5" />
                  {/* Paving blocks */}
                  <rect x="210" y="240" width="40" height="25" fill="#1E293B" stroke="#334155" rx="3" />
                  <rect x="210" y="320" width="40" height="25" fill="#1E293B" stroke="#334155" rx="3" />
                  <rect x="210" y="520" width="40" height="25" fill="#1E293B" stroke="#334155" rx="3" />
                  <rect x="210" y="600" width="40" height="25" fill="#1E293B" stroke="#334155" rx="3" />

                  {/* PHÒNG KHÁCH: Sofa góc (3.00m x 3.00m) */}
                  <rect x="420" y="110" width="220" height="50" rx="5" />
                  <rect x="430" y="120" width="60" height="30" rx="3" fill="#334155" />
                  <rect x="500" y="120" width="60" height="30" rx="3" fill="#334155" />
                  <rect x="570" y="120" width="60" height="30" rx="3" fill="#334155" />
                  {/* Bàn trà chữ nhật ở giữa */}
                  <rect x="480" y="190" width="100" height="60" rx="4" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.6" />
                  {/* Kệ TV dài cạnh tường ngăn */}
                  <rect x="695" y="120" width="18" height="150" rx="3" fill="#334155" />

                  {/* PHÒNG ĂN: Bàn ăn 6 ghế ở trung tâm (2.00m x 3.00m) */}
                  <rect x="790" y="180" width="140" height="85" rx="5" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.6" />
                  {/* Ghế 2 bên */}
                  <rect x="805" y="155" width="25" height="18" rx="2" />
                  <rect x="845" y="155" width="25" height="18" rx="2" />
                  <rect x="885" y="155" width="25" height="18" rx="2" />
                  <rect x="805" y="272" width="25" height="18" rx="2" />
                  <rect x="845" y="272" width="25" height="18" rx="2" />
                  <rect x="885" y="272" width="25" height="18" rx="2" />

                  {/* PHÒNG BẾP: Bếp chữ L, Bếp gas 4 lò & Chậu rửa bát (2.00m x 3.00m) */}
                  <rect x="1030" y="85" width="230" height="50" rx="4" fill="#1E1B4B" stroke="#F97316" strokeWidth="1.6" />
                  {/* 4 họng bếp gas */}
                  <circle cx="1120" cy="110" r="9" fill="#F97316" fillOpacity="0.4" stroke="#F97316" />
                  <circle cx="1155" cy="110" r="9" fill="#F97316" fillOpacity="0.4" stroke="#F97316" />
                  <circle cx="1190" cy="110" r="9" fill="#F97316" fillOpacity="0.4" stroke="#F97316" />
                  <circle cx="1225" cy="110" r="9" fill="#F97316" fillOpacity="0.4" stroke="#F97316" />
                  {/* Chậu rửa bát đôi ở tường phải */}
                  <rect x="1215" y="165" width="55" height="120" rx="4" fill="#0C2333" stroke="#38BDF8" strokeWidth="1.4" />
                  <rect x="1225" y="180" width="35" height="40" rx="3" fill="#1E293B" />
                  <rect x="1225" y="230" width="35" height="40" rx="3" fill="#1E293B" />

                  {/* PHÒNG NGỦ 1: Giường lớn Master + Tủ đồ (3.00m x 2.00m) */}
                  <rect x="360" y="560" width="180" height="160" rx="5" fill="#1E293B" stroke="#818CF8" strokeWidth="1.6" />
                  {/* 2 gối ngủ */}
                  <rect x="380" y="575" width="60" height="30" rx="3" fill="#334155" />
                  <rect x="460" y="575" width="60" height="30" rx="3" fill="#334155" />
                  {/* Tủ quần áo */}
                  <rect x="580" y="690" width="120" height="50" rx="4" fill="#1E293B" stroke="#64748B" />

                  {/* PHÒNG NGỦ 2: Giường ngủ + Bàn học (2.00m x 2.00m) */}
                  <rect x="760" y="570" width="150" height="130" rx="5" fill="#1E293B" stroke="#6366F1" strokeWidth="1.6" />
                  <rect x="780" y="585" width="50" height="25" rx="3" fill="#334155" />
                  {/* Bàn học */}
                  <rect x="930" y="570" width="50" height="90" rx="4" fill="#1E293B" stroke="#64748B" />

                  {/* NHÀ VỆ SINH: KHỐI ĐẶC CẤM VÀO (NO TOILET, NO LAVABO, NO DETAILS) */}
                  <rect x="1000" y="490" width="280" height="280" fill="#0B132B" stroke="#475569" strokeWidth="2" />
                  <rect x="1020" y="510" width="240" height="240" fill="#1E293B" fillOpacity="0.5" stroke="#EF4444" strokeWidth="1.5" strokeDasharray="6,6" rx="6" />
                  <text x="1140" y="615" fill="#94A3B8" fontSize="18" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">NHÀ VỆ SINH</text>
                  <text x="1140" y="650" fill="#EF4444" fontSize="13" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">⛔ CẤM VÀO (NO ENTRY)</text>
                </g>
              )}

              {/* 5. LAYER 3: BLUE TRANSIT TRAFFIC LANES & CHEVRONS (Horizontal) */}
              {layers.corridors && (
                <g>
                  {/* Main Corridor Highway: Sân Vườn -> Cửa -> Khách -> Ăn -> Bếp */}
                  <rect x="260" y="280" width="960" height="75" fill="#0284C7" fillOpacity="0.18" rx="8" />
                  {/* Branch into Ngủ 1 */}
                  <rect x="470" y="355" width="75" height="240" fill="#0284C7" fillOpacity="0.15" rx="6" />
                  {/* Branch into Ngủ 2 */}
                  <rect x="815" y="355" width="75" height="240" fill="#0284C7" fillOpacity="0.15" rx="6" />

                  {/* Flow Chevrons */}
                  <g fill="#0284C7" fillOpacity="0.8">
                    <path d="M 370 318 L 390 310 L 390 326 Z" />
                    <path d="M 640 318 L 660 310 L 660 326 Z" />
                    <path d="M 950 318 L 970 310 L 970 326 Z" />
                    <path d="M 507 430 L 499 448 L 515 448 Z" />
                    <path d="M 852 430 L 844 448 L 860 448 Z" />
                  </g>
                </g>
              )}

              {/* 6. LAYER 4: NAV2 BEZIER CURVE TRAJECTORIES */}
              {layers.bezierPaths && (
                <g stroke="#00F0FF" strokeWidth="2.5" fill="none" strokeDasharray="6,6" opacity="0.85">
                  <path d="M 360 130 C 260 200, 230 420, 360 320 C 510 320, 720 320, 860 320 C 1000 320, 1140 280, 1140 320 C 1140 420, 950 550, 860 630 C 720 630, 620 520, 510 630 C 400 630, 360 420, 360 130" />
                </g>
              )}

              {/* Architectural CAD Annotations & Dimension Labels */}
              <g fill="#94A3B8" fontFamily="'Inter', monospace" fontSize="11">
                {/* Width dimension 8.00m at top */}
                <line x1="160" y1="40" x2="1280" y2="40" stroke="#64748B" strokeWidth="1.2" />
                <line x1="160" y1="34" x2="160" y2="46" stroke="#64748B" strokeWidth="1.2" />
                <line x1="1280" y1="34" x2="1280" y2="46" stroke="#64748B" strokeWidth="1.2" />
                <text x="720" y="32" textAnchor="middle" fill="#E2E8F0" fontWeight="bold">8.00m (Sân 1m + Nhà 7m)</text>

                {/* Length dimension 5.00m at left */}
                <line x1="130" y1="70" x2="130" y2="770" stroke="#64748B" strokeWidth="1.2" />
                <line x1="124" y1="70" x2="136" y2="70" stroke="#64748B" strokeWidth="1.2" />
                <line x1="124" y1="770" x2="136" y2="770" stroke="#64748B" strokeWidth="1.2" />
                <text x="118" y="420" textAnchor="middle" fill="#E2E8F0" fontWeight="bold" transform="rotate(-90, 118, 420)">5.00m</text>
              </g>

              {/* 6b. PROMINENT ROOM LABELS (Rendered ON TOP of Furniture, Zones & Corridors) */}
              {layers.zones && (
                <g className="pointer-events-none select-none">
                  {/* Sân Vườn */}
                  <g transform="translate(230, 420) rotate(-90)">
                    <rect x="-110" y="-14" width="220" height="28" rx="6" fill="#064E3B" fillOpacity="0.9" stroke="#10B981" strokeWidth="1.5" />
                    <text x="0" y="5" fill="#6EE7B7" fontSize="12" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">
                      {isVI ? 'SÂN VƯỜN & CÂY CẢNH (1.00m x 5.00m)' : 'GARDEN & PATIO (1.00m x 5.00m)'}
                    </text>
                  </g>

                  {/* Phòng Khách */}
                  <g transform="translate(510, 105)">
                    <rect x="-105" y="-14" width="210" height="28" rx="6" fill="#0F172A" fillOpacity="0.9" stroke="#38BDF8" strokeWidth="1.5" />
                    <text x="0" y="5" fill="#7DD3FC" fontSize="12" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">
                      {isVI ? 'PHÒNG KHÁCH (3.00m x 3.00m)' : 'LIVING ROOM (3.00m x 3.00m)'}
                    </text>
                  </g>

                  {/* Charging Dock Station Badge */}
                  <g transform="translate(365, 130)">
                    <rect x="-35" y="-12" width="70" height="24" rx="5" fill="#713F12" fillOpacity="0.95" stroke="#EAB308" strokeWidth="1.5" />
                    <text x="0" y="4" fill="#FDE047" fontSize="10.5" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">
                      ⚡ DOCK BASE
                    </text>
                  </g>

                  {/* Phòng Ăn */}
                  <g transform="translate(860, 105)">
                    <rect x="-95" y="-14" width="190" height="28" rx="6" fill="#0F172A" fillOpacity="0.9" stroke="#94A3B8" strokeWidth="1.5" />
                    <text x="0" y="5" fill="#E2E8F0" fontSize="12" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">
                      {isVI ? 'PHÒNG ĂN (2.00m x 3.00m)' : 'DINING AREA (2.00m x 3.00m)'}
                    </text>
                  </g>

                  {/* Phòng Bếp (Spacious lower area) */}
                  <g transform="translate(1140, 390)">
                    <rect x="-100" y="-14" width="200" height="28" rx="6" fill="#1E1B4B" fillOpacity="0.9" stroke="#F97316" strokeWidth="1.5" />
                    <text x="0" y="5" fill="#FDBA74" fontSize="12" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">
                      {isVI ? 'PHÒNG BẾP & GAS (2.00m x 3.00m)' : 'KITCHEN & GAS (2.00m x 3.00m)'}
                    </text>
                  </g>

                  {/* Phòng Ngủ 1 (Top area clear of bed) */}
                  <g transform="translate(510, 525)">
                    <rect x="-105" y="-14" width="210" height="28" rx="6" fill="#1E1B4B" fillOpacity="0.9" stroke="#818CF8" strokeWidth="1.5" />
                    <text x="0" y="5" fill="#C7D2FE" fontSize="12" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">
                      {isVI ? 'PHÒNG NGỦ 1 MASTER (3.00m x 2.00m)' : 'MASTER BEDROOM 1 (3.00m x 2.00m)'}
                    </text>
                  </g>

                  {/* Phòng Ngủ 2 (Top area clear of bed) */}
                  <g transform="translate(860, 525)">
                    <rect x="-95" y="-14" width="190" height="28" rx="6" fill="#1E1B4B" fillOpacity="0.9" stroke="#8B5CF6" strokeWidth="1.5" />
                    <text x="0" y="5" fill="#DDD6FE" fontSize="12" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">
                      {isVI ? 'PHÒNG NGỦ 2 (2.00m x 2.00m)' : 'BEDROOM 2 (2.00m x 2.00m)'}
                    </text>
                  </g>

                  {/* Nhà Vệ Sinh (Cấm vào) */}
                  <g transform="translate(1140, 620)">
                    <rect x="-85" y="-14" width="170" height="28" rx="6" fill="#0B132B" fillOpacity="0.95" stroke="#EF4444" strokeWidth="1.5" />
                    <text x="0" y="5" fill="#F87171" fontSize="12" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">
                      {isVI ? 'NHÀ VỆ SINH' : 'RESTROOM'}
                    </text>
                    <text x="0" y="24" fill="#EF4444" fontSize="10" fontFamily="'Inter', monospace" fontWeight="bold" textAnchor="middle">
                      ⛔ CẤM VÀO (NO ENTRY)
                    </text>
                  </g>
                </g>
              )}

              {/* 7. PRESET WAYPOINT NODES */}
              {waypoints.map((wp) => {
                const isSelected = selectedWaypoint?.id === wp.id;
                const pxX = (wp.x / 100) * 1440;
                const pxY = (wp.y / 100) * 840;

                return (
                  <g 
                    key={wp.id} 
                    transform={`translate(${pxX}, ${pxY})`} 
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDispatchToWaypoint(wp);
                    }}
                  >
                    {isSelected && (
                      <circle cx="0" cy="0" r="14" fill="#00F0FF" fillOpacity="0.15" stroke="#00F0FF" strokeWidth="1.5" strokeDasharray="3,3" className="animate-spin" />
                    )}
                    <circle 
                      cx="0" 
                      cy="0" 
                      r={isSelected ? 6 : 4} 
                      fill={wp.type === 'dock' ? '#EAB308' : isSelected ? '#00F0FF' : '#38BDF8'} 
                      stroke="#0F172A" 
                      strokeWidth="1.5" 
                    />
                  </g>
                );
              })}

              {/* 9. CLICK-TO-DISPATCH TARGET CROSSHAIR & TRAJECTORY LINE */}
              {dispatchTarget && (
                <g>
                  {/* Projected Line to Target */}
                  <line 
                    x1={(robotPos.x / 100) * 1440} 
                    y1={(robotPos.y / 100) * 840} 
                    x2={(dispatchTarget.xPct / 100) * 1440} 
                    y2={(dispatchTarget.yPct / 100) * 840} 
                    stroke="#00F0FF" 
                    strokeWidth="2.5" 
                    strokeDasharray="6,6" 
                    className="animate-pulse" 
                  />

                  {/* Target Crosshair */}
                  <g transform={`translate(${(dispatchTarget.xPct / 100) * 1440}, ${(dispatchTarget.yPct / 100) * 840})`}>
                    <circle cx="0" cy="0" r="18" fill="#10B981" fillOpacity="0.2" stroke="#10B981" strokeWidth="2" strokeDasharray="4,4" className="animate-spin" />
                    <circle cx="0" cy="0" r="6" fill="#10B981" />
                    <line x1="-12" y1="0" x2="12" y2="0" stroke="#FFFFFF" strokeWidth="1.5" />
                    <line x1="0" y1="-12" x2="0" y2="12" stroke="#FFFFFF" strokeWidth="1.5" />
                  </g>
                </g>
              )}

              {/* 10. EXACT ONE ACTIVE SMART BUTLER ROBOT (HIGH VISIBILITY AVATAR) */}
              <g 
                transform={`translate(${(robotPos.x / 100) * 1440}, ${(robotPos.y / 100) * 840}) rotate(${robotPos.angle})`}
                className="transition-transform duration-100 ease-out pointer-events-none"
              >
                {/* Safety Glow Halo */}
                <circle cx="0" cy="0" r="42" fill="url(#butlerActiveGlow)" className="animate-pulse" />
                <circle cx="0" cy="0" r="32" stroke="#00F0FF" strokeWidth="2" strokeDasharray="4,4" fill="none" opacity="0.9" />

                {/* White Butler Body with Rounded Chassis (Oriented along X axis) */}
                <rect x="-28" y="-20" width="56" height="40" rx="10" fill="#FFFFFF" stroke="#0B0F17" strokeWidth="3" />

                {/* Forward Heading Direction Pointer (Pointing +X) */}
                <path d="M 28 0 L 14 -10 L 14 10 Z" fill="#0284C7" />

                {/* 360° LiDAR Dome Sensor at Center */}
                <circle cx="-2" cy="0" r="10" fill="#0B0F17" stroke="#38BDF8" strokeWidth="2.5" />
                <circle cx="-2" cy="0" r="4.5" fill="#00F0FF" />

                {/* Forward Laser Scanning Arc Cone */}
                <path d="M 24 -16 L 56 -32 A 64 64 0 0 1 56 32 L 24 16 Z" fill="#22C55E" fillOpacity="0.3" stroke="#22C55E" strokeWidth="1.5" strokeDasharray="2,2" />

                {/* LED Status Indicator Beacons */}
                <circle cx="-20" cy="-12" r="3" fill="#00F0FF" />
                <circle cx="-20" cy="12" r="3" fill="#00F0FF" />
                <circle cx="20" cy="-12" r="3" fill="#10B981" />
                <circle cx="20" cy="12" r="3" fill="#10B981" />

                {/* Robot Label Tag */}
                <rect x="-18" y="-6" width="30" height="12" rx="3" fill="#0F172A" />
                <text x="-3" y="3" fill="#FFFFFF" fontSize="7.5" fontFamily="'JetBrains Mono'" fontWeight="900" textAnchor="middle">
                  BUTLER
                </text>
              </g>
            </svg>
          </div>

          {/* Target Dispatch Floating Modal on Map Click */}
          {dispatchTarget && (
            <div 
              style={{
                left: `${Math.min(Math.max(dispatchTarget.xPct, 15), 75)}%`,
                top: `${Math.min(Math.max(dispatchTarget.yPct, 20), 75)}%`
              }}
              className="absolute -translate-x-1/2 -translate-y-full mb-4 z-30 w-72 bg-[#111827] border border-sky-400/80 rounded-2xl p-4 shadow-2xl space-y-3 backdrop-blur"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></div>
                  <span className="text-xs font-black text-white font-mono uppercase">
                    {t('common:dispatchButler')}
                  </span>
                </div>
                <button 
                  onClick={() => setDispatchTarget(null)}
                  className="text-slate-400 hover:text-white text-xs font-bold px-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="text-xs font-mono space-y-1">
                <div className="text-sky-300 font-bold text-sm">{dispatchTarget.zoneName}</div>
                <div className="text-slate-400 text-[11px]">
                  {t('common:targetPose')} [x: {dispatchTarget.xMeters}m, y: {dispatchTarget.yMeters}m]
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <button
                  onClick={handleConfirmDispatch}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-500/25 transition flex items-center justify-center space-x-1.5 cursor-pointer active:scale-95"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{t('common:goHereNow')}</span>
                </button>
                <button
                  onClick={() => setDispatchTarget(null)}
                  className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-xl font-bold transition cursor-pointer"
                >
                  {t('common:cancel')}
                </button>
              </div>
            </div>
          )}

          {/* Bottom Map Status & Floorplan Version */}
          <div className="p-2.5 bg-[#0B0F17]/95 border-t border-slate-800/80 flex items-center justify-center text-xs font-mono">
            <div className="flex items-center space-x-2 bg-[#111827] border border-slate-700 px-3 py-1 rounded-full text-slate-200 text-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span className="font-bold">{t('common:liveSynced')}</span>
              <span className="text-slate-500">&gt;</span>
              <span className="text-emerald-400 font-bold">Floor 1</span>
            </div>
          </div>

        </div>

        {/* RIGHT: SMART BUTLER TELEOP PANEL, ACTIVITIES & LOCATIONS (4 or 3 Columns) */}
        <div className="xl:col-span-4 2xl:col-span-3 bg-[#111827] border border-slate-800 rounded-3xl p-4 shadow-2xl flex flex-col justify-between space-y-3.5 overflow-y-auto">
          
          <div className="space-y-3.5">
            
            {/* Header: Butler Robot Identity */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shadow-md">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-white font-mono">Butler-01 [PRO]</h3>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {t('common:smartButlerAssistant')}
                  </div>
                </div>
              </div>

              {/* Butler Availability Switch */}
              <button
                onClick={() => {
                  const next = !isAvailable;
                  setIsAvailable(next);
                  setDispatchStatus(
                    next 
                      ? (t('common:butlerIsOndutyAndReady')) 
                      : (t('common:butlerIsNowOffduty'))
                  );
                }}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-black border transition cursor-pointer flex items-center space-x-1 ${
                  isAvailable
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400'
                    : 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                }`}
                title={t('common:toggleDutyStatus')}
              >
                <Power className="w-3 h-3" />
                <span>{isAvailable ? (t('common:onduty_1')) : (t('common:offduty_1'))}</span>
              </button>
            </div>

            {/* NAVIGATION, TELEOP CONTROLLER & ACTIVITIES */}
                {/* 1. PERMANENT TELEOP D-PAD CONTROLLER IN RIGHT PANEL */}
                <div className="bg-[#0B0F17] p-3 rounded-2xl border-2 border-cyan-500/60 shadow-lg space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-xs font-mono font-black text-cyan-400 uppercase flex items-center space-x-1.5">
                      <Gamepad2 className="w-4 h-4 text-cyan-400" />
                      <span>{t('common:realtimeTeleopController')}</span>
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/30">
                      ROS2 /cmd_vel
                    </span>
                  </div>

                  {/* D-Pad Buttons in Right Panel */}
                  <div className="flex flex-col items-center space-y-1.5 py-1">
                    {/* Up Button */}
                    <button
                      onMouseDown={() => startContinuousDrive('forward')}
                      onMouseUp={stopContinuousDrive}
                      onMouseLeave={stopContinuousDrive}
                      onTouchStart={() => startContinuousDrive('forward')}
                      onTouchEnd={stopContinuousDrive}
                      onClick={() => stepMotion('forward')}
                      className={`w-16 h-11 rounded-xl flex flex-col items-center justify-center border font-mono font-bold transition-all shadow-md active:scale-95 cursor-pointer ${
                        activeKey === 'up' 
                          ? 'bg-cyan-400 text-slate-950 border-white scale-95 shadow-cyan-400/80 font-black' 
                          : 'bg-[#151D2A] hover:bg-cyan-600 text-cyan-300 border-slate-700 hover:text-white'
                      }`}
                      title="W / Up Arrow"
                    >
                      <ArrowUp className="w-5 h-5 stroke-[3]" />
                      <span className="text-[8px] font-bold">W / ↑</span>
                    </button>

                    {/* Left, Stop, Right Row */}
                    <div className="flex items-center space-x-2">
                      {/* Left */}
                      <button
                        onMouseDown={() => startContinuousDrive('turn_left')}
                        onMouseUp={stopContinuousDrive}
                        onMouseLeave={stopContinuousDrive}
                        onTouchStart={() => startContinuousDrive('turn_left')}
                        onTouchEnd={stopContinuousDrive}
                        onClick={() => stepMotion('turn_left')}
                        className={`w-14 h-11 rounded-xl flex flex-col items-center justify-center border font-mono font-bold transition-all shadow-md active:scale-95 cursor-pointer ${
                          activeKey === 'left' 
                            ? 'bg-cyan-400 text-slate-950 border-white scale-95 shadow-cyan-400/80 font-black' 
                            : 'bg-[#151D2A] hover:bg-cyan-600 text-cyan-300 border-slate-700 hover:text-white'
                        }`}
                        title="A / Left Arrow"
                      >
                        <ArrowLeft className="w-5 h-5 stroke-[3]" />
                        <span className="text-[8px] font-bold">A / ←</span>
                      </button>

                      {/* Stop Button */}
                      <button
                        onClick={() => stepMotion('stop')}
                        className="w-14 h-11 rounded-xl bg-red-600 hover:bg-red-500 text-white border border-red-400 flex flex-col items-center justify-center transition-all shadow-md active:scale-95 cursor-pointer font-mono font-black"
                        title="Spacebar"
                      >
                        <Power className="w-4 h-4 stroke-[3]" />
                        <span className="text-[8px]">STOP</span>
                      </button>

                      {/* Right */}
                      <button
                        onMouseDown={() => startContinuousDrive('turn_right')}
                        onMouseUp={stopContinuousDrive}
                        onMouseLeave={stopContinuousDrive}
                        onTouchStart={() => startContinuousDrive('turn_right')}
                        onTouchEnd={stopContinuousDrive}
                        onClick={() => stepMotion('turn_right')}
                        className={`w-14 h-11 rounded-xl flex flex-col items-center justify-center border font-mono font-bold transition-all shadow-md active:scale-95 cursor-pointer ${
                          activeKey === 'right' 
                            ? 'bg-cyan-400 text-slate-950 border-white scale-95 shadow-cyan-400/80 font-black' 
                            : 'bg-[#151D2A] hover:bg-cyan-600 text-cyan-300 border-slate-700 hover:text-white'
                        }`}
                        title="D / Right Arrow"
                      >
                        <ArrowRight className="w-5 h-5 stroke-[3]" />
                        <span className="text-[8px] font-bold">D / →</span>
                      </button>
                    </div>

                    {/* Down Button */}
                    <button
                      onMouseDown={() => startContinuousDrive('backward')}
                      onMouseUp={stopContinuousDrive}
                      onMouseLeave={stopContinuousDrive}
                      onTouchStart={() => startContinuousDrive('backward')}
                      onTouchEnd={stopContinuousDrive}
                      onClick={() => stepMotion('backward')}
                      className={`w-16 h-11 rounded-xl flex flex-col items-center justify-center border font-mono font-bold transition-all shadow-md active:scale-95 cursor-pointer ${
                        activeKey === 'down' 
                          ? 'bg-cyan-400 text-slate-950 border-white scale-95 shadow-cyan-400/80 font-black' 
                          : 'bg-[#151D2A] hover:bg-cyan-600 text-cyan-300 border-slate-700 hover:text-white'
                      }`}
                      title="S / Down Arrow"
                    >
                      <ArrowDown className="w-5 h-5 stroke-[3]" />
                      <span className="text-[8px] font-bold">S / ↓</span>
                    </button>
                  </div>

                  {/* Hotkeys instruction */}
                  <div className="text-[10px] font-mono text-slate-400 bg-[#151D2A] p-2 rounded-xl flex items-center justify-between border border-slate-800">
                    <span className="text-cyan-400 font-bold">{t('common:hotkeys')}</span>
                    <span>W, A, S, D / Mũi tên</span>
                  </div>
                </div>

                {/* 2. 4 Primary Smart Butler Activities */}
                <div className="space-y-2 bg-[#0B0F17] p-3 rounded-2xl border border-slate-800">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="font-bold text-slate-400 uppercase tracking-wider text-[10px]">
                      {t('common:currentActivity')}
                    </span>
                    <span className="text-sky-400 font-bold uppercase">
                      {currentActivity === 'patrol' && (t('common:patrol'))}
                      {currentActivity === 'charging' && (t('common:charging'))}
                      {currentActivity === 'standby' && (t('common:standby_1'))}
                      {currentActivity === 'diagnostics' && (t('common:diagnostics_1'))}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono font-bold">
                    {/* 1. Patrol */}
                    <button
                      onClick={() => setCurrentActivity('patrol')}
                      className={`p-2 rounded-xl border flex items-center justify-between transition cursor-pointer ${
                        currentActivity === 'patrol'
                          ? 'bg-sky-950/80 border-sky-500 text-sky-300 shadow-md shadow-sky-500/10'
                          : 'bg-[#111827] border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center space-x-1.5">
                        <Shield className="w-3.5 h-3.5 text-sky-400" />
                        <span>{t('common:patrol')}</span>
                      </span>
                      {currentActivity === 'patrol' && <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>}
                    </button>

                    {/* 2. Charging */}
                    <button
                      onClick={() => {
                        setCurrentActivity('charging');
                        handleReturnDock();
                      }}
                      className={`p-2 rounded-xl border flex items-center justify-between transition cursor-pointer ${
                        currentActivity === 'charging'
                          ? 'bg-amber-950/80 border-amber-500 text-amber-300 shadow-md shadow-amber-500/10'
                          : 'bg-[#111827] border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center space-x-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        <span>{t('common:autoDock')}</span>
                      </span>
                      {currentActivity === 'charging' && <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>}
                    </button>

                    {/* 3. Standby */}
                    <button
                      onClick={() => setCurrentActivity('standby')}
                      className={`p-2 rounded-xl border flex items-center justify-between transition cursor-pointer ${
                        currentActivity === 'standby'
                          ? 'bg-blue-950/80 border-blue-500 text-blue-300 shadow-md shadow-blue-500/10'
                          : 'bg-[#111827] border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center space-x-1.5">
                        <Coffee className="w-3.5 h-3.5 text-blue-400" />
                        <span>{t('common:standby_1')}</span>
                      </span>
                      {currentActivity === 'standby' && <span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span>}
                    </button>

                    {/* 4. Diagnostics */}
                    <button
                      onClick={() => setCurrentActivity('diagnostics')}
                      className={`p-2 rounded-xl border flex items-center justify-between transition cursor-pointer ${
                        currentActivity === 'diagnostics'
                          ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300 shadow-md shadow-emerald-500/10'
                          : 'bg-[#111827] border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center space-x-1.5">
                        <Wrench className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{t('common:diagnostics_1')}</span>
                      </span>
                      {currentActivity === 'diagnostics' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>}
                    </button>
                  </div>
                </div>

                {/* 3. Preset Waypoint Quick Navigation */}
                <div className="space-y-2">
                  <div className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                    <span>{t('common:presetLocations')}</span>
                    <span className="text-sky-400 text-[10px]">{waypoints.length} {t('common:points')}</span>
                  </div>

                  <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                    {waypoints.map((wp) => {
                      const isSelected = selectedWaypoint?.id === wp.id;
                      return (
                        <div
                          key={wp.id}
                          onClick={() => handleDispatchToWaypoint(wp)}
                          className={`p-2 rounded-xl border transition cursor-pointer flex items-center justify-between text-xs font-mono ${
                            isSelected
                              ? 'bg-sky-950/60 border-sky-500/80 text-white shadow-md'
                              : 'bg-[#0B0F17] border-slate-800/80 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center space-x-2.5 truncate">
                            <div className={`w-2 h-2 rounded-full ${wp.type === 'dock' ? 'bg-amber-400' : isSelected ? 'bg-sky-400 animate-ping' : 'bg-slate-500'}`}></div>
                            <span className="truncate font-semibold text-[11px]">{isVI ? wp.nameVI : wp.nameEN}</span>
                          </div>

                          <div className="flex items-center space-x-2 shrink-0">
                            <span className="text-[9px] text-slate-500">[{wp.x.toFixed(0)}, {wp.y.toFixed(0)}]</span>
                            <Navigation className="w-3 h-3 text-sky-400" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>




          </div>

          {/* Quick Action Return to Dock */}
          <div className="pt-2 border-t border-slate-800">
            <button
              onClick={handleReturnDock}
              className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-slate-950 font-black text-xs font-mono rounded-xl shadow-lg shadow-amber-600/20 transition flex items-center justify-center space-x-2 cursor-pointer active:scale-95"
            >
              <Zap className="w-4 h-4 fill-slate-950" />
              <span>{t('common:returnToSmartDock')}</span>
            </button>
          </div>

        </div>

      </div>

    </div>
  );
};

export { NavigationMapView as NavigationMapPage };
