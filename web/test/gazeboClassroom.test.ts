import test from 'node:test';
import assert from 'node:assert/strict';
import { classroomBounds, wallsFromPixels } from '../src/features/patrol/gazeboClassroom';

test('wall runs use the Gazebo occupancy pose', () => {
  const pixels = Uint8Array.from([
    0, 0, 255, 255,
    255, 0, 0, 0,
  ]);
  const walls = wallsFromPixels(pixels, 4, 2, 0.05, 0, 0, 1);
  assert.equal(walls.length, 2);
  assert.ok(Math.abs(walls[0].x - 0.05) < 1e-9);
  assert.ok(Math.abs(walls[0].y - 0.075) < 1e-9);
  assert.ok(Math.abs(walls[0].sizeX - 0.1) < 1e-9);
  assert.equal(walls[0].sizeY, 0.05);
  assert.ok(Math.abs(walls[1].x - 0.125) < 1e-9);
  assert.ok(Math.abs(walls[1].y - 0.025) < 1e-9);
  assert.ok(Math.abs(walls[1].sizeX - 0.15) < 1e-9);
});

test('classroom floor is the occupancy grid plus a one meter margin', () => {
  const bounds = classroomBounds();
  assert.ok(Math.abs(bounds.sizeX - 5.45) < 1e-9);
  assert.ok(Math.abs(bounds.sizeY - 3.8) < 1e-9);
  assert.ok(Math.abs(bounds.floorX - 6.45) < 1e-9);
  assert.ok(Math.abs(bounds.floorY - 4.8) < 1e-9);
  assert.ok(Math.abs(bounds.centerX - 1.455) < 1e-9);
  assert.ok(Math.abs(bounds.centerY - 0.58) < 1e-9);
});
