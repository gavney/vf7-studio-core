import React, { useEffect, useMemo, useState } from 'react';
import type { AchievementDef, CatalogGame, HeroSkin } from '../types/game';
import { getPlaceAchievements } from '../utils/achievements';
import { soundFx } from '../utils/soundFx';
import { PhaserObbyCanvas } from './PhaserObbyCanvas';
import { PhaserRunnerCanvas } from './PhaserRunnerCanvas';
import { PhaserConstructCanvas } from './PhaserConstructCanvas';
import ArcadeEngineCanvas from './ArcadeEngineCanvas';
import { DressupScene } from './games/DressupScene';
import { ChatSimScene } from './games/ChatSimScene';
import { FirestoneRpgScene } from './games/FirestoneRpgScene';
import { MemeArenaScene } from './games/MemeArenaScene';
import { CustomCodeGameStage } from './CustomCodeGameStage';
import { ThreeGameStage } from './ThreeGameStage';
import { ARCADE_CUSTOM_CONFIG } from '../data/customScripts';
import {
  BuilderScene,
  ClickerScene,
  ClinicScene,
  MatchScene,
  MergeScene,
  QuestScene,
} from './games/VisualTemplates';

interface PlayableGameStageProps {
  game: CatalogGame;
  activeSkin: HeroSkin;
  achievements?: AchievementDef[];
  onUnlockAchievement?: (ach: AchievementDef) => void;
  compact?: boolean;
  fullscreen?: boolean;
  onWin?: () => void;
  onVoiceEdit?: () => void;
  kidsMode?: boolean;
}

