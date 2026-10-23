import React from 'react';
import { MapView, ZoneView, EndpointView } from '../../../services/mappingApi';
import { MAPS_CATALOG, MapCatalogItem, DEFAULT_MAP_KEY } from '../data/mapsCatalog';

interface ClassroomHumanCanvasLayerProps {
  backendMap: MapView | null;
  catalogItem?: MapCatalogItem;
  backendZones?: ZoneView[];
  backendEndpoints?: EndpointView[];
  selectedZoneId?: number | string | null;
  onSelectZone?: (zoneId: number | null) => void;
  selectedEndpointId?: number | string | null;
  editingEndpointId?: number | null;
  onSelectEndpoint?: (endpointId: number) => void;
  showDimensions?: boolean;
  showFurniture?: boolean;
  showZones?: boolean;
  showEndpoints?: boolean;
  isRobotModeOnly?: boolean;
  isInteractive?: boolean;
}

export const ClassroomHumanCanvasLayer: React.FC<ClassroomHumanCanvasLayerProps> = ({
  backendMap,
  catalogItem = MAPS_CATALOG[DEFAULT_MAP_KEY],
  backendZones = [],
  backendEndpoints = [],
  selectedZoneId = null,
  onSelectZone,
  selectedEndpointId = null,
  editingEndpointId = null,
  onSelectEndpoint,
  showDimensions = true,
  showFurniture = true,
  showZones = true,
  showEndpoints = true,
  isRobotModeOnly = false,
  isInteractive = true
}) => {
  const activeCatalog = catalogItem || MAPS_CATALOG[DEFAULT_MAP_KEY];
  const vectorMapData = activeCatalog.vectorData;

  // Metric bounds from active catalog or Backend
  const originX = backendMap ? Number(backendMap.originX) : activeCatalog.originX;
  const originY = backendMap ? Number(backendMap.originY) : activeCatalog.originY;
  const resolution = backendMap ? Number(backendMap.resolution) : activeCatalog.resolution;
  const mapWidth = backendMap ? backendMap.width : activeCatalog.width;
  const mapHeight = backendMap ? backendMap.height : activeCatalog.height;

  const totalWidthM = mapWidth * resolution;
  const totalHeightM = mapHeight * resolution;

  // Coordinate mapping from robot metric frame (ROS 2 'map' frame) to SVG % (0-100)
  const metricToPct = (x: number, y: number) => {
    const pctX = ((x - originX) / totalWidthM) * 100;
    const pctY = ((originY + totalHeightM - y) / totalHeightM) * 100;
    return { x: pctX, y: pctY };
  };

  // Convert boundary polygon
  const boundaryPointsStr = React.useMemo(() => {
    if (!vectorMapData?.boundary_polygon) return '';
    return vectorMapData.boundary_polygon
      .map((p: { x: number; y: number }) => {
        const pt = metricToPct(p.x, p.y);
        return `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`;
      })
      .join(' ');
  }, [vectorMapData, originX, originY, totalWidthM, totalHeightM]);

  // Zone colors mapping (Light, elegant architectural pastels)
  const getZoneColor = (type: ZoneView['zoneType'], key: string) => {
    // Zone type is the operational meaning understood by the backend/robot.
    // Keep catalog colors as a fallback for older map payloads without a type.
    if (type === 'KEEP_OUT') return { fill: 'rgba(225, 29, 72, 0.12)', stroke: '#E11D48', badgeColor: '#BE123C' };
    if (type === 'SPEED') return { fill: 'rgba(217, 119, 6, 0.12)', stroke: '#D97706', badgeColor: '#B45309' };
    if (type === 'NO_STOP') return { fill: 'rgba(124, 58, 237, 0.12)', stroke: '#7C3AED', badgeColor: '#6D28D9' };
    switch (key) {
      case 'ZONE_PODIUM':
        return { fill: 'rgba(2, 132, 199, 0.12)', stroke: '#0284C7', badgeColor: '#0284C7' }; // Sky
      case 'ZONE_STUDY_DESKS':
        return { fill: 'rgba(16, 185, 129, 0.12)', stroke: '#059669', badgeColor: '#059669' }; // Emerald
      case 'ZONE_ENTRANCE':
        return { fill: 'rgba(217, 119, 6, 0.12)', stroke: '#D97706', badgeColor: '#D97706' }; // Amber
      case 'ZONE_DOCK_CHARGING':
        return { fill: 'rgba(147, 51, 234, 0.12)', stroke: '#7C3AED', badgeColor: '#7C3AED' }; // Purple
      case 'ZONE_LAB_STATION':
        return { fill: 'rgba(225, 29, 72, 0.12)', stroke: '#E11D48', badgeColor: '#E11D48' }; // Rose
      default:
        return { fill: 'rgba(100, 116, 139, 0.12)', stroke: '#64748B', badgeColor: '#64748B' };
    }
  };

  return (
    <svg 
      className="absolute inset-0 w-full h-full pointer-events-none select-none z-15 overflow-visible"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
    >
      <defs>
        {/* Concrete hatch for structural walls */}
        <pattern id="clsWallHatchLight" width="2.5" height="2.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="2.5" stroke="#334155" strokeWidth="0.9" />
          <line x1="1.25" y1="0" x2="1.25" y2="2.5" stroke="#64748B" strokeWidth="0.4" strokeDasharray="0.8 0.8" />
        </pattern>

        {/* Floor Subtle Grid */}
        <pattern id="clsFloorGridLight" width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M 4 0 L 0 0 0 4" fill="none" stroke="#E2E8F0" strokeWidth="0.25" />
        </pattern>

        {/* Crisp Shadow for Cards & Badges */}
        <filter id="clsCardShadowLight" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="0.4" stdDeviation="0.4" floodColor="#0F172A" floodOpacity="0.12" />
        </filter>
      </defs>

      {!isRobotModeOnly && (
        <>
          {/* =========================================================================
              1. WALKABLE FLOOR SHADING & GRID (LIGHT ARCHITECTURAL)
              ========================================================================= */}
          <polygon
            points={boundaryPointsStr}
            fill="#FFFFFF"
            stroke="#CBD5E1"
            strokeWidth="0.4"
          />
          <polygon
            points={boundaryPointsStr}
            fill="url(#clsFloorGridLight)"
          />

          {/* =========================================================================
              2. ARCHITECTURAL STRUCTURAL WALLS (DOUBLE-LINE + CONCRETE HATCH)
              ========================================================================= */}
          {/* Outer Wall Body (Thick Concrete Wall) */}
          <polygon
            points={boundaryPointsStr}
            fill="none"
            stroke="url(#clsWallHatchLight)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Wall Inner Boundary Line */}
          <polygon
            points={boundaryPointsStr}
            fill="none"
            stroke="#1E293B"
            strokeWidth="0.5"
            strokeLinejoin="round"
          />
          {/* Wall Outer Perimeter Accent Line */}
          <polygon
            points={boundaryPointsStr}
            fill="none"
            stroke="#475569"
            strokeWidth="0.25"
            strokeLinejoin="round"
          />

          {/* =========================================================================
              3. DETECTED GEOMETRIC OBSTACLES FROM LIDAR (SQUARES & RECTANGLES)
              ========================================================================= */}
          {showFurniture && (
            <g id="detectedObstaclesGroup">
              {(vectorMapData?.detected_obstacles || vectorMapData?.detected_furniture || []).map((obs: any) => {
                const pt = metricToPct(obs.x, obs.y);
                const wPct = (obs.w / totalWidthM) * 100;
                const hPct = (obs.h / totalHeightM) * 100;
                const isSquare = obs.shape === 'square' || obs.type === 'column' || obs.w === obs.h;

                if (isSquare) {
                  return (
                    <g key={obs.id} transform={`translate(${pt.x - wPct / 2}, ${pt.y - hPct / 2})`}>
                      {/* Square obstacle / pillar */}
                      <rect
                        width={wPct}
                        height={hPct}
                        fill="#E2E8F0"
                        stroke="#475569"
                        strokeWidth="0.25"
                        rx="0.25"
                        filter="url(#clsCardShadowLight)"
                      />
                      {/* Structural cross pattern */}
                      <line x1="0" y1="0" x2={wPct} y2={hPct} stroke="#94A3B8" strokeWidth="0.18" />
                      <line x1={wPct} y1="0" x2="0" y2={hPct} stroke="#94A3B8" strokeWidth="0.18" />
                      {/* Subtle inner center point */}
                      <circle cx={wPct / 2} cy={hPct / 2} r={Math.min(wPct, hPct) * 0.15} fill="#475569" />
                    </g>
                  );
                }

                // Rectangular obstacle block (clean architectural CAD representation)
                return (
                  <g key={obs.id} transform={`translate(${pt.x - wPct / 2}, ${pt.y - hPct / 2})`}>
                    {/* Outer obstacle block body */}
                    <rect
                      width={wPct}
                      height={hPct}
                      fill="#F8FAFC"
                      stroke="#64748B"
                      strokeWidth="0.25"
                      rx="0.3"
                      filter="url(#clsCardShadowLight)"
                    />
                    {/* Inner architectural inset */}
                    <rect
                      x={wPct * 0.08}
                      y={hPct * 0.08}
                      width={wPct * 0.84}
                      height={hPct * 0.84}
                      fill="#F1F5F9"
                      stroke="#CBD5E1"
                      strokeWidth="0.15"
                      rx="0.2"
                    />
                    {/* Subtle corner ticks indicating physical object boundary */}
                    <line x1={wPct * 0.08} y1={hPct * 0.25} x2={wPct * 0.08} y2={hPct * 0.08} stroke="#94A3B8" strokeWidth="0.2" />
                    <line x1={wPct * 0.08} y1={hPct * 0.08} x2={wPct * 0.25} y2={hPct * 0.08} stroke="#94A3B8" strokeWidth="0.2" />
                    <line x1={wPct * 0.92} y1={hPct * 0.75} x2={wPct * 0.92} y2={hPct * 0.92} stroke="#94A3B8" strokeWidth="0.2" />
                    <line x1={wPct * 0.92} y1={hPct * 0.92} x2={wPct * 0.75} y2={hPct * 0.92} stroke="#94A3B8" strokeWidth="0.2" />
                  </g>
                );
              })}
            </g>
          )}
        </>
      )}

      {/* =========================================================================
          4. BACKEND ZONES (POLYGONS + BADGES)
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

        // Calculate center for badge
        let cx = 0, cy = 0;
        z.polygon.forEach(p => { cx += p.x; cy += p.y; });
        cx /= z.polygon.length;
        cy /= z.polygon.length;
        const centerPt = metricToPct(cx, cy);

        // Calculate Area m2
        let area = 0;
        for (let i = 0; i < z.polygon.length; i++) {
          const j = (i + 1) % z.polygon.length;
          area += z.polygon[i].x * z.polygon[j].y;
          area -= z.polygon[j].x * z.polygon[i].y;
        }
        area = Math.abs(area) / 2;

        return (
          <g key={z.zoneId} className="pointer-events-none">
            <polygon
              points={ptsStr}
              fill={col.fill}
              stroke={col.stroke}
              strokeWidth={isSelected ? '0.6' : '0.35'}
              strokeDasharray={isSelected ? 'none' : '1.5 0.8'}
              className={`${isInteractive ? 'pointer-events-auto cursor-pointer hover:opacity-90' : 'pointer-events-none'} transition-all`}
              onClick={isInteractive ? (event) => {
                event.stopPropagation();
                onSelectZone?.(z.zoneId);
              } : undefined}
            />
            {/* Zone Center Badge (White Card Pill) */}
            <g transform={`translate(${centerPt.x}, ${centerPt.y})`} filter="url(#clsCardShadowLight)">
              <rect
                x="-5.5"
                y="-1.8"
                width="11"
                height="3.6"
                rx="0.8"
                fill="#FFFFFF"
                stroke={isSelected ? '#0284C7' : col.stroke}
                strokeWidth={isSelected ? '0.35' : '0.2'}
              />
              <text x="0" y="-0.2" fill="#0F172A" fontSize="0.75" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
                {z.name}
              </text>
              <text x="0" y="1.2" fill={col.badgeColor} fontSize="0.6" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
                {z.zoneType === 'SPEED' ? 'Giới hạn tốc độ' : z.zoneType === 'NO_STOP' ? 'Cấm dừng' : 'Cấm vào'} • {area.toFixed(1)} m²
              </text>
            </g>
          </g>
        );
      })}

      {/* =========================================================================
          5. BACKEND ENDPOINTS / WAYPOINTS
          ========================================================================= */}
      {showEndpoints && backendEndpoints.filter(ep => ep.endpointId !== editingEndpointId).map((ep) => {
        const isSelected = selectedEndpointId === ep.endpointId || selectedEndpointId === String(ep.endpointId);
        const pt = metricToPct(ep.x, ep.y);
        const markerColor = ep.endpointType === 'CHARGER' ? '#059669' : ep.endpointType === 'PARK' ? '#D97706' : '#0284C7';
        const markerSelectedColor = ep.endpointType === 'CHARGER' ? '#047857' : ep.endpointType === 'PARK' ? '#B45309' : '#0369A1';
        const endpointLabel = ep.endpointType === 'CHARGER' ? 'Trạm sạc' : ep.endpointType === 'PARK' ? 'Điểm đỗ' : 'Điểm đến';

        // Yaw heading arrow
        const angleRad = (ep.yaw || 0);
        const arrowDx = Math.cos(angleRad) * 2.2;
        const arrowDy = -Math.sin(angleRad) * 2.2;

        return (
          <g
            key={ep.endpointId}
            className={isInteractive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}
            onPointerDown={isInteractive ? (event) => event.stopPropagation() : undefined}
            onMouseDown={isInteractive ? (event) => event.stopPropagation() : undefined}
            onClick={isInteractive ? (event) => {
              event.stopPropagation();
              onSelectEndpoint?.(ep.endpointId);
            } : undefined}
            transform={`translate(${pt.x}, ${pt.y})`}
          >
            <title>{`${ep.name} · ${endpointLabel}`}</title>
            {/* Heading Arrow Line */}
            <line
              x1="0"
              y1="0"
              x2={arrowDx}
              y2={arrowDy}
              stroke={isSelected ? '#E11D48' : markerColor}
              strokeWidth="0.4"
              strokeLinecap="round"
            />
            {/* Arrow Head */}
            <circle cx={arrowDx} cy={arrowDy} r="0.3" fill={isSelected ? '#E11D48' : markerColor} />

            {/* Pin Center Marker */}
            <circle
              cx="0"
              cy="0"
              r={isSelected ? '1.0' : '0.75'}
              fill={isSelected ? '#E11D48' : markerColor}
              stroke="#FFFFFF"
              strokeWidth="0.25"
            />
            <circle cx="0" cy="0" r="0.3" fill="#FFFFFF" />

            {/* Label Badge (White Card Pill) */}
            <g filter="url(#clsCardShadowLight)">
              <rect
                x="-4.5"
                y="1.2"
                width="9"
                height="2.2"
                rx="0.4"
                fill="#FFFFFF"
                stroke={isSelected ? '#E11D48' : markerSelectedColor}
                strokeWidth="0.2"
              />
              <text x="0" y="2.7" fill="#0F172A" fontSize="0.65" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
                {ep.name}
              </text>
              <text x="0" y="3.05" fill={markerSelectedColor} fontSize="0.45" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
                {endpointLabel}
              </text>
            </g>
          </g>
        );
      })}

      {/* =========================================================================
          6. ROOM INFORMATION & ARCHITECTURAL DIMENSIONS
          ========================================================================= */}
      {showDimensions && (
        <>
          {/* Top Dimension Scale Bar */}
          <g id="topDimensionScale" transform="translate(10, 3)" filter="url(#clsCardShadowLight)">
            <line x1="0" y1="0" x2="80" y2="0" stroke="#64748B" strokeWidth="0.25" strokeDasharray="1 0.5" />
            <line x1="0" y1="-1" x2="0" y2="1" stroke="#0284C7" strokeWidth="0.3" />
            <line x1="80" y1="-1" x2="80" y2="1" stroke="#0284C7" strokeWidth="0.3" />
            <rect x="30" y="-1.2" width="20" height="2.4" rx="0.3" fill="#FFFFFF" stroke="#0284C7" strokeWidth="0.2" />
            <text x="40" y="0.4" fill="#0369A1" fontSize="0.75" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              {(totalWidthM).toFixed(2)} m (Rộng)
            </text>
          </g>

          {/* Left Dimension Scale Bar */}
          <g id="leftDimensionScale" transform="translate(3, 10)" filter="url(#clsCardShadowLight)">
            <line x1="0" y1="0" x2="0" y2="80" stroke="#64748B" strokeWidth="0.25" strokeDasharray="1 0.5" />
            <line x1="-1" y1="0" x2="1" y2="0" stroke="#0284C7" strokeWidth="0.3" />
            <line x1="-1" y1="80" x2="1" y2="80" stroke="#0284C7" strokeWidth="0.3" />
            <rect x="-10" y="38" width="20" height="2.4" rx="0.3" fill="#FFFFFF" stroke="#0284C7" strokeWidth="0.2" />
            <text x="0" y="39.6" fill="#0369A1" fontSize="0.75" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              {(totalHeightM).toFixed(2)} m (Dài)
            </text>
          </g>
        </>
      )}
    </svg>
  );
};
