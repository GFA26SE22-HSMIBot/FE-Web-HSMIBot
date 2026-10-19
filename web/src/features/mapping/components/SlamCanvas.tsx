import React, { useRef, useMemo, useCallback } from 'react';
import { Bot, Target, Compass, Move } from 'lucide-react';
import { MapView, ZoneView, EndpointView } from '../../../services/mappingApi';
import { ClassroomHumanCanvasLayer } from './ClassroomHumanCanvasLayer';
import { MapDisplayMode } from './RealisticMappingSidebar';
import { MapCatalogItem, MAPS_CATALOG, DEFAULT_MAP_KEY } from '../data/mapsCatalog';

interface SlamCanvasProps {
  mapDisplayMode?: MapDisplayMode;
  hybridRasterOpacity?: number;
  mapRasterUrl?: string | null;
  backendMap?: MapView | null;
  catalogItem?: MapCatalogItem;
  backendZones?: ZoneView[];
  backendEndpoints?: EndpointView[];
  selectedZoneId?: number | null;
  onSelectBackendZone?: (zoneId: number) => void;
  selectedEndpointId?: number | null;
  onSelectBackendEndpoint?: (endpointId: number) => void;
  showFurniture?: boolean;
  showDimensions?: boolean;
  showMetricGrid?: boolean;
  showZones?: boolean;
  showEndpoints?: boolean;
  // Viewport Pan & Zoom
  panOffset: { x: number; y: number };
  zoomLevel: number;
  mapRotation: number;
  isDragging: boolean;
  // Robot Pose in metric coordinates [map frame]
  robotPose?: { x: number; y: number; heading: number; speed?: number };
  navGoal?: { x: number; y: number; heading: number } | null;
  setNavGoal?: (goal: { x: number; y: number; heading: number } | null) => void;
  activeFloatingTool?: 'none' | 'ruler' | 'target';
  rulerPoints?: { x: number; y: number }[];
  setRulerPoints?: React.Dispatch<React.SetStateAction<{ x: number; y: number }[]>>;
  onToast?: (msg: string) => void;
}

