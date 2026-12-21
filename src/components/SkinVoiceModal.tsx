import { Mic, MicOff, X } from 'lucide-react';
import {
  ACCENT_COLORS,
  OUTFIT_COLORS,
  type BackpackType,
  type BeamTint,
  type HeadgearType,
  type PlayerSkin,
  type QualityTier,
  type VoiceMode,
} from '../shared/types';
import { SkinPreview } from './SkinPreview';

interface SkinVoiceModalProps {
  open: boolean;
  onClose: () => void;
  playerName: string;
  skin: PlayerSkin;
  micActive: boolean;
  voiceStatus: string;
  voiceMode: VoiceMode;
  voiceVolume: number;
  qualityTier: QualityTier;
  showTouchControls: boolean;
  onChangeName: (name: string) => void;
  onChangeSkin: (skin: PlayerSkin) => void;
  onToggleMic: () => void;
  onChangeVoiceMode: (mode: VoiceMode) => void;
  onChangeVoiceVolume: (vol: number) => void;
  onChangeQuality: (tier: QualityTier) => void;
  onToggleTouchControls: (enabled: boolean) => void;
}

const HEADGEAR: Array<{ id: HeadgearType; label: string }> = [
  { id: 'hood', label: 'Капюшон' },
  { id: 'beanie', label: 'Шапка' },
  { id: 'cap', label: 'Кепка' },
  { id: 'helmet', label: 'Шлем' },
  { id: 'mask', label: 'Маска' },
  { id: 'ears', label: 'Уши' },
  { id: 'none', label: 'Без' },
];

const BACKPACKS: Array<{ id: BackpackType; label: string }> = [
  { id: 'pack', label: 'Рюкзак' },
  { id: 'radio', label: 'Рация' },
  { id: 'cape', label: 'Плащ' },
  { id: 'lantern', label: 'Фонарь' },
  { id: 'none', label: 'Нет' },
];

const BEAMS: Array<{ id: BeamTint; label: string; color: string }> = [
  { id: 'halogen', label: 'Тёплый', color: '#ffe8bd' },
  { id: 'tactical', label: 'Холодный', color: '#d9ecff' },
  { id: 'amber', label: 'Янтарь', color: '#ffb86c' },
  { id: 'moon', label: 'Лунный', color: '#aad4ff' },
];

