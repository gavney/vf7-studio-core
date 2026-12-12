import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react';
import type { ConstructWorld, HeroSkin } from '../types/game';
import { soundFx } from '../utils/soundFx';

interface PhaserConstructCanvasProps {
  world: ConstructWorld;
  activeSkin: HeroSkin;
  gameKey: string;
  onWin?: () => void;
}

export const PhaserConstructCanvas: React.FC<PhaserConstructCanvasProps> = ({
  world,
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
  const [score, setScore] = useState(0);
  const [eventBanner, setEventBanner] = useState<string | null>(null);
  const [won, setWon] = useState(false);
  const [resetTick, setResetTick] = useState(0);

  const totalCoins = world.objects.filter((o) => o.kind === 'coin').length;

  useEffect(() => {
    setScore(0);
    setEventBanner(null);
    setWon(false);
  }, [gameKey, resetTick]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const CELL = 32;
    const WIDTH = world.width * CELL;
    const HEIGHT = world.height * CELL;

    let player: Phaser.Physics.Arcade.Sprite;
    let cursors: Phaser.Types.Input.Keyboard.CursorKeys | undefined;
    const heroObj = world.objects.find((o) => o.kind === 'hero');
    let checkpointPos = {
      x: (heroObj?.x ?? 1) * CELL + CELL / 2,
      y: (heroObj?.y ?? 2) * CELL + CELL / 2,
    };
    let collected = 0;
    let finished = false;
    const enemies: Array<{
      sprite: Phaser.Physics.Arcade.Sprite;
      minX: number;
      maxX: number;
      dir: number;
    }> = [];

    const hasEventAction = (evt: string, actionPrefix: string) =>
      world.events.some(
        (row) => row.event === evt && row.action.startsWith(actionPrefix)
      );

    const sceneConfig: Phaser.Types.Scenes.CreateSceneFromObjectConfig = {
      preload(this: Phaser.Scene) {
        const loadIfMissing = (k: string, url: string) => {
          if (!this.textures.exists(k)) this.load.image(k, url);
        };
        loadIfMissing('c-hd-hero', '/assets/hd/hd-hero-robot.png');
        loadIfMissing('c-hd-coin', '/assets/hd/hd-item-coin-gold.png');
        loadIfMissing('c-hd-hazard', '/assets/hd/hd-obj-saw.png');
        loadIfMissing('c-hd-bounce', '/assets/hd/hd-tile-crate-warn.png');
        loadIfMissing('c-hd-enemy', '/assets/hd/hd-enemy-slime-purple.png');
        loadIfMissing('c-hd-cp', '/assets/hd/hd-obj-flag-green.png');
        loadIfMissing('c-hd-goal', '/assets/hd/hd-obj-door-open.png');
        loadIfMissing('c-hd-tile-grass', '/assets/hd/hd-tile-grass.png');
        loadIfMissing('c-hd-tile-stone', '/assets/hd/hd-tile-stone.png');
        loadIfMissing('c-hd-tile-metal', '/assets/hd/hd-tile-brick-grey.png');
        loadIfMissing('c-hd-tile-ice', '/assets/hd/hd-tile-snow.png');
        loadIfMissing('c-hd-tile-wood', '/assets/hd/hd-tile-crate.png');
        loadIfMissing('c-hd-tile-clinic', '/assets/hd/hd-tile-brick-brown.png');
      },
      create(this: Phaser.Scene) {
        this.cameras.main.setBackgroundColor('#121720');

        const bg = this.add.graphics();
        bg.lineStyle(1, 0x222c3a, 0.7);
        for (let x = 0; x <= WIDTH; x += CELL) bg.lineBetween(x, 0, x, HEIGHT);
        for (let y = 0; y <= HEIGHT; y += CELL) bg.lineBetween(0, y, WIDTH, y);

        const solids = this.physics.add.staticGroup();
        const coins = this.physics.add.staticGroup();
        const hazards = this.physics.add.staticGroup();
        const bounces = this.physics.add.staticGroup();
        const checkpoints = this.physics.add.staticGroup();
        const goals = this.physics.add.staticGroup();

        for (const obj of world.objects) {
          const cx = obj.x * CELL + CELL / 2;
          const cy = obj.y * CELL + CELL / 2;
          if (obj.kind === 'solid') {
            const tile = solids.create(cx, cy, `c-hd-tile-${obj.texture || world.tileTexture}`) as Phaser.Physics.Arcade.Sprite;
            tile.setDisplaySize(CELL, CELL);
            tile.refreshBody();
          } else if (obj.kind === 'coin') {
            const sp = coins.create(cx, cy, 'c-hd-coin') as Phaser.Physics.Arcade.Sprite;
            sp.setDisplaySize(22, 22);
            sp.refreshBody();
          } else if (obj.kind === 'hazard') {
            const sp = hazards.create(cx, cy + 4, 'c-hd-hazard') as Phaser.Physics.Arcade.Sprite;
            sp.setDisplaySize(26, 26);
            sp.refreshBody();
          } else if (obj.kind === 'bounce') {
            const sp = bounces.create(cx, cy + 4, 'c-hd-bounce') as Phaser.Physics.Arcade.Sprite;
            sp.setDisplaySize(30, 24);
            sp.refreshBody();
          } else if (obj.kind === 'checkpoint') {
            const sp = checkpoints.create(cx, cy, 'c-hd-cp') as Phaser.Physics.Arcade.Sprite;
            sp.setDisplaySize(24, 30);
            sp.refreshBody();
          } else if (obj.kind === 'goal') {
            const sp = goals.create(cx, cy, 'c-hd-goal') as Phaser.Physics.Arcade.Sprite;
            sp.setDisplaySize(28, 32);
            sp.refreshBody();
          } else if (obj.kind === 'enemy') {
            const en = this.physics.add.sprite(cx, cy, 'c-hd-enemy');
            en.setDisplaySize(26, 24);
            (en.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
            enemies.push({
              sprite: en,
              minX: Math.max(16, cx - CELL * 1.4),
              maxX: Math.min(WIDTH - 16, cx + CELL * 1.4),
              dir: 1,
            });
          }
        }

        player = this.physics.add.sprite(
          checkpointPos.x,
          checkpointPos.y,
          'c-hd-hero'
        );
        player.setDisplaySize(26, 28);
        player.setCollideWorldBounds(true);

        this.physics.add.collider(player, solids);

        this.physics.add.overlap(player, coins, (_p, cObj) => {
          cObj.destroy();
          if (hasEventAction('collision:hero:coin', 'score:')) {
            collected += 1;
            setScore(collected);
          }
          soundFx.pickup();
        });

        this.physics.add.overlap(player, bounces, () => {
          if (hasEventAction('collision:hero:bounce', 'jump:')) {
            player.setVelocityY(-world.jumpForce * 1.45);
            soundFx.jump();
            setEventBanner('Событие: Батут (прыжок ×1.5)');
          }
        });

        this.physics.add.overlap(player, checkpoints, (_p, cpObj) => {
          const cp = cpObj as Phaser.Physics.Arcade.Sprite;
          checkpointPos = { x: cp.x, y: cp.y - 8 };
          setEventBanner('Точка сохранения обновлена');
        });

        const respawnHero = () => {
          soundFx.hit();
          this.cameras.main.shake(120, 0.01);
          player.setPosition(checkpointPos.x, checkpointPos.y);
          player.setVelocity(0, 0);
        };

        this.physics.add.overlap(player, hazards, respawnHero);

        for (const e of enemies) {
          this.physics.add.overlap(player, e.sprite, () => {
            if (!e.sprite.active) return;
            const body = player.body as Phaser.Physics.Arcade.Body | undefined;
            if (body && body.velocity.y > 40 && player.y < e.sprite.y - 8) {
              e.sprite.destroy();
              player.setVelocityY(-world.jumpForce * 0.85);
              soundFx.explode();
              collected += 1;
              setScore(collected);
              setEventBanner('Враг повержен сверху!');
              return;
            }
            if (hasEventAction('collision:hero:enemy', 'respawn')) {
              respawnHero();
            }
          });
        }

        this.physics.add.overlap(player, goals, () => {
          if (finished) return;
          if (!hasEventAction('collision:hero:goal', 'win')) return;
          finished = true;
          player.setVelocity(0, 0);
          setWon(true);
          soundFx.win();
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

        if (moveLeft) player.setVelocityX(-world.moveSpeed);
        else if (moveRight) player.setVelocityX(world.moveSpeed);
        else player.setVelocityX(0);

        if (wantJump && player.body?.blocked.down) {
          player.setVelocityY(-world.jumpForce);
          soundFx.jump();
        }

        for (const en of enemies) {
          if (!en.sprite.active) continue;
          en.sprite.setVelocityX(en.dir * 68);
          if (en.sprite.x >= en.maxX) en.dir = -1;
          else if (en.sprite.x <= en.minX) en.dir = 1;
        }

        if (player.y > HEIGHT - 14) {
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
        arcade: { gravity: { x: 0, y: world.gravity }, debug: false },
      },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: sceneConfig,
    });

    return () => {
      game.destroy(true);
    };
  }, [world, activeSkin.swatch, gameKey, resetTick, onWin]);

  return (
    <div className="relative w-full h-full flex flex-col justify-between rounded-[6px] bg-[#1C1C1A] border border-[#343430] text-[#F9F8F6] select-none overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#2E2E2A] text-[11.5px]">
        <div className="flex items-center gap-2">
          <span className="font-mono-num text-[10px] text-[#78B98D] px-1.5 py-0.5 rounded-[4px] bg-[#243B2E]">
            Construct 2D · Phaser
          </span>
          {eventBanner && (
            <span className="text-[11px] text-[#A2A29B] truncate max-w-[200px]">
              {eventBanner}
            </span>
          )}
        </div>
        <div className="font-mono-num text-[#E3B84F]">
          Сбор: {score}/{totalCoins}
        </div>
      </div>

      <div className="relative flex-1 min-h-[280px] p-2 flex items-center justify-center bg-[#141413]">
        <div ref={containerRef} className="w-full h-full max-h-[440px]" />

        {won && (
          <div className="absolute inset-0 bg-[#141413]/90 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <div className="font-mono-num text-[11px] uppercase tracking-wider text-[#64C47E]">
              Сцена Construct 2D пройдена
            </div>
            <div className="text-[18px] font-semibold">Начислено +25 монет</div>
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
        <span className="text-[11px] text-[var(--text-muted)] hidden md:inline">
          Клавиатура: ← / → (A / D) шаг · ↑ / Пробел прыжок · гравитация {world.gravity}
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
            className="h-11 px-4 sm:h-9 sm:px-3 rounded-[6px] bg-[var(--accent)] text-white text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer touch-none select-none"
          >
            <ArrowUp className="w-4 h-4" />
            Прыжок
          </button>
        </div>
      </div>
    </div>
  );
};
