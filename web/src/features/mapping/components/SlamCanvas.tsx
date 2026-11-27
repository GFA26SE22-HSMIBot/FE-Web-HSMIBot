import React, { useRef, useMemo, useCallback } from 'react';
import { Bot, Target, Compass, MapPin } from 'lucide-react';
import { MapView, ZoneView, EndpointView } from '../../../services/mappingApi';
import { ClassroomHumanCanvasLayer } from './ClassroomHumanCanvasLayer';
import { MapCatalogItem, MAPS_CATALOG, DEFAULT_MAP_KEY } from '../data/mapsCatalog';
import { arrowRotationDeg, isRotatedMap, MapGeometry, pctToWorld, robotMarkerRotationDeg, worldToPct, yawFromWorldVector } from '../mapGeometry';
import { ClearanceField, MapPixelBuffer, validateEndpointPlacement } from '../utils/mapOccupancy';
import type { BlueprintDocumentV1 } from '../../../services/mapBlueprintApi';

export type PoseTool = 'none' | 'goal' | 'initialPose';
export interface PickedPose { x: number; y: number; yaw: number }

interface SlamCanvasProps {
  mapRasterUrl?: string | null;
  backendMap?: MapView | null;
  catalogItem?: MapCatalogItem;
  backendZones?: ZoneView[];
  backendEndpoints?: EndpointView[];
  selectedZoneId?: number | null;
  onSelectBackendZone?: (zoneId: number | null) => void;
  selectedEndpointId?: number | null;
  onSelectBackendEndpoint?: (endpointId: number) => void;
  showFurniture?: boolean;
  showDimensions?: boolean;
  showMetricGrid?: boolean;
  showZones?: boolean;
  showEndpoints?: boolean;
  mapDisplayMode?: 'slam' | 'human' | 'overlay';
  hasCustomBlueprint?: boolean;
  customBlueprint?: BlueprintDocumentV1 | null;
  // Viewport Pan & Zoom
  panOffset: { x: number; y: number };
  zoomLevel: number;
  mapRotation: number;
  isDragging: boolean;
  // Robot Pose in metric coordinates [map frame]; heading is the map-frame yaw (rad, 0 = +x). null hides the marker.
  robotPose?: { x: number; y: number; heading: number; speed?: number } | null;
  // Pose comes from robot telemetry: the marker cannot be dragged.
  isRobotLive?: boolean;
  // Nav2 global plan the robot is following [map frame], robot side first; null hides it.
  robotPlan?: { x: number; y: number }[] | null;
  navGoal?: { x: number; y: number; heading: number } | null;
  setNavGoal?: (goal: { x: number; y: number; heading: number } | null) => void;
  activeFloatingTool?: 'none' | 'ruler' | 'target';
  rulerPoints?: { x: number; y: number }[];
  setRulerPoints?: React.Dispatch<React.SetStateAction<{ x: number; y: number }[]>>;
  onToast?: (msg: string) => void;
  draftZonePolygon?: { x: number; y: number }[] | null;
  draftZoneLabel?: string;
  onDraftZonePolygonChange?: (polygon: { x: number; y: number }[]) => void;
  draftEndpointPosition?: { x: number; y: number } | null;
  draftEndpointLabel?: string;
  draftEndpointYaw?: number;
  onDraftEndpointPositionChange?: (position: { x: number; y: number }) => void;
  onDraftEndpointYawChange?: (yaw: number) => void;
  onRobotPoseChange?: (pose: { x: number; y: number; heading: number; speed?: number }) => void;
  isReadOnly?: boolean;
  // Navigation pose picker: click sets the position, dragging from it sets the yaw (like RViz 2D Pose Estimate).
  poseTool?: PoseTool;
  draftPose?: PickedPose | null;
  onDraftPoseChange?: (pose: PickedPose) => void;
  // Direct Goal currently tracked by the Backend; drawn with its heading.
  activeGoalPose?: PickedPose | null;
  mapPixelBuffer?: MapPixelBuffer | null;
  /** Set while safe-area mode is on: endpoints must keep SAFE_CLEARANCE_M from walls and unknown space. */
  clearanceField?: ClearanceField | null;
  safeAreaUrl?: string | null;
  isVI?: boolean;
  /** Historical robot-recorded alert poses (not the live robot marker). */
  alertMarkers?: Array<{
    id: number;
    x: number;
    y: number;
    severity?: string | null;
    title?: string | null;
    zoneName?: string | null;
  }> | null;
  onAlertMarkerClick?: (alertId: number) => void;
}

