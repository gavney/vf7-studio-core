import React from 'react';
import type { CoverMotif } from '../types/game';

interface GameCoverArtProps {
  motif: CoverMotif;
  tone: string;
  ink: string;
  title?: string;
}

export const GameCoverArt: React.FC<GameCoverArtProps> = ({
  motif,
  tone,
  ink,
}) => {
  const uid = React.useId().replace(/:/g, '');

  return (
    <div
      className="w-full h-full relative overflow-hidden select-none"
      style={{ backgroundColor: tone }}
    >
      <svg
        viewBox="0 0 320 190"
        className="w-full h-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={tone} />
            <stop offset="100%" stopColor="#121418" />
          </linearGradient>
          <pattern id={`brick-${uid}`} width="24" height="14" patternUnits="userSpaceOnUse">
            <rect width="24" height="14" fill="#181A20" fillOpacity="0.45" />
            <path d="M0 7H24M12 0V7M0 7V14M24 7V14" stroke={ink} strokeOpacity="0.22" strokeWidth="1" />
          </pattern>
        </defs>

        <rect width="320" height="190" fill={`url(#sky-${uid})`} />

        {/* Декоративные звёзды/блики фона */}
        <circle cx="42" cy="30" r="1.5" fill={ink} fillOpacity="0.35" />
        <circle cx="282" cy="36" r="2" fill="#FACC15" fillOpacity="0.45" />
        <circle cx="154" cy="22" r="1.5" fill={ink} fillOpacity="0.3" />

        {motif === 'crater' && (
          <>
            <circle cx="246" cy="52" r="32" fill="#334155" />
            <circle cx="236" cy="46" r="7" fill="#1E293B" />
            <circle cx="258" cy="60" r="5" fill="#1E293B" />
            <path d="M0 155 Q90 128 180 150 T320 142 V190 H0 Z" fill="#1E242E" />
            <rect x="34" y="132" width="76" height="16" rx="3" fill="#475569" stroke="#CBD5E1" strokeWidth="1.5" />
            <rect x="130" y="102" width="66" height="16" rx="3" fill="#475569" stroke="#CBD5E1" strokeWidth="1.5" />
            <rect x="216" y="74" width="74" height="16" rx="3" fill="#1E823A" stroke="#86EFAC" strokeWidth="1.5" />
            {/* Прыгающий герой */}
            <rect x="148" y="64" width="24" height="28" rx="5" fill="#1E823A" stroke="#FFFFFF" strokeWidth="1.8" />
            <rect x="154" y="72" width="12" height="6" rx="2" fill="#E0F2FE" />
            <circle cx="252" cy="52" r="9" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.5" />
          </>
        )}

        {motif === 'map' && (
          <>
            <rect x="52" y="28" width="216" height="134" rx="8" fill="#1F2B38" stroke="#64748B" strokeWidth="2" />
            <path d="M78 134 C118 88 152 126 190 76 C214 48 232 58 244 66" stroke="#38BDF8" strokeWidth="3" strokeDasharray="7 5" />
            <circle cx="78" cy="134" r="7" fill="#F97316" stroke="#FFF" strokeWidth="2" />
            <polygon points="244,50 250,64 264,66 253,76 256,90 244,82 232,90 235,76 224,66 238,64" fill="#FACC15" />
            <rect x="92" y="48" width="52" height="14" rx="3" fill="#1E823A" />
          </>
        )}

        {motif === 'flask' && (
          <>
            <rect x="44" y="42" width="62" height="62" rx="8" fill="#23362C" stroke="#4ADE80" strokeOpacity="0.6" strokeWidth="2" />
            <circle cx="75" cy="73" r="14" fill="#4ADE80" fillOpacity="0.85" />
            <rect x="128" y="42" width="62" height="62" rx="8" fill="#23362C" stroke="#4ADE80" strokeOpacity="0.6" strokeWidth="2" />
            <circle cx="159" cy="73" r="14" fill="#38BDF8" fillOpacity="0.85" />
            <path d="M196 73 H216" stroke="#FACC15" strokeWidth="3" />
            <rect x="220" y="34" width="68" height="78" rx="10" fill="#1E823A" stroke="#86EFAC" strokeWidth="2" />
            <polygon points="254,48 274,73 254,98 234,73" fill="#FACC15" stroke="#FFFBEB" strokeWidth="2" />
          </>
        )}

        {motif === 'runner' && (
          <>
            <path d="M0 148 L96 86 H224 L320 148 V190 H0 Z" fill="#19202A" />
            <line x1="120" y1="86" x2="40" y2="190" stroke="#475569" strokeWidth="3" />
            <line x1="160" y1="86" x2="160" y2="190" stroke="#475569" strokeWidth="3" strokeDasharray="10 8" />
            <line x1="200" y1="86" x2="280" y2="190" stroke="#475569" strokeWidth="3" />
            <rect x="136" y="114" width="48" height="36" rx="6" fill="#1E823A" stroke="#86EFAC" strokeWidth="2" />
            <circle cx="160" cy="96" r="9" fill="#FACC15" stroke="#FFF" strokeWidth="1.5" />
            <rect x="74" y="138" width="28" height="26" rx="4" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1.5" />
          </>
        )}

        {motif === 'match' && (
          <>
            {[
              { x: 66, y: 34, bg: '#1E823A', txt: 'KEY', tc: '#FFF' },
              { x: 132, y: 34, bg: '#334155', txt: '?', tc: '#94A3B8' },
              { x: 198, y: 34, bg: '#D97706', txt: 'GEM', tc: '#FFF' },
              { x: 66, y: 98, bg: '#D97706', txt: 'GEM', tc: '#FFF' },
              { x: 132, y: 98, bg: '#1E823A', txt: 'KEY', tc: '#FFF' },
              { x: 198, y: 98, bg: '#334155', txt: '?', tc: '#94A3B8' },
            ].map((c, idx) => (
              <g key={idx}>
                <rect x={c.x} y={c.y} width="54" height="52" rx="7" fill={c.bg} stroke="#E2E8F0" strokeOpacity="0.4" strokeWidth="1.5" />
                <text x={c.x + 27} y={c.y + 32} textAnchor="middle" fill={c.tc} fontSize="14" fontFamily="monospace" fontWeight="bold">
                  {c.txt}
                </text>
              </g>
            ))}
          </>
        )}

        {motif === 'construct' && (
          <>
            <rect x="24" y="132" width="110" height="24" rx="3" fill={`url(#brick-${uid})`} stroke="#94A3B8" strokeWidth="1.5" />
            <rect x="24" y="132" width="110" height="6" fill="#22C55E" />
            <rect x="100" y="114" width="28" height="18" rx="3" fill="#4ADE80" />
            <rect x="166" y="88" width="118" height="22" rx="3" fill={`url(#brick-${uid})`} stroke="#94A3B8" strokeWidth="1.5" />
            <rect x="166" y="88" width="118" height="6" fill="#22C55E" />
            <rect x="52" y="96" width="26" height="30" rx="5" fill="#1E823A" stroke="#FFF" strokeWidth="1.5" />
            <rect x="206" y="58" width="24" height="22" rx="5" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1.5" />
            <rect x="252" y="42" width="26" height="40" rx="5" fill="#1E823A" stroke="#86EFAC" strokeWidth="2" />
          </>
        )}

        {motif === 'lava' && (
          <>
            <rect x="0" y="148" width="320" height="42" fill="#B91C1C" />
            <path d="M0 148 Q40 136 80 148 T160 148 T240 148 T320 148 V160 H0 Z" fill="#F97316" />
            <rect x="34" y="98" width="76" height="18" rx="3" fill="#475569" stroke="#CBD5E1" strokeWidth="1.5" />
            <rect x="132" y="72" width="76" height="18" rx="3" fill="#475569" stroke="#CBD5E1" strokeWidth="1.5" />
            <rect x="228" y="48" width="66" height="18" rx="3" fill="#1E823A" stroke="#86EFAC" strokeWidth="1.5" />
            <rect x="58" y="66" width="24" height="28" rx="5" fill="#FACC15" stroke="#141413" strokeWidth="1.8" />
          </>
        )}

        {motif === 'clinic' && (
          <>
            <rect x="34" y="26" width="252" height="132" rx="10" fill="#1D2E25" stroke="#4ADE80" strokeOpacity="0.45" strokeWidth="2" />
            <rect x="145" y="44" width="30" height="72" rx="5" fill="#22C55E" />
            <rect x="124" y="65" width="72" height="30" rx="5" fill="#22C55E" />
            <path d="M50 138 H116 L130 116 L146 148 L162 122 L176 138 H270" stroke="#86EFAC" strokeWidth="2.5" />
          </>
        )}

        {motif === 'dentist' && (
          <>
            <rect x="56" y="34" width="208" height="118" rx="12" fill="#22303C" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="2" />
            <rect x="82" y="54" width="32" height="34" rx="8" fill="#F8FAFC" />
            <rect x="124" y="54" width="32" height="34" rx="8" fill="#F8FAFC" />
            <rect x="166" y="54" width="32" height="34" rx="8" fill="#4ADE80" />
            <rect x="208" y="54" width="32" height="34" rx="8" fill="#F8FAFC" />
            <path d="M96 112 Q160 136 224 112" stroke="#F8FAFC" strokeWidth="6" strokeLinecap="round" />
          </>
        )}

        {motif === 'bakery' && (
          <>
            <rect x="56" y="32" width="208" height="126" rx="10" fill="#3A291F" stroke="#F59E0B" strokeOpacity="0.5" strokeWidth="2" />
            <circle cx="160" cy="96" r="42" fill="#D97706" stroke="#FDE68A" strokeWidth="2.5" />
            <circle cx="146" cy="84" r="7" fill="#FEF3C7" fillOpacity="0.65" />
            <circle cx="176" cy="106" r="5" fill="#FEF3C7" fillOpacity="0.65" />
            <rect x="114" y="136" width="92" height="14" rx="4" fill="#1E823A" />
          </>
        )}

        {motif === 'farm' && (
          <>
            <rect x="0" y="114" width="320" height="76" fill="#213D29" />
            <rect x="54" y="64" width="78" height="62" rx="4" fill="#B45309" stroke="#FDE68A" strokeWidth="1.5" />
            <polygon points="44,64 93,28 142,64" fill="#DC2626" stroke="#FCA5A5" strokeWidth="1.5" />
            <rect x="166" y="84" width="110" height="44" rx="5" fill="#1E823A" stroke="#86EFAC" strokeWidth="1.5" />
            <circle cx="256" cy="44" r="18" fill="#FACC15" />
          </>
        )}

        {motif === 'garage' && (
          <>
            <rect x="0" y="138" width="320" height="52" fill="#18191D" />
            <rect x="58" y="84" width="204" height="44" rx="10" fill="#1E823A" stroke="#86EFAC" strokeWidth="2" />
            <path d="M96 84 L126 50 H202 L228 84" fill="#38BDF8" fillOpacity="0.45" stroke="#BAE6FD" strokeWidth="2" />
            <circle cx="104" cy="132" r="20" fill="#141413" stroke="#E2E8F0" strokeWidth="4" />
            <circle cx="216" cy="132" r="20" fill="#141413" stroke="#E2E8F0" strokeWidth="4" />
            <circle cx="104" cy="132" r="6" fill="#FACC15" />
            <circle cx="216" cy="132" r="6" fill="#FACC15" />
          </>
        )}

        {(motif === 'gears' ||
          motif === 'gate' ||
          motif === 'parcels' ||
          motif === 'express' ||
          motif === 'ridge' ||
          motif === 'stream' ||
          motif === 'clouds' ||
          motif === 'clicker' ||
          motif === 'dressup' ||
          motif === 'builder' ||
          motif === 'miner') && (
          <>
            <circle cx="160" cy="88" r="46" fill="#1E823A" fillOpacity="0.28" stroke="#4ADE80" strokeWidth="2" />
            <polygon points="160,52 192,88 160,124 128,88" fill="#1E823A" stroke="#86EFAC" strokeWidth="2" />
          </>
        )}

      </svg>

      {/* HD-спрайты поверх обложек для узнаваемости жанров */}
      {(() => {
        const iconMap: Partial<Record<CoverMotif, string>> = {
          crater: '/assets/hd/hd-hero-adventurer.png',
          map: '/assets/hd/hd-hero-ship-blue.png',
          flask: '/assets/hd/hd-decor-flower-red.png',
          runner: '/assets/hd/hd-hero-ship-green.png',
          match: '/assets/hd/hd-item-key-yellow.png',
          construct: '/assets/hd/hd-hero-robot.png',
          lava: '/assets/hd/hd-item-gem-red.png',
          clinic: '/assets/hd/hd-item-heart.png',
          dentist: '/assets/hd/hd-hero-panda.png',
          bakery: '/assets/hd/hd-item-donut.png',
          farm: '/assets/hd/hd-obj-house.png',
          garage: '/assets/hd/hd-hero-car-red.png',
        };
        const src = iconMap[motif];
        if (!src) return null;
        return (
          <img
            src={src}
            alt=""
            className="w-14 h-14 object-contain absolute right-3 bottom-3 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] pointer-events-none"
          />
        );
      })()}
    </div>
  );
};
