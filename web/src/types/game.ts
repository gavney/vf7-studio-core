export type GameTemplate =
  | 'obby'
  | 'quest'
  | 'merge'
  | 'clicker'
  | 'runner'
  | 'match'
  | 'dressup'
  | 'builder'
  | 'construct'
  | 'clinic'
  | 'arcade'
  | 'game3d'
  | 'custom';

export type UserRole =
  | 'child_junior'
  | 'child_senior'
  | 'parent'
  | 'moderator'
  | 'senior_moderator'
  | 'curator'
  | 'admin';

export interface AuthUser {
  nickname: string;
  role: UserRole;
  coins: number;
  dailyAiUsed?: number;
  dailyAiLimit?: number;
  uploadsAllowed?: boolean;
}

export type SubscriptionTier = 'free' | 'plus' | 'pro';
export type AgeMode = 'wizard' | 'master';
export type UiMode = 'kids' | 'standard';
export type NavTab = 'catalog' | 'feed' | 'courses' | 'studio' | 'editor' | 'shop' | 'profile';

export type CategoryId =
  | 'all'
  | 'recommended'
  | 'top'
  | 'new'
  | 'arcade'
  | 'construct'
  | 'clinic'
  | 'clicker'
  | 'obby'
  | 'quest'
  | 'merge'
  | 'runner'
  | 'match'
  | 'dressup'
  | 'builder'
  | 'game3d'
  | 'custom'
  | 'space'
  | 'favorites';

export type CoverMotif =
  | 'crater'
  | 'map'
  | 'flask'
  | 'express'
  | 'gate'
  | 'gears'
  | 'ridge'
  | 'parcels'
  | 'stream'
  | 'clouds'
  | 'clicker'
  | 'runner'
  | 'match'
  | 'dressup'
  | 'builder'
  | 'construct'
  | 'clinic'
  | 'dentist'
  | 'bakery'
  | 'miner'
  | 'farm'
  | 'garage'
  | 'lava'
  | 'firestone'
  | 'world3d';

export type TileTexture = 'grass' | 'stone' | 'metal' | 'ice' | 'clinic' | 'wood';

export interface RuleBlock {
  when: string;
  ifCond?: string;
  then: string;
}

export interface ObbyScene {
  platforms: Array<[number, number, number]>;
  checkpoints: Array<[number, number]>;
  stars: Array<[number, number]>;
  hazards: Array<[number, number]>;
  goal: [number, number];
}

export interface QuestPuzzle {
  kind: 'cipher' | 'sequence' | 'riddle';
  prompt: string;
  answer: string;
  items?: string[];
  rewardItem?: string;
  successTo: string;
  failTo?: string;
}

export interface QuestNode {
  scene: string;
  speaker: string;
  dialog: string;
  puzzle?: QuestPuzzle;
  choices?: Array<{
    text: string;
    to: string;
    requiresItem?: string;
    givesItem?: string;
    damageShield?: number;
  }>;
  ending?: 'win' | 'lose';
}

export interface MergeConfig {
  items: Array<{ level: number; name: string; code: string; tone: string }>;
  targetLevel: number;
}

export interface ClickerConfig {
  resourceName: string;
  resourceCode: string;
  targetScore: number;
  basePerClick: number;
  upgrades: Array<{
    id: string;
    name: string;
    cost: number;
    perClick: number;
    perSec: number;
  }>;
}

export interface RunnerConfig {
  lanes: number;
  targetDistance: number;
  collectibleName: string;
  obstacleName: string;
  speed: number;
}

export interface MatchConfig {
  targetPairs: number;
  symbols: Array<{ code: string; label: string; tone: string }>;
}

export interface DressupConfig {
  characterName: string;
  goalHint: string;
  slots: Array<{
    slot: string;
    label: string;
    options: Array<{ id: string; name: string; tone: string }>;
  }>;
}

export interface BuilderConfig {
  startResources: number;
  resourceLabel: string;
  buildings: Array<{
    id: string;
    name: string;
    code: string;
    cost: number;
    income: number;
    isGoal?: boolean;
  }>;
}

