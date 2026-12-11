import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react';
import type { HeroSkin, ObbyScene } from '../types/game';
import { soundFx } from '../utils/soundFx';

interface PhaserObbyCanvasProps {
  obby: ObbyScene;
  activeSkin: HeroSkin;
  gameKey: string;
  onWin?: () => void;
}

export const PhaserObbyCanvas: React.FC<PhaserObbyCanvasProps> = ({
  obby,
  activeSkin,
  gameKey,
  onWin,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<{ left: boolean; right: boolean; jump: boolean }>({
    left: false,
    right: false,
    jump: false,
  });
  const [starsCount, setStarsCount] = useState(0);
  const [won, setWon] = useState(false);
  const [resetTick, setResetTick] = useState(0);

  useEffect(() => {
    setStarsCount(0);
    setWon(false);
  }, [gameKey, resetTick]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const CELL = 32;
    const WIDTH = 576;
    const HEIGHT = 224;
    const heroHex = Number.parseInt(activeSkin.swatch.replace('#', ''), 16) || 0x1e823a;

    let player: Phaser.Physics.Arcade.Sprite;
    let cursors: Phaser.Types.Input.Keyboard.CursorKeys | undefined;
    let checkpointPos = { x: 24, y: 120 };
    let collected = 0;
    let finished = false;

    const sceneConfig: Phaser.Types.Scenes.SettingsConfig | Phaser.Types.Scenes.CreateSceneFromObjectConfig = {
      key: `obby-${gameKey}`,
      create(this: Phaser.Scene) {
        this.cameras.main.setBackgroundColor('#141413');

        // Фоновая техническая сетка
        const grid = this.add.graphics();
        grid.lineStyle(1, 0x262623, 1);
        for (let x = 0; x <= WIDTH; x += CELL) {
          grid.lineBetween(x, 0, x, HEIGHT);
        }
        for (let y = 0; y <= HEIGHT; y += CELL) {
          grid.lineBetween(0, y, WIDTH, y);
        }

        // Генерация простых текстур на лету (без внешних картинок)
        const mkRect = (key: string, w: number, h: number, color: number) => {
          if (this.textures.exists(key)) return;
          const g = this.add.graphics();
          g.fillStyle(color, 1);
          g.fillRoundedRect(0, 0, w, h, 4);
          g.generateTexture(key, w, h);
          g.destroy();
        };

        mkRect('plat', CELL, 14, 0x465349);
        mkRect('hero', 22, 22, heroHex);
        mkRect('star', 14, 14, 0xe3b84f);
        mkRect('hazard', 22, 12, 0xb93829);
        mkRect('cp', 12, 24, 0x64c47e);
        mkRect('goal', 24, 30, 0x1e823a);

        const platforms = this.physics.add.staticGroup();
        // Стартовая опора, чтобы игрок не провалился
        for (const [px, py, pw] of obby.platforms) {
          for (let i = 0; i < pw; i += 1) {
            const tile = platforms.create(
              (px + i) * CELL + CELL / 2,
              (py + 1) * CELL + 24,
              'plat'
            );
            tile.refreshBody();
          }
        }

        const stars = this.physics.add.staticGroup();
        for (const [sx, sy] of obby.stars) {
          stars.create(sx * CELL + CELL / 2, sy * CELL + 34, 'star');
        }

        const hazards = this.physics.add.staticGroup();
        for (const [hx, hy] of obby.hazards) {
          hazards.create(hx * CELL + CELL / 2, (hy + 1) * CELL + 16, 'hazard');
        }

        const checkpoints = this.physics.add.staticGroup();
        for (const [cx, cy] of obby.checkpoints) {
          checkpoints.create(cx * CELL + CELL / 2, cy * CELL + 24, 'cp');
        }

        const goal = this.physics.add.staticSprite(
          obby.goal[0] * CELL + CELL / 2,
          obby.goal[1] * CELL + 28,
          'goal'
        );

        const startX = obby.platforms[0][0] * CELL + 20;
        const startY = obby.platforms[0][1] * CELL;
        checkpointPos = { x: startX, y: startY };

        player = this.physics.add.sprite(startX, startY, 'hero');
        player.setCollideWorldBounds(false);
        player.setBounce(0.05);

        this.physics.add.collider(player, platforms);

        this.physics.add.overlap(player, stars, (_p, starObj) => {
          starObj.destroy();
          collected += 1;
          setStarsCount(collected);
          soundFx.pickup();
        });

        this.physics.add.overlap(player, checkpoints, (_p, cpObj) => {
          const cp = cpObj as Phaser.Physics.Arcade.Sprite;
          checkpointPos = { x: cp.x, y: cp.y - 24 };
          soundFx.click();
        });

        this.physics.add.overlap(player, hazards, () => {
          soundFx.hit();
          this.cameras.main.shake(120, 0.01);
          player.setPosition(checkpointPos.x, checkpointPos.y);
          player.setVelocity(0, 0);
        });

        this.physics.add.overlap(player, goal, () => {
          if (finished) return;
          finished = true;
          player.setVelocity(0, 0);
          soundFx.win();
          setWon(true);
          onWin?.();
        });

        cursors = this.input.keyboard?.createCursorKeys();
      },
      update(this: Phaser.Scene) {
        if (!player || finished) return;
        const moveLeft = Boolean(cursors?.left.isDown || inputRef.current.left);
        const moveRight = Boolean(cursors?.right.isDown || inputRef.current.right);
        const wantJump = Boolean(
          cursors?.up.isDown || cursors?.space.isDown || inputRef.current.jump
        );

        if (moveLeft) {
          player.setVelocityX(-165);
        } else if (moveRight) {
          player.setVelocityX(165);
        } else {
          player.setVelocityX(0);
        }

        if (wantJump && player.body?.blocked.down) {
          player.setVelocityY(-270);
          soundFx.jump();
        }

        // Падение за нижнюю границу -> возврат на чекпоинт
        if (player.y > HEIGHT + 24) {
          player.setPosition(checkpointPos.x, checkpointPos.y);
          player.setVelocity(0, 0);
        }
      },
    };

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      width: WIDTH,
      height: HEIGHT,
      parent: el,
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { x: 0, y: 560 },
          debug: false,
        },
      },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: sceneConfig,
    });

    return () => {
      game.destroy(true);
    };
  }, [obby, activeSkin.swatch, gameKey, resetTick, onWin]);

  return (
    <div className="relative w-full h-full flex flex-col justify-between rounded-[6px] bg-[#1C1C1A] border border-[#343430] text-[#F9F8F6] select-none overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#2E2E2A] text-[11.5px]">
        <div className="flex items-center gap-2">
          <span
            className="px-1.5 py-0.5 rounded-[4px] font-mono-num text-[10px] font-semibold"
            style={{ backgroundColor: activeSkin.swatch, color: activeSkin.ink }}
          >
            {activeSkin.code}
          </span>
          <span className="text-[#D4D4CE]">{activeSkin.name}</span>
          <span className="font-mono-num text-[10px] text-[#78B98D] px-1.5 py-0.5 rounded-[4px] bg-[#243B2E]">
            Phaser 3
          </span>
        </div>
        <div className="font-mono-num text-[#D4D4CE]">
          Очки: {starsCount}/{obby.stars.length}
        </div>
      </div>

      <div className="relative flex-1 min-h-[280px] p-2 flex items-center justify-center bg-[#141413]">
        <div ref={containerRef} className="w-full h-full max-h-[440px]" />

        {won && (
          <div className="absolute inset-0 bg-[#141413]/90 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <div className="font-mono-num text-[11px] uppercase tracking-wider text-[#64C47E]">
              Уровень пройден
            </div>
            <div className="text-[18px] font-semibold">Начислено +25 монет</div>
            <p className="text-[12px] text-[#A2A29B] font-mono-num">
              Собрано точек: {starsCount} из {obby.stars.length}
            </p>
            <button
              type="button"
              onClick={() => setResetTick((t) => t + 1)}
              className="mt-1 px-3.5 py-1.5 rounded-[6px] bg-[var(--accent)] text-white text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Повторить
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] touch-none select-none">
        <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">
          Стрелки и Пробел или кнопки на экране
        </span>
        <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Влево"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                inputRef.current.left = true;
              }}
              onPointerUp={() => (inputRef.current.left = false)}
              onPointerLeave={() => (inputRef.current.left = false)}
              onPointerCancel={() => (inputRef.current.left = false)}
              className="w-12 h-11 sm:w-9 sm:h-9 rounded-[6px] bg-[var(--bg-recessed)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] flex items-center justify-center cursor-pointer touch-none select-none"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Вправо"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                inputRef.current.right = true;
              }}
              onPointerUp={() => (inputRef.current.right = false)}
              onPointerLeave={() => (inputRef.current.right = false)}
              onPointerCancel={() => (inputRef.current.right = false)}
              className="w-12 h-11 sm:w-9 sm:h-9 rounded-[6px] bg-[var(--bg-recessed)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] flex items-center justify-center cursor-pointer touch-none select-none"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              inputRef.current.jump = true;
            }}
            onPointerUp={() => (inputRef.current.jump = false)}
            onPointerLeave={() => (inputRef.current.jump = false)}
            onPointerCancel={() => (inputRef.current.jump = false)}
            className="h-11 px-4 sm:h-9 sm:px-3 rounded-[6px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer touch-none select-none"
          >
            <ArrowUp className="w-4 h-4" />
            Прыжок
          </button>
        </div>
      </div>
    </div>
  );
};
