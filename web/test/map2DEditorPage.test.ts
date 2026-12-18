import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  buildScreenAlignedRectPolygon,
  cleanAndStraightenSlamRaster,
  computePolygonAreaM2,
  computeSegmentLengthM,
  estimateDominantWallAngleDeg,
  isPointInPolygon,
  lockScreenAxisPoint,
  snapBlueprintPoint,
} from '../src/features/mapping/utils/blueprintGeometry.ts';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ClassroomHumanCanvasLayer,
  computeMapLabelScale,
  formatEndpointTypeText,
} from '../src/features/mapping/components/ClassroomHumanCanvasLayer.tsx';
import { FURNITURE_CATALOG } from '../src/features/mapping/components/CustomBlueprintSvgLayer.tsx';
import { Map2DVersionHistoryModal } from '../src/features/mapping/components/Map2DVersionHistoryModal.tsx';
import {
  createEmptyBlueprintDocument,
  hasDrawableBlueprintContent,
  parseBlueprintDocument,
} from '../src/services/mapBlueprintApi.ts';
import { MapGeometry } from '../src/features/mapping/mapGeometry.ts';

const geometry: MapGeometry = {
  width: 100,
  height: 200,
  resolution: 0.05, // 5.0 m x 10.0 m
  originX: -2.5,
  originY: -5.0,
  originYaw: 0,
};

describe('Manual 2D Blueprint Geometry (1:1 SLAM alignment)', () => {
  it('computes exact metric area and segment length in 1:1 SLAM space', () => {
    // 20%..60% of 5.0m = 2.0m width; 10%..40% of 10.0m = 3.0m height -> 6.0 m²
    const rect = [
      { x: 20, y: 10 },
      { x: 60, y: 10 },
      { x: 60, y: 40 },
      { x: 20, y: 40 },
    ];
    const area = computePolygonAreaM2(rect, geometry.width, geometry.height, geometry.resolution);
    assert.ok(Math.abs(area - 6.0) < 1e-6, `Expected 6.0 m², got ${area}`);

    const len = computeSegmentLengthM(rect[0], rect[1], geometry.width, geometry.height, geometry.resolution);
    assert.ok(Math.abs(len - 2.0) < 1e-6, `Expected 2.0 m, got ${len}`);
  });

  it('builds screen-aligned rectangles under arbitrary map rotation while preserving 1:1 area', () => {
    const start = { x: 25, y: 25 };
    const end = { x: 65, y: 55 };
    const poly0 = buildScreenAlignedRectPolygon(start, end, 0, geometry);
    const area0 = computePolygonAreaM2(poly0, geometry.width, geometry.height, geometry.resolution);
    assert.ok(Math.abs(area0 - 6.0) < 1e-3);

    const polyRot = buildScreenAlignedRectPolygon(start, end, -25, geometry);
    assert.equal(polyRot.length, 4);
    assert.ok(isPointInPolygon({ x: 45, y: 40 }, polyRot));

    // Orthogonal check in physical meters
    const v1x = ((polyRot[1].x - polyRot[0].x) / 100) * geometry.width * geometry.resolution;
    const v1y = ((polyRot[1].y - polyRot[0].y) / 100) * geometry.height * geometry.resolution;
    const v2x = ((polyRot[3].x - polyRot[0].x) / 100) * geometry.width * geometry.resolution;
    const v2y = ((polyRot[3].y - polyRot[0].y) / 100) * geometry.height * geometry.resolution;
    const dot = v1x * v2x + v1y * v2y;
    assert.ok(Math.abs(dot) < 1e-3, `Expected orthogonal sides, dot product was ${dot}`);
  });

  it('snaps to nearby blueprint vertices before metric grid and supports Shift screen-axis lock', () => {
    const doc = createEmptyBlueprintDocument();
    doc.rooms.push({
      id: 'r1',
      kind: 'room',
      name: 'Phòng 1',
      points: [
        { x: 20, y: 20 },
        { x: 50, y: 20 },
        { x: 50, y: 40 },
        { x: 20, y: 40 },
      ],
      fillColor: '#dbeafe',
      strokeColor: '#1e3a8a',
      strokeWidth: 0.45,
      opacity: 0.78,
    });

    const nearVertex = snapBlueprintPoint({ x: 20.8, y: 20.3 }, doc, geometry, {
      snapEnabled: true,
      gridStepM: 0.5,
    });
    assert.equal(nearVertex.snappedTo, 'vertex');
    assert.deepEqual(nearVertex.point, { x: 20, y: 20 });

    const gridSnap = snapBlueprintPoint({ x: 81.2, y: 71.1 }, doc, geometry, {
      snapEnabled: true,
      gridStepM: 0.5,
    });
    assert.equal(gridSnap.snappedTo, 'grid');

    const locked = lockScreenAxisPoint({ x: 10, y: 10 }, { x: 50, y: 12 }, 0, geometry);
    assert.equal(locked.y, 10);
  });

  it('estimates dominant wall tilt angle from occupancy buffer', () => {
    // Construct a 64x64 raster with clear horizontal black wall lines (angle 0)
    const w = 64;
    const h = 64;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const isWall = y === 15 || y === 48;
        const val = isWall ? 0 : 254;
        const i = (y * w + x) * 4;
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
        data[i + 3] = 255;
      }
    }
    const deg = estimateDominantWallAngleDeg({ data, width: w, height: h });
    assert.ok(Math.abs(deg) <= 1.0, `Expected near 0 deg alignment, got ${deg}`);
  });
});

