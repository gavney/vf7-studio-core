import React from 'react';

interface SberGamesLogoProps {
  compact?: boolean;
}

export const SberGamesLogo: React.FC<SberGamesLogoProps> = ({ compact = false }) => {
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="9" fill="#1E823A" />
        <rect x="1.5" y="1.5" width="33" height="33" rx="7.5" stroke="#4ADE80" strokeOpacity="0.45" />
        <path
          d="M11.2 12.5H24.8C27.2 12.5 29 14.3 29.5 16.8L30.4 22.1C30.8 24.4 29 26.2 26.9 25.7C25.6 25.4 24.5 24.4 23.7 23H12.3C11.5 24.4 10.4 25.4 9.1 25.7C7 26.2 5.2 24.4 5.6 22.1L6.5 16.8C7 14.3 8.8 12.5 11.2 12.5Z"
          fill="#141413"
          fillOpacity="0.92"
          stroke="#E4F0E8"
          strokeWidth="1.3"
        />
        <path d="M11 15.5V20.5M8.5 18H13.5" stroke="#4ADE80" strokeWidth="2" strokeLinecap="round" />
        <circle cx="23.2" cy="16.3" r="1.4" fill="#FACC15" />
        <circle cx="25.5" cy="18.6" r="1.4" fill="#4ADE80" />
        <circle cx="21.0" cy="18.6" r="1.4" fill="#38BDF8" />
        <circle cx="23.2" cy="20.7" r="1.4" fill="#F87171" />
      </svg>
      {!compact && (
        <span className="font-bold text-[15px] sm:text-[16px] tracking-tight text-[#141E18] whitespace-nowrap flex items-center gap-1">
          <span>Сбер</span>
          <span className="text-[#21A038]">Игры</span>
        </span>
      )}
    </span>
  );
};
