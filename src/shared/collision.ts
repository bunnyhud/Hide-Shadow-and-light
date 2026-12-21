import { MAP_HALF_SIZE, MAP_WALLS, PLAYER_RADIUS } from './mapData';
import type { HidingSpot, Vec2, WallRect } from './types';

/**
 * Push a circle (player) out of all solid AABB walls using smooth sliding resolution.
 */
export function resolveCircleWallCollision(
  x: number,
  z: number,
  radius: number = PLAYER_RADIUS,
  walls: WallRect[] = MAP_WALLS,
): Vec2 {
  let rx = Math.max(-MAP_HALF_SIZE + radius, Math.min(MAP_HALF_SIZE - radius, x));
  let rz = Math.max(-MAP_HALF_SIZE + radius, Math.min(MAP_HALF_SIZE - radius, z));

  // Two iterations cleanly solve corners & adjacent wall overlaps.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const halfW = w.w * 0.5;
      const halfD = w.d * 0.5;
      const closestX = Math.max(w.x - halfW, Math.min(w.x + halfW, rx));
      const closestZ = Math.max(w.z - halfD, Math.min(w.z + halfD, rz));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          rx += (dx / dist) * overlap;
          rz += (dz / dist) * overlap;
        } else {
          // Center is inside wall AABB — eject via shallowest axis.
          const penLeft = Math.abs(rx - (w.x - halfW));
          const penRight = Math.abs(w.x + halfW - rx);
          const penTop = Math.abs(rz - (w.z - halfD));
          const penBottom = Math.abs(w.z + halfD - rz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) rx = w.x - halfW - radius;
          else if (minPen === penRight) rx = w.x + halfW + radius;
          else if (minPen === penTop) rz = w.z - halfD - radius;
          else rz = w.z + halfD + radius;
        }
      }
    }
  }

  rx = Math.max(-MAP_HALF_SIZE + radius, Math.min(MAP_HALF_SIZE - radius, rx));
  rz = Math.max(-MAP_HALF_SIZE + radius, Math.min(MAP_HALF_SIZE - radius, rz));
  return { x: rx, z: rz };
}

/**
 * Segment vs AABB intersection test in 2D (XZ plane), returns fraction t in [0, 1] or null.
 */
export function segmentIntersectRect(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  rect: WallRect,
): number | null {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const minX = rect.x - rect.w * 0.5;
  const maxX = rect.x + rect.w * 0.5;
  const minZ = rect.z - rect.d * 0.5;
  const maxZ = rect.z + rect.d * 0.5;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < minX || x1 > maxX) return null;
  } else {
    const invDx = 1 / dx;
    let t1 = (minX - x1) * invDx;
    let t2 = (maxX - x1) * invDx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (z1 < minZ || z1 > maxZ) return null;
  } else {
    const invDz = 1 / dz;
    let t1 = (minZ - z1) * invDz;
    let t2 = (maxZ - z1) * invDz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin;
}

/**
 * Returns closest fraction t in [0, 1] along segment (x1,z1)->(x2,z2) that hits any wall, or 1 if unobstructed.
 */
export function raycastWalls2D(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  walls: WallRect[] = MAP_WALLS,
  minHeight: number = 0.5,
): number {
  let closest = 1;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.h < minHeight) continue;
    const t = segmentIntersectRect(x1, z1, x2, z2, w);
    if (t !== null && t < closest) {
      closest = t;
    }
  }
  return closest;
}

/**
 * Returns true if segment between two players has clear line-of-sight unobstructed by walls.
 */
export function hasLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  walls: WallRect[] = MAP_WALLS,
): boolean {
  return raycastWalls2D(x1, z1, x2, z2, walls, 1.5) >= 0.999;
}

/**
 * Validate whether a custom hiding spot can be safely placed at (x, z).
 */
export function canPlaceHidingSpot(
  x: number,
  z: number,
  existingSpots: HidingSpot[],
  walls: WallRect[] = MAP_WALLS,
): { ok: boolean; reason?: string } {
  const spotRadius = 1.05;
  if (
    Math.abs(x) > MAP_HALF_SIZE - 2.2 ||
    Math.abs(z) > MAP_HALF_SIZE - 2.2
  ) {
    return { ok: false, reason: 'Слишком близко к границе карты' };
  }

  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const halfW = w.w * 0.5 + spotRadius;
    const halfD = w.d * 0.5 + spotRadius;
    if (Math.abs(x - w.x) < halfW && Math.abs(z - w.z) < halfD) {
      return { ok: false, reason: 'Мешает стена' };
    }
  }

  for (let i = 0; i < existingSpots.length; i++) {
    const s = existingSpots[i];
    const dx = x - s.x;
    const dz = z - s.z;
    if (dx * dx + dz * dz < 2.2 * 2.2) {
      return { ok: false, reason: 'Слишком близко к другому укрытию' };
    }
  }

  return { ok: true };
}

/**
 * Count how many walls sit between listener and speaker to softly muffle proximity voice.
 */
export function countOccludingWalls(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  walls: WallRect[] = MAP_WALLS,
): number {
  let hits = 0;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.h < 2.0) continue;
    if (segmentIntersectRect(x1, z1, x2, z2, w) !== null) {
      hits++;
      if (hits >= 3) break;
    }
  }
  return hits;
}

/**
 * Compute smooth proximity voice gain & low-pass cutoff based on distance & wall occlusion.
 */
export function computeProximityAudio(
  distance: number,
  maxRadius: number,
  occludingWalls: number,
): { gain: number; cutoffHz: number } {
  if (distance >= maxRadius) {
    return { gain: 0, cutoffHz: 400 };
  }
  const normalized = Math.max(0, Math.min(1, distance / maxRadius));
  const rolloff = (1 - normalized) * (1 - normalized);
  const wallFactor = Math.pow(0.62, Math.min(occludingWalls, 3));
  const cutoffHz = occludingWalls === 0 ? 18000 : Math.max(650, 4200 / (1 + occludingWalls * 1.4));
  return {
    gain: rolloff * wallFactor,
    cutoffHz,
  };
}
