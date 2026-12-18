import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  History,
  Minus,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { Language } from '../../../types';
import { VersionListSkeleton } from '../../../components/ui/SkeletonShimmer';
import { BlueprintVersionView, parseBlueprintDocument } from '../../../services/mapBlueprintApi';
import { formatDateTime } from '../../../utils/dateTime';
import { MapGeometry } from '../mapGeometry';
import { cleanAndStraightenSlamRaster } from '../utils/blueprintGeometry';
import { MapPixelBuffer } from '../utils/mapOccupancy';
import { CustomBlueprintSvgLayer } from './CustomBlueprintSvgLayer';

interface Map2DVersionHistoryModalProps {
  lang?: Language;
  open: boolean;
  loading: boolean;
  versions: BlueprintVersionView[];
  busyId: number | null;
  geometry?: MapGeometry;
  mapRasterUrl?: string | null;
  pixelBuffer?: MapPixelBuffer | null;
  mapName?: string;
  onClose: () => void;
  onLoadIntoEditor: (version: BlueprintVersionView) => void;
  onRestoreAndApply: (version: BlueprintVersionView) => void;
}

const DEFAULT_GEOMETRY: MapGeometry = {
  width: 100,
  height: 100,
  resolution: 0.05,
  originX: 0,
  originY: 0,
  originYaw: 0,
};

