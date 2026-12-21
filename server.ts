import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { canPlaceHidingSpot, resolveCircleWallCollision } from './src/shared/collision.ts';
import {
  canCatchTarget,
  evaluateRoundOutcome,
  generateRoomCode,
  pickSeekers,
  sanitizeName,
  sanitizeRoomSettings,
  selectNextHostId,
} from './src/shared/gameRules.ts';
import {
  createInitialHidingSpots,
  MAX_CUSTOM_SPOTS_PER_ROOM,
  SEEKER_SPAWN,
  SPAWN_POINTS,
} from './src/shared/mapData.ts';
import {
  DEFAULT_SKIN,
  type ChatMessage,
  type ClientMessage,
  type GamePhase,
  type HidingSpot,
  type PlayerSkin,
  type PlayerState,
  type RoomListItem,
  type RoomSettings,
  type RoomSnapshot,
  type RoundSummary,
  type ServerMessage,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const BOT_NAMES = ['Кеша', 'Соня', 'Марк', 'Ника', 'Даня', 'Вика', 'Егор', 'Лиза'];
const BOT_COLORS = ['#355246', '#6b3338', '#8d6437', '#3a426e', '#2c5c63', '#7c4530'];

interface BotBrain {
  targetX: number;
  targetZ: number;
  thinkTimer: number;
  catchCooldown: number;
}

interface Room {
  code: string;
  name: string;
  hostId: string;
  phase: GamePhase;
  phaseTimeLeft: number;
  seekElapsed: number;
  roundNumber: number;
  settings: RoomSettings;
  players: Map<string, PlayerState>;
  botBrains: Map<string, BotBrain>;
  hidingSpots: HidingSpot[];
  chat: ChatMessage[];
  lastSummary: RoundSummary | null;
  dirty: boolean;
  lastBroadcast: number;
}

interface ClientSession {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
}

const rooms = new Map<string, Room>();
const clients = new Map<string, ClientSession>();
let nextClientSeq = 1;
let nextSpotSeq = 1;
let nextMsgSeq = 1;
let nextBotSeq = 1;

function sanitizeSkin(input?: Partial<PlayerSkin>): PlayerSkin {
  const validColor = (c: unknown, fallback: string) =>
    typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : fallback;
  const headgearList = ['none', 'hood', 'beanie', 'cap', 'helmet', 'mask', 'ears'] as const;
  const backpackList = ['pack', 'radio', 'cape', 'lantern', 'none'] as const;
  const beamList = ['halogen', 'tactical', 'amber', 'moon'] as const;

  return {
    primaryColor: validColor(input?.primaryColor, DEFAULT_SKIN.primaryColor),
    accentColor: validColor(input?.accentColor, DEFAULT_SKIN.accentColor),
    visorColor: validColor(input?.visorColor, DEFAULT_SKIN.visorColor),
    headgear: headgearList.includes(input?.headgear as (typeof headgearList)[number])
      ? (input!.headgear as PlayerSkin['headgear'])
      : DEFAULT_SKIN.headgear,
    backpack: backpackList.includes(input?.backpack as (typeof backpackList)[number])
      ? (input!.backpack as PlayerSkin['backpack'])
      : DEFAULT_SKIN.backpack,
    beamTint: beamList.includes(input?.beamTint as (typeof beamList)[number])
      ? (input!.beamTint as PlayerSkin['beamTint'])
      : DEFAULT_SKIN.beamTint,
  };
}

function getRoomList(): RoomListItem[] {
  return Array.from(rooms.values())
    .map((r) => ({
      code: r.code,
      name: r.name,
      playerCount: r.players.size,
      maxPlayers: r.settings.maxPlayers,
      phase: r.phase,
      darknessLevel: r.settings.darknessLevel,
    }))
    .sort((a, b) => b.playerCount - a.playerCount);
}

function makeRoomSnapshot(room: Room): RoomSnapshot {
  return {
    code: room.code,
    name: room.name,
    hostId: room.hostId,
    phase: room.phase,
    phaseTimeLeft: Math.max(0, Math.ceil(room.phaseTimeLeft)),
    roundNumber: room.roundNumber,
    settings: room.settings,
    players: Array.from(room.players.values()),
    hidingSpots: room.hidingSpots,
    chat: room.chat.slice(-24),
    lastSummary: room.lastSummary,
  };
}

function sendJson(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: Room, msg: ServerMessage): void {
  const payload = JSON.stringify(msg);
  for (const playerId of room.players.keys()) {
    const client = clients.get(playerId);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function pushSystemChat(room: Room, text: string): void {
  const message: ChatMessage = {
    id: `m-${nextMsgSeq++}`,
    senderId: 'system',
    senderName: 'Система',
    text,
    ts: Date.now(),
    system: true,
  };
  room.chat.push(message);
  if (room.chat.length > 40) room.chat.shift();
  broadcastRoom(room, { type: 'event:chat', message });
}

function addRoom(hostId: string, name: string | undefined, settingsInput?: Partial<RoomSettings>): Room {
  const code = generateRoomCode(new Set(rooms.keys()));
  const settings = sanitizeRoomSettings(settingsInput);
  const room: Room = {
    code,
    name: sanitizeName(name, `Комната ${code}`),
    hostId,
    phase: 'lobby',
    phaseTimeLeft: 0,
    seekElapsed: 0,
    roundNumber: 0,
    settings,
    players: new Map(),
    botBrains: new Map(),
    hidingSpots: createInitialHidingSpots(),
    chat: [],
    lastSummary: null,
    dirty: false,
    lastBroadcast: Date.now(),
  };
  rooms.set(code, room);
  return room;
}

function releaseSpotForPlayer(room: Room, player: PlayerState): void {
  if (!player.hiddenSpotId) return;
  const spot = room.hidingSpots.find((s) => s.id === player.hiddenSpotId);
  if (spot && spot.occupantId === player.id) {
    spot.occupantId = null;
  }
  player.hiddenSpotId = null;
}

function leaveCurrentRoom(session: ClientSession): void {
  if (!session.roomCode) return;
  const room = rooms.get(session.roomCode);
  session.roomCode = null;
  if (!room) return;

  const player = room.players.get(session.id);
  if (player) {
    releaseSpotForPlayer(room, player);
    room.players.delete(session.id);
    pushSystemChat(room, `${player.name} вышел из комнаты`);
  }

  const remainingHumans = Array.from(room.players.values()).filter((p) => !p.isBot);
  if (remainingHumans.length === 0) {
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === session.id) {
    const newHost = selectNextHostId(Array.from(room.players.values()));
    if (newHost) {
      room.hostId = newHost;
      for (const p of room.players.values()) p.isHost = p.id === newHost;
      const hostPlayer = room.players.get(newHost);
      if (hostPlayer) pushSystemChat(room, `${hostPlayer.name} теперь хост комнаты`);
    }
  }

  room.dirty = true;
}

function spawnIndexFor(index: number) {
  return SPAWN_POINTS[index % SPAWN_POINTS.length];
}

function startRound(room: Room): void {
  const players = Array.from(room.players.values());
  if (players.length === 0) return;

  // Release all hiding spots
  for (const spot of room.hidingSpots) spot.occupantId = null;

  room.roundNumber += 1;
  room.phase = 'hiding';
  room.phaseTimeLeft = room.settings.hideDuration;
  room.seekElapsed = 0;
  room.lastSummary = null;

  const seekerIds = new Set(
    players.length >= 2 ? pickSeekers(players, room.settings.seekerCount) : [],
  );

  let hiderIdx = 0;
  for (const p of players) {
    p.caught = false;
    p.hiddenSpotId = null;
    p.crouching = false;
    p.battery = 100;
    p.flashlightOn = true;

    if (seekerIds.has(p.id)) {
      p.role = 'seeker';
      p.x = SEEKER_SPAWN.x;
      p.z = SEEKER_SPAWN.z;
      p.yaw = SEEKER_SPAWN.yaw;
      p.pitch = 0;
    } else {
      p.role = 'hider';
      const sp = spawnIndexFor(hiderIdx++);
      p.x = sp.x;
      p.z = sp.z;
      p.yaw = sp.yaw;
      p.pitch = 0;
    }

    if (p.isBot) {
      room.botBrains.set(p.id, {
        targetX: p.x + (Math.random() - 0.5) * 18,
        targetZ: p.z + (Math.random() - 0.5) * 18,
        thinkTimer: 0.5,
        catchCooldown: 1.5,
      });
    }
  }

  const seekerNames = players
    .filter((p) => p.role === 'seeker')
    .map((p) => p.name)
    .join(', ');

  pushSystemChat(
    room,
    seekerNames
      ? `Раунд ${room.roundNumber}! Водящий: ${seekerNames}. Прячьтесь (${room.settings.hideDuration} с).`
      : `Свободный раунд ${room.roundNumber}: исследуйте карту или добавьте ботов.`,
  );
  broadcastRoom(room, { type: 'event:phase', phase: room.phase, phaseTimeLeft: Math.ceil(room.phaseTimeLeft) });
  room.dirty = true;
}

function performCatch(room: Room, seeker: PlayerState): void {
  if (room.phase !== 'seeking' || seeker.role !== 'seeker') return;
  for (const target of room.players.values()) {
    if (!canCatchTarget(seeker, target)) continue;
    releaseSpotForPlayer(room, target);
    target.caught = true;
    target.role = 'spectator';
    target.flashlightOn = true;

    broadcastRoom(room, {
      type: 'event:caught',
      seekerId: seeker.id,
      hiderId: target.id,
      seekerName: seeker.name,
      hiderName: target.name,
    });
    pushSystemChat(room, `${seeker.name} нашел игрока ${target.name}`);

    const outcome = evaluateRoundOutcome(
      Array.from(room.players.values()),
      room.phaseTimeLeft,
      room.seekElapsed,
    );
    if (outcome) {
      room.phase = 'ended';
      room.lastSummary = outcome;
      room.phaseTimeLeft = 0;
      broadcastRoom(room, { type: 'event:phase', phase: 'ended', phaseTimeLeft: 0 });
    }
    room.dirty = true;
    break;
  }
}

function tickBots(room: Room, dt: number): void {
  const players = Array.from(room.players.values());
  const aliveHiders = players.filter((p) => p.role === 'hider' && !p.caught);

  for (const p of players) {
    if (!p.isBot) continue;
    let brain = room.botBrains.get(p.id);
    if (!brain) {
      brain = { targetX: 0, targetZ: 0, thinkTimer: 0.2, catchCooldown: 1 };
      room.botBrains.set(p.id, brain);
    }

    if (p.hiddenSpotId) {
      p.speed = 0;
      if (room.phase === 'lobby' || Math.random() < dt * 0.03) {
        releaseSpotForPlayer(room, p);
      }
      continue;
    }

    brain.thinkTimer -= dt;
    brain.catchCooldown = Math.max(0, brain.catchCooldown - dt);

    if (p.role === 'seeker' && room.phase === 'hiding') {
      // Seeker waits near clock tower during hiding countdown
      p.speed = 0;
      p.yaw += dt * 0.8;
      continue;
    }

    if (p.role === 'seeker' && room.phase === 'seeking' && aliveHiders.length > 0) {
      // Seek nearest visible or wandering hider
      let nearest = aliveHiders[0];
      let bestDist = Infinity;
      for (const h of aliveHiders) {
        const d = Math.hypot(h.x - p.x, h.z - p.z);
        if (h.hiddenSpotId) {
          if (d < 8 && d < bestDist) {
            bestDist = d;
            nearest = h;
          }
        } else if (d < bestDist) {
          bestDist = d;
          nearest = h;
        }
      }
      if (bestDist < 18) {
        brain.targetX = nearest.x;
        brain.targetZ = nearest.z;
      } else if (brain.thinkTimer <= 0) {
        const sp = SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];
        brain.targetX = sp.x + (Math.random() - 0.5) * 18;
        brain.targetZ = sp.z + (Math.random() - 0.5) * 18;
        brain.thinkTimer = 4 + Math.random() * 4;
      }
      if (brain.catchCooldown <= 0) {
        performCatch(room, p);
        brain.catchCooldown = 0.7;
      }
    } else if (brain.thinkTimer <= 0) {
      // Hider looks for a free hiding spot or wanders calmly
      const freeSpot = room.hidingSpots.find(
        (s) => !s.occupantId && Math.hypot(s.x - p.x, s.z - p.z) < 22,
      );
      if (room.phase === 'hiding' && freeSpot) {
        brain.targetX = freeSpot.x;
        brain.targetZ = freeSpot.z;
        brain.thinkTimer = 5;
      } else {
        brain.targetX = (Math.random() - 0.5) * 86;
        brain.targetZ = (Math.random() - 0.5) * 86;
        brain.thinkTimer = 3.5 + Math.random() * 4;
      }
    }

    const dx = brain.targetX - p.x;
    const dz = brain.targetZ - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1.2) {
      const moveSpeed = p.role === 'seeker' ? 4.4 : room.phase === 'hiding' ? 5.2 : 3.2;
      const nx = dx / dist;
      const nz = dz / dist;
      const resolved = resolveCircleWallCollision(p.x + nx * moveSpeed * dt, p.z + nz * moveSpeed * dt);
      p.x = resolved.x;
      p.z = resolved.z;
      p.yaw = Math.atan2(-nx, -nz);
      p.speed = moveSpeed;
      room.dirty = true;
    } else {
      p.speed = 0;
      if (p.role === 'hider' && room.phase === 'hiding') {
        const spot = room.hidingSpots.find(
          (s) => !s.occupantId && Math.hypot(s.x - p.x, s.z - p.z) < 2.2,
        );
        if (spot) {
          spot.occupantId = p.id;
          p.hiddenSpotId = spot.id;
          p.x = spot.x;
          p.z = spot.z;
          p.flashlightOn = false;
          room.dirty = true;
        }
      }
    }
  }
}

function tickSimulation(): void {
  const dt = 0.05;
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase === 'hiding') {
      room.phaseTimeLeft -= dt;
      if (room.phaseTimeLeft <= 0) {
        room.phase = 'seeking';
        room.phaseTimeLeft = room.settings.seekDuration;
        room.seekElapsed = 0;
        pushSystemChat(room, 'Время пряток вышло! Водящие выходят на поиск.');
        broadcastRoom(room, {
          type: 'event:phase',
          phase: 'seeking',
          phaseTimeLeft: Math.ceil(room.phaseTimeLeft),
        });
        room.dirty = true;
      }
    } else if (room.phase === 'seeking') {
      room.phaseTimeLeft -= dt;
      room.seekElapsed += dt;
      const outcome = evaluateRoundOutcome(
        Array.from(room.players.values()),
        room.phaseTimeLeft,
        room.seekElapsed,
      );
      if (outcome) {
        room.phase = 'ended';
        room.lastSummary = outcome;
        room.phaseTimeLeft = 0;
        broadcastRoom(room, { type: 'event:phase', phase: 'ended', phaseTimeLeft: 0 });
        pushSystemChat(
          room,
          outcome.winner === 'seekers'
            ? 'Водящие победили! Все игроки найдены.'
            : 'Прячущиеся победили! Время раунда истекло.',
        );
        room.dirty = true;
      }
    }

    if (room.botBrains.size > 0) {
      tickBots(room, dt);
    }

    if (room.dirty || (room.phase !== 'lobby' && now - room.lastBroadcast >= 500)) {
      broadcastRoom(room, { type: 'room:state', room: makeRoomSnapshot(room) });
      room.dirty = false;
      room.lastBroadcast = now;
    }
  }
}

