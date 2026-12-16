import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Eye, Info, Mic, Play, RotateCcw, Trophy } from 'lucide-react';
import type { AchievementDef, World3DConfig } from '../types/game';
import { ASSETS_CATALOG } from '../data/assetsCatalog';
import { MODELS_3D_MAP } from '../data/models3dCatalog';
import { soundFx } from '../utils/soundFx';
import { compileSber3dScript, createSber3dApi } from '../utils/sber3dRuntime';

interface ThreeGameStageProps {
  title: string;
  config: World3DConfig;
  achievements?: AchievementDef[];
  onUnlockAchievement?: (ach: AchievementDef) => void;
  onWin?: (score: number) => void;
  onVoiceEdit?: () => void;
  compact?: boolean;
  fullscreen?: boolean;
}

interface CachedModelAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/draco/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);
const texLoader = new THREE.TextureLoader();
const modelCache = new Map<string, Promise<CachedModelAsset | null>>();
const textureCache = new Map<string, THREE.Texture>();

function getTextureUrl(texId?: string): string | null {
  if (!texId) return null;
  const found = ASSETS_CATALOG.find((a) => a.id === texId);
  if (found) return found.url;
  if (texId.startsWith('tex-')) return `/assets/textures/${texId}.png`;
  return null;
}

function getCachedTexture(texId?: string, repeatX = 1, repeatY = 1): THREE.Texture | null {
  const url = getTextureUrl(texId);
  if (!url) return null;
  const key = `${url}:${repeatX}:${repeatY}`;
  const existing = textureCache.get(key);
  if (existing) return existing;
  const tex = texLoader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

function loadRawModel(modelId: string): Promise<CachedModelAsset | null> {
  const cached = modelCache.get(modelId);
  if (cached) return cached;
  const entry = MODELS_3D_MAP[modelId];
  const url = entry?.url || `/assets/models3d/${modelId}.glb`;
  const p = new Promise<CachedModelAsset | null>((resolve) => {
    gltfLoader.load(
      url,
      (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations || [] }),
      undefined,
      () => resolve(null)
    );
  });
  modelCache.set(modelId, p);
  return p;
}

const ANIM_ALIAS_MAP: Record<string, string[]> = {
  idle: ['idle', 'stand', 'standing', 'static', 'swim', 'swimming_normal'],
  walk: ['walk', 'walking', 'swimming_normal', 'swim'],
  run: ['run', 'running', 'sprint', 'swimming_fast'],
  jump: ['jump', 'walkjump', 'jump_idle'],
  attack: ['attack-melee-right', 'attack-melee-left', 'attack', 'swordslash', 'slash', 'swing', 'strike', 'punch', 'shoot', 'kick', 'run_gun_shoot', 'attack-kick-right'],
  slash: ['attack-melee-right', 'attack-melee-left', 'swordslash', 'slash', 'attack', 'punch'],
  block: ['holding-left', 'holding-both', 'holding-right', 'block', 'shield', 'crouch'],
  hit: ['hurt', 'hit', 'emote-no', 'crouch'],
  die: ['death', 'die'],
  open: ['open', 'open-close', 'show'],
  dance: ['dance', 'wave', 'cheer', 'thumbsup', 'yes'],
};

function findBestAnimationClip(
  clips: THREE.AnimationClip[],
  wantedName: string
): THREE.AnimationClip | null {
  if (!clips.length) return null;
  const low = wantedName.toLowerCase();
  const exact = clips.find((c) => c.name.toLowerCase() === low);
  if (exact) return exact;
  const sub = clips.find((c) => c.name.toLowerCase().includes(low));
  if (sub) return sub;
  const aliases = ANIM_ALIAS_MAP[low] || [];
  for (const al of aliases) {
    const match = clips.find((c) => c.name.toLowerCase().includes(al));
    if (match) return match;
  }
  return null;
}

function playModelAnimation(wrapper: THREE.Group, wantedName: string) {
  wrapper.userData.desiredAnim = wantedName;
  const fn = wrapper.userData.playAnim as ((name: string) => void) | undefined;
  if (fn) fn(wantedName);
}

function normalizeAndAttachModel(
  wrapper: THREE.Group,
  modelId: string,
  targetSize: number,
  fallbackMesh: THREE.Object3D,
  mixerList?: THREE.AnimationMixer[],
  defaultAnim = 'idle'
) {
  wrapper.add(fallbackMesh);
  wrapper.userData.desiredAnim = defaultAnim;
  loadRawModel(modelId).then((proto) => {
    if (!proto) return;
    const hasAnims = proto.animations && proto.animations.length > 0;
    const clone = (hasAnims ? SkeletonUtils.clone(proto.scene) : proto.scene.clone(true)) as THREE.Group;
    let rightHandBone: THREE.Object3D | null = null;
    let leftHandBone: THREE.Object3D | null = null;
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
      const n = (child.name || '').toLowerCase();
      if (!rightHandBone && (n.includes('arm-right') || n.includes('righthand') || n.includes('hand.r') || n.includes('hand_r') || n.includes('arm_r'))) {
        rightHandBone = child;
      }
      if (!leftHandBone && (n.includes('arm-left') || n.includes('lefthand') || n.includes('hand.l') || n.includes('hand_l') || n.includes('arm_l'))) {
        leftHandBone = child;
      }
    });
    const entryMeta = MODELS_3D_MAP[modelId];
    const yawWrap = new THREE.Group();
    if (entryMeta?.forwardYaw) {
      yawWrap.rotation.y = entryMeta.forwardYaw;
    }
    yawWrap.add(clone);

    const box = new THREE.Box3().setFromObject(yawWrap);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const s = targetSize / maxDim;
    yawWrap.scale.setScalar(s);

    const box2 = new THREE.Box3().setFromObject(yawWrap);
    const center = new THREE.Vector3();
    const scaledSize = new THREE.Vector3();
    box2.getCenter(center);
    box2.getSize(scaledSize);
    yawWrap.position.x -= center.x;
    yawWrap.position.z -= center.z;
    yawWrap.position.y -= box2.min.y;

    wrapper.remove(fallbackMesh);
    wrapper.add(yawWrap);
    wrapper.userData.bodyHeight = scaledSize.y;
    wrapper.userData.bodyWidth = Math.max(scaledSize.x, scaledSize.z);
    wrapper.userData.rightHandBone = rightHandBone;
    wrapper.userData.leftHandBone = leftHandBone;
    wrapper.userData.modelScale = s;

    if (hasAnims) {
      const mixer = new THREE.AnimationMixer(clone);
      if (mixerList) mixerList.push(mixer);
      const actionMap = new Map<string, THREE.AnimationAction>();
      let currentAction: THREE.AnimationAction | null = null;
      let currentKey = '';

      const playAnimFn = (wanted: string) => {
        const wLow = wanted.toLowerCase();
        const isOneShot = wLow === 'attack' || wLow === 'slash' || wLow === 'die' || wLow === 'death';
        const clip =
          findBestAnimationClip(proto.animations, wanted) ||
          findBestAnimationClip(proto.animations, 'idle') ||
          proto.animations[0];
        if (!clip) return;
        const key = clip.name;
        if (key === currentKey && currentAction?.isRunning() && !isOneShot) return;
        let nextAction = actionMap.get(key);
        if (!nextAction) {
          nextAction = mixer.clipAction(clip);
          if (wLow === 'die' || wLow === 'death') {
            nextAction.setLoop(THREE.LoopOnce, 1);
            nextAction.clampWhenFinished = true;
          } else if (wLow === 'attack' || wLow === 'slash') {
            nextAction.setLoop(THREE.LoopOnce, 1);
            nextAction.clampWhenFinished = false;
          }
          actionMap.set(key, nextAction);
        }
        if (currentAction && currentAction !== nextAction) {
          currentAction.fadeOut(0.14);
        }
        nextAction.reset().fadeIn(0.12).play();
        currentAction = nextAction;
        currentKey = key;
      };

      wrapper.userData.mixer = mixer;
      wrapper.userData.animClips = proto.animations.map((c) => c.name);
      wrapper.userData.playAnim = playAnimFn;
      playAnimFn(String(wrapper.userData.desiredAnim || defaultAnim));
    }
  });
}

function makeFallbackBox(w: number, h: number, d: number, color: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15 })
  );
  m.position.y = h / 2;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

interface SkyTheme {
  bg: number;
  fog: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  sunColor: number;
  sunIntensity: number;
  stars: boolean;
}

const SKY_THEMES: Record<string, SkyTheme> = {
  day: {
    bg: 0x7dd3fc,
    fog: 0xbae6fd,
    fogDensity: 0.009,
    hemiSky: 0xffffff,
    hemiGround: 0x3f6212,
    sunColor: 0xfffbeb,
    sunIntensity: 1.55,
    stars: false,
  },
  sunset: {
    bg: 0xfb923c,
    fog: 0xfdba74,
    fogDensity: 0.011,
    hemiSky: 0xfef3c7,
    hemiGround: 0x451a03,
    sunColor: 0xfed7aa,
    sunIntensity: 1.45,
    stars: false,
  },
  night: {
    bg: 0x0f172a,
    fog: 0x1e293b,
    fogDensity: 0.014,
    hemiSky: 0x93c5fd,
    hemiGround: 0x0f172a,
    sunColor: 0xbfdbfe,
    sunIntensity: 1.0,
    stars: true,
  },
  space: {
    bg: 0x050814,
    fog: 0x090d20,
    fogDensity: 0.008,
    hemiSky: 0xa5b4fc,
    hemiGround: 0x090d20,
    sunColor: 0xe0e7ff,
    sunIntensity: 1.35,
    stars: true,
  },
  cyber: {
    bg: 0x081c15,
    fog: 0x0d281f,
    fogDensity: 0.013,
    hemiSky: 0x4ade80,
    hemiGround: 0x052e16,
    sunColor: 0x86efac,
    sunIntensity: 1.35,
    stars: true,
  },
  winter: {
    bg: 0xcfe8f7,
    fog: 0xe0f2fe,
    fogDensity: 0.01,
    hemiSky: 0xffffff,
    hemiGround: 0x94a3b8,
    sunColor: 0xf8fafc,
    sunIntensity: 1.4,
    stars: false,
  },
  lava: {
    bg: 0x2a0f0d,
    fog: 0x451a14,
    fogDensity: 0.015,
    hemiSky: 0xfca5a5,
    hemiGround: 0x450a0a,
    sunColor: 0xfb923c,
    sunIntensity: 1.4,
    stars: false,
  },
};

