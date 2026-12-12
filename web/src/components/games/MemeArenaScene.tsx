import React, { useEffect, useMemo, useState } from 'react';
import { Award, Flame, HelpCircle, Shield, Sparkles, Swords, Volume2, Zap } from 'lucide-react';
import type { MemeArenaConfig, MemeCardDef } from '../../types/game';
import { soundFx } from '../../utils/soundFx';

interface MemeArenaSceneProps {
  config: MemeArenaConfig;
  onWin?: () => void;
}

type MemeTab = 'tap' | 'battle' | 'quiz' | 'album';

const HYPE_UPGRADES = [
  { id: 'com', name: 'Спам в комментах', baseCost: 25, addClick: 2, addSec: 3 },
  { id: 'rep', name: 'Репосты в паблики', baseCost: 110, addClick: 5, addSec: 14 },
  { id: 'shr', name: 'Тренды Shorts / Reels', baseCost: 480, addClick: 16, addSec: 55 },
  { id: 'pr', name: 'Продюсер мемов', baseCost: 2100, addClick: 60, addSec: 220 },
  { id: 'emp', name: 'Мировая Мем-Империя', baseCost: 9500, addClick: 240, addSec: 980 },
];

export const MemeArenaScene: React.FC<MemeArenaSceneProps> = ({ config, onWin }) => {
  const memes = config.memes;
  const [tab, setTab] = useState<MemeTab>('tap');
  const [hype, setHype] = useState(40);
  const [perClick, setPerClick] = useState(3);
  const [perSec, setPerSec] = useState(1);
  const [prestige, setPrestige] = useState(1);
  const [combo, setCombo] = useState(0);
  const [upLevels, setUpLevels] = useState<Record<string, number>>({});
  const [unlockedIds, setUnlockedIds] = useState<string[]>([memes[0]?.id ?? 'voronin']);
  const [activeId, setActiveId] = useState<string>(memes[0]?.id ?? 'voronin');
  const [albumFilter, setAlbumFilter] = useState<'all' | 'ru' | 'world'>('all');
  const [popups, setPopups] = useState<Array<{ id: number; text: string; x: number; y: number }>>([]);
  const [rewarded, setRewarded] = useState(false);

  // Режим Битвы
  const [wave, setWave] = useState(1);
  const [playerHp, setPlayerHp] = useState(150);
  const [enemyHp, setEnemyHp] = useState(140);
  const [ultCharge, setUltCharge] = useState(0);
  const [battleLog, setBattleLog] = useState('Выбери удар или ульту мема!');

  // Режим Викторины
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizStreak, setQuizStreak] = useState(0);
  const [quizResult, setQuizResult] = useState<string | null>(null);

  const activeMeme: MemeCardDef = useMemo(
    () => memes.find((m) => m.id === activeId) ?? memes[0],
    [memes, activeId]
  );
  const enemyMeme: MemeCardDef = useMemo(
    () => memes[(wave * 3 + 1) % memes.length],
    [memes, wave]
  );
  const nextLocked = useMemo(
    () => memes.find((m) => !unlockedIds.includes(m.id)) ?? null,
    [memes, unlockedIds]
  );

  // Пассивный доход Хайпа + затухание комбо
  useEffect(() => {
    const id = window.setInterval(() => {
      setHype((h) => h + perSec * prestige);
      setCombo((c) => Math.max(0, c - 4));
    }, 1000);
    return () => window.clearInterval(id);
  }, [perSec, prestige]);

  // Синхронизация HP при смене волны / бойца
  useEffect(() => {
    setPlayerHp(activeMeme.hp);
  }, [activeMeme.id, activeMeme.hp]);

  const comboMult = combo >= 75 ? 3 : combo >= 35 ? 2 : 1;

  const handleTapMeme = () => {
    soundFx.click();
    const gain = perClick * comboMult * prestige;
    setHype((h) => h + gain);
    setCombo((c) => Math.min(100, c + 12));
    const pid = Date.now() + Math.random();
    setPopups((p) => [
      ...p.slice(-5),
      { id: pid, text: `+${gain}`, x: (Math.random() - 0.5) * 110, y: -16 - Math.random() * 24 },
    ]);
    window.setTimeout(() => {
      setPopups((p) => p.filter((x) => x.id !== pid));
    }, 600);
  };

  const unlockMeme = (m: MemeCardDef) => {
    if (unlockedIds.includes(m.id) || hype < m.unlockCost) return;
    soundFx.win();
    setHype((h) => h - m.unlockCost);
    setUnlockedIds((prev) => {
      const next = [...prev, m.id];
      if (next.length >= 3 && !rewarded) {
        setRewarded(true);
        onWin?.();
      }
      return next;
    });
    setActiveId(m.id);
    setPerClick((c) => c + Math.max(2, Math.round(m.power * 0.25)));
  };

  const buyUpgrade = (up: (typeof HYPE_UPGRADES)[number]) => {
    const lvl = upLevels[up.id] ?? 0;
    const cost = Math.round(up.baseCost * Math.pow(1.42, lvl));
    if (hype < cost) return;
    soundFx.pickup();
    setHype((h) => h - cost);
    setPerClick((c) => c + up.addClick);
    setPerSec((s) => s + up.addSec);
    setUpLevels((prev) => ({ ...prev, [up.id]: lvl + 1 }));
  };

  const doBattleAction = (kind: 'hit' | 'ult' | 'heal') => {
    if (enemyHp <= 0 || playerHp <= 0) return;
    const enemyDmg = Math.round(enemyMeme.power * (0.55 + wave * 0.14));

    let dmg = 0;
    let healAmt = 0;
    let msg = '';

    if (kind === 'hit') {
      soundFx.hit();
      dmg = activeMeme.power + Math.floor(Math.random() * 12);
      setUltCharge((u) => Math.min(100, u + 35));
      msg = `${activeMeme.name} бьёт на -${dmg} HP!`;
    } else if (kind === 'ult') {
      if (ultCharge < 100) return;
      soundFx.win();
      dmg = Math.round(activeMeme.power * 2.6);
      setUltCharge(0);
      msg = `УЛЬТА «${activeMeme.ultName}»! Критический урон -${dmg}!`;
    } else {
      soundFx.pickup();
      healAmt = Math.round(activeMeme.hp * 0.38);
      msg = `${activeMeme.name} восстанавливает +${healAmt} HP хайп-щитом!`;
    }

    const nextEnemyHp = Math.max(0, enemyHp - dmg);
    if (nextEnemyHp <= 0) {
      soundFx.win();
      const reward = Math.round((80 + wave * 45) * prestige);
      setHype((h) => h + reward);
      setWave((w) => {
        const nw = w + 1;
        const nextEn = memes[(nw * 3 + 1) % memes.length];
        setEnemyHp(Math.round(nextEn.hp * (0.85 + nw * 0.22)));
        setPlayerHp(activeMeme.hp);
        return nw;
      });
      setBattleLog(`ПОБЕДА над ${enemyMeme.name}! Получено +${reward} Хайпа! Волна ${wave + 1}!`);
      if (!rewarded && wave >= 2) {
        setRewarded(true);
        onWin?.();
      }
      return;
    }

    setEnemyHp(nextEnemyHp);
    const nextPlayerHp = Math.max(0, Math.min(activeMeme.hp, playerHp + healAmt - enemyDmg));
    setPlayerHp(nextPlayerHp);
    if (nextPlayerHp <= 0) {
      setBattleLog(`${enemyMeme.name} выбил тебя! Нажми «Сброс боя» или прокачай мем.`);
    } else {
      setBattleLog(`${msg} Ответ врага: -${enemyDmg} HP`);
    }
  };

  // Викторина: 4 варианта ответа
  const quizMeme = memes[quizIdx % memes.length];
  const quizOptions = useMemo(() => {
    const target = memes[quizIdx % memes.length];
    const pool = memes.filter((m) => m.id !== target.id);
    const picked = [
      pool[(quizIdx * 3 + 1) % pool.length],
      pool[(quizIdx * 5 + 2) % pool.length],
      pool[(quizIdx * 7 + 4) % pool.length],
    ].filter(Boolean);
    const all = [target, ...picked];
    // детерминированная перестановка по quizIdx
    return all.sort((a, b) => ((a.id.charCodeAt(0) + quizIdx) % 7) - ((b.id.charCodeAt(0) + quizIdx) % 7));
  }, [memes, quizIdx]);

  const answerQuiz = (m: MemeCardDef) => {
    if (quizResult) return;
    if (m.id === quizMeme.id) {
      soundFx.win();
      const nextS = quizStreak + 1;
      const prize = Math.round((55 + nextS * 25) * prestige);
      setQuizStreak(nextS);
      setHype((h) => h + prize);
      setQuizResult(`Верно! «${quizMeme.phrase}» · +${prize} Хайпа!`);
      if (nextS >= 3 && !rewarded) {
        setRewarded(true);
        onWin?.();
      }
    } else {
      soundFx.hit();
      setQuizStreak(0);
      setQuizResult(`Неа! Это ${quizMeme.name} («${quizMeme.phrase}»)`);
    }
    window.setTimeout(() => {
      setQuizResult(null);
      setQuizIdx((i) => i + 1);
    }, 1150);
  };

  const filteredAlbum = memes.filter((m) =>
    albumFilter === 'all' ? true : m.origin === albumFilter
  );

  return (
    <div className="relative w-full h-full min-h-[560px] flex flex-col justify-between rounded-[14px] overflow-hidden bg-[#11131B] border border-[#2A2F42] text-white select-none">
      {/* Верхний HUD + вкладки режимов */}
      <div className="px-4 py-2.5 bg-[#161925] border-b border-[#262B3D] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 font-mono-num">
          <span className="px-2.5 py-1 rounded-full bg-[#21A038]/20 border border-[#21A038]/50 text-[#4ADE80] text-[12.5px] font-bold flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-[#FACC15]" />
            Хайп: {hype.toLocaleString('ru-RU')}
          </span>
          <span className="text-[11.5px] text-[#94A3B8] hidden sm:inline">
            +{perSec * prestige}/сек · Мемы: {unlockedIds.length}/{memes.length}
            {prestige > 1 ? ` · Престиж x${prestige}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1 bg-[#0E1017] p-1 rounded-[10px] border border-[#262B3D]">
          {(
            [
              { id: 'tap', label: 'Тапалка', icon: Zap },
              { id: 'battle', label: 'Битва', icon: Swords },
              { id: 'quiz', label: 'Викторина', icon: HelpCircle },
              { id: 'album', label: `Альбом (${unlockedIds.length}/${memes.length})`, icon: Award },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const act = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundFx.click();
                  setTab(item.id);
                }}
                className={`px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  act ? 'bg-[#21A038] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ОСНОВНОЕ ПОЛЕ В ЗАВИСИМОСТИ ОТ РЕЖИМА */}
      <div className="flex-1 p-3 sm:p-4 overflow-y-auto">
        {tab === 'tap' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center max-w-5xl mx-auto h-full">
            {/* Левая центральная карточка активного мема для кликов */}
            <div className="lg:col-span-6 flex flex-col items-center gap-3">
              <div className="w-full max-w-[360px] flex items-center justify-between text-[12px] font-mono-num">
                <span className="text-[#CBD5E1]">
                  {activeMeme.origin === 'ru' ? '🇷🇺 Русский мем' : '🌍 Мировой мем'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/20 text-[#FACC15]">
                  Комбо x{comboMult}
                </span>
              </div>

              <div className="relative">
                {popups.map((p) => (
                  <span
                    key={p.id}
                    className="pointer-events-none absolute left-1/2 top-4 font-mono-num text-[18px] font-extrabold text-[#4ADE80] drop-shadow z-20"
                    style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
                  >
                    {p.text}
                  </span>
                ))}
                <button
                  type="button"
                  onClick={handleTapMeme}
                  className="w-[270px] sm:w-[310px] rounded-[18px] overflow-hidden border-2 border-[#21A038]/75 bg-[#181B28] shadow-[0_12px_36px_rgba(33,160,56,0.25)] hover:brightness-105 active:scale-95 transition-transform cursor-pointer text-left"
                >
                  <div className="w-full h-[210px] bg-[#090B11] overflow-hidden relative flex items-center justify-center">
                    <img
                      src={activeMeme.imageUrl}
                      alt={activeMeme.name}
                      className="w-full h-full object-contain"
                    />
                    <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/75 text-[#4ADE80] font-mono-num text-[12px] font-bold">
                      +{perClick * comboMult * prestige} хайпа
                    </span>
                  </div>
                  <div className="p-3 bg-[#1A1E2E]">
                    <div className="text-[15px] font-bold text-white">{activeMeme.name}</div>
                    <div className="text-[12px] text-[#FACC15] mt-0.5 flex items-center gap-1">
                      <Volume2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">«{activeMeme.phrase}»</span>
                    </div>
                  </div>
                </button>
              </div>

              {/* Прогресс-бар открытия следующего мема */}
              {nextLocked ? (
                <button
                  type="button"
                  disabled={hype < nextLocked.unlockCost}
                  onClick={() => unlockMeme(nextLocked)}
                  className={`w-full max-w-[320px] p-2.5 rounded-[12px] border flex items-center gap-3 text-left transition-all ${
                    hype >= nextLocked.unlockCost
                      ? 'bg-[#21A038] hover:bg-[#1B872E] border-[#86EFAC] text-white cursor-pointer shadow-lg'
                      : 'bg-[#171A26] border-[#2A2F42] text-[#94A3B8] opacity-85 cursor-not-allowed'
                  }`}
                >
                  <img
                    src={nextLocked.imageUrl}
                    alt=""
                    className="w-11 h-11 rounded-[8px] object-cover shrink-0 border border-white/15"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-bold truncate">
                      Открыть: {nextLocked.name}
                    </div>
                    <div className="font-mono-num text-[11px]">
                      Цена: {nextLocked.unlockCost.toLocaleString('ru-RU')} хайпа
                    </div>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.win();
                    setPrestige((p) => p * 2);
                    setHype(40);
                    setPerClick(3);
                    setPerSec(1);
                    setUpLevels({});
                    setUnlockedIds([memes[0].id]);
                    setActiveId(memes[0].id);
                  }}
                  className="px-4 py-2 rounded-full bg-[#F59E0B] text-[#141413] font-bold text-[12.5px] cursor-pointer"
                >
                  Все 21 мем открыт! Сделать Престиж x{prestige * 2}
                </button>
              )}
            </div>

            {/* Правая колонка апгрейдов хайпа */}
            <div className="lg:col-span-6 space-y-2.5">
              <div className="text-[13px] font-bold text-[#E2E8F0] mb-1">
                Прокачка мемов и ферма хайпа
              </div>
              {HYPE_UPGRADES.map((up) => {
                const lvl = upLevels[up.id] ?? 0;
                const cost = Math.round(up.baseCost * Math.pow(1.42, lvl));
                const can = hype >= cost;
                return (
                  <button
                    key={up.id}
                    type="button"
                    disabled={!can}
                    onClick={() => buyUpgrade(up)}
                    className={`w-full p-3 rounded-[12px] border flex items-center justify-between gap-3 text-left transition-colors ${
                      can
                        ? 'bg-[#191E2D] border-[#303954] hover:border-[#21A038] cursor-pointer'
                        : 'bg-[#141722] border-[#222738] opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div>
                      <div className="text-[13px] font-semibold text-white">
                        {up.name} <span className="font-mono-num text-[11px] text-[#94A3B8]">Ур.{lvl}</span>
                      </div>
                      <div className="font-mono-num text-[11px] text-[#4ADE80]">
                        +{up.addClick}/клик · +{up.addSec}/сек
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#21A038]/20 border border-[#21A038]/50 font-mono-num text-[12px] font-bold text-[#4ADE80]">
                      {cost.toLocaleString('ru-RU')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'battle' && (
          <div className="max-w-3xl mx-auto space-y-4">
            <div className="flex items-center justify-between text-[12.5px] font-mono-num">
              <span className="px-3 py-1 rounded-full bg-[#EF4444]/20 border border-[#EF4444]/40 text-[#FCA5A5]">
                Арена Мемов · Волна {wave}
              </span>
              <span className="text-[#94A3B8]">{battleLog}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              {/* Боец игрока */}
              <div className="p-3 rounded-[14px] bg-[#16221C] border border-[#21A038]/55 space-y-2">
                <div className="flex items-center justify-between text-[12.5px] font-bold">
                  <span>{activeMeme.name}</span>
                  <span className="font-mono-num text-[#4ADE80]">
                    HP {playerHp}/{activeMeme.hp}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-black/50 overflow-hidden">
                  <div
                    className="h-full bg-[#21A038] transition-all"
                    style={{ width: `${Math.max(0, (playerHp / activeMeme.hp) * 100)}%` }}
                  />
                </div>
                <img
                  src={activeMeme.imageUrl}
                  alt={activeMeme.name}
                  className="w-full h-44 object-contain bg-[#090B11] rounded-[10px]"
                />
                <div className="text-[11px] font-mono-num text-[#CBD5E1]">
                  Атака: {activeMeme.power} · Ульта: {ultCharge}%
                </div>
              </div>

              {/* Противник волны */}
              <div className="p-3 rounded-[14px] bg-[#24161A] border border-[#EF4444]/55 space-y-2">
                <div className="flex items-center justify-between text-[12.5px] font-bold">
                  <span>{enemyMeme.name} (Босс волны {wave})</span>
                  <span className="font-mono-num text-[#FCA5A5]">{enemyHp} HP</span>
                </div>
                <div className="h-2 rounded-full bg-black/50 overflow-hidden">
                  <div
                    className="h-full bg-[#EF4444] transition-all"
                    style={{
                      width: `${Math.max(
                        0,
                        (enemyHp / Math.max(1, Math.round(enemyMeme.hp * (0.85 + wave * 0.22)))) * 100
                      )}%`,
                    }}
                  />
                </div>
                <img
                  src={enemyMeme.imageUrl}
                  alt={enemyMeme.name}
                  className="w-full h-44 object-contain bg-[#090B11] rounded-[10px]"
                />
                <div className="text-[11px] font-mono-num text-[#FCA5A5]">
                  «{enemyMeme.phrase}»
                </div>
              </div>
            </div>

            {playerHp <= 0 ? (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setPlayerHp(activeMeme.hp);
                    setEnemyHp(Math.round(enemyMeme.hp * (0.85 + wave * 0.22)));
                    setUltCharge(0);
                    setBattleLog('Реванш! Выбирай удар!');
                  }}
                  className="px-5 py-2.5 rounded-full bg-[#21A038] text-white font-bold cursor-pointer"
                >
                  Реванш на волне {wave}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => doBattleAction('hit')}
                  className="h-11 rounded-[10px] bg-[#21A038] hover:bg-[#1B872E] font-bold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  Удар ({activeMeme.power})
                </button>
                <button
                  type="button"
                  disabled={ultCharge < 100}
                  onClick={() => doBattleAction('ult')}
                  className={`h-11 rounded-[10px] font-bold text-[13px] flex items-center justify-center gap-1.5 ${
                    ultCharge >= 100
                      ? 'bg-[#F59E0B] text-[#141413] cursor-pointer animate-pulse'
                      : 'bg-[#222638] text-[#64748B] cursor-not-allowed'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  Ульта ({ultCharge}%)
                </button>
                <button
                  type="button"
                  onClick={() => doBattleAction('heal')}
                  className="h-11 rounded-[10px] bg-[#0284C7] hover:bg-[#0369A1] font-bold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Shield className="w-4 h-4" />
                  Хайп-щит
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'quiz' && (
          <div className="max-w-xl mx-auto space-y-3 text-center">
            <div className="flex items-center justify-between text-[12px] font-mono-num">
              <span className="text-[#CBD5E1]">Угадай мем по картинке!</span>
              <span className="text-[#FACC15]">Серия побед: {quizStreak}</span>
            </div>
            <div className="rounded-[14px] overflow-hidden border border-[#2D334A] bg-black max-h-[250px] flex items-center justify-center">
              <img
                src={quizMeme.imageUrl}
                alt="Угадай мем"
                className="max-h-[250px] w-full object-contain"
              />
            </div>
            {quizResult && (
              <div className="px-4 py-2 rounded-full bg-[#1C2A22] border border-[#21A038] text-[#DCFCE7] text-[13px] font-semibold">
                {quizResult}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {quizOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => answerQuiz(opt)}
                  className="p-3 rounded-[10px] bg-[#1A1E2D] hover:bg-[#23293D] border border-[#2F3650] hover:border-[#21A038] text-[13px] font-semibold text-white cursor-pointer transition-colors"
                >
                  {opt.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'album' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `Все (${memes.length})` },
                    { id: 'ru', label: '🇷🇺 Русские' },
                    { id: 'world', label: '🌍 Иностранные' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAlbumFilter(f.id)}
                    className={`px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer ${
                      albumFilter === f.id
                        ? 'bg-[#21A038] text-white'
                        : 'bg-[#191D2C] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {filteredAlbum.map((m) => {
                const isUnlocked = unlockedIds.includes(m.id);
                const isActive = activeId === m.id;
                const canUnlock = !isUnlocked && hype >= m.unlockCost;
                return (
                  <div
                    key={m.id}
                    className={`rounded-[12px] overflow-hidden border flex flex-col justify-between bg-[#181B28] ${
                      isActive
                        ? 'border-[#21A038] ring-2 ring-[#21A038]/40'
                        : 'border-[#2B3147]'
                    }`}
                  >
                    <div className="relative h-32 bg-[#090B11] overflow-hidden flex items-center justify-center">
                      <img
                        src={m.imageUrl}
                        alt={m.name}
                        className={`w-full h-full object-contain ${
                          !isUnlocked ? 'brightness-50 grayscale-[45%]' : ''
                        }`}
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px]">
                        {m.origin === 'ru' ? '🇷🇺' : '🌍'}
                      </span>
                    </div>
                    <div className="p-2.5 space-y-1.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="text-[12.5px] font-bold text-white truncate">{m.name}</div>
                        <div className="text-[10.5px] text-[#94A3B8] line-clamp-2">{m.fact}</div>
                      </div>
                      {isUnlocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.click();
                            setActiveId(m.id);
                            setTab('tap');
                          }}
                          className={`w-full py-1 rounded-[7px] text-[11px] font-semibold cursor-pointer ${
                            isActive
                              ? 'bg-[#21A038]/25 text-[#4ADE80]'
                              : 'bg-[#23283B] hover:bg-[#21A038] text-white'
                          }`}
                        >
                          {isActive ? 'Выбран' : 'Выбрать бойца'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canUnlock}
                          onClick={() => unlockMeme(m)}
                          className={`w-full py-1 rounded-[7px] font-mono-num text-[11px] font-semibold ${
                            canUnlock
                              ? 'bg-[#21A038] text-white cursor-pointer'
                              : 'bg-[#12151F] text-[#64748B] cursor-not-allowed'
                          }`}
                        >
                          Открыть: {m.unlockCost.toLocaleString('ru-RU')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
