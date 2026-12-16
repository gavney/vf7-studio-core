from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator


TemplateType = Literal[
    "obby",
    "quest",
    "merge",
    "clicker",
    "runner",
    "match",
    "dressup",
    "builder",
    "construct",
    "clinic",
    "arcade",
    "game3d",
    "custom",
]
ThemeType = Literal["space", "forest", "castle", "winter", "robots"]


class HeroSlot(BaseModel):
    skin: str = Field(default="sber-bot", max_length=40)
    name: str = Field(default="Модуль А-01", max_length=40)


class RuleBlock(BaseModel):
    when: str = Field(max_length=64)
    if_cond: str | None = Field(default=None, alias="ifCond", max_length=64)
    then: str = Field(max_length=80)

    model_config = {"populate_by_name": True}


class ObbyWorld(BaseModel):
    platforms: list[tuple[int, int, int]] = Field(min_length=1, max_length=24)
    checkpoints: list[tuple[int, int]] = Field(default_factory=list, max_length=8)
    stars: list[tuple[int, int]] = Field(default_factory=list, max_length=16)
    hazards: list[tuple[int, int]] = Field(default_factory=list, max_length=12)
    goal: tuple[int, int]


class QuestChoice(BaseModel):
    text: str = Field(min_length=1, max_length=80)
    to: str = Field(min_length=1, max_length=32)
    requires_item: str | None = Field(default=None, alias="requiresItem", max_length=40)
    gives_item: str | None = Field(default=None, alias="givesItem", max_length=40)
    damage_shield: int | None = Field(default=None, alias="damageShield", ge=0, le=3)

    model_config = {"populate_by_name": True}


class QuestPuzzle(BaseModel):
    kind: Literal["cipher", "sequence", "riddle"]
    prompt: str = Field(min_length=1, max_length=240)
    answer: str = Field(min_length=1, max_length=80)
    items: list[str] | None = None
    reward_item: str | None = Field(default=None, alias="rewardItem", max_length=40)
    success_to: str = Field(alias="successTo", min_length=1, max_length=32)
    fail_to: str | None = Field(default=None, alias="failTo", max_length=32)

    model_config = {"populate_by_name": True}


class QuestNode(BaseModel):
    scene: str = Field(min_length=1, max_length=48)
    speaker: str = Field(min_length=1, max_length=40)
    dialog: str = Field(min_length=1, max_length=260)
    puzzle: QuestPuzzle | None = None
    choices: list[QuestChoice] = Field(default_factory=list, max_length=4)
    ending: Literal["win", "lose"] | None = None


class QuestWorld(BaseModel):
    start: str = Field(min_length=1, max_length=32)
    nodes: dict[str, QuestNode] = Field(min_length=2, max_length=16)


class MergeItem(BaseModel):
    level: int = Field(ge=1, le=6)
    name: str = Field(min_length=1, max_length=32)
    code: str = Field(min_length=1, max_length=8)
    tone: str = Field(min_length=4, max_length=16)


class MergeWorld(BaseModel):
    items: list[MergeItem] = Field(min_length=3, max_length=6)
    target_level: int = Field(default=4, alias="targetLevel", ge=3, le=6)

    model_config = {"populate_by_name": True}


class ClickerUpgrade(BaseModel):
    id: str = Field(max_length=24)
    name: str = Field(min_length=1, max_length=40)
    cost: int = Field(ge=5, le=1000)
    per_click: int = Field(default=0, alias="perClick", ge=0, le=50)
    per_sec: int = Field(default=0, alias="perSec", ge=0, le=50)

    model_config = {"populate_by_name": True}


class ClickerWorld(BaseModel):
    resource_name: str = Field(alias="resourceName", min_length=1, max_length=32)
    resource_code: str = Field(alias="resourceCode", min_length=1, max_length=8)
    target_score: int = Field(alias="targetScore", ge=20, le=2000)
    base_per_click: int = Field(default=1, alias="basePerClick", ge=1, le=20)
    upgrades: list[ClickerUpgrade] = Field(min_length=2, max_length=4)

    model_config = {"populate_by_name": True}


class RunnerWorld(BaseModel):
    lanes: int = Field(default=3, ge=3, le=4)
    target_distance: int = Field(default=120, alias="targetDistance", ge=40, le=500)
    collectible_name: str = Field(alias="collectibleName", min_length=1, max_length=32)
    obstacle_name: str = Field(alias="obstacleName", min_length=1, max_length=32)
    speed: int = Field(default=1, ge=1, le=3)

    model_config = {"populate_by_name": True}


