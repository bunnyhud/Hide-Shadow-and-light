import { useCallback, useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { PauseModal, ResultsModal } from './components/PauseResultsModal';
import { RoomsModal } from './components/RoomsModal';
import { SkinVoiceModal } from './components/SkinVoiceModal';
import { TitleScreen } from './components/TitleScreen';
import { GameEngine, type HudTelemetry } from './game/engine';
import { NetworkClient, ProximityVoiceManager } from './net/client';
import {
  DEFAULT_SKIN,
  type HidingSpotKind,
  type PlayerSkin,
  type QualityTier,
  type RoomListItem,
  type RoomSettings,
  type RoomSnapshot,
  type VoiceMode,
} from './shared/types';

type GameShellState = 'title' | 'playing' | 'paused' | 'gameover';

const INITIAL_HUD: HudTelemetry = {
  zoneName: 'Площадь часовой башни',
  flashlightOn: true,
  battery: 100,
  hiddenInSpot: false,
  nearSpotId: null,
  nearSpotKind: null,
  nearCustomSpotId: null,
  canCatchNow: false,
  buildMode: false,
  buildValid: false,
  cameraMode: 'third',
  fps: 60,
  seekerDistance: null,
};

function loadProfile(): { name: string; skin: PlayerSkin; quality: QualityTier } {
  try {
    const raw = localStorage.getItem('shadowseek_profile_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { name?: string; skin?: Partial<PlayerSkin>; quality?: QualityTier };
      return {
        name: parsed.name?.trim() ? parsed.name.slice(0, 18) : `Игрок ${Math.floor(100 + Math.random() * 899)}`,
        skin: { ...DEFAULT_SKIN, ...(parsed.skin ?? {}) },
        quality: parsed.quality ?? 'auto',
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    name: `Игрок ${Math.floor(100 + Math.random() * 899)}`,
    skin: DEFAULT_SKIN,
    quality: 'auto',
  };
}

function detectTouchCapable(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(max-width: 768px)').matches
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const netRef = useRef<NetworkClient | null>(null);
  const voiceRef = useRef<ProximityVoiceManager | null>(null);
  const noticeTimerRef = useRef<number>(0);

  const initial = loadProfile();
  const [gameState, setGameState] = useState<GameShellState>('title');
  const [connected, setConnected] = useState(false);
  const [youId, setYouId] = useState('');
  const [rooms, setRooms] = useState<RoomListItem[]>([]);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [hud, setHud] = useState<HudTelemetry>(INITIAL_HUD);
  const [noticeText, setNoticeText] = useState<string | null>(null);

  // Modals
  const [roomsOpen, setRoomsOpen] = useState(false);
  const [skinOpen, setSkinOpen] = useState(false);

  // Player Profile & Preferences
  const [playerName, setPlayerName] = useState(initial.name);
  const [skin, setSkin] = useState<PlayerSkin>(initial.skin);
  const [qualityTier, setQualityTier] = useState<QualityTier>(initial.quality);
  const [audioMuted, setAudioMuted] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState(detectTouchCapable);

  // Voice Chat state
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('proximity');
  const [voiceVolume, setVoiceVolume] = useState(0.9);
  const [voiceStatus, setVoiceStatus] = useState('Микрофон выкл.');

  // Custom hiding spot builder state
  const [buildKind, setBuildKind] = useState<HidingSpotKind>('crate');
  const [buildColor, setBuildColor] = useState('#6e5239');

  // Latest refs for callbacks inside WebGL engine & WS handlers
  const profileRef = useRef({ name: playerName, skin });
  const roomRef = useRef<RoomSnapshot | null>(null);
  const youIdRef = useRef('');
  const gameStateRef = useRef<GameShellState>('title');
  const modalOpenRef = useRef({ rooms: false, skin: false });

  profileRef.current = { name: playerName, skin };
  roomRef.current = room;
  youIdRef.current = youId;
  gameStateRef.current = gameState;
  modalOpenRef.current = { rooms: roomsOpen, skin: skinOpen };

  const showNotice = useCallback((text: string, durationMs = 2800) => {
    setNoticeText(text);
    window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNoticeText(null), durationMs);
  }, []);

  const persistProfile = useCallback((name: string, nextSkin: PlayerSkin, quality: QualityTier) => {
    try {
      localStorage.setItem('shadowseek_profile_v1', JSON.stringify({ name, skin: nextSkin, quality }));
    } catch {
      // Ignore storage error
    }
  }, []);

  const enterPlaying = useCallback(() => {
    setGameState('playing');
    document.body.dataset.state = 'playing';
    engineRef.current?.setMode('playing');
    // Automatically create a live room if not yet in one
    if (!roomRef.current && netRef.current) {
      const params = new URLSearchParams(window.location.search);
      const inviteCode = params.get('room');
      if (inviteCode) {
        netRef.current.joinRoom(inviteCode, profileRef.current.name, profileRef.current.skin);
      } else {
        netRef.current.createRoom(profileRef.current.name, profileRef.current.skin, undefined, {
          maxPlayers: 16,
          darknessLevel: 'night',
        });
      }
    }
  }, []);

  const toggleVoice = useCallback(async () => {
    const voice = voiceRef.current;
    if (!voice) return;
    const enabled = await voice.toggleMic();
    setMicActive(enabled);
    setVoiceStatus(voice.statusText);
    if (!enabled && voice.statusText.includes('Нет доступа')) {
      showNotice('Нет доступа к микрофону. Используйте текстовый чат.', 3400);
    }
  }, [showNotice]);

  // Keep body data-state mirrored for state hygiene & verification
  useEffect(() => {
    document.body.dataset.state = gameState;
    engineRef.current?.setMode(gameState);
  }, [gameState]);

  // Mount Three.js Engine + WebSocket Client + WebRTC Voice Manager once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const net = new NetworkClient({
      onWelcome: (id, list) => {
        setYouId(id);
        setRooms(list);
        voiceRef.current?.setYouId(id);
        const params = new URLSearchParams(window.location.search);
        if (params.get('room') && !roomRef.current) {
          net.joinRoom(params.get('room')!, profileRef.current.name, profileRef.current.skin);
          setGameState('playing');
        } else if (params.get('autostart') === '1' && !roomRef.current) {
          net.createRoom(profileRef.current.name, profileRef.current.skin, 'Ночной двор', {
            maxPlayers: 16,
            darknessLevel: 'night',
          });
          setGameState('playing');
        }
      },
      onRoomList: (list) => setRooms(list),
      onRoomJoined: (snap, id) => {
        setYouId(id);
        setRoom(snap);
        setRoomError(null);
        voiceRef.current?.setYouId(id);
        voiceRef.current?.syncPeers(snap.players);
        engineRef.current?.syncRoom(snap, id);
      },
      onRoomState: (snap) => {
        setRoom(snap);
        engineRef.current?.syncRoom(snap, youIdRef.current);
        voiceRef.current?.syncPeers(snap.players);
        if (snap.phase === 'ended' && gameStateRef.current === 'playing') {
          setGameState('gameover');
        } else if (snap.phase !== 'ended' && gameStateRef.current === 'gameover') {
          setGameState('playing');
        }
      },
      onError: (msg) => {
        setRoomError(msg);
        showNotice(msg, 3000);
      },
      onCaught: (seekerName, hiderName, isYouCaught) => {
        engineRef.current?.audio.playCatchSting();
        engineRef.current?.addShake(isYouCaught ? 0.85 : 0.4);
        showNotice(
          isYouCaught ? `Вас нашёл ${seekerName}!` : `${seekerName} нашёл ${hiderName}`,
          3200,
        );
      },
      onPhaseChange: (phase) => {
        if (phase === 'hiding') {
          engineRef.current?.audio.playPhaseHorn(false);
          showNotice('Время прятаться! Отключайте фонарик в укрытии.', 3200);
        } else if (phase === 'seeking') {
          engineRef.current?.audio.playPhaseHorn(true);
          showNotice('Водящий выходит на поиск!', 3200);
        } else if (phase === 'ended') {
          setGameState('gameover');
        }
      },
      onSpotAdded: () => {
        engineRef.current?.audio.playSpotPlace();
      },
      onChat: () => {
        // Room snapshot / message update handled via state
      },
      onConnectionChange: (isUp) => setConnected(isUp),
      onSignal: (fromId, signal) => {
        void voiceRef.current?.handleSignal(fromId, signal);
      },
    });
    netRef.current = net;

    const voice = new ProximityVoiceManager(net);
    voiceRef.current = voice;

    const engine = new GameEngine(container, {
      onMoveSample: (sample) => {
        netRef.current?.send({
          type: 'player:move',
          ...sample,
          speaking: Boolean(voiceRef.current?.isSpeaking),
        });
      },
      onHideRequest: (spotId) => {
        netRef.current?.send({ type: 'player:hide', spotId });
      },
      onCatchRequest: () => {
        netRef.current?.send({ type: 'player:catch' });
      },
      onPlaceSpotRequest: (kind, x, z, yaw, color) => {
        netRef.current?.placeSpot(kind, x, z, yaw, color);
        showNotice('Укрытие размещено на карте', 2000);
      },
      onRemoveSpotRequest: (spotId) => {
        netRef.current?.send({ type: 'spot:remove', spotId });
        showNotice('Укрытие убрано', 1800);
      },
      onHudUpdate: (nextHud) => {
        setHud(nextHud);
      },
      onPauseRequest: () => {
        if (modalOpenRef.current.rooms) {
          setRoomsOpen(false);
          setRoomError(null);
          return;
        }
        if (modalOpenRef.current.skin) {
          setSkinOpen(false);
          return;
        }
        setGameState((cur) => (cur === 'playing' ? 'paused' : cur === 'paused' ? 'playing' : cur));
      },
      onVoiceToggleRequest: () => {
        void toggleVoice();
      },
    });
    engineRef.current = engine;
    engine.setLocalProfile(profileRef.current.name, profileRef.current.skin);
    engine.setQualityTier(qualityTier);

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      document.body.dataset.state = 'playing';
      engine.setMode('playing');
      setGameState('playing');
    } else {
      document.body.dataset.state = 'title';
      engine.setMode('title');
    }

    net.connect();

    // Update spatial proximity voice attenuation at 10Hz
    const voiceTimer = window.setInterval(() => {
      const r = roomRef.current;
      const v = voiceRef.current;
      if (!r || !v) return;
      const me = r.players.find((p) => p.id === youIdRef.current) ?? null;
      v.updateSpatialAudio(me, r.players, r.settings.proximityRadius);
      setMicLevel(v.micLevel);
    }, 100);

    return () => {
      window.clearInterval(voiceTimer);
      window.clearTimeout(noticeTimerRef.current);
      voice.dispose();
      net.disconnect();
      engine.dispose();
      engineRef.current = null;
      netRef.current = null;
      voiceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Enter/Space keyboard shortcut on Title Screen
  useEffect(() => {
    if (gameState !== 'title' || roomsOpen || skinOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        enterPlaying();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState, roomsOpen, skinOpen, enterPlaying]);

  const handleUpdateSkin = (nextSkin: PlayerSkin) => {
    setSkin(nextSkin);
    engineRef.current?.setLocalProfile(playerName, nextSkin);
    netRef.current?.send({ type: 'player:skin', name: playerName, skin: nextSkin });
    persistProfile(playerName, nextSkin, qualityTier);
  };

  const handleUpdateName = (nextName: string) => {
    setPlayerName(nextName);
    engineRef.current?.setLocalProfile(nextName, skin);
    netRef.current?.send({ type: 'player:skin', name: nextName, skin });
    persistProfile(nextName, skin, qualityTier);
  };

  const handleChangeQuality = (tier: QualityTier) => {
    setQualityTier(tier);
    engineRef.current?.setQualityTier(tier);
    persistProfile(playerName, skin, tier);
  };

  const handleToggleBuild = (kind?: HidingSpotKind, color?: string) => {
    const nextKind = kind ?? buildKind;
    const nextColor = color ?? buildColor;
    if (kind) setBuildKind(kind);
    if (color) setBuildColor(color);
    const shouldActivate = kind || color ? true : !hud.buildMode;
    engineRef.current?.setBuildMode(shouldActivate, nextKind, nextColor);
  };

  const isHost = room ? room.hostId === youId : false;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#080c14]">
      {/* Isolated WebGL canvas container (never torn down by React HUD updates) */}
      <div
        ref={mountRef}
        data-testid="game-canvas-mount"
        className="fixed inset-0 w-full h-full touch-none-strict"
      />

      {gameState === 'title' && (
        <TitleScreen
          connected={connected}
          roomCount={rooms.length}
          onStart={enterPlaying}
          onOpenRooms={() => {
            netRef.current?.send({ type: 'room:list' });
            setRoomsOpen(true);
          }}
          onOpenSkin={() => setSkinOpen(true)}
        />
      )}

      {(gameState === 'playing' || gameState === 'paused') && (
        <HudOverlay
          room={room}
          youId={youId}
          hud={hud}
          micActive={micActive}
          micLevel={micLevel}
          voiceStatus={voiceStatus}
          audioMuted={audioMuted}
          showTouchControls={showTouchControls}
          buildKind={buildKind}
          buildColor={buildColor}
          noticeText={noticeText}
          onJoystickMove={(x, y) => engineRef.current?.setJoystick(x, y)}
          onLookDelta={(dx, dy) => engineRef.current?.applyLookDelta(dx, dy)}
          onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
          onPrimaryAction={() => engineRef.current?.triggerPrimaryAction()}
          onJump={() => engineRef.current?.triggerJump()}
          onToggleBuild={handleToggleBuild}
          onConfirmBuild={() => engineRef.current?.confirmBuildSpot()}
          onCancelBuild={() => engineRef.current?.setBuildMode(false)}
          onRemoveSpot={() => engineRef.current?.removeNearestCustomSpot()}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onToggleVoice={() => void toggleVoice()}
          onToggleMute={() => {
            const next = !audioMuted;
            setAudioMuted(next);
            engineRef.current?.audio.setMuted(next);
          }}
          onOpenRooms={() => {
            netRef.current?.send({ type: 'room:list' });
            setRoomsOpen(true);
          }}
          onOpenSkin={() => setSkinOpen(true)}
          onPause={() => setGameState((s) => (s === 'paused' ? 'playing' : 'paused'))}
          onSendChat={(text) => netRef.current?.send({ type: 'chat:send', text })}
          onSetMinimapRef={(el) => engineRef.current?.setMinimapCanvas(el)}
        />
      )}

      <PauseModal
        open={gameState === 'paused'}
        onResume={() => setGameState('playing')}
        onOpenRooms={() => setRoomsOpen(true)}
        onOpenSkin={() => setSkinOpen(true)}
        onTitle={() => {
          netRef.current?.send({ type: 'room:leave' });
          setRoom(null);
          engineRef.current?.syncRoom(null, '');
          setGameState('title');
        }}
      />

      {gameState === 'gameover' && (
        <ResultsModal
          summary={room?.lastSummary ?? null}
          isHost={isHost}
          onPlayAgain={() => {
            netRef.current?.send({ type: 'room:start' });
            setGameState('playing');
          }}
          onOpenRooms={() => setRoomsOpen(true)}
        />
      )}

      <RoomsModal
        open={roomsOpen}
        onClose={() => {
          setRoomsOpen(false);
          setRoomError(null);
        }}
        room={room}
        youId={youId}
        rooms={rooms}
        errorText={roomError}
        onRefreshList={() => netRef.current?.send({ type: 'room:list' })}
        onCreateRoom={(roomName, settings: Partial<RoomSettings>) => {
          netRef.current?.createRoom(playerName, skin, roomName, settings);
          setGameState('playing');
        }}
        onJoinRoom={(code) => {
          netRef.current?.joinRoom(code, playerName, skin);
          setGameState('playing');
        }}
        onLeaveRoom={() => {
          netRef.current?.send({ type: 'room:leave' });
          setRoom(null);
          engineRef.current?.syncRoom(null, '');
        }}
        onUpdateSettings={(settings) => netRef.current?.send({ type: 'room:settings', settings })}
        onStartRound={() => {
          netRef.current?.send({ type: 'room:start' });
          setGameState('playing');
        }}
        onResetLobby={() => netRef.current?.send({ type: 'room:reset' })}
        onAddBot={() => netRef.current?.send({ type: 'room:add_bot' })}
        onRemoveBot={() => netRef.current?.send({ type: 'room:remove_bot' })}
        onSendChat={(text) => netRef.current?.send({ type: 'chat:send', text })}
      />

      <SkinVoiceModal
        open={skinOpen}
        onClose={() => setSkinOpen(false)}
        playerName={playerName}
        skin={skin}
        micActive={micActive}
        voiceStatus={voiceStatus}
        voiceMode={voiceMode}
        voiceVolume={voiceVolume}
        qualityTier={qualityTier}
        showTouchControls={showTouchControls}
        onChangeName={handleUpdateName}
        onChangeSkin={handleUpdateSkin}
        onToggleMic={() => void toggleVoice()}
        onChangeVoiceMode={(mode) => {
          setVoiceMode(mode);
          voiceRef.current?.setMode(mode);
        }}
        onChangeVoiceVolume={(vol) => {
          setVoiceVolume(vol);
          voiceRef.current?.setVolume(vol);
        }}
        onChangeQuality={handleChangeQuality}
        onToggleTouchControls={(enabled) => setShowTouchControls(enabled)}
      />
    </div>
  );
}