type DraftDrag = {
  mode: 'move' | 'resize' | 'rotate';
  start: { x: number; y: number };
  initial: { x: number; y: number }[];
  corner?: number;
};

type MarkerDrag = { pointerId: number; marker: 'robot' | 'endpoint' | 'endpoint-yaw' };

type PoseDrag = { pointerId: number; start: { x: number; y: number } };

export const SlamCanvas: React.FC<SlamCanvasProps> = ({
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
  mapDisplayMode = 'slam',
  hasCustomBlueprint = true,
  customBlueprint = undefined,
  panOffset,
  zoomLevel,
  mapRotation,
  isDragging,
  robotPose = { x: 1.61, y: 0.55, heading: 0.0, speed: 0.0 },
  isRobotLive = false,
  robotPlan = null,
  navGoal = null,
  setNavGoal,
  activeFloatingTool = 'none',
  rulerPoints = [],
  setRulerPoints,
  onToast,
  draftZonePolygon = null,
  draftZoneLabel = 'Vùng mới',
  onDraftZonePolygonChange,
  draftEndpointPosition = null,
  draftEndpointLabel = 'Điểm mới',
  draftEndpointYaw = 0,
  onDraftEndpointPositionChange,
  onDraftEndpointYawChange,
  onRobotPoseChange,
  isReadOnly = false,
  poseTool = 'none',
  draftPose = null,
  onDraftPoseChange,
  activeGoalPose = null,
  mapPixelBuffer = null,
  clearanceField = null,
  safeAreaUrl = null,
  isVI = true,
  alertMarkers = null,
  onAlertMarkerClick,
}) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const coordinateSvgRef = useRef<SVGSVGElement>(null);
  const draftSvgRef = useRef<SVGSVGElement>(null);
  const draftDragRef = useRef<DraftDrag | null>(null);
  const markerDragRef = useRef<MarkerDrag | null>(null);
  const lastValidEndpointPosRef = useRef<{ x: number; y: number } | null>(null);
  const poseDragRef = useRef<PoseDrag | null>(null);
  const activeCatalog = catalogItem || MAPS_CATALOG[DEFAULT_MAP_KEY];

  // Active Map metadata
  const originX = backendMap ? Number(backendMap.originX) : activeCatalog.originX;
  const originY = backendMap ? Number(backendMap.originY) : activeCatalog.originY;
  const resolution = backendMap ? Number(backendMap.resolution) : activeCatalog.resolution;
  const mapWidth = backendMap ? backendMap.width : activeCatalog.width;
  const mapHeight = backendMap ? backendMap.height : activeCatalog.height;

  const geometry = useMemo<MapGeometry>(
    () => ({ resolution, originX, originY, width: mapWidth, height: mapHeight }),
    [resolution, originX, originY, mapWidth, mapHeight]
  );
  const totalWidthM = mapWidth * resolution;
  const totalHeightM = mapHeight * resolution;
  const hasNonZeroYaw = isRotatedMap({ originYaw: backendMap?.originYaw });

  const canvasWidth = 600;
  const canvasHeight = Math.round((mapHeight / mapWidth) * canvasWidth);

  // Coordinate mapping from metric [map frame] to % (0-100)
  const metricToPct = useCallback((x: number, y: number) => worldToPct(geometry, x, y), [geometry]);

  const pointerToMetric = useCallback((clientX: number, clientY: number) => {
    const svg = coordinateSvgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const local = point.matrixTransform(matrix.inverse());
    return pctToWorld(geometry, local.x, local.y);
  }, [geometry]);

  const startDraftDrag = (event: React.PointerEvent<SVGElement>, mode: DraftDrag['mode'], corner?: number) => {
    if (hasNonZeroYaw || !draftZonePolygon || draftZonePolygon.length !== 4 || !onDraftZonePolygonChange) return;
    event.preventDefault();
    event.stopPropagation();
    const start = pointerToMetric(event.clientX, event.clientY);
    if (!start) return;
    draftDragRef.current = { mode, corner, start, initial: draftZonePolygon.map(point => ({ ...point })) };
    draftSvgRef.current?.setPointerCapture(event.pointerId);
  };

  const handleDraftPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const drag = draftDragRef.current;
    if (!drag || !onDraftZonePolygonChange) return;
    const current = pointerToMetric(event.clientX, event.clientY);
    if (!current) return;
    const dx = current.x - drag.start.x;
    const dy = current.y - drag.start.y;
    const polygon = drag.initial;

    if (drag.mode === 'move') {
      onDraftZonePolygonChange(polygon.map(point => ({ x: point.x + dx, y: point.y + dy })));
      return;
    }

    const center = polygon.reduce((sum, point) => ({ x: sum.x + point.x / 4, y: sum.y + point.y / 4 }), { x: 0, y: 0 });
    const edgeX = { x: polygon[1].x - polygon[0].x, y: polygon[1].y - polygon[0].y };
    const edgeY = { x: polygon[3].x - polygon[0].x, y: polygon[3].y - polygon[0].y };
    const width = Math.hypot(edgeX.x, edgeX.y);
    const height = Math.hypot(edgeY.x, edgeY.y);
    const axisX = { x: edgeX.x / width, y: edgeX.y / width };
    const axisY = { x: edgeY.x / height, y: edgeY.y / height };

    if (drag.mode === 'rotate') {
      const angle = Math.atan2(current.y - center.y, current.x - center.x) - Math.PI / 2;
      const halfW = width / 2;
      const halfH = height / 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      onDraftZonePolygonChange([
        { x: center.x + cos * -halfW - sin * -halfH, y: center.y + sin * -halfW + cos * -halfH },
        { x: center.x + cos * halfW - sin * -halfH, y: center.y + sin * halfW + cos * -halfH },
        { x: center.x + cos * halfW - sin * halfH, y: center.y + sin * halfW + cos * halfH },
        { x: center.x + cos * -halfW - sin * halfH, y: center.y + sin * -halfW + cos * halfH }
      ]);
      return;
    }

    const corner = drag.corner ?? 0;
    const anchor = polygon[(corner + 2) % 4];
    const delta = { x: current.x - anchor.x, y: current.y - anchor.y };
    const nextWidth = Math.max(0.2, Math.abs(delta.x * axisX.x + delta.y * axisX.y));
    const nextHeight = Math.max(0.2, Math.abs(delta.x * axisY.x + delta.y * axisY.y));
    const signX = corner === 0 || corner === 3 ? -1 : 1;
    const signY = corner === 0 || corner === 1 ? -1 : 1;
    const nextCenter = {
      x: anchor.x + axisX.x * signX * nextWidth / 2 + axisY.x * signY * nextHeight / 2,
      y: anchor.y + axisX.y * signX * nextWidth / 2 + axisY.y * signY * nextHeight / 2
    };
    onDraftZonePolygonChange([
      { x: nextCenter.x - axisX.x * nextWidth / 2 - axisY.x * nextHeight / 2, y: nextCenter.y - axisX.y * nextWidth / 2 - axisY.y * nextHeight / 2 },
      { x: nextCenter.x + axisX.x * nextWidth / 2 - axisY.x * nextHeight / 2, y: nextCenter.y + axisX.y * nextWidth / 2 - axisY.y * nextHeight / 2 },
      { x: nextCenter.x + axisX.x * nextWidth / 2 + axisY.x * nextHeight / 2, y: nextCenter.y + axisX.y * nextWidth / 2 + axisY.y * nextHeight / 2 },
      { x: nextCenter.x - axisX.x * nextWidth / 2 + axisY.x * nextHeight / 2, y: nextCenter.y - axisX.y * nextWidth / 2 + axisY.y * nextHeight / 2 }
    ]);
  };

  const startMarkerDrag = (event: React.PointerEvent<HTMLDivElement>, marker: MarkerDrag['marker']) => {
    if (hasNonZeroYaw) return;
    event.preventDefault();
    event.stopPropagation();
    markerDragRef.current = { pointerId: event.pointerId, marker };
    if (marker === 'endpoint' && draftEndpointPosition) {
      lastValidEndpointPosRef.current = draftEndpointPosition;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleMarkerPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = markerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const pointerPosition = pointerToMetric(event.clientX, event.clientY);
    if (!pointerPosition) return;
    const position = {
      x: Math.max(originX, Math.min(originX + totalWidthM, pointerPosition.x)),
      y: Math.max(originY, Math.min(originY + totalHeightM, pointerPosition.y))
    };
    if (drag.marker === 'robot') {
      if (robotPose) onRobotPoseChange?.({ ...robotPose, x: position.x, y: position.y });
    } else if (drag.marker === 'endpoint-yaw') {
      if (!draftEndpointPosition) return;
      const newYaw = yawFromWorldVector(pointerPosition.x - draftEndpointPosition.x, pointerPosition.y - draftEndpointPosition.y, 0.05);
      if (newYaw !== null) onDraftEndpointYawChange?.(Number(newYaw.toFixed(2)));
    } else {
      onDraftEndpointPositionChange?.(position);
    }
  };

  const finishMarkerDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (markerDragRef.current?.pointerId !== event.pointerId) return;
    const marker = markerDragRef.current.marker;
    markerDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);

    // Validate if the dropped endpoint is in the white area
    if (marker === 'endpoint' && draftEndpointPosition) {
      const val = validateEndpointPlacement(geometry, mapPixelBuffer ?? null, clearanceField, draftEndpointPosition.x, draftEndpointPosition.y, isVI);
      if (!val.valid) {
        if (lastValidEndpointPosRef.current) {
          onDraftEndpointPositionChange?.(lastValidEndpointPosRef.current);
        }
        if (onToast) {
          onToast(val.message || (isVI ? '⚠️ Vị trí không hợp lệ: Điểm chỉ được đặt trong khu vực màu trắng!' : '⚠️ Invalid waypoint position!'));
        }
      } else {
        lastValidEndpointPosRef.current = draftEndpointPosition;
      }
    }
  };

  const startPoseDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (hasNonZeroYaw || !onDraftPoseChange) return;
    event.preventDefault();
    event.stopPropagation();
    const start = pointerToMetric(event.clientX, event.clientY);
    if (!start) return;
    poseDragRef.current = { pointerId: event.pointerId, start };
    event.currentTarget.setPointerCapture(event.pointerId);
    onDraftPoseChange({ x: start.x, y: start.y, yaw: draftPose?.yaw ?? 0 });
  };

  const handlePoseDragMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = poseDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !onDraftPoseChange) return;
    const current = pointerToMetric(event.clientX, event.clientY);
    if (!current) return;
    const yaw = yawFromWorldVector(current.x - drag.start.x, current.y - drag.start.y, 0.05);
    if (yaw !== null) onDraftPoseChange({ x: drag.start.x, y: drag.start.y, yaw });
  };

  const finishPoseDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (poseDragRef.current?.pointerId !== event.pointerId) return;
    poseDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  // Click on canvas for measurement or nav goal
  const handleCanvasClick = (e: React.MouseEvent) => {
    if (hasNonZeroYaw) {
      if (onToast) onToast('⚠️ Bản đồ có originYaw ≠ 0 chưa được hỗ trợ thao tác trực tiếp.');
      return;
    }
    const metric = pointerToMetric(e.clientX, e.clientY);
    if (!metric) return;
    const metricX = metric.x;
    const metricY = metric.y;

    // Khi đang thêm điểm đến (draft endpoint), click vào bất kỳ đâu trên bản đồ sẽ di chuyển điểm đến vị trí đó
    if (draftEndpointPosition && onDraftEndpointPositionChange) {
      const val = validateEndpointPlacement(geometry, mapPixelBuffer ?? null, clearanceField, metricX, metricY, isVI);
      if (!val.valid) {
        if (onToast) onToast(val.message || (isVI ? '⚠️ Vị trí không hợp lệ: Điểm chỉ được đặt trong khu vực màu trắng!' : '⚠️ Invalid waypoint position!'));
        return;
      }
      lastValidEndpointPosRef.current = { x: metricX, y: metricY };
      onDraftEndpointPositionChange({ x: metricX, y: metricY });
      return;
    }

    // Keep a new-zone draft active when the user clicks elsewhere to continue adjusting it.
    // Clicking elsewhere while editing a saved zone still closes that editor.
    if (!draftZonePolygon || selectedZoneId !== null) onSelectBackendZone?.(null);
    if (!draftEndpointPosition && selectedEndpointId !== null) onSelectBackendEndpoint?.(null as any);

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
    return robotPose ? metricToPct(robotPose.x, robotPose.y) : null;
  }, [robotPose?.x, robotPose?.y, metricToPct]);
  const isRobotLocked = isReadOnly || isRobotLive;

  const planPct = useMemo(() => {
    if (!robotPlan || robotPlan.length < 2) return null;
    return robotPlan.map(point => metricToPct(point.x, point.y));
  }, [robotPlan, metricToPct]);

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
      <svg
        ref={coordinateSvgRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      />
      {hasNonZeroYaw && (
        <div className="absolute top-3 left-3 right-3 z-30 rounded-xl border border-amber-300 bg-amber-50/95 p-3 text-xs text-amber-900 shadow-md backdrop-blur-xs">
          <p className="font-bold">⚠️ Bản đồ có góc xoay gốc (originYaw = {backendMap?.originYaw} rad):</p>
          <p className="mt-0.5 text-[11px]">
            Hệ thống hiện tại yêu cầu bản đồ chính thức có originYaw = 0 rad để đảm bảo độ chính xác điều hướng 2D. Các thao tác chỉnh sửa vị trí trên bản đồ xoay tạm thời bị vô hiệu hóa.
          </p>
        </div>
      )}
      {/* =========================================================================
          LAYER 1: ROBOT SLAM OCCUPANCY RASTER (PGM / PNG FROM BACKEND)
          ========================================================================= */}
      {!(mapDisplayMode === 'human' && hasCustomBlueprint) && (
        <div
          className={`absolute inset-0 w-full h-full pointer-events-none select-none z-10 ${
            mapDisplayMode === 'overlay' ? 'opacity-55' : 'opacity-100'
          }`}
        >
          {mapRasterUrl ? (
            <img
              src={mapRasterUrl}
              alt="Bản đồ SLAM gốc của robot"
              className="w-full h-full object-fill [image-rendering:pixelated] rounded-xl shadow-inner"
            />
          ) : (
            <div className="w-full h-full bg-slate-50 flex items-center justify-center text-slate-400 font-mono text-xs rounded-xl">
              Đang tải ảnh quét SLAM từ Backend...
            </div>
          )}
        </div>
      )}

      {safeAreaUrl && mapDisplayMode !== 'human' && (
        <img
          src={safeAreaUrl}
          alt={isVI ? 'Vùng an toàn đặt điểm đích' : 'Endpoint safe area'}
          data-testid="safe-area-overlay"
          className="absolute inset-0 w-full h-full object-fill [image-rendering:pixelated] rounded-xl pointer-events-none select-none z-[11]"
        />
      )}

      {/* =========================================================================
          LAYER 2: ARCHITECTURAL HUMAN VECTOR FLOORPLAN / ROBOT OVERLAYS
          ========================================================================= */}
      <ClassroomHumanCanvasLayer
        backendMap={backendMap}
        catalogItem={activeCatalog}
        mapRasterUrl={mapRasterUrl}
        mapPixelBuffer={mapPixelBuffer}
        blueprintOverride={customBlueprint}
        backendZones={backendZones}
        backendEndpoints={backendEndpoints}
        selectedZoneId={selectedZoneId}
        onSelectZone={onSelectBackendZone}
        selectedEndpointId={selectedEndpointId}
        editingEndpointId={isReadOnly ? null : selectedEndpointId}
        onSelectEndpoint={onSelectBackendEndpoint}
        showFurniture={showFurniture}
        showDimensions={showDimensions && !isReadOnly}
        showZones={showZones}
        showEndpoints={showEndpoints}
        isRobotModeOnly={mapDisplayMode === 'slam'}
        isOverlayMode={mapDisplayMode === 'overlay'}
        mapRotation={mapRotation}
        isInteractive
      />

      {(() => {
        if (!draftEndpointPosition) return null;
        const isDraftEndpointValid = !mapPixelBuffer || validateEndpointPlacement(geometry, mapPixelBuffer, clearanceField, draftEndpointPosition.x, draftEndpointPosition.y, isVI).valid;
        return (
          <div
            className="absolute z-[60] -translate-x-1/2 -translate-y-1/2 touch-none select-none"
            style={{ left: `${metricToPct(draftEndpointPosition.x, draftEndpointPosition.y).x}%`, top: `${metricToPct(draftEndpointPosition.x, draftEndpointPosition.y).y}%` }}
            onClick={(event) => event.stopPropagation()}
          >
            {/* Orientation Pointer & Drag Handle */}
            <div
              className="absolute top-1/2 left-1/2 pointer-events-none"
              style={{
                transform: `rotate(${arrowRotationDeg(draftEndpointYaw)}deg)`,
                transformOrigin: '0 0'
              }}
            >
              {/* Direction Line */}
              <div
                className={`absolute left-0 top-0 h-1 rounded-full shadow-sm transition-colors ${
                  isDraftEndpointValid ? 'bg-rose-500' : 'bg-red-500'
                }`}
                style={{ width: '42px', transform: 'translateY(-50%)' }}
              />
              {/* Arrowhead */}
              <div
                className={`absolute w-0 h-0 border-y-[6px] border-y-transparent shadow-sm transition-colors ${
                  isDraftEndpointValid ? 'border-l-[10px] border-l-rose-500' : 'border-l-[10px] border-l-red-500'
                }`}
                style={{ left: '42px', top: '0', transform: 'translateY(-50%)' }}
              />
              {/* Interactive Yaw Rotate Handle */}
              <div
                className="absolute pointer-events-auto cursor-grab active:cursor-grabbing hover:scale-125 transition-transform"
                style={{ left: '52px', top: '0', transform: 'translate(-50%, -50%)' }}
                onPointerDown={(event) => startMarkerDrag(event, 'endpoint-yaw')}
                onPointerMove={handleMarkerPointerMove}
                onPointerUp={finishMarkerDrag}
                onPointerCancel={finishMarkerDrag}
                title={isVI ? "Kéo để xoay hướng điểm đến (Yaw)" : "Drag to rotate heading"}
              >
                <div className={`w-7 h-7 rounded-full bg-white border-2 shadow-lg flex items-center justify-center transition-colors ${
                  isDraftEndpointValid ? 'border-rose-600 text-rose-600 ring-2 ring-rose-200' : 'border-red-600 text-red-600 ring-2 ring-red-200'
                }`}>
                  <Compass className="w-4 h-4 animate-spin-slow" />
                </div>
              </div>
            </div>

            {/* Center Position Handle (Drag to move position) */}
            <div
              className="relative cursor-grab active:cursor-grabbing z-10"
              onPointerDown={(event) => startMarkerDrag(event, 'endpoint')}
              onPointerMove={handleMarkerPointerMove}
              onPointerUp={finishMarkerDrag}
              onPointerCancel={finishMarkerDrag}
              title={isDraftEndpointValid
                ? (isVI ? "Kéo điểm đến tới vị trí mong muốn" : "Drag waypoint to desired position")
                : (isVI ? "Vị trí không hợp lệ (ngoài vùng trắng)" : "Invalid position (outside white area)")
              }
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-white text-white shadow-xl ring-2 transition-colors ${
                isDraftEndpointValid ? 'bg-rose-600 ring-rose-300' : 'bg-red-600 ring-red-400 animate-pulse'
              }`}>
                <MapPin className="h-5 w-5" />
              </span>
            </div>

            {/* Endpoint Name & Heading Badge */}
            <div className={`absolute left-1/2 top-11 -translate-x-1/2 whitespace-nowrap rounded-lg px-2.5 py-1 text-center shadow-lg border pointer-events-none transition-colors ${
              isDraftEndpointValid ? 'bg-white/95 border-slate-200' : 'bg-red-50/95 border-red-300'
            }`}>
              <div className={`text-[11px] font-bold leading-tight ${isDraftEndpointValid ? 'text-slate-800' : 'text-red-700'}`}>
                {isDraftEndpointValid ? draftEndpointLabel : (isVI ? '⚠️ Ngoài vùng trắng' : '⚠️ Outside white area')}
              </div>
              <div className={`text-[9px] font-semibold leading-tight ${isDraftEndpointValid ? 'text-rose-600' : 'text-red-500'}`}>
                {((draftEndpointYaw * 180 / Math.PI + 360) % 360).toFixed(0)}° ({draftEndpointYaw.toFixed(2)} rad)
              </div>
            </div>
          </div>
        );
      })()}

      {draftZonePolygon && draftZonePolygon.length === 4 && (
        <svg
          ref={draftSvgRef}
          className="absolute inset-0 w-full h-full z-40 overflow-visible pointer-events-none"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          onClick={(event) => event.stopPropagation()}
          onPointerMove={handleDraftPointerMove}
          onPointerUp={(event) => {
            draftDragRef.current = null;
            if (draftSvgRef.current?.hasPointerCapture(event.pointerId)) draftSvgRef.current.releasePointerCapture(event.pointerId);
          }}
          onPointerCancel={() => { draftDragRef.current = null; }}
        >
          {(() => {
            const points = draftZonePolygon.map(point => metricToPct(point.x, point.y));
            const center = points.reduce((sum, point) => ({ x: sum.x + point.x / 4, y: sum.y + point.y / 4 }), { x: 0, y: 0 });
            const topMid = { x: (points[2].x + points[3].x) / 2, y: (points[2].y + points[3].y) / 2 };
            const rotateHandle = { x: topMid.x + (topMid.x - center.x) * 0.28, y: topMid.y + (topMid.y - center.y) * 0.28 };
            const polygonText = points.map(point => `${point.x},${point.y}`).join(' ');
            return (
              <g>
                <polygon
                  points={polygonText}
                  fill="rgba(14, 165, 233, 0.18)"
                  stroke="#0284C7"
                  strokeWidth="0.42"
                  strokeDasharray="1.2 0.55"
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(event) => startDraftDrag(event, 'move')}
                  onMouseDown={(event) => event.stopPropagation()}
                  onClick={(event) => event.stopPropagation()}
                />
                <line x1={topMid.x} y1={topMid.y} x2={rotateHandle.x} y2={rotateHandle.y} stroke="#0284C7" strokeWidth="0.3" className="pointer-events-none" />
                <circle
                  cx={rotateHandle.x}
                  cy={rotateHandle.y}
                  r="1.35"
                  fill="#FFFFFF"
                  stroke="#0284C7"
                  strokeWidth="0.45"
                  className="pointer-events-auto cursor-alias"
                  onPointerDown={(event) => startDraftDrag(event, 'rotate')}
                  onMouseDown={(event) => event.stopPropagation()}
                  onClick={(event) => event.stopPropagation()}
                />
                {points.map((point, index) => (
                  <circle
                    key={index}
                    cx={point.x}
                    cy={point.y}
                    r="1.15"
                    fill="#FFFFFF"
                    stroke="#0284C7"
                    strokeWidth="0.45"
                    className="pointer-events-auto cursor-nwse-resize"
                    onPointerDown={(event) => startDraftDrag(event, 'resize', index)}
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                  />
                ))}
                <g transform={`translate(${center.x}, ${center.y})`} className="pointer-events-none">
                  <rect x="-5.5" y="-1.4" width="11" height="2.8" rx="0.7" fill="#FFFFFF" stroke="#0284C7" strokeWidth="0.25" />
                  <text y="0.35" fill="#0369A1" fontSize="0.85" fontWeight="700" textAnchor="middle">{draftZoneLabel}</text>
                </g>
              </g>
            );
          })()}
        </svg>
      )}

      {/* Keep endpoint hit areas above an active zone editor so endpoints remain selectable. */}
      {!isReadOnly && showEndpoints && backendEndpoints.filter(endpoint => endpoint.endpointId !== selectedEndpointId).map(endpoint => {
        const position = metricToPct(endpoint.x, endpoint.y);
        return (
          <button
            key={`endpoint-hit-${endpoint.endpointId}`}
            type="button"
            className="absolute z-50 h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-transparent"
            style={{ left: `${position.x}%`, top: `${position.y}%` }}
            onPointerDown={event => event.stopPropagation()}
            onMouseDown={event => event.stopPropagation()}
            onClick={event => {
              event.stopPropagation();
              onSelectBackendEndpoint?.(endpoint.endpointId);
            }}
            title={endpoint.name}
            aria-label={`Chọn endpoint ${endpoint.name}`}
          />
        );
      })}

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
          LAYER 3B: NAV2 GLOBAL PLAN THE ROBOT IS FOLLOWING (TELEMETRY)
          ========================================================================= */}
      {planPct && (
        <>
          <svg className="absolute inset-0 w-full h-full pointer-events-none select-none z-[25] overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline
              points={planPct.map(point => `${point.x},${point.y}`).join(' ')}
              fill="none"
              stroke="#0EA5E9"
              strokeWidth="3"
              strokeDasharray="6 4"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div
            className="absolute z-[26] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{ left: `${planPct[planPct.length - 1].x}%`, top: `${planPct[planPct.length - 1].y}%` }}
            title="Đích Nav2"
          >
            <span className="block w-3 h-3 rounded-full bg-sky-500 ring-4 ring-sky-200 shadow" />
          </div>
        </>
      )}

      {/* =========================================================================
          LAYER 3.5: ALERT LOCATION SNAPSHOTS (distinct from live robot)
          ========================================================================= */}
      {(alertMarkers || []).map(marker => {
        const pct = metricToPct(marker.x, marker.y);
        const sev = (marker.severity || '').toUpperCase();
        const tone = sev === 'CRITICAL' || sev === 'DANGER'
          ? 'bg-rose-600 ring-rose-200'
          : sev === 'HIGH'
          ? 'bg-orange-500 ring-orange-200'
          : sev === 'WARNING'
          ? 'bg-amber-500 ring-amber-200'
          : 'bg-sky-600 ring-sky-200';
        const label = marker.zoneName
          ? (isVI ? `Khu vực robot ghi nhận: ${marker.zoneName}` : `Robot-recorded area: ${marker.zoneName}`)
          : (marker.title || `Alert #${marker.id}`);
        return (
          <button
            key={`alert-marker-${marker.id}`}
            type="button"
            className="absolute z-[28] -translate-x-1/2 -translate-y-1/2 pointer-events-auto cursor-pointer"
            style={{ left: `${pct.x}%`, top: `${pct.y}%` }}
            title={label}
            onClick={(event) => {
              event.stopPropagation();
              onAlertMarkerClick?.(marker.id);
            }}
          >
            <span className={`block w-3.5 h-3.5 rounded-sm rotate-45 shadow ring-4 ${tone}`} />
          </button>
        );
      })}

      {/* =========================================================================
          LAYER 4: REAL-TIME ROBOT POSE & HEADING (LIDAR CARRIER)
          ========================================================================= */}
      {robotPose && robotPct && <div
        className={`absolute z-30 -translate-x-1/2 -translate-y-1/2 ${isRobotLocked ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing touch-none'}`}
        style={{
          left: `${robotPct.x}%`,
          top: `${robotPct.y}%`,
        }}
        onPointerDown={isRobotLocked ? undefined : (event) => startMarkerDrag(event, 'robot')}
        onPointerMove={isRobotLocked ? undefined : handleMarkerPointerMove}
        onPointerUp={isRobotLocked ? undefined : finishMarkerDrag}
        onPointerCancel={isRobotLocked ? undefined : finishMarkerDrag}
        onClick={(event) => event.stopPropagation()}
        title={isRobotLive ? 'Vị trí robot thực (telemetry)' : isReadOnly ? 'Vị trí robot' : 'Kéo để di chuyển robot'}
      >
        <div className="relative flex items-center justify-center">
          {/* Pulsing Lidar Aura */}
          <span className="absolute w-10 h-10 rounded-full bg-sky-500/20 animate-ping" />
          
          {/* Heading Compass Indicator */}
          <div 
            className="w-8 h-8 rounded-full bg-gradient-to-tr from-sky-600 to-blue-500 p-0.5 shadow-lg shadow-sky-500/30 flex items-center justify-center transition-transform"
            style={{ transform: `rotate(${robotMarkerRotationDeg(robotPose.heading)}deg)` }}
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
      </div>}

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
          LAYER 5B: DIRECT GOAL / INITIAL POSE PICKER (POSE + HEADING ARROW)
          ========================================================================= */}
      {activeGoalPose && <PoseArrow pose={activeGoalPose} pct={metricToPct(activeGoalPose.x, activeGoalPose.y)} color="#E11D48" label="Mục tiêu đang chạy" />}
      {poseTool !== 'none' && draftPose && (
        <PoseArrow
          pose={draftPose}
          pct={metricToPct(draftPose.x, draftPose.y)}
          color={poseTool === 'goal' ? '#0284C7' : '#7C3AED'}
          label={poseTool === 'goal' ? 'Đích mới' : 'Vị trí ban đầu'}
        />
      )}
      {poseTool !== 'none' && !hasNonZeroYaw && onDraftPoseChange && (
        <div
          className="absolute inset-0 z-[55] cursor-crosshair touch-none"
          onPointerDown={startPoseDrag}
          onPointerMove={handlePoseDragMove}
          onPointerUp={finishPoseDrag}
          onPointerCancel={finishPoseDrag}
          onMouseDown={event => event.stopPropagation()}
          onClick={event => event.stopPropagation()}
          title="Nhấp để chọn vị trí, giữ và kéo để chọn hướng"
        />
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

const PoseArrow: React.FC<{ pose: PickedPose; pct: { x: number; y: number }; color: string; label: string }> = ({ pose, pct, color, label }) => (
  <div className="absolute z-[45] pointer-events-none" style={{ left: `${pct.x}%`, top: `${pct.y}%` }}>
    <div className="absolute left-0 top-0" style={{ transform: `rotate(${arrowRotationDeg(pose.yaw)}deg)`, transformOrigin: '0 0' }}>
      <div className="absolute left-0 top-0 h-1 rounded-full" style={{ width: '34px', transform: 'translateY(-50%)', background: color }} />
      <div className="absolute w-0 h-0 border-y-[6px] border-y-transparent border-l-[10px]" style={{ left: '34px', top: 0, transform: 'translateY(-50%)', borderLeftColor: color }} />
    </div>
    <span className="absolute block h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow" style={{ background: color }} />
    <span className="absolute left-0 top-3 -translate-x-1/2 whitespace-nowrap rounded-md border bg-white/95 px-1.5 py-0.5 font-mono text-[10px] font-bold shadow" style={{ borderColor: color, color }}>
      {label} [{pose.x.toFixed(2)}, {pose.y.toFixed(2)}, {(pose.yaw * 180 / Math.PI).toFixed(0)}°]
    </span>
  </div>
);
