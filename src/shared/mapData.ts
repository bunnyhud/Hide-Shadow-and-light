import type { HidingSpot, LanternSpec, Vec2, WallRect } from './types';

export const MAP_HALF_SIZE = 54;
export const PLAYER_RADIUS = 0.55;
export const CATCH_RANGE = 3.2;
export const HIDE_INTERACT_RANGE = 2.8;
export const MAX_CUSTOM_SPOTS_PER_ROOM = 24;

/**
 * Single source of truth for the 108m x 108m midnight courtyard & compound map.
 * All doorways are >= 4.5m wide so players never snag and sightlines feel generous.
 */
export const MAP_WALLS: WallRect[] = [
  // Outer perimeter boundary walls (tall stone enclosure blended into fog)
  { id: 'bound-n', x: 0, z: -55, w: 112, d: 2, h: 6.5, material: 'stone' },
  { id: 'bound-s', x: 0, z: 55, w: 112, d: 2, h: 6.5, material: 'stone' },
  { id: 'bound-w', x: -55, z: 0, w: 2, d: 110, h: 6.5, material: 'stone' },
  { id: 'bound-e', x: 55, z: 0, w: 2, d: 110, h: 6.5, material: 'stone' },

  // Central Clock Tower pillars (x: -4..4, z: -22..-14, open wide arches inside? Solid core pillars around edges)
  { id: 'ct-nw', x: -3.2, z: -21.2, w: 1.6, d: 1.6, h: 15, material: 'stone' },
  { id: 'ct-ne', x: 3.2, z: -21.2, w: 1.6, d: 1.6, h: 15, material: 'stone' },
  { id: 'ct-sw', x: -3.2, z: -14.8, w: 1.6, d: 1.6, h: 15, material: 'stone' },
  { id: 'ct-se', x: 3.2, z: -14.8, w: 1.6, d: 1.6, h: 15, material: 'stone' },

  // Central Plaza low corner planters / stone walls (create stealth cover with huge gaps)
  { id: 'plaza-nw', x: -11, z: -9, w: 5.5, d: 1.1, h: 2.3, material: 'stone' },
  { id: 'plaza-ne', x: 11, z: -9, w: 5.5, d: 1.1, h: 2.3, material: 'stone' },
  { id: 'plaza-sw', x: -11, z: 9, w: 5.5, d: 1.1, h: 2.3, material: 'stone' },
  { id: 'plaza-se', x: 11, z: 9, w: 5.5, d: 1.1, h: 2.3, material: 'stone' },

  // NORTH ZONE: Industrial Warehouse Hall (x: -26..26, z: -48..-28)
  { id: 'wh-n', x: 0, z: -48, w: 52, d: 1.4, h: 6.2, material: 'brick' },
  // South facade with 3 wide doorways (center x:-4..4, left x:-21..-16, right x:16..21)
  { id: 'wh-s-l1', x: -24, z: -28, w: 4, d: 1.4, h: 5.4, material: 'brick' },
  { id: 'wh-s-l2', x: -10, z: -28, w: 12, d: 1.4, h: 5.4, material: 'brick' },
  { id: 'wh-s-r2', x: 10, z: -28, w: 12, d: 1.4, h: 5.4, material: 'brick' },
  { id: 'wh-s-r1', x: 24, z: -28, w: 4, d: 1.4, h: 5.4, material: 'brick' },
  // West & East warehouse walls with doorways at z: -40..-35
  { id: 'wh-w-n', x: -26, z: -44.2, w: 1.4, d: 7.6, h: 5.8, material: 'brick' },
  { id: 'wh-w-s', x: -26, z: -31.5, w: 1.4, d: 7.0, h: 5.8, material: 'brick' },
  { id: 'wh-e-n', x: 26, z: -44.2, w: 1.4, d: 7.6, h: 5.8, material: 'brick' },
  { id: 'wh-e-s', x: 26, z: -31.5, w: 1.4, d: 7.0, h: 5.8, material: 'brick' },
  // Warehouse interior columns & shelving partitions
  { id: 'wh-rack-1', x: -16, z: -39, w: 1.4, d: 8.5, h: 3.4, material: 'concrete' },
  { id: 'wh-rack-2', x: -7, z: -36.5, w: 6.5, d: 1.4, h: 3.2, material: 'concrete' },
  { id: 'wh-rack-3', x: 7, z: -41.5, w: 6.5, d: 1.4, h: 3.2, material: 'concrete' },
  { id: 'wh-rack-4', x: 16, z: -38, w: 1.4, d: 8.5, h: 3.4, material: 'concrete' },
  { id: 'wh-col-1', x: -11, z: -44, w: 1.5, d: 1.5, h: 6, material: 'concrete' },
  { id: 'wh-col-2', x: 0, z: -38, w: 1.6, d: 1.6, h: 6, material: 'concrete' },
  { id: 'wh-col-3', x: 11, z: -33, w: 1.5, d: 1.5, h: 6, material: 'concrete' },

  // EAST ZONE: Hedge Maze & Botanical Greenhouse (x: 20..49, z: -18..18)
  { id: 'hm-w-n', x: 21, z: -12, w: 1.4, d: 10, h: 2.9, material: 'hedge' },
  { id: 'hm-w-s', x: 21, z: 12, w: 1.4, d: 10, h: 2.9, material: 'hedge' },
  { id: 'hm-n', x: 35, z: -17, w: 28, d: 1.4, h: 2.9, material: 'hedge' },
  { id: 'hm-s', x: 35, z: 17, w: 28, d: 1.4, h: 2.9, material: 'hedge' },
  { id: 'hm-inner-1', x: 28, z: -6, w: 1.4, d: 11, h: 2.9, material: 'hedge' },
  { id: 'hm-inner-2', x: 35, z: -9.5, w: 10, d: 1.4, h: 2.9, material: 'hedge' },
  { id: 'hm-inner-3', x: 35, z: 8, w: 1.4, d: 10, h: 2.9, material: 'hedge' },
  { id: 'hm-inner-4', x: 42, z: -1, w: 1.4, d: 14, h: 2.9, material: 'hedge' },
  { id: 'hm-inner-5', x: 45.5, z: 10, w: 8, d: 1.4, h: 2.9, material: 'hedge' },
  { id: 'hm-inner-6', x: 30, z: 4, w: 7, d: 1.4, h: 2.9, material: 'hedge' },
  // Greenhouse center pillars
  { id: 'gh-p1', x: 34, z: -1, w: 1.1, d: 1.1, h: 4.5, material: 'stone' },
  { id: 'gh-p2', x: 38, z: -1, w: 1.1, d: 1.1, h: 4.5, material: 'stone' },

  // WEST ZONE: Stone Cloister & Guardhouse (x: -49..-20, z: -18..18)
  { id: 'cl-e-n', x: -21, z: -12, w: 1.3, d: 10, h: 4.2, material: 'stone' },
  { id: 'cl-e-s', x: -21, z: 12, w: 1.3, d: 10, h: 4.2, material: 'stone' },
  { id: 'cl-n-l', x: -42, z: -17, w: 14, d: 1.3, h: 4.2, material: 'stone' },
  { id: 'cl-n-r', x: -25.5, z: -17, w: 9, d: 1.3, h: 4.2, material: 'stone' },
  { id: 'cl-s-l', x: -42, z: 17, w: 14, d: 1.3, h: 4.2, material: 'stone' },
  { id: 'cl-s-r', x: -25.5, z: 17, w: 9, d: 1.3, h: 4.2, material: 'stone' },
  // Cloister arcade pillars
  { id: 'cl-arc-1', x: -30, z: -9, w: 1.6, d: 1.6, h: 4.8, material: 'stone' },
  { id: 'cl-arc-2', x: -30, z: 0, w: 1.6, d: 1.6, h: 4.8, material: 'stone' },
  { id: 'cl-arc-3', x: -30, z: 9, w: 1.6, d: 1.6, h: 4.8, material: 'stone' },
  // Guardhouse cabin (open wide front & back doors)
  { id: 'gh-w', x: -42, z: 0, w: 1.1, d: 10, h: 3.8, material: 'wood' },
  { id: 'gh-n', x: -37.5, z: -4.5, w: 8, d: 1.1, h: 3.8, material: 'wood' },
  { id: 'gh-s', x: -37.5, z: 4.5, w: 8, d: 1.1, h: 3.8, material: 'wood' },
  // Extra west outer cover walls
  { id: 'cl-out-1', x: -46, z: -10, w: 5.5, d: 1.2, h: 3.1, material: 'stone' },
  { id: 'cl-out-2', x: -46, z: 10, w: 5.5, d: 1.2, h: 3.1, material: 'stone' },

  // SOUTH ZONE: Shipping Container Yard (x: -28..28, z: 24..49)
  { id: 'cnt-1', x: -16, z: 29, w: 9.5, d: 2.8, h: 3.1, material: 'container', color: '#455a66' },
  { id: 'cnt-2', x: 0, z: 33, w: 2.8, d: 9.5, h: 3.1, material: 'container', color: '#6b4036' },
  { id: 'cnt-3', x: 16, z: 29, w: 9.5, d: 2.8, h: 3.1, material: 'container', color: '#4b5944' },
  { id: 'cnt-4', x: -20, z: 40, w: 2.8, d: 9.5, h: 3.1, material: 'container', color: '#6a4c33' },
  { id: 'cnt-5', x: -9, z: 44, w: 9.5, d: 2.8, h: 3.1, material: 'container', color: '#3b4a59' },
  { id: 'cnt-6', x: 10, z: 43, w: 9.5, d: 2.8, h: 3.1, material: 'container', color: '#5d474a' },
  { id: 'cnt-7', x: 22, z: 40, w: 2.8, d: 9.5, h: 3.1, material: 'container', color: '#455a66' },
  { id: 'cnt-8', x: -9, z: 35.5, w: 7, d: 2.6, h: 3.1, material: 'container', color: '#4f5244' },
  { id: 'cnt-9', x: 10, z: 35.5, w: 7, d: 2.6, h: 3.1, material: 'container', color: '#5e4234' },

  // Diagonal / Corner Yard Ruins (NW, NE, SW, SE quadrants)
  { id: 'nw-1', x: -41, z: -33, w: 8, d: 1.4, h: 3.6, material: 'brick' },
  { id: 'nw-2', x: -37, z: -42, w: 1.4, d: 9, h: 3.6, material: 'brick' },
  { id: 'ne-1', x: 40, z: -33, w: 8, d: 1.4, h: 3.6, material: 'brick' },
  { id: 'ne-2', x: 38, z: -42, w: 1.4, d: 9, h: 3.6, material: 'brick' },
  { id: 'sw-1', x: -40, z: 33, w: 9, d: 1.4, h: 3.2, material: 'fence' },
  { id: 'sw-2', x: -39, z: 42, w: 1.4, d: 8, h: 3.2, material: 'stone' },
  { id: 'se-1', x: 40, z: 33, w: 9, d: 1.4, h: 3.2, material: 'fence' },
  { id: 'se-2', x: 39, z: 42, w: 1.4, d: 8, h: 3.2, material: 'stone' },
];

