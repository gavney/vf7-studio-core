import React from 'react';
import type { IdleAvatarId, IdleBiome, IdleEnemyType } from '../../types/game';

export const ForestMeadowBackdrop: React.FC<{ biome: IdleBiome }> = ({ biome }) => {
  const palettes: Record<
    IdleBiome,
    {
      skyTop: string;
      skyBot: string;
      sunBeam: string;
      groundTop: string;
      groundBot: string;
      hillFar: string;
      hillNear: string;
      trunkDark: string;
      trunkLight: string;
      leafDark: string;
      leafMid: string;
      leafLight: string;
      river: string;
    }
  > = {
    forest: {
      skyTop: '#1A2E2B',
      skyBot: '#355A44',
      sunBeam: '#D9F99D',
      groundTop: '#5E8442',
      groundBot: '#385828',
      hillFar: '#274031',
      hillNear: '#365836',
      trunkDark: '#261D17',
      trunkLight: '#49392E',
      leafDark: '#1A3521',
      leafMid: '#284E2F',
      leafLight: '#3D703E',
      river: '#5B92AD',
    },
    ruins: {
      skyTop: '#1B2233',
      skyBot: '#384461',
      sunBeam: '#93C5FD',
      groundTop: '#4A544A',
      groundBot: '#2D362E',
      hillFar: '#242B3E',
      hillNear: '#323A4E',
      trunkDark: '#1E1D24',
      trunkLight: '#3C3B47',
      leafDark: '#1F2933',
      leafMid: '#2E3D4B',
      leafLight: '#475569',
      river: '#3B82F6',
    },
    lava: {
      skyTop: '#241016',
      skyBot: '#5C211D',
      sunBeam: '#FB923C',
      groundTop: '#4A2C27',
      groundBot: '#281614',
      hillFar: '#32171B',
      hillNear: '#441E1C',
      trunkDark: '#1C1111',
      trunkLight: '#382220',
      leafDark: '#2B1618',
      leafMid: '#451A1D',
      leafLight: '#7C2D12',
      river: '#F97316',
    },
    frost: {
      skyTop: '#172A40',
      skyBot: '#3D6A8F',
      sunBeam: '#BAE6FD',
      groundTop: '#C8E6F2',
      groundBot: '#7EB1C9',
      hillFar: '#2A4B69',
      hillNear: '#3F6C91',
      trunkDark: '#1E293B',
      trunkLight: '#475569',
      leafDark: '#1E3A5F',
      leafMid: '#2B547E',
      leafLight: '#60A5FA',
      river: '#38BDF8',
    },
  };
  const p = palettes[biome];

  return (
    <svg
      viewBox="0 0 1200 620"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-sky-${biome}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.skyTop} />
          <stop offset="100%" stopColor={p.skyBot} />
        </linearGradient>
        <linearGradient id={`bg-grd-${biome}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.groundTop} />
          <stop offset="65%" stopColor={p.groundBot} />
          <stop offset="100%" stopColor="#1E3018" />
        </linearGradient>
        <linearGradient id={`bg-beam-${biome}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={p.sunBeam} stopOpacity="0.16" />
          <stop offset="100%" stopColor={p.sunBeam} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`trunk-${biome}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={p.trunkDark} />
          <stop offset="55%" stopColor={p.trunkLight} />
          <stop offset="100%" stopColor={p.trunkDark} />
        </linearGradient>
        <radialGradient id={`canopy-${biome}`} cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor={p.leafLight} />
          <stop offset="55%" stopColor={p.leafMid} />
          <stop offset="100%" stopColor={p.leafDark} />
        </radialGradient>
      </defs>

      <rect width="1200" height="290" fill={`url(#bg-sky-${biome})`} />
      <rect y="220" width="1200" height="400" fill={`url(#bg-grd-${biome})`} />

      {/* Далёкие холмы и река */}
      <path d="M0 245 Q220 175 510 228 T1200 205 V290 H0 Z" fill={p.hillFar} />
      <path d="M0 265 Q300 210 660 250 T1200 235 V300 H0 Z" fill={p.hillNear} opacity="0.88" />
      <path
        d="M525 222 C620 236 690 256 765 292 L855 292 C755 254 675 234 575 222 Z"
        fill={p.river}
        opacity="0.78"
      />
      <path
        d="M555 232 C625 245 685 262 735 282"
        stroke="#E0F2FE"
        strokeOpacity="0.35"
        strokeWidth="2"
        fill="none"
      />

      {/* Солнечные лучи сквозь кроны */}
      <polygon points="180,0 320,0 560,340 360,340" fill={`url(#bg-beam-${biome})`} />
      <polygon points="620,0 790,0 1050,360 830,360" fill={`url(#bg-beam-${biome})`} />

      {/* Детализированные деревья с корнями и многослойной листвой */}
      {[
        { x: 65, w: 38, y: 20 },
        { x: 200, w: 30, y: 35 },
        { x: 380, w: 42, y: 15 },
        { x: 610, w: 32, y: 30 },
        { x: 810, w: 40, y: 18 },
        { x: 990, w: 34, y: 28 },
        { x: 1130, w: 44, y: 16 },
      ].map((t, idx) => (
        <g key={t.x}>
          <path
            d={`M${t.x - t.w / 2} ${t.y} L${t.x + t.w / 2} ${t.y} L${t.x + t.w * 0.72} 248 Q${t.x} 254 ${t.x - t.w * 0.75} 248 Z`}
            fill={`url(#trunk-${biome})`}
          />
          <ellipse cx={t.x} cy={t.y + 30} rx={92} ry={66} fill={`url(#canopy-${biome})`} />
          <ellipse cx={t.x + (idx % 2 ? 42 : -42)} cy={t.y + 56} rx={68} ry={48} fill={p.leafDark} opacity="0.55" />
          <ellipse cx={t.x - 16} cy={t.y + 18} rx={48} ry={34} fill={p.leafLight} opacity="0.45" />
        </g>
      ))}

      {/* Травинки и камни на поляне */}
      {[
        [180, 355],
        [310, 415],
        [490, 330],
        [670, 445],
        [860, 365],
        [1020, 475],
      ].map(([gx, gy]) => (
        <g key={`${gx}-${gy}`} opacity="0.65">
          <ellipse cx={gx} cy={gy} rx="22" ry="7" fill="#374C3A" />
          <path d={`M${gx - 28} ${gy + 6} Q${gx - 24} ${gy - 10} ${gx - 18} ${gy + 6}`} stroke={p.leafLight} strokeWidth="2.5" fill="none" />
          <path d={`M${gx - 22} ${gy + 6} Q${gx - 15} ${gy - 14} ${gx - 10} ${gy + 6}`} stroke={p.leafLight} strokeWidth="2" fill="none" />
        </g>
      ))}

      {/* Светящиеся волшебные грибы слева и справа */}
      <g transform="translate(88,205)">
        <ellipse cx="46" cy="52" rx="40" ry="15" fill={p.leafDark} />
        <path d="M26 48 Q28 22 36 22 Q40 48 38 48 Z" fill="#EDE9FE" />
        <ellipse cx="32" cy="21" rx="26" ry="11" fill="#8B5CF6" stroke="#DDD6FE" strokeWidth="1.5" />
        <circle cx="24" cy="18" r="3" fill="#DDD6FE" />
        <circle cx="38" cy="21" r="2.2" fill="#DDD6FE" />
        <path d="M54 48 Q56 28 62 28 Q64 48 62 48 Z" fill="#EDE9FE" />
        <ellipse cx="58" cy="28" rx="18" ry="8" fill="#A855F7" />
      </g>
      <g transform="translate(975,198)">
        <ellipse cx="44" cy="54" rx="42" ry="15" fill={p.leafDark} />
        <path d="M22 48 Q24 16 34 16 Q38 48 36 48 Z" fill="#CCFBF1" />
        <ellipse cx="29" cy="16" rx="25" ry="11" fill="#14B8A6" stroke="#99F6E4" strokeWidth="1.5" />
        <circle cx="22" cy="14" r="3" fill="#CCFBF1" />
        <path d="M52 50 Q54 25 62 25 Q64 50 62 50 Z" fill="#F3E8FF" />
        <ellipse cx="57" cy="25" rx="18" ry="8" fill="#9333EA" />
      </g>

      {/* Пень и ворон в левом нижнем углу */}
      <g transform="translate(30,455)">
        <path d="M6 165 L26 42 L74 42 L98 165 Z" fill={`url(#trunk-${biome})`} />
        <ellipse cx="50" cy="42" rx="24" ry="8" fill="#78614E" stroke="#3E3026" strokeWidth="2" />
        <ellipse cx="44" cy="24" rx="14" ry="10" fill="#111827" />
        <path d="M24 26 L36 22 L32 32 Z" fill="#1F2937" />
        <circle cx="54" cy="13" r="7.5" fill="#111827" />
        <circle cx="56" cy="12" r="1.5" fill="#E2E8F0" />
        <polygon points="61,12 70,15 61,18" fill="#64748B" />
      </g>

      {/* Пышные кусты по нижнему краю */}
      {[120, 340, 620, 880, 1090].map((bx, i) => (
        <ellipse key={bx} cx={bx} cy={608 + (i % 2) * 8} rx={170} ry={52} fill={i % 2 ? p.leafDark : p.leafMid} opacity="0.95" />
      ))}
    </svg>
  );
};

export const FantasyAvatar: React.FC<{ id: IdleAvatarId; className?: string }> = ({
  id,
  className = 'w-44 h-44',
}) => {
  if (id === 'goddess') {
    return (
      <svg viewBox="0 0 240 270" className={className} fill="none">
        <defs>
          <linearGradient id="god-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="55%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id="god-wing" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient id="god-hair" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        {/* Пышные крылья */}
        <path d="M108 118 C40 28 6 70 24 162 C44 196 82 184 106 148 Z" fill="url(#god-wing)" stroke="#94A3B8" strokeWidth="2" />
        <path d="M98 128 C54 78 36 105 48 158" stroke="#E2E8F0" strokeWidth="2.5" />
        <path d="M132 118 C200 28 234 70 216 162 C196 196 158 184 134 148 Z" fill="url(#god-wing)" stroke="#94A3B8" strokeWidth="2" />
        {/* Светящийся нимб */}
        <ellipse cx="120" cy="24" rx="28" ry="8" stroke="#FDE047" strokeWidth="5" />
        {/* Золотое копьё */}
        <rect x="48" y="54" width="7" height="202" rx="3" fill="url(#god-gold)" />
        <polygon points="51.5,10 68,58 51.5,48 35,58" fill="url(#god-gold)" stroke="#FFFBEB" strokeWidth="2" />
        {/* Фигура и доспехи */}
        <path d="M90 120 L150 120 L162 238 L78 238 Z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
        <path d="M95 116 L145 116 L136 160 L104 160 Z" fill="url(#god-gold)" stroke="#92400E" strokeWidth="1.5" />
        <ellipse cx="90" cy="122" rx="14" ry="10" fill="url(#god-gold)" />
        <ellipse cx="150" cy="122" rx="14" ry="10" fill="url(#god-gold)" />
        <polygon points="120,130 126,138 120,146 114,138" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="1.5" />
        {/* Волосы и лицо */}
        <path d="M88 64 C88 30 152 30 152 64 C162 98 164 132 150 154 C138 126 102 126 90 154 C76 132 78 98 88 64 Z" fill="url(#god-hair)" />
        <circle cx="120" cy="70" r="24" fill="#FDE6D2" />
        <path d="M96 62 Q120 42 144 62 Q132 52 120 58 Q108 52 96 62 Z" fill="url(#god-hair)" />
        <ellipse cx="111" cy="70" rx="4" ry="4.5" fill="#0369A1" />
        <circle cx="112.5" cy="68.5" r="1.4" fill="#FFF" />
        <ellipse cx="129" cy="70" rx="4" ry="4.5" fill="#0369A1" />
        <circle cx="130.5" cy="68.5" r="1.4" fill="#FFF" />
        <path d="M114 82 Q120 86 126 82" stroke="#E11D48" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (id === 'dragon') {
    return (
      <svg viewBox="0 0 180 160" className={className} fill="none">
        <defs>
          <radialGradient id="drg-body" cx="38%" cy="35%" r="68%">
            <stop offset="0%" stopColor="#FDBA74" />
            <stop offset="55%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#C2410C" />
          </radialGradient>
        </defs>
        <path d="M92 54 C124 12 162 20 150 72 C136 66 114 68 96 76 Z" fill="#C2410C" stroke="#7C2D12" strokeWidth="2.5" />
        <path d="M110 112 Q148 128 156 96 Q142 104 116 98 Z" fill="url(#drg-body)" stroke="#7C2D12" strokeWidth="2" />
        <ellipse cx="86" cy="100" rx="34" ry="30" fill="url(#drg-body)" stroke="#7C2D12" strokeWidth="2.5" />
        <ellipse cx="82" cy="104" rx="20" ry="20" fill="#FEF3C7" />
        <path d="M98 68 C136 28 170 42 152 92 C134 84 114 84 96 90 Z" fill="#FB923C" stroke="#7C2D12" strokeWidth="2.5" />
        <ellipse cx="64" cy="64" rx="28" ry="24" fill="url(#drg-body)" stroke="#7C2D12" strokeWidth="2.5" />
        <polygon points="56,42 64,20 70,40" fill="#FEF3C7" stroke="#9A3412" strokeWidth="1.5" />
        <polygon points="74,44 88,24 86,46" fill="#FEF3C7" stroke="#9A3412" strokeWidth="1.5" />
        <ellipse cx="53" cy="60" rx="6.5" ry="7.5" fill="#FFF" />
        <ellipse cx="52" cy="61" rx="3.5" ry="4.5" fill="#16A34A" />
        <circle cx="51" cy="59" r="1.5" fill="#FFF" />
        <ellipse cx="72" cy="61" rx="6.5" ry="7.5" fill="#FFF" />
        <ellipse cx="71" cy="62" rx="3.5" ry="4.5" fill="#16A34A" />
        <circle cx="70" cy="60" r="1.5" fill="#FFF" />
        <path d="M46 74 Q58 83 70 76" stroke="#7C2D12" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (id === 'paladin') {
    return (
      <svg viewBox="0 0 210 225" className={className} fill="none">
        <defs>
          <linearGradient id="pal-blade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FCA5A5" />
            <stop offset="50%" stopColor="#EF4444" />
            <stop offset="100%" stopColor="#B91C1C" />
          </linearGradient>
          <linearGradient id="pal-armor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#450A0A" />
          </linearGradient>
        </defs>
        <path d="M112 42 L192 14 L176 36 L116 56 Z" fill="url(#pal-blade)" stroke="#FEE2E2" strokeWidth="2" />
        <rect x="102" y="34" width="12" height="28" rx="3" fill="#27272A" stroke="#F59E0B" strokeWidth="1.5" />
        <path d="M68 92 L128 92 L138 182 L58 182 Z" fill="url(#pal-armor)" stroke="#18181B" strokeWidth="3" />
        <circle cx="96" cy="68" r="22" fill="#FDBA74" stroke="#7C2D12" strokeWidth="2" />
        <path d="M74 62 C74 42 118 42 118 62 C110 54 82 54 74 62 Z" fill="#451A03" />
        <path d="M76 74 Q96 98 116 74 L108 90 Q96 96 84 90 Z" fill="#451A03" />
        <circle cx="88" cy="66" r="2.8" fill="#1E293B" />
        <circle cx="104" cy="66" r="2.8" fill="#1E293B" />
        <path d="M32 94 L84 94 L86 158 L58 192 L30 158 Z" fill="#18181B" stroke="#EF4444" strokeWidth="3" />
        <circle cx="58" cy="136" r="13" fill="#E4E4E7" />
        <circle cx="53" cy="134" r="3" fill="#18181B" />
        <circle cx="63" cy="134" r="3" fill="#18181B" />
      </svg>
    );
  }

  if (id === 'orc') {
    return (
      <svg viewBox="0 0 220 240" className={className} fill="none">
        <defs>
          <linearGradient id="orc-robe" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4338CA" />
            <stop offset="100%" stopColor="#1E1B4B" />
          </linearGradient>
          <linearGradient id="orc-skin" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#84CC16" />
            <stop offset="100%" stopColor="#3F6212" />
          </linearGradient>
        </defs>
        {/* Посох хаоса */}
        <rect x="44" y="54" width="8" height="172" rx="4" fill="#27272A" />
        <polygon points="48,14 66,44 48,68 30,44" fill="#A855F7" stroke="#F3E8FF" strokeWidth="2.5" />
        {/* Броня */}
        <path d="M68 88 L156 88 L170 212 L54 212 Z" fill="url(#orc-robe)" stroke="#0F172A" strokeWidth="3" />
        <ellipse cx="74" cy="96" rx="18" ry="12" fill="#334155" stroke="#94A3B8" strokeWidth="2" />
        <ellipse cx="150" cy="96" rx="18" ry="12" fill="#334155" stroke="#94A3B8" strokeWidth="2" />
        {/* Капюшон и лицо */}
        <path d="M76 58 C76 22 148 22 148 58 L154 88 L70 88 Z" fill="#1E1B4B" stroke="#818CF8" strokeWidth="2.5" />
        <circle cx="112" cy="64" r="22" fill="url(#orc-skin)" />
        <circle cx="103" cy="60" r="3.5" fill="#EF4444" />
        <circle cx="121" cy="60" r="3.5" fill="#EF4444" />
        <polygon points="98,77 102,67 106,77" fill="#FEF3C7" />
        <polygon points="118,77 122,67 126,77" fill="#FEF3C7" />
      </svg>
    );
  }

  // Солейн — детализированная волшебница льда (как на скринах 1–3)
  return (
    <svg viewBox="0 0 230 250" className={className} fill="none">
      <defs>
        <linearGradient id="mage-robe" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="60%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id="mage-crystal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="45%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="mage-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
      </defs>
      {/* Посох с кристаллом */}
      <rect x="44" y="68" width="8" height="172" rx="4" fill="#B45309" stroke="#FBBF24" strokeWidth="1.5" />
      <path d="M30 56 Q48 76 66 56" stroke="#F59E0B" strokeWidth="4" fill="none" />
      <polygon points="48,10 66,46 48,70 30,46" fill="url(#mage-crystal)" stroke="#E0F2FE" strokeWidth="2.5" />
      {/* Платье и золотая отделка */}
      <path d="M84 114 L144 114 L160 232 L68 232 Z" fill="url(#mage-robe)" stroke="#FBBF24" strokeWidth="2.5" />
      <path d="M98 114 L130 114 L120 184 L108 184 Z" fill="#0EA5E9" />
      <ellipse cx="86" cy="118" rx="14" ry="9" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.5" />
      <ellipse cx="142" cy="118" rx="14" ry="9" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.5" />
      <polygon points="114,122 121,132 114,142 107,132" fill="url(#mage-crystal)" stroke="#FFF" strokeWidth="1.2" />
      {/* Волосы и лицо */}
      <path d="M72 64 C72 24 156 24 156 64 L164 114 Q114 98 64 114 Z" fill="url(#mage-hair)" />
      <circle cx="114" cy="70" r="24" fill="#FDE6D2" />
      <path d="M90 58 Q114 38 138 58 Q126 48 114 54 Q102 48 90 58 Z" fill="url(#mage-hair)" />
      <polygon points="114,26 123,50 105,50" fill="url(#mage-crystal)" stroke="#FACC15" strokeWidth="2" />
      <ellipse cx="104" cy="70" rx="4.2" ry="4.8" fill="#0369A1" />
      <circle cx="105.5" cy="68.5" r="1.5" fill="#FFF" />
      <ellipse cx="124" cy="70" rx="4.2" ry="4.8" fill="#0369A1" />
      <circle cx="125.5" cy="68.5" r="1.5" fill="#FFF" />
      <path d="M108 82 Q114 86 120 82" stroke="#DB2777" strokeWidth="2.2" strokeLinecap="round" />
      {/* Открытая книга магии */}
      <polygon points="146,136 206,118 200,164 140,158" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
      <polygon points="173,134 181,142 173,151 165,142" fill="url(#mage-crystal)" />
    </svg>
  );
};

export const FantasyEnemySprite: React.FC<{
  type: IdleEnemyType;
  hitFlash?: boolean;
  className?: string;
}> = ({ type, hitFlash = false, className = 'w-44 h-44' }) => {
  const filter = hitFlash
    ? 'brightness(1.75) drop-shadow(0 0 14px rgba(249,115,22,0.9))'
    : 'drop-shadow(0 12px 16px rgba(0,0,0,0.45))';

  if (type === 'orc_boss') {
    return (
      <svg viewBox="0 0 230 250" className={className} style={{ filter }} fill="none">
        <defs>
          <linearGradient id="boss-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#EAB308" />
            <stop offset="100%" stopColor="#A16207" />
          </linearGradient>
        </defs>
        <rect x="26" y="96" width="132" height="10" rx="4" transform="rotate(-14 26 96)" fill="#451A03" />
        <path d="M12 52 C2 76 16 118 54 122 L62 72 Z" fill="url(#boss-gold)" stroke="#1E293B" strokeWidth="3" />
        <path d="M74 80 L160 80 L172 192 L62 192 Z" fill="#1E293B" stroke="url(#boss-gold)" strokeWidth="4" />
        <path d="M86 92 L148 92 L142 146 L92 146 Z" fill="#0F172A" stroke="#F59E0B" strokeWidth="2.5" />
        <circle cx="117" cy="150" r="12" fill="#E2E8F0" />
        <path d="M86 50 C86 22 148 22 148 50 L150 76 L84 76 Z" fill="#65A30D" />
        <path d="M80 42 L154 42 L144 22 L90 22 Z" fill="url(#boss-gold)" stroke="#1E293B" strokeWidth="2.5" />
        <polygon points="84,30 64,6 94,24" fill="#FEF3C7" />
        <polygon points="150,30 170,6 140,24" fill="#FEF3C7" />
        <circle cx="106" cy="54" r="3.5" fill="#EF4444" />
        <circle cx="128" cy="54" r="3.5" fill="#EF4444" />
        <rect x="76" y="192" width="28" height="38" rx="5" fill="url(#boss-gold)" stroke="#1E293B" strokeWidth="2" />
        <rect x="130" y="192" width="28" height="38" rx="5" fill="url(#boss-gold)" stroke="#1E293B" strokeWidth="2" />
      </svg>
    );
  }

  if (type === 'orc_assassin') {
    return (
      <svg viewBox="0 0 210 230" className={className} style={{ filter }} fill="none">
        <path d="M64 80 L146 80 L158 190 L52 190 Z" fill="#312E81" stroke="#1E1B4B" strokeWidth="3" />
        <path d="M74 48 C74 20 136 20 136 48 L142 76 L68 76 Z" fill="#3730A3" stroke="#818CF8" strokeWidth="2.5" />
        <circle cx="105" cy="58" r="20" fill="#65A30D" />
        <circle cx="97" cy="55" r="3" fill="#F87171" />
        <circle cx="113" cy="55" r="3" fill="#F87171" />
        <polygon points="34,122 62,102 64,128" fill="#A855F7" stroke="#E9D5FF" strokeWidth="2" />
        <polygon points="176,122 148,102 146,128" fill="#A855F7" stroke="#E9D5FF" strokeWidth="2" />
        <rect x="70" y="190" width="22" height="24" rx="4" fill="#1E1B4B" />
        <rect x="118" y="190" width="22" height="24" rx="4" fill="#1E1B4B" />
      </svg>
    );
  }

  if (type === 'skeleton') {
    return (
      <svg viewBox="0 0 190 210" className={className} style={{ filter }} fill="none">
        <rect x="74" y="76" width="42" height="66" rx="8" fill="#E2E8F0" stroke="#475569" strokeWidth="3" />
        <line x1="78" y1="94" x2="112" y2="94" stroke="#475569" strokeWidth="3" />
        <line x1="78" y1="110" x2="112" y2="110" stroke="#475569" strokeWidth="3" />
        <circle cx="95" cy="48" r="24" fill="#F8FAFC" stroke="#475569" strokeWidth="3" />
        <circle cx="86" cy="46" r="5" fill="#0F172A" />
        <circle cx="104" cy="46" r="5" fill="#0F172A" />
        <rect x="76" y="142" width="12" height="48" fill="#E2E8F0" stroke="#475569" strokeWidth="2" />
        <rect x="102" y="142" width="12" height="48" fill="#E2E8F0" stroke="#475569" strokeWidth="2" />
        <rect x="134" y="64" width="8" height="72" rx="3" fill="#94A3B8" />
      </svg>
    );
  }

  if (type === 'slime_king') {
    return (
      <svg viewBox="0 0 200 180" className={className} style={{ filter }} fill="none">
        <path d="M30 144 C26 78 62 52 100 52 C138 52 174 78 170 144 C150 156 50 156 30 144 Z" fill="#22C55E" stroke="#14532D" strokeWidth="3.5" />
        <polygon points="74,54 82,28 100,44 118,28 126,54" fill="#FACC15" stroke="#B45309" strokeWidth="2.5" />
        <circle cx="80" cy="96" r="7" fill="#0F172A" />
        <circle cx="120" cy="96" r="7" fill="#0F172A" />
        <path d="M84 118 Q100 130 116 118" stroke="#14532D" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 220 240" className={className} style={{ filter }} fill="none">
      <defs>
        <linearGradient id="orc-axe-blade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#7F1D1D" />
        </linearGradient>
        <linearGradient id="orc-torso" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#84CC16" />
          <stop offset="100%" stopColor="#4D7C0F" />
        </linearGradient>
      </defs>
      <rect x="26" y="96" width="120" height="9" rx="4" transform="rotate(-12 26 96)" fill="#3F3F46" />
      <path d="M12 56 C2 82 18 116 54 120 L60 74 Z" fill="url(#orc-axe-blade)" stroke="#E2E8F0" strokeWidth="2.5" />
      <ellipse cx="114" cy="116" rx="40" ry="38" fill="url(#orc-torso)" stroke="#365314" strokeWidth="2.5" />
      <ellipse cx="80" cy="92" rx="14" ry="10" fill="#991B1B" stroke="#D4D4D8" strokeWidth="1.5" />
      <ellipse cx="148" cy="92" rx="14" ry="10" fill="#991B1B" stroke="#D4D4D8" strokeWidth="1.5" />
      <path d="M78 134 L150 134 L148 164 L80 164 Z" fill="#7F1D1D" />
      <circle cx="114" cy="146" r="11" fill="#E2E8F0" />
      <circle cx="114" cy="54" r="24" fill="url(#orc-torso)" stroke="#365314" strokeWidth="2" />
      <path d="M98 30 C114 18 128 24 128 38 C118 34 106 36 98 30 Z" fill="#1F2937" />
      <circle cx="105" cy="52" r="3" fill="#EF4444" />
      <circle cx="123" cy="52" r="3" fill="#EF4444" />
      <polygon points="102,67 105,59 108,67" fill="#FEF3C7" />
      <polygon points="120,67 123,59 126,67" fill="#FEF3C7" />
      <rect x="82" y="164" width="22" height="46" rx="4" fill="#991B1B" />
      <rect x="124" y="164" width="22" height="46" rx="4" fill="#991B1B" />
    </svg>
  );
};

export const GravestoneSprite: React.FC<{ className?: string }> = ({
  className = 'w-28 h-28',
}) => (
  <svg viewBox="0 0 120 120" className={className} fill="none">
    <ellipse cx="60" cy="96" rx="44" ry="14" fill="rgba(255,255,255,0.35)" />
    <path d="M32 96 L36 44 C36 22 84 22 84 44 L88 96 Z" fill="#94A3B8" stroke="#475569" strokeWidth="3" />
    <circle cx="60" cy="56" r="13" fill="#E2E8F0" stroke="#475569" strokeWidth="2" />
    <circle cx="55" cy="54" r="3" fill="#334155" />
    <circle cx="65" cy="54" r="3" fill="#334155" />
  </svg>
);