export const ThreeGameStage: React.FC<ThreeGameStageProps> = ({
  title,
  config,
  achievements = [],
  onUnlockAchievement,
  onWin,
  onVoiceEdit,
  fullscreen = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const onUnlockRef = useRef(onUnlockAchievement);
  onUnlockRef.current = onUnlockAchievement;
  const onWinRef = useRef(onWin);
  onWinRef.current = onWin;
  const achRef = useRef(achievements);
  achRef.current = achievements;
  const unlockedRef = useRef(new Set<string>());
  const keysRef = useRef<Record<string, boolean>>({});
  const cameraToggleRef = useRef<(() => void) | null>(null);
  const actionTriggerRef = useRef<(() => void) | null>(null);
  const blockPlaceTriggerRef = useRef<(() => void) | null>(null);

  const [runSeed, setRunSeed] = useState(1);
  const [camViewLabel, setCamViewLabel] = useState<'3P' | '1P'>(
    config.cameraMode === 'first_person' ? '1P' : '3P'
  );
  const [hud, setHud] = useState({
    score: 0,
    hp: config.physics?.playerHp ?? 5,
    progress: 0,
    label: config.subtitle || '3D мир Three.js',
  });
  const [dialogueBanner, setDialogueBanner] = useState<{ speaker: string; text: string } | null>(null);
  const [achToast, setAchToast] = useState<AchievementDef | null>(null);
  const [outcome, setOutcome] = useState<{ kind: 'win' | 'lose'; score: number; message: string } | null>(null);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [forceDeclarative, setForceDeclarative] = useState(false);
  const [radarActive, setRadarActive] = useState(false);
  const [crosshairActive, setCrosshairActive] = useState(false);
  const [showBrief, setShowBrief] = useState(false);

  const fireAch = (ach: AchievementDef) => {
    if (unlockedRef.current.has(ach.id)) return;
    unlockedRef.current.add(ach.id);
    setAchToast(ach);
    window.setTimeout(() => {
      setAchToast((cur) => (cur?.id === ach.id ? null : cur));
    }, 3000);
    onUnlockRef.current?.(ach);
  };

  const configKey = useMemo(() => JSON.stringify(config), [config]);

  useEffect(() => {
    setOutcome(null);
    setScriptError(null);
    setForceDeclarative(false);
    setRadarActive(false);
    setCrosshairActive(false);
    unlockedRef.current.clear();
    setCamViewLabel(config.cameraMode === 'first_person' ? '1P' : '3P');
    setHud({
      score: 0,
      hp: config.physics?.playerHp ?? 5,
      progress: 0,
      label: config.subtitle || '3D мир',
    });
  }, [configKey]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const skyTheme = SKY_THEMES[config.skyPreset] || SKY_THEMES.day;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(skyTheme.bg);
    scene.fog = new THREE.FogExp2(skyTheme.fog, skyTheme.fogDensity);

    const width = Math.max(320, container.clientWidth || 800);
    const height = Math.max(240, container.clientHeight || 480);
    const camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 320);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Освещение
    const hemi = new THREE.HemisphereLight(skyTheme.hemiSky, skyTheme.hemiGround, 0.85);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(skyTheme.sunColor, skyTheme.sunIntensity);
    sun.position.set(22, 36, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 140;
    sun.shadow.camera.left = -36;
    sun.shadow.camera.right = 36;
    sun.shadow.camera.top = 36;
    sun.shadow.camera.bottom = -36;
    scene.add(sun);
    scene.add(sun.target);

    // Звёздное небо или облака
    if (skyTheme.stars) {
      const starGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(550 * 3);
      for (let i = 0; i < 550; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 260;
        positions[i * 3 + 1] = 15 + Math.random() * 110;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 320;
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const starMat = new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.75, transparent: true, opacity: 0.85 });
      scene.add(new THREE.Points(starGeo, starMat));
    } else {
      const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.85 });
      for (let i = 0; i < 10; i++) {
        const cg = new THREE.Group();
        for (let b = 0; b < 3; b++) {
          const puff = new THREE.Mesh(new THREE.BoxGeometry(4.5 - b * 0.6, 1.4, 3.0), cloudMat);
          puff.position.set((b - 1) * 2.2, b === 1 ? 0.5 : 0, 0);
          cg.add(puff);
        }
        cg.position.set((i - 5) * 18 + (i % 2) * 5, 24 + (i % 3) * 4, -i * 22);
        scene.add(cg);
      }
    }

    const genre = config.genre || 'obby3d';
    const localMixers: THREE.AnimationMixer[] = [];
    const attachModelScoped = (
      wrapper: THREE.Group,
      modelId: string,
      targetSize: number,
      fallbackMesh: THREE.Object3D,
      defaultAnim = 'idle'
    ) => normalizeAndAttachModel(wrapper, modelId, targetSize, fallbackMesh, localMixers, defaultAnim);

    const setNormalizedKey = (e: KeyboardEvent, down: boolean) => {
      const k = e.key.toLowerCase();
      keysRef.current[k] = down;
      keysRef.current[e.code] = down;
      keysRef.current[e.code.toLowerCase()] = down;
      const codeMap: Record<string, string> = {
        KeyW: 'w',
        KeyA: 'a',
        KeyS: 's',
        KeyD: 'd',
        KeyE: 'e',
        KeyQ: 'q',
        KeyR: 'r',
        KeyF: 'f',
        KeyJ: 'j',
        KeyV: 'v',
        KeyB: 'b',
        ArrowUp: 'arrowup',
        ArrowDown: 'arrowdown',
        ArrowLeft: 'arrowleft',
        ArrowRight: 'arrowright',
      };
      const mapped = codeMap[e.code];
      if (mapped) keysRef.current[mapped] = down;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        keysRef.current.shift = down;
        keysRef.current.Shift = down;
      }
      if (e.code === 'Space' || k === ' ') {
        keysRef.current[' '] = down;
        keysRef.current.space = down;
        keysRef.current.Space = down;
      }
    };

    // Если ГигаЧат сгенерировал кастомный 3D-скрипт Sber3D JS (`code3d`), запускаем его напрямую на Three.js
    const customCode3d = !forceDeclarative ? config.code3d?.trim() : '';
    if (customCode3d && customCode3d.length >= 20) {
      let endedCustom = false;
      const mouseState = {
        down: false,
        leftDown: false,
        rightDown: false,
        clicked: false,
        rightClicked: false,
        x: 0,
        y: 0,
        dx: 0,
        dy: 0,
      };
      const customRunner = createSber3dApi({
        scene,
        camera,
        renderer,
        hemi,
        sun,
        skyThemes: SKY_THEMES,
        keysRef,
        mouse: mouseState,
        getTexture: getCachedTexture,
        attachModel: (grp, mid, sz, fb, anim) => attachModelScoped(grp, mid, sz, fb, anim || 'idle'),
        getRadarCanvas: () => radarCanvasRef.current,
        setRadarActive,
        setCrosshairActive,
        setHud,
        showDialogue: (speaker, text) => {
          setDialogueBanner({ speaker, text });
          window.setTimeout(() => {
            setDialogueBanner((cur) => (cur?.text === text ? null : cur));
          }, 4200);
        },
        unlockAchievement: (idOrTitle) => {
          const hit =
            achRef.current.find((a) => a.id === idOrTitle || a.title === idOrTitle) || achRef.current[0];
          if (hit) fireAch(hit);
        },
        finishGame: (won, message, finalScore = 0) => {
          if (endedCustom) return;
          endedCustom = true;
          if (won) {
            soundFx.win();
            const winAch = achRef.current[achRef.current.length - 1];
            if (winAch) fireAch(winAch);
            setOutcome({ kind: 'win', score: finalScore, message });
            onWinRef.current?.(finalScore);
          } else {
            soundFx.lose();
            setOutcome({ kind: 'lose', score: finalScore, message });
          }
        },
      });

      const domElCustom = renderer.domElement;
      const onKeyDownC = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        const k = e.key.toLowerCase();
        setNormalizedKey(e, true);
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k) || e.code === 'Space') {
          e.preventDefault();
        }
      };
      const onKeyUpC = (e: KeyboardEvent) => {
        setNormalizedKey(e, false);
      };
      const onPtrDownC = (e: PointerEvent) => {
        mouseState.down = true;
        if (e.button === 2) {
          mouseState.rightDown = true;
          mouseState.rightClicked = true;
        } else {
          mouseState.leftDown = true;
          mouseState.clicked = true;
        }
        mouseState.x = e.clientX;
        mouseState.y = e.clientY;
      };
      const onPtrMoveC = (e: PointerEvent) => {
        const stepDx = mouseState.x ? e.clientX - mouseState.x : e.movementX || 0;
        const stepDy = mouseState.y ? e.clientY - mouseState.y : e.movementY || 0;
        mouseState.dx += stepDx;
        mouseState.dy += stepDy;
        mouseState.x = e.clientX;
        mouseState.y = e.clientY;
      };
      const onPtrUpC = (e: PointerEvent) => {
        if (e.button === 2) mouseState.rightDown = false;
        else mouseState.leftDown = false;
        mouseState.down = mouseState.leftDown || mouseState.rightDown;
      };
      const onContextMenuC = (e: MouseEvent) => e.preventDefault();
      const onResizeC = () => {
        if (!container) return;
        const w = Math.max(320, container.clientWidth);
        const h = Math.max(240, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };

      window.addEventListener('keydown', onKeyDownC);
      window.addEventListener('keyup', onKeyUpC);
      domElCustom.addEventListener('pointerdown', onPtrDownC);
      domElCustom.addEventListener('contextmenu', onContextMenuC);
      window.addEventListener('pointermove', onPtrMoveC);
      window.addEventListener('pointerup', onPtrUpC);
      window.addEventListener('resize', onResizeC);
      const roC = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResizeC) : null;
      roC?.observe(container);

      let rafCustom = 0;
      let prevC = performance.now();
      let runtimeFailed = false;

      try {
        const compiled = compileSber3dScript(customCode3d);
        compiled.init?.(customRunner.api);
      } catch (err) {
        runtimeFailed = true;
        setScriptError(err instanceof Error ? err.message : 'Ошибка инициализации 3D-скрипта');
      }

      const loopCustom = (now: number) => {
        rafCustom = requestAnimationFrame(loopCustom);
        const dt = Math.min(0.05, Math.max(0.001, (now - prevC) / 1000));
        prevC = now;
        if (!endedCustom && !runtimeFailed) {
          for (const m of localMixers) m.update(dt);
          try {
            customRunner.step(dt);
          } catch (err) {
            runtimeFailed = true;
            setScriptError(err instanceof Error ? err.message : 'Ошибка выполнения 3D-скрипта');
          }
        }
        mouseState.dx = 0;
        mouseState.dy = 0;
        mouseState.clicked = false;
        mouseState.rightClicked = false;
        renderer.render(scene, camera);
      };
      rafCustom = requestAnimationFrame(loopCustom);

      return () => {
        cancelAnimationFrame(rafCustom);
        roC?.disconnect();
        window.removeEventListener('keydown', onKeyDownC);
        window.removeEventListener('keyup', onKeyUpC);
        window.removeEventListener('pointermove', onPtrMoveC);
        window.removeEventListener('pointerup', onPtrUpC);
        window.removeEventListener('resize', onResizeC);
        domElCustom.removeEventListener('pointerdown', onPtrDownC);
        domElCustom.removeEventListener('contextmenu', onContextMenuC);
        renderer.dispose();
      };
    }

    const phys = {
      gravity: config.physics?.gravity ?? 24,
      jumpForce: config.physics?.jumpForce ?? 10.8,
      moveSpeed: config.physics?.moveSpeed ?? 8.8,
      playerHp: config.physics?.playerHp ?? 5,
    };

    // Пол / окружение
    const groundTexId = config.groundTexture || 'tex-grass';
    const wallTexId = config.wallTexture || 'tex-brick-castle';
    const targetDist = config.targetDistance ?? 260;

    if (genre === 'obby3d') {
      const voidFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(360, 360),
        new THREE.MeshStandardMaterial({
          map: getCachedTexture(groundTexId, 28, 28) ?? undefined,
          color: groundTexId.includes('lava') ? 0xff4500 : 0x334155,
          roughness: 0.8,
          emissive: groundTexId.includes('lava') ? 0x991b1b : 0x0f172a,
          emissiveIntensity: 0.45,
        })
      );
      voidFloor.rotation.x = -Math.PI / 2;
      voidFloor.position.y = -6.5;
      voidFloor.receiveShadow = true;
      scene.add(voidFloor);
    } else if (genre === 'racing3d' || genre === 'runner3d') {
      const sideTex = getCachedTexture(config.skyPreset === 'winter' ? 'tex-snow' : 'tex-grass', 36, 60);
      const sidePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(240, targetDist + 180),
        new THREE.MeshStandardMaterial({ map: sideTex ?? undefined, color: sideTex ? 0xffffff : 0x166534, roughness: 0.9 })
      );
      sidePlane.rotation.x = -Math.PI / 2;
      sidePlane.position.set(0, -0.05, -targetDist / 2);
      sidePlane.receiveShadow = true;
      scene.add(sidePlane);

      const roadW = genre === 'racing3d' ? 13.5 : 10.5;
      const roadTex = getCachedTexture(genre === 'racing3d' ? 'tex-asphalt' : groundTexId, 2, Math.round(targetDist / 6));
      const roadMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(roadW, targetDist + 90),
        new THREE.MeshStandardMaterial({ map: roadTex ?? undefined, color: roadTex ? 0xffffff : 0x1e293b, roughness: 0.75 })
      );
      roadMesh.rotation.x = -Math.PI / 2;
      roadMesh.position.set(0, 0.0, -targetDist / 2);
      roadMesh.receiveShadow = true;
      scene.add(roadMesh);

      // Бордюры и разметка
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.65 });
      for (let z = 6; z > -targetDist - 10; z -= 8) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 3.8), stripeMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(genre === 'racing3d' ? 0 : -1.5, 0.02, z);
        scene.add(dash);
        if (genre === 'runner3d') {
          const dash2 = dash.clone();
          dash2.position.set(1.5, 0.02, z);
          scene.add(dash2);
        }
        const curbCol = Math.abs(Math.floor(z / 8)) % 2 === 0 ? 0xef4444 : 0xf8fafc;
        const curbMat = new THREE.MeshStandardMaterial({ color: curbCol, roughness: 0.6 });
        const cL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 7.8), curbMat);
        cL.position.set(-roadW / 2 - 0.3, 0.17, z);
        const cR = cL.clone();
        cR.position.x = roadW / 2 + 0.3;
        scene.add(cL, cR);
      }

      // Декорации вдоль дороги
      const sideProps = config.propModels?.length ? config.propModels : ['m3d-tree-pine', 'm3d-building-city'];
      for (let i = 0; i < 22; i++) {
        const z = -i * (targetDist / 20);
        const side = i % 2 === 0 ? -1 : 1;
        const propId = sideProps[i % sideProps.length];
        const propGrp = new THREE.Group();
        propGrp.position.set(side * (roadW / 2 + 4.5 + (i % 3) * 2.5), 0, z);
        normalizeAndAttachModel(propGrp, propId, propId.includes('building') ? 6.5 : 4.0, makeFallbackBox(1.5, 3, 1.5, 0x22c55e));
        scene.add(propGrp);
      }

      // Финишная арка
      const finishTex = getCachedTexture('tex-checker-finish', 4, 1);
      const finishBar = new THREE.Mesh(
        new THREE.BoxGeometry(roadW + 1, 1.4, 1.2),
        new THREE.MeshStandardMaterial({ map: finishTex ?? undefined, color: 0xffffff })
      );
      finishBar.position.set(0, 4.6, -targetDist);
      const pL = makeFallbackBox(0.8, 5.2, 0.8, 0x21a038);
      pL.position.set(-roadW / 2 - 0.3, 2.6, -targetDist);
      const pR = pL.clone();
      pR.position.x = roadW / 2 + 0.3;
      scene.add(finishBar, pL, pR);
    } else if (genre === 'space3d') {
      // Далёкие планеты на фоне
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(16, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.7 })
      );
      planet.position.set(-48, 22, -160);
      const planet2 = new THREE.Mesh(
        new THREE.SphereGeometry(11, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.7 })
      );
      planet2.position.set(52, 16, -190);
      scene.add(planet, planet2);
    } else {
      // Арена (shooter3d / craft3d)
      const arenaHalf = 32;
      const floorTex = getCachedTexture(groundTexId, 16, 16);
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(arenaHalf * 2, arenaHalf * 2),
        new THREE.MeshStandardMaterial({ map: floorTex ?? undefined, color: floorTex ? 0xffffff : 0x334155, roughness: 0.85 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      const wallTex = getCachedTexture(wallTexId, 12, 1);
      const wallMat = new THREE.MeshStandardMaterial({ map: wallTex ?? undefined, color: wallTex ? 0xffffff : 0x475569, roughness: 0.75 });
      const wallSpecs: Array<[number, number, number, number]> = [
        [0, -arenaHalf, arenaHalf * 2, 1.5],
        [0, arenaHalf, arenaHalf * 2, 1.5],
        [-arenaHalf, 0, 1.5, arenaHalf * 2],
        [arenaHalf, 0, 1.5, arenaHalf * 2],
      ];
      for (const [wx, wz, ww, wd] of wallSpecs) {
        const wm = new THREE.Mesh(new THREE.BoxGeometry(ww, 4.2, wd), wallMat);
        wm.position.set(wx, 2.1, wz);
        wm.castShadow = true;
        wm.receiveShadow = true;
        scene.add(wm);
      }
    }

    // Игрок
    const playerGrp = new THREE.Group();
    const heroSize = genre === 'racing3d' ? 2.8 : genre === 'space3d' ? 2.6 : 1.9;
    attachModelScoped(
      playerGrp,
      config.heroModel || 'm3d-hero-platformer',
      heroSize,
      makeFallbackBox(1.1, 1.8, 1.1, 0x21a038),
      genre === 'runner3d' ? 'run' : 'idle'
    );
    const startPos = genre === 'space3d' ? new THREE.Vector3(0, 4, 0) : new THREE.Vector3(0, 1.5, 0);
    if (genre === 'obby3d' && config.platforms?.length) {
      const p0 = config.platforms[0];
      startPos.set(p0.x, p0.y + p0.h / 2 + 0.1, p0.z);
    } else if (genre === 'racing3d' || genre === 'runner3d' || genre === 'shooter3d' || genre === 'craft3d') {
      startPos.set(0, 0, genre === 'shooter3d' ? 14 : 0);
    }
    playerGrp.position.copy(startPos);
    scene.add(playerGrp);

    // Оружие от 1-го лица для shooter3d
    const fpWeaponGrp = new THREE.Group();
    normalizeAndAttachModel(fpWeaponGrp, 'm3d-blaster', 0.55, makeFallbackBox(0.14, 0.14, 0.45, 0x38bdf8));
    fpWeaponGrp.position.set(0.32, -0.26, -0.52);
    fpWeaponGrp.rotation.y = Math.PI;
    fpWeaponGrp.visible = false;
    camera.add(fpWeaponGrp);
    scene.add(camera);

    // Платформы (obby3d)
    interface RuntimePlatform {
      mesh: THREE.Mesh;
      baseX: number;
      baseY: number;
      baseZ: number;
      x: number;
      y: number;
      z: number;
      prevX: number;
      prevY: number;
      prevZ: number;
      w: number;
      h: number;
      d: number;
      kind: string;
      moveAxis: 'x' | 'y' | 'z';
      moveRange: number;
      moveSpeed: number;
      activated?: boolean;
    }
    const platforms: RuntimePlatform[] = [];
    for (const p of config.platforms || []) {
      const pKind = p.kind || 'solid';
      const pTex = getCachedTexture(
        p.tex || (pKind === 'goal' ? 'tex-checker-finish' : pKind === 'bounce' ? 'tex-candy-stripes' : groundTexId),
        Math.max(1, Math.round(p.w / 3)),
        Math.max(1, Math.round(p.d / 3))
      );
      const col =
        pKind === 'goal'
          ? 0xfacc15
          : pKind === 'checkpoint'
            ? 0x38bdf8
            : pKind === 'bounce'
              ? 0xf472b6
              : pKind === 'hazard'
                ? 0xef4444
                : pKind === 'moving'
                  ? 0x4ade80
                  : 0xffffff;
      const mat = new THREE.MeshStandardMaterial({
        map: pTex ?? undefined,
        color: pTex && pKind === 'solid' ? 0xffffff : col,
        roughness: 0.65,
        emissive: pKind === 'goal' ? 0x854d0e : pKind === 'moving' ? 0x14532d : 0x000000,
        emissiveIntensity: 0.35,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), mat);
      mesh.position.set(p.x, p.y, p.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      if (pKind === 'bounce') {
        const sp = new THREE.Group();
        sp.position.set(p.x, p.y + p.h / 2, p.z);
        normalizeAndAttachModel(sp, 'm3d-spring', 1.4, makeFallbackBox(1.1, 0.5, 1.1, 0xf472b6));
        scene.add(sp);
      } else if (pKind === 'checkpoint' || pKind === 'goal') {
        const fl = new THREE.Group();
        fl.position.set(p.x, p.y + p.h / 2, p.z);
        normalizeAndAttachModel(fl, pKind === 'goal' ? (config.goalModel || 'm3d-flag') : 'm3d-flag', 2.4, makeFallbackBox(0.3, 2, 0.3, 0x22c55e));
        scene.add(fl);
        if (pKind === 'goal') {
          const portal = new THREE.Mesh(
            new THREE.TorusGeometry(2.1, 0.2, 12, 32),
            new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 0.85 })
          );
          portal.position.set(p.x, p.y + p.h / 2 + 2.1, p.z);
          scene.add(portal);
        }
      }

      platforms.push({
        mesh,
        baseX: p.x,
        baseY: p.y,
        baseZ: p.z,
        x: p.x,
        y: p.y,
        z: p.z,
        prevX: p.x,
        prevY: p.y,
        prevZ: p.z,
        w: p.w,
        h: p.h,
        d: p.d,
        kind: pKind,
        moveAxis: p.moveAxis || 'x',
        moveRange: p.moveRange ?? 3.0,
        moveSpeed: p.moveSpeed ?? 1.4,
      });
    }

    // Препятствия / стены / укрытия / блоки крафта
    interface RuntimeObstacle {
      mesh: THREE.Object3D;
      x: number;
      y: number;
      z: number;
      w: number;
      h: number;
      d: number;
      kind: string;
      solid: boolean;
      breakable: boolean;
      hp: number;
    }
    const obstacles: RuntimeObstacle[] = [];
    for (const o of config.obstacles || []) {
      const ow = o.w ?? 2.0;
      const oh = o.h ?? 2.0;
      const od = o.d ?? 2.0;
      const okind = o.kind || 'crate';
      let obj3d: THREE.Object3D;
      if (okind === 'ring') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(ow * 0.75, 0.25, 10, 28),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7 })
        );
        ring.position.set(o.x, o.y, o.z);
        obj3d = ring;
      } else if (o.model && okind !== 'wall') {
        const grp = new THREE.Group();
        grp.position.set(o.x, o.y, o.z);
        normalizeAndAttachModel(grp, o.model, Math.max(ow, oh, od), makeFallbackBox(ow, oh, od, 0x94a3b8));
        obj3d = grp;
      } else {
        const oTex = getCachedTexture(o.tex || wallTexId, 1, 1);
        const boxMesh = new THREE.Mesh(
          new THREE.BoxGeometry(ow, oh, od),
          new THREE.MeshStandardMaterial({
            map: oTex ?? undefined,
            color: okind === 'hazard' ? 0xef4444 : oTex ? 0xffffff : 0x64748b,
            roughness: 0.75,
          })
        );
        boxMesh.position.set(o.x, o.y + oh / 2, o.z);
        boxMesh.castShadow = true;
        boxMesh.receiveShadow = true;
        obj3d = boxMesh;
      }
      scene.add(obj3d);
      obstacles.push({
        mesh: obj3d,
        x: o.x,
        y: o.y,
        z: o.z,
        w: ow,
        h: oh,
        d: od,
        kind: okind,
        solid: okind !== 'ring' && okind !== 'hazard',
        breakable: genre === 'craft3d' && okind === 'crate',
        hp: 2,
      });
    }

    // Собираемые предметы
    interface RuntimeCollectible {
      mesh: THREE.Group;
      x: number;
      y: number;
      z: number;
      kind: string;
      value: number;
      collected: boolean;
    }
    const collectibles: RuntimeCollectible[] = [];
    for (const c of config.collectibles || []) {
      const grp = new THREE.Group();
      grp.position.set(c.x, c.y, c.z);
      const mid =
        c.model ||
        (c.kind === 'medkit'
          ? 'm3d-heart'
          : c.kind === 'star' || c.kind === 'nitro'
            ? 'm3d-star'
            : c.kind === 'jewel'
              ? 'm3d-jewel'
              : c.kind === 'key'
                ? 'm3d-key'
                : config.collectibleModel || 'm3d-coin');
      normalizeAndAttachModel(grp, mid, 1.1, makeFallbackBox(0.7, 0.7, 0.7, 0xfacc15));
      scene.add(grp);
      collectibles.push({
        mesh: grp,
        x: c.x,
        y: c.y,
        z: c.z,
        kind: c.kind || 'coin',
        value: c.value ?? 25,
        collected: false,
      });
    }

    // Враги
    interface RuntimeEnemy {
      mesh: THREE.Group;
      x: number;
      y: number;
      z: number;
      baseX: number;
      baseZ: number;
      hp: number;
      maxHp: number;
      speed: number;
      behavior: string;
      boss: boolean;
      name: string;
      fireCd: number;
      alive: boolean;
    }
    const enemies: RuntimeEnemy[] = [];
    for (const e of config.enemies || []) {
      const grp = new THREE.Group();
      grp.position.set(e.x, e.y, e.z);
      const isBoss = Boolean(e.boss);
      const mid = e.model || (isBoss ? config.bossModel || 'm3d-enemy-orc' : config.enemyModel || 'm3d-enemy-flying');
      const sz = isBoss ? 3.2 : genre === 'racing3d' ? 2.7 : 1.95;
      attachModelScoped(grp, mid, sz, makeFallbackBox(sz * 0.6, sz, sz * 0.6, isBoss ? 0x991b1b : 0xef4444), 'walk');
      scene.add(grp);
      enemies.push({
        mesh: grp,
        x: e.x,
        y: e.y,
        z: e.z,
        baseX: e.x,
        baseZ: e.z,
        hp: e.hp ?? (isBoss ? 12 : 3),
        maxHp: e.hp ?? (isBoss ? 12 : 3),
        speed: e.speed ?? 4.2,
        behavior: e.behavior || 'chase',
        boss: isBoss,
        name: e.name || (isBoss ? 'Босс' : 'Противник'),
        fireCd: 1.0 + Math.random(),
        alive: true,
      });
    }

    // Снаряды и 3D-частицы
    interface Bullet3D {
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      life: number;
      fromEnemy: boolean;
    }
    interface Particle3D {
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      life: number;
      maxLife: number;
    }
    const bullets: Bullet3D[] = [];
    const particles: Particle3D[] = [];

    const spawnParticles = (pos: THREE.Vector3, colorHex: number, count = 10) => {
      const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      for (let i = 0; i < count; i++) {
        if (particles.length > 140) {
          const old = particles.shift();
          if (old) scene.remove(old.mesh);
        }
        const m = new THREE.Mesh(geo, mat);
        m.position.copy(pos);
        scene.add(m);
        particles.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 9,
          vy: 2 + Math.random() * 6,
          vz: (Math.random() - 0.5) * 9,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
        });
      }
    };

    const firePlayerShot = (dirVec?: THREE.Vector3) => {
      const forward = dirVec
        ? dirVec.clone().normalize()
        : new THREE.Vector3(-Math.sin(yaw), Math.sin(pitch) * 0.45, -Math.cos(yaw)).normalize();
      if (genre === 'space3d') forward.set(0, 0, -1);
      const bMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x4ade80 })
      );
      bMesh.position.set(playerGrp.position.x, playerGrp.position.y + 1.1, playerGrp.position.z);
      scene.add(bMesh);
      bullets.push({
        mesh: bMesh,
        vx: forward.x * 46,
        vy: forward.y * 46,
        vz: forward.z * 46,
        life: 1.8,
        fromEnemy: false,
      });
      soundFx.click();
    };

    // Игровое состояние
    let yaw = 0;
    let pitch = 0.28;
    let firstPerson = config.cameraMode === 'first_person';
    let vy = 0;
    let grounded = true;
    let jumpsLeft = 2;
    let coyoteT = 0;
    let hp = phys.playerHp;
    let score = 0;
    let invuln = 0;
    let shootCd = 0;
    let nitro = 100;
    let raceSpeed = 14;
    let runnerLane = 0; // -1, 0, 1
    let laneSwitchLock = 0;
    let checkpoint = startPos.clone();
    let ended = false;
    let bossDialogShown = false;
    let elapsed = 0;
    let lastHudSync = 0;

    const showDlg = (trigger: 'start' | 'mid' | 'boss' | 'win') => {
      const found = (config.dialogues || []).find((d) => d.trigger === trigger);
      if (found) {
        setDialogueBanner({ speaker: found.speaker, text: found.text });
        window.setTimeout(() => {
          setDialogueBanner((cur) => (cur?.text === found.text ? null : cur));
        }, 4200);
      }
    };
    showDlg('start');

    const finishGame = (won: boolean, message: string) => {
      if (ended) return;
      ended = true;
      if (won) {
        soundFx.win();
        showDlg('win');
        const winAch = achRef.current[achRef.current.length - 1];
        if (winAch) fireAch(winAch);
        setOutcome({ kind: 'win', score, message });
        onWinRef.current?.(score);
      } else {
        setOutcome({ kind: 'lose', score, message });
      }
    };

    // Размещение/разрушение блока в craft3d
    const triggerPrimaryAction = () => {
      if (ended) return;
      if (genre === 'shooter3d' || genre === 'space3d') {
        if (shootCd <= 0) {
          shootCd = 0.18;
          firePlayerShot();
        }
        return;
      }
      if (genre === 'craft3d') {
        // Ломаем ближайший блок перед игроком или атакуем врага
        const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const reachPos = playerGrp.position.clone().addScaledVector(fwd, 2.4);
        for (const en of enemies) {
          if (en.alive && en.mesh.position.distanceTo(reachPos) < 2.8) {
            en.hp -= 1;
            spawnParticles(en.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xf97316, 10);
            if (en.hp <= 0) {
              en.alive = false;
              en.mesh.visible = false;
              score += 50;
            }
            return;
          }
        }
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const ob = obstacles[i];
          if (ob.breakable && Math.hypot(ob.x - reachPos.x, ob.z - reachPos.z) < 2.6) {
            ob.hp -= 1;
            spawnParticles(new THREE.Vector3(ob.x, ob.y + 1, ob.z), 0x38bdf8, 12);
            if (ob.hp <= 0) {
              scene.remove(ob.mesh);
              obstacles.splice(i, 1);
              score += 35;
              soundFx.pickup();
            }
            return;
          }
        }
      }
    };

    const placeCraftBlock = () => {
      if (ended || genre !== 'craft3d') return;
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const bx = Math.round((playerGrp.position.x + fwd.x * 2.5) / 2) * 2;
      const bz = Math.round((playerGrp.position.z + fwd.z * 2.5) / 2) * 2;
      const tex = getCachedTexture('tex-vx-brick-red', 1, 1);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 1.9, 1.9),
        new THREE.MeshStandardMaterial({ map: tex ?? undefined, color: tex ? 0xffffff : 0xb45309 })
      );
      mesh.position.set(bx, 0.95, bz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      obstacles.push({
        mesh,
        x: bx,
        y: 0,
        z: bz,
        w: 1.9,
        h: 1.9,
        d: 1.9,
        kind: 'crate',
        solid: true,
        breakable: true,
        hp: 2,
      });
      soundFx.click();
    };

    actionTriggerRef.current = triggerPrimaryAction;
    blockPlaceTriggerRef.current = placeCraftBlock;
    cameraToggleRef.current = () => {
      firstPerson = !firstPerson;
      setCamViewLabel(firstPerson ? '1P' : '3P');
    };

    // Ввод с клавиатуры и мыши
    let dragging = false;
    let lastMouseX = 0;
    let lastMouseY = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      setNormalizedKey(e, true);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k) || e.code === 'Space') {
        e.preventDefault();
      }
      if ((e.code === 'Space' || k === ' ') && !e.repeat) {
        if (genre === 'obby3d' || genre === 'runner3d' || genre === 'craft3d' || genre === 'shooter3d') {
          if (grounded || coyoteT > 0 || (genre === 'obby3d' && jumpsLeft > 0)) {
            vy = phys.jumpForce;
            grounded = false;
            coyoteT = 0;
            jumpsLeft = Math.max(0, jumpsLeft - 1);
            soundFx.jump();
            spawnParticles(playerGrp.position, 0xe2e8f0, 5);
          } else if (genre === 'shooter3d') {
            triggerPrimaryAction();
          }
        } else if (genre === 'space3d') {
          triggerPrimaryAction();
        }
      }
      if (k === 'v' && !e.repeat) {
        cameraToggleRef.current?.();
      }
      if (k === 'b' && !e.repeat) {
        placeCraftBlock();
      }
      if (k === 'f' && !e.repeat) {
        triggerPrimaryAction();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      setNormalizedKey(e, false);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2) {
        placeCraftBlock();
        return;
      }
      dragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      if (genre === 'shooter3d' || genre === 'space3d' || genre === 'craft3d') {
        triggerPrimaryAction();
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      yaw -= dx * 0.0065;
      pitch = Math.max(-0.35, Math.min(0.95, pitch + dy * 0.0055));
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(container);

    // Главный игровой цикл
    let rafId = 0;
    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      elapsed += dt;
      for (const m of localMixers) m.update(dt);

      if (!ended) {
        if (invuln > 0) invuln -= dt;
        if (shootCd > 0) shootCd -= dt;
        if (laneSwitchLock > 0) laneSwitchLock -= dt;

        const ks = keysRef.current;
        const moveX = (ks.d || ks.arrowright ? 1 : 0) - (ks.a || ks.arrowleft ? 1 : 0);
        const moveZ = (ks.s || ks.arrowdown ? 1 : 0) - (ks.w || ks.arrowup ? 1 : 0);
        if (ks.q) yaw += 2.1 * dt;
        if (ks.e) yaw -= 2.1 * dt;

        // Анимация движущихся платформ
        for (const pl of platforms) {
          pl.prevX = pl.x;
          pl.prevY = pl.y;
          pl.prevZ = pl.z;
          if (pl.kind === 'moving') {
            const off = Math.sin(elapsed * pl.moveSpeed) * pl.moveRange;
            pl.x = pl.baseX + (pl.moveAxis === 'x' ? off : 0);
            pl.y = pl.baseY + (pl.moveAxis === 'y' ? off : 0);
            pl.z = pl.baseZ + (pl.moveAxis === 'z' ? off : 0);
            pl.mesh.position.set(pl.x, pl.y, pl.z);
          }
        }

        // Движение по жанру
        if (genre === 'racing3d') {
          const boost = (ks.Space || ks[' '] || ks.shift) && nitro > 4;
          const targetSpd = boost ? 34 : ks.w || ks.arrowup ? 24 : ks.s || ks.arrowdown ? 10 : 17;
          raceSpeed += (targetSpd - raceSpeed) * Math.min(1, dt * 4);
          if (boost) {
            nitro = Math.max(0, nitro - dt * 30);
            if (Math.random() < 0.5) {
              spawnParticles(playerGrp.position.clone().add(new THREE.Vector3(0, 0.5, 1.3)), 0x38bdf8, 2);
            }
          } else {
            nitro = Math.min(100, nitro + dt * 9);
          }
          playerGrp.position.x = Math.max(-5.6, Math.min(5.6, playerGrp.position.x + moveX * 11 * dt));
          playerGrp.position.z -= raceSpeed * dt;
          playerGrp.rotation.z = THREE.MathUtils.lerp(playerGrp.rotation.z, -moveX * 0.16, dt * 8);
          playerGrp.rotation.y = Math.PI;
          camera.fov = THREE.MathUtils.lerp(camera.fov, boost ? 74 : 62, dt * 6);
          camera.updateProjectionMatrix();

          if (playerGrp.position.z <= -targetDist) {
            score += 200;
            finishGame(true, 'Финишная черта пройдена! Вы чемпион 3D-заезда!');
          }
        } else if (genre === 'runner3d') {
          if (moveX !== 0 && laneSwitchLock <= 0) {
            runnerLane = Math.max(-1, Math.min(1, runnerLane + moveX));
            laneSwitchLock = 0.22;
          }
          const targetX = runnerLane * 3.0;
          playerGrp.position.x = THREE.MathUtils.lerp(playerGrp.position.x, targetX, dt * 12);
          playerGrp.position.z -= phys.moveSpeed * dt;
          vy -= phys.gravity * dt;
          playerGrp.position.y += vy * dt;
          if (playerGrp.position.y <= 0) {
            playerGrp.position.y = 0;
            vy = 0;
            grounded = true;
          }
          playerGrp.rotation.y = Math.PI;
          playModelAnimation(playerGrp, !grounded ? 'jump' : 'run');
          if (playerGrp.position.z <= -targetDist) {
            score += 180;
            finishGame(true, 'Трасса 3D-раннера пройдена!');
          }
        } else if (genre === 'space3d') {
          const spd = ks.shift ? phys.moveSpeed * 1.6 : phys.moveSpeed;
          playerGrp.position.x = Math.max(-15, Math.min(15, playerGrp.position.x + moveX * spd * dt));
          playerGrp.position.y = Math.max(1.2, Math.min(13, playerGrp.position.y - moveZ * spd * 0.75 * dt));
          playerGrp.position.z -= spd * 0.85 * dt;
          playerGrp.rotation.z = THREE.MathUtils.lerp(playerGrp.rotation.z, -moveX * 0.35, dt * 8);
          playerGrp.rotation.y = Math.PI;
          if ((ks.Space || ks[' ']) && shootCd <= 0) {
            shootCd = 0.18;
            firePlayerShot();
          }
        } else {
          // obby3d / shooter3d / craft3d
          const fwdX = -Math.sin(yaw);
          const fwdZ = -Math.cos(yaw);
          const rightX = Math.cos(yaw);
          const rightZ = -Math.sin(yaw);
          const wx = fwdX * -moveZ + rightX * moveX;
          const wz = fwdZ * -moveZ + rightZ * moveX;
          const len = Math.hypot(wx, wz);
          const runSpd = (ks.shift ? 1.35 : 1.0) * phys.moveSpeed;
          const vx = len > 0.01 ? (wx / len) * runSpd : 0;
          const vz = len > 0.01 ? (wz / len) * runSpd : 0;

          const prevX = playerGrp.position.x;
          const prevZ = playerGrp.position.z;
          playerGrp.position.x += vx * dt;
          playerGrp.position.z += vz * dt;

          if (genre === 'shooter3d' || genre === 'craft3d') {
            playerGrp.position.x = Math.max(-30, Math.min(30, playerGrp.position.x));
            playerGrp.position.z = Math.max(-30, Math.min(30, playerGrp.position.z));
          }

          // Коллизия с твёрдыми препятствиями (с достаточным зазором для 1P-камеры)
          for (const ob of obstacles) {
            if (!ob.solid) continue;
            const halfW = ob.w / 2 + 0.85;
            const halfD = ob.d / 2 + 0.85;
            if (
              playerGrp.position.y < ob.y + ob.h - 0.3 &&
              Math.abs(playerGrp.position.x - ob.x) < halfW &&
              Math.abs(playerGrp.position.z - ob.z) < halfD
            ) {
              playerGrp.position.x = prevX;
              playerGrp.position.z = prevZ;
              break;
            }
          }

          if (len > 0.05 && !firstPerson) {
            playerGrp.rotation.y = Math.atan2(vx, vz);
          } else if (firstPerson) {
            playerGrp.rotation.y = yaw + Math.PI;
          }

          // Гравитация и платформы
          const prevY = playerGrp.position.y;
          vy -= phys.gravity * dt;
          playerGrp.position.y += vy * dt;

          let onSupport = false;
          if (genre === 'obby3d') {
            for (const pl of platforms) {
              const topY = pl.y + pl.h / 2;
              const inXZ =
                Math.abs(playerGrp.position.x - pl.x) <= pl.w / 2 + 0.45 &&
                Math.abs(playerGrp.position.z - pl.z) <= pl.d / 2 + 0.45;
              if (inXZ && prevY >= topY - 0.35 && playerGrp.position.y <= topY + 0.08 && vy <= 0) {
                playerGrp.position.y = topY;
                vy = 0;
                onSupport = true;
                jumpsLeft = 2;
                if (pl.kind === 'moving') {
                  playerGrp.position.x += pl.x - pl.prevX;
                  playerGrp.position.y += pl.y - pl.prevY;
                  playerGrp.position.z += pl.z - pl.prevZ;
                } else if (pl.kind === 'bounce') {
                  vy = phys.jumpForce * 1.62;
                  onSupport = false;
                  soundFx.jump();
                  spawnParticles(playerGrp.position, 0xf472b6, 10);
                } else if (pl.kind === 'checkpoint' && !pl.activated) {
                  pl.activated = true;
                  checkpoint.set(pl.x, topY + 0.2, pl.z);
                  score += 40;
                  soundFx.pickup();
                } else if (pl.kind === 'hazard' && invuln <= 0) {
                  hp -= 1;
                  invuln = 1.0;
                  vy = phys.jumpForce * 0.8;
                  soundFx.hit();
                } else if (pl.kind === 'goal') {
                  score += 150;
                  finishGame(true, '3D-полоса препятствий пройдена!');
                }
              }
            }
            if (playerGrp.position.y < -5.2) {
              hp -= 1;
              soundFx.hit();
              if (hp <= 0) {
                finishGame(false, 'Падение в пропасть! Попробуй ещё раз.');
              } else {
                playerGrp.position.copy(checkpoint);
                vy = 0;
              }
            }
          } else {
            if (playerGrp.position.y <= 0) {
              playerGrp.position.y = 0;
              vy = 0;
              onSupport = true;
              jumpsLeft = 1;
            }
          }
          grounded = onSupport;
          coyoteT = onSupport ? 0.12 : Math.max(0, coyoteT - dt);
          playModelAnimation(
            playerGrp,
            !onSupport ? 'jump' : len > 0.05 ? (ks.shift ? 'run' : 'walk') : 'idle'
          );
        }

        // Коллизии с препятствиями-ловушками / кольцами / конусами
        for (const ob of obstacles) {
          if (ob.kind === 'saw' || ob.kind === 'hazard') {
            ob.mesh.rotation.y += 4.2 * dt;
          }
          const d = playerGrp.position.distanceTo(new THREE.Vector3(ob.x, ob.y + (ob.h || 1) / 2, ob.z));
          if (ob.kind === 'ring' && d < 2.6) {
            score += 45;
            ob.kind = 'ring_used';
            ob.mesh.visible = false;
            soundFx.pickup();
            spawnParticles(playerGrp.position, 0x38bdf8, 12);
          } else if (
            (ob.kind === 'hazard' || ((genre === 'racing3d' || genre === 'runner3d' || genre === 'space3d') && ob.kind !== 'ring_used')) &&
            d < (genre === 'racing3d' ? 1.8 : 1.35) &&
            invuln <= 0
          ) {
            hp -= 1;
            invuln = 0.95;
            if (genre === 'racing3d') raceSpeed = 8;
            soundFx.hit();
            spawnParticles(playerGrp.position, 0xef4444, 12);
            if (hp <= 0) {
              finishGame(false, 'Столкновение с препятствием! Попробуй ещё раз.');
            }
          }
        }

        // Собираемые предметы
        for (const c of collectibles) {
          if (c.collected) continue;
          c.mesh.rotation.y += 2.5 * dt;
          c.mesh.position.y = c.y + Math.sin(elapsed * 3.2 + c.x) * 0.22;
          if (playerGrp.position.distanceTo(c.mesh.position) < 2.0) {
            c.collected = true;
            c.mesh.visible = false;
            if (c.kind === 'medkit') {
              hp = Math.min(phys.playerHp + 2, hp + c.value);
            } else if (c.kind === 'nitro') {
              nitro = Math.min(100, nitro + 45);
              score += c.value;
            } else {
              score += c.value;
            }
            soundFx.pickup();
            spawnParticles(c.mesh.position, 0xfacc15, 10);
          }
        }

        // Враги и ИИ
        let aliveCount = 0;
        for (const en of enemies) {
          if (!en.alive) continue;
          aliveCount++;
          if (en.boss && !bossDialogShown && playerGrp.position.distanceTo(en.mesh.position) < 22) {
            bossDialogShown = true;
            showDlg('boss');
          }
          if (genre === 'racing3d') {
            en.z -= en.speed * dt;
            if (en.z < -targetDist) en.z = -10;
            en.mesh.position.set(en.x, en.y, en.z);
            en.mesh.rotation.y = Math.PI;
          } else {
            const dx = playerGrp.position.x - en.x;
            const dz = playerGrp.position.z - en.z;
            const dist = Math.hypot(dx, dz);
            if (en.behavior === 'patrol') {
              en.x = en.baseX + Math.sin(elapsed * 1.4) * 3.2;
              en.mesh.position.set(en.x, en.y, en.z);
              playModelAnimation(en.mesh, 'walk');
            } else if (dist > 3.5 && dist < 32 && en.behavior !== 'turret') {
              en.x += (dx / dist) * en.speed * dt;
              en.z += (dz / dist) * en.speed * dt;
              en.mesh.position.set(en.x, en.y, en.z);
              playModelAnimation(en.mesh, 'run');
            } else {
              playModelAnimation(en.mesh, dist < 5 ? 'attack' : 'idle');
            }
            en.mesh.rotation.y = Math.atan2(dx, dz);
            if ((en.behavior === 'shooter' || en.behavior === 'turret') && dist < 28) {
              en.fireCd -= dt;
              if (en.fireCd <= 0) {
                en.fireCd = en.boss ? 1.15 : 2.1;
                const dir = new THREE.Vector3(dx, playerGrp.position.y + 0.8 - (en.y + 1), dz).normalize();
                const bm = new THREE.Mesh(
                  new THREE.SphereGeometry(0.24, 8, 8),
                  new THREE.MeshBasicMaterial({ color: 0xfb7185 })
                );
                bm.position.set(en.x, en.y + 1.1, en.z);
                scene.add(bm);
                bullets.push({ mesh: bm, vx: dir.x * 20, vy: dir.y * 20, vz: dir.z * 20, life: 2.2, fromEnemy: true });
              }
            }
          }
          if (playerGrp.position.distanceTo(en.mesh.position) < (en.boss ? 2.1 : 1.55) && invuln <= 0) {
            hp -= 1;
            invuln = 0.95;
            soundFx.hit();
            spawnParticles(playerGrp.position, 0xef4444, 10);
            if (hp <= 0) finishGame(false, 'Герой потерял все HP!');
          }
        }

        // Пули
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.life -= dt;
          b.mesh.position.x += b.vx * dt;
          b.mesh.position.y += b.vy * dt;
          b.mesh.position.z += b.vz * dt;
          let remove = b.life <= 0;
          if (!remove && b.fromEnemy) {
            if (b.mesh.position.distanceTo(playerGrp.position.clone().add(new THREE.Vector3(0, 0.9, 0))) < 1.15 && invuln <= 0) {
              hp -= 1;
              invuln = 0.8;
              soundFx.hit();
              spawnParticles(playerGrp.position, 0xfb7185, 8);
              remove = true;
              if (hp <= 0) finishGame(false, 'Попадание вражеского лазера!');
            }
          } else if (!remove) {
            for (const en of enemies) {
              if (!en.alive) continue;
              if (b.mesh.position.distanceTo(en.mesh.position.clone().add(new THREE.Vector3(0, 1.0, 0))) < (en.boss ? 2.2 : 1.45)) {
                en.hp -= 1;
                remove = true;
                spawnParticles(b.mesh.position, 0x4ade80, 10);
                if (en.hp <= 0) {
                  en.alive = false;
                  en.mesh.visible = false;
                  score += en.boss ? 200 : 60;
                  soundFx.pickup();
                } else {
                  soundFx.hit();
                }
                break;
              }
            }
          }
          if (remove) {
            scene.remove(b.mesh);
            bullets.splice(i, 1);
          }
        }

        // Проверка условий победы для shooter3d / space3d / craft3d
        if ((genre === 'shooter3d' || genre === 'space3d') && enemies.length > 0 && aliveCount === 0) {
          finishGame(true, 'Все противники на 3D-арене повержены!');
        } else if (genre === 'craft3d' && score >= (config.targetScore ?? 220)) {
          finishGame(true, 'Цель добычи в 3D-мире достигнута!');
        } else if (genre === 'space3d' && enemies.length === 0 && playerGrp.position.z <= -targetDist) {
          finishGame(true, 'Космический сектор успешно пройден!');
        }

        // Достижение середины игры
        if (score >= 50 && achRef.current.length > 0) {
          fireAch(achRef.current[0]);
        }

        // Мигание при неуязвимости
        playerGrp.visible = !firstPerson && (invuln <= 0 || Math.floor(elapsed * 16) % 2 === 0);
        fpWeaponGrp.visible = firstPerson && genre === 'shooter3d';

        // Обновление камеры и солнца
        sun.position.set(playerGrp.position.x + 22, playerGrp.position.y + 36, playerGrp.position.z + 18);
        sun.target.position.copy(playerGrp.position);

        if (genre === 'racing3d' || genre === 'runner3d' || genre === 'space3d') {
          const desiredCam = new THREE.Vector3(
            playerGrp.position.x * 0.65,
            playerGrp.position.y + (genre === 'space3d' ? 3.2 : 4.2),
            playerGrp.position.z + (genre === 'space3d' ? 8.5 : 9.2)
          );
          camera.position.lerp(desiredCam, Math.min(1, dt * 8));
          camera.lookAt(playerGrp.position.x * 0.8, playerGrp.position.y + 1.2, playerGrp.position.z - 10);
        } else if (firstPerson) {
          playerGrp.visible = false;
          camera.position.set(playerGrp.position.x, playerGrp.position.y + 1.65, playerGrp.position.z);
          const lookTarget = new THREE.Vector3(
            playerGrp.position.x - Math.sin(yaw) * 10,
            playerGrp.position.y + 1.65 - Math.sin(pitch) * 4,
            playerGrp.position.z - Math.cos(yaw) * 10
          );
          camera.lookAt(lookTarget);
        } else {
          playerGrp.visible = true;
          const distCam = 8.4;
          const camX = playerGrp.position.x + Math.sin(yaw) * Math.cos(pitch) * distCam;
          const camY = playerGrp.position.y + 2.2 + Math.sin(pitch) * distCam;
          const camZ = playerGrp.position.z + Math.cos(yaw) * Math.cos(pitch) * distCam;
          camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 10));
          camera.lookAt(playerGrp.position.x, playerGrp.position.y + 1.3, playerGrp.position.z);
        }

        // Синхронизация HUD (10 раз/сек)
        if (elapsed - lastHudSync > 0.1) {
          lastHudSync = elapsed;
          let prog = 0;
          if (genre === 'racing3d' || genre === 'runner3d') {
            prog = Math.min(100, Math.max(0, Math.round((Math.abs(playerGrp.position.z) / targetDist) * 100)));
          } else if (genre === 'shooter3d' || genre === 'space3d') {
            const totalE = Math.max(1, enemies.length);
            prog = Math.round(((totalE - aliveCount) / totalE) * 100);
          } else if (genre === 'obby3d' && platforms.length > 1) {
            const goalP = platforms.find((p) => p.kind === 'goal') || platforms[platforms.length - 1];
            const totalD = Math.max(1, Math.hypot(goalP.x - startPos.x, goalP.z - startPos.z));
            const curD = Math.hypot(goalP.x - playerGrp.position.x, goalP.z - playerGrp.position.z);
            prog = Math.min(100, Math.max(0, Math.round((1 - curD / totalD) * 100)));
          } else {
            prog = Math.min(100, Math.round((score / Math.max(1, config.targetScore ?? 200)) * 100));
          }
          setHud({
            score,
            hp,
            progress: prog,
            label:
              genre === 'racing3d'
                ? `Скорость ${Math.round(raceSpeed * 8)} км/ч · Нитро ${Math.round(nitro)}%`
                : genre === 'shooter3d' || genre === 'space3d'
                  ? `Врагов осталось: ${aliveCount}`
                  : config.subtitle || '3D мир Three.js',
          });

          // Радар для shooter3d / craft3d
          const rCanvas = radarCanvasRef.current;
          if (rCanvas && (genre === 'shooter3d' || genre === 'craft3d')) {
            const rCtx = rCanvas.getContext('2d');
            if (rCtx) {
              rCtx.clearRect(0, 0, 96, 96);
              rCtx.fillStyle = 'rgba(10, 16, 13, 0.82)';
              rCtx.fillRect(0, 0, 96, 96);
              rCtx.strokeStyle = 'rgba(74, 222, 128, 0.5)';
              rCtx.strokeRect(1, 1, 94, 94);
              const toMap = (v: number) => 48 + (v / 32) * 44;
              rCtx.fillStyle = '#EF4444';
              for (const en of enemies) {
                if (!en.alive) continue;
                rCtx.fillRect(toMap(en.x) - 2, toMap(en.z) - 2, 4, 4);
              }
              rCtx.fillStyle = '#4ADE80';
              rCtx.beginPath();
              rCtx.arc(toMap(playerGrp.position.x), toMap(playerGrp.position.z), 3.2, 0, Math.PI * 2);
              rCtx.fill();
            }
          }
        }
      }

      // Частицы
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          scene.remove(pt.mesh);
          particles.splice(i, 1);
          continue;
        }
        pt.vy -= 14 * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.scale.setScalar(Math.max(0.1, pt.life / pt.maxLife));
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('contextmenu', onContextMenu);
      renderer.dispose();
    };
  }, [configKey, runSeed, forceDeclarative]);

  const holdKey = (key: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      keysRef.current[key] = true;
    },
    onPointerUp: () => {
      keysRef.current[key] = false;
    },
    onPointerLeave: () => {
      keysRef.current[key] = false;
    },
    onPointerCancel: () => {
      keysRef.current[key] = false;
    },
  });

  return (
    <div
      className={
        fullscreen
          ? 'w-full flex-1 min-h-0 flex flex-col gap-2'
          : 'w-full max-w-[920px] mx-auto space-y-2.5'
      }
    >
      {/* Верхний HUD */}
      <div className="shrink-0 rounded-[12px] bg-[#141A16] border border-[#26332C] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-white">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="px-2 py-0.5 rounded-[5px] bg-[#21A038]/25 border border-[#21A038]/50 text-[10.5px] font-bold text-[#86EFAC]">
            {config.code3d && !forceDeclarative ? '3D SBER-SCRIPT' : '3D THREE.JS'}
          </span>
          <span className="text-[13px] font-semibold text-[#64C47E]">{title}</span>
          <span className="font-mono-num text-[12px] px-2 py-0.5 rounded-[6px] bg-white/10">
            Очки: {hud.score}
          </span>
          <span className="font-mono-num text-[12px] px-2 py-0.5 rounded-[6px] bg-[#EF4444]/20 text-[#FCA5A5]">
            HP: {hud.hp}
          </span>
          <span className="font-mono-num text-[12px] px-2 py-0.5 rounded-[6px] bg-[#21A038]/25 text-[#86EFAC]">
            {hud.progress}%
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11.5px] text-[#A7B8AE] hidden md:inline truncate max-w-[230px]">
            {hud.label}
          </span>
          {(config.genre === 'obby3d' || config.genre === 'shooter3d' || config.genre === 'craft3d') && (
            <button
              type="button"
              onClick={() => cameraToggleRef.current?.()}
              className="h-7 px-2.5 rounded-[7px] bg-white/10 hover:bg-white/15 text-[11.5px] font-medium flex items-center gap-1 cursor-pointer"
              title="Переключить камеру (V)"
            >
              <Eye className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>{camViewLabel}</span>
            </button>
          )}
          {onVoiceEdit && (
            <button
              type="button"
              onClick={onVoiceEdit}
              className="h-7 px-2.5 rounded-[7px] bg-[#21A038]/20 hover:bg-[#21A038]/35 border border-[#21A038]/60 text-[11.5px] font-medium text-[#86EFAC] flex items-center gap-1 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-[#4ADE80]" />
              <span>Изменить голосом</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOutcome(null);
              setRunSeed((s) => s + 1);
            }}
            className="h-7 px-2.5 rounded-[7px] bg-[#21A038] hover:bg-[#198B2E] text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Заново</span>
          </button>
        </div>
      </div>

      {/* 3D WebGL сцена */}
      <div
        className={
          fullscreen
            ? 'relative w-full flex-1 min-h-[280px] rounded-[12px] overflow-hidden border border-[#2A3730] bg-[#0B1210] select-none'
            : 'relative w-full aspect-[5/3] rounded-[14px] overflow-hidden border border-[#2A3730] bg-[#0B1210] select-none'
        }
      >
        <div ref={mountRef} className="w-full h-full cursor-crosshair" />

        {/* Прицел для шутера / крафта / FPS code3d */}
        {(crosshairActive || config.genre === 'shooter3d' || config.genre === 'craft3d') && !outcome && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-4 h-4 rounded-full border-2 border-[#4ADE80]/80 flex items-center justify-center">
              <div className="w-1 h-1 rounded-full bg-[#4ADE80]" />
            </div>
          </div>
        )}

        {/* Радар для шутера / крафта / кастомного 3D-скрипта */}
        {(radarActive || config.genre === 'shooter3d' || config.genre === 'craft3d') && !outcome && (
          <canvas
            ref={radarCanvasRef}
            width={96}
            height={96}
            className="pointer-events-none absolute top-3 left-3 w-20 h-20 rounded-[8px] border border-[#21A038]/50"
          />
        )}

        {scriptError && (
          <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center p-6 text-center text-white space-y-3 z-40">
            <div className="text-[16px] font-bold text-[#FCA5A5]">Ошибка 3D-скрипта Sber3D</div>
            <div className="text-[12.5px] text-[#E2E8F0] max-w-md font-mono break-words bg-black/50 p-2.5 rounded-[8px] border border-white/10">
              {scriptError}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setScriptError(null);
                  setRunSeed((s) => s + 1);
                }}
                className="h-8 px-4 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-[12.5px] font-semibold cursor-pointer"
              >
                Перезапустить
              </button>
              <button
                type="button"
                onClick={() => {
                  setScriptError(null);
                  setForceDeclarative(true);
                }}
                className="h-8 px-4 rounded-full bg-white/15 hover:bg-white/25 text-[12.5px] font-medium cursor-pointer"
              >
                Открыть резервную 3D-сцену
              </button>
            </div>
          </div>
        )}

        {dialogueBanner && !outcome && (
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-10 rounded-[10px] bg-[#0B1210]/90 border border-[#21A038]/70 px-4 py-2.5 text-white shadow-lg">
            <div className="text-[11px] font-bold text-[#4ADE80]">{dialogueBanner.speaker}</div>
            <div className="text-[12.5px] text-[#E2E8F0]">{dialogueBanner.text}</div>
          </div>
        )}

        {achToast && !outcome && (
          <div className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-2.5 rounded-[10px] bg-[#141A16]/95 border border-[#21A038] px-3 py-2 shadow-xl">
            <span className="w-7 h-7 rounded-[6px] bg-[#21A038] text-white text-[13px] font-bold flex items-center justify-center shrink-0">
              ★
            </span>
            <div className="leading-tight">
              <div className="text-[10px] font-bold text-[#4ADE80] uppercase font-mono-num">
                Достижение · +{achToast.rewardCoins ?? 15} 🪙
              </div>
              <div className="text-[11.5px] font-semibold text-white">{achToast.title}</div>
            </div>
          </div>
        )}

        {outcome && (
          <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-6 text-center text-white space-y-3 z-30">
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center ${
                outcome.kind === 'win' ? 'bg-[#21A038]' : 'bg-[#DC2626]'
              }`}
            >
              <Trophy className="w-6 h-6" />
            </div>
            <div className="text-[20px] font-bold">
              {outcome.kind === 'win' ? '3D Победа!' : 'Попробуй ещё раз'}
            </div>
            <div className="text-[13.5px] text-[#D1FAE5]">{outcome.message}</div>
            <div className="font-mono-num text-[14px] font-semibold text-[#FACC15]">
              Итоговый счёт: {outcome.score}
            </div>
            <button
              type="button"
              onClick={() => {
                setOutcome(null);
                setRunSeed((s) => s + 1);
              }}
              className="h-9 px-5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Сыграть ещё
            </button>
          </div>
        )}
      </div>

      {/* Подсказки и сенсорные кнопки для телефона */}
      <div className="shrink-0 rounded-[12px] bg-[#141A16] border border-[#26332C] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-white">
        <span className="text-[11.5px] text-[#98A89D]">
          {config.controlsHint || 'WASD / Стрелки — движение, Пробел — прыжок/действие, мышь — обзор'}
        </span>
        {(config.mapDescription || config.uiDescription) && (
          <button
            type="button"
            onClick={() => setShowBrief((v) => !v)}
            className="h-7 px-2.5 rounded-[7px] bg-white/10 hover:bg-white/15 text-[11px] font-medium text-[#A7F3D0] flex items-center gap-1 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span>{showBrief ? 'Скрыть гид по карте' : 'Карта и HUD'}</span>
          </button>
        )}

        <div className="md:hidden flex items-center gap-1.5 select-none">
          <button type="button" {...holdKey('a')} className="h-9 w-10 rounded-[8px] bg-white/10 active:bg-[#21A038] font-bold text-[14px] cursor-pointer">
            ◀
          </button>
          <button type="button" {...holdKey('w')} className="h-9 px-3 rounded-[8px] bg-white/10 active:bg-[#21A038] text-[12px] font-semibold cursor-pointer">
            ▲
          </button>
          <button type="button" {...holdKey('s')} className="h-9 px-3 rounded-[8px] bg-white/10 active:bg-[#21A038] text-[12px] font-semibold cursor-pointer">
            ▼
          </button>
          <button type="button" {...holdKey('d')} className="h-9 w-10 rounded-[8px] bg-white/10 active:bg-[#21A038] font-bold text-[14px] cursor-pointer">
            ▶
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              if (config.genre === 'shooter3d' || config.genre === 'space3d' || config.genre === 'craft3d') {
                actionTriggerRef.current?.();
              } else {
                window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' }));
              }
            }}
            className="h-9 px-3.5 rounded-[8px] bg-[#21A038] active:bg-[#167C29] text-[12px] font-bold cursor-pointer ml-1"
          >
            {config.genre === 'racing3d' ? 'Нитро' : config.genre === 'shooter3d' ? 'Огонь' : 'Прыжок'}
          </button>
          {config.genre === 'craft3d' && (
            <button
              type="button"
              onClick={() => blockPlaceTriggerRef.current?.()}
              className="h-9 px-3 rounded-[8px] bg-[#0EA5E9] text-[12px] font-bold cursor-pointer"
            >
              Блок
            </button>
          )}
        </div>
      </div>

      {showBrief && (config.mapDescription || config.uiDescription) && (
        <div
          className={`shrink-0 rounded-[12px] bg-[#111915] border border-[#26332C] px-3.5 py-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px] text-[#D1FAE5] ${
            fullscreen ? 'max-h-[180px] overflow-y-auto dark-scrollbar' : ''
          }`}
        >
          {config.mapDescription && (
            <div className="space-y-1">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#4ADE80]">
                Описание 3D-карты и трассы
              </div>
              <p className="text-[#CBD5E1] leading-relaxed">{config.mapDescription}</p>
            </div>
          )}
          {config.uiDescription && (
            <div className="space-y-1">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#38BDF8]">
                Интерфейс и индикаторы HUD
              </div>
              <p className="text-[#CBD5E1] leading-relaxed">{config.uiDescription}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
