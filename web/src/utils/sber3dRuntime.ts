import * as THREE from 'three';
import { soundFx } from './soundFx';

export interface Sber3dSkyTheme {
  bg: number;
  fog: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  sunColor: number;
  sunIntensity: number;
  stars: boolean;
}

const UNSAFE_3D_PATTERNS: RegExp[] = [
  /\bfetch\s*\(/i,
  /\bXMLHttpRequest\b/i,
  /\bWebSocket\b/i,
  /\bwindow\s*\./i,
  /\bdocument\s*\./i,
  /\blocalStorage\b/i,
  /\bsessionStorage\b/i,
  /\beval\s*\(/i,
  /\bnew\s+Function\b/i,
  /<script/i,
  /\bimport\s*\(/i,
  /\bpostMessage\s*\(/i,
  /https?:\/\//i,
];

export function checkCode3dSafety(code: string): string | null {
  for (const re of UNSAFE_3D_PATTERNS) {
    if (re.test(code)) {
      return `Запрещённая конструкция в 3D-скрипте: ${re.source}`;
    }
  }
  return null;
}

export interface CompiledSber3dHooks {
  init: ((api: Record<string, unknown>) => void) | null;
  update: ((api: Record<string, unknown>, dt: number) => void) | null;
}

export function compileSber3dScript(code: string): CompiledSber3dHooks {
  const err = checkCode3dSafety(code);
  if (err) {
    throw new Error(err);
  }
  const cleanedCode = code.replace(/\n\s*init\s*\(\s*api\s*\)\s*;?\s*$/i, '').trim();
  // Затеняем глобальные DOM/сетевые объекты внутри изолированного конструктора функции.
  // В strict mode идентификатор `eval` нельзя использовать как имя параметра, поэтому используем `_evalRef`.
  const factory = new Function(
    'api',
    'THREE',
    'window',
    'document',
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'localStorage',
    'sessionStorage',
    'globalThis',
    'self',
    'parent',
    'top',
    'Function',
    `"use strict";\n${cleanedCode}\nreturn { init: typeof init === "function" ? init : (typeof setup === "function" ? setup : null), update: typeof update === "function" ? update : null };`
  );
  return {
    init: (api) => {
      const hooks = factory(
        api,
        THREE,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined
      );
      if (hooks && typeof hooks.init === 'function') {
        hooks.init(api);
      }
      if (hooks && typeof hooks.update === 'function') {
        (api as { _setUpdateFn?: (fn: (a: Record<string, unknown>, dt: number) => void) => void })._setUpdateFn?.(
          hooks.update
        );
      }
    },
    update: null,
  };
}

export interface Sber3dHostContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  skyThemes: Record<string, Sber3dSkyTheme>;
  keysRef: React.MutableRefObject<Record<string, boolean>>;
  mouse: {
    down: boolean;
    leftDown?: boolean;
    rightDown?: boolean;
    clicked?: boolean;
    rightClicked?: boolean;
    x: number;
    y: number;
    dx: number;
    dy: number;
  };
  getTexture: (texId?: string, repeatX?: number, repeatY?: number) => THREE.Texture | null;
  attachModel: (wrapper: THREE.Group, modelId: string, targetSize: number, fallbackMesh: THREE.Object3D, defaultAnim?: string) => void;
  getRadarCanvas: () => HTMLCanvasElement | null;
  setRadarActive: (active: boolean) => void;
  setCrosshairActive?: (active: boolean) => void;
  setHud: (hud: { score: number; hp: number; progress: number; label: string }) => void;
  showDialogue: (speaker: string, text: string) => void;
  unlockAchievement: (idOrTitle: string) => void;
  finishGame: (win: boolean, message: string, finalScore?: number) => void;
}

export function createSber3dApi(host: Sber3dHostContext) {
  interface P3D {
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
  }
  const particles: P3D[] = [];
  const skidMarks: THREE.Mesh[] = [];
  interface MeleeSwing {
    pivot: THREE.Object3D;
    t: number;
    dur: number;
    baseRotX: number;
    baseRotY: number;
    baseRotZ: number;
  }
  interface SlashArc {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    life: number;
    maxLife: number;
  }
  const swingAnims: MeleeSwing[] = [];
  const slashArcs: SlashArc[] = [];
  const skidGeo = new THREE.PlaneGeometry(1, 1);
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const pGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  const camTargetVec = new THREE.Vector3();
  const camPosVec = new THREE.Vector3();

  let updateFn: ((api: Record<string, unknown>, dt: number) => void) | null = null;
  const hudState = { score: 0, hp: 100, progress: 0, label: '3D мир Sber3D' };
  let lastHudSync = 0;
  let elapsed = 0;
  let activeFollow: {
    target: THREE.Object3D | { x: number; y?: number; z: number; rotation?: { y: number } };
    opts: { dist?: number; height?: number; lookAhead?: number; stiffness?: number; yawOffset?: number; yaw?: number };
  } | null = null;
  let followedThisFrame = false;

  const makeFallback = (w: number, h: number, d: number, color: number) => {
    const s = Math.min(w, h, d, 0.8);
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(s * 0.4, s * 0.4, s * 0.4),
      new THREE.MeshStandardMaterial({ color, roughness: 0.6, transparent: true, opacity: 0.35 })
    );
    m.position.y = s * 0.2;
    return m;
  };

  const spawnParticles = (
    xOrVec: THREE.Vector3 | { x: number; y: number; z: number } | number,
    yOrColor?: number,
    zOrCount?: number,
    colorHexArg?: number,
    countArg?: number
  ) => {
    let x = 0;
    let y = 0.5;
    let z = 0;
    let colorHex = 0xe2e8f0;
    let count = 8;
    if (typeof xOrVec === 'object' && xOrVec !== null) {
      x = Number(xOrVec.x) || 0;
      y = Number(xOrVec.y) || 0;
      z = Number(xOrVec.z) || 0;
      colorHex = typeof yOrColor === 'number' ? yOrColor : 0xe2e8f0;
      count = typeof zOrCount === 'number' ? Math.min(24, Math.max(1, zOrCount)) : 8;
    } else {
      x = Number(xOrVec) || 0;
      y = Number(yOrColor) || 0.5;
      z = Number(zOrCount) || 0;
      colorHex = typeof colorHexArg === 'number' ? colorHexArg : 0xe2e8f0;
      count = typeof countArg === 'number' ? Math.min(24, Math.max(1, countArg)) : 8;
    }
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
    for (let i = 0; i < count; i++) {
      if (particles.length > 180) {
        const old = particles.shift();
        if (old) host.scene.remove(old.mesh);
      }
      const m = new THREE.Mesh(pGeo, mat);
      m.position.set(x, y, z);
      host.scene.add(m);
      particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 6.5,
        vy: 1.5 + Math.random() * 4.2,
        vz: (Math.random() - 0.5) * 6.5,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
      });
    }
  };

  const api: Record<string, unknown> = {
    THREE,
    scene: host.scene,
    camera: host.camera,
    renderer: host.renderer,
    elapsed: 0,
    mouse: host.mouse,
    get keys() {
      return host.keysRef.current;
    },
    pressed(k: string) {
      const ks = host.keysRef.current;
      const low = String(k || '').toLowerCase();
      if (low === 'shift' || low === 'shiftleft' || low === 'shiftright') {
        return Boolean(ks.shift || ks.Shift || ks.ShiftLeft || ks.ShiftRight);
      }
      if (low === 'space' || low === ' ') {
        return Boolean(ks[' '] || ks.space || ks.Space);
      }
      if (low === 'w') return Boolean(ks.w || ks.KeyW || ks['ц']);
      if (low === 'a') return Boolean(ks.a || ks.KeyA || ks['ф']);
      if (low === 's') return Boolean(ks.s || ks.KeyS || ks['ы']);
      if (low === 'd') return Boolean(ks.d || ks.KeyD || ks['в']);
      return Boolean(ks[k] || ks[low]);
    },
    axisX() {
      const ks = host.keysRef.current;
      const right = ks.d || ks.KeyD || ks['в'] || ks.arrowright || ks.ArrowRight;
      const left = ks.a || ks.KeyA || ks['ф'] || ks.arrowleft || ks.ArrowLeft;
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    axisY() {
      const ks = host.keysRef.current;
      const up = ks.w || ks.KeyW || ks['ц'] || ks.arrowup || ks.ArrowUp;
      const down = ks.s || ks.KeyS || ks['ы'] || ks.arrowdown || ks.ArrowDown;
      return (up ? 1 : 0) - (down ? 1 : 0);
    },
    movePlayer3D(
      obj: THREE.Object3D | null | undefined,
      opts: {
        speed?: number;
        sprintMult?: number;
        jumpForce?: number;
        gravity?: number;
        groundY?: number;
        bounds?: number;
        camYaw?: number;
        autoAnim?: boolean;
      } = {},
      dtArg?: number
    ) {
      if (!obj) return { moving: false, grounded: true, speed: 0 };
      const dt = Math.min(0.05, Math.max(0.001, Number(dtArg) || 0.016));
      const ks = host.keysRef.current;
      const right = ks.d || ks.KeyD || ks['в'] || ks.arrowright || ks.ArrowRight;
      const left = ks.a || ks.KeyA || ks['ф'] || ks.arrowleft || ks.ArrowLeft;
      const up = ks.w || ks.KeyW || ks['ц'] || ks.arrowup || ks.ArrowUp;
      const down = ks.s || ks.KeyS || ks['ы'] || ks.arrowdown || ks.ArrowDown;
      const ix = (right ? 1 : 0) - (left ? 1 : 0);
      const iy = (up ? 1 : 0) - (down ? 1 : 0);
      const sprint = Boolean(ks.shift || ks.Shift || ks.ShiftLeft || ks.ShiftRight);
      const speed = (opts.speed ?? 9.5) * (sprint ? opts.sprintMult ?? 1.45 : 1);
      const groundY = opts.groundY ?? 0;
      const gravity = opts.gravity ?? 26;
      const jumpForce = opts.jumpForce ?? 11;
      const yaw = typeof opts.camYaw === 'number' ? opts.camYaw : 0;

      // Относительно камеры на плоскости XZ: +iy вперёд от камеры, +ix вправо
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      let mx = fwdX * iy + rightX * ix;
      let mz = fwdZ * iy + rightZ * ix;
      const len = Math.hypot(mx, mz);
      const moving = len > 0.01;
      if (moving) {
        mx /= len;
        mz /= len;
        obj.position.x += mx * speed * dt;
        obj.position.z += mz * speed * dt;
        const targetYaw = Math.atan2(mx, mz);
        let diff = targetYaw - obj.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        obj.rotation.y += diff * Math.min(1, dt * 14);
      }
      if (typeof obj.userData.vy !== 'number') obj.userData.vy = 0;
      if (typeof obj.userData.grounded !== 'boolean') obj.userData.grounded = true;
      if ((ks[' '] || ks.space || ks.Space) && obj.userData.grounded) {
        obj.userData.vy = jumpForce;
        obj.userData.grounded = false;
        soundFx.jump();
      }
      obj.userData.vy -= gravity * dt;
      obj.position.y += obj.userData.vy * dt;
      if (obj.position.y <= groundY) {
        obj.position.y = groundY;
        obj.userData.vy = 0;
        obj.userData.grounded = true;
      }
      if (typeof opts.bounds === 'number' && opts.bounds > 0) {
        obj.position.x = Math.max(-opts.bounds, Math.min(opts.bounds, obj.position.x));
        obj.position.z = Math.max(-opts.bounds, Math.min(opts.bounds, obj.position.z));
      }
      if (opts.autoAnim !== false) {
        const desired = !obj.userData.grounded ? 'jump' : moving ? 'run' : 'idle';
        if (obj.userData.desiredAnim !== desired) {
          obj.userData.desiredAnim = desired;
          const fn = obj.userData.playAnim as ((name: string) => void) | undefined;
          if (fn) fn(desired);
        }
      }
      return { moving, grounded: Boolean(obj.userData.grounded), speed: moving ? speed : 0 };
    },
    clamp(v: number, a: number, b: number) {
      return Math.max(a, Math.min(b, v));
    },
    lerp(a: number, b: number, t: number) {
      return a + (b - a) * t;
    },
    dist2d(x1: number, z1: number, x2: number, z2: number) {
      return Math.hypot(x2 - x1, z2 - z1);
    },
    dist3d(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
      return Math.hypot((b.x || 0) - (a.x || 0), (b.y || 0) - (a.y || 0), (b.z || 0) - (a.z || 0));
    },
    loadModel(modelId: string, size = 2.2, fallbackColor = 0x21a038, defaultAnim = 'idle') {
      const grp = new THREE.Group();
      host.attachModel(
        grp,
        String(modelId || 'm3d-car-green'),
        Number(size) || 2.2,
        makeFallback(size * 0.7, size * 0.7, size, fallbackColor),
        defaultAnim
      );
      host.scene.add(grp);
      return grp;
    },
    playAnim(modelObj: THREE.Object3D | null | undefined, clipName = 'idle') {
      if (!modelObj) return;
      modelObj.userData.desiredAnim = clipName;
      const fn = modelObj.userData.playAnim as ((name: string) => void) | undefined;
      if (fn) fn(clipName);
    },
    listAnims(modelObj: THREE.Object3D | null | undefined): string[] {
      if (!modelObj) return [];
      const clips = modelObj.userData.animClips;
      return Array.isArray(clips) ? clips : [];
    },
    attachWeapon(modelId = 'm3d-gun-rifle', size = 0.75) {
      const wGrp = new THREE.Group();
      host.attachModel(wGrp, String(modelId), Number(size) || 0.75, makeFallback(0.14, 0.14, 0.5, 0x334155));
      wGrp.position.set(0.32, -0.27, -0.58);
      wGrp.rotation.y = Math.PI;
      if (!host.scene.children.includes(host.camera)) {
        host.scene.add(host.camera);
      }
      host.camera.add(wGrp);
      host.setCrosshairActive?.(true);
      return wGrp;
    },
    attachMelee(
      charObj: THREE.Object3D | null | undefined,
      modelId = 'm3d-q-medieval-weapons-claymore',
      opts: { hand?: 'right' | 'left'; scale?: number; tiltX?: number } = {}
    ) {
      if (!charObj) return null;
      const hand = opts.hand === 'left' ? 'left' : 'right';
      const wSize = Number(opts.scale) || (hand === 'left' ? 0.95 : 1.55);
      const pivot = new THREE.Group();
      const wGrp = new THREE.Group();
      host.attachModel(wGrp, String(modelId), wSize, makeFallback(0.12, wSize * 0.7, 0.12, 0xcbd5e1));
      if (hand === 'left') {
        // Щит на левой руке
        wGrp.rotation.set(0, Math.PI / 2, 0);
        pivot.position.set(0.75, 1.15, 0.25);
        pivot.rotation.set(0, 0, 0);
      } else {
        // Клинок/топор/молот вперёд-вверх под боевым углом
        wGrp.rotation.set(opts.tiltX ?? 0.55, 0, 0);
        pivot.position.set(-0.72, 1.15, 0.35);
        pivot.rotation.set(0.25, 0, -0.2);
      }
      pivot.add(wGrp);
      charObj.add(pivot);
      pivot.userData.baseRot = { x: pivot.rotation.x, y: pivot.rotation.y, z: pivot.rotation.z };
      charObj.userData[hand === 'left' ? 'meleeLeft' : 'meleeRight'] = pivot;
      return pivot;
    },
    swingMelee(
      charObj: THREE.Object3D | null | undefined,
      opts: { duration?: number; arcColor?: number; radius?: number } = {}
    ) {
      if (!charObj) return;
      const dur = Math.max(0.14, Math.min(0.6, Number(opts.duration) || 0.26));
      const arcColor = typeof opts.arcColor === 'number' ? opts.arcColor : 0x38bdf8;
      const rad = Math.max(1.2, Number(opts.radius) || 2.8);
      // Запуск скелетной анимации удара
      const playFn = charObj.userData.playAnim as ((n: string) => void) | undefined;
      if (playFn) playFn('attack');
      // Анимация прикреплённого клинка
      const pivot = charObj.userData.meleeRight as THREE.Object3D | undefined;
      if (pivot) {
        const base = (pivot.userData.baseRot as { x: number; y: number; z: number } | undefined) || {
          x: pivot.rotation.x,
          y: pivot.rotation.y,
          z: pivot.rotation.z,
        };
        pivot.userData.baseRot = base;
        swingAnims.push({ pivot, t: 0, dur, baseRotX: base.x, baseRotY: base.y, baseRotZ: base.z });
      }
      // Светящаяся 3D-дуга взмаха перед персонажем
      const mat = new THREE.MeshBasicMaterial({
        color: arcColor,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      });
      const arcMesh = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.65, 0.14, 8, 20, Math.PI * 0.88), mat);
      const yaw = charObj.rotation.y || 0;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      arcMesh.position.set(charObj.position.x + fx * 0.9, charObj.position.y + 1.25, charObj.position.z + fz * 0.9);
      arcMesh.rotation.x = Math.PI / 2;
      arcMesh.rotation.z = -yaw + Math.PI * 0.06;
      host.scene.add(arcMesh);
      slashArcs.push({ mesh: arcMesh, mat, life: dur, maxLife: dur });
      spawnParticles(charObj.position.x + fx * 1.9, charObj.position.y + 1.25, charObj.position.z + fz * 1.9, arcColor, 8);
    },
    blockMelee(charObj: THREE.Object3D | null | undefined, active = true, shieldColor = 0xfacc15) {
      if (!charObj) return;
      let dome = charObj.userData.blockDome as THREE.Mesh | undefined;
      const leftPivot = charObj.userData.meleeLeft as THREE.Object3D | undefined;
      if (active) {
        const playFn = charObj.userData.playAnim as ((n: string) => void) | undefined;
        if (playFn) playFn('block');
        if (leftPivot) leftPivot.rotation.y = -0.9;
        if (!dome) {
          dome = new THREE.Mesh(
            new THREE.SphereGeometry(1.7, 16, 14),
            new THREE.MeshBasicMaterial({ color: shieldColor, transparent: true, opacity: 0.24, wireframe: false })
          );
          dome.position.set(0, 1.2, 0);
          charObj.add(dome);
          charObj.userData.blockDome = dome;
        }
        dome.visible = true;
      } else {
        if (leftPivot) leftPivot.rotation.y = 0;
        if (dome) dome.visible = false;
      }
    },
    setCrosshair(active = true) {
      host.setCrosshairActive?.(Boolean(active));
    },
    loadTexture(texId: string, repeatX = 1, repeatY = 1) {
      return host.getTexture(texId, repeatX, repeatY);
    },
    setSky(preset: string) {
      const t = host.skyThemes[preset] || host.skyThemes.day;
      host.scene.background = new THREE.Color(t.bg);
      host.scene.fog = new THREE.FogExp2(t.fog, t.fogDensity);
      host.hemi.color.setHex(t.hemiSky);
      host.hemi.groundColor.setHex(t.hemiGround);
      host.sun.color.setHex(t.sunColor);
      host.sun.intensity = t.sunIntensity;
    },
    createGround(size = 280, texId = 'tex-grass', color = 0xffffff) {
      const tex = host.getTexture(texId, Math.max(4, Math.round(size / 8)), Math.max(4, Math.round(size / 8)));
      const mat = new THREE.MeshStandardMaterial({
        map: tex ?? undefined,
        color: tex ? color : typeof color === 'number' ? color : 0x1e293b,
        roughness: 0.9,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = -0.02;
      mesh.receiveShadow = true;
      host.scene.add(mesh);
      return mesh;
    },
    createBox(w: number, h: number, d: number, x: number, y: number, z: number, colorOrTex: number | string = 0x475569) {
      let mat: THREE.MeshStandardMaterial;
      if (typeof colorOrTex === 'string' && colorOrTex.startsWith('tex-')) {
        const tex = host.getTexture(colorOrTex, Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(d / 3)));
        mat = new THREE.MeshStandardMaterial({ map: tex ?? undefined, color: 0xffffff, roughness: 0.7 });
      } else {
        mat = new THREE.MeshStandardMaterial({
          color: typeof colorOrTex === 'number' ? colorOrTex : 0x475569,
          roughness: 0.65,
        });
      }
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      host.scene.add(mesh);
      return mesh;
    },
    createCylinder(rt: number, rb: number, h: number, x: number, y: number, z: number, color = 0x64748b) {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(rt, rb, h, 16),
        new THREE.MeshStandardMaterial({ color, roughness: 0.55 })
      );
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      host.scene.add(mesh);
      return mesh;
    },
    createSphere(r: number, x: number, y: number, z: number, color = 0x38bdf8) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(r, 16, 16),
        new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
      );
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      host.scene.add(mesh);
      return mesh;
    },
    createTrackMesh(
      pts: Array<{ x: number; z: number } | [number, number]>,
      width = 12,
      texId = 'tex-asphalt',
      closed = true
    ) {
      const vecs = (pts || []).map((p) =>
        Array.isArray(p)
          ? new THREE.Vector3(Number(p[0]) || 0, 0.02, Number(p[1]) || 0)
          : new THREE.Vector3(Number(p.x) || 0, 0.02, Number(p.z) || 0)
      );
      if (vecs.length < 3) {
        vecs.push(
          new THREE.Vector3(0, 0.02, 0),
          new THREE.Vector3(40, 0.02, -40),
          new THREE.Vector3(0, 0.02, -90),
          new THREE.Vector3(-40, 0.02, -40)
        );
      }
      const curve = new THREE.CatmullRomCurve3(vecs, closed, 'catmullrom', 0.45);
      const segs = Math.max(80, vecs.length * 16);
      const samples = curve.getSpacedPoints(segs);
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const halfW = width / 2;

      const kerbPos: number[] = [];
      const kerbColors: number[] = [];
      const kerbIdx: number[] = [];

      for (let i = 0; i < samples.length; i++) {
        const cur = samples[i];
        const next = samples[(i + 1) % samples.length];
        const prev = samples[(i - 1 + samples.length) % samples.length];
        const dir = (closed || i < samples.length - 1 ? next.clone().sub(prev) : cur.clone().sub(prev)).normalize();
        const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize();

        const leftPt = cur.clone().addScaledVector(right, -halfW);
        const rightPt = cur.clone().addScaledVector(right, halfW);
        positions.push(leftPt.x, 0.02, leftPt.z, rightPt.x, 0.02, rightPt.z);
        const vCoord = (i / samples.length) * (curve.getLength() / 6);
        uvs.push(0, vCoord, 1, vCoord);

        // Бордюры (красно-белые)
        const kOutL = cur.clone().addScaledVector(right, -(halfW + 0.9));
        const kOutR = cur.clone().addScaledVector(right, halfW + 0.9);
        const isRed = Math.floor(i / 2) % 2 === 0;
        const r = isRed ? 0.92 : 0.96;
        const g = isRed ? 0.24 : 0.97;
        const b = isRed ? 0.24 : 0.98;
        kerbPos.push(
          kOutL.x, 0.14, kOutL.z,
          leftPt.x, 0.14, leftPt.z,
          rightPt.x, 0.14, rightPt.z,
          kOutR.x, 0.14, kOutR.z
        );
        for (let c = 0; c < 4; c++) kerbColors.push(r, g, b);

        if (i < samples.length - 1) {
          const base = i * 2;
          indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
          const kb = i * 4;
          kerbIdx.push(kb, kb + 1, kb + 4, kb + 1, kb + 5, kb + 4);
          kerbIdx.push(kb + 2, kb + 3, kb + 6, kb + 3, kb + 7, kb + 6);
        }
      }

      const roadGeo = new THREE.BufferGeometry();
      roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      roadGeo.setIndex(indices);
      roadGeo.computeVertexNormals();
      const roadTex = host.getTexture(texId, 1, 1);
      const roadMat = new THREE.MeshStandardMaterial({
        map: roadTex ?? undefined,
        color: roadTex ? 0xffffff : 0x1e293b,
        roughness: 0.78,
        side: THREE.DoubleSide,
      });
      const roadMesh = new THREE.Mesh(roadGeo, roadMat);
      roadMesh.receiveShadow = true;
      host.scene.add(roadMesh);

      const kerbGeo = new THREE.BufferGeometry();
      kerbGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbPos, 3));
      kerbGeo.setAttribute('color', new THREE.Float32BufferAttribute(kerbColors, 3));
      kerbGeo.setIndex(kerbIdx);
      kerbGeo.computeVertexNormals();
      const kerbMesh = new THREE.Mesh(
        kerbGeo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: THREE.DoubleSide })
      );
      host.scene.add(kerbMesh);

      return {
        curve,
        samples,
        width,
        closed,
        length: curve.getLength(),
        samplePoint(t: number) {
          const tt = ((t % 1) + 1) % 1;
          return curve.getPointAt(tt);
        },
        sampleTangent(t: number) {
          const tt = ((t % 1) + 1) % 1;
          return curve.getTangentAt(tt);
        },
        closestPoint(x: number, z: number) {
          let bestIdx = 0;
          let bestD2 = Infinity;
          for (let i = 0; i < samples.length; i++) {
            const dx = samples[i].x - x;
            const dz = samples[i].z - z;
            const d2 = dx * dx + dz * dz;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestIdx = i;
            }
          }
          const pt = samples[bestIdx];
          return {
            index: bestIdx,
            t: bestIdx / Math.max(1, samples.length - 1),
            dist: Math.sqrt(bestD2),
            onTrack: Math.sqrt(bestD2) <= halfW + 0.6,
            point: pt,
          };
        },
      };
    },
    spawnSkidMark(x: number, z: number, rotY: number, width = 0.34, length = 1.1) {
      if (skidMarks.length > 260) {
        const old = skidMarks.shift();
        if (old) host.scene.remove(old);
      }
      const m = new THREE.Mesh(skidGeo, skidMat);
      m.position.set(x, 0.04, z);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rotY;
      m.scale.set(width, length, 1);
      host.scene.add(m);
      skidMarks.push(m);
    },
    spawnParticles,
    followCamera(
      target: THREE.Object3D | { x: number; y?: number; z: number; rotation?: { y: number } },
      opts: { dist?: number; height?: number; lookAhead?: number; stiffness?: number; yawOffset?: number; yaw?: number } = {}
    ) {
      if (!target) return host.camera;
      activeFollow = { target, opts };
      followedThisFrame = true;
      const dist = opts.dist ?? 11;
      const height = opts.height ?? 4.8;
      const lookAhead = opts.lookAhead ?? 5;
      const stiff = opts.stiffness ?? 0.14;
      const pos = 'position' in target ? target.position : target;
      const px = Number(pos?.x) || 0;
      const py = Number(pos?.y) || 0;
      const pz = Number(pos?.z) || 0;
      if (typeof opts.yaw === 'number') {
        const yw = opts.yaw;
        camPosVec.set(px + Math.sin(yw) * dist, py + height, pz + Math.cos(yw) * dist);
        camTargetVec.set(px - Math.sin(yw) * lookAhead * 0.35, py + 1.4, pz - Math.cos(yw) * lookAhead * 0.35);
      } else {
        const rotY = ('rotation' in target && target.rotation ? target.rotation.y : 0) + (opts.yawOffset ?? 0);
        const fwdX = Math.sin(rotY);
        const fwdZ = Math.cos(rotY);
        camPosVec.set(px - fwdX * dist, py + height, pz - fwdZ * dist);
        camTargetVec.set(px + fwdX * lookAhead, py + 1.2, pz + fwdZ * lookAhead);
      }
      host.camera.position.lerp(camPosVec, stiff);
      host.camera.lookAt(camTargetVec);
      return host.camera;
    },
    drawMinimap(
      px: number,
      pz: number,
      markers: Array<{ x: number; z: number; color?: string; r?: number }> = [],
      range = 140
    ) {
      host.setRadarActive(true);
      const cv = host.getRadarCanvas();
      if (!cv) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const w = cv.width;
      const h = cv.height;
      ctx.fillStyle = 'rgba(11, 18, 16, 0.88)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(33, 160, 56, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
      const half = w / 2;
      const scale = half / Math.max(20, range);
      for (const pt of markers) {
        const mx = half + (pt.x - px) * scale;
        const my = half + (pt.z - pz) * scale;
        if (mx >= -4 && mx <= w + 4 && my >= -4 && my <= h + 4) {
          ctx.fillStyle = pt.color || '#38BDF8';
          ctx.beginPath();
          ctx.arc(mx, my, pt.r || 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(half, half, 3.6, 0, Math.PI * 2);
      ctx.fill();
    },
    setHud(next: Partial<{ score: number; hp: number; health: number; progress: number; label: string }>) {
      if (typeof next.score === 'number' && Number.isFinite(next.score)) hudState.score = Math.round(next.score);
      const hpVal = typeof next.hp === 'number' ? next.hp : next.health;
      if (typeof hpVal === 'number' && Number.isFinite(hpVal)) hudState.hp = Math.max(0, Math.round(hpVal));
      if (typeof next.progress === 'number' && Number.isFinite(next.progress)) {
        hudState.progress = Math.max(0, Math.min(100, Math.round(next.progress)));
      }
      if (typeof next.label === 'string') hudState.label = next.label.slice(0, 64);
    },
    showDialogue(speaker: string, text: string) {
      host.showDialogue(String(speaker || 'Навигатор'), String(text || ''));
    },
    playSound(kind: string) {
      if (kind === 'coin' || kind === 'pickup') soundFx.pickup();
      else if (kind === 'jump') soundFx.jump();
      else if (kind === 'hit' || kind === 'hurt') soundFx.hit();
      else if (kind === 'shoot') soundFx.shoot();
      else if (kind === 'explode') soundFx.explode();
      else if (kind === 'win') soundFx.win();
      else if (kind === 'lose') soundFx.lose();
      else soundFx.click();
    },
    unlockAchievement(idOrTitle: string) {
      host.unlockAchievement(String(idOrTitle || ''));
    },
    win(msg: string, finalScore?: number) {
      host.finishGame(true, String(msg || 'Победа!'), finalScore ?? hudState.score);
    },
    lose(msg: string, finalScore?: number) {
      host.finishGame(false, String(msg || 'Поражение!'), finalScore ?? hudState.score);
    },
    _setUpdateFn(fn: (a: Record<string, unknown>, dt: number) => void) {
      updateFn = fn;
    },
  };

  const step = (dt: number) => {
    elapsed += dt;
    api.elapsed = elapsed;
    for (let i = swingAnims.length - 1; i >= 0; i--) {
      const sw = swingAnims[i];
      sw.t += dt;
      const u = Math.min(1, sw.t / sw.dur);
      if (u >= 1) {
        sw.pivot.rotation.set(sw.baseRotX, sw.baseRotY, sw.baseRotZ);
        swingAnims.splice(i, 1);
      } else {
        const wave = Math.sin(u * Math.PI);
        sw.pivot.rotation.x = sw.baseRotX + wave * 1.15;
        sw.pivot.rotation.y = sw.baseRotY + (u - 0.35) * 2.5;
        sw.pivot.rotation.z = sw.baseRotZ - wave * 0.7;
      }
    }
    for (let i = slashArcs.length - 1; i >= 0; i--) {
      const sa = slashArcs[i];
      sa.life -= dt;
      if (sa.life <= 0) {
        host.scene.remove(sa.mesh);
        slashArcs.splice(i, 1);
      } else {
        const k = sa.life / sa.maxLife;
        sa.mat.opacity = 0.75 * k;
        sa.mesh.scale.setScalar(1 + (1 - k) * 0.45);
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        host.scene.remove(p.mesh);
        particles.splice(i, 1);
      } else {
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.vy -= 9 * dt;
        const sc = Math.max(0.05, p.life / p.maxLife);
        p.mesh.scale.setScalar(sc);
      }
    }
    followedThisFrame = false;
    const prevCamX = host.camera.position.x;
    const prevCamY = host.camera.position.y;
    const prevCamZ = host.camera.position.z;
    if (updateFn) {
      updateFn(api, dt);
    }
    const camMovedManually =
      Math.abs(host.camera.position.x - prevCamX) > 1e-4 ||
      Math.abs(host.camera.position.y - prevCamY) > 1e-4 ||
      Math.abs(host.camera.position.z - prevCamZ) > 1e-4;
    if (!followedThisFrame && !camMovedManually && activeFollow) {
      (api.followCamera as (t: unknown, o: unknown) => void)(activeFollow.target, activeFollow.opts);
    }
    if (elapsed - lastHudSync > 0.08) {
      lastHudSync = elapsed;
      host.setHud({ ...hudState });
    }
  };

  return { api, step };
}