export const Map2DVersionHistoryModal: React.FC<Map2DVersionHistoryModalProps> = ({
  lang = 'vi',
  open,
  loading,
  versions,
  busyId,
  geometry = DEFAULT_GEOMETRY,
  mapRasterUrl = null,
  pixelBuffer = null,
  mapName,
  onClose,
  onLoadIntoEditor,
  onRestoreAndApply,
}) => {
  const vi = lang === 'vi';
  const defaultVersionId =
    versions.find((v) => v.currentApplied)?.versionId ?? versions[0]?.versionId ?? null;
  const [selectedVersionId, setSelectedVersionId] = useState<number | null>(defaultVersionId);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewPan, setPreviewPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  // Sync active selection when modal opens or version list changes
  useEffect(() => {
    if (!open) return;
    setSelectedVersionId((prev) => {
      if (prev !== null && versions.some((v) => v.versionId === prev)) return prev;
      return versions.find((v) => v.currentApplied)?.versionId ?? versions[0]?.versionId ?? null;
    });
  }, [open, versions]);

  // Reset pan/zoom whenever user inspects a different version
  useEffect(() => {
    setPreviewZoom(1);
    setPreviewPan({ x: 0, y: 0 });
  }, [selectedVersionId]);

  // Escape closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const selectedVersion = useMemo(
    () =>
      versions.find((v) => v.versionId === selectedVersionId) ??
      versions.find((v) => v.currentApplied) ??
      versions[0] ??
      null,
    [versions, selectedVersionId]
  );

  const selectedDoc = useMemo(
    () => (selectedVersion ? parseBlueprintDocument(selectedVersion.blueprintJson) : null),
    [selectedVersion]
  );

  const previewCleanedSlam = useMemo(() => {
    if (!selectedDoc || selectedDoc.editorPrefs.cleanSlamWalls === false) {
      return { dataUrl: '', cleanedBuffer: null, wallSegments: [], trimmedSpurCount: 0 };
    }
    return cleanAndStraightenSlamRaster(pixelBuffer, {
      interiorObstacleOpacity: selectedDoc.editorPrefs.interiorObstacleOpacity ?? 20,
      hiddenWallIds: selectedDoc.editorPrefs.hiddenSlamWallIds,
      spurTrimPx: selectedDoc.editorPrefs.wallSpurTrimPx ?? 0,
      erasedPixels: selectedDoc.editorPrefs.erasedSlamPixels,
    });
  }, [pixelBuffer, selectedDoc]);

  const stageSize = useMemo(() => {
    const ratio = geometry.width / Math.max(1, geometry.height);
    const maxDim = 420;
    if (ratio >= 1) {
      return { w: maxDim, h: Math.round(maxDim / ratio) };
    }
    return { w: Math.round(maxDim * ratio), h: maxDim };
  }, [geometry.width, geometry.height]);

  if (!open) return null;

  const previewRasterUrl =
    selectedDoc?.editorPrefs.cleanSlamWalls !== false && previewCleanedSlam.dataUrl
      ? previewCleanedSlam.dataUrl
      : mapRasterUrl;

  const selectedStats = selectedDoc
    ? `${selectedDoc.rooms.length} ${vi ? 'phòng' : 'rooms'} · ${selectedDoc.walls.length} ${vi ? 'tường' : 'walls'} · ${selectedDoc.doors.length} ${vi ? 'cửa' : 'doors'} · ${selectedDoc.symbols.length} ${vi ? 'nội thất' : 'furniture'}`
    : (vi ? 'Dữ liệu bản vẽ' : 'JSON');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={vi ? 'Lịch sử phiên bản bản đồ 2D' : '2D Floorplan Version History'}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {vi ? 'Lịch sử phiên bản bản đồ 2D' : '2D Floorplan Version History'}
              </h3>
              <p className="text-xs text-slate-500">
                {vi
                  ? 'Bấm vào một phiên bản để xem trước toàn bộ bản đồ trước khi nạp vào trình sửa hoặc khôi phục.'
                  : 'Select any saved version to preview the full 2D map before loading or restoring.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            title={vi ? 'Đóng' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {loading ? (
            <div className="flex-1 overflow-y-auto p-5">
              <VersionListSkeleton
                rows={4}
                ariaLabel={vi ? 'Đang tải lịch sử phiên bản...' : 'Loading version history...'}
              />
            </div>
          ) : versions.length === 0 ? (
            <div className="flex-1 py-16 text-center text-xs text-slate-500">
              {vi ? 'Chưa có phiên bản nào được lưu cho bản đồ này.' : 'No saved versions found for this SLAM map.'}
            </div>
          ) : (
            <>
              {/* Left Pane: Clickable Version List */}
              <div className="w-full md:w-[320px] shrink-0 border-b md:border-b-0 md:border-r border-slate-200 overflow-y-auto p-3.5 space-y-2 bg-slate-50/40 max-h-56 md:max-h-none">
                {versions.map((ver) => {
                  const doc = parseBlueprintDocument(ver.blueprintJson);
                  const trimTotal =
                    (doc?.editorPrefs.hiddenSlamWallIds?.length ?? 0) +
                    (doc?.editorPrefs.erasedSlamPixels?.length ?? 0);
                  const stats = doc
                    ? `${doc.rooms.length} ${vi ? 'phòng' : 'rooms'} · ${doc.walls.length} ${vi ? 'tường' : 'walls'} · ${doc.doors.length} ${vi ? 'cửa' : 'doors'}${trimTotal > 0 || (doc.editorPrefs.wallSpurTrimPx ?? 0) > 0 ? (vi ? ' · Đã gọn tường' : ' · Trimmed') : ''}`
                    : (vi ? 'Dữ liệu bản vẽ' : 'JSON');
                  const formattedDate = formatDateTime(ver.createdAt, vi);
                  const isSelected = selectedVersion?.versionId === ver.versionId;

                  return (
                    <button
                      key={ver.versionId}
                      type="button"
                      onClick={() => setSelectedVersionId(ver.versionId)}
                      aria-pressed={isSelected}
                      className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                        isSelected
                          ? 'border-sky-500 bg-sky-50/80 ring-2 ring-sky-500/20 shadow-2xs'
                          : ver.currentApplied
                          ? 'border-emerald-200 bg-white hover:border-sky-300'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-900">
                            {vi ? 'Phiên bản' : 'Version'} #{ver.versionNo}
                          </span>
                          {ver.currentApplied ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              {vi ? 'Đang áp dụng' : 'Active'}
                            </span>
                          ) : ver.status === 'DRAFT' ? (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                              {vi ? 'Bản nháp' : 'Draft'}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                              {vi ? 'Đã áp dụng trước đó' : 'Archived'}
                            </span>
                          )}
                        </div>
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-700">
                            <Eye className="w-3 h-3" />
                            {vi ? 'Đang xem' : 'Preview'}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] font-medium text-slate-700 mt-1 truncate">
                        {ver.title || (vi ? 'Bản vẽ 2D thủ công' : 'Manual 2D Floorplan')}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1.5">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span className="truncate">{formattedDate}</span>
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5 truncate">{stats}</p>
                    </button>
                  );
                })}
              </div>

              {/* Right Pane: Full Interactive 2D Map Preview */}
              <div className="flex-1 min-w-0 flex flex-col bg-slate-100/70">
                {selectedVersion ? (
                  <>
                    {/* Preview Top Toolbar */}
                    <div className="px-4 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap shrink-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-bold text-slate-900">
                          {vi ? `Xem trước Phiên bản #${selectedVersion.versionNo}` : `Preview Version #${selectedVersion.versionNo}`}
                        </span>
                        {mapName && (
                          <span className="text-[11px] text-slate-400 truncate">· {mapName}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 text-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
                          className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                          title={vi ? 'Thu nhỏ' : 'Zoom out'}
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewZoom(1)}
                          className="px-2 py-0.5 rounded border border-slate-200 bg-white font-mono text-[11px] font-semibold min-w-[46px] cursor-pointer"
                        >
                          {Math.round(previewZoom * 100)}%
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewZoom((z) => Math.min(3.5, Number((z + 0.2).toFixed(2))))}
                          className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                          title={vi ? 'Phóng to' : 'Zoom in'}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewZoom(1);
                            setPreviewPan({ x: 0, y: 0 });
                          }}
                          className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer ml-1"
                        >
                          {vi ? 'Vừa khung' : 'Fit'}
                        </button>
                      </div>
                    </div>

                    {/* Preview Viewport */}
                    <div
                      data-testid="version-history-preview"
                      onWheel={(e) => {
                        e.preventDefault();
                        const factor = e.deltaY < 0 ? 1.12 : 0.9;
                        setPreviewZoom((z) => Math.min(3.5, Math.max(0.5, Number((z * factor).toFixed(2)))));
                      }}
                      onMouseDown={(e) => {
                        if (e.button !== 0) return;
                        panDragRef.current = {
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: previewPan.x,
                          origY: previewPan.y,
                        };
                        setIsPanning(true);
                      }}
                      onMouseMove={(e) => {
                        const drag = panDragRef.current;
                        if (!drag) return;
                        setPreviewPan({
                          x: drag.origX + (e.clientX - drag.startX),
                          y: drag.origY + (e.clientY - drag.startY),
                        });
                      }}
                      onMouseUp={() => {
                        panDragRef.current = null;
                        setIsPanning(false);
                      }}
                      onMouseLeave={() => {
                        panDragRef.current = null;
                        setIsPanning(false);
                      }}
                      className={`relative flex-1 min-h-[280px] overflow-hidden select-none flex items-center justify-center p-4 ${
                        isPanning ? 'cursor-grabbing' : 'cursor-grab'
                      }`}
                    >
                      {selectedDoc ? (
                        <div
                          style={{
                            transform: `translate(${previewPan.x}px, ${previewPan.y}px) scale(${previewZoom})`,
                            transformOrigin: 'center center',
                          }}
                        >
                          <div
                            className="relative map-paper shadow-md border border-slate-300/90"
                            style={{
                              width: stageSize.w,
                              height: stageSize.h,
                              transform: `rotate(${selectedDoc.editorPrefs.mapRotationDeg}deg)`,
                              transformOrigin: 'center center',
                            }}
                          >
                            {previewRasterUrl && (
                              <img
                                src={previewRasterUrl}
                                alt={vi ? `Bản đồ phiên bản #${selectedVersion.versionNo}` : `Version #${selectedVersion.versionNo}`}
                                draggable={false}
                                className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                                style={{
                                  opacity: selectedDoc.editorPrefs.slamOpacity / 100,
                                  imageRendering: 'pixelated',
                                }}
                              />
                            )}
                            <svg
                              viewBox="0 0 100 100"
                              preserveAspectRatio="none"
                              className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
                            >
                              <CustomBlueprintSvgLayer
                                blueprint={selectedDoc}
                                mapWidth={geometry.width}
                                mapHeight={geometry.height}
                                resolution={geometry.resolution}
                                showFurniture
                                showRoomAreas={selectedDoc.editorPrefs.showRoomAreas}
                                interactive={false}
                                counterRotateLabelsDeg={selectedDoc.editorPrefs.mapRotationDeg}
                                isVI={vi}
                              />
                            </svg>
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">
                          {vi ? 'Không đọc được dữ liệu bản vẽ của phiên bản này.' : 'Cannot parse blueprint data for this version.'}
                        </div>
                      )}

                      <div className="pointer-events-none absolute bottom-2.5 left-3 px-2.5 py-1 rounded-full bg-white/85 border border-slate-200 text-[10px] text-slate-500 shadow-2xs">
                        {vi ? 'Kéo để di chuyển · Cuộn chuột để phóng to/thu nhỏ' : 'Drag to pan · Scroll to zoom'}
                      </div>
                    </div>

                    {/* Preview Footer Actions */}
                    <div className="px-4 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                      <div className="text-[11px] text-slate-500 min-w-0">
                        <span className="font-semibold text-slate-700">{selectedStats}</span>
                        <span className="mx-1.5">·</span>
                        <span>{formatDateTime(selectedVersion.createdAt, vi)}</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLoadIntoEditor(selectedVersion)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          {vi ? 'Nạp vào trình sửa' : 'Load into editor'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === selectedVersion.versionId}
                          onClick={() => onRestoreAndApply(selectedVersion)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {busyId === selectedVersion.versionId
                            ? (vi ? 'Đang khôi phục...' : 'Restoring...')
                            : (vi ? 'Khôi phục & Áp dụng' : 'Restore & Apply')}
                        </button>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
