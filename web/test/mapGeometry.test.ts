import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arrowRotationDeg, isInsideMap, isRotatedMap, normalizeYaw, pctToWorld, pixelToWorld, poseProblem,
  robotMarkerRotationDeg, worldToPct, worldToPixel, yawFromWorldVector,
} from '../src/features/mapping/mapGeometry';

const map = { resolution: 0.05, originX: -0.634, originY: -3.88, width: 120, height: 160 };
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('pixel <-> world flips Y: image row 0 is the top edge (originY + height*res)', () => {
  const topLeft = pixelToWorld(map, 0, 0);
  near(topLeft.x, -0.634);
  near(topLeft.y, -3.88 + 160 * 0.05);
  const bottomLeft = pixelToWorld(map, 0, 160);
  near(bottomLeft.y, -3.88);
  const px = worldToPixel(map, 1.2, -0.4);
  const back = pixelToWorld(map, px.col, px.row);
  near(back.x, 1.2);
  near(back.y, -0.4);
  near(worldToPixel(map, map.originX, map.originY).row, 160);
});

test('world <-> percentage matches the existing viewer formula and round-trips', () => {
  const pct = worldToPct(map, map.originX, map.originY + map.height * map.resolution);
  near(pct.x, 0);
  near(pct.y, 0);
  const bottomRight = worldToPct(map, map.originX + map.width * map.resolution, map.originY);
  near(bottomRight.x, 100);
  near(bottomRight.y, 100);
  const w = pctToWorld(map, 37.5, 62.5);
  const p = worldToPct(map, w.x, w.y);
  near(p.x, 37.5);
  near(p.y, 62.5);
});

test('bounds check is lower-inclusive and upper-exclusive', () => {
  const maxX = map.originX + map.width * map.resolution;
  const maxY = map.originY + map.height * map.resolution;
  assert.equal(isInsideMap(map, map.originX, map.originY), true);
  assert.equal(isInsideMap(map, maxX - 1e-6, maxY - 1e-6), true);
  assert.equal(isInsideMap(map, maxX, 0), false);
  assert.equal(isInsideMap(map, 0, maxY), false);
  assert.equal(isInsideMap(map, map.originX - 1e-6, 0), false);
  assert.equal(isInsideMap(map, NaN, 0), false);
  assert.equal(isInsideMap(map, Infinity, 0), false);
});

test('yaw comes from the WORLD drag vector, normalized to [-pi, pi]', () => {
  near(yawFromWorldVector(1, 0)!, 0);
  near(yawFromWorldVector(0, 1)!, Math.PI / 2);
  near(yawFromWorldVector(0, -1)!, -Math.PI / 2);
  near(Math.abs(yawFromWorldVector(-1, 0)!), Math.PI);
  assert.equal(yawFromWorldVector(0.01, 0.01, 0.05), null);
  assert.equal(yawFromWorldVector(0, 0), null);
  near(normalizeYaw(3 * Math.PI / 2), -Math.PI / 2);
  near(normalizeYaw(-5 * Math.PI / 2), -Math.PI / 2);
  assert.equal(normalizeYaw(Number.NaN), 0);
  for (const a of [-10, -4, -Math.PI, 0, 2, Math.PI, 7]) assert.ok(Math.abs(normalizeYaw(a)) <= Math.PI);
});

test('a screen drag maps to the right world yaw through the Y flip', () => {
  // Dragging up on screen (pct y decreasing) is +y in the world, i.e. yaw +pi/2.
  const start = pctToWorld(map, 50, 50);
  const up = pctToWorld(map, 50, 40);
  near(yawFromWorldVector(up.x - start.x, up.y - start.y)!, Math.PI / 2);
  const right = pctToWorld(map, 60, 50);
  near(yawFromWorldVector(right.x - start.x, right.y - start.y)!, 0);
});

test('screen heading matches the robot marker rotate(90 - heading deg) convention', () => {
  near(robotMarkerRotationDeg(0), 90);
  near(robotMarkerRotationDeg(Math.PI / 2), 0);
  near(robotMarkerRotationDeg(-Math.PI / 2), 180);
  // Arrow drawn to the right: yaw 0 = 0deg, +pi/2 points up the screen (-90deg CSS).
  near(arrowRotationDeg(0), 0);
  near(arrowRotationDeg(Math.PI / 2), -90);
  // Marker icon points up, arrow points right: they differ by exactly 90deg for every yaw.
  for (const yaw of [-2, -0.3, 0, 1.1, 3]) near(robotMarkerRotationDeg(yaw) - arrowRotationDeg(yaw), 90);
});

test('rotated maps are rejected and poses are validated', () => {
  assert.equal(isRotatedMap({ originYaw: 0 }), false);
  assert.equal(isRotatedMap({ originYaw: null }), false);
  assert.equal(isRotatedMap({ originYaw: 0.00005 }), false);
  assert.equal(isRotatedMap({ originYaw: 0.1 }), true);
  assert.match(poseProblem({ ...map, originYaw: 0.5 }, { x: 0, y: 0, yaw: 0 })!, /xoay góc gốc/);
  assert.match(poseProblem(null, { x: 0, y: 0, yaw: 0 })!, /bản đồ/);
  assert.match(poseProblem(map, null)!, /Chưa chọn/);
  assert.match(poseProblem(map, { x: 100, y: 0, yaw: 0 })!, /ngoài/);
  assert.match(poseProblem(map, { x: 0, y: 0, yaw: 4 })!, /Hướng quay/);
  assert.equal(poseProblem(map, { x: 0, y: 0, yaw: 0 }), null);
});
