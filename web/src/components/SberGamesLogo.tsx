import React from 'react';

interface SberGamesLogoProps {
  compact?: boolean;
  variant?: 'light' | 'dark';
}

export const SberGamesLogo: React.FC<SberGamesLogoProps> = ({
  compact = false,
  variant = 'light',
}) => {
  const isDark = variant === 'dark';

  return (
    <span className="inline-flex items-center gap-3 select-none shrink-0">
      <img
        src="/assets/sber-games-logo.png"
        alt="Сбер Игры"
        className="w-10 h-10 rounded-[12px] object-cover shrink-0 shadow-[0_4px_12px_rgba(33,160,56,0.28)] ring-1 ring-[#21A038]/20"
      />
      {!compact && (
        <span
          style={{ fontFamily: 'var(--font-display)' }}
          className={`font-extrabold text-[20px] tracking-[-0.03em] whitespace-nowrap flex items-center gap-1 leading-none ${
            isDark ? 'text-white' : 'text-[#141A16]'
          }`}
        >
          <span>Сбер</span>
          <span
            className={
              isDark
                ? 'bg-gradient-to-r from-[#4ADE80] to-[#38BDF8] bg-clip-text text-transparent'
                : 'bg-gradient-to-r from-[#16A34A] via-[#059669] to-[#0891B2] bg-clip-text text-transparent'
            }
          >
            Игры
          </span>
        </span>
      )}
    </span>
  );
};