/**
 * Practical night lanterns & sconces placed around landmarks.
 * Only 6 have real Three.js PointLights to stay smooth on Android & iOS.
 */
export const MAP_LANTERNS: LanternSpec[] = [
  { id: 'ln-tower', x: 0, y: 12.2, z: -18, color: '#ffbe6e', intensity: 28, distance: 32, hasLight: true },
  { id: 'ln-plaza-s', x: 6.8, y: 3.9, z: 13.5, color: '#ffc987', intensity: 14, distance: 22, hasLight: true },
  { id: 'ln-wh-c', x: 0, y: 4.9, z: -38, color: '#a8ccff', intensity: 16, distance: 26, hasLight: true },
  { id: 'ln-gh-c', x: 36, y: 3.8, z: 0, color: '#b4e8ac', intensity: 12, distance: 22, hasLight: true },
  { id: 'ln-cl-c', x: -36, y: 3.5, z: 0, color: '#ffbe7d', intensity: 14, distance: 22, hasLight: true },
  { id: 'ln-yard-c', x: 0, y: 4.2, z: 38, color: '#ffc07a', intensity: 14, distance: 24, hasLight: true },
  // Emissive-only accent lamps for distant navigation silhouettes
  { id: 'ln-plaza-sl', x: -6.8, y: 3.9, z: 13.5, color: '#ffc987', intensity: 0, distance: 0, hasLight: false },
  { id: 'ln-wh-door', x: 0, y: 4.6, z: -26.8, color: '#ffc987', intensity: 0, distance: 0, hasLight: false },
  { id: 'ln-wh-w', x: -24.5, y: 4.2, z: -37.5, color: '#ffc987', intensity: 0, distance: 0, hasLight: false },
  { id: 'ln-wh-e', x: 24.5, y: 4.2, z: -37.5, color: '#ffc987', intensity: 0, distance: 0, hasLight: false },
  { id: 'ln-plaza-w', x: -16, y: 3.8, z: 0, color: '#a8cbf5', intensity: 0, distance: 0, hasLight: false },
  { id: 'ln-plaza-e', x: 16, y: 3.8, z: 0, color: '#a8cbf5', intensity: 0, distance: 0, hasLight: false },
  { id: 'ln-nw', x: -41, y: 3.4, z: -36, color: '#ffc07a', intensity: 0, distance: 0, hasLight: false },
  { id: 'ln-ne', x: 40, y: 3.4, z: -36, color: '#ffc07a', intensity: 0, distance: 0, hasLight: false },
  { id: 'ln-sw', x: -40, y: 3.4, z: 36, color: '#ffc07a', intensity: 0, distance: 0, hasLight: false },
  { id: 'ln-se', x: 40, y: 3.4, z: 36, color: '#ffc07a', intensity: 0, distance: 0, hasLight: false },
];

