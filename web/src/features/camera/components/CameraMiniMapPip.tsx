import React, { useEffect, useMemo, useState } from 'react';
import { Compass, Map as MapIcon, Minimize2, Maximize2 } from 'lucide-react';
import { mappingApi } from '../../../services/mappingApi';
import {
  BLUEPRINT_UPDATED_EVENT,
  BlueprintDocumentV1,
  hasDrawableBlueprintContent,
  mapBlueprintApi,
} from '../../../services/mapBlueprintApi';
import { useHouseMaps } from '../../mapping/hooks/useHouseMaps';
import { isInsideMap, isRotatedMap, robotMarkerRotationDeg, worldToPct } from '../../mapping/mapGeometry';
import { loadMapImageData, MapPixelBuffer } from '../../mapping/utils/mapOccupancy';
import { cleanAndStraightenSlamRaster } from '../../mapping/utils/blueprintGeometry';
import { CustomBlueprintSvgLayer } from '../../mapping/components/CustomBlueprintSvgLayer';

export interface CameraMiniMapPipProps {
  houseId: number | null;
  pose: { x: number; y: number; yaw: number } | null;
  online: boolean;
  lang: 'vi' | 'en';
  variant?: 'card' | 'overlay';
}

/**
 * Compact collapsible 2D mini-map showing the House Active Map (straightened 2D blueprint when
 * saved, otherwise raw SLAM raster) together with the Robot's live position and heading arrow.
 * Defaults to a standalone light card (`variant="card"`) outside the camera viewport, with
 * `variant="overlay"` retained as an optional floating overlay layout.
 */
