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

    let player: Phaser.Physics.Arcade.Sprite;
    let cursors: Phaser.Types.Input.Keyboard.CursorKeys | undefined;
    let checkpointPos = { x: 24, y: 120 };
    let collected = 0;
    let finished = false;

    const sceneConfig: Phaser.Types.Scenes.SettingsConfig | Phaser.Types.Scenes.CreateSceneFromObjectConfig = {
      key: `obby-${gameKey}`,
      preload(this: Phaser.Scene) {
        const loadIfMissing = (k: string, url: string) => {
          if (!this.textures.exists(k)) this.load.image(k, url);
        };
        loadIfMissing('obby-hd-hero', '/assets/hd/hd-hero-adventurer.png');
        loadIfMissing('obby-hd-plat', '/assets/hd/hd-tile-planet.png');
        loadIfMissing('obby-hd-star', '/assets/hd/hd-item-star.png');
        loadIfMissing('obby-hd-saw', '/assets/hd/hd-obj-saw.png');
        loadIfMissing('obby-hd-cp', '/assets/hd/hd-obj-flag-green.png');
        loadIfMissing('obby-hd-goal', '/assets/hd/hd-obj-door-open.png');
      },
      create(this: Phaser.Scene) {
        this.cameras.main.setBackgroundColor('#0F1522');

        // Космические звёзды и сетка
        const bg = this.add.graphics();
        bg.fillStyle(0xffffff, 0.45);
        for (let i = 0; i < 36; i += 1) {
          bg.fillCircle((i * 73) % WIDTH, (i * 41) % HEIGHT, i % 3 === 0 ? 1.5 : 1);
        }
        bg.lineStyle(1, 0x1e293b, 0.5);
        for (let x = 0; x <= WIDTH; x += CELL) bg.lineBetween(x, 0, x, HEIGHT);
        for (let y = 0; y <= HEIGHT; y += CELL) bg.lineBetween(0, y, WIDTH, y);

        const platforms = this.physics.add.staticGroup();
        for (const [px, py, pw] of obby.platforms) {
          for (let i = 0; i < pw; i += 1) {
            const tile = platforms.create(
              (px + i) * CELL + CELL / 2,
              (py + 1) * CELL + 24,
              'obby-hd-plat'
            ) as Phaser.Physics.Arcade.Sprite;
            tile.setDisplaySize(CELL, 16);
            tile.refreshBody();
          }
        }

        const stars = this.physics.add.staticGroup();
        for (const [sx, sy] of obby.stars) {
          const st = stars.create(sx * CELL + CELL / 2, sy * CELL + 34, 'obby-hd-star') as Phaser.Physics.Arcade.Sprite;
          st.setDisplaySize(20, 20);
          st.refreshBody();
        }

        const hazards = this.physics.add.staticGroup();
        for (const [hx, hy] of obby.hazards) {
          const hz = hazards.create(hx * CELL + CELL / 2, (hy + 1) * CELL + 14, 'obby-hd-saw') as Phaser.Physics.Arcade.Sprite;
          hz.setDisplaySize(22, 22);
          hz.refreshBody();
        }

        const checkpoints = this.physics.add.staticGroup();
        for (const [cx, cy] of obby.checkpoints) {
          const cp = checkpoints.create(cx * CELL + CELL / 2, cy * CELL + 22, 'obby-hd-cp') as Phaser.Physics.Arcade.Sprite;
          cp.setDisplaySize(20, 26);
          cp.refreshBody();
        }

        const goal = this.physics.add.staticSprite(
          obby.goal[0] * CELL + CELL / 2,
          obby.goal[1] * CELL + 24,
          'obby-hd-goal'
        );
        goal.setDisplaySize(28, 34);
        goal.refreshBody();

        const startX = obby.platforms[0][0] * CELL + 20;
        const startY = obby.platforms[0][1] * CELL;
        checkpointPos = { x: startX, y: startY };

        player = this.physics.add.sprite(startX, startY, 'obby-hd-hero');
        player.setDisplaySize(24, 30);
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
        <span className="text-[11px] text-[var(--text-muted)] hidden md:inline">
          Клавиатура: ← / → (A / D) движение · ↑ / W / Пробел прыжок
        </span>
        <div className="md:hidden flex items-center justify-between gap-2 w-full">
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
              className="w-12 h-11 sm:w-9 sm:h-9 rounded-[6px] bg-[var(--bg-recessed)] text-[var(--text-primary)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] flex items-center justify-center cursor-pointer touch-none select-none"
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
              className="w-12 h-11 sm:w-9 sm:h-9 rounded-[6px] bg-[var(--bg-recessed)] text-[var(--text-primary)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] flex items-center justify-center cursor-pointer touch-none select-none"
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
