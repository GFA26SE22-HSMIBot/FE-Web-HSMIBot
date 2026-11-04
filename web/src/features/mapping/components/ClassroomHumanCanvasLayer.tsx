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
  isOverlayMode?: boolean;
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
  isOverlayMode = false,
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
    if (type === 'NO_STOP') return { fill: 'rgba(124, 58, 237, 0.12)', stroke: '#7C3AED', badgeColor: '#6D28D9' };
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

  const floorFill = isOverlayMode ? 'rgba(255, 255, 255, 0.35)' : '#FFFFFF';
  const roomSubtleFill = isOverlayMode ? 'rgba(248, 250, 252, 0.25)' : '#F8FAFC';

  return (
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

        {/* Patio / Yard Tile Pattern */}
        <pattern id="clsPatioGrid" width="3.5" height="3.5" patternUnits="userSpaceOnUse">
          <path d="M 3.5 0 L 0 0 0 3.5" fill="none" stroke="#CBD5E1" strokeWidth="0.22" strokeDasharray="0.7 0.4" />
        </pattern>

        {/* Crisp Shadow for Cards & Badges */}
        <filter id="clsCardShadowLight" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="0.35" stdDeviation="0.35" floodColor="#0F172A" floodOpacity="0.12" />
        </filter>
      </defs>

      {!isRobotModeOnly && (
        <g id="humanArchitecturalBlueprint">
          {/* =========================================================================
              1. BASE BLUEPRINT CANVAS & WALKABLE FLOOR
              ========================================================================= */}
          {!isOverlayMode && (
            <rect x="0" y="0" width="100" height="100" fill="#F1F5F9" rx="2" />
          )}

          {/* Sân Vườn (Left Wing: x 8.5..21.5, y 12.5..94.0) */}
          <rect x="8.5" y="12.5" width="13" height="81.5" fill={roomSubtleFill} />
          <rect x="8.5" y="12.5" width="13" height="81.5" fill="url(#clsPatioGrid)" />

          {/* Main Interior Body with full rectangular bottom-right Kitchen corner (x 21.5..96.5, y 8.5..93.5) */}
          <polygon
            points="21.5,10.5 51.0,10.5 51.0,8.5 96.5,8.5 96.5,93.5 21.5,93.5"
            fill={floorFill}
          />
          {!isOverlayMode && (
            <polygon
              points="21.5,10.5 51.0,10.5 51.0,8.5 96.5,8.5 96.5,93.5 21.5,93.5"
              fill="url(#clsFloorGridLight)"
            />
          )}

          {/* WC Subtle Floor Tint (Top-Right: x 83.5..96.5, y 8.5..35.5) */}
          <rect
            x="83.5"
            y="8.5"
            width="13.0"
            height="27.0"
            fill={isOverlayMode ? 'rgba(224, 242, 254, 0.25)' : '#F0F9FF'}
          />

          {/* =========================================================================
              2. 2D CAD FURNITURE & RESTROOM SYMBOLS (NO TEXT LABELS)
              ========================================================================= */}
          {showFurniture && (
            <g id="architecturalFurniture2D">
              {/* --- PHÒNG NGỦ 1: GIƯỜNG 1 (Left-to-Right: Headboard at left x=22.3, Foot at right x=35.5) --- */}
              <g id="bed1Cad">
                <rect x="22.3" y="11.3" width="13.2" height="9.2" rx="0.6" fill="#FFFFFF" stroke="#1E293B" strokeWidth="0.38" />
                {/* Headboard against left wall */}
                <rect x="22.3" y="11.3" width="1.2" height="9.2" fill="#334155" />
                {/* Pillow on the left */}
                <rect x="24.1" y="12.7" width="2.8" height="6.4" rx="0.45" fill="#F8FAFC" stroke="#334155" strokeWidth="0.28" />
                {/* Vertical blanket fold line */}
                <line x1="28.0" y1="11.3" x2="28.0" y2="20.5" stroke="#334155" strokeWidth="0.28" />
              </g>

              {/* --- PHÒNG NGỦ 2: GIƯỜNG 2 (Left-to-Right: Headboard at left x=51.8, Foot at right x=65.0) --- */}
              <g id="bed2Cad">
                <rect x="51.8" y="9.3" width="13.2" height="9.2" rx="0.6" fill="#FFFFFF" stroke="#1E293B" strokeWidth="0.38" />
                {/* Headboard against left partition wall */}
                <rect x="51.8" y="9.3" width="1.2" height="9.2" fill="#334155" />
                {/* Pillow on the left */}
                <rect x="53.6" y="10.7" width="2.8" height="6.4" rx="0.45" fill="#F8FAFC" stroke="#334155" strokeWidth="0.28" />
                {/* Vertical blanket fold line */}
                <line x1="57.5" y1="9.3" x2="57.5" y2="18.5" stroke="#334155" strokeWidth="0.28" />
              </g>

              {/* --- NHÀ VỆ SINH (WC: x 83.5..96.5, y 8.5..35.5) --- */}
              <g id="wcCadSymbol" transform="translate(86.8, 14.5)">
                {/* Male symbol */}
                <circle cx="1.4" cy="1.2" r="0.95" fill="#1E293B" />
                <path d="M 0.3 2.6 L 2.5 2.6 L 2.3 6.2 L 1.8 6.2 L 1.8 9.8 L 1.0 9.8 L 1.0 6.2 L 0.5 6.2 Z" fill="#1E293B" />
                {/* Divider line */}
                <line x1="3.3" y1="0.2" x2="3.3" y2="10.2" stroke="#64748B" strokeWidth="0.25" />
                {/* Female symbol */}
                <circle cx="5.2" cy="1.2" r="0.95" fill="#1E293B" />
                <path d="M 4.1 2.6 L 6.3 2.6 L 6.9 6.8 L 5.7 6.8 L 5.7 9.8 L 4.7 9.8 L 4.7 6.8 L 3.5 6.8 Z" fill="#1E293B" />
              </g>

              {/* --- PHÒNG KHÁCH: BÀN TRUNG TÂM & 2 SOFA (x 21.5..67.5, y 59.5..93.5) --- */}
              {/* Sofa đơn (Left wall: x 22.3..28.8, y 66.5..78.5) */}
              <g id="sofaCompactCad">
                <rect x="22.3" y="66.5" width="6.5" height="12.0" rx="1.2" fill="#FFFFFF" stroke="#1E293B" strokeWidth="0.38" />
                <rect x="22.3" y="66.5" width="1.6" height="12.0" rx="0.5" fill="#E2E8F0" stroke="#1E293B" strokeWidth="0.32" />
                <rect x="23.9" y="66.5" width="4.5" height="1.6" rx="0.4" fill="#F1F5F9" stroke="#1E293B" strokeWidth="0.28" />
                <rect x="23.9" y="76.9" width="4.5" height="1.6" rx="0.4" fill="#F1F5F9" stroke="#1E293B" strokeWidth="0.28" />
                <line x1="23.9" y1="72.5" x2="28.8" y2="72.5" stroke="#475569" strokeWidth="0.25" />
              </g>

              {/* Bàn trung tâm (Center of Living Room: x 37.0..51.0, y 66.2..77.2) */}
              <g id="livingTableCad">
                <rect x="37.0" y="66.2" width="14.0" height="11.0" rx="1.2" fill="#FFFFFF" stroke="#1E293B" strokeWidth="0.42" />
                <rect x="38.2" y="67.2" width="11.6" height="9.0" rx="0.7" fill="#F8FAFC" stroke="#475569" strokeWidth="0.25" />
              </g>

              {/* Sofa dài (Bottom wall: x 34.5..54.5, y 84.5..92.7) */}
              <g id="sofaLongCad">
                <rect x="34.5" y="84.5" width="20.0" height="8.2" rx="1.2" fill="#FFFFFF" stroke="#1E293B" strokeWidth="0.38" />
                <rect x="34.5" y="90.7" width="20.0" height="2.0" rx="0.5" fill="#E2E8F0" stroke="#1E293B" strokeWidth="0.32" />
                <rect x="34.5" y="85.0" width="2.0" height="5.7" rx="0.4" fill="#F1F5F9" stroke="#1E293B" strokeWidth="0.28" />
                <rect x="52.5" y="85.0" width="2.0" height="5.7" rx="0.4" fill="#F1F5F9" stroke="#1E293B" strokeWidth="0.28" />
                <line x1="41.8" y1="84.5" x2="41.8" y2="90.7" stroke="#475569" strokeWidth="0.25" />
                <line x1="47.2" y1="84.5" x2="47.2" y2="90.7" stroke="#475569" strokeWidth="0.25" />
              </g>

              {/* --- KHU BẾP: TỦ BẾP CHỮ L (Flush with full 90-degree bottom-right corner x=95.7, y=92.7) --- */}
              <g id="kitchenLCounterCad">
                <polygon
                  points="68.3,82.5 83.5,82.5 83.5,53.8 95.7,53.8 95.7,92.7 68.3,92.7"
                  fill="#FFFFFF"
                  stroke="#1E293B"
                  strokeWidth="0.38"
                />
                {/* Sink basin on vertical counter */}
                <rect x="85.8" y="60.0" width="7.4" height="10.5" rx="0.6" fill="#F8FAFC" stroke="#334155" strokeWidth="0.28" />
                <circle cx="89.5" cy="65.2" r="0.65" fill="none" stroke="#334155" strokeWidth="0.25" />
                {/* Stovetop burners on bottom counter */}
                <rect x="71.5" y="84.5" width="10.5" height="6.2" rx="0.5" fill="#F8FAFC" stroke="#334155" strokeWidth="0.28" />
                <circle cx="74.3" cy="87.6" r="1.5" fill="none" stroke="#1E293B" strokeWidth="0.28" />
                <circle cx="79.1" cy="87.6" r="1.5" fill="none" stroke="#1E293B" strokeWidth="0.28" />
              </g>
            </g>
          )}

          {/* =========================================================================
              3. ARCHITECTURAL DOOR SWING ARCS (CAD QUARTER-CIRCLE ARCS)
              ========================================================================= */}
          <g id="architecturalDoorArcs" stroke="#475569" strokeWidth="0.28" fill="none">
            {/* Entrance doorway from Sân (Yard) into Central Corridor (x = 21.5, y: 39.5..58.5) */}
            <line x1="21.5" y1="39.5" x2="29.5" y2="39.5" stroke="#1E293B" strokeWidth="0.35" />
            <path d="M 29.5 39.5 A 8.0 8.0 0 0 1 21.5 47.5" strokeDasharray="0.9 0.5" />
            <polygon points="18.2,49.0 21.2,46.8 21.2,51.2" fill="#FFFFFF" stroke="#1E293B" strokeWidth="0.3" />

            {/* Bedroom 1 Doorway (x: 43.5..51.0, y = 38.5) */}
            <line x1="51.0" y1="38.5" x2="51.0" y2="31.0" stroke="#1E293B" strokeWidth="0.35" />
            <path d="M 43.5 38.5 A 7.5 7.5 0 0 1 51.0 31.0" strokeDasharray="0.9 0.5" />

            {/* Bedroom 2 Doorway (x: 76.0..83.5, y = 36.5) */}
            <line x1="83.5" y1="36.5" x2="83.5" y2="29.0" stroke="#1E293B" strokeWidth="0.35" />
            <path d="M 76.0 36.5 A 7.5 7.5 0 0 1 83.5 29.0" strokeDasharray="0.9 0.5" />

            {/* WC Doorway (x: 90.0..96.5, y = 35.5) */}
            <line x1="90.0" y1="35.5" x2="90.0" y2="29.0" stroke="#1E293B" strokeWidth="0.35" />
            <path d="M 96.5 35.5 A 6.5 6.5 0 0 0 90.0 29.0" strokeDasharray="0.9 0.5" />
          </g>

          {/* =========================================================================
              4. STRAIGHT ORTHOGONAL ARCHITECTURAL WALLS (CRISP 90-DEGREE CORNERS)
              ========================================================================= */}
          <g
            id="architecturalStraightWalls"
            stroke="#0F172A"
            strokeWidth="0.85"
            strokeLinecap="square"
            strokeLinejoin="miter"
            fill="none"
          >
            {/* Outer Yard Perimeter (Sân: x 8.5..21.5, y 12.5..94.0) */}
            <polyline points="21.5,12.5 8.5,12.5 8.5,94.0 21.5,94.0" />

            {/* Wall between Sân and Interior at x = 21.5 (with open doorway y: 39.5..58.5) */}
            <line x1="21.5" y1="10.5" x2="21.5" y2="39.5" />
            <line x1="21.5" y1="58.5" x2="21.5" y2="94.0" />

            {/* Top Outer Wall across Bedroom 1, Bedroom 2, and WC */}
            <polyline points="21.5,10.5 51.0,10.5 51.0,8.5 96.5,8.5" />

            {/* Right & Bottom Outer Walls: Full 90-degree corner at (96.5, 93.5) */}
            <polyline points="96.5,8.5 96.5,93.5 21.5,93.5" />

            {/* Interior Partition: Between Bedroom 1 & Bedroom 2 (x = 51.0, y: 8.5..38.5) */}
            <line x1="51.0" y1="8.5" x2="51.0" y2="38.5" />

            {/* Interior Partition: Bedroom 1 Bottom Wall (y = 38.5, x: 21.5..43.5; Door at 43.5..51.0) */}
            <line x1="21.5" y1="38.5" x2="43.5" y2="38.5" />

            {/* Interior Partition: Between Bedroom 2 & WC (x = 83.5, y: 8.5..36.5) */}
            <line x1="83.5" y1="8.5" x2="83.5" y2="36.5" />

            {/* Interior Partition: Bedroom 2 Bottom Wall (y = 36.5, x: 51.0..76.0; Door at 76.0..83.5) */}
            <line x1="51.0" y1="36.5" x2="76.0" y2="36.5" />

            {/* Interior Partition: WC Bottom Wall (y = 35.5, x: 83.5..90.0; Door at 90.0..96.5) */}
            <line x1="83.5" y1="35.5" x2="90.0" y2="35.5" />

            {/* Interior Partition: Between Living Room & Kitchen (x = 67.5, y: 63.0..93.5) */}
            <line x1="67.5" y1="63.0" x2="67.5" y2="93.5" />
          </g>
        </g>
      )}

      {/* =========================================================================
          5. BACKEND ZONES (POLYGONS + BADGES)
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

        let cx = 0, cy = 0;
        z.polygon.forEach(p => { cx += p.x; cy += p.y; });
        cx /= z.polygon.length;
        cy /= z.polygon.length;
        const centerPt = metricToPct(cx, cy);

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
            <g transform={`translate(${centerPt.x}, ${centerPt.y})`} filter="url(#clsCardShadowLight)">
              <rect
                x="-6.5"
                y="-2.2"
                width="13"
                height="4.4"
                rx="0.8"
                fill="#FFFFFF"
                stroke={isSelected ? '#0284C7' : col.stroke}
                strokeWidth={isSelected ? '0.35' : '0.2'}
              />
              <text x="0" y="-0.5" fill="#0F172A" fontSize="0.75" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
                {z.name}
              </text>
              <text x="0" y="1.2" fill={col.badgeColor} fontSize="0.58" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
                {z.zoneType === 'SPEED' ? 'Giới hạn tốc độ' : z.zoneType === 'NO_STOP' ? 'Cấm dừng' : 'Cấm vào'} • {area.toFixed(1)} m²
              </text>
            </g>
          </g>
        );
      })}

      {/* =========================================================================
          6. BACKEND ENDPOINTS / WAYPOINTS
          ========================================================================= */}
      {showEndpoints && backendEndpoints.filter(ep => ep.endpointId !== editingEndpointId).map((ep) => {
        const isSelected = selectedEndpointId === ep.endpointId || selectedEndpointId === String(ep.endpointId);
        const pt = metricToPct(ep.x, ep.y);
        const markerColor = ep.endpointType === 'CHARGER' ? '#059669' : ep.endpointType === 'PARK' ? '#D97706' : '#0284C7';
        const markerSelectedColor = ep.endpointType === 'CHARGER' ? '#047857' : ep.endpointType === 'PARK' ? '#B45309' : '#0369A1';
        const endpointLabel = ep.endpointType === 'CHARGER' ? 'Trạm sạc' : ep.endpointType === 'PARK' ? 'Điểm đỗ' : 'Điểm đến';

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
            <title>{`${ep.name} · ${endpointLabel} (${((angleRad * 180 / Math.PI + 360) % 360).toFixed(0)}°)`}</title>

            {/* Direction Arrow (Heading) */}
            <g transform={`rotate(${-angleRad * (180 / Math.PI)})`}>
              <line
                x1="0.6"
                y1="0"
                x2="2.5"
                y2="0"
                stroke={isSelected ? '#E11D48' : markerSelectedColor}
                strokeWidth="0.35"
                strokeLinecap="round"
              />
              <polygon
                points="2.8,0 1.8,-0.5 1.8,0.5"
                fill={isSelected ? '#E11D48' : markerSelectedColor}
              />
            </g>

            <circle
              cx="0"
              cy="0"
              r={isSelected ? '1.0' : '0.8'}
              fill={isSelected ? '#E11D48' : markerColor}
              stroke="#FFFFFF"
              strokeWidth="0.25"
            />
            <circle cx="0" cy="0" r="0.3" fill="#FFFFFF" />

            <g filter="url(#clsCardShadowLight)">
              <rect
                x="-5"
                y="1.3"
                width="10"
                height="2.8"
                rx="0.5"
                fill="#FFFFFF"
                stroke={isSelected ? '#E11D48' : markerSelectedColor}
                strokeWidth="0.2"
              />
              <text x="0" y="2.35" fill="#0F172A" fontSize="0.65" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
                {ep.name}
              </text>
              <text x="0" y="3.45" fill={markerSelectedColor} fontSize="0.48" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
                {endpointLabel}
              </text>
            </g>
          </g>
        );
      })}

      {/* =========================================================================
          7. ROOM INFORMATION & ARCHITECTURAL DIMENSIONS
          ========================================================================= */}
      {showDimensions && (
        <>
          <g id="topDimensionScale" transform="translate(10, 3)" filter="url(#clsCardShadowLight)">
            <line x1="0" y1="0" x2="80" y2="0" stroke="#64748B" strokeWidth="0.25" strokeDasharray="1 0.5" />
            <line x1="0" y1="-1" x2="0" y2="1" stroke="#0284C7" strokeWidth="0.3" />
            <line x1="80" y1="-1" x2="80" y2="1" stroke="#0284C7" strokeWidth="0.3" />
            <rect x="30" y="-1.2" width="20" height="2.4" rx="0.3" fill="#FFFFFF" stroke="#0284C7" strokeWidth="0.2" />
            <text x="40" y="0.4" fill="#0369A1" fontSize="0.75" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              {(totalWidthM).toFixed(2)} m (Rộng)
            </text>
          </g>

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
