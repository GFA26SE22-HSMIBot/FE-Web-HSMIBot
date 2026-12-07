import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileJson,
  Lock,
  MousePointer2,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { Language } from '../../../types';
import {
  BlueprintDocumentV1,
  BlueprintDoor,
  BlueprintLabel,
  BlueprintRoom,
  BlueprintSymbol,
  BlueprintSymbolKind,
  BlueprintWall,
} from '../../../services/mapBlueprintApi';
import { MapGeometry } from '../mapGeometry';
import {
  computePolygonAreaM2,
  computeSegmentLengthM,
  getRoomRectMetrics,
  resizeRoomRectangle,
  SelectedObjectRef,
  translateRoom,
} from '../utils/blueprintGeometry';
import {
  FURNITURE_CATALOG,
  getSymbolLabel,
  getSymbolShortLabel,
} from './CustomBlueprintSvgLayer';

const ROOM_COLOR_SWATCHES = [
  { fill: '#dbeafe', stroke: '#1e3a8a', labelVi: 'Xanh dương', labelEn: 'Blue' },
  { fill: '#fce7f3', stroke: '#831843', labelVi: 'Hồng', labelEn: 'Pink' },
  { fill: '#fef3c7', stroke: '#78350f', labelVi: 'Vàng ấm', labelEn: 'Warm Yellow' },
  { fill: '#dcfce7', stroke: '#14532d', labelVi: 'Xanh lá', labelEn: 'Green' },
  { fill: '#ede9fe', stroke: '#4c1d95', labelVi: 'Tím', labelEn: 'Purple' },
  { fill: '#e0f2fe', stroke: '#0c4a6e', labelVi: 'Xanh ngọc', labelEn: 'Teal' },
  { fill: '#ffedd5', stroke: '#7c2d12', labelVi: 'Cam', labelEn: 'Orange' },
  { fill: '#f1f5f9', stroke: '#334155', labelVi: 'Xám sáng', labelEn: 'Light Gray' },
];

const SYMBOL_OPTIONS = FURNITURE_CATALOG;

interface Map2DEditorInspectorProps {
  lang?: Language;
  doc: BlueprintDocumentV1;
  geometry: MapGeometry;
  selected: SelectedObjectRef | null;
  onSelect: (ref: SelectedObjectRef | null) => void;
  onStartDrawRoom: () => void;
  onOpenTrimWalls?: () => void;
  trimmedSpurCount?: number;
  onResetTrimWalls?: () => void;
  onUpdateDoc: (updater: (prev: BlueprintDocumentV1) => BlueprintDocumentV1, recordHistory?: boolean) => void;
  onDeleteSelected: () => void;
  onExportPng: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onClearAll: () => void;
}

