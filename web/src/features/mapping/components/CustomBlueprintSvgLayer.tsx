import React from 'react';
import {
  BlueprintDocumentV1,
  BlueprintDoor,
  BlueprintLabel,
  BlueprintPoint,
  BlueprintRoom,
  BlueprintSymbol,
  BlueprintSymbolKind,
  BlueprintWall,
} from '../../../services/mapBlueprintApi';
import {
  computePolygonAreaM2,
  metricDeltaToPct,
  polygonCentroid,
  SelectedObjectRef,
} from '../utils/blueprintGeometry';

interface CustomBlueprintSvgLayerProps {
  blueprint: BlueprintDocumentV1;
  mapWidth: number;
  mapHeight: number;
  resolution: number;
  showFurniture?: boolean;
  showRoomAreas?: boolean;
  interactive?: boolean;
  selectedRef?: SelectedObjectRef | null;
  onSelectObject?: (ref: SelectedObjectRef, event: React.MouseEvent | React.PointerEvent) => void;
  counterRotateLabelsDeg?: number;
}

const SYMBOL_SHORT_LABELS: Record<BlueprintSymbolKind, string> = {
  sofa: 'Sofa',
  bed: 'Giường',
  table: 'Bàn',
  desk: 'Bàn LV',
  kitchen: 'Bếp',
  wc: 'WC',
  sink: 'Lavabo',
  tv: 'TV',
  stairs: 'Cầu thang',
  charger: 'Sạc',
  elevator: 'Thang máy',
  plant: 'Cây',
};

function pointsToAttr(pts: BlueprintPoint[]): string {
  return pts.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
}

function renderSymbolVectors(sym: BlueprintSymbol, hw: number, hh: number): React.ReactNode {
  const stroke = sym.color || '#334155';
  const fillSoft = '#f8fafc';

  switch (sym.symbolType) {
    case 'sofa':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.16} fill={fillSoft} stroke={stroke} strokeWidth={0.22} />
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 0.55} rx={hw * 0.1} fill="#e2e8f0" stroke={stroke} strokeWidth={0.18} />
          <line x1={-hw * 0.33} y1={-hh * 0.45} x2={-hw * 0.33} y2={hh} stroke={stroke} strokeWidth={0.12} opacity={0.5} />
          <line x1={hw * 0.33} y1={-hh * 0.45} x2={hw * 0.33} y2={hh} stroke={stroke} strokeWidth={0.12} opacity={0.5} />
        </g>
      );
    case 'bed':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.1} fill={fillSoft} stroke={stroke} strokeWidth={0.22} />
          <rect x={-hw * 0.85} y={-hh * 0.85} width={hw * 0.72} height={hh * 0.45} rx={hw * 0.08} fill="#e2e8f0" stroke={stroke} strokeWidth={0.14} />
          <rect x={hw * 0.13} y={-hh * 0.85} width={hw * 0.72} height={hh * 0.45} rx={hw * 0.08} fill="#e2e8f0" stroke={stroke} strokeWidth={0.14} />
          <line x1={-hw} y1={-hh * 0.18} x2={hw} y2={-hh * 0.18} stroke={stroke} strokeWidth={0.16} />
        </g>
      );
    case 'table':
    case 'desk':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.12} fill="#fffbeb" stroke={stroke} strokeWidth={0.22} />
          <circle cx={0} cy={-hh * 1.18} r={Math.min(hw, hh) * 0.22} fill="#e2e8f0" stroke={stroke} strokeWidth={0.12} />
          <circle cx={0} cy={hh * 1.18} r={Math.min(hw, hh) * 0.22} fill="#e2e8f0" stroke={stroke} strokeWidth={0.12} />
        </g>
      );
    case 'kitchen':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={0.2} fill={fillSoft} stroke={stroke} strokeWidth={0.22} />
          <circle cx={-hw * 0.45} cy={-hh * 0.3} r={Math.min(hw, hh) * 0.28} fill="none" stroke={stroke} strokeWidth={0.16} />
          <circle cx={-hw * 0.45} cy={hh * 0.35} r={Math.min(hw, hh) * 0.22} fill="none" stroke={stroke} strokeWidth={0.16} />
          <rect x={hw * 0.1} y={-hh * 0.65} width={hw * 0.72} height={hh * 1.3} rx={0.12} fill="#e2e8f0" stroke={stroke} strokeWidth={0.14} />
        </g>
      );
    case 'wc':
      return (
        <g>
          <rect x={-hw * 0.7} y={-hh} width={hw * 1.4} height={hh * 0.45} rx={0.12} fill="#e2e8f0" stroke={stroke} strokeWidth={0.18} />
          <ellipse cx={0} cy={hh * 0.2} rx={hw * 0.68} ry={hh * 0.75} fill={fillSoft} stroke={stroke} strokeWidth={0.2} />
        </g>
      );
    case 'sink':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={0.2} fill={fillSoft} stroke={stroke} strokeWidth={0.2} />
          <ellipse cx={0} cy={0} rx={hw * 0.65} ry={hh * 0.6} fill="#e0f2fe" stroke={stroke} strokeWidth={0.14} />
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.12} fill={stroke} />
        </g>
      );
    case 'stairs':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} fill={fillSoft} stroke={stroke} strokeWidth={0.2} />
          {[-0.6, -0.2, 0.2, 0.6].map((f) => (
            <line key={f} x1={-hw} y1={hh * f} x2={hw} y2={hh * f} stroke={stroke} strokeWidth={0.16} />
          ))}
          <line x1={0} y1={hh * 0.8} x2={0} y2={-hh * 0.75} stroke="#0284c7" strokeWidth={0.18} />
        </g>
      );
    case 'charger':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={0.3} fill="#ecfdf5" stroke="#059669" strokeWidth={0.24} />
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.48} fill="#10b981" opacity={0.25} />
        </g>
      );
    case 'plant':
      return (
        <g>
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.92} fill="#dcfce7" stroke="#16a34a" strokeWidth={0.2} />
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.42} fill="#22c55e" opacity={0.45} />
        </g>
      );
    default:
      return (
        <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={0.2} fill={fillSoft} stroke={stroke} strokeWidth={0.22} />
      );
  }
}