export const DECOR_TREES: Array<{ x: number; z: number; scale: number }> = [
  { x: -16, z: -18, scale: 1.05 },
  { x: 16, z: -18, scale: 0.96 },
  { x: -46, z: -26, scale: 1.2 },
  { x: -47, z: -45, scale: 1.3 },
  { x: 46, z: -26, scale: 1.15 },
  { x: 47, z: -45, scale: 1.25 },
  { x: -46, z: 26, scale: 1.1 },
  { x: -46, z: 46, scale: 1.22 },
  { x: 46, z: 26, scale: 1.18 },
  { x: 47, z: 46, scale: 1.12 },
  { x: -31, z: 26, scale: 0.92 },
  { x: 31, z: 26, scale: 0.95 },
  { x: 24, z: -23, scale: 0.9 },
  { x: -24, z: -23, scale: 1.0 },
  { x: 48, z: -9, scale: 1.08 },
  { x: 48, z: 4, scale: 1.0 },
  { x: -49, z: -4, scale: 1.06 },
  { x: -49, z: 18, scale: 1.12 },
];

export const BASE_HIDING_SPOTS: Omit<HidingSpot, 'occupantId'>[] = [
  // Central plaza
  { id: 'hs-p1', kind: 'crate', x: -11.5, z: -7.1, yaw: 0, color: '#6e5239', custom: false, ownerId: null },
  { id: 'hs-p2', kind: 'barrel', x: 11.5, z: -7.1, yaw: 0.4, color: '#485566', custom: false, ownerId: null },
  { id: 'hs-p3', kind: 'tarp', x: -11.5, z: 7.1, yaw: 0.2, color: '#4c5941', custom: false, ownerId: null },
  { id: 'hs-p4', kind: 'crate', x: 11.5, z: 7.1, yaw: -0.3, color: '#784e3d', custom: false, ownerId: null },

  // North warehouse
  { id: 'hs-w1', kind: 'wardrobe', x: -23.5, z: -45.8, yaw: 0, color: '#6e5239', custom: false, ownerId: null },
  { id: 'hs-w2', kind: 'crate', x: -18.2, z: -40, yaw: 1.57, color: '#784e3d', custom: false, ownerId: null },
  { id: 'hs-w3', kind: 'barrel', x: -7, z: -38.8, yaw: 0.5, color: '#485566', custom: false, ownerId: null },
  { id: 'hs-w4', kind: 'tarp', x: 0, z: -45.6, yaw: 0, color: '#4c5941', custom: false, ownerId: null },
  { id: 'hs-w5', kind: 'crate', x: 7, z: -43.8, yaw: 0.1, color: '#6e5239', custom: false, ownerId: null },
  { id: 'hs-w6', kind: 'wardrobe', x: 23.5, z: -45.8, yaw: 0, color: '#3b4048', custom: false, ownerId: null },
  { id: 'hs-w7', kind: 'barrel', x: 18.2, z: -38.2, yaw: 0.9, color: '#485566', custom: false, ownerId: null },
  { id: 'hs-w8', kind: 'tarp', x: -23, z: -30.5, yaw: 0.4, color: '#4c5941', custom: false, ownerId: null },

  // East hedge maze & greenhouse
  { id: 'hs-e1', kind: 'bush', x: 24.5, z: -13.5, yaw: 0.3, color: '#375239', custom: false, ownerId: null },
  { id: 'hs-e2', kind: 'bush', x: 31.2, z: -13.5, yaw: 1.1, color: '#375239', custom: false, ownerId: null },
  { id: 'hs-e3', kind: 'bush', x: 46, z: -13, yaw: 0.7, color: '#3b573b', custom: false, ownerId: null },
  { id: 'hs-e4', kind: 'bush', x: 24.5, z: 13.5, yaw: 2.0, color: '#375239', custom: false, ownerId: null },
  { id: 'hs-e5', kind: 'tarp', x: 39, z: 13.5, yaw: 0, color: '#4c5941', custom: false, ownerId: null },
  { id: 'hs-e6', kind: 'crate', x: 46.5, z: 4, yaw: -1.57, color: '#6e5239', custom: false, ownerId: null },

  // West cloister & guardhouse
  { id: 'hs-c1', kind: 'wardrobe', x: -39.5, z: -2.5, yaw: 1.57, color: '#6e5239', custom: false, ownerId: null },
  { id: 'hs-c2', kind: 'barrel', x: -34.5, z: 2.2, yaw: 0.6, color: '#485566', custom: false, ownerId: null },
  { id: 'hs-c3', kind: 'crate', x: -46.5, z: -13, yaw: 0.2, color: '#784e3d', custom: false, ownerId: null },
  { id: 'hs-c4', kind: 'tarp', x: -46.5, z: 13, yaw: -0.2, color: '#4c5941', custom: false, ownerId: null },
  { id: 'hs-c5', kind: 'wardrobe', x: -24.5, z: -14.2, yaw: 0, color: '#3b4048', custom: false, ownerId: null },

  // South container yard
  { id: 'hs-s1', kind: 'barrel', x: -16, z: 32.3, yaw: 0.2, color: '#485566', custom: false, ownerId: null },
  { id: 'hs-s2', kind: 'crate', x: 4.1, z: 33, yaw: 1.57, color: '#6e5239', custom: false, ownerId: null },
  { id: 'hs-s3', kind: 'tarp', x: 16, z: 32.3, yaw: 0.5, color: '#4c5941', custom: false, ownerId: null },
  { id: 'hs-s4', kind: 'crate', x: -15.5, z: 46.8, yaw: 0.1, color: '#784e3d', custom: false, ownerId: null },
  { id: 'hs-s5', kind: 'barrel', x: 15.5, z: 46.8, yaw: 1.0, color: '#485566', custom: false, ownerId: null },

  // Outer ruins corners
  { id: 'hs-o1', kind: 'bush', x: -44, z: -44, yaw: 0.4, color: '#375239', custom: false, ownerId: null },
  { id: 'hs-o2', kind: 'bush', x: 44, z: -44, yaw: 1.6, color: '#375239', custom: false, ownerId: null },
  { id: 'hs-o3', kind: 'crate', x: -44, z: 44, yaw: 0.8, color: '#6e5239', custom: false, ownerId: null },
  { id: 'hs-o4', kind: 'tarp', x: 44, z: 44, yaw: -0.6, color: '#4c5941', custom: false, ownerId: null },
];

