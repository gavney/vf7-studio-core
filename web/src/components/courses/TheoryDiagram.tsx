import React from 'react';
import type { TheoryDiagramKind } from '../../types/course';

interface TheoryDiagramProps {
  kind?: TheoryDiagramKind;
}

export const TheoryDiagram: React.FC<TheoryDiagramProps> = ({ kind }) => {
  if (!kind || kind === 'none') return null;

  if (kind === 'coordinates') {
    return (
      <div className="rounded-[14px] bg-[#F7FBF8] border border-[#CBE7D5] p-4">
        <div className="text-[11.5px] font-bold uppercase tracking-wider text-[#146B24] mb-2">
          Схема: координаты X и Y на 2D-сцене
        </div>
        <svg viewBox="0 0 420 170" className="w-full max-w-[440px] h-auto mx-auto">
          <defs>
            <pattern id="grid2d" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#DCEEE2" strokeWidth="1" />
            </pattern>
          </defs>
          <rect x="36" y="16" width="360" height="126" rx="8" fill="url(#grid2d)" stroke="#A5E0B1" strokeWidth="1.5" />
          {/* Axis X */}
          <line x1="36" y1="16" x2="404" y2="16" stroke="#21A038" strokeWidth="2.5" />
          <polygon points="404,16 396,11 396,21" fill="#21A038" />
          <text x="386" y="34" fontSize="11" fontWeight="700" fill="#146B24">X (вправо)</text>
          {/* Axis Y */}
          <line x1="36" y1="16" x2="36" y2="152" stroke="#0EA5E9" strokeWidth="2.5" />
          <polygon points="36,152 31,144 41,144" fill="#0EA5E9" />
          <text x="44" y="152" fontSize="11" fontWeight="700" fill="#0369A1">Y (вниз)</text>
          {/* Hero */}
          <rect x="84" y="88" width="30" height="30" rx="7" fill="#21A038" />
          <text x="99" y="107" textAnchor="middle" fontSize="14">🤖</text>
          <text x="99" y="132" textAnchor="middle" fontSize="10" fontWeight="600" fill="#141A16">
            Герой (120, 340)
          </text>
          {/* Platform */}
          <rect x="70" y="118" width="90" height="10" rx="4" fill="#166534" />
          {/* Coin */}
          <circle cx="240" cy="64" r="14" fill="#F5C431" stroke="#D97706" strokeWidth="2" />
          <text x="240" y="69" textAnchor="middle" fontSize="13">🪙</text>
          <text x="240" y="92" textAnchor="middle" fontSize="10" fontWeight="600" fill="#92400E">
            Монетка (240, 260)
          </text>
          {/* Arrow */}
          <path d="M 122 96 Q 178 52 220 64" fill="none" stroke="#21A038" strokeWidth="2" strokeDasharray="4 4" />
        </svg>
      </div>
    );
  }

  if (kind === 'game_loop') {
    return (
      <div className="rounded-[14px] bg-[#F7FBF8] border border-[#CBE7D5] p-4">
        <div className="text-[11.5px] font-bold uppercase tracking-wider text-[#146B24] mb-3">
          Схема: главный игровой цикл (Core Loop)
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 text-center">
          <div className="px-3.5 py-2.5 rounded-[12px] bg-white border-2 border-[#21A038] shadow-xs min-w-[130px]">
            <div className="text-[18px]">🕹️</div>
            <div className="text-[12.5px] font-bold text-[#141A16]">1. Действие</div>
            <div className="text-[11px] text-[#595959]">Прыгаем и добываем</div>
          </div>
          <span className="text-[#21A038] font-bold text-[18px] rotate-90 sm:rotate-0">→</span>
          <div className="px-3.5 py-2.5 rounded-[12px] bg-white border-2 border-[#F5C431] shadow-xs min-w-[130px]">
            <div className="text-[18px]">🪙</div>
            <div className="text-[12.5px] font-bold text-[#141A16]">2. Награда</div>
            <div className="text-[11px] text-[#595959]">Монеты и опыт XP</div>
          </div>
          <span className="text-[#21A038] font-bold text-[18px] rotate-90 sm:rotate-0">→</span>
          <div className="px-3.5 py-2.5 rounded-[12px] bg-white border-2 border-[#0EA5E9] shadow-xs min-w-[130px]">
            <div className="text-[18px]">⚡</div>
            <div className="text-[12.5px] font-bold text-[#141A16]">3. Улучшение</div>
            <div className="text-[11px] text-[#595959]">Новые силы и уровни</div>
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'event_rule') {
    return (
      <div className="rounded-[14px] bg-[#F7FBF8] border border-[#CBE7D5] p-4">
        <div className="text-[11.5px] font-bold uppercase tracking-wider text-[#146B24] mb-3">
          Блок логики: «Если → То»
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
          <div className="p-3 rounded-[12px] bg-[#EEF4FF] border border-[#BFDBFE]">
            <div className="text-[10.5px] font-bold uppercase text-[#1D4ED8]">ЕСЛИ (Условие)</div>
            <div className="text-[12.5px] font-semibold text-[#1E293B] mt-0.5">
              Герой касается Монетки
            </div>
          </div>
          <div className="p-3 rounded-[12px] bg-[#E9F7EC] border border-[#A5E0B1]">
            <div className="text-[10.5px] font-bold uppercase text-[#146B24]">ТО (Действие 1)</div>
            <div className="text-[12.5px] font-semibold text-[#141A16] mt-0.5">
              Счёт +10 и звук «Дзынь!»
            </div>
          </div>
          <div className="p-3 rounded-[12px] bg-[#FEF3C7] border border-[#FDE68A]">
            <div className="text-[10.5px] font-bold uppercase text-[#92400E]">И (Действие 2)</div>
            <div className="text-[12.5px] font-semibold text-[#141A16] mt-0.5">
              Убрать Монетку со сцены
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'axes_3d') {
    return (
      <div className="rounded-[14px] bg-[#F0F9FF] border border-[#BAE6FD] p-4">
        <div className="text-[11.5px] font-bold uppercase tracking-wider text-[#0369A1] mb-2">
          Схема: 3 оси в пространстве Three.js
        </div>
        <svg viewBox="0 0 360 150" className="w-full max-w-[380px] h-auto mx-auto">
          {/* Origin */}
          <circle cx="150" cy="95" r="5" fill="#141A16" />
          {/* Y up */}
          <line x1="150" y1="95" x2="150" y2="20" stroke="#21A038" strokeWidth="3" />
          <polygon points="150,14 144,25 156,25" fill="#21A038" />
          <text x="160" y="28" fontSize="12" fontWeight="700" fill="#146B24">Y — Высота (вверх)</text>
          {/* X right */}
          <line x1="150" y1="95" x2="290" y2="95" stroke="#EF4444" strokeWidth="3" />
          <polygon points="296,95 285,89 285,101" fill="#EF4444" />
          <text x="235" y="114" fontSize="12" fontWeight="700" fill="#B91C1C">X — Ширина</text>
          {/* Z depth */}
          <line x1="150" y1="95" x2="65" y2="138" stroke="#0EA5E9" strokeWidth="3" />
          <polygon points="58,142 71,141 65,131" fill="#0EA5E9" />
          <text x="18" y="128" fontSize="12" fontWeight="700" fill="#0369A1">Z — Глубина</text>
          {/* 3D Cube */}
          <polygon points="205,45 245,45 245,85 205,85" fill="#21A038" fillOpacity="0.22" stroke="#21A038" strokeWidth="1.5" />
          <polygon points="220,33 260,33 245,45 205,45" fill="#4ADE80" fillOpacity="0.35" stroke="#21A038" strokeWidth="1.5" />
          <polygon points="245,45 260,33 260,73 245,85" fill="#16A34A" fillOpacity="0.3" stroke="#21A038" strokeWidth="1.5" />
        </svg>
      </div>
    );
  }

  return (
    <div className="rounded-[14px] bg-[#F7FBF8] border border-[#CBE7D5] p-4">
      <div className="text-[11.5px] font-bold uppercase tracking-wider text-[#146B24] mb-3">
        Правило 3 шагов в дизайне уровней
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="p-3 rounded-[12px] bg-white border border-[#CBE7D5]">
          <div className="text-[11px] font-bold text-[#21A038]">Шаг 1 · Знакомство</div>
          <div className="text-[12px] text-[#262626] mt-1">
            Простой безопасный прыжок, чтобы понять управление.
          </div>
        </div>
        <div className="p-3 rounded-[12px] bg-white border border-[#FDE68A]">
          <div className="text-[11px] font-bold text-[#B45309]">Шаг 2 · Испытание</div>
          <div className="text-[12px] text-[#262626] mt-1">
            Добавляем движущуюся платформу или шипы.
          </div>
        </div>
        <div className="p-3 rounded-[12px] bg-white border border-[#A5E0B1]">
          <div className="text-[11px] font-bold text-[#146B24]">Шаг 3 · Награда!</div>
          <div className="text-[12px] text-[#262626] mt-1">
            Секретный сундук, чекпоинт и чувство победы.
          </div>
        </div>
      </div>
    </div>
  );
};