describe('Blueprint Document Serialization & App Wiring', () => {
  it('parses, validates and detects drawable content cleanly', () => {
    const empty = createEmptyBlueprintDocument();
    assert.equal(hasDrawableBlueprintContent(empty), false);

    empty.walls.push({
      id: 'w1',
      name: 'Tường 1',
      x1: 10,
      y1: 10,
      x2: 80,
      y2: 10,
      thickness: 0.7,
      color: '#0f172a',
    });
    const serialized = JSON.stringify(empty);
    const reparsed = parseBlueprintDocument(serialized);
    assert.ok(reparsed);
    assert.equal(reparsed.walls.length, 1);
    assert.equal(hasDrawableBlueprintContent(reparsed), true);
    assert.equal(parseBlueprintDocument('{invalid'), null);
  });

  it('wires map_2d_editor into Sidebar, Header, AppLayout and ClassroomHumanCanvasLayer', () => {
    const sidebar = readFileSync(resolve('src/layouts/MainLayout/Sidebar.tsx'), 'utf8');
    const header = readFileSync(resolve('src/layouts/MainLayout/Header.tsx'), 'utf8');
    const appLayout = readFileSync(resolve('src/layouts/MainLayout/AppLayout.tsx'), 'utf8');
    const layer = readFileSync(resolve('src/features/mapping/components/ClassroomHumanCanvasLayer.tsx'), 'utf8');
    const editorPage = readFileSync(resolve('src/features/mapping/pages/Map2DEditorPage.tsx'), 'utf8');

    assert.match(sidebar, /'map_2d_editor'/);
    assert.match(sidebar, /Chỉnh giao diện 2D/);
    assert.match(header, /case 'map_2d_editor':/);
    assert.match(appLayout, /Map2DEditorPage/);
    assert.match(appLayout, /case 'map_2d_editor':/);
    assert.match(layer, /CustomBlueprintSvgLayer/);
    assert.match(layer, /BLUEPRINT_UPDATED_EVENT/);
    assert.match(layer, /cleanAndStraightenSlamRaster/);
    assert.match(editorPage, /getMapImageBlobUrl/);
    assert.match(editorPage, /Lưu nháp/);
    assert.match(editorPage, /Áp dụng bản đồ/);

    const slamPage = readFileSync(resolve('src/features/mapping/pages/SlamStudioPage.tsx'), 'utf8');
    assert.match(slamPage, /hasCustomMap2D/);
  });

  it('squares 1:1 rectangular perimeter walls, removes exterior LiDAR noise and dims interior black obstacles by opacity', () => {
    const w = 24;
    const h = 24;
    const data = new Uint8ClampedArray(w * h * 4);
    const setPx = (x: number, y: number, v: number) => {
      const p = (y * w + x) * 4;
      data[p] = v;
      data[p + 1] = v;
      data[p + 2] = v;
      data[p + 3] = 255;
    };

    // Fill gray unknown
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) setPx(x, y, 205);
    }
    // Interior white floor x=4..19, y=4..19 with an indented alcove near top (x=5..15, y=4..5 unknown gray)
    for (let y = 4; y <= 19; y++) {
      for (let x = 4; x <= 19; x++) {
        if (y <= 6 && x >= 5 && x <= 15) continue;
        setPx(x, y, 254);
      }
    }
    // Perimeter black walls x=3..20, y=3..20 with a gap at top x=10..12, y=3 and an indented alcove wall at y=6, x=5..15
    for (let x = 3; x <= 20; x++) {
      if (x < 10 || x > 12) setPx(x, 3, 0);
      setPx(x, 20, 0);
    }
    for (let x = 5; x <= 15; x++) {
      setPx(x, 6, 0);
    }
    for (let y = 3; y <= 20; y++) {
      setPx(3, y, 0);
      setPx(20, y, 0);
    }
    // Exterior floating black LiDAR noise at top-left (0..1, 0..1)
    setPx(0, 0, 0);
    setPx(1, 0, 0);
    setPx(0, 1, 0);
    // Interior solid 4x4 black obstacle block at x=10..13, y=10..13
    for (let y = 10; y <= 13; y++) {
      for (let x = 10; x <= 13; x++) setPx(x, y, 0);
    }

    const res25 = cleanAndStraightenSlamRaster({ data, width: w, height: h }, { interiorObstacleOpacity: 25 });
    assert.ok(res25.cleanedBuffer);
    const pxAt = (buf: Uint8ClampedArray, x: number, y: number) => {
      const p = (y * w + x) * 4;
      return [buf[p], buf[p + 1], buf[p + 2]];
    };

    // Exterior noise stripped
    assert.ok(pxAt(res25.cleanedBuffer.data, 0, 0)[0] >= 240);
    // Outer perimeter corners & walls are crisp #1e293b walls
    assert.deepEqual(pxAt(res25.cleanedBuffer.data, 3, 3), [30, 41, 59]);
    assert.deepEqual(pxAt(res25.cleanedBuffer.data, 20, 3), [30, 41, 59]);
    assert.deepEqual(pxAt(res25.cleanedBuffer.data, 3, 20), [30, 41, 59]);
    assert.deepEqual(pxAt(res25.cleanedBuffer.data, 20, 20), [30, 41, 59]);
    // The real indented wall of the room at y=6, x=5..15 is straightened into a crisp #1e293b wall
    assert.deepEqual(pxAt(res25.cleanedBuffer.data, 8, 6), [30, 41, 59]);
    // True interior black obstacle (11, 11) surrounded by floor is preserved and dimmed by interiorObstacleOpacity
    const obs25 = pxAt(res25.cleanedBuffer.data, 11, 11);
    assert.ok(obs25[0] > 180 && obs25[0] < 220, `Expected dimmed interior obstacle, got ${obs25}`);

    // 0% fades interior obstacle completely to white; 100% keeps full slate intensity while walls stay #1e293b
    const res0 = cleanAndStraightenSlamRaster({ data, width: w, height: h }, { interiorObstacleOpacity: 0 });
    assert.ok(res0.cleanedBuffer);
    assert.deepEqual(pxAt(res0.cleanedBuffer.data, 3, 3), [30, 41, 59]);
    assert.deepEqual(pxAt(res0.cleanedBuffer.data, 8, 6), [30, 41, 59]);
    assert.deepEqual(pxAt(res0.cleanedBuffer.data, 11, 11), [255, 255, 255]);

    const res100 = cleanAndStraightenSlamRaster({ data, width: w, height: h }, { interiorObstacleOpacity: 100 });
    assert.ok(res100.cleanedBuffer);
    assert.deepEqual(pxAt(res100.cleanedBuffer.data, 8, 6), [30, 41, 59]);
    assert.deepEqual(pxAt(res100.cleanedBuffer.data, 11, 11), [30, 41, 59]);
  });

  it('exports 25 furniture catalog items including sofa, table, chair, bed, wc, charger and persists interiorObstacleOpacity', () => {
    assert.equal(FURNITURE_CATALOG.length, 25);
    const kinds = new Set(FURNITURE_CATALOG.map((item) => item.kind));
    for (const req of ['sofa', 'table', 'chair', 'bed', 'wc', 'charger'] as const) {
      assert.ok(kinds.has(req), `Missing furniture kind ${req}`);
    }

    const doc = createEmptyBlueprintDocument({ interiorObstacleOpacity: 40 });
    assert.equal(hasDrawableBlueprintContent(doc), false);
    const reparsed = parseBlueprintDocument(JSON.stringify(doc));
    assert.ok(reparsed);
    assert.equal(reparsed.editorPrefs.interiorObstacleOpacity, 40);
  });

  it('keeps classic SVG endpoint discs and only shows a dark hover tooltip for names', () => {
    assert.ok(computeMapLabelScale(0.85) > 1);
    assert.equal(computeMapLabelScale(1.0), 1);
    assert.equal(formatEndpointTypeText('CHARGER', false, true), 'Trạm sạc');
    assert.equal(formatEndpointTypeText('PARK', false, true), 'Điểm đỗ');
    assert.equal(formatEndpointTypeText('WAYPOINT', true, true), 'Không khả dụng');

    const mapProps = {
      backendMap: {
        mapId: 2,
        houseId: 10,
        mapName: 'home_test',
        width: 100,
        height: 100,
        resolution: 0.05,
        originX: -2.5,
        originY: -2.5,
        originYaw: 0,
        status: 'ACTIVE',
      } as any,
      backendZones: [
        {
          zoneId: 1,
          zoneKey: 'ZONE_LIVING',
          name: 'Phòng khách',
          zoneType: 'SPEED',
          polygon: [
            { x: -1, y: -1 },
            { x: 1, y: -1 },
            { x: 1, y: 1 },
            { x: -1, y: 1 },
          ],
        } as any,
      ],
      backendEndpoints: [
        { endpointId: 11, name: 'Dock Sạc', endpointType: 'CHARGER', x: 0, y: 0, yaw: 0 } as any,
        { endpointId: 12, name: 'Bàn Ăn', endpointType: 'WAYPOINT', x: 0.5, y: 0.5, yaw: 1.57 } as any,
      ],
      zoomLevel: 0.85,
      mapRotation: 0,
      isVI: true,
    };

    const idleHtml = renderToStaticMarkup(
      React.createElement(ClassroomHumanCanvasLayer, { ...mapProps, showEndpointLabels: true }),
    );
    assert.match(idleHtml, /Phòng khách/);
    assert.doesNotMatch(idleHtml, /Dock Sạc/);
    assert.doesNotMatch(idleHtml, /Bàn Ăn/);
    assert.doesNotMatch(idleHtml, /font-size="0\.65"/);

    const hoveredHtml = renderToStaticMarkup(
      React.createElement(ClassroomHumanCanvasLayer, { ...mapProps, showEndpointLabels: true, hoveredEndpointId: 12 }),
    );
    assert.match(hoveredHtml, /Bàn Ăn/);
    assert.match(hoveredHtml, /Điểm đến · 90°/);
    assert.match(hoveredHtml, /bg-slate-900\/95/);
    assert.doesNotMatch(hoveredHtml, /Dock Sạc/);

    const hiddenLabelsHtml = renderToStaticMarkup(
      React.createElement(ClassroomHumanCanvasLayer, { ...mapProps, showEndpointLabels: false, showZoneLabels: false, hoveredEndpointId: 12 }),
    );
    assert.match(hiddenLabelsHtml, /<polygon/);
    assert.doesNotMatch(hiddenLabelsHtml, />Phòng khách</);
    assert.doesNotMatch(hiddenLabelsHtml, />Bàn Ăn</);

    const selectedZoneWithHiddenLabelsHtml = renderToStaticMarkup(
      React.createElement(ClassroomHumanCanvasLayer, { ...mapProps, showZoneLabels: false, selectedZoneId: 1 }),
    );
    assert.match(selectedZoneWithHiddenLabelsHtml, /Phòng khách/);
  });

  it('splits protruding LiDAR stubs into clickable segments, auto-trims spurs, and persists hiddenSlamWallIds without obstacle ghosts', () => {
    // 28x28 map: outer room perimeter x=4..20, y=4..20 plus a protruding 4px horizontal spur at y=4, x=21..24
    // and an interior 4px protruding stub at x=12, y=5..8
    const w = 28;
    const h = 28;
    const data = new Uint8ClampedArray(w * h * 4);
    const setPx = (x: number, y: number, v: number) => {
      const p = (y * w + x) * 4;
      data[p] = v;
      data[p + 1] = v;
      data[p + 2] = v;
      data[p + 3] = 255;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) setPx(x, y, 205);
    }
    for (let y = 5; y <= 19; y++) {
      for (let x = 5; x <= 19; x++) setPx(x, y, 254);
    }
    // LiDAR scanned free hallway/gap opening right beside the top-right corner spur so wall depth filter keeps x=21..24
    for (let y = 5; y <= 9; y++) {
      for (let x = 20; x <= 25; x++) setPx(x, y, 254);
    }
    for (let x = 4; x <= 20; x++) {
      setPx(x, 4, 0);
      setPx(x, 20, 0);
    }
    for (let y = 4; y <= 20; y++) {
      setPx(4, y, 0);
      setPx(20, y, 0);
    }
    // Open doorway on right wall so free space connects to x=21..25 without blocking junction at x=20
    for (let y = 11; y <= 14; y++) setPx(20, y, 254);
    // Protruding spur sticking outside top-right corner & interior spur sticking down
    for (let x = 21; x <= 24; x++) setPx(x, 4, 0);
    for (let y = 5; y <= 8; y++) setPx(12, y, 0);

    const base = cleanAndStraightenSlamRaster({ data, width: w, height: h }, { interiorObstacleOpacity: 25 });
    const outerSpur = base.wallSegments.find(
      (s) => s.orientation === 'h' && s.isSpur && s.x2Px >= 23 && s.x1Px >= 19
    );
    assert.ok(outerSpur, 'expected protruding top-right LiDAR spur to be split and flagged as a spur');

    const interiorSpur = base.wallSegments.find(
      (s) => s.orientation === 'v' && s.isSpur && s.x1Px >= 11 && s.x1Px <= 13 && s.y2Px >= 7
    );
    assert.ok(interiorSpur, 'expected interior protruding stub to be detected as clickable segment');

    // Click-to-remove the outer spur & interior spur via hiddenWallIds
    const hidden = cleanAndStraightenSlamRaster(
      { data, width: w, height: h },
      { interiorObstacleOpacity: 25, hiddenWallIds: [outerSpur.id, interiorSpur.id] }
    );
    assert.equal(hidden.wallSegments.some((s) => s.id === outerSpur.id), false);
    assert.equal(hidden.wallSegments.some((s) => s.id === interiorSpur.id), false);
    // Removed outer spur pixel at (23, 4) must not be painted black/obstacle
    const outerPixelIdx = (4 * w + 23) * 4;
    assert.ok(hidden.cleanedBuffer!.data[outerPixelIdx] > 200, 'removed outer spur should become clean background');
    // Removed interior spur pixel at (12, 7) must return to clean white floor (not grey obstacle)
    const innerPixelIdx = (7 * w + 12) * 4;
    assert.equal(hidden.cleanedBuffer!.data[innerPixelIdx], 255);

    // Auto-trim short spurs with spurTrimPx
    const autoTrimmed = cleanAndStraightenSlamRaster(
      { data, width: w, height: h },
      { interiorObstacleOpacity: 25, spurTrimPx: 6 }
    );
    assert.ok(autoTrimmed.trimmedSpurCount >= 1);
    assert.equal(autoTrimmed.wallSegments.some((s) => s.id === outerSpur.id), false);

    // Blueprint serialization sanitizes hiddenSlamWallIds & wallSpurTrimPx
    const doc = createEmptyBlueprintDocument({
      hiddenSlamWallIds: [outerSpur.id, outerSpur.id, '  '],
      wallSpurTrimPx: 99,
    });
    const reparsed = parseBlueprintDocument(JSON.stringify(doc));
    assert.ok(reparsed);
    assert.deepEqual(reparsed.editorPrefs.hiddenSlamWallIds, [outerSpur.id]);
    assert.equal(reparsed.editorPrefs.wallSpurTrimPx, 12);
  });

  it('wires trim_wall tool, zero-flash mapsLoaded gating, and ClassroomHumanCanvasLayer trim sync', () => {
    const editorPage = readFileSync(resolve('src/features/mapping/pages/Map2DEditorPage.tsx'), 'utf8');
    const layer = readFileSync(resolve('src/features/mapping/components/ClassroomHumanCanvasLayer.tsx'), 'utf8');
    const useMaps = readFileSync(resolve('src/features/mapping/hooks/useHouseMaps.ts'), 'utf8');

    assert.match(editorPage, /'trim_wall'/);
    assert.match(editorPage, /hiddenSlamWallIds/);
    assert.match(editorPage, /wallSpurTrimPx/);
    assert.match(editorPage, /erasedSlamPixels/);
    assert.match(editorPage, /erase_slam_pixels/);
    assert.match(editorPage, /!mapsLoaded/);
    assert.match(layer, /hiddenWallIds:\s*hiddenSlamWallIds/);
    assert.match(layer, /spurTrimPx:\s*wallSpurTrimPx/);
    assert.match(layer, /erasedPixels:\s*erasedSlamPixels/);
    assert.match(useMaps, /isCurrentHouse/);
  });

  it('auto-trims 1-2px corner ears, fills 2x2 miter corners on 64x64+ maps, and supports pinpoint erasedPixels', () => {
    const w = 64;
    const h = 64;
    const data = new Uint8ClampedArray(w * h * 4);
    const setPx = (x: number, y: number, v: number) => {
      const p = (y * w + x) * 4;
      data[p] = v;
      data[p + 1] = v;
      data[p + 2] = v;
      data[p + 3] = 255;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) setPx(x, y, 205);
    }
    for (let y = 15; y <= 51; y++) {
      for (let x = 15; x <= 51; x++) setPx(x, y, 254);
    }
    // Draw walls at x=14,52 and y=14,52 plus a 2px vertical ear sticking UP from top-left corner (x=14, y=12..13)
    for (let x = 14; x <= 52; x++) {
      setPx(x, 14, 0);
      setPx(x, 52, 0);
    }
    for (let y = 14; y <= 52; y++) {
      setPx(14, y, 0);
      setPx(52, y, 0);
    }
    setPx(14, 12, 0);
    setPx(14, 13, 0);

    const res = cleanAndStraightenSlamRaster({ data, width: w, height: h }, { interiorObstacleOpacity: 20 });
    assert.ok(res.cleanedBuffer);
    const at = (x: number, y: number) => res.cleanedBuffer!.data[(y * w + x) * 4];
    // 1) Top-left 2px sticking-up ear at (14, 12) & (14, 13) is automatically trimmed flush
    assert.ok(at(14, 12) > 200 && at(14, 13) > 200, 'tiny 1-2px L-corner ear should be auto-trimmed flush');
    // 2) Bottom-right 2x2 miter corner at (53, 53) is filled solid dark wall (no 1px stair-step notch)
    assert.equal(at(52, 52), 30);
    assert.equal(at(53, 52), 30);
    assert.equal(at(52, 53), 30);
    assert.equal(at(53, 53), 30);

    // 3) Pinpoint single-pixel erase removes ONLY that pixel without removing the whole wall
    const erased = cleanAndStraightenSlamRaster(
      { data, width: w, height: h },
      { interiorObstacleOpacity: 20, erasedPixels: ['30,14'] }
    );
    assert.ok(erased.cleanedBuffer!.data[(14 * w + 30) * 4] > 200, 'erased pixel should be removed');
    assert.equal(erased.cleanedBuffer!.data[(14 * w + 28) * 4], 30, 'adjacent wall pixel stays intact');
    assert.equal(erased.cleanedBuffer!.data[(14 * w + 32) * 4], 30, 'other side of wall stays intact');

    // Blueprint serialization sanitizes erasedSlamPixels
    const doc = createEmptyBlueprintDocument({
      erasedSlamPixels: ['30,14', '30,14', 'invalid', '12,13'],
    });
    const parsed = parseBlueprintDocument(JSON.stringify(doc));
    assert.ok(parsed);
    assert.deepEqual(parsed.editorPrefs.erasedSlamPixels, ['30,14', '12,13']);
  });

  it('aligns 1-2px collinear step-offs along straight outer perimeter walls without losing >=3px alcoves', () => {
    const w = 64;
    const h = 64;
    const data = new Uint8ClampedArray(w * h * 4);
    const setPx = (x: number, y: number, v: number) => {
      const p = (y * w + x) * 4;
      data[p] = v;
      data[p + 1] = v;
      data[p + 2] = v;
      data[p + 3] = 255;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) setPx(x, y, 205);
    }
    // Interior white floor x=15..51, y=15..51 (plus 1px step-off under left top wall)
    for (let y = 15; y <= 51; y++) {
      for (let x = 15; x <= 51; x++) setPx(x, y, 254);
    }
    // Top wall wobbles by 1px: left half x=14..32 at y=14, right half x=33..52 at y=15 (with 254 above/below)
    for (let x = 14; x <= 32; x++) {
      setPx(x, 14, 0);
      setPx(x, 15, 254);
    }
    for (let x = 33; x <= 52; x++) {
      setPx(x, 14, 254);
      setPx(x, 15, 0);
    }
    for (let x = 14; x <= 52; x++) setPx(x, 52, 0);
    for (let y = 14; y <= 52; y++) {
      setPx(14, y, 0);
      if (y >= 15) setPx(52, y, 0);
    }

    const res = cleanAndStraightenSlamRaster({ data, width: w, height: h }, { interiorObstacleOpacity: 20 });
    const topWalls = res.wallSegments.filter((s) => s.orientation === 'h' && s.y1Px <= 16);
    assert.equal(topWalls.length, 1, `expected single aligned straight top perimeter wall, got ${topWalls.length}`);
  });

  it('renders interactive full 2D map preview inside Map2DVersionHistoryModal', () => {
    const sampleDoc = createEmptyBlueprintDocument();
    sampleDoc.rooms.push({
      id: 'r_hist',
      kind: 'room',
      name: 'Phòng Ngủ Cũ',
      points: [
        { x: 10, y: 10 },
        { x: 45, y: 10 },
        { x: 45, y: 40 },
        { x: 10, y: 40 },
      ],
      fillColor: '#fef3c7',
      strokeColor: '#78350f',
      strokeWidth: 0.45,
      opacity: 0.78,
      showArea: true,
    });
    const html = renderToStaticMarkup(
      React.createElement(Map2DVersionHistoryModal, {
        lang: 'vi',
        open: true,
        loading: false,
        busyId: null,
        geometry,
        mapName: 'home_20261114_01',
        versions: [
          {
            versionId: 10,
            mapId: 1,
            versionNo: 2,
            status: 'APPLIED',
            title: 'Bản đồ đã áp dụng',
            blueprintJson: JSON.stringify(sampleDoc),
            createdByAccountId: 1,
            createdAt: '2026-12-07T09:50:28',
            currentApplied: true,
          },
          {
            versionId: 9,
            mapId: 1,
            versionNo: 1,
            status: 'APPLIED',
            title: 'Bản cũ #1',
            blueprintJson: JSON.stringify(createEmptyBlueprintDocument()),
            createdByAccountId: 1,
            createdAt: '2026-11-15T14:30:54',
            currentApplied: false,
          },
        ],
        onClose: () => {},
        onLoadIntoEditor: () => {},
        onRestoreAndApply: () => {},
      })
    );

    assert.match(html, /version-history-preview/);
    assert.match(html, /\bmap-paper\b/);
    assert.match(html, /Xem trước Phiên bản #2/);
    assert.match(html, /Phòng Ngủ Cũ/);
    assert.match(html, /Nạp vào trình sửa/);
    assert.match(html, /Khôi phục &amp; Áp dụng/);

    const editorPage = readFileSync(resolve('src/features/mapping/pages/Map2DEditorPage.tsx'), 'utf8');
    assert.match(editorPage, /<Map2DVersionHistoryModal[\s\S]*pixelBuffer=\{pixelBuffer\}/);
  });

  it('keeps transparent map pixels on white paper in the editor, history and map previews', () => {
    const css = readFileSync(resolve('src/index.css'), 'utf8');
    assert.match(css, /\.map-paper\s*\{\s*background-color:\s*#fff;/);
    for (const file of [
      'mapping/pages/Map2DEditorPage',
      'mapping/components/SlamCanvas',
      'camera/components/CameraMiniMapPip',
    ]) {
      const source = readFileSync(resolve('src/features/' + file + '.tsx'), 'utf8');
      assert.match(source, /\bmap-paper\b/, file);
    }
  });
});
