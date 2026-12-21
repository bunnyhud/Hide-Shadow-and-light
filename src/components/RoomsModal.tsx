import { useEffect, useState } from 'react';
import { Copy, Play, Plus, RefreshCw, RotateCcw, UserMinus, X } from 'lucide-react';
import type { RoomListItem, RoomSettings, RoomSnapshot } from '../shared/types';

interface RoomsModalProps {
  open: boolean;
  onClose: () => void;
  room: RoomSnapshot | null;
  youId: string;
  rooms: RoomListItem[];
  errorText: string | null;
  onRefreshList: () => void;
  onCreateRoom: (roomName: string, settings: Partial<RoomSettings>) => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onStartRound: () => void;
  onResetLobby: () => void;
  onAddBot: () => void;
  onRemoveBot: () => void;
  onSendChat: (text: string) => void;
}

export function RoomsModal({
  open,
  onClose,
  room,
  youId,
  rooms,
  errorText,
  onRefreshList,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateSettings,
  onStartRound,
  onResetLobby,
  onAddBot,
  onRemoveBot,
  onSendChat,
}: RoomsModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(16);
  const [darkness, setDarkness] = useState<RoomSettings['darknessLevel']>('night');
  const [copied, setCopied] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [chatInput, setChatInput] = useState('');

  useEffect(() => {
    if (!open) return;
    fetch('/api/network')
      .then((r) => r.json())
      .then((d: { lanUrls?: string[] }) => setLanUrls(d.lanUrls ?? []))
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const isHost = room ? room.hostId === youId : false;
  const inviteUrl = room ? `${window.location.origin}/?room=${room.code}` : window.location.origin;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback skipped
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 sm:p-6">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#0e1524] border border-[#cbd5e1]/20 p-5 sm:p-6 flex flex-col gap-5 text-[#e8edf5]">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
              {room ? `Комната ${room.code}` : 'Комнаты по сети'}
            </h2>
            <p className="text-xs text-[#9aa8bf] mt-0.5">
              Кроссплатформенный мультиплеер для ПК, Android и iOS (2–16 игроков)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно комнат"
            className="w-9 h-9 rounded-lg bg-[#182235] hover:bg-[#22304a] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorText && (
          <div className="rounded-lg bg-[#4a2224] border border-[#d9665e]/50 px-3 py-2 text-xs text-[#ffd0cc]">
            {errorText}
          </div>
        )}

        {!room ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Create room */}
            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-[#f1f5f9]">Создать комнату</h3>
              <label className="flex flex-col gap-1 text-xs text-[#9aa8bf]">
                Название
                <input
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="Например: Ночной двор"
                  maxLength={18}
                  className="rounded-lg bg-[#090e18] border border-white/15 px-3 py-2 text-sm text-white outline-none focus:border-[#e2a447]"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs text-[#9aa8bf]">
                  Мест (2–16)
                  <input
                    type="number"
                    min={2}
                    max={16}
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Math.max(2, Math.min(16, Number(e.target.value) || 2)))}
                    className="rounded-lg bg-[#090e18] border border-white/15 px-3 py-2 text-sm text-white tabular-nums outline-none focus:border-[#e2a447]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-[#9aa8bf]">
                  Темнота
                  <select
                    value={darkness}
                    onChange={(e) => setDarkness(e.target.value as RoomSettings['darknessLevel'])}
                    className="rounded-lg bg-[#090e18] border border-white/15 px-2.5 py-2 text-sm text-white outline-none focus:border-[#e2a447]"
                  >
                    <option value="deep">Глубокая тьма</option>
                    <option value="night">Полночь</option>
                    <option value="twilight">Сумерки</option>
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={() => onCreateRoom(newRoomName.trim(), { maxPlayers, darknessLevel: darkness })}
                className="mt-1 px-4 py-2.5 rounded-lg bg-[#e2a447] text-[#0c111b] font-semibold text-sm hover:bg-[#ebb35c] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Создать
              </button>
            </div>

            {/* Join room */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#f1f5f9]">Войти по коду</h3>
                <button
                  type="button"
                  onClick={onRefreshList}
                  aria-label="Обновить список комнат"
                  className="text-xs text-[#9aa8bf] hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Обновить
                </button>
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (joinCode.trim()) onJoinRoom(joinCode.trim());
                }}
              >
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Код (4 символа)"
                  maxLength={6}
                  className="flex-1 rounded-lg bg-[#090e18] border border-white/15 px-3 py-2 text-sm font-mono tracking-widest text-white uppercase outline-none focus:border-[#e2a447]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#1c2840] border border-white/15 text-sm font-medium hover:bg-[#263654] cursor-pointer"
                >
                  Войти
                </button>
              </form>

              <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pt-1">
                {rooms.length === 0 ? (
                  <p className="text-xs text-[#7c8da8] py-3">
                    Активных комнат пока нет — создайте свою и пригласите друзей.
                  </p>
                ) : (
                  rooms.map((r) => (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => onJoinRoom(r.code)}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#090e18] hover:bg-[#172236] border border-white/10 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-sm font-medium">{r.name}</div>
                        <div className="text-[11px] text-[#9aa8bf] font-mono">
                          {r.code} · {r.phase === 'lobby' ? 'Лобби' : 'В игре'}
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#e2a447]">
                        {r.playerCount}/{r.maxPlayers}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Shareable invite link & LAN info */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#090e18] border border-white/10 px-3 py-2.5">
              <div className="text-xs text-[#b0bfd6]">
                Код: <span className="font-mono font-bold text-[#e2a447] text-sm ml-1">{room.code}</span>
                {lanUrls.length > 0 && (
                  <span className="ml-3 text-[#7f90aa]">LAN: {lanUrls[0]}</span>
                )}
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 rounded-md bg-[#182235] hover:bg-[#22304a] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? 'Скопировано' : 'Копировать ссылку'}
              </button>
            </div>

            {/* Players list */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-[#9aa8bf]">
                  Игроки · {room.players.length} / {room.settings.maxPlayers}
                </h3>
                {isHost && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onAddBot}
                      className="px-2.5 py-1 rounded bg-[#182235] hover:bg-[#24324d] text-xs cursor-pointer"
                    >
                      + Бот (тест)
                    </button>
                    <button
                      type="button"
                      onClick={onRemoveBot}
                      aria-label="Убрать бота"
                      className="px-2 py-1 rounded bg-[#182235] hover:bg-[#24324d] text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2 rounded-lg bg-[#090e18] border border-white/10 px-2.5 py-2 text-xs"
                  >
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: p.role === 'seeker' ? '#e8584b' : p.skin.primaryColor }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">
                        {p.name}
                        {p.id === youId ? ' (вы)' : ''}
                      </div>
                      <div className="text-[10px] text-[#8b9bb5]">
                        {p.isHost ? 'Хост · ' : ''}
                        {p.role === 'seeker' ? 'Водящий' : p.caught ? 'Найден' : 'Прячется'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Host Room Settings */}
            {isHost && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-white/10">
                <label className="flex flex-col gap-1 text-[11px] text-[#9aa8bf]">
                  Лимит игроков
                  <input
                    type="number"
                    min={2}
                    max={16}
                    value={room.settings.maxPlayers}
                    onChange={(e) => onUpdateSettings({ maxPlayers: Number(e.target.value) })}
                    className="rounded bg-[#090e18] border border-white/15 px-2 py-1.5 text-xs text-white tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-[#9aa8bf]">
                  Время пряток (с)
                  <input
                    type="number"
                    min={10}
                    max={60}
                    value={room.settings.hideDuration}
                    onChange={(e) => onUpdateSettings({ hideDuration: Number(e.target.value) })}
                    className="rounded bg-[#090e18] border border-white/15 px-2 py-1.5 text-xs text-white tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-[#9aa8bf]">
                  Водящих
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={room.settings.seekerCount}
                    onChange={(e) => onUpdateSettings({ seekerCount: Number(e.target.value) })}
                    className="rounded bg-[#090e18] border border-white/15 px-2 py-1.5 text-xs text-white tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-[#9aa8bf]">
                  Освещение
                  <select
                    value={room.settings.darknessLevel}
                    onChange={(e) =>
                      onUpdateSettings({ darknessLevel: e.target.value as RoomSettings['darknessLevel'] })
                    }
                    className="rounded bg-[#090e18] border border-white/15 px-2 py-1.5 text-xs text-white"
                  >
                    <option value="deep">Глубокая тьма</option>
                    <option value="night">Полночь</option>
                    <option value="twilight">Сумерки</option>
                  </select>
                </label>
              </div>
            )}

            {/* Quick chat */}
            <div className="flex flex-col gap-2 border-t border-white/10 pt-3">
              <div className="max-h-24 overflow-y-auto flex flex-col gap-1 text-xs">
                {room.chat.slice(-6).map((m) => (
                  <div key={m.id} className={m.system ? 'text-[#e2a447]' : 'text-[#dbe4f0]'}>
                    {!m.system && <span className="font-semibold mr-1">{m.senderName}:</span>}
                    {m.text}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (chatInput.trim()) onSendChat(chatInput.trim());
                  setChatInput('');
                }}
                className="flex gap-2"
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Написать в комнату…"
                  className="flex-1 rounded-lg bg-[#090e18] border border-white/15 px-3 py-1.5 text-xs text-white outline-none focus:border-[#e2a447]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[#182235] hover:bg-[#24324d] text-xs cursor-pointer"
                >
                  Отправить
                </button>
              </form>
            </div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-3 py-2 rounded-lg bg-[#2a1f24] hover:bg-[#3a272e] text-xs text-[#f0a5a0] cursor-pointer"
              >
                Покинуть комнату
              </button>
              <div className="flex items-center gap-2">
                {isHost && room.phase !== 'lobby' && (
                  <button
                    type="button"
                    onClick={onResetLobby}
                    className="px-3 py-2 rounded-lg bg-[#182235] hover:bg-[#22304a] text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    В лобби
                  </button>
                )}
                {isHost ? (
                  <button
                    type="button"
                    onClick={() => {
                      onStartRound();
                      onClose();
                    }}
                    className="px-5 py-2 rounded-lg bg-[#e2a447] text-[#0c111b] font-semibold text-sm hover:bg-[#ebb35c] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    {room.phase === 'lobby' ? 'Начать раунд' : 'Новый раунд'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg bg-[#e2a447] text-[#0c111b] font-semibold text-sm cursor-pointer"
                  >
                    Вернуться в игру
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
