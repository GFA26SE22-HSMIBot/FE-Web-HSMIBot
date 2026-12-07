import React from 'react';
import { Language } from '../../../types';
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
  isVI?: boolean;
}

export interface FurnitureCatalogItem {
  kind: BlueprintSymbolKind;
  label: string;
  labelEn: string;
  shortLabel: string;
  shortLabelEn: string;
  category: 'living' | 'bedroom' | 'kitchen' | 'bath' | 'utility';
  defaultW: number;
  defaultH: number;
  color: string;
}

export const FURNITURE_CATALOG: FurnitureCatalogItem[] = [
  { kind: 'sofa', label: 'Ghế Sofa', labelEn: 'Sofa', shortLabel: 'Sofa', shortLabelEn: 'Sofa', category: 'living', defaultW: 11, defaultH: 5.5, color: '#334155' },
  { kind: 'armchair', label: 'Ghế đơn / Bành', labelEn: 'Armchair', shortLabel: 'Ghế đơn', shortLabelEn: 'Armchair', category: 'living', defaultW: 5, defaultH: 5, color: '#475569' },
  { kind: 'coffee_table', label: 'Bàn trà', labelEn: 'Coffee Table', shortLabel: 'Bàn trà', shortLabelEn: 'Coffee Table', category: 'living', defaultW: 7, defaultH: 4.5, color: '#78350f' },
  { kind: 'tv', label: 'Kệ Tivi', labelEn: 'TV Stand', shortLabel: 'Kệ TV', shortLabelEn: 'TV Stand', category: 'living', defaultW: 10, defaultH: 2.8, color: '#1e293b' },
  { kind: 'table', label: 'Bộ bàn ghế ăn', labelEn: 'Dining Table Set', shortLabel: 'Bàn ăn', shortLabelEn: 'Dining Table', category: 'kitchen', defaultW: 10, defaultH: 7, color: '#78350f' },
  { kind: 'chair', label: 'Ghế ngồi', labelEn: 'Chair', shortLabel: 'Ghế', shortLabelEn: 'Chair', category: 'living', defaultW: 3.5, defaultH: 3.5, color: '#475569' },
  { kind: 'desk', label: 'Bàn làm việc', labelEn: 'Office Desk', shortLabel: 'Bàn LV', shortLabelEn: 'Desk', category: 'living', defaultW: 9, defaultH: 4.8, color: '#334155' },
  { kind: 'meeting_table', label: 'Bàn họp', labelEn: 'Conference Table', shortLabel: 'Bàn họp', shortLabelEn: 'Meeting Table', category: 'living', defaultW: 14, defaultH: 7.5, color: '#1e3a8a' },
  { kind: 'reception', label: 'Quầy lễ tân', labelEn: 'Reception Counter', shortLabel: 'Lễ tân', shortLabelEn: 'Reception', category: 'living', defaultW: 12, defaultH: 4.5, color: '#0369a1' },
  { kind: 'bed', label: 'Giường đôi', labelEn: 'Double Bed', shortLabel: 'Giường đôi', shortLabelEn: 'Double Bed', category: 'bedroom', defaultW: 11, defaultH: 13, color: '#334155' },
  { kind: 'single_bed', label: 'Giường đơn', labelEn: 'Single Bed', shortLabel: 'Giường đơn', shortLabelEn: 'Single Bed', category: 'bedroom', defaultW: 7, defaultH: 12, color: '#475569' },
  { kind: 'wardrobe', label: 'Tủ quần áo', labelEn: 'Wardrobe', shortLabel: 'Tủ áo', shortLabelEn: 'Wardrobe', category: 'bedroom', defaultW: 10, defaultH: 4, color: '#78350f' },
  { kind: 'cabinet', label: 'Tủ hồ sơ / Kệ', labelEn: 'Storage Cabinet / Shelf', shortLabel: 'Tủ kệ', shortLabelEn: 'Cabinet', category: 'bedroom', defaultW: 8, defaultH: 3.8, color: '#475569' },
  { kind: 'kitchen', label: 'Bếp & Chậu rửa', labelEn: 'Kitchen & Sink', shortLabel: 'Bếp', shortLabelEn: 'Kitchen', category: 'kitchen', defaultW: 12, defaultH: 4.8, color: '#334155' },
  { kind: 'fridge', label: 'Tủ lạnh', labelEn: 'Refrigerator', shortLabel: 'Tủ lạnh', shortLabelEn: 'Fridge', category: 'kitchen', defaultW: 5, defaultH: 5, color: '#0284c7' },
  { kind: 'washing_machine', label: 'Máy giặt', labelEn: 'Washing Machine', shortLabel: 'Máy giặt', shortLabelEn: 'Washer', category: 'bath', defaultW: 4.8, defaultH: 4.8, color: '#0284c7' },
  { kind: 'wc', label: 'Bồn cầu WC', labelEn: 'Toilet (WC)', shortLabel: 'WC', shortLabelEn: 'Toilet', category: 'bath', defaultW: 4, defaultH: 5.5, color: '#0f172a' },
  { kind: 'sink', label: 'Lavabo', labelEn: 'Washbasin / Sink', shortLabel: 'Lavabo', shortLabelEn: 'Washbasin', category: 'bath', defaultW: 4.5, defaultH: 3.8, color: '#0284c7' },
  { kind: 'bathtub', label: 'Bồn tắm', labelEn: 'Bathtub', shortLabel: 'Bồn tắm', shortLabelEn: 'Bathtub', category: 'bath', defaultW: 10, defaultH: 5.5, color: '#0284c7' },
  { kind: 'charger', label: 'Trạm sạc Robot', labelEn: 'Robot Charging Station', shortLabel: 'Trạm sạc', shortLabelEn: 'Charging Dock', category: 'utility', defaultW: 4.5, defaultH: 4.5, color: '#059669' },
  { kind: 'ac', label: 'Điều hòa', labelEn: 'Air Conditioner', shortLabel: 'Điều hòa', shortLabelEn: 'AC', category: 'utility', defaultW: 6.5, defaultH: 2.2, color: '#0284c7' },
  { kind: 'plant', label: 'Chậu cây xanh', labelEn: 'Indoor Plant', shortLabel: 'Cây xanh', shortLabelEn: 'Plant', category: 'utility', defaultW: 4, defaultH: 4, color: '#16a34a' },
  { kind: 'stairs', label: 'Cầu thang', labelEn: 'Staircase', shortLabel: 'Cầu thang', shortLabelEn: 'Stairs', category: 'utility', defaultW: 9, defaultH: 11, color: '#334155' },
  { kind: 'elevator', label: 'Thang máy', labelEn: 'Elevator', shortLabel: 'Thang máy', shortLabelEn: 'Elevator', category: 'utility', defaultW: 8, defaultH: 8, color: '#334155' },
  { kind: 'medical_bed', label: 'Giường y tế', labelEn: 'Hospital / Medical Bed', shortLabel: 'Giường YT', shortLabelEn: 'Medical Bed', category: 'bedroom', defaultW: 7.5, defaultH: 12.5, color: '#dc2626' },
];

