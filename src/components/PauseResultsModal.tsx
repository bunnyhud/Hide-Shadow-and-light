import type { RoundSummary } from '../shared/types';

interface PauseModalProps {
  open: boolean;
  onResume: () => void;
  onOpenRooms: () => void;
  onOpenSkin: () => void;
  onTitle: () => void;
}

export function PauseModal({ open, onResume, onOpenRooms, onOpenSkin, onTitle }: PauseModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4">
      <div className="w-full max-w-sm rounded-xl bg-[#0e1524] border border-[#cbd5e1]/20 p-6 flex flex-col gap-4 text-[#e8edf5]">
        <h2 className="text-xl font-semibold text-center" style={{ fontFamily: 'var(--font-display)' }}>
          Пауза
        </h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-lg bg-[#e2a447] text-[#0c111b] font-semibold text-sm hover:bg-[#ebb35c] cursor-pointer"
          >
            Продолжить
          </button>
          <button
            type="button"
            onClick={() => {
              onResume();
              onOpenRooms();
            }}
            className="w-full py-2.5 rounded-lg bg-[#182235] hover:bg-[#22304a] text-sm cursor-pointer"
          >
            Комнаты и игроки
          </button>
          <button
            type="button"
            onClick={() => {
              onResume();
              onOpenSkin();
            }}
            className="w-full py-2.5 rounded-lg bg-[#182235] hover:bg-[#22304a] text-sm cursor-pointer"
          >
            Скин, голос и графика
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2.5 rounded-lg bg-[#2a1f24] hover:bg-[#3a272e] text-sm text-[#f0a5a0] cursor-pointer"
          >
            На главный экран
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResultsModalProps {
  summary: RoundSummary | null;
  isHost: boolean;
  onPlayAgain: () => void;
  onOpenRooms: () => void;
}

export function ResultsModal({ summary, isHost, onPlayAgain, onOpenRooms }: ResultsModalProps) {
  if (!summary) return null;
  const seekersWon = summary.winner === 'seekers';
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-xl bg-[#0e1524] border border-[#cbd5e1]/20 p-6 flex flex-col gap-5 text-[#e8edf5]">
        <div className="text-center">
          <div className="text-xs text-[#9aa8bf] mb-1">Раунд завершён</div>
          <h2
            className={`text-xl font-bold ${seekersWon ? 'text-[#f07c70]' : 'text-[#e2a447]'}`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {seekersWon ? 'Победа водящих' : 'Победа прячущихся'}
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-[#090e18] border border-white/10 p-3">
            <div className="text-lg font-mono font-bold tabular-nums">{summary.durationSec} с</div>
            <div className="text-[11px] text-[#9aa8bf]">Время</div>
          </div>
          <div className="rounded-lg bg-[#090e18] border border-white/10 p-3">
            <div className="text-lg font-mono font-bold tabular-nums">
              {summary.caughtCount}/{summary.totalHiders}
            </div>
            <div className="text-[11px] text-[#9aa8bf]">Найдено</div>
          </div>
          <div className="rounded-lg bg-[#090e18] border border-white/10 p-3">
            <div className="text-lg font-mono font-bold tabular-nums">{summary.survivors.length}</div>
            <div className="text-[11px] text-[#9aa8bf]">Укрылись</div>
          </div>
        </div>

        {summary.survivors.length > 0 && (
          <div className="text-xs text-[#b0bfd6] text-center">
            Выжили: <span className="text-[#f1f5f9] font-medium">{summary.survivors.join(', ')}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          {isHost ? (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="flex-1 py-3 rounded-lg bg-[#e2a447] text-[#0c111b] font-semibold text-sm hover:bg-[#ebb35c] cursor-pointer"
            >
              Играть снова
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenRooms}
              className="flex-1 py-3 rounded-lg bg-[#e2a447] text-[#0c111b] font-semibold text-sm cursor-pointer"
            >
              В комнату
            </button>
          )}
          <button
            type="button"
            onClick={onOpenRooms}
            className="flex-1 py-3 rounded-lg bg-[#182235] hover:bg-[#22304a] text-sm cursor-pointer"
          >
            Настройки комнаты
          </button>
        </div>
      </div>
    </div>
  );
}
