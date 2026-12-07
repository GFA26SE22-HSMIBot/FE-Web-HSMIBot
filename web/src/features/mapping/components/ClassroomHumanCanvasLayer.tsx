import React from 'react';
import { Ban, DoorOpen, Zap } from 'lucide-react';
import { MapView, ZoneView, EndpointView } from '../../../services/mappingApi';
import { MAPS_CATALOG, MapCatalogItem, DEFAULT_MAP_KEY } from '../data/mapsCatalog';

import {
  BLUEPRINT_UPDATED_EVENT,
  BlueprintDocumentV1,
  hasDrawableBlueprintContent,
  mapBlueprintApi,
} from '../../../services/mapBlueprintApi';
import { cleanAndStraightenSlamRaster } from '../utils/blueprintGeometry';
import type { MapPixelBuffer } from '../utils/mapOccupancy';
import { CustomBlueprintSvgLayer } from './CustomBlueprintSvgLayer';

/** Computes a balanced counter-scale so HTML map labels stay readable when zoomed out. */
export function computeMapLabelScale(zoomLevel = 1): number {
  if (!Number.isFinite(zoomLevel) || zoomLevel <= 0) return 1;
  if (zoomLevel < 1) return Math.min(1.3, 1 / Math.max(0.65, zoomLevel));
  if (zoomLevel > 1.35) return Math.max(0.85, 1 / Math.pow(zoomLevel, 0.25));
  return 1;
}

/** Formats human-readable Endpoint type labels in Vietnamese or English. */
export function formatEndpointTypeText(
  endpointType?: EndpointView['endpointType'] | string,
  navigationBlocked?: boolean,
  vi = true,
): string {
  if (navigationBlocked) {
    if (endpointType === 'EXIT') return vi ? 'Lối thoát (không khả dụng)' : 'Exit (blocked)';
    return vi ? 'Không khả dụng' : 'Blocked';
  }
  switch (endpointType) {
    case 'CHARGER':
      return vi ? 'Trạm sạc' : 'Charger';
    case 'PARK':
      return vi ? 'Điểm đỗ' : 'Park';
    case 'EXIT':
      return vi ? 'Lối thoát' : 'Exit';
    default:
      return vi ? 'Điểm đến' : 'Waypoint';
  }
}

interface ClassroomHumanCanvasLayerProps {
  backendMap: MapView | null;
  catalogItem?: MapCatalogItem;
  mapRasterUrl?: string | null;
  mapPixelBuffer?: MapPixelBuffer | null;
  blueprintOverride?: BlueprintDocumentV1 | null;
  backendZones?: ZoneView[];
  backendEndpoints?: EndpointView[];
  selectedZoneId?: number | string | null;
  onSelectZone?: (zoneId: number | null) => void;
  selectedEndpointId?: number | string | null;
  hoveredEndpointId?: number | string | null;
  onHoverEndpoint?: (endpointId: number | null) => void;
  editingEndpointId?: number | null;
  onSelectEndpoint?: (endpointId: number) => void;
  showDimensions?: boolean;
  showFurniture?: boolean;
  showZones?: boolean;
  showZoneLabels?: boolean;
  showEndpoints?: boolean;
  showEndpointLabels?: boolean;
  isRobotModeOnly?: boolean;
  isOverlayMode?: boolean;
  zoomLevel?: number;
  mapRotation?: number;
  isVI?: boolean;
  isInteractive?: boolean;
}

