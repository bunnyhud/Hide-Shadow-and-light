import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canCatchTarget,
  clampMaxPlayers,
  evaluateRoundOutcome,
  generateRoomCode,
  pickSeekers,
  resolveSeekerCount,
  sanitizeRoomSettings,
  selectNextHostId,
} from './gameRules';
import { DEFAULT_SKIN, type PlayerState } from './types';

function makePlayer(overrides: Partial<PlayerState>): PlayerState {
  return {
    id: overrides.id ?? 'p1',
    name: overrides.name ?? 'Player',
    isHost: false,
    isBot: false,
    role: 'hider',
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    speed: 0,
    flashlightOn: true,
    battery: 100,
    hiddenSpotId: null,
    caught: false,
    crouching: false,
    speaking: false,
    skin: DEFAULT_SKIN,
    ...overrides,
  };
}

test('room size clamps between 2 and 16 players', () => {
  assert.equal(clampMaxPlayers(1), 2);
  assert.equal(clampMaxPlayers(8), 8);
  assert.equal(clampMaxPlayers(32), 16);
  const sanitized = sanitizeRoomSettings({ maxPlayers: 99, hideDuration: 5 });
  assert.equal(sanitized.maxPlayers, 16);
  assert.equal(sanitized.hideDuration, 10);
});

test('room code generator avoids collisions', () => {
  const used = new Set<string>(['ABCD']);
  const code = generateRoomCode(used);
  assert.equal(code.length, 4);
  assert.notEqual(code, 'ABCD');
});

test('seeker selection always leaves at least one hider', () => {
  assert.equal(resolveSeekerCount(2, 3), 1);
  assert.equal(resolveSeekerCount(16, 3), 3);
  const players = [
    makePlayer({ id: 'a' }),
    makePlayer({ id: 'b' }),
    makePlayer({ id: 'c' }),
    makePlayer({ id: 'd' }),
  ];
  const picked = pickSeekers(players, 1, () => 0.25);
  assert.equal(picked.length, 1);
  assert.ok(['a', 'b', 'c', 'd'].includes(picked[0]));
});

test('catch validation enforces role, distance, and line-of-sight', () => {
  const seeker = makePlayer({ id: 's', role: 'seeker', x: 0, z: 0 });
  const closeHider = makePlayer({ id: 'h1', role: 'hider', x: 2, z: 0 });
  const farHider = makePlayer({ id: 'h2', role: 'hider', x: 8, z: 0 });
  const behindWall = makePlayer({ id: 'h3', role: 'hider', x: 0, z: -2 }); // open north of origin
  assert.equal(canCatchTarget(seeker, closeHider), true);
  assert.equal(canCatchTarget(seeker, farHider), false);
  assert.equal(canCatchTarget(seeker, behindWall), true);
});

test('round outcome declares seekers or hiders victory accurately', () => {
  const s = makePlayer({ id: 's', name: 'Охотник', role: 'seeker' });
  const h1 = makePlayer({ id: 'h1', name: 'Анна', role: 'hider', caught: true });
  const h2 = makePlayer({ id: 'h2', name: 'Лев', role: 'hider', caught: false });

  assert.equal(evaluateRoundOutcome([s, h1, h2], 60, 120), null);
  const hidersWin = evaluateRoundOutcome([s, h1, h2], 0, 180);
  assert.equal(hidersWin?.winner, 'hiders');
  assert.deepEqual(hidersWin?.survivors, ['Лев']);

  h2.caught = true;
  const seekersWin = evaluateRoundOutcome([s, h1, h2], 45, 135);
  assert.equal(seekersWin?.winner, 'seekers');
  assert.equal(seekersWin?.caughtCount, 2);
});

test('host migration prefers real human players over bots', () => {
  const players = [
    makePlayer({ id: 'bot-1', isBot: true }),
    makePlayer({ id: 'human-2', isBot: false }),
  ];
  assert.equal(selectNextHostId(players), 'human-2');
});