export interface ConstructObject {
  id: string;
  kind:
    | 'hero'
    | 'solid'
    | 'coin'
    | 'hazard'
    | 'checkpoint'
    | 'goal'
    | 'enemy'
    | 'bounce';
  x: number;
  y: number;
  texture: TileTexture;
}

export interface ConstructEventRow {
  event: string;
  condition: string;
  action: string;
}

export interface ConstructWorld {
  width: number;
  height: number;
  gravity: number;
  jumpForce: number;
  moveSpeed: number;
  tileTexture: TileTexture;
  objects: ConstructObject[];
  events: ConstructEventRow[];
}

export interface ClinicPatient {
  name: string;
  symptom: string;
  toolId: string;
  toolLabel: string;
  remedy: string;
}

export interface ClinicConfig {
  clinicName: string;
  tools: Array<{ id: string; name: string; code: string }>;
  patients: ClinicPatient[];
}

export interface MemeCardDef {
  id: string;
  name: string;
  origin: 'ru' | 'world';
  phrase: string;
  fact: string;
  imageUrl: string;
  unlockCost: number;
  power: number;
  hp: number;
  ultName: string;
}

export interface MemeArenaConfig {
  subtitle: string;
  memes: MemeCardDef[];
}

export interface ChatSimChoice {
  id: string;
  text: string;
  nextNodeId: string;
  gemCost?: number;
  gemReward?: number;
  trustDelta?: number;
  tag?: string;
}

export interface ChatSimNode {
  id: string;
  incoming: Array<{
    text: string;
    time?: string;
    delayMs?: number;
  }>;
  reactionLabel?: string;
  choices: ChatSimChoice[];
  endingTitle?: string;
  endingKind?: 'win' | 'neutral' | 'drama';
  endingSummary?: string;
}

export interface ChatSimThread {
  id: string;
  name: string;
  subtitle: string;
  phoneOrTag: string;
  avatarUrl?: string;
  avatarTone: string;
  statusText: string;
  bio: string;
  introContext: string;
  startNodeId: string;
  initialTrust: number;
  nodes: Record<string, ChatSimNode>;
}

export interface ChatSimConfig {
  subtitle: string;
  startGems: number;
  threads: ChatSimThread[];
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  trigger?: string;
  rewardCoins?: number;
}

export interface UnlockedAchievement {
  userNick: string;
  gameId: string;
  gameTitle: string;
  achievementId: string;
  title: string;
  description: string;
  rewardCoins: number;
  unlockedAt: string;
}

export interface CustomGameConfig {
  description: string;
  controlsHint: string;
  mapDescription?: string;
  uiDescription?: string;
  touchPreset: 'racing' | 'dpad' | 'arcade' | 'pointer' | 'click';
  assetsUsed?: string[];
  worldData?: Record<string, unknown>;
  code: string;
}

export type World3DGenre =
  | 'obby3d'
  | 'racing3d'
  | 'shooter3d'
  | 'runner3d'
  | 'craft3d'
  | 'space3d';

export type World3DSkyPreset =
  | 'day'
  | 'sunset'
  | 'night'
  | 'space'
  | 'cyber'
  | 'winter'
  | 'lava';

export interface World3DPlatform {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  kind?: 'solid' | 'moving' | 'bounce' | 'hazard' | 'checkpoint' | 'goal';
  tex?: string;
  moveAxis?: 'x' | 'y' | 'z';
  moveRange?: number;
  moveSpeed?: number;
}

export interface World3DCollectible {
  x: number;
  y: number;
  z: number;
  kind?: 'coin' | 'star' | 'jewel' | 'medkit' | 'nitro' | 'key';
  value?: number;
  model?: string;
}

export interface World3DEnemy {
  x: number;
  y: number;
  z: number;
  hp?: number;
  speed?: number;
  behavior?: 'patrol' | 'chase' | 'shooter' | 'turret';
  model?: string;
  boss?: boolean;
  name?: string;
}