/**
 * Guaranteed open spawn points around the central courtyard facing open lanes.
 */
export const SPAWN_POINTS: Array<{ x: number; z: number; yaw: number }> = [
  { x: 0, z: 12, yaw: 0 },       // Main spawn facing north toward Clock Tower!
  { x: -4, z: 12, yaw: 0.1 },
  { x: 4, z: 12, yaw: -0.1 },
  { x: -8, z: 0, yaw: -Math.PI / 2 },
  { x: 8, z: 0, yaw: Math.PI / 2 },
  { x: 0, z: -3, yaw: 0 },
  { x: -4, z: 6, yaw: 0 },
  { x: 4, z: 6, yaw: 0 },
  { x: -16, z: 0, yaw: -Math.PI / 2 },
  { x: 16, z: 0, yaw: Math.PI / 2 },
  { x: 0, z: -34, yaw: Math.PI },
  { x: -12, z: -32, yaw: 0 },
  { x: 13.5, z: -32, yaw: 0 },
  { x: 0, z: 22, yaw: Math.PI },
  { x: -8, z: 20, yaw: 0.3 },
  { x: 8, z: 20, yaw: -0.3 },
];

export const SEEKER_SPAWN: { x: number; z: number; yaw: number } = {
  x: 0,
  z: -18,
  yaw: Math.PI, // Facing south down the plaza!
};

export function createInitialHidingSpots(): HidingSpot[] {
  return BASE_HIDING_SPOTS.map((s) => ({ ...s, occupantId: null }));
}

export function getZoneName(pos: Vec2): string {
  if (pos.z < -27 && Math.abs(pos.x) < 27) return 'Северный склад';
  if (pos.x > 20 && Math.abs(pos.z) < 19) return 'Оранжерея и живая изгородь';
  if (pos.x < -20 && Math.abs(pos.z) < 19) return 'Западный двор и караулка';
  if (pos.z > 24 && Math.abs(pos.x) < 27) return 'Южный грузовой терминал';
  if (Math.abs(pos.x) < 16 && pos.z > -25 && pos.z < 16) return 'Площадь часовой башни';
  return 'Окраина поместья';
}