export const CameraMiniMapPip: React.FC<CameraMiniMapPipProps> = ({
  houseId,
  pose,
  online,
  lang,
  variant = 'card',
}) => {
  const vi = lang === 'vi';
  const [collapsed, setCollapsed] = useState(false);
  const { activeMap, maps, loaded } = useHouseMaps(houseId, houseId !== null);
  const displayMap = activeMap ?? maps[0] ?? null;
  const mapId = displayMap?.mapId ?? null;

  const [rasterUrl, setRasterUrl] = useState<string | null>(null);
  const [pixelBuffer, setPixelBuffer] = useState<MapPixelBuffer | null>(null);
  const [blueprint, setBlueprint] = useState<BlueprintDocumentV1 | null>(null);
  const [loadingMap, setLoadingMap] = useState(false);

  useEffect(() => {
    if (!mapId) {
      setRasterUrl(null);
      setPixelBuffer(null);
      setLoadingMap(false);
      return;
    }
    let cancelled = false;
    let createdUrl: string | null = null;
    setLoadingMap(true);

    mappingApi
      .getMapImageBlobUrl(mapId)
      .then(async (url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setRasterUrl(url);
        const buf = await loadMapImageData(url);
        if (!cancelled) {
          setPixelBuffer(buf);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRasterUrl(null);
          setPixelBuffer(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMap(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [mapId]);

  useEffect(() => {
    if (!houseId || !mapId) {
      setBlueprint(null);
      return;
    }
    const controller = new AbortController();
    mapBlueprintApi
      .getAppliedBlueprintCached(houseId, mapId, controller.signal)
      .then((doc) => {
        if (!controller.signal.aborted) setBlueprint(doc);
      })
      .catch(() => {
        if (!controller.signal.aborted) setBlueprint(null);
      });

    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ mapId?: number; appliedDoc?: BlueprintDocumentV1 | null }>).detail;
      if (detail?.mapId === mapId) {
        setBlueprint(detail.appliedDoc ?? null);
      }
    };
    window.addEventListener(BLUEPRINT_UPDATED_EVENT, onUpdated);
    return () => {
      controller.abort();
      window.removeEventListener(BLUEPRINT_UPDATED_EVENT, onUpdated);
    };
  }, [houseId, mapId]);

  const cleanSlamWalls = blueprint?.editorPrefs?.cleanSlamWalls !== false;
  const cleanedSlam = useMemo(() => {
    if (!pixelBuffer || !cleanSlamWalls) return null;
    if (!blueprint) return null;
    return cleanAndStraightenSlamRaster(pixelBuffer, {
      interiorObstacleOpacity: blueprint.editorPrefs?.interiorObstacleOpacity ?? 20,
      hiddenWallIds: blueprint.editorPrefs?.hiddenSlamWallIds,
      spurTrimPx: blueprint.editorPrefs?.wallSpurTrimPx ?? 0,
      erasedPixels: blueprint.editorPrefs?.erasedSlamPixels,
    });
  }, [pixelBuffer, blueprint, cleanSlamWalls]);

  const resolvedRasterUrl = (cleanSlamWalls && cleanedSlam?.dataUrl) || rasterUrl;
  const showBlueprintSvg = Boolean(blueprint && hasDrawableBlueprintContent(blueprint));

  const robotMarker = useMemo(() => {
    if (!displayMap || !pose) return null;
    if (!Number.isFinite(pose.x) || !Number.isFinite(pose.y) || !Number.isFinite(pose.yaw)) return null;
    if (isRotatedMap(displayMap)) return null;
    const inside = isInsideMap(displayMap, pose.x, pose.y);
    const pct = worldToPct(displayMap, pose.x, pose.y);
    const clampedX = Math.max(2, Math.min(98, pct.x));
    const clampedY = Math.max(2, Math.min(98, pct.y));
    return {
      pctX: clampedX,
      pctY: clampedY,
      inside,
      rotationDeg: robotMarkerRotationDeg(pose.yaw),
    };
  }, [displayMap, pose]);

  const telemetryHint = !online
    ? (vi ? 'Robot ngoại tuyến' : 'Robot offline')
    : robotMarker
      ? (robotMarker.inside
          ? (vi ? 'Đang theo dõi vị trí' : 'Tracking live pose')
          : (vi ? 'Vị trí ngoài khung bản đồ' : 'Outside map bounds'))
      : (vi ? 'Đang chờ tọa độ robot' : 'Waiting for robot pose');

  const mapCanvasContent = (
    <>
      {!houseId || (loaded && !displayMap) ? (
        <div
          className={`flex h-24 items-center justify-center rounded-xl border border-dashed px-2 text-center text-[10px] font-medium ${
            variant === 'card'
              ? 'border-slate-200 bg-slate-50 text-slate-400'
              : 'border-white/15 bg-slate-900/70 text-slate-400'
          }`}
        >
          {vi ? 'Chưa có bản đồ khả dụng' : 'No map available'}
        </div>
      ) : (
        <div
          className={`relative overflow-hidden rounded-xl border map-paper mx-auto ${
            variant === 'card' ? 'border-slate-200/90 shadow-2xs w-full' : 'border-white/10 w-full'
          }`}
          style={{
            aspectRatio: displayMap && displayMap.width > 0 && displayMap.height > 0
              ? `${displayMap.width} / ${displayMap.height}`
              : '4 / 3',
            maxHeight: variant === 'card' ? '210px' : '140px',
            maxWidth: variant === 'card' && displayMap && displayMap.width > 0 && displayMap.height > 0
              ? `${Math.round((210 * displayMap.width) / displayMap.height)}px`
              : undefined,
          }}
        >
          {loadingMap && !resolvedRasterUrl ? (
            <div className="h-full w-full animate-shimmer" />
          ) : (
            <>
              {resolvedRasterUrl && (
                <img
                  src={resolvedRasterUrl}
                  alt={displayMap?.mapName || 'Mini-map'}
                  className="h-full w-full object-fill"
                  style={{
                    imageRendering: cleanSlamWalls ? 'auto' : 'pixelated',
                  }}
                />
              )}
              {showBlueprintSvg && blueprint && displayMap && (
                <CustomBlueprintSvgLayer
                  blueprint={blueprint}
                  mapWidth={displayMap.width}
                  mapHeight={displayMap.height}
                  resolution={displayMap.resolution}
                  showFurniture={true}
                  showRoomAreas={false}
                  interactive={false}
                  isVI={vi}
                />
              )}
            </>
          )}

          {/* Live Robot Position Marker + Heading Arrow */}
          {robotMarker && (
            <div
              data-testid="camera-minimap-robot"
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${robotMarker.pctX}%`,
                top: `${robotMarker.pctY}%`,
              }}
            >
              <span className="absolute -inset-2 rounded-full bg-sky-500/30 animate-ping" />
              <div
                className="relative flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-sky-600 shadow-md"
                style={{ transform: `rotate(${robotMarker.rotationDeg}deg)` }}
              >
                {/* Heading pointer tip pointing UP before rotation (matches robotMarkerRotationDeg convention) */}
                <span className="block h-0 w-0 border-x-[4px] border-b-[7px] border-x-transparent border-b-white -translate-y-[1px]" />
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );

  if (variant === 'card') {
    return (
      <section
        aria-label={vi ? 'Bản đồ 2D trực tiếp' : 'Live 2D map'}
        data-testid="camera-minimap-pip"
        className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-2xs select-none space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 border border-sky-100">
              <MapIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs font-extrabold text-slate-900 truncate">
                  {vi ? 'Bản đồ 2D vị trí Robot' : 'Live Robot 2D Map'}
                </h2>
                {displayMap && (
                  <span className="hidden sm:inline-block truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 max-w-[130px]">
                    {displayMap.mapName}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-slate-500">
                <Compass className={`h-3 w-3 shrink-0 ${online && robotMarker ? 'text-sky-600' : 'text-slate-400'}`} />
                <span className="truncate">{telemetryHint}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            data-testid={collapsed ? 'camera-minimap-expand' : 'camera-minimap-collapse'}
            aria-label={collapsed ? (vi ? 'Mở bản đồ nhỏ' : 'Expand map') : (vi ? 'Thu gọn bản đồ nhỏ' : 'Collapse map')}
            title={collapsed ? (vi ? 'Mở bản đồ 2D' : 'Show 2D map') : (vi ? 'Thu gọn bản đồ 2D' : 'Collapse 2D map')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            {collapsed ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
          </button>
        </div>

        {!collapsed && (
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-2.5 flex items-center justify-center">
            {mapCanvasContent}
          </div>
        )}
      </section>
    );
  }

  if (collapsed) {
    return (
      <div className="absolute bottom-3 right-3 z-30">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          data-testid="camera-minimap-expand"
          aria-label={vi ? 'Mở bản đồ nhỏ' : 'Show mini-map'}
          className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/85 px-3 py-1.5 text-[11px] font-bold text-white shadow-lg backdrop-blur-md transition hover:bg-slate-800/95 cursor-pointer"
        >
          <MapIcon className="h-3.5 w-3.5 text-sky-400" />
          <span>{vi ? 'Bản đồ nhỏ' : 'Mini-map'}</span>
          <Maximize2 className="h-3 w-3 text-slate-400" />
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="camera-minimap-pip"
      className="absolute bottom-3 right-3 z-30 w-44 sm:w-52 overflow-hidden rounded-2xl border border-white/15 bg-slate-950/85 shadow-2xl backdrop-blur-md select-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-2.5 py-1.5 text-[11px] text-white">
        <div className="flex min-w-0 items-center gap-1.5">
          <MapIcon className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="truncate font-bold">
            {displayMap ? displayMap.mapName : (vi ? 'Bản đồ nhỏ' : 'Mini-map')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          data-testid="camera-minimap-collapse"
          aria-label={vi ? 'Thu gọn bản đồ nhỏ' : 'Collapse mini-map'}
          title={vi ? 'Thu gọn bản đồ nhỏ' : 'Collapse mini-map'}
          className="rounded-lg p-1 text-slate-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <Minimize2 className="h-3 w-3" />
        </button>
      </div>

      {/* Body */}
      <div className="p-2">
        {mapCanvasContent}

        {/* Footer telemetry hint */}
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-300">
          <span className="flex items-center gap-1 truncate">
            <Compass className="h-3 w-3 shrink-0 text-sky-400" />
            {telemetryHint}
          </span>
        </div>
      </div>
    </div>
  );
};