export interface World3DObstacle {
  x: number;
  y: number;
  z: number;
  w?: number;
  h?: number;
  d?: number;
  kind?: 'wall' | 'crate' | 'tree' | 'rock' | 'building' | 'hazard' | 'ramp' | 'ring';
  model?: string;
  tex?: string;
}

export interface World3DDialogue {
  trigger: 'start' | 'mid' | 'boss' | 'win';
  speaker: string;
  text: string;
}

export interface World3DConfig {
  genre: World3DGenre;
  subtitle?: string;
  controlsHint?: string;
  mapDescription?: string;
  uiDescription?: string;
  code3d?: string;
  cameraMode?: 'third_person' | 'first_person' | 'chase' | 'orbit';
  skyPreset: World3DSkyPreset;
  fogColor?: string;
  groundTexture?: string;
  wallTexture?: string;
  heroModel: string;
  enemyModel?: string;
  bossModel?: string;
  collectibleModel?: string;
  goalModel?: string;
  propModels?: string[];
  physics?: {
    gravity?: number;
    jumpForce?: number;
    moveSpeed?: number;
    playerHp?: number;
  };
  goalType:
    | 'reach_goal'
    | 'collect_all'
    | 'defeat_all'
    | 'finish_race'
    | 'survive_waves'
    | 'mine_target';
  targetScore?: number;
  targetDistance?: number;
  platforms?: World3DPlatform[];
  collectibles?: World3DCollectible[];
  enemies?: World3DEnemy[];
  obstacles?: World3DObstacle[];
  dialogues?: World3DDialogue[];
}

export interface GameManifest {
  schema: 1;
  template: GameTemplate;
  title: string;
  theme: 'space' | 'forest' | 'castle' | 'winter' | 'robots';
  hero: {
    skin: string;
    name: string;
  };
  obby?: ObbyScene;
  quest?: {
    start: string;
    nodes: Record<string, QuestNode>;
  };
  merge?: MergeConfig;
  clicker?: ClickerConfig;
  runner?: RunnerConfig;
  match?: MatchConfig;
  dressup?: DressupConfig;
  builder?: BuilderConfig;
  construct?: ConstructWorld;
  clinic?: ClinicConfig;
  arcade?: ArcadeWorld;
  idleRpg?: IdleRpgConfig;
  chatSim?: ChatSimConfig;
  memeArena?: MemeArenaConfig;
  world3d?: World3DConfig;
  custom?: CustomGameConfig;
  achievements?: AchievementDef[];
  rules: RuleBlock[];
  limits: {
    maxNodes: number;
    maxPlaySeconds: number;
  };
}

export interface BackgroundGenJob {
  id: string;
  idea: string;
  mode: 'create' | 'edit';
  title: string;
  percent: number;
  stageIndex: number;
  statusLabel: string;
  status: 'running' | 'done' | 'error' | 'refused';
  resultGame?: CatalogGame;
  errorMessage?: string;
  threadId?: string;
}

export interface CatalogGame {
  id: string;
  title: string;
  authorNick: string;
  version: string;
  updatedAt: string;
  status: 'Опубликовано' | 'На проверке' | 'Ремикс';
  template: GameTemplate;
  categories: CategoryId[];
  theme: GameManifest['theme'];
  rating: number;
  badge?: 'Топ' | 'Новое' | 'Выбор редакции' | 'Ремикс';
  plays: number;
  likes: number;
  durationSec: number;
  coverTone: string;
  coverInk: string;
  coverMotif: CoverMotif;
  shortHook: string;
  remixedFrom?: string;
  featured?: boolean;
  manifest: GameManifest;
}

export interface HeroSkin {
  id: string;
  name: string;
  code: string;
  price: number;
  swatch: string;
  ink: string;
  description: string;
  tier: string;
}

// ---------------- ARCADE PRO: спрайты, уровни, бои, стрельба, скрипты ----------------

export type ArcadeMode = 'platformer' | 'topdown' | 'brawler' | 'shmup';

