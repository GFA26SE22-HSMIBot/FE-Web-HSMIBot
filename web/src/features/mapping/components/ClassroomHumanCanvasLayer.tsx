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

  // New SLAM map (73x103) is portrait at 0deg; rotate 2D blueprint 90deg inside viewBox 0..100 so it aligns 1:1 with the SLAM raster
  const isPortraitMap = mapWidth <= mapHeight;
  const blueprintTransform = isPortraitMap ? 'translate(100, 0) rotate(90)' : undefined;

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

  const floorFill = isOverlayMode ? 'rgba(255, 255, 255, 0.18)' : '#FFFFFF';
  const roomSubtleFill = isOverlayMode ? 'rgba(248, 250, 252, 0.15)' : '#F8FAFC';
  const furnitureFill = isOverlayMode ? 'rgba(255, 255, 255, 0.62)' : '#FFFFFF';
  const furnitureSubFill = isOverlayMode ? 'rgba(248, 250, 252, 0.55)' : '#F8FAFC';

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
        <g id="humanArchitecturalBlueprint" transform={blueprintTransform}>
          {/* =========================================================================
              1. BASE BLUEPRINT CANVAS & WALKABLE FLOOR (SYNCED TO NEW SLAM MAP 73x103)
              ========================================================================= */}
          {!isOverlayMode && (
            <rect x="0" y="0" width="100" height="100" fill="#F1F5F9" rx="2" />
          )}

          {/* Sân Vườn (Left Wing: x 2.5..16.2, y 10.5..95.5) */}
          <rect x="2.5" y="10.5" width="13.7" height="85.0" fill={roomSubtleFill} />
          <rect x="2.5" y="10.5" width="13.7" height="85.0" fill="url(#clsPatioGrid)" />

          {/* Main Interior Body synced with Bedroom 1, Bedroom 2, WC, Living Room & Kitchen */}
          <polygon
            points="16.2,6.5 49.0,6.5 49.0,3.2 82.8,3.2 82.8,1.5 97.5,1.5 97.5,92.0 64.5,92.0 64.5,94.0 16.2,94.0"
            fill={floorFill}
          />
          {!isOverlayMode && (
            <polygon
              points="16.2,6.5 49.0,6.5 49.0,3.2 82.8,3.2 82.8,1.5 97.5,1.5 97.5,92.0 64.5,92.0 64.5,94.0 16.2,94.0"
              fill="url(#clsFloorGridLight)"
            />
          )}

          {/* WC Subtle Floor Tint (Top-Right: x 82.8..97.5, y 1.5..30.2) */}
          <rect
            x="82.8"
            y="1.5"
            width="14.7"
            height="28.7"
            fill={isOverlayMode ? 'rgba(224, 242, 254, 0.25)' : '#F0F9FF'}
          />

          {/* =========================================================================
              2. 2D CAD FURNITURE & RESTROOM SYMBOLS (SYNCED TO REAL LIDAR OBSTACLES)
              ========================================================================= */}
          {showFurniture && (
            <g id="architecturalFurniture2D">
              {/* --- PHÒNG NGỦ 1: GIƯỜNG 1 (x 16.8..27.2, y 7.2..17.8) --- */}
              <g id="bed1Cad">
                <rect x="16.8" y="7.2" width="10.4" height="10.6" rx="0.6" fill={furnitureFill} stroke="#1E293B" strokeWidth="0.38" />
                {/* Headboard against left wall */}
                <rect x="16.8" y="7.2" width="1.1" height="10.6" fill="#334155" />
                {/* Pillow on the left */}
                <rect x="18.4" y="8.6" width="2.4" height="7.8" rx="0.45" fill={furnitureSubFill} stroke="#334155" strokeWidth="0.28" />
                {/* Vertical blanket fold line */}
                <line x1="21.8" y1="7.2" x2="21.8" y2="17.8" stroke="#334155" strokeWidth="0.28" />
              </g>

              {/* --- PHÒNG NGỦ 2: GIƯỜNG 2 (x 49.6..63.0, y 3.9..14.0) --- */}
              <g id="bed2Cad">
                <rect x="49.6" y="3.9" width="13.4" height="10.1" rx="0.6" fill={furnitureFill} stroke="#1E293B" strokeWidth="0.38" />
                {/* Headboard against left partition wall */}
                <rect x="49.6" y="3.9" width="1.2" height="10.1" fill="#334155" />
                {/* Pillow on the left */}
                <rect x="51.4" y="5.3" width="2.8" height="7.3" rx="0.45" fill={furnitureSubFill} stroke="#334155" strokeWidth="0.28" />
                {/* Vertical blanket fold line */}
                <line x1="55.2" y1="3.9" x2="55.2" y2="14.0" stroke="#334155" strokeWidth="0.28" />
              </g>

              {/* --- NHÀ VỆ SINH (WC: x 82.8..97.5, y 1.5..30.2) --- */}
              <g id="wcCadSymbol" transform="translate(86.8, 10.5)">
                {/* Male symbol */}
                <circle cx="1.4" cy="1.2" r="0.95" fill="#1E293B" />
                <path d="M 0.3 2.6 L 2.5 2.6 L 2.3 6.2 L 1.8 6.2 L 1.8 9.8 L 1.0 9.8 L 1.0 6.2 L 0.5 6.2 Z" fill="#1E293B" />
                {/* Divider line */}
                <line x1="3.3" y1="0.2" x2="3.3" y2="10.2" stroke="#64748B" strokeWidth="0.25" />
                {/* Female symbol */}
                <circle cx="5.2" cy="1.2" r="0.95" fill="#1E293B" />
                <path d="M 4.1 2.6 L 6.3 2.6 L 6.9 6.8 L 5.7 6.8 L 5.7 9.8 L 4.7 9.8 L 4.7 6.8 L 3.5 6.8 Z" fill="#1E293B" />
              </g>

              {/* --- PHÒNG KHÁCH: BÀN TRUNG TÂM (x 32.8..47.5, y 54.5..65.0) & SOFA DÀI (x 31.8..52.2, y 83.2..93.2) --- */}
              <g id="livingTableCad">
                <rect x="32.8" y="54.5" width="14.7" height="10.5" rx="1.2" fill={furnitureFill} stroke="#1E293B" strokeWidth="0.42" />
                <rect x="34.0" y="55.5" width="12.3" height="8.5" rx="0.7" fill={furnitureSubFill} stroke="#475569" strokeWidth="0.25" />
              </g>

              <g id="sofaLongCad">
                <rect x="31.8" y="83.2" width="20.4" height="10.0" rx="1.2" fill={furnitureFill} stroke="#1E293B" strokeWidth="0.38" />
                <rect x="31.8" y="91.0" width="20.4" height="2.2" rx="0.5" fill="#E2E8F0" stroke="#1E293B" strokeWidth="0.32" />
                <rect x="31.8" y="83.7" width="2.0" height="7.3" rx="0.4" fill="#F1F5F9" stroke="#1E293B" strokeWidth="0.28" />
                <rect x="50.2" y="83.7" width="2.0" height="7.3" rx="0.4" fill="#F1F5F9" stroke="#1E293B" strokeWidth="0.28" />
                <line x1="39.2" y1="83.2" x2="39.2" y2="91.0" stroke="#475569" strokeWidth="0.25" />
                <line x1="44.8" y1="83.2" x2="44.8" y2="91.0" stroke="#475569" strokeWidth="0.25" />
              </g>

              {/* --- KHU BẾP: TỦ BẾP CHỮ L (x 80.5..96.8, y 49.5..91.3) --- */}
              <g id="kitchenLCounterCad">
                <polygon
                  points="80.5,79.5 92.5,79.5 92.5,49.5 96.8,49.5 96.8,91.3 80.5,91.3"
                  fill={furnitureFill}
                  stroke="#1E293B"
                  strokeWidth="0.38"
                />
                {/* Sink basin on vertical counter */}
                <rect x="93.1" y="56.5" width="3.1" height="10.5" rx="0.5" fill={furnitureSubFill} stroke="#334155" strokeWidth="0.28" />
                <circle cx="94.65" cy="61.75" r="0.55" fill="none" stroke="#334155" strokeWidth="0.25" />
                {/* Stovetop burners on bottom counter */}
                <rect x="82.2" y="82.0" width="9.5" height="6.8" rx="0.5" fill={furnitureSubFill} stroke="#334155" strokeWidth="0.28" />
                <circle cx="84.8" cy="85.4" r="1.4" fill="none" stroke="#1E293B" strokeWidth="0.28" />
                <circle cx="89.1" cy="85.4" r="1.4" fill="none" stroke="#1E293B" strokeWidth="0.28" />
              </g>
            </g>
          )}

          {/* =========================================================================
              3. ARCHITECTURAL DOOR SWING ARCS (CAD QUARTER-CIRCLE ARCS)
              ========================================================================= */}
          <g id="architecturalDoorArcs" stroke="#475569" strokeWidth="0.28" fill="none">
            {/* Entrance doorway from Sân (Yard) into Central Corridor (x = 16.2, y: 39.0..58.2) */}
            <line x1="16.2" y1="39.0" x2="24.2" y2="39.0" stroke="#1E293B" strokeWidth="0.35" />
            <path d="M 24.2 39.0 A 8.0 8.0 0 0 1 16.2 47.0" strokeDasharray="0.9 0.5" />
            <polygon points="12.9,48.6 15.9,46.4 15.9,50.8" fill="#FFFFFF" stroke="#1E293B" strokeWidth="0.3" />

            {/* Bedroom 1 Doorway (x: 35.0..49.0, y = 37.0) */}
            <line x1="49.0" y1="37.0" x2="49.0" y2="29.0" stroke="#1E293B" strokeWidth="0.35" />
            <path d="M 41.0 37.0 A 8.0 8.0 0 0 1 49.0 29.0" strokeDasharray="0.9 0.5" />

            {/* Bedroom 2 Doorway (x: 70.5..82.8, y = 32.8) */}
            <line x1="82.8" y1="32.8" x2="82.8" y2="24.8" stroke="#1E293B" strokeWidth="0.35" />
            <path d="M 74.8 32.8 A 8.0 8.0 0 0 1 82.8 24.8" strokeDasharray="0.9 0.5" />

            {/* WC Doorway (x: 90.8..97.5, y = 30.2) */}
            <line x1="90.8" y1="30.2" x2="90.8" y2="23.5" stroke="#1E293B" strokeWidth="0.35" />
            <path d="M 97.5 30.2 A 6.7 6.7 0 0 0 90.8 23.5" strokeDasharray="0.9 0.5" />
          </g>

          {/* =========================================================================
              4. STRAIGHT ORTHOGONAL ARCHITECTURAL WALLS (CRISP 90-DEGREE CORNERS)
              ========================================================================= */}
          <g
            id="architecturalStraightWalls"
            stroke={isOverlayMode ? '#0284C7' : '#0F172A'}
            strokeWidth={isOverlayMode ? '0.65' : '0.85'}
            strokeLinecap="square"
            strokeLinejoin="miter"
            fill="none"
          >
            {/* Outer Yard Perimeter (Sân: x 2.5..16.2, y 10.5..95.5) */}
            <polyline points="16.2,10.5 2.5,10.5 2.5,95.5 16.2,95.5" />

            {/* Wall between Sân and Interior at x = 16.2 (with open doorway y: 39.0..58.2) */}
            <line x1="16.2" y1="6.5" x2="16.2" y2="39.0" />
            <line x1="16.2" y1="58.2" x2="16.2" y2="95.5" />

            {/* Top Outer Wall across Bedroom 1, Bedroom 2, and WC */}
            <polyline points="16.2,6.5 49.0,6.5 49.0,3.2 82.8,3.2 82.8,1.5 97.5,1.5" />

            {/* Right & Bottom Outer Walls */}
            <polyline points="97.5,1.5 97.5,92.0 64.5,92.0 64.5,94.0 16.2,94.0" />

            {/* Interior Partition: Between Bedroom 1 & Bedroom 2 (x = 49.0, y: 3.2..37.0) */}
            <line x1="49.0" y1="3.2" x2="49.0" y2="37.0" />

            {/* Interior Partition: Bedroom 1 Bottom Wall (y = 37.0, x: 16.2..35.0; Door at 35.0..49.0) */}
            <line x1="16.2" y1="37.0" x2="35.0" y2="37.0" />

            {/* Interior Partition: Between Bedroom 2 & WC (x = 82.8, y: 1.5..32.8) */}
            <line x1="82.8" y1="1.5" x2="82.8" y2="32.8" />

            {/* Interior Partition: Bedroom 2 Bottom Wall (y = 32.8, x: 49.0..70.5; Door at 70.5..82.8) */}
            <line x1="49.0" y1="32.8" x2="70.5" y2="32.8" />

            {/* Interior Partition: WC Bottom Wall (y = 30.2, x: 82.8..90.8; Door at 90.8..97.5) */}
            <line x1="82.8" y1="30.2" x2="90.8" y2="30.2" />

            {/* Interior Partition: Between Living Room & Kitchen (x = 64.5, y: 62.0..94.0) */}
            <line x1="64.5" y1="62.0" x2="64.5" y2="94.0" />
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
        <g transform={blueprintTransform}>
          <g id="topDimensionScale" transform="translate(2.5, 98.0)" filter="url(#clsCardShadowLight)">
            <line x1="0" y1="0" x2="95" y2="0" stroke="#64748B" strokeWidth="0.25" strokeDasharray="1 0.5" />
            <line x1="0" y1="-1" x2="0" y2="1" stroke="#0284C7" strokeWidth="0.3" />
            <line x1="95" y1="-1" x2="95" y2="1" stroke="#0284C7" strokeWidth="0.3" />
            <rect x="37.5" y="-1.2" width="20" height="2.4" rx="0.3" fill="#FFFFFF" stroke="#0284C7" strokeWidth="0.2" />
            <text x="47.5" y="0.4" fill="#0369A1" fontSize="0.75" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              {(isPortraitMap ? totalHeightM : totalWidthM).toFixed(2)} m (Dài)
            </text>
          </g>

          <g id="leftDimensionScale" transform="translate(1.0, 6.5)" filter="url(#clsCardShadowLight)">
            <line x1="0" y1="0" x2="0" y2="89" stroke="#64748B" strokeWidth="0.25" strokeDasharray="1 0.5" />
            <line x1="-1" y1="0" x2="1" y2="0" stroke="#0284C7" strokeWidth="0.3" />
            <line x1="-1" y1="89" x2="1" y2="89" stroke="#0284C7" strokeWidth="0.3" />
            <g transform="translate(0, 44.5) rotate(-90)">
              <rect x="-10" y="-1.2" width="20" height="2.4" rx="0.3" fill="#FFFFFF" stroke="#0284C7" strokeWidth="0.2" />
              <text x="0" y="0.4" fill="#0369A1" fontSize="0.75" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
                {(isPortraitMap ? totalWidthM : totalHeightM).toFixed(2)} m (Rộng)
              </text>
            </g>
          </g>
        </g>
      )}
    </svg>
  );
};
