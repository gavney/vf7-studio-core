import React from 'react';
import { X } from 'lucide-react';
import { designTokens } from '../theme/tokens';

interface TokensModalProps {
  open: boolean;
  onClose: () => void;
}

export const TokensModal: React.FC<TokensModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  const swatches = [
    { name: 'Canvas Warm', value: designTokens.surface.canvas },
    { name: 'Panel Surface', value: designTokens.surface.panel },
    { name: 'Stage Graphite', value: designTokens.surface.stage },
    { name: 'Text Primary', value: designTokens.text.primary },
    { name: 'Border Subtle', value: designTokens.border.subtle },
    { name: 'Sber Accent', value: designTokens.brand.accent },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[8px] max-w-2xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Спецификация дизайн-токенов
            </h2>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Приглушённый светлый фон, один зелёный акцент, границы 1px и
              радиусы 4px–8px
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-[6px] border border-[var(--border-subtle)] hover:bg-[var(--bg-recessed)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {swatches.map((s) => (
            <div
              key={s.name}
              className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center gap-2.5"
            >
              <span
                className="w-7 h-7 rounded-[4px] border border-black/15 shrink-0"
                style={{ backgroundColor: s.value }}
              />
              <div className="min-w-0">
                <div className="text-[12px] font-medium truncate">{s.name}</div>
                <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                  {s.value}
                </div>
              </div>
            </div>
          ))}
        </div>

        <pre className="bg-[#1C1C1A] border border-[#343430] text-[#D4E6D6] rounded-[6px] p-3.5 font-mono-num text-[11px] overflow-x-auto max-h-56">
          {JSON.stringify(designTokens, null, 2)}
        </pre>
      </div>
    </div>
  );
};
