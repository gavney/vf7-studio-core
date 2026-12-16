import React from 'react';
import { Award, Download, Sparkles, X } from 'lucide-react';
import type { Course } from '../../types/course';

interface CourseCertificateModalProps {
  open: boolean;
  onClose: () => void;
  course: Course;
  studentNick: string;
  earnedXp: number;
  completedAt?: string;
}

export const CourseCertificateModal: React.FC<CourseCertificateModalProps> = ({
  open,
  onClose,
  course,
  studentNick,
  earnedXp,
  completedAt,
}) => {
  if (!open) return null;

  const dateText = (completedAt ?? new Date().toISOString()).slice(0, 10);

  const handleDownloadSvg = () => {
    const safeTitle = course.title.replace(/[<>&"]/g, '');
    const safeNick = studentNick.replace(/[<>&"]/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="580" viewBox="0 0 900 580">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#E9F7EC"/>
      <stop offset="55%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#D9F7E4"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#16A34A"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
  </defs>
  <rect width="900" height="580" rx="28" fill="url(#bg)"/>
  <rect x="24" y="24" width="852" height="532" rx="22" fill="none" stroke="#21A038" stroke-width="4"/>
  <rect x="38" y="38" width="824" height="504" rx="16" fill="none" stroke="#A5E0B1" stroke-width="1.5" stroke-dasharray="6 6"/>
  <rect x="310" y="64" width="280" height="44" rx="22" fill="url(#accent)"/>
  <text x="450" y="92" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#FFFFFF">СБЕР КУРСЫ · ДИПЛОМ</text>
  <text x="450" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" fill="#575752">Настоящий сертификат подтверждает, что</text>
  <text x="450" y="222" text-anchor="middle" font-family="Arial, sans-serif" font-size="42" font-weight="bold" fill="#146B24">@${safeNick}</text>
  <text x="450" y="275" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#262626">успешно прошёл курс по созданию игр</text>
  <text x="450" y="330" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" font-weight="bold" fill="#141A16">«${safeTitle}»</text>
  <text x="450" y="405" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#146B24">Заработано опыта: ${earnedXp} XP · Награда: +${course.rewardCoins} сберкоинов</text>
  <text x="120" y="495" font-family="Arial, sans-serif" font-size="16" fill="#575752">Дата выдачи: ${dateText}</text>
  <text x="780" y="495" text-anchor="end" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#21A038">Платформа Сбер Игры</text>
</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diplom-sber-kursy-${course.id}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl rounded-[22px] bg-white border-2 border-[#21A038] shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#16A34A] via-[#21A038] to-[#059669] text-white flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-[15px]">
            <Award className="w-5 h-5" />
            <span>Сертификат Сбер Курсов</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          <div className="rounded-[18px] border-2 border-[#A5E0B1] bg-gradient-to-br from-[#F2FBF4] via-white to-[#E9F7EC] p-6 sm:p-8 text-center space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#21A038] text-white text-[12px] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>ЮНЫЙ РАЗРАБОТЧИК ИГР</span>
            </div>

            <div className="text-[14px] text-[#595959]">Награждается ученик</div>
            <div className="text-[28px] sm:text-[32px] font-extrabold text-[#146B24] tracking-tight">
              @{studentNick}
            </div>

            <div className="text-[14px] text-[#595959]">
              за успешное прохождение всех уроков и тестов курса
            </div>

            <div className="text-[19px] sm:text-[21px] font-bold text-[#141A16] max-w-lg mx-auto">
              {course.coverEmoji} «{course.title}»
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <span className="px-3 py-1 rounded-full bg-white border border-[#CBE7D5] font-mono-num text-[12.5px] font-bold text-[#146B24]">
                {earnedXp} XP заработано
              </span>
              <span className="px-3 py-1 rounded-full bg-[#FEF9C3] border border-[#FDE047] font-mono-num text-[12.5px] font-bold text-[#854D0E]">
                +{course.rewardCoins} сберкоинов
              </span>
              <span className="px-3 py-1 rounded-full bg-white border border-[#E2E8F0] font-mono-num text-[12px] text-[#595959]">
                Дата: {dateText}
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="btn-primary h-10 px-5 text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Скачать диплом</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary h-10 px-4 text-[13px] font-medium cursor-pointer"
            >
              Отлично!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
