import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validatePointInWhiteArea,
  findNearestWhitePoint,
  MapPixelBuffer,
  SAFE_CLEARANCE_M,
  isSafeClearance,
  clearanceAt,
  computeClearanceField,
  safeAreaOverlayPixels,
  validateEndpointPlacement,
  goalClearanceProblem
} from '../src/features/mapping/utils/mapOccupancy';
import { MapGeometry } from '../src/features/mapping/mapGeometry';

const geometry: MapGeometry = {
  resolution: 0.05,
  originX: 0.0,
  originY: 0.0,
  width: 10,
  height: 10
};

// Create a 10x10 test map buffer:
// Rows 0-1: unknown gray (205)
// Row 2: black wall (0)
// Rows 3-7: white free space (254)
// Row 8: black wall (0)
// Row 9: unknown gray (205)
function createTestBuffer(): MapPixelBuffer {
  const width = 10;
  const height = 10;
  const data = new Uint8Array(width * height * 4);

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      let gray = 254; // white free space default
      if (r <= 1 || r === 9 || c === 0 || c === 9) {
        gray = 205; // unknown outside
      } else if (r === 2 || r === 8 || c === 1 || c === 8) {
        gray = 0; // black obstacle wall
      }
      const idx = (r * width + c) * 4;
      data[idx] = gray;
      data[idx + 1] = gray;
      data[idx + 2] = gray;
      data[idx + 3] = 255;
    }
  }

  return { data, width, height };
}

test('validatePointInWhiteArea allows center white free space', () => {
  const buffer = createTestBuffer();
  // World coordinates: resolution=0.05, originX=0, originY=0, height=10
  // row 5, col 5 -> col = (x - 0)/0.05 = 5 => x = 0.25
  // row = 10 - (y - 0)/0.05 = 5 => y = 0.25
  const result = validatePointInWhiteArea(geometry, buffer, 0.25, 0.25);
  assert.equal(result.valid, true);
  assert.equal(result.status, 'VALID_WHITE');
});

test('validatePointInWhiteArea rejects black wall/border with OBSTACLE_WALL', () => {
  const buffer = createTestBuffer();
  // row 2, col 5 is black wall (0) -> y = (10 - 2) * 0.05 = 0.40, x = 5 * 0.05 = 0.25
  const result = validatePointInWhiteArea(geometry, buffer, 0.25, 0.40);
  assert.equal(result.valid, false);
  assert.equal(result.status, 'OBSTACLE_WALL');
  assert.match(result.message!, /tường hoặc vật cản/);
});

test('validatePointInWhiteArea rejects outside unknown space with UNKNOWN_OUTSIDE', () => {
  const buffer = createTestBuffer();
  // row 0, col 5 is outside gray (205) -> y = (10 - 0) * 0.05 = 0.50, x = 0.25
  // row 1 -> y = 0.45, x = 0.25
  const result = validatePointInWhiteArea(geometry, buffer, 0.25, 0.45);
  assert.equal(result.valid, false);
  assert.equal(result.status, 'UNKNOWN_OUTSIDE');
  assert.match(result.message!, /bản đồ đã quét/);
});

test('validatePointInWhiteArea rejects coordinates out of map bounds', () => {
  const buffer = createTestBuffer();
  const result = validatePointInWhiteArea(geometry, buffer, -1.0, 5.0);
  assert.equal(result.valid, false);
  assert.equal(result.status, 'OUT_OF_BOUNDS');
});

test('validatePointInWhiteArea rejects points directly touching black walls', () => {
  const buffer = createTestBuffer();
  // row 3, col 5 is white (254), but row 2, col 5 is wall (0) -> neighbor touch!
  // y = (10 - 3) * 0.05 = 0.35, x = 0.25
  const result = validatePointInWhiteArea(geometry, buffer, 0.25, 0.35);
  assert.equal(result.valid, false);
  assert.equal(result.status, 'OBSTACLE_WALL');
  assert.match(result.message!, /chạm tường hoặc vật cản/);
});

