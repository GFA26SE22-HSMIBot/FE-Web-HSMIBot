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
import { FURNITURE_CATALOG } from '../src/features/mapping/components/CustomBlueprintSvgLayer.tsx';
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
});
