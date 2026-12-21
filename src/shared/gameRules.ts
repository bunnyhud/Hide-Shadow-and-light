import { CATCH_RANGE } from './mapData';
import { hasLineOfSight } from './collision';
import type { PlayerState, RoomSettings, RoundSummary } from './types';

export function clampMaxPlayers(value: number): number {
  if (!Number.isFinite(value)) return 16;
  return Math.max(2, Math.min(16, Math.round(value)));
}

export function sanitizeRoomSettings(input?: Partial<RoomSettings>): RoomSettings {
  return {
    maxPlayers: clampMaxPlayers(input?.maxPlayers ?? 16),
    hideDuration: Math.max(10, Math.min(60, Math.round(input?.hideDuration ?? 25))),
    seekDuration: Math.max(60, Math.min(480, Math.round(input?.seekDuration ?? 180))),
    seekerCount: Math.max(1, Math.min(4, Math.round(input?.seekerCount ?? 1))),
    darknessLevel:
      input?.darknessLevel === 'deep' || input?.darknessLevel === 'twilight'
        ? input.darknessLevel
        : 'night',
    proximityRadius: Math.max(8, Math.min(40, Math.round(input?.proximityRadius ?? 20))),
    allowCustomSpots: input?.allowCustomSpots !== false,
  };
}

export function generateRoomCode(existingCodes: Set<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    if (!existingCodes.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

/**
 * Determine recommended seeker count clamped to keep at least 1 hider.
 */
export function resolveSeekerCount(playerCount: number, requested: number): number {
  if (playerCount <= 1) return 1;
  const maxSeekers = Math.max(1, playerCount - 1);
  return Math.max(1, Math.min(requested, maxSeekers, Math.max(1, Math.floor(playerCount / 2))));
}

/**
 * Select seeker player IDs deterministically when a seed/rng is passed.
 */
export function pickSeekers(
  players: PlayerState[],
  requestedCount: number,
  rng: () => number = Math.random,
): string[] {
  const count = resolveSeekerCount(players.length, requestedCount);
  const ids = players.map((p) => p.id);
  // Fisher-Yates shuffle
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = ids[i];
    ids[i] = ids[j];
    ids[j] = tmp;
  }
  return ids.slice(0, count);
}

/**
 * Validate whether a seeker can catch a hider (range, role, not already caught, clear line-of-sight).
 */
export function canCatchTarget(
  seeker: PlayerState,
  target: PlayerState,
  range: number = CATCH_RANGE,
): boolean {
  if (seeker.id === target.id) return false;
  if (seeker.role !== 'seeker' || target.role !== 'hider') return false;
  if (target.caught) return false;

  const dx = target.x - seeker.x;
  const dz = target.z - seeker.z;
  const distSq = dx * dx + dz * dz;
  // Slightly tighter reach if hider is tucked inside a hiding spot so seeker must inspect closely
  const effectiveRange = target.hiddenSpotId ? range * 0.85 : range;
  if (distSq > effectiveRange * effectiveRange) return false;

  return hasLineOfSight(seeker.x, seeker.z, target.x, target.z);
}

/**
 * Evaluate win state during seeking phase.
 */
export function evaluateRoundOutcome(
  players: PlayerState[],
  phaseTimeLeft: number,
  elapsedSec: number,
): RoundSummary | null {
  const hiders = players.filter((p) => p.role === 'hider');
  const seekers = players.filter((p) => p.role === 'seeker');
  const aliveHiders = hiders.filter((p) => !p.caught);
  const caughtCount = hiders.length - aliveHiders.length;

  if (hiders.length === 0) {
    return null;
  }

  if (aliveHiders.length === 0) {
    return {
      winner: 'seekers',
      durationSec: Math.round(elapsedSec),
      caughtCount,
      totalHiders: hiders.length,
      survivors: [],
      seekers: seekers.map((s) => s.name),
    };
  }

  if (phaseTimeLeft <= 0) {
    return {
      winner: 'hiders',
      durationSec: Math.round(elapsedSec),
      caughtCount,
      totalHiders: hiders.length,
      survivors: aliveHiders.map((h) => h.name),
      seekers: seekers.map((s) => s.name),
    };
  }

  return null;
}

/**
 * Pick a new host when current host leaves.
 */
export function selectNextHostId(players: PlayerState[]): string | null {
  const human = players.find((p) => !p.isBot);
  return human?.id ?? players[0]?.id ?? null;
}

export function sanitizeName(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : fallback;
}