test('findNearestWhitePoint finds valid white pixel when starting from wall or outside', () => {
  const buffer = createTestBuffer();
  // Starting at row 2, col 5 (wall at y=0.40, x=0.25)
  const safe = findNearestWhitePoint(geometry, buffer, 0.25, 0.40);
  const check = validatePointInWhiteArea(geometry, buffer, safe.x, safe.y);
  assert.equal(check.valid, true);
  assert.equal(check.status, 'VALID_WHITE');
});

test('findNearestWhitePoint returns original coordinate if already in white area', () => {
  const buffer = createTestBuffer();
  const safe = findNearestWhitePoint(geometry, buffer, 0.25, 0.25);
  assert.equal(safe.x, 0.25);
  assert.equal(safe.y, 0.25);
});

// 30 x 30 cells at 5 cm (1.5 m square): walls on the outer ring, an unknown 3x3 patch and a single wall pixel inside.
const room: MapGeometry = { resolution: 0.05, originX: 0, originY: 0, width: 30, height: 30 };
const WALL = 0;
const UNKNOWN = 205;
function roomBuffer(): MapPixelBuffer {
  const gray = new Array(30 * 30).fill(254);
  for (let i = 0; i < 30; i++) {
    gray[i] = gray[29 * 30 + i] = gray[i * 30] = gray[i * 30 + 29] = WALL;
  }
  for (let r = 4; r < 7; r++) for (let c = 20; c < 23; c++) gray[r * 30 + c] = UNKNOWN;
  gray[22 * 30 + 6] = WALL;
  const data = new Uint8Array(30 * 30 * 4);
  gray.forEach((g, i) => data.set([g, g, g, 255], i * 4));
  return { data, width: 30, height: 30 };
}
const cellCentre = (col: number, row: number) => ({ x: (col + 0.5) * 0.05, y: (30 - row - 0.5) * 0.05 });

test('computeClearanceField equals the brute-force distance to the nearest non-free pixel edge', () => {
  const buffer = roomBuffer();
  const field = computeClearanceField(room, buffer);
  const blocked: number[] = [];
  for (let i = 0; i < 900; i++) if (buffer.data[i * 4] !== 254) blocked.push(i);
  for (let i = 0; i < 900; i++) {
    const c = i % 30;
    const r = Math.floor(i / 30);
    if (buffer.data[i * 4] !== 254) {
      assert.equal(field.metres[i], 0);
      continue;
    }
    const nearest = Math.min(...blocked.map(j => Math.hypot((j % 30) - c, Math.floor(j / 30) - r)));
    assert.ok(Math.abs(field.metres[i] - (nearest - 0.5) * 0.05) < 1e-6, `cell ${c},${r}`);
  }
});

test('SAFE_CLEARANCE_M matches robot inflation_radius 0.2 m', () => {
  assert.equal(SAFE_CLEARANCE_M, 0.2);
});

test('validateEndpointPlacement without a clearance field is the white-area check', () => {
  const buffer = createTestBuffer();
  for (const [x, y] of [[0.25, 0.25], [0.25, 0.40], [0.25, 0.45], [-1, 5], [0.25, 0.35]]) {
    assert.deepEqual(validateEndpointPlacement(geometry, buffer, null, x, y), validatePointInWhiteArea(geometry, buffer, x, y));
  }
});

