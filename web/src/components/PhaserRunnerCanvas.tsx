import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react';
import type { HeroSkin, RunnerConfig } from '../types/game';
import { soundFx } from '../utils/soundFx';

interface PhaserRunnerCanvasProps {
  runner: RunnerConfig;
  activeSkin: HeroSkin;
  gameKey: string;
  onWin?: () => void;
}

export const PhaserRunnerCanvas: React.FC<PhaserRunnerCanvasProps> = ({
  runner,
  activeSkin,
  gameKey,
  onWin,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const laneRef = useRef(1);
  const [dist, setDist] = useState(0);
  const [bonus, setBonus] = useState(0);
  const [shield, setShield] = useState(false);
  const [streak, setStreak] = useState(0);
  const [won, setWon] = useState(false);
  const [resetTick, setResetTick] = useState(0);

  useEffect(() => {
    laneRef.current = 1;
    setDist(0);
    setBonus(0);
    setShield(false);
    setStreak(0);
    setWon(false);
  }, [gameKey, resetTick]);

  const shiftLane = (delta: number) => {
    const next = Math.max(0, Math.min(runner.lanes - 1, laneRef.current + delta));
    if (next !== laneRef.current) {
      laneRef.current = next;
      soundFx.click();
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const WIDTH = 576;
    const HEIGHT = 210;
    const LANE_Y = [46, 105, 164, 185];

    let player: Phaser.Physics.Arcade.Sprite;
    let itemsGroup: Phaser.Physics.Arcade.Group;
    let distance = 0;
    let bonusCount = 0;
    let hasShield = false;
    let coinStreak = 0;
    let finished = false;
    let spawnTimer = 0;

    const sceneConfig: Phaser.Types.Scenes.CreateSceneFromObjectConfig = {
      preload(this: Phaser.Scene) {
        const loadIfMissing = (k: string, url: string) => {
          if (!this.textures.exists(k)) this.load.image(k, url);
        };
        loadIfMissing('rn-hd-hero', '/assets/hd/hd-hero-ship-green.png');
        loadIfMissing('rn-hd-coin', '/assets/hd/hd-item-bolt.png');
        loadIfMissing('rn-hd-obs', '/assets/hd/hd-obj-saw.png');
        loadIfMissing('rn-hd-shield', '/assets/hd/hd-item-shield.png');
      },
      create(this: Phaser.Scene) {
        this.cameras.main.setBackgroundColor('#0F1722');

        const lines = this.add.graphics();
        lines.lineStyle(2, 0x243447, 1);
        for (let i = 0; i < runner.lanes; i += 1) {
          lines.lineBetween(0, LANE_Y[i], WIDTH, LANE_Y[i]);
        }

        player = this.physics.add.sprite(64, LANE_Y[1], 'rn-hd-hero');
        player.setDisplaySize(30, 30);
        player.setAngle(90);
        itemsGroup = this.physics.add.group();

        this.physics.add.overlap(player, itemsGroup, (_p, obj) => {
          const sprite = obj as Phaser.Physics.Arcade.Sprite;
          const kind = sprite.getData('kind');
          sprite.destroy();
          if (kind === 'coin') {
            coinStreak += 1;
            const mult = coinStreak >= 4 ? 2 : 1;
            bonusCount += mult;
            setBonus(bonusCount);
            setStreak(coinStreak);
            soundFx.pickup();
          } else if (kind === 'shield') {
            hasShield = true;
            setShield(true);
            soundFx.pickup();
          } else {
            if (hasShield) {
              hasShield = false;
              setShield(false);
              soundFx.click();
              return;
            }
            coinStreak = 0;
            setStreak(0);
            soundFx.hit();
            this.cameras.main.shake(120, 0.012);
            distance = Math.max(0, distance - 8);
            setDist(Math.floor(distance));
          }
        });

        this.input.keyboard?.on('keydown-UP', () => shiftLane(-1));
        this.input.keyboard?.on('keydown-W', () => shiftLane(-1));
        this.input.keyboard?.on('keydown-DOWN', () => shiftLane(1));
        this.input.keyboard?.on('keydown-S', () => shiftLane(1));
      },
      update(this: Phaser.Scene, _time: number, delta: number) {
        if (finished) return;
        const targetY = LANE_Y[laneRef.current] ?? LANE_Y[1];
        player.y += (targetY - player.y) * 0.35;

        const speedPx = runner.speed >= 2 ? 230 : 175;
        distance += (delta / 1000) * (runner.speed >= 2 ? 18 : 13);
        setDist(Math.min(runner.targetDistance, Math.floor(distance)));

        if (distance >= runner.targetDistance) {
          finished = true;
          setWon(true);
          soundFx.win();
          onWin?.();
          return;
        }

        spawnTimer += delta;
        if (spawnTimer > (runner.speed >= 2 ? 620 : 820)) {
          spawnTimer = 0;
          const lane = Math.floor(Math.random() * runner.lanes);
          const roll = Math.random();
          const kind = roll < 0.38 ? 'obs' : roll > 0.91 && !hasShield ? 'shield' : 'coin';
          const tex = kind === 'obs' ? 'rn-hd-obs' : kind === 'shield' ? 'rn-hd-shield' : 'rn-hd-coin';
          const sp = itemsGroup.create(
            WIDTH + 20,
            LANE_Y[lane],
            tex
          ) as Phaser.Physics.Arcade.Sprite;
          sp.setDisplaySize(22, 22);
          sp.setData('kind', kind);
          sp.setVelocityX(-speedPx);
        }

        itemsGroup.getChildren().forEach((child) => {
          const sp = child as Phaser.Physics.Arcade.Sprite;
          if (sp.x < -30) sp.destroy();
        });
      },
    };

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      width: WIDTH,
      height: HEIGHT,
      parent: el,
      physics: { default: 'arcade', arcade: { debug: false } },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: sceneConfig,
    });

    return () => {
      game.destroy(true);
    };
  }, [runner, activeSkin.swatch, gameKey, resetTick, onWin]);

  return (
    <div className="relative w-full h-full flex flex-col justify-between rounded-[6px] bg-[#1C1C1A] border border-[#343430] text-[#F9F8F6] select-none overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#2E2E2A] text-[12px]">
        <div className="flex items-center gap-2">
          <span className="font-mono-num text-[#D4D4CE]">
            Дистанция: {dist} / {runner.targetDistance} м
          </span>
          <span className="font-mono-num text-[10px] text-[#78B98D] px-1.5 py-0.5 rounded-[4px] bg-[#243B2E]">
            Phaser 3
          </span>
          {shield && (
            <span className="font-mono-num text-[10px] text-[#38BDF8] px-1.5 py-0.5 rounded-[4px] bg-[#1D2F3B]">
              Щит активен
            </span>
          )}
          {streak >= 4 && (
            <span className="font-mono-num text-[10px] text-[#FACC15]">x2 комбо</span>
          )}
        </div>
        <span className="font-mono-num text-[#E3B84F]">
          {runner.collectibleName}: {bonus}
        </span>
      </div>

      <div className="relative flex-1 min-h-[280px] p-2 flex items-center justify-center bg-[#141413]">
        <div ref={containerRef} className="w-full h-full max-h-[420px]" />

        {won && (
          <div className="absolute inset-0 bg-[#141413]/90 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <div className="font-mono-num text-[11px] uppercase tracking-wider text-[#64C47E]">
              Дистанция пройдена
            </div>
            <div className="text-[18px] font-semibold">Начислено +25 монет</div>
            <p className="text-[12px] text-[#A2A29B] font-mono-num">
              Собрано ({runner.collectibleName}): {bonus}
            </p>
            <button
              type="button"
              onClick={() => setResetTick((t) => t + 1)}
              className="mt-1 px-3.5 py-1.5 rounded-[6px] bg-[var(--accent)] text-white text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Заново
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] touch-none select-none">
        <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">
          Клавиши ↑ / ↓ или кнопки на экране
        </span>
        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              shiftLane(-1);
            }}
            className="h-11 sm:h-9 px-4 rounded-[6px] bg-[var(--bg-recessed)] text-[var(--text-primary)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] text-[12.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer touch-none select-none"
          >
            <ArrowUp className="w-4 h-4" />
            Вверх
          </button>
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              shiftLane(1);
            }}
            className="h-11 sm:h-9 px-4 rounded-[6px] bg-[var(--bg-recessed)] text-[var(--text-primary)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] text-[12.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer touch-none select-none"
          >
            <ArrowDown className="w-4 h-4" />
            Вниз
          </button>
        </div>
      </div>
    </div>
  );
};