function handleMessage(session: ClientSession, raw: string): void {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    return;
  }

  if (msg.type === 'room:list') {
    sendJson(session.ws, { type: 'room:list', rooms: getRoomList() });
    return;
  }

  if (msg.type === 'room:create') {
    leaveCurrentRoom(session);
    const room = addRoom(session.id, msg.roomName, msg.settings);
    const sp = spawnIndexFor(0);
    const player: PlayerState = {
      id: session.id,
      name: sanitizeName(msg.playerName, `Игрок ${session.id.slice(-3)}`),
      isHost: true,
      isBot: false,
      role: 'hider',
      x: sp.x,
      y: 0,
      z: sp.z,
      yaw: sp.yaw,
      pitch: 0,
      speed: 0,
      flashlightOn: true,
      battery: 100,
      hiddenSpotId: null,
      caught: false,
      crouching: false,
      speaking: false,
      skin: sanitizeSkin(msg.skin),
    };
    room.players.set(session.id, player);
    session.roomCode = room.code;
    sendJson(session.ws, { type: 'room:joined', room: makeRoomSnapshot(room), youId: session.id });
    pushSystemChat(room, `Комната ${room.code} создана. Приглашайте от 2 до ${room.settings.maxPlayers} игроков.`);
    return;
  }

  if (msg.type === 'room:join') {
    const code = (msg.code ?? '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      sendJson(session.ws, { type: 'room:error', message: `Комната «${code}» не найдена` });
      return;
    }
    if (room.players.size >= room.settings.maxPlayers) {
      sendJson(session.ws, { type: 'room:error', message: 'Комната заполнена' });
      return;
    }
    leaveCurrentRoom(session);
    const sp = spawnIndexFor(room.players.size);
    const player: PlayerState = {
      id: session.id,
      name: sanitizeName(msg.playerName, `Игрок ${session.id.slice(-3)}`),
      isHost: false,
      isBot: false,
      role: room.phase === 'seeking' ? 'spectator' : 'hider',
      x: sp.x,
      y: 0,
      z: sp.z,
      yaw: sp.yaw,
      pitch: 0,
      speed: 0,
      flashlightOn: true,
      battery: 100,
      hiddenSpotId: null,
      caught: false,
      crouching: false,
      speaking: false,
      skin: sanitizeSkin(msg.skin),
    };
    room.players.set(session.id, player);
    session.roomCode = room.code;
    sendJson(session.ws, { type: 'room:joined', room: makeRoomSnapshot(room), youId: session.id });
    pushSystemChat(room, `${player.name} присоединился к комнате`);
    room.dirty = true;
    return;
  }

  if (msg.type === 'room:leave') {
    leaveCurrentRoom(session);
    sendJson(session.ws, { type: 'room:list', rooms: getRoomList() });
    return;
  }

  if (!session.roomCode) return;
  const room = rooms.get(session.roomCode);
  if (!room) return;
  const player = room.players.get(session.id);
  if (!player) return;

  switch (msg.type) {
    case 'room:settings': {
      if (room.hostId !== session.id) return;
      room.settings = sanitizeRoomSettings({ ...room.settings, ...msg.settings });
      room.dirty = true;
      break;
    }
    case 'room:start': {
      if (room.hostId !== session.id) return;
      startRound(room);
      break;
    }
    case 'room:reset': {
      if (room.hostId !== session.id) return;
      room.phase = 'lobby';
      room.phaseTimeLeft = 0;
      room.lastSummary = null;
      for (const spot of room.hidingSpots) spot.occupantId = null;
      let idx = 0;
      for (const p of room.players.values()) {
        p.role = 'hider';
        p.caught = false;
        p.hiddenSpotId = null;
        p.battery = 100;
        const sp = spawnIndexFor(idx++);
        p.x = sp.x;
        p.z = sp.z;
        p.yaw = sp.yaw;
      }
      room.dirty = true;
      break;
    }
    case 'room:add_bot': {
      if (room.hostId !== session.id) return;
      if (room.players.size >= room.settings.maxPlayers) {
        sendJson(session.ws, { type: 'room:error', message: 'Достигнут лимит игроков в комнате' });
        return;
      }
      const id = `bot-${nextBotSeq++}`;
      const idx = nextBotSeq % BOT_NAMES.length;
      const sp = spawnIndexFor(room.players.size);
      room.players.set(id, {
        id,
        name: `${BOT_NAMES[idx]} [Бот]`,
        isHost: false,
        isBot: true,
        role: 'hider',
        x: sp.x,
        y: 0,
        z: sp.z,
        yaw: sp.yaw,
        pitch: 0,
        speed: 0,
        flashlightOn: true,
        battery: 100,
        hiddenSpotId: null,
        caught: false,
        crouching: false,
        speaking: false,
        skin: {
          ...DEFAULT_SKIN,
          primaryColor: BOT_COLORS[nextBotSeq % BOT_COLORS.length],
          headgear: (['beanie', 'cap', 'hood', 'helmet'] as const)[nextBotSeq % 4],
        },
      });
      room.botBrains.set(id, {
        targetX: sp.x + 8,
        targetZ: sp.z - 8,
        thinkTimer: 0.4,
        catchCooldown: 1,
      });
      room.dirty = true;
      break;
    }
    case 'room:remove_bot': {
      if (room.hostId !== session.id) return;
      const bot = Array.from(room.players.values()).find((p) => p.isBot);
      if (bot) {
        releaseSpotForPlayer(room, bot);
        room.players.delete(bot.id);
        room.botBrains.delete(bot.id);
        room.dirty = true;
      }
      break;
    }
    case 'player:move': {
      if (player.hiddenSpotId) {
        player.yaw = Number.isFinite(msg.yaw) ? msg.yaw : player.yaw;
        player.pitch = Number.isFinite(msg.pitch) ? Math.max(-1.2, Math.min(1.2, msg.pitch)) : player.pitch;
        player.flashlightOn = Boolean(msg.flashlightOn);
        player.speaking = Boolean(msg.speaking);
        room.dirty = true;
        return;
      }
      const nextPos = resolveCircleWallCollision(
        Number.isFinite(msg.x) ? msg.x : player.x,
        Number.isFinite(msg.z) ? msg.z : player.z,
      );
      player.x = nextPos.x;
      player.z = nextPos.z;
      player.y = Number.isFinite(msg.y) ? Math.max(0, Math.min(3.5, msg.y)) : 0;
      player.yaw = Number.isFinite(msg.yaw) ? msg.yaw : player.yaw;
      player.pitch = Number.isFinite(msg.pitch) ? Math.max(-1.2, Math.min(1.2, msg.pitch)) : player.pitch;
      player.speed = Number.isFinite(msg.speed) ? Math.max(0, Math.min(12, msg.speed)) : 0;
      player.crouching = Boolean(msg.crouching);
      player.flashlightOn = Boolean(msg.flashlightOn);
      player.battery = Number.isFinite(msg.battery) ? Math.max(0, Math.min(100, msg.battery)) : 100;
      player.speaking = Boolean(msg.speaking);
      room.dirty = true;
      break;
    }
    case 'player:skin': {
      player.name = sanitizeName(msg.name, player.name);
      player.skin = sanitizeSkin(msg.skin);
      room.dirty = true;
      break;
    }
    case 'player:hide': {
      if (player.role === 'seeker') return;
      if (msg.spotId === null) {
        releaseSpotForPlayer(room, player);
        room.dirty = true;
        return;
      }
      const spot = room.hidingSpots.find((s) => s.id === msg.spotId);
      if (!spot || (spot.occupantId && spot.occupantId !== player.id)) return;
      if (Math.hypot(spot.x - player.x, spot.z - player.z) > 4.2) return;
      releaseSpotForPlayer(room, player);
      spot.occupantId = player.id;
      player.hiddenSpotId = spot.id;
      player.x = spot.x;
      player.z = spot.z;
      player.flashlightOn = false;
      room.dirty = true;
      break;
    }
    case 'player:catch': {
      performCatch(room, player);
      break;
    }
    case 'spot:place': {
      if (!room.settings.allowCustomSpots) return;
      const customCount = room.hidingSpots.filter((s) => s.custom).length;
      if (customCount >= MAX_CUSTOM_SPOTS_PER_ROOM) {
        sendJson(session.ws, { type: 'room:error', message: 'Достигнут лимит пользовательских укрытий' });
        return;
      }
      const check = canPlaceHidingSpot(msg.x, msg.z, room.hidingSpots);
      if (!check.ok) {
        sendJson(session.ws, { type: 'room:error', message: check.reason ?? 'Нельзя разместить здесь' });
        return;
      }
      const validKinds = ['wardrobe', 'crate', 'barrel', 'tarp', 'bush'] as const;
      const kind = validKinds.includes(msg.kind) ? msg.kind : 'crate';
      const spot: HidingSpot = {
        id: `cs-${nextSpotSeq++}`,
        kind,
        x: msg.x,
        z: msg.z,
        yaw: Number.isFinite(msg.yaw) ? msg.yaw : 0,
        color: /^#[0-9a-fA-F]{6}$/.test(msg.color) ? msg.color : '#6e5239',
        custom: true,
        ownerId: player.id,
        occupantId: null,
      };
      room.hidingSpots.push(spot);
      broadcastRoom(room, { type: 'event:spot_added', spot });
      room.dirty = true;
      break;
    }
    case 'spot:remove': {
      const idx = room.hidingSpots.findIndex((s) => s.id === msg.spotId && s.custom);
      if (idx === -1) return;
      const spot = room.hidingSpots[idx];
      if (spot.ownerId !== player.id && room.hostId !== player.id) return;
      if (spot.occupantId) {
        const occ = room.players.get(spot.occupantId);
        if (occ) occ.hiddenSpotId = null;
      }
      room.hidingSpots.splice(idx, 1);
      broadcastRoom(room, { type: 'event:spot_removed', spotId: spot.id });
      room.dirty = true;
      break;
    }
    case 'spot:color': {
      const spot = room.hidingSpots.find((s) => s.id === msg.spotId && s.custom);
      if (!spot) return;
      if (/^#[0-9a-fA-F]{6}$/.test(msg.color)) {
        spot.color = msg.color;
        room.dirty = true;
      }
      break;
    }
    case 'chat:send': {
      const text = (msg.text ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 140);
      if (!text) return;
      const chatMsg: ChatMessage = {
        id: `m-${nextMsgSeq++}`,
        senderId: player.id,
        senderName: player.name,
        text,
        ts: Date.now(),
      };
      room.chat.push(chatMsg);
      if (room.chat.length > 40) room.chat.shift();
      broadcastRoom(room, { type: 'event:chat', message: chatMsg });
      break;
    }
    case 'rtc:signal': {
      const target = clients.get(msg.toId);
      if (!target || target.roomCode !== room.code) return;
      sendJson(target.ws, {
        type: 'rtc:signal',
        fromId: session.id,
        signal: msg.signal,
      });
      break;
    }
  }
}

function getLanUrls(port: number): string[] {
  const ifaces = os.networkInterfaces();
  const urls: string[] = [];
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${port}`);
      }
    }
  }
  return urls;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomList() });
  });

  app.get('/api/network', (_req, res) => {
    res.json({
      lanUrls: getLanUrls(PORT),
      port: PORT,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const id = `p-${nextClientSeq++}-${Math.random().toString(36).slice(2, 6)}`;
    const session: ClientSession = { id, ws, roomCode: null };
    clients.set(id, session);

    sendJson(ws, { type: 'welcome', playerId: id, rooms: getRoomList() });

    ws.on('message', (data) => {
      handleMessage(session, String(data));
    });

    ws.on('close', () => {
      leaveCurrentRoom(session);
      clients.delete(id);
    });
  });

  setInterval(tickSimulation, 50);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '.');
    const publicDir = path.resolve(process.cwd(), 'dist');
    const staticDir = publicDir.endsWith('dist') ? publicDir : distDir;
    app.use(express.static(staticDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
