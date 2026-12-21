import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Camera,
  EyeOff,
  Flashlight,
  FlashlightOff,
  Mic,
  MicOff,
  Pause,
  Send,
  Shirt,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { HudTelemetry } from '../game/engine';
import { SPOT_COLORS, type HidingSpotKind, type RoomSnapshot } from '../shared/types';

interface HudOverlayProps {
  room: RoomSnapshot | null;
  youId: string;
  hud: HudTelemetry;
  micActive: boolean;
  micLevel: number;
  voiceStatus: string;
  audioMuted: boolean;
  showTouchControls: boolean;
  buildKind: HidingSpotKind;
  buildColor: string;
  onJoystickMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onToggleFlashlight: () => void;
  onPrimaryAction: () => void;
  onJump: () => void;
  onToggleBuild: (kind?: HidingSpotKind, color?: string) => void;
  onConfirmBuild: () => void;
  onCancelBuild: () => void;
  onRemoveSpot: () => void;
  onToggleCamera: () => void;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onOpenRooms: () => void;
  onOpenSkin: () => void;
  onPause: () => void;
  onSendChat: (text: string) => void;
  onSetMinimapRef: (el: HTMLCanvasElement | null) => void;
  noticeText: string | null;
}

const SPOT_KINDS: Array<{ id: HidingSpotKind; label: string }> = [
  { id: 'crate', label: 'Ящик' },
  { id: 'wardrobe', label: 'Шкаф' },
  { id: 'barrel', label: 'Бочки' },
  { id: 'tarp', label: 'Брезент' },
  { id: 'bush', label: 'Куст' },
];