export const SlamCanvas: React.FC<SlamCanvasProps> = ({
  mapDisplayMode = 'architectural',
  hybridRasterOpacity = 0.65,
  mapRasterUrl = null,
  backendMap = null,
  catalogItem = MAPS_CATALOG[DEFAULT_MAP_KEY],
  backendZones = [],
  backendEndpoints = [],
  selectedZoneId = null,
  onSelectBackendZone,
  selectedEndpointId = null,
  onSelectBackendEndpoint,
  showFurniture = true,
  showDimensions = true,
  showMetricGrid = true,
  showZones = true,
  showEndpoints = true,
  panOffset,
  zoomLevel,
  mapRotation,
  isDragging,
  robotPose = { x: 1.61, y: 0.55, heading: 0.0, speed: 0.0 },
  navGoal = null,
  setNavGoal,
  activeFloatingTool = 'none',
  rulerPoints = [],
  setRulerPoints,
  onToast
}) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const activeCatalog = catalogItem || MAPS_CATALOG[DEFAULT_MAP_KEY];

  // Active Map metadata
  const originX = backendMap ? Number(backendMap.originX) : activeCatalog.originX;
  const originY = backendMap ? Number(backendMap.originY) : activeCatalog.originY;
  const resolution = backendMap ? Number(backendMap.resolution) : activeCatalog.resolution;
  const mapWidth = backendMap ? backendMap.width : activeCatalog.width;
  const mapHeight = backendMap ? backendMap.height : activeCatalog.height;

  const totalWidthM = mapWidth * resolution;
  const totalHeightM = mapHeight * resolution;

  const canvasWidth = 600;
  const canvasHeight = Math.round((mapHeight / mapWidth) * canvasWidth);

  // Coordinate mapping from metric [map frame] to % (0-100)
  const metricToPct = useCallback((x: number, y: number) => {
    const pctX = ((x - originX) / totalWidthM) * 100;
    const pctY = ((originY + totalHeightM - y) / totalHeightM) * 100;
    return { x: pctX, y: pctY };
  }, [originX, originY, totalWidthM, totalHeightM]);

  // Click on canvas for measurement or nav goal
  const handleCanvasClick = (e: React.MouseEvent) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const clickPctX = ((e.clientX - rect.left) / rect.width) * 100;
    const clickPctY = ((e.clientY - rect.top) / rect.height) * 100;

    // Convert % back to metric coordinate
    const metricX = originX + (clickPctX / 100) * totalWidthM;
    const metricY = originY + totalHeightM - (clickPctY / 100) * totalHeightM;

    if (activeFloatingTool === 'target' && setNavGoal) {
      setNavGoal({ x: metricX, y: metricY, heading: 0 });
      if (onToast) onToast(`🎯 Đã chọn mục tiêu robot tại: [${metricX.toFixed(2)}m, ${metricY.toFixed(2)}m]`);
      return;
    }

    if (activeFloatingTool === 'ruler' && setRulerPoints) {
      setRulerPoints(prev => {
        if (prev.length >= 2) return [{ x: metricX, y: metricY }];
        const next = [...prev, { x: metricX, y: metricY }];
        if (next.length === 2 && onToast) {
          const distM = Math.hypot(next[1].x - next[0].x, next[1].y - next[0].y).toFixed(2);
          onToast(`📏 Khoảng cách đo được: ${distM} mét`);
        }
        return next;
      });
    }
  };

  // Robot marker position in %
  const robotPct = useMemo(() => {
    return metricToPct(robotPose.x, robotPose.y);
  }, [robotPose.x, robotPose.y, metricToPct]);

  // Metric Origin (0, 0) position in %
  const originCrossPct = useMemo(() => {
    return metricToPct(0.0, 0.0);
  }, [metricToPct]);

  return (
    <div
      ref={canvasRef}
      id="slam-canvas-viewport"
      onClick={handleCanvasClick}
      className={`relative select-none shadow-2xl rounded-2xl bg-white border border-slate-200/90 transition-transform duration-75 overflow-visible ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      style={{
        width: `${canvasWidth}px`,
        height: `${canvasHeight}px`,
        transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel}) rotate(${mapRotation}deg)`,
        transformOrigin: 'center center'
      }}
    >
      {/* =========================================================================
          LAYER 1: ROBOT SLAM OCCUPANCY RASTER (PGM / PNG FROM BACKEND)
          ========================================================================= */}
      {(mapDisplayMode === 'robot' || mapDisplayMode === 'hybrid') && (
        <div 
          className="absolute inset-0 w-full h-full pointer-events-none select-none z-10"
          style={{ opacity: mapDisplayMode === 'hybrid' ? hybridRasterOpacity : 1.0 }}
        >
          {mapRasterUrl ? (
            <img
              src={mapRasterUrl}
              alt="SLAM Occupancy Grid"
              className="w-full h-full object-fill [image-rendering:pixelated] rounded-xl shadow-inner"
            />
          ) : (
            <div className="w-full h-full bg-slate-50 flex items-center justify-center text-slate-400 font-mono text-xs rounded-xl">
              Đang tải ảnh quét SLAM từ Backend...
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          LAYER 2: ARCHITECTURAL HUMAN VECTOR FLOORPLAN / ROBOT OVERLAYS
          ========================================================================= */}
      <ClassroomHumanCanvasLayer
        backendMap={backendMap}
        catalogItem={activeCatalog}
        backendZones={backendZones}
        backendEndpoints={backendEndpoints}
        selectedZoneId={selectedZoneId}
        onSelectZone={onSelectBackendZone}
        selectedEndpointId={selectedEndpointId}
        onSelectEndpoint={onSelectBackendEndpoint}
        showFurniture={showFurniture}
        showDimensions={showDimensions}
        showZones={showZones}
        showEndpoints={showEndpoints}
        isRobotModeOnly={mapDisplayMode === 'robot'}
      />

      {/* =========================================================================
          LAYER 3: ROS 2 METRIC AXES & GRID (5cm RESOLUTION, ORIGIN: [-7.89, -11.9])
          ========================================================================= */}
      {showMetricGrid && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none select-none z-20 overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            <pattern id="slamMetricGrid5mLight" width="26.8" height="21.78" patternUnits="userSpaceOnUse">
              <path d="M 26.8 0 L 0 0 0 21.78" fill="none" stroke="rgba(148, 163, 184, 0.28)" strokeWidth="0.25" />
            </pattern>
          </defs>
          <rect width="100" height="100" fill="url(#slamMetricGrid5mLight)" />

          {/* ROS 2 Coordinate Origin Cross at (0, 0)m [map frame] */}
          <g transform={`translate(${originCrossPct.x}, ${originCrossPct.y})`}>
            {/* X-Axis (Red: Facing East in ROS 2 convention) */}
            <line x1="0" y1="0" x2="6" y2="0" stroke="#EF4444" strokeWidth="0.65" strokeLinecap="round" />
            <polygon points="6,0 4.5,-0.8 4.5,0.8" fill="#EF4444" />
            <text x="7" y="0.5" fill="#DC2626" fontSize="1.0" fontWeight="bold" fontFamily="monospace">+X</text>

            {/* Y-Axis (Green: Facing North in ROS 2 convention) */}
            <line x1="0" y1="0" x2="0" y2="-6" stroke="#10B981" strokeWidth="0.65" strokeLinecap="round" />
            <polygon points="0,-6 -0.8,-4.5 0.8,-4.5" fill="#10B981" />
            <text x="0.8" y="-7" fill="#059669" fontSize="1.0" fontWeight="bold" fontFamily="monospace">+Y</text>

            {/* Origin Center Point */}
            <circle cx="0" cy="0" r="0.8" fill="#FFFFFF" stroke="#0284C7" strokeWidth="0.35" />
            <text x="1.5" y="2.5" fill="#0369A1" fontSize="0.8" fontWeight="bold" fontFamily="monospace">(0, 0)m [map]</text>
          </g>
        </svg>
      )}

      {/* =========================================================================
          LAYER 4: REAL-TIME ROBOT POSE & HEADING (LIDAR CARRIER)
          ========================================================================= */}
      <div
        className="absolute pointer-events-none z-30 transition-transform duration-200"
        style={{
          left: `${robotPct.x}%`,
          top: `${robotPct.y}%`,
          transform: 'translate(-50%, -50%)'
        }}
      >
        <div className="relative flex items-center justify-center">
          {/* Pulsing Lidar Aura */}
          <span className="absolute w-10 h-10 rounded-full bg-sky-500/20 animate-ping" />
          
          {/* Heading Compass Indicator */}
          <div 
            className="w-8 h-8 rounded-full bg-gradient-to-tr from-sky-600 to-blue-500 p-0.5 shadow-lg shadow-sky-500/30 flex items-center justify-center transition-transform"
            style={{ transform: `rotate(${-robotPose.heading * (180 / Math.PI)}deg)` }}
          >
            <div className="w-full h-full bg-white rounded-full flex items-center justify-center relative shadow-inner">
              <Bot className="w-4 h-4 text-sky-600" />
              {/* Heading Pointer Arrow */}
              <span className="absolute -top-1.5 w-1.5 h-3 bg-rose-500 rounded-t-sm shadow-sm" />
            </div>
          </div>

          {/* Robot Coordinate Badge */}
          <div className="absolute top-9 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 bg-white/95 border border-slate-200 rounded-md text-[10px] font-mono text-slate-800 font-bold shadow-md">
            HSMIBot [{robotPose.x.toFixed(1)}m, {robotPose.y.toFixed(1)}m]
          </div>
        </div>
      </div>

      {/* =========================================================================
          LAYER 5: 2D NAV GOAL TARGET POSE
          ========================================================================= */}
      {navGoal && (
        <div
          className="absolute pointer-events-none z-30"
          style={{
            left: `${metricToPct(navGoal.x, navGoal.y).x}%`,
            top: `${metricToPct(navGoal.x, navGoal.y).y}%`,
            transform: 'translate(-50%, -50%)'
          }}
        >
          <div className="relative flex items-center justify-center">
            <span className="absolute w-8 h-8 rounded-full bg-rose-500/20 animate-pulse" />
            <Target className="w-6 h-6 text-rose-600 animate-spin" style={{ animationDuration: '6s' }} />
            <span className="absolute top-7 px-2 py-0.5 bg-white border border-rose-300 text-rose-600 rounded-md text-[10px] font-mono font-bold whitespace-nowrap shadow-md">
              Mục Tiêu [{navGoal.x.toFixed(1)}m, {navGoal.y.toFixed(1)}m]
            </span>
          </div>
        </div>
      )}

      {/* =========================================================================
          LAYER 6: RULER MEASUREMENT LINE
          ========================================================================= */}
      {rulerPoints && rulerPoints.length >= 2 && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-35 overflow-visible">
          {(() => {
            const p1 = metricToPct(rulerPoints[0].x, rulerPoints[0].y);
            const p2 = metricToPct(rulerPoints[1].x, rulerPoints[1].y);
            const distM = Math.hypot(rulerPoints[1].x - rulerPoints[0].x, rulerPoints[1].y - rulerPoints[0].y).toFixed(2);
            return (
              <g>
                <line x1={`${p1.x}%`} y1={`${p1.y}%`} x2={`${p2.x}%`} y2={`${p2.y}%`} stroke="#D97706" strokeWidth="2" strokeDasharray="4 2" />
                <circle cx={`${p1.x}%`} cy={`${p1.y}%`} r="4" fill="#D97706" />
                <circle cx={`${p2.x}%`} cy={`${p2.y}%`} r="4" fill="#D97706" />
                <rect x={`${(p1.x + p2.x) / 2 - 4}%`} y={`${(p1.y + p2.y) / 2 - 2}%`} width="8%" height="4%" rx="4" fill="#FFFFFF" stroke="#D97706" strokeWidth="1" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.1))" />
                <text x={`${(p1.x + p2.x) / 2}%`} y={`${(p1.y + p2.y) / 2 + 0.8}%`} fill="#B45309" fontSize="10" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
                  {distM} m
                </text>
              </g>
            );
          })()}
        </svg>
      )}
    </div>
  );
};