export type ArcadeKind =
  | 'player'
  | 'solid'
  | 'platform'
  | 'enemy'
  | 'pickup'
  | 'hazard'
  | 'goal'
  | 'door'
  | 'checkpoint'
  | 'bullet'
  | 'decor';

export type ArcadeAI =
  | 'none'
  | 'patrol'
  | 'chase'
  | 'shooter'
  | 'turret'
  | 'flyer'
  | 'drift'
  | 'brawler'
  | 'boss';

export interface ArcadeSprite {
  id: string;
  name: string;
  frames: string[][];
  palette: Record<string, string>;
  fps?: number;
  image?: string; // Загруженная картинка (data:image/png;base64,... или /api/assets/...)
}

export interface ArcadeEntityType {
  id: string;
  name: string;
  kind: ArcadeKind;
  sprite: string;
  w: number;
  h: number;
  tile?: boolean;
  hp?: number;
  damage?: number;
  speed?: number;
  ai?: ArcadeAI;
  range?: number;
  fireRate?: number;
  bullet?: string;
  bulletSpeed?: number;
  spread?: number;
  life?: number;
  score?: number;
  heal?: number;
  weapon?: string;
  givesVar?: string;
  drop?: string;
  gravity?: boolean;
  gravityScale?: number;
  bounce?: number;
  friction?: number;
  mass?: number;
}

export interface ArcadeInstance {
  id: string;
  type: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  props?: {
    locked?: boolean;
    vx?: number;
    vy?: number;
    dir?: number;
    bounce?: number;
    friction?: number;
    gravityScale?: number;
  };
}

export type ArcadeBgStyle = 'plain' | 'grid' | 'stars' | 'sky' | 'cave' | 'night' | 'snow' | 'city' | 'mansion';

export interface ArcadeLevel {
  id: string;
  name: string;
  width: number;
  height: number;
  bg: string;
  bgStyle?: ArcadeBgStyle;
  scrollSpeed?: number;
  floorTop?: number;
  instances: ArcadeInstance[];
}

export type ArcadeTriggerKind =
  | 'start'
  | 'every'
  | 'after'
  | 'collide'
  | 'killed'
  | 'allKilled'
  | 'varCompare'
  | 'key'
  | 'playerHit';

export type ArcadeOp = '>' | '>=' | '<' | '<=' | '==' | '!=';

export interface ArcadeTrigger {
  kind: ArcadeTriggerKind;
  a?: string;
  b?: string;
  n?: number;
  key?: string;
  varName?: string;
  op?: ArcadeOp;
  value?: number;
}

export type ArcadeActionKind =
  | 'addVar'
  | 'setVar'
  | 'spawn'
  | 'destroyA'
  | 'destroyB'
  | 'destroyType'
  | 'damagePlayer'
  | 'healPlayer'
  | 'text'
  | 'nextLevel'
  | 'gotoLevel'
  | 'win'
  | 'lose'
  | 'sound'
  | 'shake'
  | 'setWeapon'
  | 'unlockDoors'
  | 'speedBoost'
  | 'showUi'
  | 'hideUi'
  | 'setUiText'
  | 'achievement';

export type ArcadeSpawnAt = 'a' | 'b' | 'player' | 'xy' | 'randomTop' | 'randomEdge' | 'randomLevel';

export interface ArcadeAction {
  kind: ArcadeActionKind;
  achievementId?: string;
  varName?: string;
  value?: number;
  type?: string;
  target?: string;
  at?: ArcadeSpawnAt;
  x?: number;
  y?: number;
  count?: number;
  text?: string;
  sound?: 'click' | 'jump' | 'pickup' | 'win' | 'hit' | 'shoot' | 'explode' | 'lose';
}

export interface ArcadeEvent {
  id: string;
  enabled?: boolean;
  comment?: string;
  trigger: ArcadeTrigger;
  condition?: { varName: string; op: ArcadeOp; value: number };
  levels?: number[];
  once?: boolean;
  actions: ArcadeAction[];
}