const SPOT_KIND_LABELS: Record<HidingSpotKind, string> = {
  crate: 'ящик',
  wardrobe: 'шкаф',
  barrel: 'бочки',
  tarp: 'брезент',
  bush: 'куст',
};

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function HudOverlay({
  room,
  youId,
  hud,
  micActive,
  micLevel,
  voiceStatus,
  audioMuted,
  showTouchControls,
  buildKind,
  buildColor,
  onJoystickMove,
  onLookDelta,
  onToggleFlashlight,
  onPrimaryAction,
  onJump,
  onToggleBuild,
  onConfirmBuild,
  onCancelBuild,
  onRemoveSpot,
  onToggleCamera,
  onToggleVoice,
  onToggleMute,
  onOpenRooms,
  onOpenSkin,
  onPause,
  onSendChat,
  onSetMinimapRef,
  noticeText,
}: HudOverlayProps) {
  const you = room?.players.find((p) => p.id === youId) ?? null;
  const role = you?.role ?? 'hider';
  const phase = room?.phase ?? 'lobby';
  const hidersAlive = room ? room.players.filter((p) => p.role === 'hider' && !p.caught).length : 0;
  const recentChat = room?.chat.slice(-3) ?? [];

  // Mobile Virtual Analog Joystick state
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });

  // Mobile right-side Touch Look state
  const lookPointerId = useRef<number | null>(null);
  const lookLastPos = useRef({ x: 0, y: 0 });

  // Compact quick-chat input toggle
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState('');

  useEffect(() => {
    const clearTouch = () => {
      joyPointerId.current = null;
      lookPointerId.current = null;
      setKnobOffset({ x: 0, y: 0 });
      onJoystickMove(0, 0);
    };
    window.addEventListener('blur', clearTouch);
    return () => window.removeEventListener('blur', clearTouch);
  }, [onJoystickMove]);

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    const nx = dx / maxR;
    const ny = dy / maxR;
    // Small deadzone for crisp control
    const mag = Math.hypot(nx, ny);
    if (mag < 0.12) {
      onJoystickMove(0, 0);
    } else {
      onJoystickMove(nx, ny);
    }
  };

  const handleLookStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lookLastPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLastPos.current.x;
    const dy = e.clientY - lookLastPos.current.y;
    lookLastPos.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  const phaseLabel =
    phase === 'lobby'
      ? 'Лобби'
      : phase === 'hiding'
        ? 'Прятки'
        : phase === 'seeking'
          ? 'Поиск'
          : 'Итог';

  const roleLabel =
    role === 'seeker' ? 'Водящий' : role === 'spectator' ? 'Наблюдатель' : 'Прячущийся';

  const actionLabel = hud.buildMode
    ? 'Поставить'
    : role === 'seeker'
      ? 'Поймать'
      : hud.hiddenInSpot
        ? 'Выйти'
        : hud.nearSpotId
          ? `Спрятаться (${SPOT_KIND_LABELS[hud.nearSpotKind ?? 'crate']})`
          : null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none safe-area-hud flex flex-col justify-between">
      {/* Right-half touch camera look area for Android / iOS */}
      {showTouchControls && (
        <div
          className="fixed top-16 bottom-32 right-0 w-1/2 pointer-events-auto touch-none-strict"
          onPointerDown={handleLookStart}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookEnd}
          onPointerCancel={handleLookEnd}
          aria-hidden="true"
        />
      )}

      {/* Critical seeker-near vignette (low occlusion, subtle edge dread) */}
      {role === 'hider' && phase === 'seeking' && hud.seekerDistance !== null && hud.seekerDistance < 14 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-200"
          style={{
            boxShadow: `inset 0 0 110px rgba(190, 56, 48, ${Math.min(0.55, (1 - hud.seekerDistance / 14) * 0.6)})`,
          }}
        />
      )}

      {/* TOP ROW: Compact perimeter clusters */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        {/* Top-left Status Readout */}
        <div className="bg-[#090e18]/85 border border-[#cbd5e1]/15 rounded-lg px-3 py-2 flex flex-col gap-0.5 min-w-[152px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-[#9aa8bf] tracking-wide">
              {phaseLabel}
              {room ? ` · ${room.code}` : ''}
            </span>
            <span className="font-mono tabular-nums text-sm font-bold text-[#f1f5f9]">
              {phase === 'lobby' ? `${room?.players.length ?? 1}/${room?.settings.maxPlayers ?? 16}` : formatTime(room?.phaseTimeLeft ?? 0)}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className={role === 'seeker' ? 'text-[#f07c70] font-semibold' : 'text-[#e2a447] font-semibold'}>
              {roleLabel}
            </span>
            {phase !== 'lobby' && (
              <>
                <span className="text-[#51607a]">·</span>
                <span className="text-[#cbd5e1] tabular-nums">Осталось {hidersAlive}</span>
              </>
            )}
          </div>
          <div className="text-[11px] text-[#8d9cb5] truncate max-w-[190px]">{hud.zoneName}</div>
        </div>

        {/* Top-right Utility Buttons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenRooms();
            }}
            aria-label="Комнаты и игроки"
            className="h-10 px-2.5 rounded-lg bg-[#090e18]/85 border border-[#cbd5e1]/15 text-[#e8edf5] hover:bg-[#162033] flex items-center gap-1.5 text-xs font-medium cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span className="hidden sm:inline tabular-nums">{room?.players.length ?? 1}/{room?.settings.maxPlayers ?? 16}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSkin();
            }}
            aria-label="Скин, голос и графика"
            className="w-10 h-10 rounded-lg bg-[#090e18]/85 border border-[#cbd5e1]/15 text-[#e8edf5] hover:bg-[#162033] flex items-center justify-center cursor-pointer"
          >
            <Shirt className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            aria-label="Сменить вид камеры"
            className="hidden sm:flex w-10 h-10 rounded-lg bg-[#090e18]/85 border border-[#cbd5e1]/15 text-[#e8edf5] hover:bg-[#162033] items-center justify-center cursor-pointer"
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={audioMuted ? 'Включить звук' : 'Выключить звук'}
            className="w-10 h-10 rounded-lg bg-[#090e18]/85 border border-[#cbd5e1]/15 text-[#e8edf5] hover:bg-[#162033] flex items-center justify-center cursor-pointer"
          >
            {audioMuted ? <VolumeX className="w-4 h-4 text-[#f07c70]" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Пауза"
            className="w-10 h-10 rounded-lg bg-[#090e18]/85 border border-[#cbd5e1]/15 text-[#e8edf5] hover:bg-[#162033] flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Transient center-top event banner */}
      {noticeText && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 bg-[#090e18]/92 border border-[#e2a447]/40 px-4 py-2 rounded-lg text-sm font-medium text-[#f8e3b8] text-center max-w-[90vw]">
          {noticeText}
        </div>
      )}

      {/* Contextual interaction prompt */}
      {actionLabel && !hud.buildMode && (
        <div className="fixed bottom-28 sm:bottom-24 left-1/2 -translate-x-1/2 bg-[#090e18]/90 border border-[#e2a447]/45 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-[#f5ecd9] pointer-events-auto">
          <button type="button" onClick={onPrimaryAction} className="cursor-pointer whitespace-nowrap">
            [E] {actionLabel}
          </button>
          {hud.nearCustomSpotId && !hud.hiddenInSpot && (
            <button
              type="button"
              onClick={onRemoveSpot}
              className="ml-3 text-[#f07c70] hover:text-[#ff9c92] cursor-pointer whitespace-nowrap"
            >
              [X] Убрать
            </button>
          )}
        </div>
      )}

      {/* Custom Hiding Spot Builder Bar */}
      {hud.buildMode && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-[#090e18]/95 border border-[#cbd5e1]/20 rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-center gap-2 pointer-events-auto max-w-[94vw]">
          <div className="flex items-center gap-1">
            {SPOT_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => onToggleBuild(k.id, buildColor)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  buildKind === k.id ? 'bg-[#e2a447] text-[#0c111b]' : 'bg-[#151e2e] text-[#cbd5e1]'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            {SPOT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={`Цвет укрытия ${c.label}`}
                onClick={() => onToggleBuild(buildKind, c.value)}
                className={`w-6 h-6 rounded-md cursor-pointer border ${
                  buildColor === c.value ? 'border-white scale-110' : 'border-white/20'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!hud.buildValid}
              onClick={onConfirmBuild}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                hud.buildValid ? 'bg-[#3d9970] text-white' : 'bg-[#2a3140] text-[#7c889e] cursor-not-allowed'
              }`}
            >
              {hud.buildValid ? 'Поставить' : 'Занято'}
            </button>
            <button
              type="button"
              onClick={onCancelBuild}
              className="px-2.5 py-1.5 rounded-md text-xs bg-[#1e2636] text-[#cbd5e1] cursor-pointer"
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {/* BOTTOM ROW: Minimap / Joystick left, Battery / Action Cluster right */}
      <div className="relative z-10 flex items-end justify-between gap-3">
        {/* Bottom-left: Mobile Analog Joystick OR Desktop Minimap + Chat */}
        <div className="flex items-end gap-2">
          {showTouchControls ? (
            <div
              ref={joyBaseRef}
              onPointerDown={handleJoyStart}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyEnd}
              onPointerCancel={handleJoyEnd}
              className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-full bg-[#090e18]/65 border border-[#cbd5e1]/30 relative flex items-center justify-center pointer-events-auto touch-none-strict"
              aria-label="Джойстик движения"
            >
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border border-white/10 pointer-events-none" />
              <div
                className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#e2a447]/90 border border-[#ffe8bd]/60 absolute pointer-events-none"
                style={{
                  transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
                }}
              />
            </div>
          ) : (
            <div className="hidden sm:flex flex-col gap-2">
              <div className="w-28 h-28 rounded-lg overflow-hidden border border-[#cbd5e1]/20 bg-[#090e18]/90">
                <canvas ref={onSetMinimapRef} width={112} height={112} className="w-full h-full block" />
              </div>
              {/* Compact chat feed */}
              <div className="w-60 flex flex-col gap-1 pointer-events-auto">
                {recentChat.map((m) => (
                  <div
                    key={m.id}
                    className={`text-[11px] leading-snug px-2 py-0.5 rounded bg-[#090e18]/75 ${
                      m.system ? 'text-[#e2a447]' : 'text-[#dbe4f0]'
                    }`}
                  >
                    {!m.system && <span className="font-semibold mr-1">{m.senderName}:</span>}
                    {m.text}
                  </div>
                ))}
                {chatOpen ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (chatText.trim()) onSendChat(chatText.trim());
                      setChatText('');
                      setChatOpen(false);
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      autoFocus
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Сообщение…"
                      className="flex-1 bg-[#0c1220] border border-[#cbd5e1]/25 rounded px-2 py-1 text-xs text-white outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Отправить сообщение"
                      className="p-1.5 rounded bg-[#e2a447] text-[#0c111b] cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setChatOpen(true)}
                    className="self-start text-[11px] text-[#9aa8bf] hover:text-white px-2 py-0.5 rounded bg-[#090e18]/65 cursor-pointer"
                  >
                    Чат…
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom-right: Battery + Action Buttons */}
        <div className="flex flex-col items-end gap-1.5 min-w-0">
          {/* Flashlight Battery Meter */}
          <div className="bg-[#090e18]/85 border border-[#cbd5e1]/15 rounded-lg px-2 py-1 flex items-center gap-1.5">
            {hud.flashlightOn ? (
              <Flashlight className="w-3.5 h-3.5 text-[#e2a447]" />
            ) : (
              <FlashlightOff className="w-3.5 h-3.5 text-[#69778f]" />
            )}
            <div className="w-12 sm:w-16 h-2 rounded-sm bg-[#1a2232] overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${hud.battery}%`,
                  backgroundColor: hud.battery > 25 ? '#e2a447' : '#d9665e',
                }}
              />
            </div>
            <span className="font-mono tabular-nums text-[10px] sm:text-[11px] text-[#cbd5e1] w-7 sm:w-8 text-right">
              {hud.battery}%
            </span>
          </div>

          <div className="flex flex-wrap justify-end items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleVoice();
              }}
              aria-label={voiceStatus}
              title={voiceStatus}
              className={`h-10 sm:h-12 px-2.5 sm:px-3 rounded-lg border flex items-center gap-1 text-xs font-medium cursor-pointer ${
                micActive
                  ? 'bg-[#1a3447] border-[#7cc4e8]/55 text-[#cbe9fb]'
                  : 'bg-[#090e18]/85 border-[#cbd5e1]/15 text-[#cbd5e1]'
              }`}
            >
              {micActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              {micActive && (
                <div className="w-1.5 h-4 bg-[#0c1220] rounded-sm overflow-hidden flex items-end">
                  <div
                    className="w-full bg-[#7cc4e8]"
                    style={{ height: `${Math.min(100, Math.round(micLevel * 320))}%` }}
                  />
                </div>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleBuild();
              }}
              aria-label="Построить укрытие"
              className={`w-10 h-10 sm:w-12 sm:h-12 rounded-lg border flex items-center justify-center cursor-pointer ${
                hud.buildMode
                  ? 'bg-[#e2a447] border-[#ffe8bd] text-[#0c111b]'
                  : 'bg-[#090e18]/85 border-[#cbd5e1]/15 text-[#e8edf5]'
              }`}
            >
              <Box className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFlashlight();
              }}
              aria-label="Переключить фонарик"
              className={`w-10 h-10 sm:w-12 sm:h-12 rounded-lg border flex items-center justify-center cursor-pointer ${
                hud.flashlightOn
                  ? 'bg-[#e2a447] border-[#ffe8bd] text-[#0c111b]'
                  : 'bg-[#090e18]/85 border-[#cbd5e1]/15 text-[#9aa8bf]'
              }`}
            >
              {hud.flashlightOn ? <Flashlight className="w-4 h-4 sm:w-5 sm:h-5" /> : <FlashlightOff className="w-4 h-4 sm:w-5 sm:h-5" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPrimaryAction();
              }}
              aria-label={role === 'seeker' ? 'Поймать игрока' : 'Спрятаться или выйти'}
              className={`h-10 sm:h-12 px-2.5 sm:px-3.5 rounded-lg border font-semibold text-xs flex items-center gap-1 cursor-pointer ${
                role === 'seeker' && hud.canCatchNow
                  ? 'bg-[#c94a42] border-[#ff9d96] text-white'
                  : hud.hiddenInSpot || hud.nearSpotId
                    ? 'bg-[#355c47] border-[#78b896] text-white'
                    : 'bg-[#090e18]/85 border-[#cbd5e1]/15 text-[#cbd5e1]'
              }`}
            >
              <EyeOff className="w-4 h-4" />
              <span className="hidden sm:inline">{role === 'seeker' ? 'Ловить' : hud.hiddenInSpot ? 'Выйти' : 'Прятки'}</span>
            </button>

            {showTouchControls && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onJump();
                }}
                aria-label="Прыжок"
                className="h-10 px-2.5 sm:w-12 sm:h-12 rounded-lg bg-[#090e18]/85 border border-[#cbd5e1]/15 text-[#e8edf5] text-xs font-semibold flex items-center justify-center cursor-pointer"
              >
                Пр.
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
