import React, { useMemo, useState } from 'react';
import {
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Monitor,
  Play,
  Sparkles,
  User,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CatalogGame, HeroSkin, UserRole } from '../types/game';
import { checkSafeContent } from '../utils/roles';
import { getGameCoverUrl } from '../utils/coverArt';
import { GameCoverArt } from './GameCoverArt';
import { KidsMiniOrb } from './KidsVoiceModal';
import { soundFx } from '../utils/soundFx';

interface KidsModeViewProps {
  games: CatalogGame[];
  isAuthenticated: boolean;
  currentNick: string;
  currentRole?: UserRole;
  expectedParentPin?: string;
  activeSkin: HeroSkin;
  extraBannedWords?: string[];
  onPlayGame: (game: CatalogGame) => void;
  onOpenVoiceCreate: (initialPrompt?: string | null) => void;
  onSwitchToStandard: () => void;
  onOpenAuthModal: () => void;
  onOpenRegisterModal: () => void;
  onLogout: () => void;
}

type KidsFilter = 'all' | 'space' | 'racing' | 'puzzles' | 'adventure';

const QUICK_IDEAS: Array<{ emoji: string; label: string; prompt: string }> = [
  {
    emoji: '🚀',
    label: 'Космический паркур',
    prompt: 'Космический паркур по планетам со звёздочками и батутами',
  },
  {
    emoji: '🏎️',
    label: 'Весёлые гонки',
    prompt: 'Яркие гонки на быстрой машинке с монетками и ускорением',
  },
  {
    emoji: '🐾',
    label: 'Добрые зверята',
    prompt: 'Добрый квест про котёнка, который ищет сокровища в лесу',
  },
  {
    emoji: '🏥',
    label: 'Добрая клиника',
    prompt: 'Игра про доброго доктора, который лечит зверят витаминками',
  },
];

const KIDS_FILTERS: Array<{ id: KidsFilter; emoji: string; label: string }> = [
  { id: 'all', emoji: '🌟', label: 'Все игры' },
  { id: 'space', emoji: '🚀', label: 'Космос' },
  { id: 'racing', emoji: '🏎️', label: 'Гонки' },
  { id: 'puzzles', emoji: '🧩', label: 'Загадки' },
  { id: 'adventure', emoji: '🐾', label: 'Приключения' },
];

