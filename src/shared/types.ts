export type PlayerRole = 'hider' | 'seeker' | 'spectator';

export type GamePhase = 'lobby' | 'hiding' | 'seeking' | 'ended';

export type HeadgearType = 'none' | 'hood' | 'beanie' | 'cap' | 'helmet' | 'mask' | 'ears';

export type BackpackType = 'pack' | 'radio' | 'cape' | 'lantern' | 'none';

export type BeamTint = 'halogen' | 'tactical' | 'amber' | 'moon';

export type HidingSpotKind = 'wardrobe' | 'crate' | 'barrel' | 'tarp' | 'bush';

export type QualityTier = 'auto' | 'high' | 'medium' | 'low';

export type VoiceMode = 'proximity' | 'global';

export interface PlayerSkin {
  primaryColor: string;
  accentColor: string;
  visorColor: string;
  headgear: HeadgearType;
  backpack: BackpackType;
  beamTint: BeamTint;
}

export interface Vec2 {
  x: number;
  z: number;
}

export interface WallRect {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  material: 'stone' | 'brick' | 'concrete' | 'hedge' | 'container' | 'wood' | 'fence';
  color?: string;
}

export interface LanternSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  distance: number;
  hasLight: boolean;
}

export interface HidingSpot {
  id: string;
  kind: HidingSpotKind;
  x: number;
  z: number;
  yaw: number;
  color: string;
  custom: boolean;
  ownerId: string | null;
  occupantId: string | null;
}

export interface PlayerState {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  role: PlayerRole;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  flashlightOn: boolean;
  battery: number;
  hiddenSpotId: string | null;
  caught: boolean;
  crouching: boolean;
  speaking: boolean;
  skin: PlayerSkin;
}

export interface RoomSettings {
  maxPlayers: number;
  hideDuration: number;
  seekDuration: number;
  seekerCount: number;
  darknessLevel: 'deep' | 'night' | 'twilight';
  proximityRadius: number;
  allowCustomSpots: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  ts: number;
  system?: boolean;
}

export interface RoundSummary {
  winner: 'hiders' | 'seekers' | 'draw';
  durationSec: number;
  caughtCount: number;
  totalHiders: number;
  survivors: string[];
  seekers: string[];
}

export interface RoomSnapshot {
  code: string;
  name: string;
  hostId: string;
  phase: GamePhase;
  phaseTimeLeft: number;
  roundNumber: number;
  settings: RoomSettings;
  players: PlayerState[];
  hidingSpots: HidingSpot[];
  chat: ChatMessage[];
  lastSummary: RoundSummary | null;
}

export interface RoomListItem {
  code: string;
  name: string;
  playerCount: number;
  maxPlayers: number;
  phase: GamePhase;
  darknessLevel: RoomSettings['darknessLevel'];
}

export interface SkinPresetOption {
  label: string;
  value: string;
}

export const OUTFIT_COLORS: SkinPresetOption[] = [
  { label: 'Сланец', value: '#3b4a5e' },
  { label: 'Хвоя', value: '#355246' },
  { label: 'Бордо', value: '#6b3338' },
  { label: 'Охра', value: '#8d6437' },
  { label: 'Графит', value: '#2f3540' },
  { label: 'Индиго', value: '#3a426e' },
  { label: 'Песок', value: '#8c806c' },
  { label: 'Ржавчина', value: '#7c4530' },
  { label: 'Тиал', value: '#2c5c63' },
  { label: 'Пепел', value: '#676f7d' },
];

export const ACCENT_COLORS: SkinPresetOption[] = [
  { label: 'Янтарь', value: '#e2a447' },
  { label: 'Лёд', value: '#7cc4e8' },
  { label: 'Медь', value: '#c97848' },
  { label: 'Мята', value: '#63b89b' },
  { label: 'Коралл', value: '#d9665e' },
  { label: 'Серебро', value: '#cbd5e1' },
];

export const SPOT_COLORS: SkinPresetOption[] = [
  { label: 'Дуб', value: '#6e5239' },
  { label: 'Олива', value: '#4c5941' },
  { label: 'Сталь', value: '#485566' },
  { label: 'Глина', value: '#784e3d' },
  { label: 'Графит', value: '#3b4048' },
];

export const BEAM_TINT_HEX: Record<BeamTint, number> = {
  halogen: 0xffe8bd,
  tactical: 0xd9ecff,
  amber: 0xffb86c,
  moon: 0xaad4ff,
};

export const DEFAULT_SKIN: PlayerSkin = {
  primaryColor: '#3b4a5e',
  accentColor: '#e2a447',
  visorColor: '#b9d8f0',
  headgear: 'hood',
  backpack: 'pack',
  beamTint: 'halogen',
};

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  maxPlayers: 16,
  hideDuration: 25,
  seekDuration: 180,
  seekerCount: 1,
  darknessLevel: 'night',
  proximityRadius: 20,
  allowCustomSpots: true,
};

export type ClientMessage =
  | { type: 'room:list' }
  | { type: 'room:create'; roomName?: string; settings?: Partial<RoomSettings>; playerName: string; skin: PlayerSkin }
  | { type: 'room:join'; code: string; playerName: string; skin: PlayerSkin }
  | { type: 'room:leave' }
  | { type: 'room:settings'; settings: Partial<RoomSettings> }
  | { type: 'room:start' }
  | { type: 'room:reset' }
  | { type: 'room:add_bot' }
  | { type: 'room:remove_bot' }
  | {
      type: 'player:move';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      speed: number;
      crouching: boolean;
      flashlightOn: boolean;
      battery: number;
      speaking: boolean;
    }
  | { type: 'player:skin'; name: string; skin: PlayerSkin }
  | { type: 'player:hide'; spotId: string | null }
  | { type: 'player:catch' }
  | { type: 'spot:place'; kind: HidingSpotKind; x: number; z: number; yaw: number; color: string }
  | { type: 'spot:remove'; spotId: string }
  | { type: 'spot:color'; spotId: string; color: string }
  | { type: 'chat:send'; text: string }
  | { type: 'rtc:signal'; toId: string; signal: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } };

export type ServerMessage =
  | { type: 'welcome'; playerId: string; rooms: RoomListItem[] }
  | { type: 'room:list'; rooms: RoomListItem[] }
  | { type: 'room:joined'; room: RoomSnapshot; youId: string }
  | { type: 'room:state'; room: RoomSnapshot }
  | { type: 'room:error'; message: string }
  | { type: 'event:caught'; seekerId: string; hiderId: string; seekerName: string; hiderName: string }
  | { type: 'event:phase'; phase: GamePhase; phaseTimeLeft: number }
  | { type: 'event:spot_added'; spot: HidingSpot }
  | { type: 'event:spot_removed'; spotId: string }
  | { type: 'event:chat'; message: ChatMessage }
  | { type: 'rtc:signal'; fromId: string; signal: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } };
