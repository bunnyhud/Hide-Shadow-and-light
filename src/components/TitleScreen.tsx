interface TitleScreenProps {
  onStart: () => void;
  onOpenRooms: () => void;
  onOpenSkin: () => void;
  connected: boolean;
  roomCount: number;
}

export function TitleScreen({
  onStart,
  onOpenRooms,
  onOpenSkin,
  connected,
  roomCount,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between safe-area-hud pointer-events-none">
      {/* Measured contrast scrim on left third so title reads sharply against live 3D plaza */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(96deg, rgba(6,10,18,0.88) 0%, rgba(6,10,18,0.52) 42%, rgba(6,10,18,0.12) 100%)',
        }}
      />

      <div className="relative z-10 flex items-center justify-between pt-2 px-3 md:px-10">
        <div className="text-xs text-[#9aa8bf] tracking-wide">
          {connected ? 'Сервер подключен' : 'Подключение к серверу…'}
          <span className="mx-2 text-[#51607a]">·</span>
          <span className="tabular-nums">Комнат: {roomCount}</span>
        </div>
      </div>

      {/* Left-third negative space anchor */}
      <div className="relative z-10 flex flex-col items-start gap-6 px-3 md:px-10 max-w-xl my-auto">
        <div className="flex flex-col gap-3">
          {/* Bespoke inline SVG title lockup */}
          <svg
            viewBox="0 0 420 112"
            className="w-72 sm:w-88 md:w-[410px] h-auto"
            role="img"
            aria-label="Тень и Свет"
          >
            <g transform="translate(4, 14)">
              <circle cx="34" cy="38" r="29" fill="#0d1421" stroke="#e2a447" strokeWidth="2.5" />
              <path d="M34 9 A29 29 0 0 1 34 67 A18 29 0 0 0 34 9 Z" fill="#e2a447" opacity="0.9" />
              <polygon points="34,38 78,21 78,55" fill="#e2a447" opacity="0.24" />
              <circle cx="34" cy="38" r="4" fill="#ffe8bd" />
            </g>
            <text
              x="92"
              y="54"
              fill="#f1f5f9"
              style={{
                fontFamily: 'Unbounded, system-ui, sans-serif',
                fontSize: '36px',
                fontWeight: 700,
                letterSpacing: '0.02em',
              }}
            >
              ТЕНЬ И СВЕТ
            </text>
            <line x1="94" y1="68" x2="318" y2="68" stroke="#e2a447" strokeOpacity="0.6" strokeWidth="1.5" />
            <text
              x="94"
              y="90"
              fill="#b0bfd6"
              style={{
                fontFamily: 'Manrope, system-ui, sans-serif',
                fontSize: '15px',
                fontWeight: 500,
                letterSpacing: '0.16em',
              }}
            >
              ПРЯТКИ В ТЕМНОТЕ · 2–16 ИГРОКОВ
            </text>
          </svg>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="px-8 py-3.5 rounded-lg bg-[#e2a447] text-[#0c111b] font-semibold text-sm md:text-base tracking-wide hover:bg-[#ebb35c] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
          >
            Войти в игру
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenRooms();
            }}
            className="px-5 py-3.5 rounded-lg bg-[#111927]/90 border border-[#cbd5e1]/20 text-[#e8edf5] font-medium text-sm hover:bg-[#1a2538] transition-colors cursor-pointer whitespace-nowrap"
          >
            Комнаты (2–16)
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSkin();
            }}
            className="px-5 py-3.5 rounded-lg bg-[#111927]/90 border border-[#cbd5e1]/20 text-[#e8edf5] font-medium text-sm hover:bg-[#1a2538] transition-colors cursor-pointer whitespace-nowrap"
          >
            Скин и голос
          </button>
        </div>
      </div>

      {/* Single flat bottom control-hint line */}
      <div className="relative z-10 px-3 md:px-10 pb-2 text-xs text-[#9aa8bf] tracking-wide">
        WASD или джойстик — движение · F — фонарик · E — спрятаться / поймать · B — построить укрытие · V — голос · Esc — пауза
      </div>
    </div>
  );
}