export interface ArcadeVariable {
  name: string;
  initial: number;
  hud?: boolean;
}

export interface ArcadeControls {
  left: string;
  right: string;
  up: string;
  down: string;
  jump: string;
  melee: string;
  shoot: string;
  dash: string;
  doubleJump?: boolean;
  allowDash?: boolean;
  mouseAim?: boolean;
  autoFire?: boolean;
  meleeDamage?: number;
  showTouch?: boolean;
}

export type ArcadeUiKind = 'label' | 'badge' | 'bar' | 'panel' | 'dialog' | 'button';

export interface ArcadeUiWidget {
  id: string;
  kind: ArcadeUiKind;
  x: number;
  y: number;
  w?: number;
  h?: number;
  text: string;
  varName?: string;
  maxValue?: number;
  color?: string;
  bg?: string;
  align?: 'left' | 'center' | 'right';
  visible?: boolean;
  actionKind?: 'addVar' | 'setVar' | 'healPlayer' | 'nextLevel' | 'text' | 'sound' | 'triggerKey';
  actionVar?: string;
  actionValue?: number;
  actionText?: string;
}

export interface ArcadeWorld {
  mode: ArcadeMode;
  endless?: boolean;
  gravity: number;
  jump: number;
  playerSpeed: number;
  airControl?: number;
  friction?: number;
  startLevel?: number;
  showTopHud?: boolean;
  controls?: ArcadeControls;
  scriptSource?: string;
  sprites: ArcadeSprite[];
  types: ArcadeEntityType[];
  levels: ArcadeLevel[];
  events: ArcadeEvent[];
  variables: ArcadeVariable[];
  ui?: ArcadeUiWidget[];
}

// ---------------- IDLE RPG + КАТ-СЦЕНЫ (уровень Firestone) ----------------

export type IdleAvatarId = 'mage' | 'goddess' | 'dragon' | 'paladin' | 'ranger' | 'orc';
export type IdleEnemyType = 'orc_axe' | 'orc_boss' | 'orc_assassin' | 'skeleton' | 'slime_king';
export type IdleBiome = 'forest' | 'ruins' | 'lava' | 'frost';

export interface IdleCutsceneLine {
  id: string;
  speaker: string;
  side: 'left' | 'right';
  avatarId: IdleAvatarId;
  text: string;
  highlightWord?: string;
}

export interface IdleMidCutscene {
  id: string;
  afterStage: number;
  afterBoss?: boolean;
  unlockHeroId?: string;
  lines: IdleCutsceneLine[];
}

export interface IdleHeroDef {
  id: string;
  name: string;
  role: string;
  avatarId: IdleAvatarId;
  baseDps: number;
  upgradeCost: number;
  unlockedAtStart: boolean;
  skillName: string;
  skillDamage: number;
  skillCooldownSec: number;
}

export interface IdleWaveDef {
  id: string;
  kind: 'mob' | 'miniboss' | 'boss';
  enemyName: string;
  enemyType: IdleEnemyType;
  hp: number;
  goldReward: number;
  timerSec?: number;
}

export interface IdleStageDef {
  stageNumber: number;
  name: string;
  biome: IdleBiome;
  waves: IdleWaveDef[];
}

export interface IdleQuestDef {
  id: string;
  title: string;
  kind: 'kill_dragon' | 'kill_boss' | 'kill_any' | 'reach_stage' | 'upgrade_hero';
  target: number;
  rewardGold: number;
}

export interface IdleRpgConfig {
  subtitle: string;
  version: string;
  showLoadingSplash: boolean;
  biome: IdleBiome;
  companion: {
    name: string;
    tapDamage: number;
    autoIntervalMs: number;
    upgradeCost: number;
    upgradeScale: number;
  };
  heroes: IdleHeroDef[];
  stages: IdleStageDef[];
  quests: IdleQuestDef[];
  introCutscene: IdleCutsceneLine[];
  midCutscenes: IdleMidCutscene[];
}
