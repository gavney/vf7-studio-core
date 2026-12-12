import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Settings, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { IdleRpgConfig } from '../../types/game';
import { soundFx } from '../../utils/soundFx';
import {
  FantasyAvatar,
  FantasyEnemySprite,
  ForestMeadowBackdrop,
  GravestoneSprite,
} from './FirestoneArt';

interface FirestoneRpgSceneProps {
  title: string;
  config: IdleRpgConfig;
  compact?: boolean;
  onWin?: () => void;
}

interface FloatingNum {
  id: number;
  text: string;
  x: number;
  y: number;
  crit?: boolean;
}

interface Fireball {
  id: number;
  fromX: number;
  fromY: number;
  color: string;
}

export const FirestoneRpgScene: React.FC<FirestoneRpgSceneProps> = ({
  title,
  config,
  compact = false,
  onWin,
}) => {
  const [phase, setPhase] = useState<'splash' | 'intro' | 'mid' | 'battle'>(() =>
    config.showLoadingSplash ? 'splash' : config.introCutscene.length > 0 ? 'intro' : 'battle'
  );
  const [loadPct, setLoadPct] = useState(14);
  const [cutIdx, setCutIdx] = useState(0);
  const [activeMidIdx, setActiveMidIdx] = useState<number | null>(null);

  const [stageIdx, setStageIdx] = useState(0);
  const [waveIdx, setWaveIdx] = useState(0);
  const [gold, setGold] = useState(0);
  const [dragonLvl, setDragonLvl] = useState(1);
  const [heroLevels, setHeroLevels] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    config.heroes.forEach((h) => {
      init[h.id] = h.unlockedAtStart ? 1 : 0;
    });
    return init;
  });
  const [unlockedHeroes, setUnlockedHeroes] = useState<string[]>(() =>
    config.heroes.filter((h) => h.unlockedAtStart).map((h) => h.id)
  );
  const [skillCd, setSkillCd] = useState<Record<string, number>>({});
  const [enemyHp, setEnemyHp] = useState<number>(
    config.stages[0]?.waves[0]?.hp ?? 200
  );
  const [bossTimeLeft, setBossTimeLeft] = useState<number | null>(null);
  const [gravestone, setGravestone] = useState(false);
  const [hitFlash, setHitFlash] = useState(false);
  const [floats, setFloats] = useState<FloatingNum[]>([]);
  const [fireballs, setFireballs] = useState<Fireball[]>([]);

  // Прогресс квестов ("Задания")
  const [questIdx, setQuestIdx] = useState(0);
  const [questCounters, setQuestCounters] = useState({
    kill_dragon: 0,
    kill_boss: 0,
    kill_any: 0,
    upgrade_hero: 0,
  });
  const [questJustDone, setQuestJustDone] = useState(false);
  const [wonOnce, setWonOnce] = useState(false);
  const [muted, setMuted] = useState(() => soundFx.isMuted());
  const [showSettings, setShowSettings] = useState(false);

  const seenMidIds = useRef<Set<string>>(new Set());
  const idCounter = useRef(1);

  const stage = config.stages[stageIdx % config.stages.length] ?? config.stages[0];
  const wave = stage.waves[waveIdx] ?? stage.waves[0];
  const scaleMult = Math.pow(1.6, Math.floor(stageIdx / Math.max(1, config.stages.length)));
  const maxEnemyHp = Math.round(wave.hp * scaleMult);
  const enemyReward = Math.round(wave.goldReward * scaleMult);

  const currentQuest = config.quests[questIdx] ?? null;

  const tapDamage = Math.round(
    config.companion.tapDamage * Math.pow(1.32, dragonLvl - 1)
  );

  const totalAutoDps = useMemo(() => {
    let dps = 0;
    config.heroes.forEach((h) => {
      const lvl = heroLevels[h.id] ?? 0;
      if (lvl > 0 && unlockedHeroes.includes(h.id)) {
        dps += Math.round(h.baseDps * Math.pow(1.28, lvl - 1));
      }
    });
    return dps;
  }, [config.heroes, heroLevels, unlockedHeroes]);

  // Полный сброс при смене конфига в редакторе
  useEffect(() => {
    setPhase(
      config.showLoadingSplash
        ? 'splash'
        : config.introCutscene.length > 0
          ? 'intro'
          : 'battle'
    );
    setLoadPct(14);
    setCutIdx(0);
    setActiveMidIdx(null);
    setStageIdx(0);
    setWaveIdx(0);
    setGold(0);
    setDragonLvl(1);
    const initLvls: Record<string, number> = {};
    config.heroes.forEach((h) => {
      initLvls[h.id] = h.unlockedAtStart ? 1 : 0;
    });
    setHeroLevels(initLvls);
    setUnlockedHeroes(
      config.heroes.filter((h) => h.unlockedAtStart).map((h) => h.id)
    );
    setEnemyHp(config.stages[0]?.waves[0]?.hp ?? 200);
    setBossTimeLeft(config.stages[0]?.waves[0]?.timerSec ?? null);
    setGravestone(false);
    setQuestIdx(0);
    setQuestCounters({ kill_dragon: 0, kill_boss: 0, kill_any: 0, upgrade_hero: 0 });
    seenMidIds.current.clear();
  }, [config]);

  // Прогресс загрузки экрана заставки (Загрузка механизмов...)
  useEffect(() => {
    if (phase !== 'splash') return;
    const t = window.setInterval(() => {
      setLoadPct((prev) => {
        if (prev >= 100) {
          window.clearInterval(t);
          setPhase(config.introCutscene.length > 0 ? 'intro' : 'battle');
          return 100;
        }
        return Math.min(100, prev + 16);
      });
    }, 150);
    return () => window.clearInterval(t);
  }, [phase, config.introCutscene.length]);

  const spawnFloat = (text: string, crit = false) => {
    const fid = idCounter.current++;
    const x = 45 + (fid % 5) * 4 - 8;
    const y = 34 + (fid % 3) * 5;
    setFloats((prev) => [...prev.slice(-6), { id: fid, text, x, y, crit }]);
    window.setTimeout(() => {
      setFloats((prev) => prev.filter((f) => f.id !== fid));
    }, 650);
  };

  const launchFireball = (fromX = 24, fromY = 25, color = '#FB923C') => {
    const bid = idCounter.current++;
    setFireballs((prev) => [...prev.slice(-4), { id: bid, fromX, fromY, color }]);
    window.setTimeout(() => {
      setFireballs((prev) => prev.filter((b) => b.id !== bid));
    }, 240);
  };

  const handleEnemyDefeated = (byDragon: boolean) => {
    if (gravestone) return;
    setGravestone(true);
    setGold((g) => g + enemyReward);
    spawnFloat(`+${enemyReward} 🪙`, true);
    soundFx.pickup();

    const isBoss = wave.kind === 'boss';
    setQuestCounters((prev) => ({
      ...prev,
      kill_any: prev.kill_any + 1,
      kill_dragon: prev.kill_dragon + (byDragon ? 1 : 0),
      kill_boss: prev.kill_boss + (isBoss ? 1 : 0),
    }));

    if (isBoss && !wonOnce) {
      setWonOnce(true);
      onWin?.();
    }

    window.setTimeout(() => {
      setGravestone(false);
      const nextW = waveIdx + 1;

      // Проверяем сюжетную кат-сцену после босса этапа
      if (isBoss) {
        const midIndex = config.midCutscenes.findIndex(
          (mc) => mc.afterStage === stage.stageNumber && !seenMidIds.current.has(mc.id)
        );
        if (midIndex >= 0) {
          const mc = config.midCutscenes[midIndex];
          seenMidIds.current.add(mc.id);
          if (mc.unlockHeroId) {
            setUnlockedHeroes((prev) =>
              prev.includes(mc.unlockHeroId!) ? prev : [...prev, mc.unlockHeroId!]
            );
            setHeroLevels((prev) => ({
              ...prev,
              [mc.unlockHeroId!]: Math.max(1, prev[mc.unlockHeroId!] ?? 0),
            }));
          }
          setActiveMidIdx(midIndex);
          setCutIdx(0);
          setPhase('mid');
        }
      }

      if (nextW < stage.waves.length) {
        const nw = stage.waves[nextW];
        setWaveIdx(nextW);
        setEnemyHp(Math.round(nw.hp * scaleMult));
        setBossTimeLeft(nw.kind === 'boss' ? nw.timerSec ?? 25 : null);
      } else {
        const nextStIdx = stageIdx + 1;
        const nextSt =
          config.stages[nextStIdx % config.stages.length] ?? config.stages[0];
        const nextMult = Math.pow(
          1.6,
          Math.floor(nextStIdx / Math.max(1, config.stages.length))
        );
        setStageIdx(nextStIdx);
        setWaveIdx(0);
        setEnemyHp(Math.round(nextSt.waves[0].hp * nextMult));
        setBossTimeLeft(
          nextSt.waves[0].kind === 'boss' ? nextSt.waves[0].timerSec ?? 25 : null
        );
      }
    }, 520);
  };

  const applyDamage = (amount: number, byDragon: boolean, color = '#FB923C') => {
    if (phase !== 'battle' || gravestone || amount <= 0) return;
    launchFireball(byDragon ? 24 : 30, byDragon ? 25 : 54, color);
    setHitFlash(true);
    window.setTimeout(() => setHitFlash(false), 110);
    spawnFloat(`-${amount}`, byDragon);

    setEnemyHp((hp) => {
      const next = hp - amount;
      if (next <= 0) {
        window.setTimeout(() => handleEnemyDefeated(byDragon), 10);
        return 0;
      }
      return next;
    });
  };

  // Авто-атаки героев и авто-плевок дракона
  useEffect(() => {
    if (phase !== 'battle') return;
    const t = window.setInterval(() => {
      if (gravestone) return;
      if (totalAutoDps > 0) {
        const tickDmg = Math.max(1, Math.round(totalAutoDps / 2));
        applyDamage(tickDmg, false, '#38BDF8');
      }
    }, 500);
    return () => window.clearInterval(t);
  }, [phase, gravestone, totalAutoDps, stageIdx, waveIdx]);

  useEffect(() => {
    if (phase !== 'battle') return;
    const t = window.setInterval(() => {
      if (!gravestone) {
        applyDamage(Math.max(8, Math.round(tapDamage * 0.55)), true, '#FB923C');
      }
    }, Math.max(600, config.companion.autoIntervalMs));
    return () => window.clearInterval(t);
  }, [phase, gravestone, tapDamage, config.companion.autoIntervalMs, stageIdx, waveIdx]);

  // Таймер босса и откат супер-ударов
  useEffect(() => {
    if (phase !== 'battle') return;
    const t = window.setInterval(() => {
      setSkillCd((prev) => {
        const next: Record<string, number> = {};
        let changed = false;
        Object.entries(prev).forEach(([k, v]) => {
          if (v > 0) {
            next[k] = Math.max(0, v - 1);
            changed = true;
          }
        });
        return changed ? next : prev;
      });
      setBossTimeLeft((prev) => {
        if (prev === null || gravestone) return prev;
        if (prev <= 1) {
          setEnemyHp(maxEnemyHp);
          return wave.timerSec ?? 25;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [phase, gravestone, maxEnemyHp, wave.timerSec]);

  // Проверка выполнения активного задания ("Задания")
  useEffect(() => {
    if (!currentQuest || questJustDone) return;
    const val =
      currentQuest.kind === 'reach_stage'
        ? stage.stageNumber
        : questCounters[currentQuest.kind];
    if (val >= currentQuest.target) {
      setQuestJustDone(true);
      setGold((g) => g + currentQuest.rewardGold);
      soundFx.win();
      window.setTimeout(() => {
        setQuestJustDone(false);
        if (questIdx + 1 < config.quests.length) {
          setQuestIdx((q) => q + 1);
        }
      }, 950);
    }
  }, [questCounters, stage.stageNumber, currentQuest, questIdx, questJustDone, config.quests.length]);

  const activeQuestValue = currentQuest
    ? Math.min(
        currentQuest.target,
        currentQuest.kind === 'reach_stage'
          ? stage.stageNumber
          : questCounters[currentQuest.kind]
      )
    : 0;

  const dragonUpgradeCost = Math.round(
    config.companion.upgradeCost * Math.pow(config.companion.upgradeScale, dragonLvl - 1)
  );

  // -------------------- РЕНДЕР: ЭКРАН ЗАГРУЗКИ (SPLASH) --------------------
  if (phase === 'splash') {
    return (
      <div
        onClick={() => setPhase(config.introCutscene.length > 0 ? 'intro' : 'battle')}
        className={`relative w-full overflow-hidden rounded-[12px] bg-[#161224] text-white select-none cursor-pointer flex flex-col justify-between ${
          compact ? 'min-h-[380px]' : 'min-h-[540px]'
        }`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(56,189,248,0.34),transparent_48%),linear-gradient(125deg,#132A4A_0%,#2A1747_52%,#3B182C_100%)]" />

        {/* Столкновение магии в центре */}
        <div className="relative z-10 flex-1 flex items-center justify-between px-4 sm:px-14 pt-6">
          <div className="w-36 sm:w-52 animate-pulse">
            <FantasyAvatar id="mage" className="w-full h-auto drop-shadow-[0_12px_24px_rgba(56,189,248,0.45)]" />
          </div>

          <div className="flex flex-col items-center text-center gap-2 z-20 max-w-[340px]">
            <div className="w-16 h-16 rounded-full bg-cyan-400/25 border-2 border-cyan-300/60 flex items-center justify-center shadow-[0_0_40px_rgba(56,189,248,0.7)]">
              <Sparkles className="w-8 h-8 text-cyan-200" />
            </div>
            <div className="px-6 py-2.5 rounded-[14px] bg-gradient-to-b from-[#F59E0B] via-[#D97706] to-[#92400E] border-2 border-[#FDE68A] shadow-2xl">
              <div className="text-[22px] sm:text-[30px] font-extrabold tracking-wider uppercase text-[#FFFBEB] drop-shadow">
                {title.split(':')[0] || 'FIRESTONE'}
              </div>
            </div>
            <div className="text-[14px] sm:text-[16px] font-bold text-[#FBBF24] drop-shadow">
              {config.subtitle}
            </div>
          </div>

          <div className="w-36 sm:w-52">
            <FantasyAvatar id="orc" className="w-full h-auto drop-shadow-[0_12px_24px_rgba(168,85,247,0.45)]" />
          </div>
        </div>

        {/* Нижняя полоса загрузки */}
        <div className="relative z-20 bg-black/55 backdrop-blur-xs border-t border-white/10 px-4 py-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11.5px] font-mono-num text-[#E2E8F0]">
            <span>Версия: {config.version}</span>
            <span className="font-sans font-semibold text-white">
              Загрузка механизмов... {loadPct}%
            </span>
            <span className="text-[#FDE68A]">Нажмите, чтобы пропустить</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#F59E0B] to-[#FDE047] transition-all duration-150"
              style={{ width: `${loadPct}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // -------------------- РЕНДЕР: ДИАЛОГОВАЯ КАТ-СЦЕНА (SPLIT / MID) --------------------
  if (phase === 'intro' || phase === 'mid') {
    const lines =
      phase === 'intro'
        ? config.introCutscene
        : config.midCutscenes[activeMidIdx ?? 0]?.lines ?? [];
    const line = lines[cutIdx] ?? lines[0];

    const advanceCutscene = () => {
      soundFx.click();
      if (cutIdx + 1 < lines.length) {
        setCutIdx((i) => i + 1);
      } else {
        setPhase('battle');
      }
    };

    const isMidCutscene = phase === 'mid';

    return (
      <div
        onClick={advanceCutscene}
        className={`relative w-full overflow-hidden rounded-[12px] select-none cursor-pointer ${
          compact ? 'min-h-[380px]' : 'min-h-[540px]'
        }`}
      >
        <ForestMeadowBackdrop biome={stage.biome} />

        {/* Правая небесная диагональ (как в диалоге Аурелии и Солейн) */}
        {!isMidCutscene && (
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#1D5491] to-[#2F7AC0]"
            style={{ clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 42% 100%)' }}
          />
        )}
        {!isMidCutscene && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(108deg, transparent 48.8%, rgba(255,255,255,0.65) 49.1%, rgba(255,255,255,0.65) 49.4%, transparent 49.7%)',
            }}
          />
        )}

        {/* Персонажи сцены */}
        {!isMidCutscene ? (
          <>
            <div
              className={`absolute left-3 sm:left-10 bottom-2 transition-transform duration-300 ${
                line?.side === 'left' ? 'scale-105' : 'opacity-90 scale-95'
              }`}
            >
              <FantasyAvatar
                id={line?.side === 'left' ? line.avatarId : 'mage'}
                className="w-44 sm:w-64 h-auto drop-shadow-2xl"
              />
            </div>

            <div
              className={`absolute right-2 sm:right-10 bottom-3 transition-transform duration-300 ${
                line?.side === 'right' ? 'scale-105' : 'opacity-90 scale-95'
              }`}
            >
              <FantasyAvatar
                id={line?.side === 'right' ? line.avatarId : 'goddess'}
                className="w-44 sm:w-64 h-auto drop-shadow-2xl"
              />
            </div>
          </>
        ) : (
          <>
            <div className="absolute left-6 sm:left-16 top-16 animate-bounce">
              <FantasyAvatar id="dragon" className="w-36 sm:w-44 h-auto drop-shadow-2xl" />
            </div>
            <div className="absolute left-1/2 -translate-x-24 bottom-8">
              <FantasyAvatar id="paladin" className="w-40 sm:w-48 h-auto drop-shadow-2xl" />
            </div>
            <div className="absolute left-1/2 translate-x-10 bottom-8">
              <FantasyEnemySprite type="orc_assassin" className="w-40 sm:w-48 h-auto" />
            </div>
          </>
        )}

        {/* Кремовое диалоговое окно */}
        {line && (
          <div className="absolute left-1/2 -translate-x-1/2 top-10 sm:top-16 z-20 w-[86%] max-w-[420px]">
            <div className="inline-block ml-5 -mb-2 px-4 py-1 rounded-t-[10px] bg-gradient-to-b from-[#FDE68A] to-[#F59E0B] border border-[#92400E] text-[#451A03] text-[13px] font-bold shadow">
              {line.speaker}
            </div>
            <div className="relative bg-[#FDF4DB] border-2 border-[#C7A15E] rounded-[18px] p-4 shadow-2xl text-[#3E2723] text-[15px] font-semibold leading-snug">
              {line.highlightWord && line.text.includes(line.highlightWord) ? (
                <>
                  <span className="text-[#B91C1C] font-bold">{line.highlightWord}</span>
                  {line.text.slice(line.text.indexOf(line.highlightWord) + line.highlightWord.length)}
                </>
              ) : (
                line.text
              )}
              <span className="absolute right-4 bottom-2.5 text-[#92400E] text-[11px]">▼</span>
            </div>
            <div className="text-center mt-1.5 text-[12px] font-bold text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]">
              Нажмите, чтобы продолжить
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPhase('battle');
          }}
          className="absolute right-4 bottom-4 z-30 px-3.5 py-1.5 rounded-[10px] bg-black/45 hover:bg-black/65 text-white text-[13px] font-bold border border-white/20 cursor-pointer"
        >
          Пропустить &gt;&gt;
        </button>
      </div>
    );
  }

  // -------------------- РЕНДЕР: БОЕВАЯ АРЕНА FIRESTONE --------------------
  const activeHeroDefs = config.heroes.filter((h) => unlockedHeroes.includes(h.id));
  const showTutorialHint = questCounters.kill_any < 2 || wave.kind === 'boss';

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[12px] bg-[#1D2D21] text-white select-none flex flex-col justify-between ${
        compact ? 'min-h-[420px]' : 'min-h-[560px]'
      }`}
    >
      <ForestMeadowBackdrop biome={stage.biome} />

      {/* ВЕРХНЯЯ ПАНЕЛЬ: Счётчик волн, HP врага, Золото и блок Заданий */}
      <div className="relative z-20 flex items-start justify-between gap-2 p-2.5 sm:p-3.5">
        <div className="hidden md:block w-[220px]" />

        {/* Прогресс этапа и полоса здоровья врага */}
        <div className="flex flex-col items-center gap-1.5 mx-auto">
          <div className="flex items-center gap-2 bg-[#2B1F19]/85 border border-[#78573E] rounded-[10px] px-3 py-1 shadow">
            <span className="w-7 h-6 rounded-[5px] bg-[#A15B32] border border-[#F59E0B]/60 font-mono-num text-[12px] font-bold flex items-center justify-center">
              {stageIdx + 1}
            </span>
            <div className="flex items-center gap-1.5">
              {stage.waves.map((w, idx) => (
                <React.Fragment key={w.id}>
                  {idx > 0 && <span className="w-4 h-0.5 bg-[#926946]" />}
                  <span
                    className={`relative w-6 h-6 rounded-full border flex items-center justify-center text-[11px] ${
                      idx === waveIdx
                        ? 'bg-[#D97706] border-[#FDE68A] scale-110'
                        : idx < waveIdx
                          ? 'bg-[#21A038] border-[#64C47E]'
                          : 'bg-[#3F2E26] border-[#78573E]'
                    }`}
                  >
                    {idx === waveIdx && (
                      <span className="absolute -top-2.5 text-[#FACC15] text-[9px]">▼</span>
                    )}
                    {w.kind === 'boss' ? '💀' : '⚔'}
                  </span>
                </React.Fragment>
              ))}
            </div>
            <span className="w-7 h-6 rounded-[5px] bg-[#52606D] border border-white/25 font-mono-num text-[12px] font-bold flex items-center justify-center">
              {stageIdx + 2}
            </span>
          </div>

          {/* HP врага */}
          <div className="w-[220px] sm:w-[270px] space-y-1">
            <div className="relative h-5 rounded-[6px] bg-[#1F1714]/90 border border-[#6E4934] overflow-hidden shadow">
              <div
                className="h-full bg-gradient-to-r from-[#B91C1C] to-[#EF4444] transition-all duration-150"
                style={{ width: `${Math.max(0, Math.min(100, (enemyHp / maxEnemyHp) * 100))}%` }}
              />
              <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[11.5px] font-bold text-white drop-shadow">
                {enemyHp} HP · {wave.enemyName}
              </span>
            </div>

            {bossTimeLeft !== null && (
              <div className="h-1.5 rounded-full bg-black/55 overflow-hidden">
                <div
                  className="h-full bg-[#38BDF8] transition-all duration-500"
                  style={{ width: `${Math.min(100, (bossTimeLeft / (wave.timerSec ?? 25)) * 100)}%` }}
                />
              </div>
            )}
          </div>

          {/* Золото прямо под полосой HP */}
          <div className="flex items-center gap-1.5 text-[22px] font-extrabold text-[#FACC15] font-mono-num drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
            <span>{gold}</span>
            <img src="/assets/icons/ui-coin.svg" alt="" className="w-6 h-6 object-contain" />
          </div>
        </div>

        {/* Правый верхний виджет «Задания» и настройки */}
        <div className="flex items-start gap-2">
          {currentQuest && (
            <div className="w-[195px] sm:w-[235px] rounded-[10px] bg-[#1E1713]/85 border border-[#8C6444] overflow-hidden shadow-lg">
              <div className="bg-gradient-to-r from-[#854D27] to-[#63371B] px-2.5 py-1 flex items-center justify-between text-[11.5px] font-bold text-[#FDE68A]">
                <span>Задания</span>
                {questJustDone ? (
                  <span className="text-[#4ADE80]">✓ +{currentQuest.rewardGold}</span>
                ) : (
                  <span className="font-mono-num text-[10.5px]">+{currentQuest.rewardGold} 🪙</span>
                )}
              </div>
              <div className="p-2 space-y-1.5 text-[11.5px]">
                <div className="text-[#F8FAFC] leading-tight">
                  <span className="text-[#FACC15] mr-1">➡</span>
                  {currentQuest.title}
                </div>
                <div className="relative h-4 rounded-[5px] bg-black/55 border border-white/15 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      questJustDone ? 'bg-[#21A038]' : 'bg-[#D97706]'
                    }`}
                    style={{ width: `${(activeQuestValue / currentQuest.target) * 100}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[10px] font-bold">
                    {activeQuestValue}/{currentQuest.target}
                  </span>
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            aria-label="Настройки игры"
            className="w-8 h-8 rounded-[8px] bg-[#2D2018]/85 border border-[#8C6444] flex items-center justify-center text-[#F59E0B] hover:text-white cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showSettings && (
        <div className="absolute right-4 top-28 z-30 bg-[#1B1613]/95 border border-[#8C6444] rounded-[12px] p-3 space-y-2 text-[12px] shadow-xl">
          <div className="font-bold text-[#FDE68A]">{stage.name}</div>
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              soundFx.setMuted(next);
              setMuted(next);
            }}
            className="w-full h-8 px-3 rounded-[8px] bg-white/10 hover:bg-white/20 flex items-center gap-2 cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{muted ? 'Звук выключен' : 'Звук включён'}</span>
          </button>
        </div>
      )}

      {/* ЦЕНТРАЛЬНАЯ ЗОНА БОЯ (кликается для атаки драконом!) */}
      <div
        onClick={() => applyDamage(tapDamage, true, '#FB923C')}
        className="relative z-10 flex-1 flex items-center justify-between px-4 sm:px-14 cursor-crosshair min-h-[250px]"
      >
        {/* Левая сторона: летающий дракон Вермилион + активные герои */}
        <div className="flex flex-col items-start justify-between h-full py-2 gap-3">
          <div className="animate-[bounce_2.6s_ease-in-out_infinite]">
            <FantasyAvatar id="dragon" className="w-24 sm:w-32 h-auto drop-shadow-xl" />
          </div>

          <div className="flex items-end gap-2">
            {activeHeroDefs.map((h) => (
              <div key={h.id} className="flex flex-col items-center">
                <FantasyAvatar id={h.avatarId} className="w-20 sm:w-28 h-auto drop-shadow-xl" />
              </div>
            ))}
          </div>
        </div>

        {/* Анимированные снаряды */}
        {fireballs.map((fb) => (
          <div
            key={fb.id}
            className="absolute left-[42%] top-[44%] w-7 h-7 rounded-full pointer-events-none animate-ping"
            style={{ backgroundColor: fb.color, boxShadow: `0 0 18px ${fb.color}` }}
          />
        ))}

        {/* Правая/Центральная цель: Враг / Надгробие */}
        <div className="relative flex flex-col items-center justify-center mr-6 sm:mr-24">
          {gravestone ? (
            <div className="animate-pulse">
              <GravestoneSprite className="w-28 sm:w-36 h-auto" />
            </div>
          ) : (
            <div className="relative flex flex-col items-center">
              <FantasyEnemySprite
                type={wave.enemyType}
                hitFlash={hitFlash}
                className={`${
                  wave.kind === 'boss' ? 'w-44 sm:w-56' : 'w-36 sm:w-44'
                } h-auto transition-transform duration-100 ${hitFlash ? 'scale-95' : 'scale-100'}`}
              />

              {showTutorialHint && (
                <div className="mt-1 flex flex-col items-center pointer-events-none">
                  <div className="text-[24px] animate-bounce -mt-12 mb-5">👆</div>
                  <div className="px-4 py-1.5 rounded-[8px] bg-[#6B371B]/95 border border-[#D99B52] text-white text-[12px] font-bold shadow-lg whitespace-nowrap">
                    {wave.kind === 'boss' ? 'Убейте босса.' : 'Нажмите на врага для атаки.'}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Всплывающие цифры урона и золота */}
          {floats.map((f) => (
            <div
              key={f.id}
              className={`absolute font-mono-num font-extrabold pointer-events-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)] animate-bounce ${
                f.crit ? 'text-[17px] text-[#FACC15]' : 'text-[15px] text-white'
              }`}
              style={{ left: `${f.x}%`, top: `${f.y}%` }}
            >
              {f.text}
            </div>
          ))}
        </div>
      </div>

      {/* НИЖНЯЯ RPG ПАНЕЛЬ ПРОКАЧКИ ГЕРОЕВ И УМЕНИЙ */}
      <div className="relative z-20 bg-[#1B1410]/92 border-t border-[#7A5438] px-2.5 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Карточка дракона (урон клика) */}
          <button
            type="button"
            disabled={gold < dragonUpgradeCost}
            onClick={() => {
              if (gold < dragonUpgradeCost) return;
              soundFx.click();
              setGold((g) => g - dragonUpgradeCost);
              setDragonLvl((l) => l + 1);
              setQuestCounters((p) => ({ ...p, upgrade_hero: p.upgrade_hero + 1 }));
            }}
            className="h-12 px-3 rounded-[10px] bg-[#2D2018] hover:bg-[#3A291F] disabled:opacity-55 border border-[#C27A3E] flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="text-[11px]">
              <div className="font-bold text-[#FDBA74]">
                {config.companion.name} ур.{dragonLvl}
              </div>
              <div className="font-mono-num text-[10.5px] text-[#CBD5E1]">
                Клик: {tapDamage} · <span className="text-[#FACC15]">{dragonUpgradeCost} 🪙</span>
              </div>
            </div>
          </button>

          {/* Карточки героев + Супер-удар */}
          {config.heroes.map((h) => {
            const isUnlocked = unlockedHeroes.includes(h.id);
            const lvl = heroLevels[h.id] ?? 0;
            const cost = Math.round(h.upgradeCost * Math.pow(1.4, Math.max(0, lvl)));
            const cd = skillCd[h.id] ?? 0;
            const dps = isUnlocked && lvl > 0 ? Math.round(h.baseDps * Math.pow(1.28, lvl - 1)) : 0;

            return (
              <div
                key={h.id}
                className="flex items-center gap-1 rounded-[10px] bg-[#222B24] border border-[#3C5442] p-1"
              >
                <button
                  type="button"
                  disabled={gold < cost}
                  onClick={() => {
                    if (gold < cost) return;
                    soundFx.click();
                    setGold((g) => g - cost);
                    if (!isUnlocked) {
                      setUnlockedHeroes((prev) => [...prev, h.id]);
                    }
                    setHeroLevels((prev) => ({ ...prev, [h.id]: (prev[h.id] ?? 0) + 1 }));
                    setQuestCounters((p) => ({ ...p, upgrade_hero: p.upgrade_hero + 1 }));
                  }}
                  className="h-10 px-2.5 rounded-[7px] hover:bg-white/10 disabled:opacity-55 text-left cursor-pointer"
                >
                  <div className="text-[11px] font-bold text-[#86EFAC]">
                    {h.name} {isUnlocked ? `ур.${lvl}` : '(Открыть)'}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#CBD5E1]">
                    {dps} DPS · <span className="text-[#FACC15]">{cost} 🪙</span>
                  </div>
                </button>

                {isUnlocked && (
                  <button
                    type="button"
                    disabled={cd > 0}
                    onClick={() => {
                      if (cd > 0) return;
                      soundFx.shoot();
                      setSkillCd((p) => ({ ...p, [h.id]: h.skillCooldownSec }));
                      applyDamage(
                        Math.round(h.skillDamage * Math.pow(1.25, Math.max(0, lvl - 1))),
                        false,
                        '#EF4444'
                      );
                    }}
                    title={h.skillName}
                    className="h-10 px-2.5 rounded-[7px] bg-[#21A038] hover:bg-[#1B872E] disabled:bg-[#374151] text-white text-[10.5px] font-bold cursor-pointer"
                  >
                    {cd > 0 ? `${cd}с` : h.skillName.split(' ')[0]}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="font-mono-num text-[11.5px] text-[#94A3B8] ml-auto">
          Авто-DPS: <strong className="text-[#4ADE80]">{totalAutoDps}</strong>/сек
        </div>
      </div>
    </div>
  );
};