class MatchWorld(BaseModel):
    target_pairs: int = Field(default=6, alias="targetPairs", ge=4, le=8)
    symbols: list[dict[str, str]] = Field(min_length=4, max_length=8)

    model_config = {"populate_by_name": True}


class DressupSlot(BaseModel):
    slot: str = Field(min_length=1, max_length=24)
    label: str = Field(min_length=1, max_length=32)
    options: list[dict[str, str]] = Field(min_length=2, max_length=5)


class DressupWorld(BaseModel):
    character_name: str = Field(alias="characterName", min_length=1, max_length=32)
    goal_hint: str = Field(alias="goalHint", min_length=2, max_length=120)
    slots: list[DressupSlot] = Field(min_length=2, max_length=4)

    model_config = {"populate_by_name": True}


class BuilderBuilding(BaseModel):
    id: str = Field(max_length=24)
    name: str = Field(min_length=1, max_length=32)
    code: str = Field(min_length=1, max_length=6)
    cost: int = Field(ge=5, le=500)
    income: int = Field(ge=0, le=50)
    is_goal: bool = Field(default=False, alias="isGoal")

    model_config = {"populate_by_name": True}


class BuilderWorld(BaseModel):
    start_resources: int = Field(default=30, alias="startResources", ge=10, le=200)
    resource_label: str = Field(default="Детали", alias="resourceLabel", max_length=24)
    buildings: list[BuilderBuilding] = Field(min_length=3, max_length=5)

    model_config = {"populate_by_name": True}


class ConstructObject(BaseModel):
    id: str = Field(max_length=32)
    kind: Literal[
        "hero",
        "solid",
        "coin",
        "hazard",
        "checkpoint",
        "goal",
        "enemy",
        "bounce",
    ]
    x: int = Field(ge=0, le=24)
    y: int = Field(ge=0, le=10)
    texture: Literal["grass", "stone", "metal", "ice", "clinic", "wood"] = "grass"


class ConstructEventRow(BaseModel):
    event: str = Field(max_length=64)
    condition: str = Field(default="always", max_length=64)
    action: str = Field(max_length=64)


class ConstructWorld(BaseModel):
    width: int = Field(default=18, ge=10, le=24)
    height: int = Field(default=6, ge=4, le=10)
    gravity: int = Field(default=560, ge=0, le=1200)
    jump_force: int = Field(default=285, alias="jumpForce", ge=150, le=500)
    move_speed: int = Field(default=170, alias="moveSpeed", ge=80, le=350)
    tile_texture: Literal["grass", "stone", "metal", "ice", "clinic", "wood"] = Field(
        default="grass", alias="tileTexture"
    )
    objects: list[ConstructObject] = Field(min_length=2, max_length=120)
    events: list[ConstructEventRow] = Field(default_factory=list, max_length=24)

    model_config = {"populate_by_name": True}


class ClinicPatient(BaseModel):
    name: str = Field(min_length=1, max_length=32)
    symptom: str = Field(min_length=2, max_length=80)
    tool_id: str = Field(alias="toolId", min_length=1, max_length=24)
    tool_label: str = Field(alias="toolLabel", min_length=1, max_length=32)
    remedy: str = Field(min_length=1, max_length=48)

    model_config = {"populate_by_name": True}


class ClinicWorld(BaseModel):
    clinic_name: str = Field(alias="clinicName", min_length=2, max_length=48)
    tools: list[dict[str, str]] = Field(min_length=3, max_length=5)
    patients: list[ClinicPatient] = Field(min_length=2, max_length=5)

    model_config = {"populate_by_name": True}


ArcadeKindLiteral = Literal[
    "player",
    "solid",
    "platform",
    "enemy",
    "pickup",
    "hazard",
    "goal",
    "door",
    "checkpoint",
    "bullet",
    "decor",
]

ArcadeAiLiteral = Literal[
    "none",
    "patrol",
    "chase",
    "shooter",
    "turret",
    "flyer",
    "drift",
    "brawler",
    "boss",
]