test('safe area rejects white points closer than SAFE_CLEARANCE_M to walls or unknown space', () => {
  const buffer = roomBuffer();
  const field = computeClearanceField(room, buffer);
  // Wall ring at col 0: 7 cells = 0.325 m (≥ 0.2 safe), 3 cells = 0.15 m (too close).
  const seven = cellCentre(7, 15);
  const three = cellCentre(3, 15);
  const far = clearanceAt(field, room, seven.x, seven.y)!;
  assert.ok(Math.abs(far - 0.325) < 1e-6);
  assert.ok(isSafeClearance(far), '0.325 m clears the 0.2 m safe area');
  assert.equal(validateEndpointPlacement(room, buffer, field, seven.x, seven.y).valid, true, 'above the threshold is safe');
  const tooClose = validateEndpointPlacement(room, buffer, field, three.x, three.y);
  assert.equal(validatePointInWhiteArea(room, buffer, three.x, three.y).valid, true, 'white, so only the safe area rejects it');
  assert.equal(tooClose.valid, false);
  assert.equal(tooClose.status, 'TOO_CLOSE_TO_WALL');
  assert.match(tooClose.message!, /0\.1\d m.*0\.2 m \(vùng an toàn\)/);
  // Two cells below the unknown patch (rows 4..6): free and far from walls, still too close to unknown space.
  const nearUnknown = cellCentre(21, 9);
  assert.ok(clearanceAt(field, room, nearUnknown.x, nearUnknown.y)! < SAFE_CLEARANCE_M);
  assert.equal(validateEndpointPlacement(room, buffer, field, nearUnknown.x, nearUnknown.y).status, 'TOO_CLOSE_TO_WALL');
  // Walls are still reported as walls.
  const wall = cellCentre(6, 22);
  assert.equal(validateEndpointPlacement(room, buffer, field, wall.x, wall.y).status, 'OBSTACLE_WALL');
});

test('findNearestWhitePoint with a clearance field lands inside the safe area', () => {
  const buffer = roomBuffer();
  const field = computeClearanceField(room, buffer);
  const start = cellCentre(2, 15);
  const plain = findNearestWhitePoint(room, buffer, start.x, start.y);
  assert.deepEqual(plain, start, 'already white without the safe area');
  const safe = findNearestWhitePoint(room, buffer, start.x, start.y, field);
  assert.equal(validateEndpointPlacement(room, buffer, field, safe.x, safe.y).valid, true);
});

test('safeAreaOverlayPixels: safe green, too-close red, walls and unknown transparent', () => {
  const buffer = roomBuffer();
  const pixels = safeAreaOverlayPixels(computeClearanceField(room, buffer));
  const at = (col: number, row: number) => Array.from(pixels.slice((row * 30 + col) * 4, (row * 30 + col) * 4 + 4));
  assert.deepEqual(at(15, 15), [16, 185, 129, 70]);
  assert.deepEqual(at(7, 15), [16, 185, 129, 70], '0.325 m is green under 0.2 m clearance');
  assert.deepEqual(at(5, 15), [16, 185, 129, 70], '0.225 m is green under 0.2 m clearance');
  assert.deepEqual(at(3, 15), [244, 63, 94, 115], '0.15 m is red under 0.2 m clearance');
  assert.deepEqual(at(2, 15), [244, 63, 94, 115]);
  assert.equal(at(0, 15)[3], 0);
  assert.equal(at(21, 5)[3], 0);
});

test('a navigation goal too close to a wall is refused only while the safe area is on', () => {
  const buffer = roomBuffer();
  const field = computeClearanceField(room, buffer);
  const three = cellCentre(3, 15);
  const seven = cellCentre(7, 15);
  const centre = cellCentre(15, 15);
  assert.match(goalClearanceProblem(field, room, three, true) ?? '', /0\.1\d m.*≥ 0\.2 m/);
  assert.equal(goalClearanceProblem(field, room, seven, true), null, '0.325 m clears the 0.2 m safe area');
  assert.equal(goalClearanceProblem(field, room, centre, true), null);
  assert.equal(goalClearanceProblem(null, room, three, true), null, 'safe area off: no extra check');
  assert.equal(goalClearanceProblem(field, room, null, true), null);
  assert.equal(goalClearanceProblem(field, room, { x: -5, y: -5 }, true), null, 'outside the map is poseProblem\'s job');
});
