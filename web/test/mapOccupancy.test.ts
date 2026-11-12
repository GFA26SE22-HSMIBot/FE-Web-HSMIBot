import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validatePointInWhiteArea,
  findNearestWhitePoint,
  MapPixelBuffer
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
  assert.match(result.message!, /viền đen/);
});

test('validatePointInWhiteArea rejects outside unknown space with UNKNOWN_OUTSIDE', () => {
  const buffer = createTestBuffer();
  // row 0, col 5 is outside gray (205) -> y = (10 - 0) * 0.05 = 0.50, x = 0.25
  // row 1 -> y = 0.45, x = 0.25
  const result = validatePointInWhiteArea(geometry, buffer, 0.25, 0.45);
  assert.equal(result.valid, false);
  assert.equal(result.status, 'UNKNOWN_OUTSIDE');
  assert.match(result.message!, /ngoài viền đen/);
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
  assert.match(result.message!, /chạm viền đen/);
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