export const PlayableGameStage: React.FC<PlayableGameStageProps> = ({
  game,
  activeSkin,
  achievements,
  onUnlockAchievement,
  compact = false,
  fullscreen = false,
  onWin,
  onVoiceEdit,
  kidsMode = false,
}) => {
  const { manifest } = game;
  const obbyData = manifest.obby;
  const placeAchievements = useMemo(
    () => (achievements && achievements.length > 0 ? achievements : getPlaceAchievements(game)),
    [achievements, game]
  );
  const handleWin = () => {
    const winAch = placeAchievements[placeAchievements.length - 1];
    if (winAch) onUnlockAchievement?.(winAch);
    onWin?.();
  };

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

  // ---------------- IDLE RPG + КАТ-СЦЕНЫ (уровень Firestone) ----------------
  if (manifest.idleRpg) {
    return (
      <FirestoneRpgScene
        title={game.title}
        config={manifest.idleRpg}
        compact={compact}
        onWin={handleWin}
      />
    );
  }

  // ---------------- CHATSIM (Симулятор переписки) ----------------
  if (manifest.chatSim) {
    return <ChatSimScene config={manifest.chatSim} onWin={handleWin} />;
  }

  // ---------------- MEME ARENA (Битва мемов) ----------------
  if (manifest.memeArena) {
    return <MemeArenaScene config={manifest.memeArena} onWin={handleWin} />;
  }

  // ---------------- GAME 3D (Three.js Sber3D Engine) ----------------
  if (manifest.template === 'game3d' && manifest.world3d) {
    return (
      <ThreeGameStage
        title={game.title}
        config={manifest.world3d}
        achievements={placeAchievements}
        onUnlockAchievement={onUnlockAchievement}
        onWin={() => handleWin()}
        onVoiceEdit={onVoiceEdit}
        compact={compact}
        fullscreen={fullscreen}
      />
    );
  }

  // ---------------- CUSTOM (GigaChat SberScript JS Sandbox) ----------------
  if (manifest.template === 'custom' && manifest.custom) {
    return (
      <CustomCodeGameStage
        title={game.title}
        config={manifest.custom}
        achievements={placeAchievements}
        onUnlockAchievement={onUnlockAchievement}
        onWin={() => handleWin()}
        onVoiceEdit={onVoiceEdit}
        fullscreen={fullscreen}
        kidsMode={kidsMode}
      />
    );
  }

  // ---------------- ARCADE PRO (Sprites, Multi-level, Combat, Scripts) ----------------
  if (manifest.template === 'arcade' && manifest.arcade) {
    return (
      <ArcadeEngineCanvas
        world={manifest.arcade}
        achievements={placeAchievements}
        onUnlockAchievement={onUnlockAchievement}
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
        onWin={handleWin}
      />
    );
  }

  // ---------------- CLINIC / DOCTOR SIMULATOR ----------------
  if (manifest.template === 'clinic' && clinicData) {
    return (
      <ClinicScene
        clinicData={clinicData}
        patientIdx={patientIdx}
        setPatientIdx={setPatientIdx}
        patientHealth={patientHealth}
        setPatientHealth={setPatientHealth}
        clinicFeedback={clinicFeedback}
        setClinicFeedback={setClinicFeedback}
        clinicScore={clinicScore}
        setClinicScore={setClinicScore}
        clinicStreak={clinicStreak}
        setClinicStreak={setClinicStreak}
        clinicWon={clinicWon}
        setClinicWon={setClinicWon}
        activeSkin={activeSkin}
        onWin={handleWin}
      />
    );
  }

  // ---------------- OBBY (Phaser 3 Arcade Physics) ----------------
  if (manifest.template === 'obby' && obbyData) {
    return (
      <PhaserObbyCanvas
        obby={obbyData}
        activeSkin={activeSkin}
        gameKey={`${game.id}-${game.version}`}
        onWin={handleWin}
      />
    );
  }

  // ---------------- CLICKER (Combo Fever + Scaling Upgrades + Golden Sparks) ----------------
  if (manifest.template === 'clicker' && clickerData) {
    return (
      <ClickerScene
        clickerData={clickerData}
        clickScore={clickScore}
        setClickScore={setClickScore}
        perClick={perClick}
        setPerClick={setPerClick}
        perSec={perSec}
        setPerSec={setPerSec}
        upgradeLevels={upgradeLevels}
        setUpgradeLevels={setUpgradeLevels}
        comboMeter={comboMeter}
        setComboMeter={setComboMeter}
        bonusVisible={bonusVisible}
        setBonusVisible={setBonusVisible}
        clickWon={clickWon}
        setClickWon={setClickWon}
        clickPopups={clickPopups}
        setClickPopups={setClickPopups}
        onWin={handleWin}
      />
    );
  }

  // ---------------- RUNNER (Phaser 3 Arcade Physics) ----------------
  if (manifest.template === 'runner' && runnerData) {
    return (
      <PhaserRunnerCanvas
        runner={runnerData}
        activeSkin={activeSkin}
        gameKey={`${game.id}-${game.version}`}
        achievements={placeAchievements}
        onUnlockAchievement={onUnlockAchievement}
        onWin={handleWin}
      />
    );
  }

  // ---------------- MATCH ----------------
  if (manifest.template === 'match' && matchData) {
    return (
      <MatchScene
        matchData={matchData}
        matchCards={matchCards}
        setMatchCards={setMatchCards}
        openIndices={openIndices}
        setOpenIndices={setOpenIndices}
        matchMoves={matchMoves}
        setMatchMoves={setMatchMoves}
        matchStreak={matchStreak}
        setMatchStreak={setMatchStreak}
        matchWon={matchWon}
        setMatchWon={setMatchWon}
        onWin={handleWin}
      />
    );
  }

  // ---------------- DRESSUP (БОЛИД / СТИЛЬ) ----------------
  if (manifest.template === 'dressup' && dressupData) {
    return (
      <DressupScene
        dressupData={dressupData}
        selectedOutfit={selectedOutfit}
        setSelectedOutfit={setSelectedOutfit}
        dressupWon={dressupWon}
        setDressupWon={setDressupWon}
        activeSkin={activeSkin}
        achievements={placeAchievements}
        onUnlockAchievement={onUnlockAchievement}
        onWin={handleWin}
      />
    );
  }

  // ---------------- BUILDER ----------------
  if (manifest.template === 'builder' && builderData) {
    return (
      <BuilderScene
        builderData={builderData}
        resources={resources}
        setResources={setResources}
        plots={plots}
        setPlots={setPlots}
        selectedBuildingId={selectedBuildingId}
        setSelectedBuildingId={setSelectedBuildingId}
        builderWon={builderWon}
        setBuilderWon={setBuilderWon}
        onWin={handleWin}
      />
    );
  }

  // ---------------- QUEST ----------------
  if (manifest.template === 'quest' && questData) {
    return (
      <QuestScene
        questData={questData}
        currentNodeId={currentNodeId}
        setCurrentNodeId={setCurrentNodeId}
        inventory={inventory}
        setInventory={setInventory}
        questSteps={questSteps}
        setQuestSteps={setQuestSteps}
        activeSkin={activeSkin}
        compact={compact}
        onWin={handleWin}
      />
    );
  }

  // ---------------- MERGE ----------------
  if (manifest.template === 'merge' && mergeData) {
    return (
      <MergeScene
        mergeData={mergeData}
        board={board}
        setBoard={setBoard}
        selectedSlot={selectedSlot}
        setSelectedSlot={setSelectedSlot}
        mergeScore={mergeScore}
        setMergeScore={setMergeScore}
        mergeEnergy={mergeEnergy}
        setMergeEnergy={setMergeEnergy}
        mergeWon={mergeWon}
        setMergeWon={setMergeWon}
        onWin={handleWin}
      />
    );
  }

  return (
    <CustomCodeGameStage
      title={game.title}
      config={manifest.custom ?? ARCADE_CUSTOM_CONFIG}
      achievements={placeAchievements}
      onUnlockAchievement={onUnlockAchievement}
      onWin={() => handleWin()}
    />
  );
};