export const CustomBlueprintSvgLayer: React.FC<CustomBlueprintSvgLayerProps> = ({
  blueprint,
  mapWidth,
  mapHeight,
  resolution,
  showFurniture = true,
  showRoomAreas = true,
  interactive = false,
  selectedRef = null,
  onSelectObject,
  counterRotateLabelsDeg = 0,
}) => {
  const safeW = Math.max(1, mapWidth || 100);
  const safeH = Math.max(1, mapHeight || 100);
  const safeRes = Math.max(0.001, resolution || 0.05);
  const aspectScaleY = safeW / safeH;

  const isSelected = (type: SelectedObjectRef['type'], id: string) =>
    selectedRef?.type === type && selectedRef.id === id;

  const selectProps = (type: SelectedObjectRef['type'], id: string) =>
    interactive && onSelectObject
      ? {
          className: 'cursor-pointer',
          onMouseDown: (e: React.MouseEvent) => {
            e.stopPropagation();
            onSelectObject({ type, id }, e);
          },
        }
      : undefined;

  return (
    <g data-testid="custom-blueprint-layer">
      {/* 1. Rooms & Corridors */}
      {blueprint.rooms
        .filter((r: BlueprintRoom) => r.visible !== false && r.points.length >= 3)
        .map((room: BlueprintRoom) => {
          const selected = isSelected('room', room.id);
          const center = polygonCentroid(room.points);
          const areaM2 = computePolygonAreaM2(room.points, safeW, safeH, safeRes);
          const showArea = showRoomAreas && room.showArea !== false && blueprint.editorPrefs.showRoomAreas !== false;
          const labelRot = -counterRotateLabelsDeg + (room.labelRotationDeg || 0);

          return (
            <g key={room.id} {...selectProps('room', room.id)}>
              <polygon
                points={pointsToAttr(room.points)}
                fill={room.fillColor || '#dbeafe'}
                fillOpacity={room.opacity ?? 0.78}
                stroke={selected ? '#0284c7' : room.strokeColor || '#1e293b'}
                strokeWidth={selected ? Math.max(0.55, (room.strokeWidth || 0.45) * 1.45) : room.strokeWidth || 0.45}
                strokeLinejoin="round"
              />
              {selected && (
                <polygon
                  points={pointsToAttr(room.points)}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={0.25}
                  strokeDasharray="1.2 0.8"
                  className="pointer-events-none"
                />
              )}
              <g
                transform={`translate(${center.x}, ${center.y}) scale(1, ${aspectScaleY}) rotate(${labelRot})`}
                className="pointer-events-none select-none"
              >
                <text
                  x="0"
                  y={showArea ? '-0.45' : '0.45'}
                  fill="#0f172a"
                  fontSize="1.65"
                  fontWeight="700"
                  textAnchor="middle"
                  fontFamily="sans-serif"
                >
                  {room.name}
                </text>
                {showArea && (
                  <text
                    x="0"
                    y="1.25"
                    fill="#475569"
                    fontSize="1.15"
                    fontWeight="600"
                    textAnchor="middle"
                    fontFamily="sans-serif"
                  >
                    {areaM2.toFixed(1)} m²
                  </text>
                )}
              </g>
            </g>
          );
        })}

      {/* 2. Architectural Walls */}
      {blueprint.walls
        .filter((w: BlueprintWall) => w.visible !== false)
        .map((wall: BlueprintWall) => {
          const selected = isSelected('wall', wall.id);
          return (
            <g key={wall.id} {...selectProps('wall', wall.id)}>
              {/* Wider invisible hit target */}
              {interactive && (
                <line
                  x1={wall.x1}
                  y1={wall.y1}
                  x2={wall.x2}
                  y2={wall.y2}
                  stroke="transparent"
                  strokeWidth={Math.max(2.2, (wall.thickness || 0.7) + 1.4)}
                  strokeLinecap="round"
                />
              )}
              <line
                x1={wall.x1}
                y1={wall.y1}
                x2={wall.x2}
                y2={wall.y2}
                stroke={selected ? '#0284c7' : wall.color || '#0f172a'}
                strokeWidth={wall.thickness || 0.7}
                strokeLinecap="round"
                strokeDasharray={wall.dashed ? '1.6 1.0' : undefined}
              />
            </g>
          );
        })}

      {/* 3. Doors + Quarter-circle Architectural Swing Arcs */}
      {blueprint.doors
        .filter((d: BlueprintDoor) => d.visible !== false)
        .map((door: BlueprintDoor) => {
          const selected = isSelected('door', door.id);
          const lengthM = (door.lengthPct / 100) * safeW * safeRes;
          const rad = ((door.angleDeg || 0) * Math.PI) / 180;
          const dir = door.swingDir === -1 ? -1 : 1;

          // Hinge to closed tip vector along door angle
          const tipDelta = metricDeltaToPct(
            Math.cos(rad) * lengthM,
            Math.sin(rad) * lengthM,
            safeW,
            safeH,
            safeRes
          );
          const closedX = door.x + tipDelta.x;
          const closedY = door.y + tipDelta.y;

          // Open leaf vector perpendicular to wall
          const openAngle = rad + dir * (Math.PI / 2);
          const openDelta = metricDeltaToPct(
            Math.cos(openAngle) * lengthM,
            Math.sin(openAngle) * lengthM,
            safeW,
            safeH,
            safeRes
          );
          const openX = door.x + openDelta.x;
          const openY = door.y + openDelta.y;

          const rx = door.lengthPct;
          const ry = door.lengthPct * (safeW / safeH);
          const sweepFlag = dir > 0 ? 1 : 0;
          const stroke = selected ? '#0284c7' : door.color || '#d97706';

          return (
            <g key={door.id} {...selectProps('door', door.id)}>
              {interactive && (
                <circle cx={door.x} cy={door.y} r={Math.max(1.8, door.lengthPct * 0.75)} fill="transparent" />
              )}
              {/* Threshold break line */}
              <line
                x1={door.x}
                y1={door.y}
                x2={closedX}
                y2={closedY}
                stroke="#ffffff"
                strokeWidth={0.85}
                strokeLinecap="butt"
              />
              {/* Swung door leaf */}
              <line
                x1={door.x}
                y1={door.y}
                x2={openX}
                y2={openY}
                stroke={stroke}
                strokeWidth={selected ? 0.55 : 0.4}
                strokeLinecap="round"
              />
              {/* Quarter-circle swing arc */}
              <path
                d={`M ${closedX.toFixed(3)} ${closedY.toFixed(3)} A ${rx.toFixed(3)} ${ry.toFixed(3)} 0 0 ${sweepFlag} ${openX.toFixed(3)} ${openY.toFixed(3)}`}
                fill="none"
                stroke={stroke}
                strokeWidth={0.28}
                strokeDasharray="0.9 0.65"
              />
              <circle cx={door.x} cy={door.y} r={0.32} fill={stroke} />
            </g>
          );
        })}

      {/* 4. CAD Furniture / Symbol Stamps */}
      {showFurniture &&
        blueprint.symbols
          .filter((s: BlueprintSymbol) => s.visible !== false)
          .map((sym: BlueprintSymbol) => {
            const selected = isSelected('symbol', sym.id);
            const hw = Math.max(0.8, (sym.widthPct || 4) / 2);
            const hh = Math.max(0.8, (sym.heightPct || 3) / 2);
            return (
              <g
                key={sym.id}
                transform={`translate(${sym.x}, ${sym.y}) scale(1, ${aspectScaleY}) rotate(${sym.rotationDeg || 0})`}
                {...selectProps('symbol', sym.id)}
              >
                {renderSymbolVectors(sym, hw, hh)}
                {selected && (
                  <rect
                    x={-hw - 0.35}
                    y={-hh - 0.35}
                    width={(hw + 0.35) * 2}
                    height={(hh + 0.35) * 2}
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth={0.22}
                    strokeDasharray="0.8 0.5"
                  />
                )}
                <text
                  x="0"
                  y={hh + 1.05}
                  fill="#475569"
                  fontSize="0.85"
                  fontWeight="600"
                  textAnchor="middle"
                  fontFamily="sans-serif"
                  transform={`rotate(${-counterRotateLabelsDeg - (sym.rotationDeg || 0)})`}
                  className="pointer-events-none select-none"
                >
                  {sym.name || SYMBOL_SHORT_LABELS[sym.symbolType]}
                </text>
              </g>
            );
          })}

      {/* 5. Standalone Text Labels */}
      {blueprint.labels
        .filter((l: BlueprintLabel) => l.visible !== false)
        .map((lbl: BlueprintLabel) => {
          const selected = isSelected('label', lbl.id);
          const rot = -counterRotateLabelsDeg + (lbl.rotationDeg || 0);
          return (
            <g
              key={lbl.id}
              transform={`translate(${lbl.x}, ${lbl.y}) scale(1, ${aspectScaleY}) rotate(${rot})`}
              {...selectProps('label', lbl.id)}
            >
              {(lbl.backgroundColor || selected) && (
                <rect
                  x={-Math.max(4.5, lbl.text.length * 0.55)}
                  y={-1.45}
                  width={Math.max(9, lbl.text.length * 1.1)}
                  height={lbl.subtext ? 3.5 : 2.3}
                  rx={0.5}
                  fill={lbl.backgroundColor || '#ffffff'}
                  fillOpacity={0.92}
                  stroke={selected ? '#0284c7' : '#cbd5e1'}
                  strokeWidth={selected ? 0.25 : 0.14}
                />
              )}
              <text
                x="0"
                y="0.2"
                fill={lbl.color || '#0f172a'}
                fontSize={lbl.fontSize || 1.45}
                fontWeight="700"
                textAnchor="middle"
                fontFamily="sans-serif"
              >
                {lbl.text}
              </text>
              {lbl.subtext && (
                <text
                  x="0"
                  y="1.5"
                  fill="#64748b"
                  fontSize={(lbl.fontSize || 1.45) * 0.72}
                  fontWeight="500"
                  textAnchor="middle"
                  fontFamily="sans-serif"
                >
                  {lbl.subtext}
                </text>
              )}
            </g>
          );
        })}
    </g>
  );
};
