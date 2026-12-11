import React, { useEffect, useState } from 'react';
import { RotateCcw, Plus, Shuffle, Zap } from 'lucide-react';
import type { CatalogGame, HeroSkin } from '../types/game';
import { soundFx } from '../utils/soundFx';
import { PhaserObbyCanvas } from './PhaserObbyCanvas';
import { PhaserRunnerCanvas } from './PhaserRunnerCanvas';
import { PhaserConstructCanvas } from './PhaserConstructCanvas';
import ArcadeEngineCanvas from './ArcadeEngineCanvas';

interface PlayableGameStageProps {
  game: CatalogGame;
  activeSkin: HeroSkin;
  compact?: boolean;
  fullscreen?: boolean;
  onWin?: () => void;
}

export const PlayableGameStage: React.FC<PlayableGameStageProps> = ({
  game,
  activeSkin,
  compact = false,
  fullscreen = false,
  onWin,
}) => {
  const { manifest } = game;
  const obbyData = manifest.obby;

  // QUEST STATE
  const questData = manifest.quest;
  const [currentNodeId, setCurrentNodeId] = useState<string>(
    questData?.start ?? 'start'
  );
  const [inventory, setInventory] = useState<string[]>([]);
  const [questSteps, setQuestSteps] = useState(1);

  // MERGE STATE (12 slots 4x3)
  const mergeData = manifest.merge;
  const [board, setBoard] = useState<Array<number | null>>([
    1, 1, 2, null, 1, null, 2, null, 1, null, null, null,
  ]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [mergeWon, setMergeWon] = useState(false);
  const [mergeScore, setMergeScore] = useState(0);
  const [mergeEnergy, setMergeEnergy] = useState(8);

  // CLICKER STATE
  const clickerData = manifest.clicker;
  const [clickScore, setClickScore] = useState(0);
  const [perClick, setPerClick] = useState(clickerData?.basePerClick ?? 2);
  const [perSec, setPerSec] = useState(0);
  const [upgradeLevels, setUpgradeLevels] = useState<Record<string, number>>({});
  const [comboMeter, setComboMeter] = useState(0);
  const [bonusVisible, setBonusVisible] = useState(false);
  const [clickPopups, setClickPopups] = useState<
    Array<{ id: number; text: string; x: number; y: number }>
  >([]);
  const [clickWon, setClickWon] = useState(false);

  // RUNNER STATE
  const runnerData = manifest.runner;

  // MATCH STATE
  const matchData = manifest.match;
  const [matchCards, setMatchCards] = useState<
    Array<{ idx: number; code: string; label: string; tone: string; matched: boolean }>
  >([]);
  const [openIndices, setOpenIndices] = useState<number[]>([]);
  const [matchMoves, setMatchMoves] = useState(0);
  const [matchStreak, setMatchStreak] = useState(0);
  const [matchWon, setMatchWon] = useState(false);

  // DRESSUP STATE
  const dressupData = manifest.dressup;
  const [selectedOutfit, setSelectedOutfit] = useState<Record<string, string>>({});
  const [dressupWon, setDressupWon] = useState(false);

  // BUILDER STATE
  const builderData = manifest.builder;
  const [resources, setResources] = useState(builderData?.startResources ?? 30);
  const [plots, setPlots] = useState<Array<string | null>>(Array(9).fill(null));
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(
    builderData?.buildings[0]?.id ?? 'gen'
  );
  const [builderWon, setBuilderWon] = useState(false);

  // CLINIC (DOCTOR) STATE
  const clinicData = manifest.clinic;
  const [patientIdx, setPatientIdx] = useState(0);
  const [clinicFeedback, setClinicFeedback] = useState<string | null>(null);
  const [clinicScore, setClinicScore] = useState(0);
  const [clinicStreak, setClinicStreak] = useState(0);
  const [patientHealth, setPatientHealth] = useState(40);
  const [clinicWon, setClinicWon] = useState(false);

  // Reset on game change
  useEffect(() => {
    setCurrentNodeId(questData?.start ?? 'start');
    setInventory([]);
    setQuestSteps(1);

    setBoard([1, 1, 2, null, 1, null, 2, null, 1, null, null, null]);
    setSelectedSlot(null);
    setMergeWon(false);
    setMergeScore(0);
    setMergeEnergy(8);

    setClickScore(0);
    setPerClick(clickerData?.basePerClick ?? 2);
    setPerSec(0);
    setUpgradeLevels({});
    setComboMeter(0);
    setBonusVisible(false);
    setClickPopups([]);
    setClickWon(false);

    if (matchData) {
      const pairs = matchData.symbols.slice(0, matchData.targetPairs);
      const deck = [...pairs, ...pairs].map((sym, i) => ({
        idx: i,
        ...sym,
        matched: false,
      }));
      for (let i = deck.length - 1; i > 0; i -= 1) {
        const j = (i * 5 + 3) % (i + 1);
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      setMatchCards(deck);
      setOpenIndices([]);
      setMatchMoves(0);
      setMatchStreak(0);
      setMatchWon(false);
    }

    if (dressupData) {
      const init: Record<string, string> = {};
      dressupData.slots.forEach((s) => {
        init[s.slot] = s.options[0]?.id ?? '';
      });
      setSelectedOutfit(init);
      setDressupWon(false);
    }

    if (builderData) {
      setResources(builderData.startResources);
      setPlots(Array(9).fill(null));
      setSelectedBuildingId(builderData.buildings[0]?.id ?? 'gen');
      setBuilderWon(false);
    }

    setPatientIdx(0);
    setClinicFeedback(null);
    setClinicScore(0);
    setClinicStreak(0);
    setPatientHealth(40);
    setClinicWon(false);
  }, [game.id, questData?.start, clickerData?.basePerClick, matchData, dressupData, builderData, clinicData]);

  // Clicker passive income, combo decay & golden spark
  useEffect(() => {
    if (manifest.template !== 'clicker' || !clickerData || clickWon) {
      return;
    }
    const timer = setInterval(() => {
      if (perSec > 0) {
        setClickScore((prev) => {
          const next = prev + perSec;
          if (next >= clickerData.targetScore) {
            setClickWon(true);
            soundFx.win();
            onWin?.();
          }
          return next;
        });
      }
      setComboMeter((c) => Math.max(0, c - 14));
      if (Math.random() < 0.22) {
        setBonusVisible(true);
      }
    }, 800);
    return () => clearInterval(timer);
  }, [manifest.template, clickerData, perSec, clickWon, onWin]);

  // Merge energy regeneration
  useEffect(() => {
    if (manifest.template !== 'merge' || mergeWon) return;
    const timer = setInterval(() => {
      setMergeEnergy((e) => Math.min(10, e + 1));
    }, 2400);
    return () => clearInterval(timer);
  }, [manifest.template, mergeWon]);

  // Builder income tick
  useEffect(() => {
    if (manifest.template !== 'builder' || !builderData || builderWon) return;
    const totalIncome = plots.reduce((acc, bId) => {
      const b = builderData.buildings.find((x) => x.id === bId);
      return acc + (b?.income ?? 0);
    }, 0);
    if (totalIncome <= 0) return;
    const timer = setInterval(() => {
      setResources((r) => r + totalIncome);
    }, 1500);
    return () => clearInterval(timer);
  }, [manifest.template, builderData, plots, builderWon]);

  // ---------------- ARCADE PRO (Sprites, Multi-level, Combat, Scripts) ----------------
  if (manifest.template === 'arcade' && manifest.arcade) {
    return (
      <ArcadeEngineCanvas
        world={manifest.arcade}
        compact={compact}
        fullscreen={fullscreen}
        onScore={(_, won) => {
          if (won) onWin?.();
        }}
      />
    );
  }

  // ---------------- CONSTRUCT 2D (Phaser 3 Textured Scene) ----------------
  if (manifest.template === 'construct' && manifest.construct) {
    return (
      <PhaserConstructCanvas
        world={manifest.construct}
        activeSkin={activeSkin}
        gameKey={`${game.id}-${game.version}`}
        onWin={onWin}
      />
    );
  }

  // ---------------- CLINIC / DOCTOR SIMULATOR ----------------
  if (manifest.template === 'clinic' && clinicData) {
    const patient = clinicData.patients[patientIdx] ?? clinicData.patients[0];

    const handleApplyTool = (tool: { id: string; name: string; code: string }) => {
      if (clinicWon) return;
      if (tool.id === patient.toolId) {
        soundFx.pickup();
        const nextStreak = clinicStreak + 1;
        setClinicStreak(nextStreak);
        setClinicScore((s) => s + 100 * nextStreak);
        setPatientHealth(100);
        if (patientIdx + 1 >= clinicData.patients.length) {
          setClinicFeedback(`Помощь оказана (${patient.remedy}). Все пациенты здоровы!`);
          setClinicWon(true);
          soundFx.win();
          onWin?.();
        } else {
          setClinicFeedback(`Отлично! ${patient.remedy}. Следующий пациент входит в кабинет.`);
          setTimeout(() => {
            setPatientIdx((i) => i + 1);
            setPatientHealth(40);
            setClinicFeedback(null);
          }, 700);
        }
      } else {
        soundFx.hit();
        setClinicStreak(0);
        setPatientHealth((h) => Math.max(20, h - 10));
        setClinicFeedback(`Не тот инструмент: попробуй ${patient.toolLabel}.`);
      }
    };

    return (
      <div className="relative w-full h-full min-h-[420px] flex flex-col justify-between p-5 rounded-[8px] bg-[#141413] border border-[#2C2C29] text-[#F4F4F2] select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2A27] pb-3 text-[12px]">
          <span className="font-semibold text-[#F4F4F2]">{clinicData.clinicName}</span>
          <div className="flex items-center gap-4 font-mono-num">
            <span className="text-[#9E9E98]">
              Серия: <strong className="text-[#4ADE80]">x{Math.max(1, clinicStreak)}</strong>
            </span>
            <span className="text-[#9E9E98]">
              Рейтинг: <strong className="text-white">{clinicScore}</strong>
            </span>
            <span className="text-[#78B98D]">
              Пациент {patientIdx + 1} / {clinicData.patients.length}
            </span>
          </div>
        </div>

        {/* Кабинет осмотра */}
        <div className="my-auto py-4">
          <div className="bg-[#1C1C1A] border border-[#343430] rounded-[8px] p-5 max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-4 bg-[#141413] border border-[#2C2C29] rounded-[6px] p-4 flex flex-col items-center gap-2">
              <div className="w-20 h-20 rounded-[8px] bg-[#243B2E] border border-[#3B644C] flex items-center justify-center relative">
                <div className="w-10 h-10 rounded-[6px] bg-[#F4F4F2] flex items-center justify-center text-[#141413] font-mono-num font-bold text-[15px]">
                  {patientHealth >= 100 ? 'OK' : ':('}
                </div>
                <span
                  className={`absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full border-2 border-[#141413] ${
                    patientHealth >= 100 ? 'bg-[#1E823A]' : 'bg-[#EF4444]'
                  }`}
                />
              </div>
              <div className="w-full space-y-1">
                <div className="flex justify-between font-mono-num text-[10px] text-[#9E9E98]">
                  <span>Самочувствие</span>
                  <span>{patientHealth}%</span>
                </div>
                <div className="w-full h-2 rounded-[4px] bg-[#262623] overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      patientHealth >= 90 ? 'bg-[#1E823A]' : 'bg-[#F59E0B]'
                    }`}
                    style={{ width: `${patientHealth}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="sm:col-span-8 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[16px] font-semibold text-[#F4F4F2]">
                    {patient.name}
                  </div>
                  <div className="text-[11px] font-mono-num text-[#8E8E87]">
                    Дежурный врач: {activeSkin.name}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-[4px] bg-[#262623] border border-[#383834] font-mono-num text-[10.5px] text-[#78B98D]">
                  ОСМОТР
                </span>
              </div>

              <div className="p-3 rounded-[6px] bg-[#141413] border border-[#2C2C29] text-[13.5px] text-[#E4E4DF]">
                Симптом: {patient.symptom}
              </div>

              {clinicFeedback && (
                <div
                  className={`px-3 py-2 rounded-[6px] border text-[12.5px] font-medium ${
                    patientHealth >= 90
                      ? 'bg-[#1E3526] border-[#2E5E3E] text-[#9BE2B0]'
                      : 'bg-[#2D1D1D] border-[#5E2E2E] text-[#F5B0B0]'
                  }`}
                >
                  {clinicFeedback}
                </div>
              )}
            </div>
          </div>
        </div>

        {clinicWon ? (
          <div className="rounded-[6px] bg-[#243B2E] border border-[#3B644C] px-4 py-3 flex items-center justify-between text-[13px]">
            <span>Смена завершена. Рейтинг: {clinicScore}. Начислено +25 монет.</span>
            <button
              type="button"
              onClick={() => {
                setPatientIdx(0);
                setClinicFeedback(null);
                setClinicScore(0);
                setClinicStreak(0);
                setPatientHealth(40);
                setClinicWon(false);
              }}
              className="px-3 py-1.5 rounded-[6px] bg-[var(--accent)] text-white text-[12px] font-medium cursor-pointer"
            >
              Новый приём
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-[11.5px] text-[#9E9E98]">
              Выберите медицинский инструмент для лечения:
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {clinicData.tools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => handleApplyTool(tool)}
                  className="p-3 rounded-[6px] bg-[#1C1C1A] border border-[#383834] hover:border-[#4ADE80] hover:bg-[#242421] text-left cursor-pointer transition-colors"
                >
                  <div className="font-mono-num text-[11px] text-[#78B98D]">
                    [{tool.code}]
                  </div>
                  <div className="text-[13px] font-medium truncate mt-0.5">
                    {tool.name}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------------- OBBY (Phaser 3 Arcade Physics) ----------------
  if (manifest.template === 'obby' && obbyData) {
    return (
      <PhaserObbyCanvas
        obby={obbyData}
        activeSkin={activeSkin}
        gameKey={`${game.id}-${game.version}`}
        onWin={onWin}
      />
    );
  }

  // ---------------- CLICKER (Combo Fever + Scaling Upgrades + Golden Sparks) ----------------
  if (manifest.template === 'clicker' && clickerData) {
    const progress = Math.min(
      100,
      Math.round((clickScore / clickerData.targetScore) * 100)
    );
    const comboMult = comboMeter >= 75 ? 3 : comboMeter >= 35 ? 2 : 1;

    const handleTap = () => {
      if (clickWon) return;
      soundFx.click();
      const gain = perClick * comboMult;
      setComboMeter((c) => Math.min(100, c + 12));
      const popId = Date.now() + Math.random();
      const px = (Math.random() - 0.5) * 90;
      const py = -20 - Math.random() * 25;
      setClickPopups((p) => [...p.slice(-5), { id: popId, text: `+${gain}`, x: px, y: py }]);
      setTimeout(() => {
        setClickPopups((p) => p.filter((x) => x.id !== popId));
      }, 650);

      setClickScore((prev) => {
        const next = prev + gain;
        if (next >= clickerData.targetScore) {
          setClickWon(true);
          soundFx.win();
          onWin?.();
        }
        return next;
      });
    };

    const handleBonusSpark = () => {
      if (clickWon || !bonusVisible) return;
      soundFx.pickup();
      setBonusVisible(false);
      const bonus = Math.max(10, perClick * 8);
      setClickScore((prev) => {
        const next = prev + bonus;
        if (next >= clickerData.targetScore) {
          setClickWon(true);
          soundFx.win();
          onWin?.();
        }
        return next;
      });
    };

    const getUpgradeCost = (up: (typeof clickerData.upgrades)[number]) => {
      const lvl = upgradeLevels[up.id] ?? 0;
      return Math.round(up.cost * Math.pow(1.35, lvl));
    };

    const buyUpgrade = (up: (typeof clickerData.upgrades)[number]) => {
      const cost = getUpgradeCost(up);
      if (clickScore < cost || clickWon) return;
      soundFx.pickup();
      setClickScore((s) => s - cost);
      setPerClick((c) => c + up.perClick);
      setPerSec((s) => s + up.perSec);
      setUpgradeLevels((prev) => ({ ...prev, [up.id]: (prev[up.id] ?? 0) + 1 }));
    };

    return (
      <div className="relative w-full h-full min-h-[420px] flex flex-col justify-between p-5 rounded-[8px] bg-[#141413] border border-[#2C2C29] text-[#F4F4F2] select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2A27] pb-3 text-[12px]">
          <span className="font-mono-num text-[#D4D4CE]">
            {clickerData.resourceName}:{' '}
            <b className="text-white text-[14px]">{clickScore}</b> / {clickerData.targetScore}
          </span>
          <div className="flex items-center gap-3 font-mono-num">
            <span className="px-2 py-0.5 rounded-[4px] bg-[#242422] border border-[#383834] text-[#FACC15]">
              Комбо: x{comboMult}
            </span>
            <span className="text-[#78B98D]">
              +{perClick * comboMult}/клик · +{perSec}/сек
            </span>
          </div>
        </div>

        {/* Прогресс-бар цели + комбо-индикатор */}
        <div className="grid grid-cols-12 gap-2 mt-3 items-center">
          <div className="col-span-9 h-2.5 rounded-[4px] bg-[#262623] overflow-hidden border border-[#32322E]">
            <div
              className="h-full bg-[#1E823A] transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="col-span-3 h-2.5 rounded-[4px] bg-[#262623] overflow-hidden border border-[#32322E]">
            <div
              className="h-full bg-[#F59E0B] transition-all"
              style={{ width: `${comboMeter}%` }}
            />
          </div>
        </div>

        {/* Главная зона клика */}
        <div className="my-auto flex flex-col items-center justify-center gap-3 py-4 relative">
          {bonusVisible && !clickWon && (
            <button
              type="button"
              onClick={handleBonusSpark}
              className="px-3 py-1 rounded-[6px] bg-[#F59E0B] text-[#141413] font-mono-num text-[12px] font-bold flex items-center gap-1 cursor-pointer animate-bounce"
            >
              <Zap className="w-3.5 h-3.5" />
              Бонус +{Math.max(10, perClick * 8)}
            </button>
          )}

          <div className="relative">
            {clickPopups.map((pop) => (
              <span
                key={pop.id}
                className="pointer-events-none absolute left-1/2 top-0 font-mono-num text-[14px] font-bold text-[#4ADE80]"
                style={{ transform: `translate(${pop.x}px, ${pop.y}px)` }}
              >
                {pop.text}
              </span>
            ))}
            <button
              type="button"
              onClick={handleTap}
              className="w-36 h-36 rounded-[10px] bg-[#1E823A] hover:bg-[#197132] active:scale-95 border border-[#4ADE80]/40 flex flex-col items-center justify-center gap-1 cursor-pointer transition-transform"
            >
              <span className="font-mono-num text-[26px] font-bold">
                {clickerData.resourceCode}
              </span>
              <span className="font-mono-num text-[13px] text-[#D5E9DA]">
                +{perClick * comboMult}
              </span>
            </button>
          </div>
          <span className="text-[12px] text-[#8E8E87]">
            Кликайте быстрее для комбо x3 и покупайте повторяемые улучшения
          </span>
        </div>

        {clickWon ? (
          <div className="rounded-[6px] bg-[#243B2E] border border-[#3B644C] px-4 py-3 flex items-center justify-between text-[13px]">
            <span>Цель {clickerData.targetScore} достигнута! Начислено +25 монет.</span>
            <button
              type="button"
              onClick={() => {
                setClickScore(0);
                setPerClick(clickerData.basePerClick);
                setPerSec(0);
                setUpgradeLevels({});
                setComboMeter(0);
                setClickWon(false);
              }}
              className="px-3 py-1.5 rounded-[6px] bg-[var(--accent)] text-white text-[12px] font-medium cursor-pointer"
            >
              Сброс
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {clickerData.upgrades.map((up) => {
              const cost = getUpgradeCost(up);
              const lvl = upgradeLevels[up.id] ?? 0;
              const canBuy = clickScore >= cost;
              return (
                <button
                  key={up.id}
                  type="button"
                  disabled={!canBuy}
                  onClick={() => buyUpgrade(up)}
                  className={`p-2.5 rounded-[6px] border text-left transition-colors ${
                    canBuy
                      ? 'bg-[#1C1C1A] border-[#3D3D38] hover:border-[#4ADE80] cursor-pointer'
                      : 'bg-[#161614] border-[#262623] opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[12.5px] font-medium truncate">{up.name}</span>
                    <span className="font-mono-num text-[10px] text-[#9E9E98]">
                      Ур.{lvl}
                    </span>
                  </div>
                  <div className="font-mono-num text-[11px] text-[#78B98D] mt-1">
                    {cost} · {up.perClick > 0 ? `+${up.perClick}/кл` : `+${up.perSec}/с`}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ---------------- RUNNER (Phaser 3 Arcade Physics) ----------------
  if (manifest.template === 'runner' && runnerData) {
    return (
      <PhaserRunnerCanvas
        runner={runnerData}
        activeSkin={activeSkin}
        gameKey={`${game.id}-${game.version}`}
        onWin={onWin}
      />
    );
  }

  // ---------------- MATCH (ПОИСК ПАР + СЧЁТЧИК ХОДОВ И КОМБО) ----------------
  if (manifest.template === 'match' && matchData) {
    const matchedCount = matchCards.filter((c) => c.matched).length / 2;

    const handleCardClick = (pos: number) => {
      if (matchWon || matchCards[pos]?.matched || openIndices.includes(pos)) {
        return;
      }
      if (openIndices.length === 2) return;
      soundFx.click();
      const nextOpen = [...openIndices, pos];
      setOpenIndices(nextOpen);

      if (nextOpen.length === 2) {
        setMatchMoves((m) => m + 1);
        const [a, b] = nextOpen;
        if (matchCards[a].code === matchCards[b].code) {
          soundFx.pickup();
          setMatchStreak((s) => s + 1);
          setTimeout(() => {
            setMatchCards((prev) => {
              const updated = prev.map((c, idx) =>
                idx === a || idx === b ? { ...c, matched: true } : c
              );
              const done = updated.every((c) => c.matched);
              if (done) {
                setMatchWon(true);
                soundFx.win();
                onWin?.();
              }
              return updated;
            });
            setOpenIndices([]);
          }, 240);
        } else {
          setMatchStreak(0);
          setTimeout(() => setOpenIndices([]), 520);
        }
      }
    };

    const stars = matchMoves <= matchData.targetPairs + 3 ? '★★★' : matchMoves <= matchData.targetPairs + 7 ? '★★☆' : '★☆☆';

    return (
      <div className="relative w-full h-full min-h-[420px] flex flex-col justify-between p-5 rounded-[8px] bg-[#141413] border border-[#2C2C29] text-[#F4F4F2] select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2A27] pb-3 text-[12px]">
          <span className="font-mono-num text-[#D4D4CE]">
            Пары: <strong className="text-white">{matchedCount}</strong> / {matchData.targetPairs}
          </span>
          <div className="flex items-center gap-4 font-mono-num">
            <span className="text-[#9E9E98]">
              Ходы: <strong className="text-white">{matchMoves}</strong>
            </span>
            <span className="text-[#78B98D]">
              Серия: x{Math.max(1, matchStreak)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 my-auto py-4 max-w-xl mx-auto w-full">
          {matchCards.map((card, pos) => {
            const revealed = card.matched || openIndices.includes(pos);
            return (
              <button
                key={card.idx}
                type="button"
                onClick={() => handleCardClick(pos)}
                className={`h-20 rounded-[6px] border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                  card.matched
                    ? 'bg-[#203528] border-[#3B644C] text-[#CBE7D4]'
                    : revealed
                    ? 'bg-[#262623] border-[#4ADE80] text-[#F9F8F6]'
                    : 'bg-[#1C1C1A] border-[#343430] hover:border-[#55554F] text-[#66665E]'
                }`}
              >
                {revealed ? (
                  <>
                    <span
                      className="px-2 py-0.5 rounded-[4px] font-mono-num text-[14px] font-semibold text-white"
                      style={{ backgroundColor: card.tone || '#1E823A' }}
                    >
                      {card.code}
                    </span>
                    <span className="text-[11px] opacity-85 mt-1">{card.label}</span>
                  </>
                ) : (
                  <span className="font-mono-num text-[14px]">?</span>
                )}
              </button>
            );
          })}
        </div>

        {matchWon && (
          <div className="rounded-[6px] bg-[#243B2E] border border-[#3B644C] px-4 py-3 flex items-center justify-between text-[13px]">
            <span>
              Все пары найдены за {matchMoves} ходов ({stars}). +25 монет.
            </span>
            <button
              type="button"
              onClick={() => {
                setMatchCards((prev) => prev.map((c) => ({ ...c, matched: false })));
                setOpenIndices([]);
                setMatchMoves(0);
                setMatchStreak(0);
                setMatchWon(false);
              }}
              className="px-3 py-1.5 rounded-[6px] bg-[var(--accent)] text-white text-[12px] font-medium cursor-pointer"
            >
              Заново
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- DRESSUP (СТИЛИЗАЦИЯ С SVG-СБОРКОЙ) ----------------
  if (manifest.template === 'dressup' && dressupData) {
    const getSelectedOption = (slotName: string) => {
      const slot = dressupData.slots.find((s) => s.slot === slotName);
      return (
        slot?.options.find((o) => o.id === selectedOutfit[slotName]) ??
        slot?.options[0]
      );
    };

    const headOpt = getSelectedOption(dressupData.slots[0]?.slot);
    const bodyOpt = getSelectedOption(dressupData.slots[1]?.slot);
    const packOpt = getSelectedOption(dressupData.slots[2]?.slot);

    const handleRandomize = () => {
      soundFx.click();
      const next: Record<string, string> = {};
      for (const s of dressupData.slots) {
        const pick = s.options[Math.floor(Math.random() * s.options.length)];
        if (pick) next[s.slot] = pick.id;
      }
      setSelectedOutfit(next);
      setDressupWon(false);
    };

    return (
      <div className="relative w-full h-full min-h-[420px] flex flex-col justify-between p-5 rounded-[8px] bg-[#141413] border border-[#2C2C29] text-[#F4F4F2]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2A27] pb-3 text-[12px]">
          <span className="font-semibold text-[#F4F4F2]">
            {dressupData.characterName}
          </span>
          <div className="flex items-center gap-3">
            <span className="text-[#78B98D]">{dressupData.goalHint}</span>
            <button
              type="button"
              onClick={handleRandomize}
              className="px-2.5 py-1 rounded-[4px] bg-[#1C1C1A] border border-[#383834] hover:border-[#4ADE80] text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Shuffle className="w-3 h-3" />
              Случайный набор
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 my-auto py-4 items-center">
          {/* SVG стенд сборки */}
          <div className="md:col-span-5 bg-[#1C1C1A] border border-[#2E2E2A] rounded-[8px] p-5 flex flex-col items-center justify-center gap-3">
            <svg width="168" height="168" viewBox="0 0 168 168" className="overflow-visible">
              <rect x="24" y="144" width="120" height="8" rx="4" fill="#2A2A27" />
              {packOpt && (
                <rect
                  x="112"
                  y="72"
                  width="18"
                  height="48"
                  rx="4"
                  fill={packOpt.tone}
                  stroke="#F4F4F2"
                  strokeOpacity="0.25"
                />
              )}
              <rect
                x="52"
                y="64"
                width="64"
                height="68"
                rx="8"
                fill={bodyOpt?.tone ?? '#2E4335'}
                stroke="#F4F4F2"
                strokeOpacity="0.35"
              />
              <rect
                x="62"
                y="24"
                width="44"
                height="36"
                rx="8"
                fill={headOpt?.tone ?? '#2B3945'}
                stroke="#F4F4F2"
                strokeOpacity="0.35"
              />
              <rect x="72" y="36" width="24" height="8" rx="2" fill="#F4F4F2" fillOpacity="0.85" />
              <text
                x="84"
                y="102"
                textAnchor="middle"
                fill="#F4F4F2"
                fontSize="12"
                fontFamily="monospace"
                fontWeight="bold"
              >
                {activeSkin.code}
              </text>
            </svg>
            <div className="text-[12px] text-[#B8B8B0] text-center font-mono-num">
              {[headOpt?.name, bodyOpt?.name, packOpt?.name].filter(Boolean).join(' · ')}
            </div>
          </div>

          <div className="md:col-span-7 space-y-3">
            {dressupData.slots.map((slot) => (
              <div key={slot.slot} className="space-y-1.5">
                <div className="text-[11.5px] text-[#9E9E98] font-medium">
                  {slot.label}
                </div>
                <div className="flex flex-wrap gap-2">
                  {slot.options.map((opt) => {
                    const active = selectedOutfit[slot.slot] === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundFx.click();
                          setSelectedOutfit((prev) => ({
                            ...prev,
                            [slot.slot]: opt.id,
                          }));
                        }}
                        className={`px-3 py-1.5 rounded-[6px] text-[12px] border flex items-center gap-2 cursor-pointer ${
                          active
                            ? 'bg-[#1E823A] text-white border-[#4ADE80]'
                            : 'bg-[#1C1C1A] text-[#D4D4CE] border-[#383834] hover:border-[#5C5C56]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-[2px] border border-white/25"
                          style={{ backgroundColor: opt.tone }}
                        />
                        {opt.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {dressupWon ? (
          <div className="rounded-[6px] bg-[#243B2E] border border-[#3B644C] px-4 py-3 flex items-center justify-between text-[13px]">
            <span>Комплект собран и утверждён! Начислено +25 монет.</span>
            <button
              type="button"
              onClick={() => setDressupWon(false)}
              className="px-3 py-1.5 rounded-[6px] bg-[var(--accent)] text-white text-[12px] font-medium cursor-pointer"
            >
              Изменить
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundFx.win();
              setDressupWon(true);
              onWin?.();
            }}
            className="w-full h-10 rounded-[6px] bg-[#1E823A] hover:bg-[#166B2F] text-white text-[13px] font-semibold cursor-pointer"
          >
            Подтвердить комплект
          </button>
        )}
      </div>
    );
  }

  // ---------------- BUILDER (СТРОЙКА 3x3 + РУЧНАЯ ДОБЫЧА + СНОС) ----------------
  if (manifest.template === 'builder' && builderData) {
    const selectedB =
      builderData.buildings.find((b) => b.id === selectedBuildingId) ??
      builderData.buildings[0];
    const totalIncome = plots.reduce((acc, bId) => {
      const b = builderData.buildings.find((x) => x.id === bId);
      return acc + (b?.income ?? 0);
    }, 0);

    const handlePlotClick = (idx: number) => {
      if (builderWon) return;
      if (plots[idx] !== null) {
        // Демонтаж освобождает клетку и возвращает часть стоимости
        const existing = builderData.buildings.find((b) => b.id === plots[idx]);
        if (existing) {
          soundFx.click();
          setResources((r) => r + Math.floor(existing.cost * 0.5));
          setPlots((prev) => prev.map((v, i) => (i === idx ? null : v)));
        }
        return;
      }
      if (resources < selectedB.cost) {
        soundFx.hit();
        return;
      }

      soundFx.pickup();
      setResources((r) => r - selectedB.cost);
      setPlots((prev) => prev.map((val, i) => (i === idx ? selectedB.id : val)));
      if (selectedB.isGoal) {
        soundFx.win();
        setBuilderWon(true);
        onWin?.();
      }
    };

    return (
      <div className="relative w-full h-full min-h-[420px] flex flex-col justify-between p-5 rounded-[8px] bg-[#141413] border border-[#2C2C29] text-[#F4F4F2] select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2A27] pb-3 text-[12px]">
          <div className="flex items-center gap-3 font-mono-num">
            <span className="text-[#D4D4CE]">
              {builderData.resourceLabel}: <b className="text-white text-[14px]">{resources}</b>
            </span>
            <span className="text-[#78B98D]">+{totalIncome} / 1.5с</span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              setResources((r) => r + 6);
            }}
            className="px-3 py-1 rounded-[6px] bg-[#242422] hover:bg-[#32322F] border border-[#444440] text-[12px] font-medium cursor-pointer"
          >
            + Добыть ресурсы (+6)
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 my-auto py-3 max-w-[340px] mx-auto w-full">
          {plots.map((bId, idx) => {
            const b = builderData.buildings.find((x) => x.id === bId);
            return (
              <button
                key={idx}
                type="button"
                title={b ? 'Нажми для сноса (+50%)' : 'Поставить постройку'}
                onClick={() => handlePlotClick(idx)}
                className={`h-20 rounded-[6px] border flex flex-col items-center justify-center cursor-pointer transition-colors ${
                  b
                    ? b.isGoal
                      ? 'bg-[#1E823A] border-[#4ADE80] text-white'
                      : 'bg-[#1C1C1A] border-[#465349] hover:border-[#EF4444] text-[#E4E4DF]'
                    : 'bg-[#181816] border-dashed border-[#343430] hover:border-[#4ADE80] text-[#575752]'
                }`}
              >
                {b ? (
                  <>
                    <span className="font-mono-num text-[14px] font-bold">
                      {b.code}
                    </span>
                    <span className="text-[10.5px] opacity-85 mt-0.5">
                      {b.income > 0 ? `+${b.income}/т` : 'ЦЕЛЬ'}
                    </span>
                  </>
                ) : (
                  <span className="font-mono-num text-[13px]">+</span>
                )}
              </button>
            );
          })}
        </div>

        {builderWon ? (
          <div className="rounded-[6px] bg-[#243B2E] border border-[#3B644C] px-4 py-3 flex items-center justify-between text-[13px]">
            <span>Целевой комплекс построен! Начислено +25 монет.</span>
            <button
              type="button"
              onClick={() => {
                setResources(builderData.startResources);
                setPlots(Array(9).fill(null));
                setBuilderWon(false);
              }}
              className="px-3 py-1.5 rounded-[6px] bg-[var(--accent)] text-white text-[12px] font-medium cursor-pointer"
            >
              Заново
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {builderData.buildings.map((b) => {
              const active = selectedBuildingId === b.id;
              const affordable = resources >= b.cost;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBuildingId(b.id)}
                  className={`p-2.5 rounded-[6px] border text-left cursor-pointer ${
                    active
                      ? 'bg-[#203528] border-[#4ADE80]'
                      : 'bg-[#1C1C1A] border-[#383834]'
                  } ${!affordable ? 'opacity-65' : ''}`}
                >
                  <div className="text-[12.5px] font-medium truncate">{b.name}</div>
                  <div className="font-mono-num text-[11px] text-[#78B98D] mt-0.5">
                    {b.cost} · {b.isGoal ? 'Финал' : `+${b.income}/т`}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ---------------- QUEST ----------------
  if (manifest.template === 'quest' && questData) {
    const node =
      questData.nodes[currentNodeId] ?? Object.values(questData.nodes)[0];
    const handleChoice = (choice: NonNullable<typeof node.choices>[number]) => {
      soundFx.click();
      if (choice.requiresItem && !inventory.includes(choice.requiresItem)) {
        const loseNode = Object.entries(questData.nodes).find(
          ([, n]) => n.ending === 'lose'
        );
        if (loseNode) setCurrentNodeId(loseNode[0]);
        return;
      }
      if (choice.givesItem && !inventory.includes(choice.givesItem)) {
        soundFx.pickup();
        setInventory((prev) => [...prev, choice.givesItem!]);
      }
      const nextNode = questData.nodes[choice.to];
      setCurrentNodeId(choice.to);
      setQuestSteps((s) => s + 1);
      if (nextNode?.ending === 'win') {
        soundFx.win();
        onWin?.();
      }
    };

    return (
      <div className="relative w-full h-full min-h-[420px] flex flex-col justify-between p-5 rounded-[8px] bg-[#141413] border border-[#2C2C29] text-[#F4F4F2]">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2A2A27] text-[12px]">
          <div className="flex items-center gap-3 font-mono-num text-[#B7B7B0]">
            <span>Сцена: {node.scene}</span>
            <span className="text-[#78B98D]">Шаг {questSteps}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {inventory.length > 0 ? (
              inventory.map((item) => (
                <span
                  key={item}
                  className="px-2 py-0.5 rounded-[4px] bg-[#243B2E] border border-[#3B644C] text-[#CBE7D4] text-[11px] font-medium"
                >
                  {item}
                </span>
              ))
            ) : (
              <span className="text-[11px] text-[#82827B]">Инвентарь пуст</span>
            )}
          </div>
        </div>

        <div className={`my-auto ${compact ? 'py-3' : 'py-6'}`}>
          <div className="bg-[#1C1C1A] border border-[#383834] rounded-[8px] p-5 max-w-2xl mx-auto space-y-3">
            <div className="flex items-center justify-between text-[11px] font-mono-num uppercase tracking-wider text-[#78B98D]">
              <span>{node.speaker}</span>
              <div className="flex items-center gap-2">
                <span>Герой: {activeSkin.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                      const utter = new SpeechSynthesisUtterance(node.dialog);
                      utter.lang = 'ru-RU';
                      window.speechSynthesis.speak(utter);
                    }
                  }}
                  className="px-2 py-0.5 rounded-[4px] bg-[#141413] border border-[#383834] hover:border-[#4ADE80] text-[#D4D4CE] normal-case cursor-pointer"
                >
                  Озвучить
                </button>
              </div>
            </div>
            <p className="text-[15px] text-[#F4F4F2] leading-relaxed">
              {node.dialog}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 max-w-2xl mx-auto w-full">
          {node.ending ? (
            <button
              type="button"
              onClick={() => {
                setCurrentNodeId(questData.start);
                setInventory([]);
                setQuestSteps(1);
              }}
              className="w-full py-2.5 rounded-[6px] bg-[#1E823A] hover:bg-[#166B2F] text-white text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {node.ending === 'win'
                ? 'Финал пройден (+25 мон). Начать сначала'
                : 'Тупик. Вернуться к началу'}
            </button>
          ) : (
            node.choices?.map((ch) => {
              const locked =
                ch.requiresItem && !inventory.includes(ch.requiresItem);
              return (
                <button
                  key={ch.text}
                  type="button"
                  onClick={() => handleChoice(ch)}
                  className={`w-full py-2.5 px-3.5 rounded-[6px] text-[13px] font-medium flex items-center justify-between border transition-colors cursor-pointer ${
                    locked
                      ? 'bg-[#22221F] text-[#9A9A92] border-[#32322E]'
                      : 'bg-[#F9F8F6] text-[#141413] border-[#DFDFDA] hover:bg-[#ECECE8]'
                  }`}
                >
                  <span>{ch.text}</span>
                  {ch.requiresItem && (
                    <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#E2E2DC] text-[#141413]">
                      {locked ? `Нужен: ${ch.requiresItem}` : 'Доступно'}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // ---------------- MERGE (12 SLOTS + ЭНЕРГИЯ + ЦЕПОЧКА УРОВНЕЙ) ----------------
  if (manifest.template === 'merge' && mergeData) {
    const handleSlotClick = (idx: number) => {
      if (mergeWon) return;
      const val = board[idx];
      if (selectedSlot === null) {
        if (val !== null) {
          soundFx.click();
          setSelectedSlot(idx);
        }
        return;
      }
      if (selectedSlot === idx) {
        setSelectedSlot(null);
        return;
      }
      const prevVal = board[selectedSlot];
      if (
        prevVal !== null &&
        val === prevVal &&
        prevVal < mergeData.targetLevel
      ) {
        const nextLevel = prevVal + 1;
        const nextBoard = [...board];
        nextBoard[selectedSlot] = null;
        nextBoard[idx] = nextLevel;
        setBoard(nextBoard);
        setSelectedSlot(null);
        setMergeScore((s) => s + nextLevel * 25);
        soundFx.pickup();
        if (nextLevel >= mergeData.targetLevel) {
          setMergeWon(true);
          soundFx.win();
          onWin?.();
        }
      } else if (val === null && prevVal !== null) {
        const nextBoard = [...board];
        nextBoard[idx] = prevVal;
        nextBoard[selectedSlot] = null;
        setBoard(nextBoard);
        setSelectedSlot(null);
      } else {
        setSelectedSlot(val !== null ? idx : null);
      }
    };

    const spawnItem = () => {
      const emptyIdx = board.findIndex((x) => x === null);
      if (emptyIdx === -1 || mergeEnergy <= 0) return;
      soundFx.click();
      const nextBoard = [...board];
      nextBoard[emptyIdx] = 1;
      setBoard(nextBoard);
      setMergeEnergy((e) => Math.max(0, e - 1));
    };

    const targetItem = mergeData.items[mergeData.items.length - 1];

    return (
      <div className="relative w-full h-full min-h-[420px] flex flex-col justify-between p-5 rounded-[8px] bg-[#141413] border border-[#2C2C29] text-[#F4F4F2]">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2A2A27] text-[12px]">
          <div className="flex items-center gap-2 flex-wrap">
            {mergeData.items.map((it, i) => (
              <span key={it.level} className="flex items-center gap-1 text-[11px] font-mono-num">
                <span
                  className="px-1.5 py-0.5 rounded-[4px] font-semibold"
                  style={{
                    backgroundColor: it.tone,
                    color: it.level >= 4 ? '#F9F8F6' : '#141413',
                  }}
                >
                  {it.code}
                </span>
                {i < mergeData.items.length - 1 && <span className="text-[#666660]">→</span>}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-3 font-mono-num">
            <span className="text-[#78B98D]">Энергия: {mergeEnergy}/10</span>
            <span className="text-white">Очки: {mergeScore}</span>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2.5 my-auto py-4 max-w-lg mx-auto w-full">
          {board.map((lvl, idx) => {
            const item = mergeData.items.find((i) => i.level === lvl);
            const isSelected = selectedSlot === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSlotClick(idx)}
                className={`h-20 rounded-[6px] flex flex-col items-center justify-center border transition-colors cursor-pointer ${
                  item
                    ? 'bg-[#1C1C1A] border-[#44443E] hover:border-[#6A6A62]'
                    : 'bg-[#181816] border-dashed border-[#2F2F2B]'
                } ${isSelected ? 'ring-2 ring-[#4ADE80] border-[#4ADE80]' : ''}`}
              >
                {item ? (
                  <>
                    <span
                      className="px-2.5 py-0.5 rounded-[4px] font-mono-num text-[12.5px] font-semibold"
                      style={{
                        backgroundColor: item.tone,
                        color: item.level >= 4 ? '#F9F8F6' : '#141413',
                      }}
                    >
                      {item.code}
                    </span>
                    <span className="text-[11px] text-[#C8C8C0] mt-1.5">
                      {item.name}
                    </span>
                  </>
                ) : (
                  <span className="font-mono-num text-[#4A4A44] text-[12px]">
                    —
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {mergeWon ? (
          <div className="rounded-[6px] bg-[#243B2E] border border-[#3B644C] px-4 py-3 flex items-center justify-between text-[13px]">
            <span>
              Синтез завершён ({targetItem.name}). Очки: {mergeScore}. +25 монет.
            </span>
            <button
              type="button"
              onClick={() => {
                setBoard([1, 1, 2, null, 1, null, 2, null, 1, null, null, null]);
                setMergeScore(0);
                setMergeEnergy(8);
                setMergeWon(false);
              }}
              className="px-3 py-1.5 rounded-[6px] bg-[var(--accent)] text-white text-[12px] font-medium cursor-pointer"
            >
              Сброс
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={spawnItem}
              disabled={!board.includes(null) || mergeEnergy <= 0}
              className="col-span-3 py-2.5 rounded-[6px] bg-[#1E823A] hover:bg-[#166B2F] text-white text-[13px] font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Plus className="w-4 h-4" />
              Создать «{mergeData.items[0].name}» (-1 эн.)
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setMergeEnergy((e) => Math.min(10, e + 3));
              }}
              className="py-2.5 rounded-[6px] bg-[#1C1C1A] border border-[#383834] hover:border-[#4ADE80] text-[12px] font-medium cursor-pointer"
            >
              +3 энергии
            </button>
          </div>
        )}
      </div>
    );
  }

  return null;
};
