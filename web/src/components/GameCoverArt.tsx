import React from 'react';
import type { CoverMotif } from '../types/game';
import { FantasyAvatar } from './games/FirestoneArt';

interface GameCoverArtProps {
  motif: CoverMotif;
  tone: string;
  ink: string;
  title?: string;
}

export const GameCoverArt: React.FC<GameCoverArtProps> = ({
  motif,
  tone,
  title = '',
}) => {
  if (motif === 'world3d') {
    const low = title.toLowerCase();
    const isDriftOrRace = /дрифт|гон|форсаж|гран-при|трасс/.test(low);
    const isShooter = /кс|cs|dust|даст|лазер|шутер|спецоперац/.test(low);
    const isCraft = /крафт|майнкрафт|шахт|куб/.test(low);

    const bgGrad = isDriftOrRace
      ? 'from-[#1B122E] via-[#0F1E3A] to-[#0A2E20]'
      : isShooter
        ? 'from-[#362213] via-[#51341B] to-[#1D2421]'
        : isCraft
          ? 'from-[#163626] via-[#1B4D3E] to-[#1E3A5F]'
          : 'from-[#0F241B] via-[#134E2E] to-[#0C273A]';
    const badgeLabel = isDriftOrRace
      ? '3D RACING · GLB'
      : isShooter
        ? '3D FPS · THREE.JS'
        : isCraft
          ? '3D VOXEL CRAFT'
          : '3D THREE.JS';

    return (
      <div className={`w-full h-full relative overflow-hidden select-none bg-gradient-to-br ${bgGrad} flex items-center justify-center`}>
        <div
          className="absolute inset-0"
          style={{
            background: isDriftOrRace
              ? 'radial-gradient(circle at 50% 42%, rgba(250,204,21,0.32), transparent 62%)'
              : isShooter
                ? 'radial-gradient(circle at 50% 42%, rgba(251,146,60,0.34), transparent 62%)'
                : 'radial-gradient(circle at 50% 38%, rgba(74,222,128,0.34), transparent 62%)',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-14 opacity-35"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)',
            backgroundSize: '20px 14px',
            transform: 'perspective(160px) rotateX(48deg)',
            transformOrigin: 'bottom',
          }}
        />
        {isDriftOrRace ? (
          <img src="/assets/hd/hd-hero-car-red.png" alt="" className="w-16 h-16 object-contain opacity-95 drop-shadow-xl -rotate-12 z-0" />
        ) : isShooter ? (
          <img src="/assets/hd/hd-hero-topsoldier.png" alt="" className="w-16 h-16 object-contain opacity-95 drop-shadow-xl z-0" />
        ) : isCraft ? (
          <img src="/assets/hd/hd-item-gem-blue.png" alt="" className="w-14 h-14 object-contain opacity-95 drop-shadow-xl z-0" />
        ) : (
          <img src="/assets/hd/hd-hero-ship-green.png" alt="" className="w-16 h-16 object-contain opacity-95 drop-shadow-xl z-0" />
        )}
        <div className="relative z-0 flex flex-col items-center gap-1 ml-2">
          <div className="w-10 h-10 rounded-[12px] bg-gradient-to-br from-[#4ADE80] via-[#21A038] to-[#0EA5E9] shadow-[0_8px_20px_rgba(33,160,56,0.45)] border border-white/30 flex items-center justify-center text-white font-black text-[15px] tracking-tight">
            3D
          </div>
          <span className="px-2 py-0.5 rounded-full bg-black/50 border border-white/15 text-[9.5px] font-bold text-[#E2E8F0] tracking-wider">
            {badgeLabel}
          </span>
        </div>
      </div>
    );
  }

  if (motif === 'firestone') {
    return (
      <div className="w-full h-full relative overflow-hidden select-none bg-gradient-to-br from-[#132A4A] via-[#2A1747] to-[#3B182C] flex items-center justify-between px-2">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(56,189,248,0.45),transparent_55%)]" />
        <FantasyAvatar id="mage" className="w-24 h-24 relative z-10 drop-shadow-lg" />
        <FantasyAvatar id="dragon" className="w-16 h-16 relative z-10 -mx-4 drop-shadow-lg" />
        <FantasyAvatar id="orc" className="w-24 h-24 relative z-10 drop-shadow-lg" />
      </div>
    );
  }

  if (motif === 'farm') {
    return (
      <div className="w-full h-full relative overflow-hidden select-none bg-gradient-to-b from-[#6CC4EE] via-[#BCE8C5] to-[#46A454]">
        <img
          src="/assets/icons/art-sun.svg"
          alt=""
          className="w-12 h-12 absolute left-3 top-2 drop-shadow-sm pointer-events-none"
        />
        <div className="absolute inset-x-0 bottom-0 h-1/2 rounded-t-[48%] bg-gradient-to-t from-[#2F8B41] to-[#63BE67]" />
        <img
          src="/assets/hd/hd-obj-house.png"
          alt=""
          className="w-20 h-20 object-contain absolute left-4 bottom-3 drop-shadow-[0_6px_12px_rgba(0,0,0,0.3)] pointer-events-none"
        />
        <img
          src="/assets/icons/art-strawberry.svg"
          alt=""
          className="w-16 h-16 object-contain absolute left-1/2 -translate-x-1/2 bottom-2.5 drop-shadow-[0_6px_10px_rgba(0,0,0,0.28)] pointer-events-none"
        />
        <img
          src="/assets/icons/art-goat.svg"
          alt=""
          className="w-14 h-14 object-contain absolute right-3 bottom-3 drop-shadow-[0_6px_10px_rgba(0,0,0,0.28)] pointer-events-none"
        />
        <img
          src="/assets/icons/art-wheat.svg"
          alt=""
          className="w-8 h-8 object-contain absolute right-2 top-3 opacity-90 pointer-events-none"
        />
      </div>
    );
  }

  if (motif === 'garage' || motif === 'dressup') {
    return (
      <div className="w-full h-full relative overflow-hidden select-none bg-gradient-to-br from-[#1C3328] via-[#135431] to-[#0D2117]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_55%_42%,rgba(255,255,255,0.22),transparent_62%)]" />
        <div className="absolute inset-x-0 bottom-0 h-11 bg-[#181E1B] border-t border-white/15" />
        <div className="absolute inset-x-8 bottom-4 h-1 border-b-2 border-dashed border-[#F5C431]/75" />
        <img
          src="/assets/icons/art-car.svg"
          alt=""
          className="w-28 h-28 object-contain absolute left-1/2 -translate-x-1/2 bottom-2 drop-shadow-[0_8px_14px_rgba(0,0,0,0.45)] pointer-events-none"
        />
        <img
          src="/assets/icons/art-battery.svg"
          alt=""
          className="w-9 h-9 object-contain absolute left-4 top-4 drop-shadow pointer-events-none"
        />
        <img
          src="/assets/icons/art-wrench.svg"
          alt=""
          className="w-9 h-9 object-contain absolute right-4 top-4 drop-shadow pointer-events-none"
        />
      </div>
    );
  }

  if (motif === 'match') {
    return (
      <div className="w-full h-full relative overflow-hidden select-none bg-gradient-to-br from-[#3A2820] via-[#533829] to-[#241A15]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(245,196,49,0.24),transparent_65%)]" />
        <img
          src="/assets/icons/art-candle.svg"
          alt=""
          className="w-11 h-11 object-contain absolute left-3 top-3 drop-shadow pointer-events-none"
        />
        <img
          src="/assets/icons/art-book.svg"
          alt=""
          className="w-14 h-14 object-contain absolute left-6 bottom-3 drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)] pointer-events-none"
        />
        <img
          src="/assets/icons/art-key.svg"
          alt=""
          className="w-16 h-16 object-contain absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 drop-shadow-[0_8px_16px_rgba(245,196,49,0.35)] pointer-events-none"
        />
        <img
          src="/assets/icons/art-watch.svg"
          alt=""
          className="w-12 h-12 object-contain absolute right-4 top-4 drop-shadow pointer-events-none"
        />
        <img
          src="/assets/hd/hd-item-gem-green.png"
          alt=""
          className="w-10 h-10 object-contain absolute right-5 bottom-3 drop-shadow pointer-events-none"
        />
      </div>
    );
  }

  const fallbackIcons: Partial<Record<CoverMotif, string>> = {
    crater: '/assets/icons/cat-obby.svg',
    map: '/assets/icons/cat-quest.svg',
    flask: '/assets/icons/cat-merge.svg',
    runner: '/assets/icons/cat-runner.svg',
    construct: '/assets/icons/cat-construct.svg',
    lava: '/assets/icons/cat-recommended.svg',
    clinic: '/assets/icons/cat-clinic.svg',
    dentist: '/assets/icons/cat-clinic.svg',
    bakery: '/assets/icons/cat-clicker.svg',
    builder: '/assets/icons/cat-builder.svg',
    clicker: '/assets/icons/cat-clicker.svg',
    gears: '/assets/icons/cat-construct.svg',
    gate: '/assets/icons/cat-arcade.svg',
    ridge: '/assets/icons/cat-arcade.svg',
  };

  return (
    <div
      className="w-full h-full relative overflow-hidden select-none flex items-center justify-center"
      style={{
        background: `linear-gradient(135deg, ${tone || '#1E462F'} 0%, #102419 100%)`,
      }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.16),transparent_65%)]" />
      <img
        src={fallbackIcons[motif] ?? '/assets/icons/ui-gamepad.svg'}
        alt=""
        className="w-20 h-20 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.4)] pointer-events-none"
      />
    </div>
  );
};
