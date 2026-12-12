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
    <span className="inline-flex items-center gap-2 select-none shrink-0">
      <span className="inline-flex items-center gap-0.5 shrink-0">
        <span className="w-7 h-7 rounded-full bg-[#158A43] text-white font-bold text-[14px] flex items-center justify-center">
          С
        </span>
        <span className="w-7 h-7 rounded-[9px] bg-[#E8F4EC] border border-[#C6DFCF] flex items-center justify-center">
          <img
            src="/assets/icons/ui-gamepad.svg"
            alt=""
            className="w-5 h-5 object-contain"
          />
        </span>
      </span>
      {!compact && (
        <span
          className={`font-bold text-[17px] tracking-tight whitespace-nowrap flex items-center gap-1 ${
            isDark ? 'text-white' : 'text-[#142119]'
          }`}
        >
          <span>Сбер</span>
          <span className={isDark ? 'text-[#55B879]' : 'text-[#158A43]'}>
            Игры
          </span>
        </span>
      )}
    </span>
  );
};