export const Map2DEditorInspector: React.FC<Map2DEditorInspectorProps> = ({
  lang = 'vi',
  doc,
  geometry,
  selected,
  onSelect,
  onStartDrawRoom,
  onOpenTrimWalls,
  trimmedSpurCount = 0,
  onResetTrimWalls,
  onUpdateDoc,
  onDeleteSelected,
  onExportPng,
  onExportJson,
  onImportJson,
  onClearAll,
}) => {
  const vi = lang === 'vi';
  const [optionsOpen, setOptionsOpen] = useState(false);

  const selectedRoom: BlueprintRoom | undefined =
    selected?.type === 'room' ? doc.rooms.find((r) => r.id === selected.id) : undefined;
  const selectedWall: BlueprintWall | undefined =
    selected?.type === 'wall' ? doc.walls.find((w) => w.id === selected.id) : undefined;
  const selectedDoor: BlueprintDoor | undefined =
    selected?.type === 'door' ? doc.doors.find((d) => d.id === selected.id) : undefined;
  const selectedLabel: BlueprintLabel | undefined =
    selected?.type === 'label' ? doc.labels.find((l) => l.id === selected.id) : undefined;
  const selectedSymbol: BlueprintSymbol | undefined =
    selected?.type === 'symbol' ? doc.symbols.find((s) => s.id === selected.id) : undefined;

  const totalObjects =
    doc.rooms.length + doc.walls.length + doc.doors.length + doc.labels.length + doc.symbols.length;

  const updateRoom = (id: string, patch: Partial<BlueprintRoom>) => {
    onUpdateDoc((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const updateWall = (id: string, patch: Partial<BlueprintWall>) => {
    onUpdateDoc((prev) => ({
      ...prev,
      walls: prev.walls.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
  };

  const updateDoor = (id: string, patch: Partial<BlueprintDoor>) => {
    onUpdateDoc((prev) => ({
      ...prev,
      doors: prev.doors.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    }));
  };

  const updateLabel = (id: string, patch: Partial<BlueprintLabel>) => {
    onUpdateDoc((prev) => ({
      ...prev,
      labels: prev.labels.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const updateSymbol = (id: string, patch: Partial<BlueprintSymbol>) => {
    onUpdateDoc((prev) => ({
      ...prev,
      symbols: prev.symbols.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const allItems: {
    ref: SelectedObjectRef;
    name: string;
    typeLabel: string;
    color: string;
    visible: boolean;
  }[] = [
    ...doc.rooms.map((r) => ({
      ref: { type: 'room' as const, id: r.id },
      name: r.name,
      typeLabel: r.kind === 'corridor' ? (vi ? 'Hành lang' : 'Corridor') : (vi ? 'Phòng' : 'Room'),
      color: r.fillColor || '#dbeafe',
      visible: r.visible !== false,
    })),
    ...doc.walls.map((w) => ({
      ref: { type: 'wall' as const, id: w.id },
      name: w.name,
      typeLabel: vi ? 'Tường' : 'Wall',
      color: w.color || '#0f172a',
      visible: w.visible !== false,
    })),
    ...doc.doors.map((d) => ({
      ref: { type: 'door' as const, id: d.id },
      name: d.name,
      typeLabel: vi ? 'Cửa' : 'Door',
      color: d.color || '#d97706',
      visible: d.visible !== false,
    })),
    ...doc.symbols.map((s) => ({
      ref: { type: 'symbol' as const, id: s.id },
      name: s.name,
      typeLabel: vi ? 'Nội thất' : 'Furniture',
      color: s.color || '#334155',
      visible: s.visible !== false,
    })),
    ...doc.labels.map((l) => ({
      ref: { type: 'label' as const, id: l.id },
      name: l.text,
      typeLabel: vi ? 'Nhãn' : 'Label',
      color: l.color || '#0f172a',
      visible: l.visible !== false,
    })),
  ];

  const toggleItemVisibility = (ref: SelectedObjectRef, nextVisible: boolean) => {
    if (ref.type === 'room') updateRoom(ref.id, { visible: nextVisible });
    if (ref.type === 'wall') updateWall(ref.id, { visible: nextVisible });
    if (ref.type === 'door') updateDoor(ref.id, { visible: nextVisible });
    if (ref.type === 'symbol') updateSymbol(ref.id, { visible: nextVisible });
    if (ref.type === 'label') updateLabel(ref.id, { visible: nextVisible });
  };

  return (
    <aside className="w-80 shrink-0 border-l border-slate-200 bg-white flex flex-col min-h-0 overflow-hidden">
      {/* Section 1: Thuộc tính */}
      <div className="p-3.5 border-b border-slate-200 max-h-[58%] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
            {vi ? 'Thuộc tính' : 'Properties'}
          </h3>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500">
            {selected
              ? (vi
                  ? ({ room: 'Phòng', wall: 'Tường', door: 'Cửa', symbol: 'Nội thất', label: 'Nhãn' }[selected.type] ?? selected.type)
                  : selected.type.toUpperCase())
              : (vi ? 'Chưa chọn' : 'None')}
          </span>
        </div>

        {!selected && (
          <div className="py-3 px-2.5 text-center flex flex-col items-center space-y-3">
            <div className="flex flex-col items-center">
              <div className="w-9 h-9 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 mb-2">
                <MousePointer2 className="w-4 h-4" />
              </div>
              <p className="text-xs font-semibold text-slate-700">
                {vi ? 'Chọn đối tượng để chỉnh' : 'Select an object to edit'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                {vi
                  ? 'Bấm lên phòng, tường, đồ nội thất hoặc tên trong danh sách bên dưới.'
                  : 'Click on a room, wall, sofa/table or item in the list below.'}
              </p>
              <button
                type="button"
                onClick={onStartDrawRoom}
                className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                {vi ? 'Vẽ phòng' : 'Draw room'}
                <kbd className="ml-1 px-1 py-0.5 text-[10px] rounded bg-slate-100 text-slate-500 font-mono">R</kbd>
              </button>
            </div>

            <div className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-left space-y-2 text-xs">
              <div className="text-[11px] font-bold text-slate-700">
                {vi ? 'Làm thẳng tường từ bản đồ gốc' : '1:1 Wall Standardization'}
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={doc.editorPrefs.cleanSlamWalls !== false}
                  onChange={(e) =>
                    onUpdateDoc(
                      (prev) => ({
                        ...prev,
                        editorPrefs: { ...prev.editorPrefs, cleanSlamWalls: e.target.checked },
                      }),
                      false
                    )
                  }
                  className="accent-sky-600"
                />
                {vi ? 'Tự động nắn thẳng & nối vuông góc tường' : 'Orthogonal 90° & 1:1 rect walls'}
              </label>
              {doc.editorPrefs.cleanSlamWalls !== false && (
                <div className="space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
                      <span>{vi ? 'Độ rõ chi tiết bên trong bản đồ gốc' : 'Interior obstacle opacity'}</span>
                      <span className="font-mono font-semibold">{doc.editorPrefs.interiorObstacleOpacity ?? 20}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={doc.editorPrefs.interiorObstacleOpacity ?? 20}
                      onChange={(e) =>
                        onUpdateDoc(
                          (prev) => ({
                            ...prev,
                            editorPrefs: {
                              ...prev.editorPrefs,
                              interiorObstacleOpacity: Number(e.target.value),
                            },
                          }),
                          false
                        )
                      }
                      className="w-full accent-sky-600 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
                      <span>{vi ? 'Tự động cắt mẩu tường nhô ngắn' : 'Auto-trim short wall stubs'}</span>
                      <span className="font-mono font-semibold">
                        {(doc.editorPrefs.wallSpurTrimPx ?? 0) === 0
                          ? (vi ? 'Tắt' : 'Off')
                          : `${doc.editorPrefs.wallSpurTrimPx} px`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={8}
                      step={1}
                      value={doc.editorPrefs.wallSpurTrimPx ?? 0}
                      onChange={(e) =>
                        onUpdateDoc(
                          (prev) => ({
                            ...prev,
                            editorPrefs: {
                              ...prev.editorPrefs,
                              wallSpurTrimPx: Number(e.target.value),
                            },
                          }),
                          true
                        )
                      }
                      className="w-full accent-sky-600 cursor-pointer"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {onOpenTrimWalls && (
                      <button
                        type="button"
                        onClick={onOpenTrimWalls}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-[11px] font-semibold text-sky-700 cursor-pointer"
                      >
                        <Eraser className="w-3 h-3" />
                        {vi ? 'Click xóa mẩu thừa (E)' : 'Click to trim stubs (E)'}
                      </button>
                    )}
                    {onResetTrimWalls &&
                      ((doc.editorPrefs.hiddenSlamWallIds?.length ?? 0) > 0 ||
                        (doc.editorPrefs.erasedSlamPixels?.length ?? 0) > 0 ||
                        (doc.editorPrefs.wallSpurTrimPx ?? 0) > 0 ||
                        trimmedSpurCount > 0) && (
                        <button
                          type="button"
                          onClick={onResetTrimWalls}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {(() => {
                            const count =
                              (doc.editorPrefs.hiddenSlamWallIds?.length ?? 0) +
                              (doc.editorPrefs.erasedSlamPixels?.length ?? 0);
                            return vi ? `Khôi phục (${count})` : `Restore (${count})`;
                          })()}
                        </button>
                      )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {selectedRoom && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {vi ? 'Tên khu vực' : 'Room name'}
                </label>
                <input
                  type="text"
                  value={selectedRoom.name}
                  onChange={(e) => updateRoom(selectedRoom.id, { name: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="button"
                onClick={() => updateRoom(selectedRoom.id, { locked: !selectedRoom.locked })}
                className="mt-5 p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                title={selectedRoom.locked ? (vi ? 'Mở khóa di chuyển' : 'Unlock position') : (vi ? 'Khóa vị trí' : 'Lock position')}
              >
                {selectedRoom.locked ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <Unlock className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {vi ? 'Phân loại' : 'Category'}
                </label>
                <select
                  value={selectedRoom.kind}
                  onChange={(e) =>
                    updateRoom(selectedRoom.id, { kind: e.target.value as BlueprintRoom['kind'] })
                  }
                  className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                >
                  <option value="room">{vi ? 'Phòng' : 'Room'}</option>
                  <option value="corridor">{vi ? 'Hành lang' : 'Corridor'}</option>
                  <option value="polygon">{vi ? 'Đa giác' : 'Polygon'}</option>
                </select>
              </div>
              <div className="bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-200/80 flex flex-col justify-center">
                <span className="text-[10px] text-slate-500">{vi ? 'Diện tích thực tế' : '1:1 Area'}</span>
                <span className="text-xs font-bold text-slate-900">
                  {computePolygonAreaM2(
                    selectedRoom.points,
                    geometry.width,
                    geometry.height,
                    geometry.resolution
                  ).toFixed(2)}{' '}
                  m²
                </span>
              </div>
            </div>

            {(() => {
              const rectMetrics = getRoomRectMetrics(selectedRoom, geometry);
              const isRectEditable =
                selectedRoom.kind !== 'polygon' && selectedRoom.points.length === 4;
              const applyWidth = (nextW: number) => {
                if (!Number.isFinite(nextW)) return;
                const clamped = Math.max(0.2, Math.round(nextW * 100) / 100);
                updateRoom(selectedRoom.id, {
                  points: resizeRoomRectangle(
                    selectedRoom,
                    clamped,
                    rectMetrics.heightM,
                    doc.editorPrefs.mapRotationDeg,
                    geometry
                  ),
                });
              };
              const applyHeight = (nextH: number) => {
                if (!Number.isFinite(nextH)) return;
                const clamped = Math.max(0.2, Math.round(nextH * 100) / 100);
                updateRoom(selectedRoom.id, {
                  points: resizeRoomRectangle(
                    selectedRoom,
                    rectMetrics.widthM,
                    clamped,
                    doc.editorPrefs.mapRotationDeg,
                    geometry
                  ),
                });
              };
              const applyCenter = (nextX: number, nextY: number) => {
                if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) return;
                const clampedX = Math.max(0, Math.min(100, nextX));
                const clampedY = Math.max(0, Math.min(100, nextY));
                const dx = clampedX - rectMetrics.centerX;
                const dy = clampedY - rectMetrics.centerY;
                updateRoom(selectedRoom.id, {
                  points: translateRoom(selectedRoom, dx, dy).points,
                });
              };
              const nudgeScreen = (sx: number, sy: number) => {
                const rad = (-doc.editorPrefs.mapRotationDeg * Math.PI) / 180;
                const dx = sx * Math.cos(rad) - sy * Math.sin(rad);
                const dy = sx * Math.sin(rad) + sy * Math.cos(rad);
                updateRoom(selectedRoom.id, {
                  points: translateRoom(selectedRoom, dx, dy).points,
                });
              };
              return (
                <div className="space-y-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                  {isRectEditable && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-semibold text-slate-600">
                          {vi ? 'Kích thước (m)' : 'Dimensions (m)'}
                        </span>
                        <span className="text-[10px] text-slate-400">±0.05 m</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="block text-[10px] text-slate-500 mb-0.5">
                            {vi ? 'Rộng (m)' : 'Width (m)'}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => applyWidth(rectMetrics.widthM - 0.05)}
                              className="px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                              title={vi ? 'Giảm chiều rộng 0.05m' : 'Decrease width 0.05m'}
                            >
                              -
                            </button>
                            <input
                              type="number"
                              step={0.05}
                              min={0.2}
                              value={Number(rectMetrics.widthM.toFixed(2))}
                              onChange={(e) => {
                                if (!e.target.value.trim()) return;
                                applyWidth(Number(e.target.value));
                              }}
                              className="w-full min-w-0 px-1 py-1 border border-slate-200 rounded bg-white text-center text-xs font-semibold text-slate-800"
                            />
                            <button
                              type="button"
                              onClick={() => applyWidth(rectMetrics.widthM + 0.05)}
                              className="px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                              title={vi ? 'Tăng chiều rộng 0.05m' : 'Increase width 0.05m'}
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-500 mb-0.5">
                            {vi ? 'Dài (m)' : 'Length (m)'}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => applyHeight(rectMetrics.heightM - 0.05)}
                              className="px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                              title={vi ? 'Giảm chiều dài 0.05m' : 'Decrease length 0.05m'}
                            >
                              -
                            </button>
                            <input
                              type="number"
                              step={0.05}
                              min={0.2}
                              value={Number(rectMetrics.heightM.toFixed(2))}
                              onChange={(e) => {
                                if (!e.target.value.trim()) return;
                                applyHeight(Number(e.target.value));
                              }}
                              className="w-full min-w-0 px-1 py-1 border border-slate-200 rounded bg-white text-center text-xs font-semibold text-slate-800"
                            />
                            <button
                              type="button"
                              onClick={() => applyHeight(rectMetrics.heightM + 0.05)}
                              className="px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                              title={vi ? 'Tăng chiều dài 0.05m' : 'Increase length 0.05m'}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-semibold text-slate-600">
                        {vi ? 'Vị trí tâm (%)' : 'Center position (%)'}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => nudgeScreen(-0.5, 0)}
                          className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10px] text-slate-700 cursor-pointer"
                          title={vi ? 'Dịch trái' : 'Nudge left'}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          onClick={() => nudgeScreen(0, -0.5)}
                          className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10px] text-slate-700 cursor-pointer"
                          title={vi ? 'Dịch lên' : 'Nudge up'}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => nudgeScreen(0, 0.5)}
                          className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10px] text-slate-700 cursor-pointer"
                          title={vi ? 'Dịch xuống' : 'Nudge down'}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => nudgeScreen(0.5, 0)}
                          className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10px] text-slate-700 cursor-pointer"
                          title={vi ? 'Dịch phải' : 'Nudge right'}
                        >
                          →
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="block text-[10px] text-slate-500 mb-0.5">
                          {vi ? 'Tâm X (%)' : 'Center X (%)'}
                        </span>
                        <input
                          type="number"
                          step={0.5}
                          min={0}
                          max={100}
                          value={Number(rectMetrics.centerX.toFixed(1))}
                          onChange={(e) => {
                            if (!e.target.value.trim()) return;
                            applyCenter(Number(e.target.value), rectMetrics.centerY);
                          }}
                          className="w-full px-2 py-1 border border-slate-200 rounded bg-white text-xs font-semibold text-slate-800"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500 mb-0.5">
                          {vi ? 'Tâm Y (%)' : 'Center Y (%)'}
                        </span>
                        <input
                          type="number"
                          step={0.5}
                          min={0}
                          max={100}
                          value={Number(rectMetrics.centerY.toFixed(1))}
                          onChange={(e) => {
                            if (!e.target.value.trim()) return;
                            applyCenter(rectMetrics.centerX, Number(e.target.value));
                          }}
                          className="w-full px-2 py-1 border border-slate-200 rounded bg-white text-xs font-semibold text-slate-800"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                {vi ? 'Màu nền phòng' : 'Room background'}
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {ROOM_COLOR_SWATCHES.map((sw) => (
                  <button
                    key={sw.fill}
                    type="button"
                    title={vi ? sw.labelVi : sw.labelEn}
                    onClick={() => updateRoom(selectedRoom.id, { fillColor: sw.fill, strokeColor: sw.stroke })}
                    style={{ backgroundColor: sw.fill }}
                    className={`w-6 h-6 rounded-md border cursor-pointer transition ${
                      selectedRoom.fillColor === sw.fill
                        ? 'border-sky-600 ring-2 ring-sky-200 scale-105'
                        : 'border-slate-300'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={selectedRoom.fillColor}
                  onChange={(e) => updateRoom(selectedRoom.id, { fillColor: e.target.value })}
                  className="w-6 h-6 p-0 border border-slate-300 rounded cursor-pointer"
                  title={vi ? 'Chọn màu tùy chỉnh' : 'Choose custom color'}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                <span>{vi ? 'Độ đậm màu nền' : 'Background opacity'}</span>
                <span className="font-mono">{Math.round((selectedRoom.opacity ?? 0.78) * 100)}%</span>
              </div>
              <input
                type="range"
                min={15}
                max={100}
                value={Math.round((selectedRoom.opacity ?? 0.78) * 100)}
                onChange={(e) => updateRoom(selectedRoom.id, { opacity: Number(e.target.value) / 100 })}
                className="w-full accent-sky-600 cursor-pointer"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedRoom.showArea !== false}
                onChange={(e) => updateRoom(selectedRoom.id, { showArea: e.target.checked })}
                className="accent-sky-600 rounded"
              />
              {vi ? 'Hiện diện tích (m²) trong phòng' : 'Show area (m²) inside room'}
            </label>

            <button
              type="button"
              onClick={onDeleteSelected}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold border border-rose-200 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {vi ? 'Xóa phòng này (Del)' : 'Delete room (Del)'}
            </button>
          </div>
        )}

        {selectedWall && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {vi ? 'Tên tường' : 'Wall name'}
              </label>
              <input
                type="text"
                value={selectedWall.name}
                onChange={(e) => updateWall(selectedWall.id, { name: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div className="bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-200 flex justify-between">
              <span className="text-slate-500">{vi ? 'Chiều dài thực' : 'Actual length'}</span>
              <span className="font-bold text-slate-900">
                {computeSegmentLengthM(
                  { x: selectedWall.x1, y: selectedWall.y1 },
                  { x: selectedWall.x2, y: selectedWall.y2 },
                  geometry.width,
                  geometry.height,
                  geometry.resolution
                ).toFixed(2)}{' '}
                m
              </span>
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                <span>{vi ? 'Độ dày nét tường' : 'Wall thickness'}</span>
                <span className="font-mono">{selectedWall.thickness.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={25}
                max={200}
                value={Math.round(selectedWall.thickness * 100)}
                onChange={(e) => updateWall(selectedWall.id, { thickness: Number(e.target.value) / 100 })}
                className="w-full accent-sky-600 cursor-pointer"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(selectedWall.dashed)}
                  onChange={(e) => updateWall(selectedWall.id, { dashed: e.target.checked })}
                  className="accent-sky-600"
                />
                {vi ? 'Nét đứt (vách ngăn)' : 'Dashed line (partition)'}
              </label>
              <input
                type="color"
                value={selectedWall.color}
                onChange={(e) => updateWall(selectedWall.id, { color: e.target.value })}
                className="w-7 h-7 border border-slate-300 rounded cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold border border-rose-200 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {vi ? 'Xóa tường (Del)' : 'Delete wall (Del)'}
            </button>
          </div>
        )}

        {selectedDoor && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {vi ? 'Tên cửa' : 'Door name'}
              </label>
              <input
                type="text"
                value={selectedDoor.name}
                onChange={(e) => updateDoor(selectedDoor.id, { name: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                <span>{vi ? 'Độ rộng cánh cửa' : 'Door width'}</span>
                <span className="font-mono">
                  {((selectedDoor.lengthPct / 100) * geometry.width * geometry.resolution).toFixed(2)} m
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={20}
                step={0.2}
                value={selectedDoor.lengthPct}
                onChange={(e) => updateDoor(selectedDoor.id, { lengthPct: Number(e.target.value) })}
                className="w-full accent-sky-600 cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                <span>{vi ? 'Hướng bản lề' : 'Hinge angle'}</span>
                <span className="font-mono">{selectedDoor.angleDeg.toFixed(0)}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                value={selectedDoor.angleDeg}
                onChange={(e) => updateDoor(selectedDoor.id, { angleDeg: Number(e.target.value) })}
                className="w-full accent-sky-600 cursor-pointer"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => updateDoor(selectedDoor.id, { swingDir: selectedDoor.swingDir === 1 ? -1 : 1 })}
                className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-medium cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                {vi ? 'Đảo chiều mở cửa' : 'Flip swing direction'}
              </button>
              <input
                type="color"
                value={selectedDoor.color}
                onChange={(e) => updateDoor(selectedDoor.id, { color: e.target.value })}
                className="w-8 h-8 border border-slate-300 rounded cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold border border-rose-200 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {vi ? 'Xóa cửa (Del)' : 'Delete door (Del)'}
            </button>
          </div>
        )}

        {selectedLabel && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {vi ? 'Nội dung nhãn' : 'Label text'}
              </label>
              <input
                type="text"
                value={selectedLabel.text}
                onChange={(e) => updateLabel(selectedLabel.id, { text: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {vi ? 'Phụ chú (tùy chọn)' : 'Subtext (optional)'}
              </label>
              <input
                type="text"
                value={selectedLabel.subtext || ''}
                onChange={(e) => updateLabel(selectedLabel.id, { subtext: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {vi ? 'Cỡ chữ' : 'Font size'}
                </label>
                <input
                  type="number"
                  min={0.8}
                  max={5}
                  step={0.1}
                  value={selectedLabel.fontSize}
                  onChange={(e) => updateLabel(selectedLabel.id, { fontSize: Number(e.target.value) || 1.45 })}
                  className="w-full px-2 py-1 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {vi ? 'Màu chữ' : 'Font color'}
                </label>
                <input
                  type="color"
                  value={selectedLabel.color}
                  onChange={(e) => updateLabel(selectedLabel.id, { color: e.target.value })}
                  className="w-full h-7 border border-slate-300 rounded cursor-pointer"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold border border-rose-200 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {vi ? 'Xóa nhãn (Del)' : 'Delete label (Del)'}
            </button>
          </div>
        )}

        {selectedSymbol && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {vi ? 'Tên nội thất' : 'Furniture / Icon name'}
                </label>
                <input
                  type="text"
                  value={selectedSymbol.name}
                  onChange={(e) => updateSymbol(selectedSymbol.id, { name: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <input
                type="color"
                value={selectedSymbol.color || '#334155'}
                onChange={(e) => updateSymbol(selectedSymbol.id, { color: e.target.value })}
                className="mt-5 w-8 h-8 border border-slate-300 rounded cursor-pointer"
                title={vi ? 'Đổi màu nét vẽ' : 'Change icon color'}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {vi ? 'Loại nội thất' : 'Furniture / Icon type'}
              </label>
              <select
                value={selectedSymbol.symbolType}
                onChange={(e) => {
                  const nextKind = e.target.value as BlueprintSymbolKind;
                  const meta = SYMBOL_OPTIONS.find((opt) => opt.kind === nextKind);
                  updateSymbol(selectedSymbol.id, {
                    symbolType: nextKind,
                    name: (meta ? getSymbolShortLabel(meta, lang) : undefined) || selectedSymbol.name,
                    color: meta?.color || selectedSymbol.color,
                  });
                }}
                className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              >
                {SYMBOL_OPTIONS.map((opt) => (
                  <option key={opt.kind} value={opt.kind}>
                    {getSymbolLabel(opt, lang)}
                  </option>
                ))}
              </select>
            </div>
            {(() => {
              const unitMetersPer100 = Math.max(0.5, geometry.width * geometry.resolution);
              const symWidthM = (selectedSymbol.widthPct / 100) * unitMetersPer100;
              const symHeightM = (selectedSymbol.heightPct / 100) * unitMetersPer100;
              const defaultMeta = SYMBOL_OPTIONS.find((opt) => opt.kind === selectedSymbol.symbolType);
              const setSymMeters = (nextWM: number, nextHM: number) => {
                const wPct = Math.max(1.5, Math.min(60, Number(((nextWM / unitMetersPer100) * 100).toFixed(2))));
                const hPct = Math.max(1.5, Math.min(60, Number(((nextHM / unitMetersPer100) * 100).toFixed(2))));
                updateSymbol(selectedSymbol.id, { widthPct: wPct, heightPct: hPct });
              };
              const applyScalePreset = (factor: number) => {
                const baseW = defaultMeta?.defaultW ?? selectedSymbol.widthPct;
                const baseH = defaultMeta?.defaultH ?? selectedSymbol.heightPct;
                updateSymbol(selectedSymbol.id, {
                  widthPct: Math.max(1.5, Math.min(60, Number((baseW * factor).toFixed(2)))),
                  heightPct: Math.max(1.5, Math.min(60, Number((baseH * factor).toFixed(2)))),
                });
              };
              return (
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span>{vi ? 'Kích thước thực tế (m)' : '1:1 Dimensions (m)'}</span>
                    <span className="font-mono text-slate-500">
                      {symWidthM.toFixed(2)} × {symHeightM.toFixed(2)} m
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="block text-[10px] text-slate-500 mb-0.5">
                        {vi ? 'Rộng (m)' : 'Width (m)'}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setSymMeters(Math.max(0.1, symWidthM - 0.05), symHeightM)}
                          className="px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                          title={vi ? 'Giảm chiều rộng 0.05m' : 'Decrease width 0.05m'}
                        >
                          -
                        </button>
                        <input
                          type="number"
                          step={0.05}
                          min={0.1}
                          value={Number(symWidthM.toFixed(2))}
                          onChange={(e) => {
                            if (!e.target.value.trim()) return;
                            setSymMeters(Math.max(0.1, Number(e.target.value) || 0.2), symHeightM);
                          }}
                          className="w-full min-w-0 px-1 py-1 border border-slate-200 rounded bg-white text-center text-xs font-semibold text-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => setSymMeters(symWidthM + 0.05, symHeightM)}
                          className="px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                          title={vi ? 'Tăng chiều rộng 0.05m' : 'Increase width 0.05m'}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="block text-[10px] text-slate-500 mb-0.5">
                        {vi ? 'Dài / Sâu (m)' : 'Length / Depth (m)'}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setSymMeters(symWidthM, Math.max(0.1, symHeightM - 0.05))}
                          className="px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                          title={vi ? 'Giảm chiều dài 0.05m' : 'Decrease length 0.05m'}
                        >
                          -
                        </button>
                        <input
                          type="number"
                          step={0.05}
                          min={0.1}
                          value={Number(symHeightM.toFixed(2))}
                          onChange={(e) => {
                            if (!e.target.value.trim()) return;
                            setSymMeters(symWidthM, Math.max(0.1, Number(e.target.value) || 0.2));
                          }}
                          className="w-full min-w-0 px-1 py-1 border border-slate-200 rounded bg-white text-center text-xs font-semibold text-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => setSymMeters(symWidthM, symHeightM + 0.05)}
                          className="px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                          title={vi ? 'Tăng chiều dài 0.05m' : 'Increase length 0.05m'}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>{vi ? 'Kéo chỉnh chiều rộng (%)' : 'Adjust width (%)'}</span>
                        <span className="font-mono">{selectedSymbol.widthPct}%</span>
                      </div>
                      <input
                        type="range"
                        min={1.5}
                        max={60}
                        step={0.5}
                        value={selectedSymbol.widthPct}
                        onChange={(e) => updateSymbol(selectedSymbol.id, { widthPct: Number(e.target.value) })}
                        className="w-full accent-sky-600 cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>{vi ? 'Kéo chỉnh chiều dài / sâu (%)' : 'Adjust length / depth (%)'}</span>
                        <span className="font-mono">{selectedSymbol.heightPct}%</span>
                      </div>
                      <input
                        type="range"
                        min={1.5}
                        max={60}
                        step={0.5}
                        value={selectedSymbol.heightPct}
                        onChange={(e) => updateSymbol(selectedSymbol.id, { heightPct: Number(e.target.value) })}
                        className="w-full accent-sky-600 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    <span className="text-[10px] text-slate-500">{vi ? 'Tỉ lệ nhanh:' : 'Quick scale:'}</span>
                    <div className="flex items-center gap-1">
                      {[0.75, 1, 1.25, 1.5].map((scale) => (
                        <button
                          key={scale}
                          type="button"
                          onClick={() => applyScalePreset(scale)}
                          className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-300 text-[10px] font-semibold text-slate-700 cursor-pointer"
                        >
                          {scale === 1 ? '1.0×' : `${scale}×`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/70">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        {vi ? 'Vị trí X (%)' : 'Position X (%)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={Number(selectedSymbol.x.toFixed(1))}
                        onChange={(e) => updateSymbol(selectedSymbol.id, { x: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                        className="w-full px-2 py-1 border border-slate-200 rounded-lg text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        {vi ? 'Vị trí Y (%)' : 'Position Y (%)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={Number(selectedSymbol.y.toFixed(1))}
                        onChange={(e) => updateSymbol(selectedSymbol.id, { y: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                        className="w-full px-2 py-1 border border-slate-200 rounded-lg text-xs bg-white"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
            <div>
              <div className="flex justify-between items-center text-[11px] text-slate-600 mb-1">
                <span>{vi ? 'Góc xoay' : 'Rotation angle'}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateSymbol(selectedSymbol.id, { rotationDeg: ((selectedSymbol.rotationDeg - 90 + 540) % 360) - 180 })}
                    className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10px] cursor-pointer"
                  >
                    -90°
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSymbol(selectedSymbol.id, { rotationDeg: 0 })}
                    className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10px] cursor-pointer"
                  >
                    0°
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSymbol(selectedSymbol.id, { rotationDeg: ((selectedSymbol.rotationDeg + 90 + 540) % 360) - 180 })}
                    className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10px] cursor-pointer"
                  >
                    +90°
                  </button>
                  <span className="font-mono ml-1">{selectedSymbol.rotationDeg}°</span>
                </div>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                value={selectedSymbol.rotationDeg}
                onChange={(e) => updateSymbol(selectedSymbol.id, { rotationDeg: Number(e.target.value) })}
                className="w-full accent-sky-600 cursor-pointer"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedSymbol.showLabel !== false}
                onChange={(e) => updateSymbol(selectedSymbol.id, { showLabel: e.target.checked })}
                className="accent-sky-600 rounded"
              />
              {vi ? 'Hiện nhãn tên bên dưới' : 'Show label beneath icon'}
            </label>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold border border-rose-200 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {vi ? 'Xóa nội thất (Del)' : 'Delete furniture / icon (Del)'}
            </button>
          </div>
        )}
      </div>

      {/* Section 2: Đối tượng trên map */}
      <div className="flex-1 min-h-0 flex flex-col p-3.5">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold text-slate-900">
            {vi ? 'Đối tượng trên bản đồ' : 'Objects on map'}
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
            {totalObjects}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1 pr-1">
          {allItems.length === 0 ? (
            <p className="text-[11px] text-slate-400 italic py-4 text-center">
              {vi
                ? 'Chưa có đối tượng nào. Chọn công cụ Phòng (R) hoặc Tường (W) để bắt đầu vẽ.'
                : 'No objects yet. Select Room (R) or Wall (W) to start drawing.'}
            </p>
          ) : (
            allItems.map((item) => {
              const active = selected?.type === item.ref.type && selected.id === item.ref.id;
              return (
                <div
                  key={`${item.ref.type}-${item.ref.id}`}
                  onClick={() => onSelect(item.ref)}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition ${
                    active
                      ? 'bg-sky-50 border-sky-300 text-sky-900 font-semibold'
                      : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0 border border-slate-300"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className={`truncate ${!item.visible ? 'line-through text-slate-400' : ''}`}>
                      {item.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    <span className="text-[10px] text-slate-400 font-medium">{item.typeLabel}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleItemVisibility(item.ref, !item.visible);
                      }}
                      className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title={item.visible ? (vi ? 'Ẩn đối tượng' : 'Hide object') : (vi ? 'Hiện đối tượng' : 'Show object')}
                    >
                      {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Section 3: Tùy chọn bản đồ (Collapsible) */}
      <div className="border-t border-slate-200 bg-slate-50/70">
        <button
          type="button"
          onClick={() => setOptionsOpen((v) => !v)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-100/70 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            {optionsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            {vi ? 'Tùy chọn bản đồ' : 'Map options'}
          </span>
        </button>

        {optionsOpen && (
          <div className="px-3.5 pb-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">{vi ? 'Bước lưới bắt dính' : 'Grid snap step'}</span>
              <select
                value={doc.editorPrefs.gridStepM}
                onChange={(e) =>
                  onUpdateDoc(
                    (prev) => ({
                      ...prev,
                      editorPrefs: { ...prev.editorPrefs, gridStepM: Number(e.target.value) },
                    }),
                    false
                  )
                }
                className="px-2 py-1 border border-slate-200 rounded bg-white text-xs"
              >
                <option value={0.25}>0.25 m</option>
                <option value={0.5}>0.50 m</option>
                <option value={1}>1.00 m</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={doc.editorPrefs.showRoomAreas}
                onChange={(e) =>
                  onUpdateDoc(
                    (prev) => ({
                      ...prev,
                      editorPrefs: { ...prev.editorPrefs, showRoomAreas: e.target.checked },
                    }),
                    false
                  )
                }
                className="accent-sky-600"
              />
              {vi ? 'Hiện diện tích phòng (m²)' : 'Show room areas (m²)'}
            </label>

            <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={doc.editorPrefs.cleanSlamWalls !== false}
                onChange={(e) =>
                  onUpdateDoc(
                    (prev) => ({
                      ...prev,
                      editorPrefs: { ...prev.editorPrefs, cleanSlamWalls: e.target.checked },
                    }),
                    false
                  )
                }
                className="accent-sky-600"
              />
              {vi ? 'Tự động căn thẳng & vuông góc tường' : 'Orthogonal 90° & 1:1 rect walls'}
            </label>

            {doc.editorPrefs.cleanSlamWalls !== false && (
              <div>
                <div className="flex items-center justify-between text-slate-600 mb-1">
                  <span>{vi ? 'Độ đậm nét tường gốc bên dưới' : 'Interior obstacle opacity'}</span>
                  <span className="font-mono font-semibold">{doc.editorPrefs.interiorObstacleOpacity ?? 20}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={doc.editorPrefs.interiorObstacleOpacity ?? 20}
                  onChange={(e) =>
                    onUpdateDoc(
                      (prev) => ({
                        ...prev,
                        editorPrefs: {
                          ...prev.editorPrefs,
                          interiorObstacleOpacity: Number(e.target.value),
                        },
                      }),
                      false
                    )
                  }
                  className="w-full accent-sky-600 cursor-pointer"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={onExportPng}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {vi ? 'Tải ảnh mặt bằng' : 'Export 1:1 PNG'}
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5" />
                {vi ? 'Tải tệp bản vẽ' : 'Export JSON'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {vi ? 'Nạp tệp bản vẽ' : 'Import JSON'}
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportJson(file);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={onClearAll}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {vi ? 'Xóa tất cả' : 'Clear all'}
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
