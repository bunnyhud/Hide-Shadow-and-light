import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPlaceHidingSpot,
  computeProximityAudio,
  countOccludingWalls,
  hasLineOfSight,
  raycastWalls2D,
  resolveCircleWallCollision,
} from './collision';
import { createInitialHidingSpots, MAP_WALLS, SPAWN_POINTS } from './mapData';

test('player collision pushes out of solid wall and stays inside bounds', () => {
  const wall = { id: 'w1', x: 0, z: 0, w: 4, d: 2, h: 3, material: 'stone' as const };
  const pushed = resolveCircleWallCollision(0, 0.8, 0.55, [wall]);
  assert.ok(pushed.z >= 1.54, `expected z >= 1.54, got ${pushed.z}`);

  const clamped = resolveCircleWallCollision(999, -999, 0.55, []);
  assert.ok(clamped.x < 54 && clamped.z > -54);
});

test('all spawn points are clear of wall collisions', () => {
  for (const sp of SPAWN_POINTS) {
    const resolved = resolveCircleWallCollision(sp.x, sp.z);
    assert.ok(
      Math.hypot(resolved.x - sp.x, resolved.z - sp.z) < 0.01,
      `spawn (${sp.x}, ${sp.z}) collided with wall -> (${resolved.x}, ${resolved.z})`,
    );
  }
});

test('line-of-sight and wall occlusion detect blocking walls accurately', () => {
  const blocker = { id: 'b1', x: 0, z: 0, w: 10, d: 1, h: 3, material: 'brick' as const };
  assert.equal(hasLineOfSight(0, -5, 0, 5, [blocker]), false);
  assert.equal(hasLineOfSight(-10, -5, -10, 5, [blocker]), true);
  assert.equal(countOccludingWalls(0, -5, 0, 5, [blocker]), 1);
  assert.ok(raycastWalls2D(0, -5, 0, 5, [blocker]) < 0.5);
});

test('custom hiding spot placement rejects walls and overlapping spots', () => {
  const spots = createInitialHidingSpots();
  const inWall = canPlaceHidingSpot(0, -48, spots, MAP_WALLS);
  assert.equal(inWall.ok, false);

  const overlap = canPlaceHidingSpot(spots[0].x, spots[0].z, spots, MAP_WALLS);
  assert.equal(overlap.ok, false);

  const openSpot = canPlaceHidingSpot(0, 4, spots, MAP_WALLS);
  assert.equal(openSpot.ok, true);
});

test('proximity audio attenuates with distance and occluding walls', () => {
  const close = computeProximityAudio(2, 20, 0);
  const far = computeProximityAudio(16, 20, 0);
  const out = computeProximityAudio(22, 20, 0);
  const muffled = computeProximityAudio(2, 20, 2);

  assert.ok(close.gain > far.gain);
  assert.equal(out.gain, 0);
  assert.ok(muffled.gain < close.gain);
  assert.ok(muffled.cutoffHz < close.cutoffHz);
});
