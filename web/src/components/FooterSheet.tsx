import React from 'react';
import { SberGamesLogo } from './SberGamesLogo';

interface FooterSheetProps {
  onOpenTokens: () => void;
  onOpenParentModal: () => void;
  onOpenModerationModal: () => void;
}

export const FooterSheet: React.FC<FooterSheetProps> = ({
  onOpenTokens,
  onOpenParentModal,
  onOpenModerationModal,
}) => {
  return (
    <footer className="mt-10 bg-white border-t border-[var(--border-subtle)] rounded-t-[28px] shadow-[0_-8px_28px_-12px_rgba(16,68,38,0.06)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start text-[12.5px]">
        <div className="md:col-span-5 space-y-2">
          <SberGamesLogo />
          <p className="text-[12.5px] text-[var(--text-secondary)] max-w-sm">
            Детский каталог 2D-игр и конструктор с библиотекой ассетов, физикой, событиями и редактором интерфейса.
          </p>
        </div>

        <div className="md:col-span-4 grid grid-cols-2 gap-4 text-[var(--text-secondary)]">
          <div className="space-y-1.5">
            <div className="font-semibold text-[var(--text-primary)]">Игрокам</div>
            <div>Каталог и жанры</div>
            <div>Игровая лента</div>
            <div>Магазин скинов</div>
          </div>
          <div className="space-y-1.5">
            <div className="font-semibold text-[var(--text-primary)]">Авторам</div>
            <div>Конструктор Pro</div>
            <div>189 ассетов CC0</div>
            <div>Редактор UI и кода</div>
          </div>
        </div>

        <div className="md:col-span-3 flex flex-wrap md:justify-end gap-2">
          <button
            type="button"
            onClick={onOpenTokens}
            className="btn-secondary px-3 py-1.5 text-[12px] font-medium cursor-pointer"
          >
            Токены
          </button>
          <button
            type="button"
            onClick={onOpenParentModal}
            className="btn-secondary px-3 py-1.5 text-[12px] font-medium cursor-pointer"
          >
            Родитель
          </button>
          <button
            type="button"
            onClick={onOpenModerationModal}
            className="btn-secondary px-3 py-1.5 text-[12px] font-medium cursor-pointer"
          >
            Модерация
          </button>
        </div>
      </div>
    </footer>
  );
};
