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
    <span className="inline-flex items-center gap-2.5 select-none shrink-0">
      <img
        src="/assets/sber-games-logo.png"
        alt="Сбер Игры"
        className="w-8 h-8 rounded-[9px] object-cover shrink-0 shadow-[0_2px_8px_rgba(33,160,56,0.22)]"
      />
      {!compact && (
        <span
          style={{ fontFamily: 'var(--font-display)' }}
          className={`font-bold text-[17.5px] tracking-[-0.02em] whitespace-nowrap flex items-center gap-1 ${
            isDark ? 'text-white' : 'text-[#262626]'
          }`}
        >
          <span>Сбер</span>
          <span className={isDark ? 'text-[#4CD964]' : 'text-[#21A038]'}>
            Игры
          </span>
        </span>
      )}
    </span>
  );
};