class ArcadeSprite(BaseModel):
    id: str = Field(max_length=48)
    name: str = Field(max_length=48)
    frames: list[list[str]] = Field(min_length=1, max_length=8)
    palette: dict[str, str] = Field(default_factory=dict)
    fps: int | None = Field(default=6, ge=1, le=24)
    image: str | None = Field(default=None, max_length=120000)

    @field_validator("image")
    @classmethod
    def safe_sprite_image(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return None
        if v.startswith("data:image/") or v.startswith("/api/assets/"):
            return v
        raise ValueError("Допускаются только локально загруженные изображения")


class ArcadeEntityType(BaseModel):
    id: str = Field(max_length=48)
    name: str = Field(max_length=48)
    kind: ArcadeKindLiteral
    sprite: str = Field(max_length=48)
    w: int = Field(ge=4, le=512)
    h: int = Field(ge=4, le=512)
    tile: bool | None = None
    hp: int | None = Field(default=None, ge=1, le=5000)
    damage: int | None = Field(default=None, ge=0, le=500)
    speed: float | None = Field(default=None, ge=0, le=1000)
    ai: ArcadeAiLiteral | None = None
    range: float | None = Field(default=None, ge=10, le=2000)
    fire_rate: float | None = Field(default=None, alias="fireRate", ge=0.05, le=20)
    bullet: str | None = Field(default=None, max_length=48)
    bullet_speed: float | None = Field(default=None, alias="bulletSpeed", ge=20, le=2000)
    spread: int | None = Field(default=None, ge=1, le=9)
    life: float | None = Field(default=None, ge=0.1, le=20)
    score: int | None = Field(default=None, ge=0, le=5000)
    heal: int | None = Field(default=None, ge=0, le=500)
    weapon: str | None = Field(default=None, max_length=48)
    gives_var: str | None = Field(default=None, alias="givesVar", max_length=32)
    drop: str | None = Field(default=None, max_length=48)
    gravity: bool | None = None
    gravity_scale: float | None = Field(default=None, alias="gravityScale", ge=-1, le=4)
    bounce: float | None = Field(default=None, ge=0, le=2.5)
    friction: float | None = Field(default=None, ge=0, le=1)
    mass: float | None = Field(default=None, ge=0.1, le=50)

    model_config = {"populate_by_name": True}


class ArcadeInstance(BaseModel):
    id: str = Field(max_length=48)
    type: str = Field(max_length=48)
    x: float
    y: float
    w: float | None = None
    h: float | None = None
    props: dict[str, bool | float | int] | None = None


class ArcadeLevel(BaseModel):
    id: str = Field(max_length=48)
    name: str = Field(max_length=64)
    width: int = Field(ge=320, le=4096)
    height: int = Field(ge=240, le=2048)
    bg: str = Field(max_length=24)
    bg_style: Literal["plain", "grid", "stars", "sky", "cave", "night", "snow", "city", "mansion"] | None = Field(
        default="grid", alias="bgStyle"
    )
    scroll_speed: float | None = Field(default=None, alias="scrollSpeed")
    floor_top: float | None = Field(default=None, alias="floorTop")
    instances: list[ArcadeInstance] = Field(default_factory=list, max_length=256)

    model_config = {"populate_by_name": True}


class ArcadeTrigger(BaseModel):
    kind: Literal[
        "start",
        "every",
        "after",
        "collide",
        "killed",
        "allKilled",
        "varCompare",
        "key",
        "playerHit",
    ]
    a: str | None = Field(default=None, max_length=48)
    b: str | None = Field(default=None, max_length=48)
    n: float | None = None
    key: str | None = Field(default=None, max_length=24)
    var_name: str | None = Field(default=None, alias="varName", max_length=32)
    op: Literal[">", ">=", "<", "<=", "==", "!="] | None = None
    value: float | None = None

    model_config = {"populate_by_name": True}


class ArcadeAction(BaseModel):
    kind: Literal[
        "addVar",
        "setVar",
        "spawn",
        "destroyA",
        "destroyB",
        "destroyType",
        "damagePlayer",
        "healPlayer",
        "text",
        "nextLevel",
        "gotoLevel",
        "win",
        "lose",
        "sound",
        "shake",
        "setWeapon",
        "unlockDoors",
        "speedBoost",
        "showUi",
        "hideUi",
        "setUiText",
        "achievement",
    ]
    achievement_id: str | None = Field(default=None, alias="achievementId", max_length=48)
    var_name: str | None = Field(default=None, alias="varName", max_length=32)
    value: float | None = None
    type: str | None = Field(default=None, max_length=48)
    target: str | None = Field(default=None, max_length=48)
    at: Literal["a", "b", "player", "xy", "randomTop", "randomEdge", "randomLevel"] | None = None
    x: float | None = None
    y: float | None = None
    count: int | None = Field(default=None, ge=1, le=20)
    text: str | None = Field(default=None, max_length=160)
    sound: Literal["click", "jump", "pickup", "win", "hit", "shoot", "explode", "lose"] | None = None

    model_config = {"populate_by_name": True}


class ArcadeCondition(BaseModel):
    var_name: str = Field(alias="varName", max_length=32)
    op: Literal[">", ">=", "<", "<=", "==", "!="]
    value: float

    model_config = {"populate_by_name": True}


class ArcadeEvent(BaseModel):
    id: str = Field(max_length=48)
    enabled: bool | None = True
    comment: str | None = Field(default=None, max_length=120)
    trigger: ArcadeTrigger
    condition: ArcadeCondition | None = None
    levels: list[int] | None = None
    once: bool | None = None
    actions: list[ArcadeAction] = Field(min_length=1, max_length=12)


class ArcadeVariable(BaseModel):
    name: str = Field(max_length=32)
    initial: float = 0
    hud: bool | None = True


class ArcadeControls(BaseModel):
    left: str = Field(default="a", max_length=24)
    right: str = Field(default="d", max_length=24)
    up: str = Field(default="w", max_length=24)
    down: str = Field(default="s", max_length=24)
    jump: str = Field(default="space", max_length=24)
    melee: str = Field(default="j", max_length=24)
    shoot: str = Field(default="k", max_length=24)
    dash: str = Field(default="shift", max_length=24)
    double_jump: bool | None = Field(default=True, alias="doubleJump")
    allow_dash: bool | None = Field(default=True, alias="allowDash")
    mouse_aim: bool | None = Field(default=True, alias="mouseAim")
    auto_fire: bool | None = Field(default=False, alias="autoFire")
    melee_damage: int | None = Field(default=26, alias="meleeDamage", ge=1, le=500)
    show_touch: bool | None = Field(default=True, alias="showTouch")

    model_config = {"populate_by_name": True}


class ArcadeUiWidget(BaseModel):
    id: str = Field(max_length=48)
    kind: Literal["label", "badge", "bar", "panel", "dialog", "button"] = "label"
    x: float
    y: float
    w: float | None = None
    h: float | None = None
    text: str = Field(default="", max_length=160)
    var_name: str | None = Field(default=None, alias="varName", max_length=32)
    max_value: float | None = Field(default=None, alias="maxValue")
    color: str | None = Field(default=None, max_length=24)
    bg: str | None = Field(default=None, max_length=24)
    align: Literal["left", "center", "right"] | None = "left"
    visible: bool | None = True
    action_kind: Literal[
        "addVar", "setVar", "healPlayer", "nextLevel", "text", "sound", "triggerKey"
    ] | None = Field(default=None, alias="actionKind")
    action_var: str | None = Field(default=None, alias="actionVar", max_length=32)
    action_value: float | None = Field(default=None, alias="actionValue")
    action_text: str | None = Field(default=None, alias="actionText", max_length=160)

    model_config = {"populate_by_name": True}


class ArcadeWorld(BaseModel):
    mode: Literal["platformer", "topdown", "brawler", "shmup"]
    endless: bool | None = None
    gravity: float = Field(default=920, ge=0, le=2400)
    jump: float = Field(default=450, ge=0, le=1200)
    player_speed: float = Field(default=230, alias="playerSpeed", ge=40, le=800)
    air_control: float | None = Field(default=1.0, alias="airControl", ge=0.1, le=2)
    friction: float | None = Field(default=0.85, ge=0.05, le=1)
    start_level: int | None = Field(default=0, alias="startLevel", ge=0, le=20)
    show_top_hud: bool | None = Field(default=True, alias="showTopHud")
    controls: ArcadeControls | None = None
    script_source: str | None = Field(default=None, alias="scriptSource", max_length=12000)
    sprites: list[ArcadeSprite] = Field(min_length=1, max_length=128)
    types: list[ArcadeEntityType] = Field(min_length=2, max_length=64)
    levels: list[ArcadeLevel] = Field(min_length=1, max_length=32)
    events: list[ArcadeEvent] = Field(default_factory=list, max_length=64)
    variables: list[ArcadeVariable] = Field(default_factory=list, max_length=24)
    ui: list[ArcadeUiWidget] | None = Field(default=None, max_length=32)

    model_config = {"populate_by_name": True}


class IdleCutsceneLine(BaseModel):
    id: str = Field(max_length=48)
    speaker: str = Field(min_length=1, max_length=48)
    side: Literal["left", "right"] = "left"
    avatar_id: Literal["mage", "goddess", "dragon", "paladin", "ranger", "orc"] = Field(
        default="mage", alias="avatarId"
    )
    text: str = Field(min_length=1, max_length=240)
    highlight_word: str | None = Field(default=None, alias="highlightWord", max_length=48)

    model_config = {"populate_by_name": True}


class IdleMidCutscene(BaseModel):
    id: str = Field(max_length=48)
    after_stage: int = Field(default=1, alias="afterStage", ge=1, le=50)
    after_boss: bool | None = Field(default=True, alias="afterBoss")
    unlock_hero_id: str | None = Field(default=None, alias="unlockHeroId", max_length=48)
    lines: list[IdleCutsceneLine] = Field(min_length=1, max_length=16)

    model_config = {"populate_by_name": True}


class IdleHeroDef(BaseModel):
    id: str = Field(max_length=48)
    name: str = Field(min_length=1, max_length=40)
    role: str = Field(min_length=1, max_length=40)
    avatar_id: Literal["mage", "goddess", "dragon", "paladin", "ranger", "orc"] = Field(
        default="mage", alias="avatarId"
    )
    base_dps: int = Field(alias="baseDps", ge=0, le=5000)
    upgrade_cost: int = Field(alias="upgradeCost", ge=1, le=10000)
    unlocked_at_start: bool = Field(default=True, alias="unlockedAtStart")
    skill_name: str = Field(default="Атака", alias="skillName", max_length=48)
    skill_damage: int = Field(default=120, alias="skillDamage", ge=1, le=50000)
    skill_cooldown_sec: int = Field(default=8, alias="skillCooldownSec", ge=2, le=60)

    model_config = {"populate_by_name": True}


class IdleWaveDef(BaseModel):
    id: str = Field(max_length=48)
    kind: Literal["mob", "miniboss", "boss"] = "mob"
    enemy_name: str = Field(alias="enemyName", min_length=1, max_length=48)
    enemy_type: Literal["orc_axe", "orc_boss", "orc_assassin", "skeleton", "slime_king"] = Field(
        default="orc_axe", alias="enemyType"
    )
    hp: int = Field(ge=10, le=500000)
    gold_reward: int = Field(alias="goldReward", ge=1, le=10000)
    timer_sec: int | None = Field(default=None, alias="timerSec", ge=5, le=120)

    model_config = {"populate_by_name": True}


class IdleStageDef(BaseModel):
    stage_number: int = Field(alias="stageNumber", ge=1, le=50)
    name: str = Field(min_length=1, max_length=64)
    biome: Literal["forest", "ruins", "lava", "frost"] = "forest"
    waves: list[IdleWaveDef] = Field(min_length=1, max_length=12)

    model_config = {"populate_by_name": True}


class IdleQuestDef(BaseModel):
    id: str = Field(max_length=48)
    title: str = Field(min_length=1, max_length=120)
    kind: Literal["kill_dragon", "kill_boss", "kill_any", "reach_stage", "upgrade_hero"]
    target: int = Field(ge=1, le=1000)
    reward_gold: int = Field(alias="rewardGold", ge=1, le=10000)

    model_config = {"populate_by_name": True}


class IdleCompanionDef(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    tap_damage: int = Field(alias="tapDamage", ge=1, le=10000)
    auto_interval_ms: int = Field(alias="autoIntervalMs", ge=250, le=10000)
    upgrade_cost: int = Field(alias="upgradeCost", ge=1, le=5000)
    upgrade_scale: float = Field(alias="upgradeScale", ge=1.05, le=3.0)

    model_config = {"populate_by_name": True}


class IdleRpgWorld(BaseModel):
    subtitle: str = Field(default="кликер idle онлайн RPG", max_length=64)
    version: str = Field(default="9.1.3a", max_length=24)
    show_loading_splash: bool = Field(default=True, alias="showLoadingSplash")
    biome: Literal["forest", "ruins", "lava", "frost"] = "forest"
    companion: IdleCompanionDef
    heroes: list[IdleHeroDef] = Field(min_length=1, max_length=8)
    stages: list[IdleStageDef] = Field(min_length=1, max_length=20)
    quests: list[IdleQuestDef] = Field(default_factory=list, max_length=20)
    intro_cutscene: list[IdleCutsceneLine] = Field(default_factory=list, alias="introCutscene", max_length=16)
    mid_cutscenes: list[IdleMidCutscene] = Field(default_factory=list, alias="midCutscenes", max_length=8)

    model_config = {"populate_by_name": True}


class MemeCardDef(BaseModel):
    id: str = Field(max_length=48)
    name: str = Field(min_length=1, max_length=64)
    origin: Literal["ru", "world"] = "ru"
    phrase: str = Field(max_length=140)
    fact: str = Field(max_length=240)
    image_url: str = Field(alias="imageUrl", max_length=200)
    unlock_cost: int = Field(alias="unlockCost", ge=0, le=1000000)
    power: int = Field(ge=1, le=10000)
    hp: int = Field(ge=10, le=100000)
    ult_name: str = Field(alias="ultName", max_length=64)

    model_config = {"populate_by_name": True}


class MemeArenaWorld(BaseModel):
    subtitle: str = Field(default="Битва мемов", max_length=80)
    memes: list[MemeCardDef] = Field(min_length=3, max_length=40)


class ChatSimChoice(BaseModel):
    id: str = Field(max_length=48)
    text: str = Field(min_length=1, max_length=180)
    next_node_id: str = Field(alias="nextNodeId", max_length=48)
    gem_cost: int | None = Field(default=None, alias="gemCost", ge=0, le=500)
    gem_reward: int | None = Field(default=None, alias="gemReward", ge=0, le=500)
    trust_delta: int | None = Field(default=None, alias="trustDelta", ge=-100, le=100)
    tag: str | None = Field(default=None, max_length=40)

    model_config = {"populate_by_name": True}


class ChatSimIncomingMsg(BaseModel):
    text: str = Field(min_length=1, max_length=260)
    time: str | None = Field(default=None, max_length=16)
    delay_ms: int | None = Field(default=None, alias="delayMs", ge=0, le=5000)

    model_config = {"populate_by_name": True}


class ChatSimNode(BaseModel):
    id: str = Field(max_length=48)
    incoming: list[ChatSimIncomingMsg] = Field(default_factory=list, max_length=8)
    reaction_label: str | None = Field(default=None, alias="reactionLabel", max_length=120)
    choices: list[ChatSimChoice] = Field(default_factory=list, max_length=5)
    ending_title: str | None = Field(default=None, alias="endingTitle", max_length=80)
    ending_kind: Literal["win", "neutral", "drama"] | None = Field(default=None, alias="endingKind")
    ending_summary: str | None = Field(default=None, alias="endingSummary", max_length=240)

    model_config = {"populate_by_name": True}


class ChatSimThread(BaseModel):
    id: str = Field(max_length=48)
    name: str = Field(min_length=1, max_length=48)
    subtitle: str = Field(default="", max_length=64)
    phone_or_tag: str = Field(alias="phoneOrTag", max_length=64)
    avatar_url: str | None = Field(default=None, alias="avatarUrl", max_length=200)
    avatar_tone: str = Field(default="#21A038", alias="avatarTone", max_length=24)
    status_text: str = Field(default="в сети", alias="statusText", max_length=32)
    bio: str = Field(default="", max_length=240)
    intro_context: str = Field(default="", alias="introContext", max_length=260)
    start_node_id: str = Field(alias="startNodeId", max_length=48)
    initial_trust: int = Field(default=40, alias="initialTrust", ge=0, le=100)
    nodes: dict[str, ChatSimNode] = Field(min_length=1, max_length=40)

    model_config = {"populate_by_name": True}


class ChatSimWorld(BaseModel):
    subtitle: str = Field(default="Симулятор переписки", max_length=80)
    start_gems: int = Field(default=30, alias="startGems", ge=0, le=1000)
    threads: list[ChatSimThread] = Field(min_length=1, max_length=10)

    model_config = {"populate_by_name": True}


class AssetRef(BaseModel):
    hash: str = Field(max_length=128)
    source: Literal["library", "generated", "uploaded"] = "library"
    prompt: str | None = Field(default=None, max_length=160)
    status: Literal["approved", "pending_review", "rejected"] = "approved"


class ManifestLimits(BaseModel):
    max_nodes: int = Field(default=12, alias="maxNodes", ge=2, le=512)
    max_play_seconds: int = Field(default=90, alias="maxPlaySeconds", ge=15, le=600)

    model_config = {"populate_by_name": True}


class CustomWorld(BaseModel):
    description: str = Field(default="Кастомная игра от ГигаЧата", max_length=400)
    controls_hint: str = Field(
        default="Стрелки / W A S D и мышь", alias="controlsHint", max_length=280
    )
    map_description: str | None = Field(
        default=None, alias="mapDescription", max_length=600
    )
    ui_description: str | None = Field(
        default=None, alias="uiDescription", max_length=600
    )
    touch_preset: Literal["racing", "dpad", "arcade", "pointer", "click"] = Field(
        default="dpad", alias="touchPreset"
    )
    assets_used: list[str] = Field(
        default_factory=list, alias="assetsUsed", max_length=24
    )
    world_data: dict[str, Any] | None = Field(default=None, alias="worldData")
    code: str = Field(min_length=20, max_length=40000)

    model_config = {"populate_by_name": True}


World3DGenre = Literal[
    "obby3d",
    "racing3d",
    "shooter3d",
    "runner3d",
    "craft3d",
    "space3d",
]
World3DSkyPreset = Literal[
    "day",
    "sunset",
    "night",
    "space",
    "cyber",
    "winter",
    "lava",
]


class World3DPhysics(BaseModel):
    gravity: float = Field(default=24.0, ge=0.0, le=60.0)
    jump_force: float = Field(default=10.5, alias="jumpForce", ge=4.0, le=30.0)
    move_speed: float = Field(default=8.5, alias="moveSpeed", ge=2.0, le=30.0)
    player_hp: int = Field(default=5, alias="playerHp", ge=1, le=25)

    model_config = {"populate_by_name": True}


class World3DPlatform(BaseModel):
    x: float = Field(ge=-3000, le=3000)
    y: float = Field(ge=-40, le=120)
    z: float = Field(ge=-3000, le=3000)
    w: float = Field(default=4.0, ge=0.5, le=120.0)
    h: float = Field(default=1.0, ge=0.2, le=40.0)
    d: float = Field(default=4.0, ge=0.5, le=120.0)
    kind: Literal["solid", "moving", "bounce", "hazard", "checkpoint", "goal"] = "solid"
    tex: str | None = Field(default=None, max_length=64)
    move_axis: Literal["x", "y", "z"] | None = Field(default=None, alias="moveAxis")
    move_range: float | None = Field(default=None, alias="moveRange", ge=0, le=40)
    move_speed: float | None = Field(default=None, alias="moveSpeed", ge=0.1, le=12)

    model_config = {"populate_by_name": True}


class World3DCollectible(BaseModel):
    x: float = Field(ge=-3000, le=3000)
    y: float = Field(default=1.0, ge=-40, le=120)
    z: float = Field(ge=-3000, le=3000)
    kind: Literal["coin", "star", "jewel", "medkit", "nitro", "key"] = "coin"
    value: int = Field(default=25, ge=1, le=500)
    model: str | None = Field(default=None, max_length=64)


class World3DEnemy(BaseModel):
    x: float = Field(ge=-3000, le=3000)
    y: float = Field(default=0.0, ge=-40, le=120)
    z: float = Field(ge=-3000, le=3000)
    hp: int = Field(default=3, ge=1, le=200)
    speed: float = Field(default=4.5, ge=0.5, le=24.0)
    behavior: Literal["patrol", "chase", "shooter", "turret"] = "chase"
    model: str | None = Field(default=None, max_length=64)
    boss: bool = False
    name: str | None = Field(default=None, max_length=48)


class World3DObstacle(BaseModel):
    x: float = Field(ge=-3000, le=3000)
    y: float = Field(default=0.0, ge=-40, le=120)
    z: float = Field(ge=-3000, le=3000)
    w: float | None = Field(default=None, ge=0.3, le=60.0)
    h: float | None = Field(default=None, ge=0.3, le=60.0)
    d: float | None = Field(default=None, ge=0.3, le=60.0)
    kind: Literal["wall", "crate", "tree", "rock", "building", "hazard", "ramp", "ring"] = "crate"
    model: str | None = Field(default=None, max_length=64)
    tex: str | None = Field(default=None, max_length=64)


class World3DDialogue(BaseModel):
    trigger: Literal["start", "mid", "boss", "win"] = "start"
    speaker: str = Field(default="Навигатор 3D", max_length=48)
    text: str = Field(min_length=1, max_length=220)


class World3DConfig(BaseModel):
    genre: World3DGenre = "obby3d"
    subtitle: str = Field(default="Трёхмерный игровой мир на Three.js", max_length=280)
    controls_hint: str = Field(
        default="WASD / Стрелки — движение, Пробел — прыжок/действие, мышь — обзор/огонь, V — вид 1P/3P",
        alias="controlsHint",
        max_length=280,
    )
    map_description: str | None = Field(
        default=None, alias="mapDescription", max_length=600
    )
    ui_description: str | None = Field(
        default=None, alias="uiDescription", max_length=600
    )
    code3d: str | None = Field(default=None, alias="code3d", max_length=40000)
    camera_mode: Literal["third_person", "first_person", "chase", "orbit"] = Field(
        default="third_person", alias="cameraMode"
    )
    sky_preset: World3DSkyPreset = Field(default="day", alias="skyPreset")
    fog_color: str | None = Field(default=None, alias="fogColor", max_length=24)
    ground_texture: str = Field(default="tex-grass", alias="groundTexture", max_length=64)
    wall_texture: str = Field(default="tex-brick-castle", alias="wallTexture", max_length=64)
    hero_model: str = Field(default="m3d-hero-platformer", alias="heroModel", max_length=64)
    enemy_model: str = Field(default="m3d-enemy-flying", alias="enemyModel", max_length=64)
    boss_model: str = Field(default="m3d-enemy-orc", alias="bossModel", max_length=64)
    collectible_model: str = Field(default="m3d-coin", alias="collectibleModel", max_length=64)
    goal_model: str = Field(default="m3d-flag", alias="goalModel", max_length=64)
    prop_models: list[str] = Field(default_factory=list, alias="propModels", max_length=16)
    physics: World3DPhysics = Field(default_factory=World3DPhysics)
    goal_type: Literal[
        "reach_goal",
        "collect_all",
        "defeat_all",
        "finish_race",
        "survive_waves",
        "mine_target",
    ] = Field(default="reach_goal", alias="goalType")
    target_score: int = Field(default=150, alias="targetScore", ge=10, le=10000)
    target_distance: int = Field(default=260, alias="targetDistance", ge=40, le=3000)
    platforms: list[World3DPlatform] = Field(default_factory=list, max_length=96)
    collectibles: list[World3DCollectible] = Field(default_factory=list, max_length=96)
    enemies: list[World3DEnemy] = Field(default_factory=list, max_length=48)
    obstacles: list[World3DObstacle] = Field(default_factory=list, max_length=160)
    dialogues: list[World3DDialogue] = Field(default_factory=list, max_length=8)

    model_config = {"populate_by_name": True}


class AchievementDef(BaseModel):
    """Ситуативное достижение конкретного плейса."""

    id: str = Field(min_length=2, max_length=48)
    title: str = Field(min_length=2, max_length=64)
    description: str = Field(min_length=2, max_length=160)
    trigger: str | None = Field(default=None, max_length=96)
    reward_coins: int = Field(default=15, alias="rewardCoins", ge=0, le=200)

    model_config = {"populate_by_name": True}


class GameManifest(BaseModel):
    """Строгая схема данных игры или изолированного SberScript-рантайма."""

    schema_version: Literal[1] = Field(default=1, alias="schema")
    template: TemplateType
    title: str = Field(min_length=2, max_length=64)
    theme: ThemeType = "space"
    hero: HeroSlot = Field(default_factory=HeroSlot)
    obby: ObbyWorld | None = None
    quest: QuestWorld | None = None
    merge: MergeWorld | None = None
    clicker: ClickerWorld | None = None
    runner: RunnerWorld | None = None
    match: MatchWorld | None = None
    dressup: DressupWorld | None = None
    builder: BuilderWorld | None = None
    construct_world: ConstructWorld | None = Field(default=None, alias="construct")
    clinic: ClinicWorld | None = None
    arcade: ArcadeWorld | None = None
    idle_rpg: IdleRpgWorld | None = Field(default=None, alias="idleRpg")
    chat_sim: ChatSimWorld | None = Field(default=None, alias="chatSim")
    meme_arena: MemeArenaWorld | None = Field(default=None, alias="memeArena")
    world3d: World3DConfig | None = Field(default=None, alias="world3d")
    custom: CustomWorld | None = None
    achievements: list[AchievementDef] = Field(default_factory=list, max_length=16)
    rules: list[RuleBlock] = Field(default_factory=list, max_length=24)
    assets: dict[str, AssetRef] = Field(default_factory=dict)
    limits: ManifestLimits = Field(default_factory=ManifestLimits)

    model_config = {"populate_by_name": True}

    @field_validator("title")
    @classmethod
    def no_links_in_title(cls, v: str) -> str:
        lower = v.lower()
        if "http://" in lower or "https://" in lower or "www." in lower:
            raise ValueError("Ссылки в названии запрещены")
        return v.strip()


class GenerationRefusal(BaseModel):
    status: Literal["refused"] = "refused"
    message: str
    safe_themes: list[str]