export function SkinVoiceModal({
  open,
  onClose,
  playerName,
  skin,
  micActive,
  voiceStatus,
  voiceMode,
  voiceVolume,
  qualityTier,
  showTouchControls,
  onChangeName,
  onChangeSkin,
  onToggleMic,
  onChangeVoiceMode,
  onChangeVoiceVolume,
  onChangeQuality,
  onToggleTouchControls,
}: SkinVoiceModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-3 sm:p-6">
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-xl bg-[#0e1524] border border-[#cbd5e1]/20 p-5 sm:p-6 flex flex-col gap-5 text-[#e8edf5]">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
              Скин, голос и графика
            </h2>
            <p className="text-xs text-[#9aa8bf] mt-0.5">
              Настройки сохраняются на устройстве и видны всем игрокам
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки скина и голоса"
            className="w-9 h-9 rounded-lg bg-[#182235] hover:bg-[#22304a] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-5">
          {/* Live 3D Skin Preview */}
          <div className="md:col-span-2 flex flex-col gap-3">
            <SkinPreview skin={skin} />
            <label className="flex flex-col gap-1 text-xs text-[#9aa8bf]">
              Имя игрока
              <input
                value={playerName}
                onChange={(e) => onChangeName(e.target.value)}
                maxLength={18}
                className="rounded-lg bg-[#090e18] border border-white/15 px-3 py-2 text-sm text-white outline-none focus:border-[#e2a447]"
              />
            </label>
          </div>

          {/* Customization controls */}
          <div className="md:col-span-3 flex flex-col gap-4">
            <div>
              <div className="text-xs text-[#9aa8bf] mb-1.5">Цвет куртки</div>
              <div className="flex flex-wrap gap-1.5">
                {OUTFIT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    aria-label={`Цвет куртки ${c.label}`}
                    onClick={() => onChangeSkin({ ...skin, primaryColor: c.value })}
                    className={`w-7 h-7 rounded-md cursor-pointer border-2 ${
                      skin.primaryColor === c.value ? 'border-[#e2a447]' : 'border-white/15'
                    }`}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#9aa8bf] mb-1.5">Акцент и обувь</div>
              <div className="flex flex-wrap gap-1.5">
                {ACCENT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    aria-label={`Акцент ${c.label}`}
                    onClick={() => onChangeSkin({ ...skin, accentColor: c.value })}
                    className={`w-7 h-7 rounded-md cursor-pointer border-2 ${
                      skin.accentColor === c.value ? 'border-white' : 'border-white/15'
                    }`}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#9aa8bf] mb-1.5">Головной убор</div>
              <div className="flex flex-wrap gap-1.5">
                {HEADGEAR.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onChangeSkin({ ...skin, headgear: h.id })}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      skin.headgear === h.id
                        ? 'bg-[#e2a447] text-[#0c111b]'
                        : 'bg-[#151e2e] text-[#cbd5e1] hover:bg-[#1e2a40]'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#9aa8bf] mb-1.5">Снаряжение на спину</div>
              <div className="flex flex-wrap gap-1.5">
                {BACKPACKS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onChangeSkin({ ...skin, backpack: b.id })}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      skin.backpack === b.id
                        ? 'bg-[#e2a447] text-[#0c111b]'
                        : 'bg-[#151e2e] text-[#cbd5e1] hover:bg-[#1e2a40]'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#9aa8bf] mb-1.5">Луч фонарика</div>
              <div className="flex flex-wrap gap-1.5">
                {BEAMS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onChangeSkin({ ...skin, beamTint: b.id })}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer border ${
                      skin.beamTint === b.id
                        ? 'bg-[#1c2840] border-[#e2a447] text-white'
                        : 'bg-[#121926] border-white/10 text-[#cbd5e1]'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: b.color }} />
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Voice Chat & Mobile Controls */}
            <div className="border-t border-white/10 pt-3 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onToggleMic}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                    micActive ? 'bg-[#1d455e] text-[#d5f0ff]' : 'bg-[#182235] text-[#cbd5e1]'
                  }`}
                >
                  {micActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  {voiceStatus}
                </button>
                <div className="flex items-center gap-1 bg-[#090e18] p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => onChangeVoiceMode('proximity')}
                    className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                      voiceMode === 'proximity' ? 'bg-[#e2a447] text-[#0c111b] font-semibold' : 'text-[#9aa8bf]'
                    }`}
                  >
                    Рядом (3D)
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeVoiceMode('global')}
                    className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                      voiceMode === 'global' ? 'bg-[#e2a447] text-[#0c111b] font-semibold' : 'text-[#9aa8bf]'
                    }`}
                  >
                    Рация
                  </button>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 text-xs text-[#9aa8bf]">
                <span>Громкость голоса</span>
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={voiceVolume}
                  onChange={(e) => onChangeVoiceVolume(Number(e.target.value))}
                  className="w-40 accent-[#e2a447]"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-[#9aa8bf]">
                  <span>Графика</span>
                  <select
                    value={qualityTier}
                    onChange={(e) => onChangeQuality(e.target.value as QualityTier)}
                    className="rounded bg-[#090e18] border border-white/15 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="auto">Авто</option>
                    <option value="high">Высокое</option>
                    <option value="medium">Среднее</option>
                    <option value="low">Эконом (Android/iOS)</option>
                  </select>
                </label>

                <label className="flex items-center gap-2 text-xs text-[#cbd5e1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showTouchControls}
                    onChange={(e) => onToggleTouchControls(e.target.checked)}
                    className="accent-[#e2a447] w-4 h-4"
                  />
                  <span>Сенсорный джойстик</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-lg bg-[#e2a447] text-[#0c111b] font-semibold text-sm hover:bg-[#ebb35c] cursor-pointer"
          >
            Сохранить
          </button>
        </div>
      </div>
    </div>
  );
}