export function getSymbolLabel(item: FurnitureCatalogItem, lang?: string): string {
  return lang === 'en' ? item.labelEn : item.label;
}

export function getSymbolShortLabel(item: FurnitureCatalogItem, lang?: string): string {
  return lang === 'en' ? item.shortLabelEn : item.shortLabel;
}

export const SYMBOL_SHORT_LABELS: Record<BlueprintSymbolKind, string> = FURNITURE_CATALOG.reduce(
  (acc, item) => {
    acc[item.kind] = item.shortLabel;
    return acc;
  },
  {} as Record<BlueprintSymbolKind, string>
);

function pointsToAttr(pts: BlueprintPoint[]): string {
  return pts.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
}

export function renderSymbolVectors(
  sym: Pick<BlueprintSymbol, 'symbolType' | 'color'>,
  hw: number,
  hh: number
): React.ReactNode {
  const stroke = sym.color || '#334155';
  const fillSoft = '#f8fafc';
  const sw = Math.max(0.14, Math.min(hw, hh) * 0.08);
  const swThin = sw * 0.7;

  switch (sym.symbolType) {
    case 'sofa':
      return (
        <g>
          {/* Backrest */}
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.14} fill="#e2e8f0" stroke={stroke} strokeWidth={sw} />
          {/* Left & Right armrests */}
          <rect x={-hw} y={-hh} width={hw * 0.28} height={hh * 2} rx={hw * 0.08} fill="#cbd5e1" stroke={stroke} strokeWidth={swThin} />
          <rect x={hw * 0.72} y={-hh} width={hw * 0.28} height={hh * 2} rx={hw * 0.08} fill="#cbd5e1" stroke={stroke} strokeWidth={swThin} />
          {/* Back cushion + seat cushions */}
          <rect x={-hw * 0.72} y={-hh} width={hw * 1.44} height={hh * 0.55} rx={hw * 0.06} fill="#cbd5e1" stroke={stroke} strokeWidth={swThin} />
          <rect x={-hw * 0.72} y={-hh * 0.45} width={hw * 0.72} height={hh * 1.38} rx={hw * 0.06} fill={fillSoft} stroke={stroke} strokeWidth={swThin} />
          <rect x={0} y={-hh * 0.45} width={hw * 0.72} height={hh * 1.38} rx={hw * 0.06} fill={fillSoft} stroke={stroke} strokeWidth={swThin} />
        </g>
      );
    case 'armchair':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.2} fill="#e2e8f0" stroke={stroke} strokeWidth={sw} />
          <rect x={-hw * 0.75} y={-hh * 0.55} width={hw * 1.5} height={hh * 1.35} rx={hw * 0.12} fill={fillSoft} stroke={stroke} strokeWidth={swThin} />
          <rect x={-hw * 0.75} y={-hh} width={hw * 1.5} height={hh * 0.45} rx={hw * 0.1} fill="#cbd5e1" stroke={stroke} strokeWidth={swThin} />
        </g>
      );
    case 'chair':
      return (
        <g>
          <rect x={-hw * 0.8} y={-hh * 0.65} width={hw * 1.6} height={hh * 1.45} rx={hw * 0.25} fill={fillSoft} stroke={stroke} strokeWidth={sw} />
          <rect x={-hw * 0.85} y={-hh * 0.9} width={hw * 1.7} height={hh * 0.4} rx={hw * 0.15} fill="#cbd5e1" stroke={stroke} strokeWidth={sw} />
        </g>
      );
    case 'coffee_table':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.28} fill="#fef3c7" stroke={stroke} strokeWidth={sw} />
          <rect x={-hw * 0.72} y={-hh * 0.65} width={hw * 1.44} height={hh * 1.3} rx={hw * 0.18} fill="none" stroke={stroke} strokeWidth={swThin} opacity={0.45} />
        </g>
      );
    case 'table':
      return (
        <g>
          <rect x={-hw * 0.82} y={-hh * 0.68} width={hw * 1.64} height={hh * 1.36} rx={hw * 0.12} fill="#fffbeb" stroke={stroke} strokeWidth={sw} />
          {/* Four chairs around table */}
          <rect x={-hw * 0.55} y={-hh} width={hw * 0.4} height={hh * 0.26} rx={0.08} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
          <rect x={hw * 0.15} y={-hh} width={hw * 0.4} height={hh * 0.26} rx={0.08} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
          <rect x={-hw * 0.55} y={hh * 0.74} width={hw * 0.4} height={hh * 0.26} rx={0.08} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
          <rect x={hw * 0.15} y={hh * 0.74} width={hw * 0.4} height={hh * 0.26} rx={0.08} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
          <rect x={-hw} y={-hh * 0.28} width={hw * 0.15} height={hh * 0.56} rx={0.06} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
          <rect x={hw * 0.85} y={-hh * 0.28} width={hw * 0.15} height={hh * 0.56} rx={0.06} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
        </g>
      );
    case 'desk':
      return (
        <g>
          <rect x={-hw} y={-hh * 0.75} width={hw * 2} height={hh * 1.3} rx={hw * 0.08} fill="#f1f5f9" stroke={stroke} strokeWidth={sw} />
          {/* Monitor */}
          <rect x={-hw * 0.45} y={-hh * 0.55} width={hw * 0.9} height={hh * 0.22} rx={0.06} fill="#334155" />
          {/* Office chair */}
          <circle cx={0} cy={hh * 0.78} r={Math.min(hw, hh) * 0.28} fill="#cbd5e1" stroke={stroke} strokeWidth={swThin} />
        </g>
      );
    case 'meeting_table':
      return (
        <g>
          <rect x={-hw * 0.86} y={-hh * 0.65} width={hw * 1.72} height={hh * 1.3} rx={Math.min(hw, hh) * 0.45} fill="#eff6ff" stroke={stroke} strokeWidth={sw} />
          {[-0.55, 0, 0.55].map((fx) => (
            <React.Fragment key={fx}>
              <circle cx={hw * fx} cy={-hh * 0.85} r={Math.min(hw, hh) * 0.16} fill="#cbd5e1" stroke={stroke} strokeWidth={swThin} />
              <circle cx={hw * fx} cy={hh * 0.85} r={Math.min(hw, hh) * 0.16} fill="#cbd5e1" stroke={stroke} strokeWidth={swThin} />
            </React.Fragment>
          ))}
        </g>
      );
    case 'reception':
      return (
        <g>
          <rect x={-hw} y={-hh * 0.7} width={hw * 2} height={hh * 1.15} rx={hw * 0.15} fill="#e0f2fe" stroke={stroke} strokeWidth={sw} />
          <line x1={-hw * 0.85} y1={hh * 0.05} x2={hw * 0.85} y2={hh * 0.05} stroke={stroke} strokeWidth={swThin} />
          <circle cx={0} cy={-hh * 0.92} r={Math.min(hw, hh) * 0.22} fill="#cbd5e1" stroke={stroke} strokeWidth={swThin} />
        </g>
      );
    case 'bed':
    case 'medical_bed': {
      const isMed = sym.symbolType === 'medical_bed';
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.1} fill={isMed ? '#fef2f2' : fillSoft} stroke={stroke} strokeWidth={sw} />
          {/* Headboard */}
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 0.16} fill={stroke} opacity={0.85} />
          {/* Pillows */}
          {isMed ? (
            <rect x={-hw * 0.65} y={-hh * 0.76} width={hw * 1.3} height={hh * 0.34} rx={hw * 0.08} fill="#fee2e2" stroke={stroke} strokeWidth={swThin} />
          ) : (
            <>
              <rect x={-hw * 0.82} y={-hh * 0.76} width={hw * 0.72} height={hh * 0.34} rx={hw * 0.08} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
              <rect x={hw * 0.1} y={-hh * 0.76} width={hw * 0.72} height={hh * 0.34} rx={hw * 0.08} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
            </>
          )}
          {/* Blanket fold line */}
          <line x1={-hw} y1={-hh * 0.15} x2={hw} y2={-hh * 0.15} stroke={stroke} strokeWidth={swThin} />
          {isMed && (
            <path d={`M ${-hw * 0.2} ${hh * 0.35} H ${hw * 0.2} M 0 ${hh * 0.22} V ${hh * 0.48}`} stroke="#dc2626" strokeWidth={sw} />
          )}
        </g>
      );
    }
    case 'single_bed':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.12} fill={fillSoft} stroke={stroke} strokeWidth={sw} />
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 0.15} fill={stroke} opacity={0.85} />
          <rect x={-hw * 0.68} y={-hh * 0.76} width={hw * 1.36} height={hh * 0.34} rx={hw * 0.1} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
          <line x1={-hw} y1={-hh * 0.15} x2={hw} y2={-hh * 0.15} stroke={stroke} strokeWidth={swThin} />
        </g>
      );
    case 'wardrobe':
    case 'cabinet':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={0.12} fill={sym.symbolType === 'wardrobe' ? '#fef3c7' : '#f1f5f9'} stroke={stroke} strokeWidth={sw} />
          <line x1={-hw} y1={hh} x2={hw} y2={-hh} stroke={stroke} strokeWidth={swThin} opacity={0.45} />
          <line x1={-hw} y1={-hh} x2={hw} y2={hh} stroke={stroke} strokeWidth={swThin} opacity={0.45} />
          <line x1={0} y1={-hh} x2={0} y2={hh} stroke={stroke} strokeWidth={swThin} />
        </g>
      );
    case 'tv':
      return (
        <g>
          <rect x={-hw} y={-hh * 0.65} width={hw * 2} height={hh * 1.5} rx={0.12} fill="#f1f5f9" stroke={stroke} strokeWidth={sw} />
          <rect x={-hw * 0.78} y={-hh * 0.95} width={hw * 1.56} height={hh * 0.45} rx={0.08} fill="#0f172a" />
        </g>
      );
    case 'kitchen':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={0.16} fill={fillSoft} stroke={stroke} strokeWidth={sw} />
          {/* 2 stove burners */}
          <circle cx={-hw * 0.52} cy={-hh * 0.32} r={Math.min(hw, hh) * 0.28} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
          <circle cx={-hw * 0.52} cy={hh * 0.36} r={Math.min(hw, hh) * 0.22} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
          <circle cx={-hw * 0.14} cy={0} r={Math.min(hw, hh) * 0.2} fill="#e2e8f0" stroke={stroke} strokeWidth={swThin} />
          {/* Sink basin */}
          <rect x={hw * 0.2} y={-hh * 0.68} width={hw * 0.66} height={hh * 1.36} rx={0.14} fill="#e0f2fe" stroke={stroke} strokeWidth={swThin} />
          <circle cx={hw * 0.53} cy={0} r={Math.min(hw, hh) * 0.12} fill={stroke} />
        </g>
      );
    case 'fridge':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.15} fill="#e0f2fe" stroke={stroke} strokeWidth={sw} />
          <line x1={-hw} y1={hh * 0.65} x2={hw} y2={hh * 0.65} stroke={stroke} strokeWidth={sw} />
          <line x1={-hw * 0.4} y1={-hh * 0.35} x2={hw * 0.4} y2={-hh * 0.35} stroke={stroke} strokeWidth={swThin} opacity={0.5} />
        </g>
      );
    case 'washing_machine':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.16} fill={fillSoft} stroke={stroke} strokeWidth={sw} />
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.58} fill="#e0f2fe" stroke={stroke} strokeWidth={swThin} />
          <rect x={-hw * 0.65} y={-hh * 0.85} width={hw * 0.45} height={hh * 0.2} rx={0.05} fill={stroke} opacity={0.6} />
        </g>
      );
    case 'wc':
      return (
        <g>
          <rect x={-hw * 0.72} y={-hh} width={hw * 1.44} height={hh * 0.48} rx={0.12} fill="#e2e8f0" stroke={stroke} strokeWidth={sw} />
          <ellipse cx={0} cy={hh * 0.22} rx={hw * 0.68} ry={hh * 0.74} fill={fillSoft} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={0} cy={hh * 0.25} rx={hw * 0.42} ry={hh * 0.46} fill="none" stroke={stroke} strokeWidth={swThin} />
        </g>
      );
    case 'sink':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={0.2} fill={fillSoft} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={0} cy={0} rx={hw * 0.68} ry={hh * 0.62} fill="#e0f2fe" stroke={stroke} strokeWidth={swThin} />
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.14} fill={stroke} />
        </g>
      );
    case 'bathtub':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.18} fill="#f0f9ff" stroke={stroke} strokeWidth={sw} />
          <rect x={-hw * 0.82} y={-hh * 0.72} width={hw * 1.64} height={hh * 1.44} rx={hw * 0.28} fill="#e0f2fe" stroke={stroke} strokeWidth={swThin} />
          <circle cx={-hw * 0.56} cy={0} r={Math.min(hw, hh) * 0.14} fill={stroke} />
        </g>
      );
    case 'ac':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={0.14} fill="#f0f9ff" stroke={stroke} strokeWidth={sw} />
          <line x1={-hw * 0.75} y1={0} x2={hw * 0.75} y2={0} stroke={stroke} strokeWidth={swThin} strokeDasharray="0.4 0.25" />
          <line x1={-hw * 0.65} y1={hh * 0.55} x2={hw * 0.65} y2={hh * 0.55} stroke={stroke} strokeWidth={swThin} />
        </g>
      );
    case 'stairs':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} fill={fillSoft} stroke={stroke} strokeWidth={sw} />
          {[-0.65, -0.32, 0, 0.32, 0.65].map((f) => (
            <line key={f} x1={-hw} y1={hh * f} x2={hw} y2={hh * f} stroke={stroke} strokeWidth={swThin} />
          ))}
          <line x1={0} y1={hh * 0.8} x2={0} y2={-hh * 0.72} stroke="#0284c7" strokeWidth={sw} />
          <polyline points={`${-hw * 0.22},${-hh * 0.45} 0,${-hh * 0.75} ${hw * 0.22},${-hh * 0.45}`} fill="none" stroke="#0284c7" strokeWidth={sw} />
        </g>
      );
    case 'elevator':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={0.12} fill="#f1f5f9" stroke={stroke} strokeWidth={sw} />
          <line x1={-hw} y1={-hh} x2={hw} y2={hh} stroke={stroke} strokeWidth={swThin} />
          <line x1={-hw} y1={hh} x2={hw} y2={-hh} stroke={stroke} strokeWidth={swThin} />
        </g>
      );
    case 'charger':
      return (
        <g>
          <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hw * 0.25} fill="#ecfdf5" stroke="#059669" strokeWidth={sw} />
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.62} fill="#10b981" opacity={0.22} />
          <polyline
            points={`${hw * 0.08},${-hh * 0.42} ${-hw * 0.22},${hh * 0.05} ${hw * 0.06},${hh * 0.05} ${-hw * 0.08},${hh * 0.42}`}
            fill="none"
            stroke="#047857"
            strokeWidth={sw * 1.1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    case 'plant':
      return (
        <g>
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.92} fill="#dcfce7" stroke="#16a34a" strokeWidth={sw} />
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const r = Math.min(hw, hh) * 0.55;
            return (
              <circle
                key={deg}
                cx={Math.cos(rad) * r}
                cy={Math.sin(rad) * r}
                r={Math.min(hw, hh) * 0.28}
                fill="#4ade80"
                opacity={0.45}
              />
            );
          })}
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.34} fill="#15803d" opacity={0.55} />
        </g>
      );
    default:
      return (
        <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={0.2} fill={fillSoft} stroke={stroke} strokeWidth={sw} />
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
  isVI = true,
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
                {sym.showLabel !== false && (
                  <text
                    x="0"
                    y={hh + 1.15}
                    fill="#475569"
                    fontSize="0.88"
                    fontWeight="600"
                    textAnchor="middle"
                    fontFamily="sans-serif"
                    transform={`rotate(${-counterRotateLabelsDeg - (sym.rotationDeg || 0)} 0 ${hh + 1.15})`}
                    className="pointer-events-none select-none"
                  >
                    {sym.name || SYMBOL_SHORT_LABELS[sym.symbolType] || (isVI ? 'Nội thất' : sym.symbolType)}
                  </text>
                )}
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