export const ClassroomHumanCanvasLayer: React.FC<ClassroomHumanCanvasLayerProps> = ({
  backendMap,
  catalogItem = MAPS_CATALOG[DEFAULT_MAP_KEY],
  mapRasterUrl = null,
  mapPixelBuffer = null,
  blueprintOverride = undefined,
  backendZones = [],
  backendEndpoints = [],
  selectedZoneId = null,
  onSelectZone,
  selectedEndpointId = null,
  hoveredEndpointId = null,
  onHoverEndpoint,
  editingEndpointId = null,
  onSelectEndpoint,
  showDimensions = true,
  showFurniture = true,
  showZones = true,
  showZoneLabels = true,
  showEndpoints = true,
  showEndpointLabels = true,
  isRobotModeOnly = false,
  isOverlayMode = false,
  zoomLevel = 1,
  mapRotation = 0,
  isVI = true,
  isInteractive = true
}) => {
  const activeCatalog = catalogItem || MAPS_CATALOG[DEFAULT_MAP_KEY];

  // Metric bounds from active catalog or Backend
  const originX = backendMap ? Number(backendMap.originX) : activeCatalog.originX;
  const originY = backendMap ? Number(backendMap.originY) : activeCatalog.originY;
  const resolution = backendMap ? Number(backendMap.resolution) : activeCatalog.resolution;
  const mapWidth = backendMap ? backendMap.width : activeCatalog.width;
  const mapHeight = backendMap ? backendMap.height : activeCatalog.height;

  const totalWidthM = mapWidth * resolution;
  const totalHeightM = mapHeight * resolution;

  // Load saved custom manual 2D architectural blueprint for the active backendMap
  const [customBlueprint, setCustomBlueprint] = React.useState<BlueprintDocumentV1 | null>(null);
  React.useEffect(() => {
    if (blueprintOverride !== undefined) {
      setCustomBlueprint(blueprintOverride);
      return;
    }
    const houseId = backendMap?.houseId;
    const mapId = backendMap?.mapId;
    if (!houseId || !mapId) {
      setCustomBlueprint(null);
      return;
    }
    const controller = new AbortController();
    mapBlueprintApi
      .getAppliedBlueprintCached(houseId, mapId, controller.signal)
      .then((doc) => {
        if (!controller.signal.aborted) setCustomBlueprint(doc);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCustomBlueprint(null);
      });

    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ mapId?: number; appliedDoc?: BlueprintDocumentV1 | null }>).detail;
      if (detail?.mapId === mapId) {
        setCustomBlueprint(detail.appliedDoc ?? null);
      }
    };
    window.addEventListener(BLUEPRINT_UPDATED_EVENT, onUpdated);
    return () => {
      controller.abort();
      window.removeEventListener(BLUEPRINT_UPDATED_EVENT, onUpdated);
    };
  }, [backendMap?.houseId, backendMap?.mapId, blueprintOverride]);

  const activeCustomBlueprint = blueprintOverride !== undefined ? blueprintOverride : customBlueprint;
  const useCustomBlueprint = Boolean(
    activeCustomBlueprint &&
      (hasDrawableBlueprintContent(activeCustomBlueprint) ||
        activeCustomBlueprint.editorPrefs?.cleanSlamWalls !== false)
  );
  const cleanSlamWalls = activeCustomBlueprint?.editorPrefs?.cleanSlamWalls !== false;
  const interiorObstacleOpacity = activeCustomBlueprint?.editorPrefs?.interiorObstacleOpacity ?? 20;
  const hiddenSlamWallIds = activeCustomBlueprint?.editorPrefs?.hiddenSlamWallIds;
  const wallSpurTrimPx = activeCustomBlueprint?.editorPrefs?.wallSpurTrimPx ?? 0;
  const erasedSlamPixels = activeCustomBlueprint?.editorPrefs?.erasedSlamPixels;
  const cleanedSlam = React.useMemo(
    () =>
      useCustomBlueprint && cleanSlamWalls
        ? cleanAndStraightenSlamRaster(mapPixelBuffer ?? null, {
            interiorObstacleOpacity,
            hiddenWallIds: hiddenSlamWallIds,
            spurTrimPx: wallSpurTrimPx,
            erasedPixels: erasedSlamPixels,
          })
        : { dataUrl: '', cleanedBuffer: null, wallSegments: [], trimmedSpurCount: 0 },
    [useCustomBlueprint, cleanSlamWalls, interiorObstacleOpacity, hiddenSlamWallIds, wallSpurTrimPx, erasedSlamPixels, mapPixelBuffer]
  );
  const resolvedRasterUrl = (cleanSlamWalls && cleanedSlam.dataUrl) || mapRasterUrl || null;

  // Coordinate mapping from robot metric frame (ROS 2 'map' frame) to SVG % (0-100)
  const metricToPct = (x: number, y: number) => {
    const pctX = ((x - originX) / totalWidthM) * 100;
    const pctY = ((originY + totalHeightM - y) / totalHeightM) * 100;
    return { x: pctX, y: pctY };
  };

  // Zone colors mapping (Light, elegant architectural pastels)
  const getZoneColor = (type: ZoneView['zoneType'], key: string) => {
    if (type === 'KEEP_OUT') return { fill: 'rgba(225, 29, 72, 0.12)', stroke: '#E11D48', badgeColor: '#BE123C' };
    if (type === 'SPEED') return { fill: 'rgba(217, 119, 6, 0.12)', stroke: '#D97706', badgeColor: '#B45309' };
    if (type === 'FREE_SPEED') return { fill: 'rgba(14, 165, 233, 0.10)', stroke: '#0284C7', badgeColor: '#0369A1' };
    switch (key) {
      case 'ZONE_PODIUM':
        return { fill: 'rgba(2, 132, 199, 0.12)', stroke: '#0284C7', badgeColor: '#0284C7' };
      case 'ZONE_STUDY_DESKS':
        return { fill: 'rgba(16, 185, 129, 0.12)', stroke: '#059669', badgeColor: '#059669' };
      case 'ZONE_ENTRANCE':
        return { fill: 'rgba(217, 119, 6, 0.12)', stroke: '#D97706', badgeColor: '#D97706' };
      case 'ZONE_DOCK_CHARGING':
        return { fill: 'rgba(147, 51, 234, 0.12)', stroke: '#7C3AED', badgeColor: '#7C3AED' };
      case 'ZONE_LAB_STATION':
        return { fill: 'rgba(225, 29, 72, 0.12)', stroke: '#E11D48', badgeColor: '#E11D48' };
      default:
        return { fill: 'rgba(100, 116, 139, 0.12)', stroke: '#64748B', badgeColor: '#64748B' };
    }
  };

  const [hoveredZoneId, setHoveredZoneId] = React.useState<number | string | null>(null);
  const labelScale = computeMapLabelScale(zoomLevel);
  const labelTransform = `rotate(${-mapRotation}deg) scale(${labelScale.toFixed(3)})`;
  const visibleEndpoints = backendEndpoints.filter(ep => ep.endpointId !== editingEndpointId);

  return (
    <>
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none select-none z-15 overflow-visible"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <defs>
          {/* Subtle Architectural Tile Grid */}
          <pattern id="clsFloorGridLight" width="5" height="5" patternUnits="userSpaceOnUse">
            <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#E2E8F0" strokeWidth="0.18" />
          </pattern>

          {/* Crisp Shadow for Cards & Badges */}
          <filter id="clsCardShadowLight" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="0.35" stdDeviation="0.35" floodColor="#0F172A" floodOpacity="0.12" />
          </filter>
        </defs>

        {!isRobotModeOnly && (
          useCustomBlueprint && activeCustomBlueprint ? (
            <g id="humanArchitecturalBlueprint">
              {!isOverlayMode && (
                <>
                  <rect
                    x="0"
                    y="0"
                    width="100"
                    height="100"
                    fill="#FFFFFF"
                    rx="2"
                  />
                  {resolvedRasterUrl && (activeCustomBlueprint.editorPrefs?.slamOpacity ?? 100) > 0 && (
                    <image
                      href={resolvedRasterUrl}
                      x="0"
                      y="0"
                      width="100"
                      height="100"
                      preserveAspectRatio="none"
                      opacity={Math.max(
                        0,
                        Math.min(1, (activeCustomBlueprint.editorPrefs?.slamOpacity ?? 100) / 100)
                      )}
                      style={{ imageRendering: 'pixelated' }}
                    />
                  )}
                </>
              )}
              <CustomBlueprintSvgLayer
                blueprint={activeCustomBlueprint}
                mapWidth={mapWidth}
                mapHeight={mapHeight}
                resolution={resolution}
                showFurniture={showFurniture}
                showRoomAreas={activeCustomBlueprint.editorPrefs?.showRoomAreas ?? true}
                counterRotateLabelsDeg={mapRotation}
                isVI={isVI}
              />
            </g>
          ) : null
        )}

        {/* =========================================================================
            5. BACKEND ZONES (POLYGONS)
            ========================================================================= */}
        {showZones && backendZones.map((z) => {
          const isSelected = selectedZoneId === z.zoneId || selectedZoneId === String(z.zoneId);
          const col = getZoneColor(z.zoneType, z.zoneKey);
          const ptsStr = z.polygon
            .map(p => {
              const pt = metricToPct(p.x, p.y);
              return `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`;
            })
            .join(' ');

          return (
            <polygon
              key={z.zoneId}
              points={ptsStr}
              fill={col.fill}
              stroke={col.stroke}
              strokeWidth={isSelected ? '0.6' : '0.38'}
              strokeDasharray={isSelected ? 'none' : '1.5 0.8'}
              className={`${isInteractive ? 'pointer-events-auto cursor-pointer hover:opacity-90' : 'pointer-events-none'} transition-all`}
              onMouseEnter={isInteractive ? () => setHoveredZoneId(z.zoneId) : undefined}
              onMouseLeave={isInteractive ? () => setHoveredZoneId(prev => prev === z.zoneId ? null : prev) : undefined}
              onClick={isInteractive ? (event) => {
                event.stopPropagation();
                onSelectZone?.(z.zoneId);
              } : undefined}
            />
          );
        })}

        {/* =========================================================================
            6. BACKEND ENDPOINTS HEADING VECTORS (SVG)
            ========================================================================= */}
        {showEndpoints && visibleEndpoints.map((ep) => {
          const isSelected = selectedEndpointId === ep.endpointId || selectedEndpointId === String(ep.endpointId);
          const isHovered = hoveredEndpointId === ep.endpointId || hoveredEndpointId === String(ep.endpointId);
          const pt = metricToPct(ep.x, ep.y);
          const markerSelectedColor = ep.navigationBlocked ? '#9F1239' : ep.endpointType === 'CHARGER' ? '#047857' : ep.endpointType === 'PARK' ? '#B45309' : ep.endpointType === 'EXIT' ? '#BE123C' : '#0369A1';
          const angleRad = (ep.yaw || 0);
          const arrowColor = isSelected ? '#E11D48' : markerSelectedColor;

          return (
            <g
              key={`ep-vec-${ep.endpointId}`}
              transform={`translate(${pt.x}, ${pt.y})`}
            >
              <g transform={`rotate(${-angleRad * (180 / Math.PI)})`}>
                <line
                  x1="1.2"
                  y1="0"
                  x2={isSelected || isHovered ? '4.0' : '3.4'}
                  y2="0"
                  stroke="#FFFFFF"
                  strokeWidth="0.72"
                  strokeLinecap="round"
                  opacity="0.9"
                />
                <line
                  x1="1.2"
                  y1="0"
                  x2={isSelected || isHovered ? '4.0' : '3.4'}
                  y2="0"
                  stroke={arrowColor}
                  strokeWidth="0.4"
                  strokeLinecap="round"
                />
                <polygon
                  points={isSelected || isHovered ? '4.5,0 3.2,-0.7 3.2,0.7' : '3.9,0 2.8,-0.58 2.8,0.58'}
                  fill={arrowColor}
                  stroke="#FFFFFF"
                  strokeWidth="0.16"
                />
              </g>
            </g>
          );
        })}

        {/* =========================================================================
            7. ROOM INFORMATION & ARCHITECTURAL DIMENSIONS LINES (SVG)
            ========================================================================= */}
        {showDimensions && (
          <g>
            <g id="topDimensionScale" transform="translate(2.5, 98.0)">
              <line x1="0" y1="0" x2="95" y2="0" stroke="#64748B" strokeWidth="0.28" strokeDasharray="1 0.5" />
              <line x1="0" y1="-1" x2="0" y2="1" stroke="#0284C7" strokeWidth="0.32" />
              <line x1="95" y1="-1" x2="95" y2="1" stroke="#0284C7" strokeWidth="0.32" />
            </g>

            <g id="leftDimensionScale" transform="translate(1.2, 6.5)">
              <line x1="0" y1="0" x2="0" y2="89" stroke="#64748B" strokeWidth="0.28" strokeDasharray="1 0.5" />
              <line x1="-1" y1="0" x2="1" y2="0" stroke="#0284C7" strokeWidth="0.32" />
              <line x1="-1" y1="89" x2="1" y2="89" stroke="#0284C7" strokeWidth="0.32" />
            </g>
          </g>
        )}
      </svg>

      {/* =========================================================================
          CRISP HTML OVERLAYS: ZONES, DIMENSION BADGES & ENDPOINT MARKERS
          ========================================================================= */}
      {showZones && (
        <div className="absolute inset-0 w-full h-full pointer-events-none select-none z-[17] overflow-visible">
          {backendZones.map((z) => {
            const isSelected = selectedZoneId === z.zoneId || selectedZoneId === String(z.zoneId);
            const isHovered = hoveredZoneId === z.zoneId || hoveredZoneId === String(z.zoneId);
            if (!showZoneLabels && !isSelected && !isHovered) {
              return null;
            }
            const col = getZoneColor(z.zoneType, z.zoneKey);
            let cx = 0;
            let cy = 0;
            z.polygon.forEach(p => { cx += p.x; cy += p.y; });
            cx /= Math.max(1, z.polygon.length);
            cy /= Math.max(1, z.polygon.length);
            const centerPt = metricToPct(cx, cy);
            let area = 0;
            for (let i = 0; i < z.polygon.length; i++) {
              const j = (i + 1) % z.polygon.length;
              area += z.polygon[i].x * z.polygon[j].y;
              area -= z.polygon[j].x * z.polygon[i].y;
            }
            area = Math.abs(area) / 2;
            const zoneTypeText =
              z.zoneType === 'SPEED'
                ? (isVI ? 'Giới hạn tốc độ' : 'Speed Limit')
                : z.zoneType === 'FREE_SPEED'
                ? (isVI ? 'Không giới hạn' : 'Free Speed')
                : (isVI ? 'Cấm vào' : 'Keep Out');

            return (
              <div
                key={`zone-badge-${z.zoneId}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                  isSelected || isHovered ? 'z-[29]' : 'z-[17]'
                } ${isInteractive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`}
                style={{ left: `${centerPt.x}%`, top: `${centerPt.y}%` }}
                onMouseEnter={isInteractive ? () => setHoveredZoneId(z.zoneId) : undefined}
                onMouseLeave={isInteractive ? () => setHoveredZoneId(prev => prev === z.zoneId ? null : prev) : undefined}
                onClick={isInteractive ? (event) => {
                  event.stopPropagation();
                  onSelectZone?.(z.zoneId);
                } : undefined}
              >
                <div
                  className={`px-2 py-0.5 rounded-md border border-dashed backdrop-blur-[2px] text-center whitespace-nowrap transition-all ${
                    isSelected
                      ? 'bg-white/95 border-solid shadow-md ring-2 ring-sky-500/40'
                      : isHovered
                      ? 'bg-white/90 shadow-sm'
                      : 'bg-white/70 shadow-2xs'
                  }`}
                  style={{
                    borderColor: isSelected ? '#0284C7' : col.stroke,
                    transform: labelTransform,
                    transformOrigin: 'center center',
                  }}
                >
                  <div className="flex items-center justify-center gap-1 text-[10px] font-extrabold leading-tight text-slate-900">
                    <span className="truncate max-w-[115px]">{z.name}</span>
                    <span className="text-[9px] font-semibold text-slate-500">· {area.toFixed(1)}m²</span>
                  </div>
                  {(isSelected || isHovered) && (
                    <div className="text-[9px] font-bold leading-tight mt-0.5" style={{ color: col.badgeColor }}>
                      {zoneTypeText}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showDimensions && (
        <div className="absolute inset-0 w-full h-full pointer-events-none select-none z-[18] overflow-visible">
          <div className="absolute left-1/2 bottom-0.5 -translate-x-1/2">
            <div
              className="px-1.5 py-0.5 rounded bg-white/95 border border-sky-300 text-[10px] font-mono font-bold text-sky-800 shadow-xs whitespace-nowrap"
              style={{ transform: labelTransform, transformOrigin: 'center center' }}
            >
              {totalWidthM.toFixed(2)} m ({isVI ? 'Dài' : 'W'})
            </div>
          </div>
          <div className="absolute left-1 top-1/2 -translate-y-1/2 -translate-x-1/2">
            <div
              className="px-1.5 py-0.5 rounded bg-white/95 border border-sky-300 text-[10px] font-mono font-bold text-sky-800 shadow-xs whitespace-nowrap"
              style={{ transform: `rotate(${-mapRotation - 90}deg) scale(${labelScale.toFixed(3)})`, transformOrigin: 'center center' }}
            >
              {totalHeightM.toFixed(2)} m ({isVI ? 'Rộng' : 'H'})
            </div>
          </div>
        </div>
      )}

      {showEndpoints && (
        <div className="absolute inset-0 w-full h-full pointer-events-none select-none z-[24] overflow-visible">
          {visibleEndpoints.map((ep) => {
            const isSelected = selectedEndpointId === ep.endpointId || selectedEndpointId === String(ep.endpointId);
            const isHovered = hoveredEndpointId === ep.endpointId || hoveredEndpointId === String(ep.endpointId);
            const isActive = isSelected || isHovered;
            const pt = metricToPct(ep.x, ep.y);
            const endpointLabel = formatEndpointTypeText(ep.endpointType, ep.navigationBlocked, isVI);
            const deg = (((ep.yaw || 0) * 180 / Math.PI) % 360 + 360) % 360;

            const circleClass = isSelected
              ? 'bg-rose-600 ring-4 ring-rose-300/70'
              : ep.navigationBlocked
              ? 'bg-rose-700 ring-2 ring-rose-200'
              : ep.endpointType === 'CHARGER'
              ? 'bg-emerald-600'
              : ep.endpointType === 'PARK'
              ? 'bg-amber-500'
              : ep.endpointType === 'EXIT'
              ? 'bg-rose-600'
              : 'bg-sky-600';

            const dotToneClass = isSelected
              ? 'bg-rose-500'
              : ep.navigationBlocked
              ? 'bg-rose-600'
              : ep.endpointType === 'CHARGER'
              ? 'bg-emerald-500'
              : ep.endpointType === 'PARK'
              ? 'bg-amber-500'
              : ep.endpointType === 'EXIT'
              ? 'bg-rose-500'
              : 'bg-sky-500';

            return (
              <div
                key={`ep-marker-${ep.endpointId}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                  isActive ? 'z-[38]' : 'z-[24]'
                } ${isInteractive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`}
                style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                title={`${ep.name} · ${endpointLabel} (${deg.toFixed(0)}°)`}
                onPointerDown={isInteractive ? (event) => event.stopPropagation() : undefined}
                onMouseDown={isInteractive ? (event) => event.stopPropagation() : undefined}
                onMouseEnter={isInteractive ? () => onHoverEndpoint?.(ep.endpointId) : undefined}
                onMouseLeave={isInteractive ? () => onHoverEndpoint?.(null) : undefined}
                onClick={isInteractive ? (event) => {
                  event.stopPropagation();
                  onSelectEndpoint?.(ep.endpointId);
                } : undefined}
              >
                <div
                  className="relative flex flex-col items-center"
                  style={{ transform: labelTransform, transformOrigin: 'center center' }}
                >
                  {/* Expanded Info Tooltip on Hover or Selection */}
                  {isActive && (
                    <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900/95 text-white px-2.5 py-1.5 shadow-xl border border-white/15 pointer-events-none">
                      <div className="text-[11px] font-bold leading-tight text-white">
                        {ep.name}
                      </div>
                      <div className={`text-[9.5px] font-mono leading-tight mt-0.5 ${ep.navigationBlocked ? 'text-rose-300' : 'text-slate-300'}`}>
                        {endpointLabel} · {deg.toFixed(0)}°
                      </div>
                    </div>
                  )}

                  {/* Distinct Marker Dot + Type Icon */}
                  <div
                    className={`flex items-center justify-center rounded-full border-2 border-white text-white shadow-md transition-transform ${
                      isActive ? 'w-6 h-6 scale-110' : 'w-5 h-5'
                    } ${circleClass}`}
                  >
                    {ep.navigationBlocked ? (
                      <Ban className="w-3 h-3" />
                    ) : ep.endpointType === 'CHARGER' ? (
                      <Zap className="w-3 h-3 fill-white" />
                    ) : ep.endpointType === 'PARK' ? (
                      <span className="text-[10px] font-black leading-none">P</span>
                    ) : ep.endpointType === 'EXIT' ? (
                      <DoorOpen className="w-3 h-3" />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-2xs" />
                    )}
                  </div>

                  {/* Compact 1-Line Pill Label (when enabled and not expanded above) */}
                  {showEndpointLabels && !isActive && (
                    <div className="mt-0.5 px-1.5 py-0.5 rounded-md bg-white/95 border border-slate-300/90 shadow-xs flex items-center gap-1 whitespace-nowrap">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotToneClass}`} />
                      <span className="text-[10px] font-bold leading-none text-slate-900 max-w-[92px] truncate">
                        {ep.name}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