export const KidsModeView: React.FC<KidsModeViewProps> = ({
  games,
  isAuthenticated,
  currentNick,
  currentRole = 'child_senior',
  expectedParentPin = '1234',
  extraBannedWords = [],
  onPlayGame,
  onOpenVoiceCreate,
  onSwitchToStandard,
  onOpenAuthModal,
  onOpenRegisterModal,
  onLogout,
}) => {
  const [muted, setMuted] = useState(() => soundFx.isMuted());
  const [ideaInput, setIdeaInput] = useState('');
  const [filter, setFilter] = useState<KidsFilter>('all');
  const [exitPinPrompt, setExitPinPrompt] = useState(false);
  const [exitPinInput, setExitPinInput] = useState('');
  const [exitPinError, setExitPinError] = useState<string | null>(null);

  const requestSwitchToAdult = () => {
    soundFx.click();
    if (currentRole === 'child_junior') {
      setExitPinInput('');
      setExitPinError(null);
      setExitPinPrompt(true);
      return;
    }
    onSwitchToStandard();
  };

  const safeKidsGames = useMemo(() => {
    return games.filter((g) => {
      const check = checkSafeContent(`${g.title} ${g.shortHook}`, extraBannedWords);
      if (!check.ok) return false;
      const hay = `${g.title} ${g.shortHook} ${g.template} ${g.theme}`.toLowerCase();
      if (filter === 'space') return g.theme === 'space' || /косм|звезд|звёзд|орбит|планет/.test(hay);
      if (filter === 'racing') return /гон|дрифт|машин|болид|racing/.test(hay);
      if (filter === 'puzzles') {
        return g.template === 'merge' || g.template === 'match' || g.template === 'quest' || g.template === 'clinic';
      }
      if (filter === 'adventure') {
        return g.template === 'obby' || g.template === 'runner' || g.template === 'builder' || g.template === 'dressup' || g.template === 'game3d';
      }
      return true;
    });
  }, [games, filter, extraBannedWords]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#E8FAEE] via-[#F5FCF7] to-[#FFFFFF] text-[#141A16]">
      {/* Простая большая шапка без всего лишнего */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b-2 border-[#CBE7D5]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/assets/sber-games-logo.png"
              alt="Сбер Игры"
              className="w-11 h-11 rounded-[14px] object-cover shadow-sm ring-2 ring-[#21A038]/25"
            />
            <div>
              <div
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-[22px] sm:text-[26px] font-extrabold leading-none text-[#141A16]"
              >
                Сбер <span className="text-[#21A038]">Игры</span>
              </div>
              <div className="text-[13px] font-bold text-[#15803D] mt-0.5">
                Детский режим — всё просто!
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                soundFx.setMuted(next);
                setMuted(next);
              }}
              className="h-12 px-4 rounded-[16px] bg-[#F2F7F4] hover:bg-[#E2F3E8] border-2 border-[#CBE7D5] text-[15px] font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5 text-[#21A038]" />}
              <span className="hidden sm:inline">{muted ? 'Без звука' : 'Звук'}</span>
            </button>

            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="h-12 px-4 rounded-[16px] bg-[#F2F7F4] hover:bg-[#E2F3E8] border-2 border-[#CBE7D5] text-[15px] font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <User className="w-5 h-5 text-[#21A038]" />
                  <span>@{currentNick}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onLogout();
                  }}
                  className="h-12 px-4 rounded-[16px] bg-[#FEF2F2] hover:bg-[#FEE2E2] border-2 border-[#FECACA] text-[#B91C1C] text-[15px] font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Выйти</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="h-12 px-5 rounded-[16px] bg-[#21A038] hover:bg-[#19872E] text-white text-[15px] font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <LogIn className="w-5 h-5" />
                  <span>Войти</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenRegisterModal}
                  className="h-12 px-4 rounded-[16px] bg-[#EFF6FF] hover:bg-[#DBEAFE] border-2 border-[#BFDBFE] text-[#1D4ED8] text-[15px] font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-5 h-5" />
                  <span>Регистрация</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={requestSwitchToAdult}
              title="Выйти из детского режима во взрослую версию сайта"
              className="h-12 px-4 rounded-[16px] bg-[#18181B] hover:bg-[#27272A] text-white text-[14px] font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <Monitor className="w-4 h-4" />
              <span>Взрослый сайт</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10">
        {/* Блок 1: Если не авторизован — вход/регистрация через родителя; иначе большая кнопка голоса */}
        {!isAuthenticated ? (
          <section className="rounded-[28px] bg-white border-2 border-[#BCE5C9] shadow-[0_14px_40px_rgba(33,160,56,0.12)] p-6 sm:p-10 text-center space-y-6">
            <div className="w-20 h-20 rounded-full bg-[#FEF3C7] border-2 border-[#FDE68A] text-[#B45309] flex items-center justify-center mx-auto">
              <Lock className="w-10 h-10" />
            </div>
            <div className="space-y-2 max-w-2xl mx-auto">
              <h1
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-[26px] sm:text-[34px] font-extrabold tracking-tight text-[#141A16] leading-tight"
              >
                Чтобы создавать игры — войди в аккаунт!
              </h1>
              <p className="text-[17px] sm:text-[19px] text-[#3F4E44] font-medium">
                В готовые игры ниже можно играть сразу, а создание своих игр голосом открывается после входа. Нового ребёнка регистрирует родитель.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="w-full sm:w-auto h-16 px-8 rounded-[18px] bg-[#21A038] hover:bg-[#19872E] text-white text-[20px] font-extrabold inline-flex items-center justify-center gap-3 cursor-pointer shadow-md"
              >
                <LogIn className="w-6 h-6" />
                <span>Войти по паролю</span>
              </button>
              <button
                type="button"
                onClick={onOpenRegisterModal}
                className="w-full sm:w-auto h-16 px-8 rounded-[18px] bg-[#EFF6FF] hover:bg-[#DBEAFE] border-2 border-[#BFDBFE] text-[#1D4ED8] text-[20px] font-extrabold inline-flex items-center justify-center gap-3 cursor-pointer"
              >
                <UserPlus className="w-6 h-6" />
                <span>Регистрация (через родителя)</span>
              </button>
            </div>
          </section>
        ) : (
        <section className="rounded-[28px] bg-white border-2 border-[#BCE5C9] shadow-[0_14px_40px_rgba(33,160,56,0.12)] p-6 sm:p-10 text-center space-y-6">
          <div className="space-y-2 max-w-2xl mx-auto">
            <h1
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-[28px] sm:text-[38px] font-extrabold tracking-tight text-[#141A16] leading-tight"
            >
              Нажми и скажи, какую игру хочешь!
            </h1>
            <p className="text-[17px] sm:text-[20px] text-[#3F4E44] font-medium">
              Без сложных настроек и шагов — просто скажи идею и сразу играй!
            </p>
          </div>

          {/* Красивый переливающийся голосовой шар в стиле ChatGPT Voice */}
          <div className="flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenVoiceCreate(null);
              }}
              aria-label="Открыть голосовой помощник и сказать идею игры"
              className="group cursor-pointer focus:outline-none"
            >
              <KidsMiniOrb size="lg" />
            </button>
            <div className="text-[17px] sm:text-[18px] font-extrabold text-[#15803D]">
              Нажми на волшебный шар и просто скажи идею голосом!
            </div>
          </div>

          {/* Крупное поле ввода + 1 кнопка на случай если удобнее написать */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!ideaInput.trim()) return;
              soundFx.click();
              const prompt = ideaInput.trim();
              setIdeaInput('');
              onOpenVoiceCreate(prompt);
            }}
            className="max-w-2xl mx-auto flex flex-col sm:flex-row gap-3"
          >
            <input
              type="text"
              value={ideaInput}
              onChange={(e) => setIdeaInput(e.target.value)}
              placeholder="Или напиши здесь: например, гонки с котиками…"
              className="flex-1 h-14 px-5 rounded-[18px] bg-[#F7FBF8] border-2 border-[#CBE7D5] focus:border-[#21A038] focus:outline-none text-[18px] font-medium placeholder:text-[#7C8C82]"
            />
            <button
              type="submit"
              disabled={!ideaInput.trim()}
              className="h-14 px-7 rounded-[18px] bg-[#21A038] hover:bg-[#19872E] disabled:opacity-50 text-white text-[18px] font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-sm"
            >
              <Sparkles className="w-5 h-5" />
              <span>Создать!</span>
            </button>
          </form>

          {/* 4 огромные кнопки быстрых добрых идей */}
          <div className="space-y-2.5 pt-2">
            <div className="text-[16px] font-bold text-[#3F4E44]">
              Или выбери готовую идею в 1 нажатие:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {QUICK_IDEAS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onOpenVoiceCreate(item.prompt);
                  }}
                  className="min-h-[68px] px-4 py-3 rounded-[18px] bg-[#F2FBF5] hover:bg-[#DFF6E6] border-2 border-[#BCE5C9] text-[17px] font-extrabold text-[#14532D] flex items-center justify-center gap-2.5 cursor-pointer transition-transform active:scale-98"
                >
                  <span className="text-[24px]">{item.emoji}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
        )}

        {/* Блок 2: Большие карточки игр */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-[26px] sm:text-[32px] font-extrabold text-[#141A16]"
            >
              Во что поиграем?
            </h2>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {KIDS_FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    setFilter(f.id);
                  }}
                  className={`h-12 px-5 rounded-full text-[17px] font-extrabold inline-flex items-center gap-2 border-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#21A038] text-white border-[#21A038] shadow-sm'
                      : 'bg-white text-[#141A16] border-[#CBE7D5] hover:bg-[#EEFBF2]'
                  }`}
                >
                  <span className="text-[20px]">{f.emoji}</span>
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {safeKidsGames.map((game) => {
              const coverUrl = getGameCoverUrl(game.id);
              return (
                <article
                  key={game.id}
                  className="rounded-[24px] bg-white border-2 border-[#CBE7D5] hover:border-[#21A038] overflow-hidden shadow-sm flex flex-col transition-transform hover:-translate-y-0.5"
                >
                  <div className="h-48 w-full relative bg-[#EFF7F1] overflow-hidden">
                    {coverUrl ? (
                      <img
                        src={coverUrl}
                        alt={game.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <GameCoverArt
                        motif={game.coverMotif}
                        tone={game.coverTone}
                        ink={game.coverInk}
                      />
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <h3 className="text-[21px] font-extrabold text-[#141A16] leading-snug">
                        {game.title}
                      </h3>
                      <p className="text-[15.5px] text-[#3F4E44] leading-snug line-clamp-2">
                        {game.shortHook}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        onPlayGame(game);
                      }}
                      className="w-full h-14 rounded-[16px] bg-[#21A038] hover:bg-[#19872E] text-white text-[19px] font-extrabold inline-flex items-center justify-center gap-2.5 cursor-pointer shadow-sm"
                    >
                      <Play className="w-6 h-6 fill-current" />
                      <span>ИГРАТЬ!</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      {exitPinPrompt && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-[24px] bg-white border-2 border-[#CBE7D5] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-[#141A16]">
              <KeyRound className="w-6 h-6 text-[#21A038]" />
              <h3 className="text-[20px] font-extrabold">Выход во взрослый сайт</h3>
            </div>
            <p className="text-[15px] text-[#3F4E44]">
              Для детского аккаунта нужен родительский PIN (демо: <span className="font-mono-num font-bold">1234</span>).
            </p>
            {exitPinError && (
              <div className="p-2.5 rounded-[12px] bg-[#FEF2F2] text-[#B91C1C] text-[14px] font-bold">
                {exitPinError}
              </div>
            )}
            <input
              type="password"
              value={exitPinInput}
              onChange={(e) => setExitPinInput(e.target.value)}
              placeholder="PIN родителя"
              className="w-full h-12 px-4 rounded-[14px] bg-[#F7FBF8] border-2 border-[#CBE7D5] text-[16px] font-mono-num"
            />
            <div className="flex gap-2.5 justify-end">
              <button
                type="button"
                onClick={() => setExitPinPrompt(false)}
                className="h-11 px-4 rounded-[12px] bg-[#F3F6F4] hover:bg-[#E5ECE8] text-[15px] font-bold cursor-pointer"
              >
                Остаться здесь
              </button>
              <button
                type="button"
                onClick={() => {
                  if (exitPinInput.trim() !== expectedParentPin) {
                    setExitPinError('Неверный PIN');
                    return;
                  }
                  setExitPinPrompt(false);
                  onSwitchToStandard();
                }}
                className="h-11 px-5 rounded-[12px] bg-[#18181B] hover:bg-[#27272A] text-white text-[15px] font-extrabold cursor-pointer"
              >
                Перейти
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
