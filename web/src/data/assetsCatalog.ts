export interface CatalogAsset {
  id: string;
  name: string;
  kind: 'sprite' | 'texture' | 'meme' | 'scene';
  category: string;
  url: string;
  tags: string[];
}

export const ASSETS_CATALOG: CatalogAsset[] = [
  {
    "id": "tex-asphalt",
    "name": "Текстура асфальта",
    "kind": "texture",
    "category": "racing",
    "url": "/assets/textures/tex-asphalt.png",
    "tags": [
      "асфальт",
      "дорога",
      "трасса",
      "гонки",
      "машины",
      "шоссе",
      "трек",
      "tex-asphalt",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-brick-castle",
    "name": "Каменная кладка замка",
    "kind": "texture",
    "category": "fantasy",
    "url": "/assets/textures/tex-brick-castle.png",
    "tags": [
      "замок",
      "стена",
      "камень",
      "рыцарь",
      "подземелье",
      "лабиринт",
      "tex-brick-castle",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-brick-red",
    "name": "Красный городской кирпич",
    "kind": "texture",
    "category": "city",
    "url": "/assets/textures/tex-brick-red.png",
    "tags": [
      "кирпич",
      "город",
      "стена",
      "платформер",
      "улица",
      "tex-brick-red",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-carpet-mansion",
    "name": "Ковёр старинного особняка",
    "kind": "texture",
    "category": "quest",
    "url": "/assets/textures/tex-carpet-mansion.png",
    "tags": [
      "ковер",
      "ковёр",
      "особняк",
      "квест",
      "тайна",
      "tex-carpet-mansion",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-checker-finish",
    "name": "Шахматный финиш",
    "kind": "texture",
    "category": "racing",
    "url": "/assets/textures/tex-checker-finish.png",
    "tags": [
      "финиш",
      "гонки",
      "шахматы",
      "доска",
      "флаг",
      "tex-checker-finish",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-clinic-tile",
    "name": "Больничная стерильная плитка",
    "kind": "texture",
    "category": "clinic",
    "url": "/assets/textures/tex-clinic-tile.png",
    "tags": [
      "клиника",
      "больница",
      "врач",
      "дантист",
      "плитка",
      "кафель",
      "tex-clinic-tile",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-cyber-grid",
    "name": "Кибер-сетка тёмная",
    "kind": "texture",
    "category": "scifi",
    "url": "/assets/textures/tex-cyber-grid.png",
    "tags": [
      "кибер",
      "неон",
      "сетка",
      "сбер",
      "аркада",
      "робот",
      "дрон",
      "бпла",
      "tex-cyber-grid",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-football-pitch",
    "name": "Футбольное поле с разметкой",
    "kind": "texture",
    "category": "sport",
    "url": "/assets/textures/tex-football-pitch.png",
    "tags": [
      "футбол",
      "поле",
      "газон",
      "мяч",
      "спорт",
      "разметка",
      "стадион",
      "tex-football-pitch",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-gold-treasure",
    "name": "Золотая сокровищница",
    "kind": "texture",
    "category": "fantasy",
    "url": "/assets/textures/tex-gold-treasure.png",
    "tags": [
      "золото",
      "сокровища",
      "клад",
      "монеты",
      "победа",
      "tex-gold-treasure",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-grass",
    "name": "Текстура зелёной травы",
    "kind": "texture",
    "category": "nature",
    "url": "/assets/textures/tex-grass.png",
    "tags": [
      "трава",
      "газон",
      "лес",
      "природа",
      "поляна",
      "земля",
      "tex-grass",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-ice",
    "name": "Ледяной каток",
    "kind": "texture",
    "category": "winter",
    "url": "/assets/textures/tex-ice.png",
    "tags": [
      "лед",
      "лёд",
      "каток",
      "зима",
      "скольжение",
      "хоккей",
      "tex-ice",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-lava",
    "name": "Раскалённая лава",
    "kind": "texture",
    "category": "hazard",
    "url": "/assets/textures/tex-lava.png",
    "tags": [
      "лава",
      "вулкан",
      "огонь",
      "ловушка",
      "опасность",
      "tex-lava",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-metal-bunker",
    "name": "Металлические листы бункера",
    "kind": "texture",
    "category": "scifi",
    "url": "/assets/textures/tex-metal-bunker.png",
    "tags": [
      "металл",
      "бункер",
      "бпла",
      "робот",
      "база",
      "станция",
      "tex-metal-bunker",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-mud-farm",
    "name": "Вспаханная земля для фермы",
    "kind": "texture",
    "category": "farm",
    "url": "/assets/textures/tex-mud-farm.png",
    "tags": [
      "ферма",
      "грядка",
      "земля",
      "огород",
      "урожай",
      "овощи",
      "tex-mud-farm",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-sand",
    "name": "Песок и пустыня",
    "kind": "texture",
    "category": "nature",
    "url": "/assets/textures/tex-sand.png",
    "tags": [
      "песок",
      "пляж",
      "пустыня",
      "пират",
      "остров",
      "море",
      "tex-sand",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-sber-neon",
    "name": "Техно-гексы Сбера",
    "kind": "texture",
    "category": "scifi",
    "url": "/assets/textures/tex-sber-neon.png",
    "tags": [
      "сбер",
      "гекс",
      "техно",
      "будущее",
      "арена",
      "tex-sber-neon",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-snow",
    "name": "Снежное поле",
    "kind": "texture",
    "category": "winter",
    "url": "/assets/textures/tex-snow.png",
    "tags": [
      "снег",
      "зима",
      "новый год",
      "мороз",
      "сугроб",
      "tex-snow",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-space-stars",
    "name": "Звёздный космос",
    "kind": "texture",
    "category": "space",
    "url": "/assets/textures/tex-space-stars.png",
    "tags": [
      "космос",
      "звезды",
      "звёзды",
      "галактика",
      "корабль",
      "нло",
      "астероид",
      "tex-space-stars",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-water",
    "name": "Водная гладь",
    "kind": "texture",
    "category": "nature",
    "url": "/assets/textures/tex-water.png",
    "tags": [
      "вода",
      "море",
      "океан",
      "река",
      "лодка",
      "рыба",
      "tex-water",
      "текстура",
      "фон",
      "пол"
    ]
  },
  {
    "id": "tex-wood-plank",
    "name": "Деревянный пол и доски",
    "kind": "texture",
    "category": "craft",
    "url": "/assets/textures/tex-wood-plank.png",
    "tags": [
      "дерево",
      "пол",
      "доски",
      "дом",
      "пират",
      "корабль",
      "палуба",
      "tex-wood-plank",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "hd-animal-cat",
    "name": "Кот",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-animal-cat.png",
    "tags": [
      "animal",
      "cat",
      "животное",
      "зверь",
      "питомец",
      "тамагочи",
      "зоопарк",
      "кот",
      "hd-animal-cat"
    ]
  },
  {
    "id": "hd-animal-dino",
    "name": "Динозавр",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-animal-dino.png",
    "tags": [
      "animal",
      "dino",
      "животное",
      "зверь",
      "питомец",
      "тамагочи",
      "зоопарк",
      "динозавр",
      "hd-animal-dino"
    ]
  },
  {
    "id": "hd-animal-dog",
    "name": "Собака",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-animal-dog.png",
    "tags": [
      "animal",
      "dog",
      "животное",
      "зверь",
      "питомец",
      "тамагочи",
      "зоопарк",
      "собака",
      "hd-animal-dog"
    ]
  },
  {
    "id": "hd-animal-dragon",
    "name": "Дракон",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-animal-dragon.png",
    "tags": [
      "animal",
      "dragon",
      "животное",
      "зверь",
      "питомец",
      "тамагочи",
      "зоопарк",
      "дракон",
      "hd-animal-dragon"
    ]
  },
  {
    "id": "hd-animal-fox",
    "name": "Лиса",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-animal-fox.png",
    "tags": [
      "animal",
      "fox",
      "животное",
      "зверь",
      "питомец",
      "тамагочи",
      "зоопарк",
      "лиса",
      "hd-animal-fox"
    ]
  },
  {
    "id": "hd-animal-owl",
    "name": "Сова",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-animal-owl.png",
    "tags": [
      "animal",
      "owl",
      "животное",
      "зверь",
      "питомец",
      "тамагочи",
      "зоопарк",
      "сова",
      "hd-animal-owl"
    ]
  },
  {
    "id": "hd-animal-shark",
    "name": "Акула",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-animal-shark.png",
    "tags": [
      "animal",
      "shark",
      "животное",
      "зверь",
      "питомец",
      "тамагочи",
      "зоопарк",
      "акула",
      "hd-animal-shark"
    ]
  },
  {
    "id": "hd-animal-unicorn",
    "name": "Единорог",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-animal-unicorn.png",
    "tags": [
      "animal",
      "unicorn",
      "животное",
      "зверь",
      "питомец",
      "тамагочи",
      "зоопарк",
      "единорог",
      "hd-animal-unicorn"
    ]
  },
  {
    "id": "hd-bullet-cannonball",
    "name": "Bullet cannonball",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-bullet-cannonball.png",
    "tags": [
      "bullet",
      "cannonball",
      "bullet cannonball",
      "hd-bullet-cannonball"
    ]
  },
  {
    "id": "hd-bullet-laser-blue",
    "name": "Bullet laser blue",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-bullet-laser-blue.png",
    "tags": [
      "bullet",
      "laser",
      "blue",
      "bullet laser blue",
      "hd-bullet-laser-blue"
    ]
  },
  {
    "id": "hd-bullet-laser-green",
    "name": "Bullet laser green",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-bullet-laser-green.png",
    "tags": [
      "bullet",
      "laser",
      "green",
      "bullet laser green",
      "hd-bullet-laser-green"
    ]
  },
  {
    "id": "hd-bullet-laser-red",
    "name": "Bullet laser red",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-bullet-laser-red.png",
    "tags": [
      "bullet",
      "laser",
      "red",
      "bullet laser red",
      "hd-bullet-laser-red"
    ]
  },
  {
    "id": "hd-clinic-stetho",
    "name": "Стетоскоп",
    "kind": "sprite",
    "category": "clinic",
    "url": "/assets/hd/hd-clinic-stetho.png",
    "tags": [
      "clinic",
      "stetho",
      "клиника",
      "врач",
      "медицина",
      "больница",
      "зубы",
      "дантист",
      "стетоскоп",
      "hd-clinic-stetho"
    ]
  },
  {
    "id": "hd-clinic-syringe",
    "name": "Шприц",
    "kind": "sprite",
    "category": "clinic",
    "url": "/assets/hd/hd-clinic-syringe.png",
    "tags": [
      "clinic",
      "syringe",
      "клиника",
      "врач",
      "медицина",
      "больница",
      "зубы",
      "дантист",
      "шприц",
      "hd-clinic-syringe"
    ]
  },
  {
    "id": "hd-clinic-tooth",
    "name": "Зуб",
    "kind": "sprite",
    "category": "clinic",
    "url": "/assets/hd/hd-clinic-tooth.png",
    "tags": [
      "clinic",
      "tooth",
      "клиника",
      "врач",
      "медицина",
      "больница",
      "зубы",
      "дантист",
      "зуб",
      "hd-clinic-tooth"
    ]
  },
  {
    "id": "hd-decor-bush",
    "name": "Decor bush",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-bush.png",
    "tags": [
      "decor",
      "bush",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor bush",
      "hd-decor-bush"
    ]
  },
  {
    "id": "hd-decor-cactus",
    "name": "Decor cactus",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-cactus.png",
    "tags": [
      "decor",
      "cactus",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor cactus",
      "hd-decor-cactus"
    ]
  },
  {
    "id": "hd-decor-castle",
    "name": "Decor castle",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-castle.png",
    "tags": [
      "decor",
      "castle",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor castle",
      "hd-decor-castle"
    ]
  },
  {
    "id": "hd-decor-crate-metal",
    "name": "Decor crate metal",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-crate-metal.png",
    "tags": [
      "decor",
      "crate",
      "metal",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor crate metal",
      "hd-decor-crate-metal"
    ]
  },
  {
    "id": "hd-decor-fence",
    "name": "Decor fence",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-fence.png",
    "tags": [
      "decor",
      "fence",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor fence",
      "hd-decor-fence"
    ]
  },
  {
    "id": "hd-decor-flower-blue",
    "name": "Decor flower blue",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-flower-blue.png",
    "tags": [
      "decor",
      "flower",
      "blue",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor flower blue",
      "hd-decor-flower-blue"
    ]
  },
  {
    "id": "hd-decor-flower-red",
    "name": "Decor flower red",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-flower-red.png",
    "tags": [
      "decor",
      "flower",
      "red",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor flower red",
      "hd-decor-flower-red"
    ]
  },
  {
    "id": "hd-decor-sandbag",
    "name": "Decor sandbag",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-sandbag.png",
    "tags": [
      "decor",
      "sandbag",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor sandbag",
      "hd-decor-sandbag"
    ]
  },
  {
    "id": "hd-decor-sign",
    "name": "Decor sign",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-sign.png",
    "tags": [
      "decor",
      "sign",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor sign",
      "hd-decor-sign"
    ]
  },
  {
    "id": "hd-decor-torch",
    "name": "Decor torch",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-torch.png",
    "tags": [
      "decor",
      "torch",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor torch",
      "hd-decor-torch"
    ]
  },
  {
    "id": "hd-decor-tree-green",
    "name": "Decor tree green",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-tree-green.png",
    "tags": [
      "decor",
      "tree",
      "green",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor tree green",
      "hd-decor-tree-green"
    ]
  },
  {
    "id": "hd-decor-tree-orange",
    "name": "Decor tree orange",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-decor-tree-orange.png",
    "tags": [
      "decor",
      "tree",
      "orange",
      "декор",
      "природа",
      "объект",
      "дерево",
      "decor tree orange",
      "hd-decor-tree-orange"
    ]
  },
  {
    "id": "hd-enemy-barnacle",
    "name": "Enemy barnacle",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-barnacle.png",
    "tags": [
      "enemy",
      "barnacle",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy barnacle",
      "hd-enemy-barnacle"
    ]
  },
  {
    "id": "hd-enemy-bear",
    "name": "Enemy bear",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-bear.png",
    "tags": [
      "enemy",
      "bear",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy bear",
      "hd-enemy-bear"
    ]
  },
  {
    "id": "hd-enemy-bee",
    "name": "Enemy bee",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-bee.png",
    "tags": [
      "enemy",
      "bee",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy bee",
      "hd-enemy-bee"
    ]
  },
  {
    "id": "hd-enemy-croc",
    "name": "Enemy croc",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-croc.png",
    "tags": [
      "enemy",
      "croc",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy croc",
      "hd-enemy-croc"
    ]
  },
  {
    "id": "hd-enemy-fish",
    "name": "Enemy fish",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-fish.png",
    "tags": [
      "enemy",
      "fish",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy fish",
      "hd-enemy-fish"
    ]
  },
  {
    "id": "hd-enemy-fly",
    "name": "Enemy fly",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-fly.png",
    "tags": [
      "enemy",
      "fly",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy fly",
      "hd-enemy-fly"
    ]
  },
  {
    "id": "hd-enemy-frog",
    "name": "Enemy frog",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-frog.png",
    "tags": [
      "enemy",
      "frog",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy frog",
      "hd-enemy-frog"
    ]
  },
  {
    "id": "hd-enemy-ghost",
    "name": "Enemy ghost",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-ghost.png",
    "tags": [
      "enemy",
      "ghost",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy ghost",
      "hd-enemy-ghost"
    ]
  },
  {
    "id": "hd-enemy-meteor-big",
    "name": "Enemy meteor big",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-meteor-big.png",
    "tags": [
      "enemy",
      "meteor",
      "big",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy meteor big",
      "hd-enemy-meteor-big"
    ]
  },
  {
    "id": "hd-enemy-meteor-med",
    "name": "Enemy meteor med",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-meteor-med.png",
    "tags": [
      "enemy",
      "meteor",
      "med",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy meteor med",
      "hd-enemy-meteor-med"
    ]
  },
  {
    "id": "hd-enemy-robot-red",
    "name": "Enemy robot red",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-robot-red.png",
    "tags": [
      "enemy",
      "robot",
      "red",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy robot red",
      "hd-enemy-robot-red"
    ]
  },
  {
    "id": "hd-enemy-ship-black",
    "name": "Enemy ship black",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-ship-black.png",
    "tags": [
      "enemy",
      "ship",
      "black",
      "космос",
      "звездолет",
      "звёздолёт",
      "шутер",
      "галактика",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy ship black",
      "hd-enemy-ship-black"
    ]
  },
  {
    "id": "hd-enemy-ship-blue",
    "name": "Enemy ship blue",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-ship-blue.png",
    "tags": [
      "enemy",
      "ship",
      "blue",
      "космос",
      "звездолет",
      "звёздолёт",
      "шутер",
      "галактика",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy ship blue",
      "hd-enemy-ship-blue"
    ]
  },
  {
    "id": "hd-enemy-ship-red",
    "name": "Enemy ship red",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-ship-red.png",
    "tags": [
      "enemy",
      "ship",
      "red",
      "космос",
      "звездолет",
      "звёздолёт",
      "шутер",
      "галактика",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy ship red",
      "hd-enemy-ship-red"
    ]
  },
  {
    "id": "hd-enemy-slime-green",
    "name": "Enemy slime green",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-slime-green.png",
    "tags": [
      "enemy",
      "slime",
      "green",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy slime green",
      "hd-enemy-slime-green"
    ]
  },
  {
    "id": "hd-enemy-slime-purple",
    "name": "Enemy slime purple",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-slime-purple.png",
    "tags": [
      "enemy",
      "slime",
      "purple",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy slime purple",
      "hd-enemy-slime-purple"
    ]
  },
  {
    "id": "hd-enemy-snail",
    "name": "Enemy snail",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-snail.png",
    "tags": [
      "enemy",
      "snail",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy snail",
      "hd-enemy-snail"
    ]
  },
  {
    "id": "hd-enemy-spider",
    "name": "Enemy spider",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-spider.png",
    "tags": [
      "enemy",
      "spider",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy spider",
      "hd-enemy-spider"
    ]
  },
  {
    "id": "hd-enemy-tank-red",
    "name": "Enemy tank red",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-tank-red.png",
    "tags": [
      "enemy",
      "tank",
      "red",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy tank red",
      "hd-enemy-tank-red"
    ]
  },
  {
    "id": "hd-enemy-uav-scout",
    "name": "Enemy uav scout",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-uav-scout.png",
    "tags": [
      "enemy",
      "uav",
      "scout",
      "бпла",
      "дрон",
      "космос",
      "арена",
      "шутер",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy uav scout",
      "hd-enemy-uav-scout"
    ]
  },
  {
    "id": "hd-enemy-uav-strike",
    "name": "Enemy uav strike",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-uav-strike.png",
    "tags": [
      "enemy",
      "uav",
      "strike",
      "бпла",
      "дрон",
      "космос",
      "арена",
      "шутер",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy uav strike",
      "hd-enemy-uav-strike"
    ]
  },
  {
    "id": "hd-enemy-ufo-green",
    "name": "Enemy ufo green",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-ufo-green.png",
    "tags": [
      "enemy",
      "ufo",
      "green",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy ufo green",
      "hd-enemy-ufo-green"
    ]
  },
  {
    "id": "hd-enemy-ufo-red",
    "name": "Enemy ufo red",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-ufo-red.png",
    "tags": [
      "enemy",
      "ufo",
      "red",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy ufo red",
      "hd-enemy-ufo-red"
    ]
  },
  {
    "id": "hd-enemy-villain",
    "name": "Enemy villain",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-villain.png",
    "tags": [
      "enemy",
      "villain",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy villain",
      "hd-enemy-villain"
    ]
  },
  {
    "id": "hd-enemy-zombie",
    "name": "Enemy zombie",
    "kind": "sprite",
    "category": "enemy",
    "url": "/assets/hd/hd-enemy-zombie.png",
    "tags": [
      "enemy",
      "zombie",
      "враг",
      "монстр",
      "босс",
      "препятствие",
      "enemy zombie",
      "hd-enemy-zombie"
    ]
  },
  {
    "id": "hd-fantasy-fire",
    "name": "Огонь",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-fire.png",
    "tags": [
      "fantasy",
      "fire",
      "фэнтези",
      "магия",
      "рыцарь",
      "приключение",
      "босс",
      "квест",
      "огонь",
      "hd-fantasy-fire"
    ]
  },
  {
    "id": "hd-fantasy-ice",
    "name": "Снежинка",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-ice.png",
    "tags": [
      "fantasy",
      "ice",
      "фэнтези",
      "магия",
      "рыцарь",
      "приключение",
      "босс",
      "квест",
      "снежинка",
      "hd-fantasy-ice"
    ]
  },
  {
    "id": "hd-fantasy-lightning",
    "name": "Молния",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-lightning.png",
    "tags": [
      "fantasy",
      "lightning",
      "фэнтези",
      "магия",
      "рыцарь",
      "приключение",
      "босс",
      "квест",
      "молния",
      "hd-fantasy-lightning"
    ]
  },
  {
    "id": "hd-fantasy-ninja",
    "name": "Ниндзя",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-ninja.png",
    "tags": [
      "fantasy",
      "ninja",
      "фэнтези",
      "магия",
      "рыцарь",
      "приключение",
      "босс",
      "квест",
      "ниндзя",
      "hd-fantasy-ninja"
    ]
  },
  {
    "id": "hd-fantasy-potion",
    "name": "Волшебное зелье",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-potion.png",
    "tags": [
      "fantasy",
      "potion",
      "фэнтези",
      "магия",
      "рыцарь",
      "приключение",
      "босс",
      "квест",
      "волшебное зелье",
      "hd-fantasy-potion"
    ]
  },
  {
    "id": "hd-fantasy-robot",
    "name": "Робот",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-robot.png",
    "tags": [
      "fantasy",
      "robot",
      "фэнтези",
      "магия",
      "рыцарь",
      "приключение",
      "босс",
      "квест",
      "робот",
      "hd-fantasy-robot"
    ]
  },
  {
    "id": "hd-fantasy-wizard",
    "name": "Волшебник",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-wizard.png",
    "tags": [
      "fantasy",
      "wizard",
      "фэнтези",
      "магия",
      "рыцарь",
      "приключение",
      "босс",
      "квест",
      "волшебник",
      "hd-fantasy-wizard"
    ]
  },
  {
    "id": "hd-food-burger",
    "name": "Бургер",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-burger.png",
    "tags": [
      "food",
      "burger",
      "еда",
      "кухня",
      "ферма",
      "пекарня",
      "урожай",
      "кафе",
      "готовка",
      "бургер",
      "hd-food-burger"
    ]
  },
  {
    "id": "hd-food-cake",
    "name": "Торт",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-cake.png",
    "tags": [
      "food",
      "cake",
      "еда",
      "кухня",
      "ферма",
      "пекарня",
      "урожай",
      "кафе",
      "готовка",
      "торт",
      "hd-food-cake"
    ]
  },
  {
    "id": "hd-food-carrot",
    "name": "Морковь",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-carrot.png",
    "tags": [
      "food",
      "carrot",
      "еда",
      "кухня",
      "ферма",
      "пекарня",
      "урожай",
      "кафе",
      "готовка",
      "морковь",
      "hd-food-carrot"
    ]
  },
  {
    "id": "hd-food-coffee",
    "name": "Чашка кофе",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-coffee.png",
    "tags": [
      "food",
      "coffee",
      "еда",
      "кухня",
      "ферма",
      "пекарня",
      "урожай",
      "кафе",
      "готовка",
      "чашка кофе",
      "hd-food-coffee"
    ]
  },
  {
    "id": "hd-food-corn",
    "name": "Кукуруза",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-corn.png",
    "tags": [
      "food",
      "corn",
      "еда",
      "кухня",
      "ферма",
      "пекарня",
      "урожай",
      "кафе",
      "готовка",
      "кукуруза",
      "hd-food-corn"
    ]
  },
  {
    "id": "hd-food-icecream",
    "name": "Мороженое",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-icecream.png",
    "tags": [
      "food",
      "icecream",
      "еда",
      "кухня",
      "ферма",
      "пекарня",
      "урожай",
      "кафе",
      "готовка",
      "мороженое",
      "hd-food-icecream"
    ]
  },
  {
    "id": "hd-food-pizza",
    "name": "Пицца",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-pizza.png",
    "tags": [
      "food",
      "pizza",
      "еда",
      "кухня",
      "ферма",
      "пекарня",
      "урожай",
      "кафе",
      "готовка",
      "пицца",
      "hd-food-pizza"
    ]
  },
  {
    "id": "hd-food-watermelon",
    "name": "Арбуз",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-watermelon.png",
    "tags": [
      "food",
      "watermelon",
      "еда",
      "кухня",
      "ферма",
      "пекарня",
      "урожай",
      "кафе",
      "готовка",
      "арбуз",
      "hd-food-watermelon"
    ]
  },
  {
    "id": "hd-fx-fire",
    "name": "Fx fire",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-fx-fire.png",
    "tags": [
      "fx",
      "fire",
      "fx fire",
      "hd-fx-fire"
    ]
  },
  {
    "id": "hd-hero-adventurer",
    "name": "Hero adventurer",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-adventurer.png",
    "tags": [
      "hero",
      "adventurer",
      "герой",
      "игрок",
      "персонаж",
      "hero adventurer",
      "hd-hero-adventurer"
    ]
  },
  {
    "id": "hd-hero-blue",
    "name": "Hero blue",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-blue.png",
    "tags": [
      "hero",
      "blue",
      "герой",
      "игрок",
      "персонаж",
      "hero blue",
      "hd-hero-blue"
    ]
  },
  {
    "id": "hd-hero-car-blue",
    "name": "Hero car blue",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-car-blue.png",
    "tags": [
      "hero",
      "car",
      "blue",
      "машина",
      "болид",
      "гонки",
      "дрифт",
      "авто",
      "герой",
      "игрок",
      "персонаж",
      "hero car blue",
      "hd-hero-car-blue"
    ]
  },
  {
    "id": "hd-hero-car-red",
    "name": "Hero car red",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-car-red.png",
    "tags": [
      "hero",
      "car",
      "red",
      "машина",
      "болид",
      "гонки",
      "дрифт",
      "авто",
      "герой",
      "игрок",
      "персонаж",
      "hero car red",
      "hd-hero-car-red"
    ]
  },
  {
    "id": "hd-hero-fish",
    "name": "Hero fish",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-fish.png",
    "tags": [
      "hero",
      "fish",
      "герой",
      "игрок",
      "персонаж",
      "hero fish",
      "hd-hero-fish"
    ]
  },
  {
    "id": "hd-hero-green",
    "name": "Hero green",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-green.png",
    "tags": [
      "hero",
      "green",
      "герой",
      "игрок",
      "персонаж",
      "hero green",
      "hd-hero-green"
    ]
  },
  {
    "id": "hd-hero-heroine",
    "name": "Hero heroine",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-heroine.png",
    "tags": [
      "hero",
      "heroine",
      "герой",
      "игрок",
      "персонаж",
      "hero heroine",
      "hd-hero-heroine"
    ]
  },
  {
    "id": "hd-hero-hitman",
    "name": "Hero hitman",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-hitman.png",
    "tags": [
      "hero",
      "hitman",
      "герой",
      "игрок",
      "персонаж",
      "hero hitman",
      "hd-hero-hitman"
    ]
  },
  {
    "id": "hd-hero-knight",
    "name": "Hero knight",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-knight.png",
    "tags": [
      "hero",
      "knight",
      "герой",
      "игрок",
      "персонаж",
      "hero knight",
      "hd-hero-knight"
    ]
  },
  {
    "id": "hd-hero-panda",
    "name": "Hero panda",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-panda.png",
    "tags": [
      "hero",
      "panda",
      "герой",
      "игрок",
      "персонаж",
      "hero panda",
      "hd-hero-panda"
    ]
  },
  {
    "id": "hd-hero-penguin",
    "name": "Hero penguin",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-penguin.png",
    "tags": [
      "hero",
      "penguin",
      "герой",
      "игрок",
      "персонаж",
      "hero penguin",
      "hd-hero-penguin"
    ]
  },
  {
    "id": "hd-hero-pink",
    "name": "Hero pink",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-pink.png",
    "tags": [
      "hero",
      "pink",
      "герой",
      "игрок",
      "персонаж",
      "hero pink",
      "hd-hero-pink"
    ]
  },
  {
    "id": "hd-hero-rabbit",
    "name": "Hero rabbit",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-rabbit.png",
    "tags": [
      "hero",
      "rabbit",
      "герой",
      "игрок",
      "персонаж",
      "hero rabbit",
      "hd-hero-rabbit"
    ]
  },
  {
    "id": "hd-hero-robot",
    "name": "Hero robot",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-robot.png",
    "tags": [
      "hero",
      "robot",
      "герой",
      "игрок",
      "персонаж",
      "hero robot",
      "hd-hero-robot"
    ]
  },
  {
    "id": "hd-hero-ship-blue",
    "name": "Hero ship blue",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-ship-blue.png",
    "tags": [
      "hero",
      "ship",
      "blue",
      "космос",
      "звездолет",
      "звёздолёт",
      "шутер",
      "галактика",
      "герой",
      "игрок",
      "персонаж",
      "hero ship blue",
      "hd-hero-ship-blue"
    ]
  },
  {
    "id": "hd-hero-ship-green",
    "name": "Hero ship green",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-ship-green.png",
    "tags": [
      "hero",
      "ship",
      "green",
      "космос",
      "звездолет",
      "звёздолёт",
      "шутер",
      "галактика",
      "герой",
      "игрок",
      "персонаж",
      "hero ship green",
      "hd-hero-ship-green"
    ]
  },
  {
    "id": "hd-hero-ship-red",
    "name": "Hero ship red",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-ship-red.png",
    "tags": [
      "hero",
      "ship",
      "red",
      "космос",
      "звездолет",
      "звёздолёт",
      "шутер",
      "галактика",
      "герой",
      "игрок",
      "персонаж",
      "hero ship red",
      "hd-hero-ship-red"
    ]
  },
  {
    "id": "hd-hero-soldier",
    "name": "Hero soldier",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-soldier.png",
    "tags": [
      "hero",
      "soldier",
      "герой",
      "игрок",
      "персонаж",
      "hero soldier",
      "hd-hero-soldier"
    ]
  },
  {
    "id": "hd-hero-tank-blue",
    "name": "Hero tank blue",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-tank-blue.png",
    "tags": [
      "hero",
      "tank",
      "blue",
      "герой",
      "игрок",
      "персонаж",
      "hero tank blue",
      "hd-hero-tank-blue"
    ]
  },
  {
    "id": "hd-hero-topsoldier",
    "name": "Hero topsoldier",
    "kind": "sprite",
    "category": "hero",
    "url": "/assets/hd/hd-hero-topsoldier.png",
    "tags": [
      "hero",
      "topsoldier",
      "герой",
      "игрок",
      "персонаж",
      "hero topsoldier",
      "hd-hero-topsoldier"
    ]
  },
  {
    "id": "hd-item-apple",
    "name": "Item apple",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-apple.png",
    "tags": [
      "item",
      "apple",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item apple",
      "hd-item-apple"
    ]
  },
  {
    "id": "hd-item-bolt",
    "name": "Item bolt",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-bolt.png",
    "tags": [
      "item",
      "bolt",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item bolt",
      "hd-item-bolt"
    ]
  },
  {
    "id": "hd-item-chest",
    "name": "Item chest",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-chest.png",
    "tags": [
      "item",
      "chest",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item chest",
      "hd-item-chest"
    ]
  },
  {
    "id": "hd-item-coin-gold",
    "name": "Item coin gold",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-coin-gold.png",
    "tags": [
      "item",
      "coin",
      "gold",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item coin gold",
      "hd-item-coin-gold"
    ]
  },
  {
    "id": "hd-item-coin-silver",
    "name": "Item coin silver",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-coin-silver.png",
    "tags": [
      "item",
      "coin",
      "silver",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item coin silver",
      "hd-item-coin-silver"
    ]
  },
  {
    "id": "hd-item-crown",
    "name": "Item crown",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-crown.png",
    "tags": [
      "item",
      "crown",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item crown",
      "hd-item-crown"
    ]
  },
  {
    "id": "hd-item-donut",
    "name": "Item donut",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-donut.png",
    "tags": [
      "item",
      "donut",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item donut",
      "hd-item-donut"
    ]
  },
  {
    "id": "hd-item-gem-blue",
    "name": "Item gem blue",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-gem-blue.png",
    "tags": [
      "item",
      "gem",
      "blue",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item gem blue",
      "hd-item-gem-blue"
    ]
  },
  {
    "id": "hd-item-gem-green",
    "name": "Item gem green",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-gem-green.png",
    "tags": [
      "item",
      "gem",
      "green",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item gem green",
      "hd-item-gem-green"
    ]
  },
  {
    "id": "hd-item-gem-red",
    "name": "Item gem red",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-gem-red.png",
    "tags": [
      "item",
      "gem",
      "red",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item gem red",
      "hd-item-gem-red"
    ]
  },
  {
    "id": "hd-item-heart",
    "name": "Item heart",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-heart.png",
    "tags": [
      "item",
      "heart",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item heart",
      "hd-item-heart"
    ]
  },
  {
    "id": "hd-item-key-blue",
    "name": "Item key blue",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-key-blue.png",
    "tags": [
      "item",
      "key",
      "blue",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item key blue",
      "hd-item-key-blue"
    ]
  },
  {
    "id": "hd-item-key-red",
    "name": "Item key red",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-key-red.png",
    "tags": [
      "item",
      "key",
      "red",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item key red",
      "hd-item-key-red"
    ]
  },
  {
    "id": "hd-item-key-yellow",
    "name": "Item key yellow",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-key-yellow.png",
    "tags": [
      "item",
      "key",
      "yellow",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item key yellow",
      "hd-item-key-yellow"
    ]
  },
  {
    "id": "hd-item-medal",
    "name": "Item medal",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-medal.png",
    "tags": [
      "item",
      "medal",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item medal",
      "hd-item-medal"
    ]
  },
  {
    "id": "hd-item-pill-green",
    "name": "Item pill green",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-pill-green.png",
    "tags": [
      "item",
      "pill",
      "green",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item pill green",
      "hd-item-pill-green"
    ]
  },
  {
    "id": "hd-item-pill-red",
    "name": "Item pill red",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-pill-red.png",
    "tags": [
      "item",
      "pill",
      "red",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item pill red",
      "hd-item-pill-red"
    ]
  },
  {
    "id": "hd-item-shield",
    "name": "Item shield",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-shield.png",
    "tags": [
      "item",
      "shield",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item shield",
      "hd-item-shield"
    ]
  },
  {
    "id": "hd-item-star",
    "name": "Item star",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-star.png",
    "tags": [
      "item",
      "star",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item star",
      "hd-item-star"
    ]
  },
  {
    "id": "hd-item-sword-gold",
    "name": "Item sword gold",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-sword-gold.png",
    "tags": [
      "item",
      "sword",
      "gold",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item sword gold",
      "hd-item-sword-gold"
    ]
  },
  {
    "id": "hd-item-sword-silver",
    "name": "Item sword silver",
    "kind": "sprite",
    "category": "item",
    "url": "/assets/hd/hd-item-sword-silver.png",
    "tags": [
      "item",
      "sword",
      "silver",
      "предмет",
      "бонус",
      "монета",
      "награда",
      "аптечка",
      "item sword silver",
      "hd-item-sword-silver"
    ]
  },
  {
    "id": "hd-music-guitar",
    "name": "Электрогитара",
    "kind": "sprite",
    "category": "arcade",
    "url": "/assets/hd/hd-music-guitar.png",
    "tags": [
      "music",
      "guitar",
      "музыка",
      "ритм",
      "звук",
      "концерт",
      "электрогитара",
      "hd-music-guitar"
    ]
  },
  {
    "id": "hd-music-note",
    "name": "Нота",
    "kind": "sprite",
    "category": "arcade",
    "url": "/assets/hd/hd-music-note.png",
    "tags": [
      "music",
      "note",
      "музыка",
      "ритм",
      "звук",
      "концерт",
      "нота",
      "hd-music-note"
    ]
  },
  {
    "id": "hd-obj-barrel-red",
    "name": "Obj barrel red",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-barrel-red.png",
    "tags": [
      "obj",
      "barrel",
      "red",
      "obj barrel red",
      "hd-obj-barrel-red"
    ]
  },
  {
    "id": "hd-obj-barricade",
    "name": "Obj barricade",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-barricade.png",
    "tags": [
      "obj",
      "barricade",
      "obj barricade",
      "hd-obj-barricade"
    ]
  },
  {
    "id": "hd-obj-bomb",
    "name": "Obj bomb",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-bomb.png",
    "tags": [
      "obj",
      "bomb",
      "obj bomb",
      "hd-obj-bomb"
    ]
  },
  {
    "id": "hd-obj-cannon",
    "name": "Obj cannon",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-cannon.png",
    "tags": [
      "obj",
      "cannon",
      "obj cannon",
      "hd-obj-cannon"
    ]
  },
  {
    "id": "hd-obj-door-closed",
    "name": "Obj door closed",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-door-closed.png",
    "tags": [
      "obj",
      "door",
      "closed",
      "obj door closed",
      "hd-obj-door-closed"
    ]
  },
  {
    "id": "hd-obj-door-open",
    "name": "Obj door open",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-door-open.png",
    "tags": [
      "obj",
      "door",
      "open",
      "obj door open",
      "hd-obj-door-open"
    ]
  },
  {
    "id": "hd-obj-flag-green",
    "name": "Obj flag green",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-flag-green.png",
    "tags": [
      "obj",
      "flag",
      "green",
      "obj flag green",
      "hd-obj-flag-green"
    ]
  },
  {
    "id": "hd-obj-flag-red",
    "name": "Obj flag red",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-flag-red.png",
    "tags": [
      "obj",
      "flag",
      "red",
      "obj flag red",
      "hd-obj-flag-red"
    ]
  },
  {
    "id": "hd-obj-house",
    "name": "Obj house",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-house.png",
    "tags": [
      "obj",
      "house",
      "obj house",
      "hd-obj-house"
    ]
  },
  {
    "id": "hd-obj-rocket",
    "name": "Obj rocket",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-rocket.png",
    "tags": [
      "obj",
      "rocket",
      "obj rocket",
      "hd-obj-rocket"
    ]
  },
  {
    "id": "hd-obj-saw",
    "name": "Obj saw",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-saw.png",
    "tags": [
      "obj",
      "saw",
      "obj saw",
      "hd-obj-saw"
    ]
  },
  {
    "id": "hd-obj-sign-exit",
    "name": "Obj sign exit",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-obj-sign-exit.png",
    "tags": [
      "obj",
      "sign",
      "exit",
      "obj sign exit",
      "hd-obj-sign-exit"
    ]
  },
  {
    "id": "hd-sport-basket",
    "name": "Баскетбольный мяч",
    "kind": "sprite",
    "category": "sport",
    "url": "/assets/hd/hd-sport-basket.png",
    "tags": [
      "sport",
      "basket",
      "спорт",
      "мяч",
      "игра",
      "турнир",
      "гол",
      "кубок",
      "мишень",
      "баскетбольный мяч",
      "hd-sport-basket"
    ]
  },
  {
    "id": "hd-sport-soccer",
    "name": "Футбольный мяч",
    "kind": "sprite",
    "category": "sport",
    "url": "/assets/hd/hd-sport-soccer.png",
    "tags": [
      "sport",
      "soccer",
      "спорт",
      "мяч",
      "игра",
      "турнир",
      "гол",
      "кубок",
      "мишень",
      "футбольный мяч",
      "hd-sport-soccer"
    ]
  },
  {
    "id": "hd-sport-target",
    "name": "Мишень",
    "kind": "sprite",
    "category": "sport",
    "url": "/assets/hd/hd-sport-target.png",
    "tags": [
      "sport",
      "target",
      "спорт",
      "мяч",
      "игра",
      "турнир",
      "гол",
      "кубок",
      "мишень",
      "hd-sport-target"
    ]
  },
  {
    "id": "hd-sport-tennis",
    "name": "Теннисный мяч",
    "kind": "sprite",
    "category": "sport",
    "url": "/assets/hd/hd-sport-tennis.png",
    "tags": [
      "sport",
      "tennis",
      "спорт",
      "мяч",
      "игра",
      "турнир",
      "гол",
      "кубок",
      "мишень",
      "теннисный мяч",
      "hd-sport-tennis"
    ]
  },
  {
    "id": "hd-sport-trophy",
    "name": "Золотой кубок",
    "kind": "sprite",
    "category": "sport",
    "url": "/assets/hd/hd-sport-trophy.png",
    "tags": [
      "sport",
      "trophy",
      "спорт",
      "мяч",
      "игра",
      "турнир",
      "гол",
      "кубок",
      "мишень",
      "золотой кубок",
      "hd-sport-trophy"
    ]
  },
  {
    "id": "hd-tile-brick-brown",
    "name": "Tile brick brown",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-brick-brown.png",
    "tags": [
      "tile",
      "brick",
      "brown",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile brick brown",
      "hd-tile-brick-brown"
    ]
  },
  {
    "id": "hd-tile-brick-grey",
    "name": "Tile brick grey",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-brick-grey.png",
    "tags": [
      "tile",
      "brick",
      "grey",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile brick grey",
      "hd-tile-brick-grey"
    ]
  },
  {
    "id": "hd-tile-bridge",
    "name": "Tile bridge",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-bridge.png",
    "tags": [
      "tile",
      "bridge",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile bridge",
      "hd-tile-bridge"
    ]
  },
  {
    "id": "hd-tile-crate-warn",
    "name": "Tile crate warn",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-crate-warn.png",
    "tags": [
      "tile",
      "crate",
      "warn",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile crate warn",
      "hd-tile-crate-warn"
    ]
  },
  {
    "id": "hd-tile-crate",
    "name": "Tile crate",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-crate.png",
    "tags": [
      "tile",
      "crate",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile crate",
      "hd-tile-crate"
    ]
  },
  {
    "id": "hd-tile-dirt",
    "name": "Tile dirt",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-dirt.png",
    "tags": [
      "tile",
      "dirt",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile dirt",
      "hd-tile-dirt"
    ]
  },
  {
    "id": "hd-tile-grass",
    "name": "Tile grass",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-grass.png",
    "tags": [
      "tile",
      "grass",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile grass",
      "hd-tile-grass"
    ]
  },
  {
    "id": "hd-tile-lava",
    "name": "Tile lava",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-lava.png",
    "tags": [
      "tile",
      "lava",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile lava",
      "hd-tile-lava"
    ]
  },
  {
    "id": "hd-tile-planet",
    "name": "Tile planet",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-planet.png",
    "tags": [
      "tile",
      "planet",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile planet",
      "hd-tile-planet"
    ]
  },
  {
    "id": "hd-tile-sand",
    "name": "Tile sand",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-sand.png",
    "tags": [
      "tile",
      "sand",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile sand",
      "hd-tile-sand"
    ]
  },
  {
    "id": "hd-tile-snow",
    "name": "Tile snow",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-snow.png",
    "tags": [
      "tile",
      "snow",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile snow",
      "hd-tile-snow"
    ]
  },
  {
    "id": "hd-tile-stone",
    "name": "Tile stone",
    "kind": "sprite",
    "category": "decor",
    "url": "/assets/hd/hd-tile-stone.png",
    "tags": [
      "tile",
      "stone",
      "блок",
      "тайл",
      "платформа",
      "пол",
      "стена",
      "tile stone",
      "hd-tile-stone"
    ]
  },
  {
    "id": "hd-vehicle-boat",
    "name": "Скоростной катер",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-boat.png",
    "tags": [
      "vehicle",
      "boat",
      "транспорт",
      "машина",
      "гонки",
      "скорость",
      "полёт",
      "корабль",
      "трек",
      "скоростной катер",
      "hd-vehicle-boat"
    ]
  },
  {
    "id": "hd-vehicle-f1",
    "name": "Гоночный болид F1",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-f1.png",
    "tags": [
      "vehicle",
      "f1",
      "транспорт",
      "машина",
      "гонки",
      "скорость",
      "полёт",
      "корабль",
      "трек",
      "гоночный болид f1",
      "hd-vehicle-f1"
    ]
  },
  {
    "id": "hd-vehicle-heli",
    "name": "Вертолёт",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-heli.png",
    "tags": [
      "vehicle",
      "heli",
      "транспорт",
      "машина",
      "гонки",
      "скорость",
      "полёт",
      "корабль",
      "трек",
      "вертолёт",
      "hd-vehicle-heli"
    ]
  },
  {
    "id": "hd-vehicle-moto",
    "name": "Гоночный мотоцикл",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-moto.png",
    "tags": [
      "vehicle",
      "moto",
      "транспорт",
      "машина",
      "гонки",
      "скорость",
      "полёт",
      "корабль",
      "трек",
      "гоночный мотоцикл",
      "hd-vehicle-moto"
    ]
  },
  {
    "id": "hd-vehicle-police",
    "name": "Полицейская машина",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-police.png",
    "tags": [
      "vehicle",
      "police",
      "транспорт",
      "машина",
      "гонки",
      "скорость",
      "полёт",
      "корабль",
      "трек",
      "полицейская машина",
      "hd-vehicle-police"
    ]
  },
  {
    "id": "hd-vehicle-rocket",
    "name": "Космическая ракета",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-rocket.png",
    "tags": [
      "vehicle",
      "rocket",
      "транспорт",
      "машина",
      "гонки",
      "скорость",
      "полёт",
      "корабль",
      "трек",
      "космическая ракета",
      "hd-vehicle-rocket"
    ]
  },
  {
    "id": "hd-vehicle-taxi",
    "name": "Такси",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-taxi.png",
    "tags": [
      "vehicle",
      "taxi",
      "транспорт",
      "машина",
      "гонки",
      "скорость",
      "полёт",
      "корабль",
      "трек",
      "такси",
      "hd-vehicle-taxi"
    ]
  },
  {
    "id": "hd-vehicle-train",
    "name": "Скоростной поезд",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-train.png",
    "tags": [
      "vehicle",
      "train",
      "транспорт",
      "машина",
      "гонки",
      "скорость",
      "полёт",
      "корабль",
      "трек",
      "скоростной поезд",
      "hd-vehicle-train"
    ]
  },
  {
    "id": "hd-vehicle-truck",
    "name": "Грузовик",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-truck.png",
    "tags": [
      "vehicle",
      "truck",
      "транспорт",
      "машина",
      "гонки",
      "скорость",
      "полёт",
      "корабль",
      "трек",
      "грузовик",
      "hd-vehicle-truck"
    ]
  },
  {
    "id": "hd-vehicle-ufo",
    "name": "Летающая тарелка НЛО",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-ufo.png",
    "tags": [
      "vehicle",
      "ufo",
      "транспорт",
      "машина",
      "гонки",
      "скорость",
      "полёт",
      "корабль",
      "трек",
      "летающая тарелка нло",
      "hd-vehicle-ufo"
    ]
  },
  {
    "id": "meme-altushka",
    "name": "Мем Альтушка",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/altushka.jpg",
    "tags": [
      "альтушка",
      "мем",
      "персонаж",
      "meme-altushka",
      "altushka"
    ]
  },
  {
    "id": "meme-boyfriend",
    "name": "Мем boyfriend",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/boyfriend.jpg",
    "tags": [
      "boyfriend",
      "мем",
      "meme-boyfriend"
    ]
  },
  {
    "id": "meme-bu_ispugalsya",
    "name": "Мем bu_ispugalsya",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/bu_ispugalsya.jpg",
    "tags": [
      "bu_ispugalsya",
      "мем",
      "meme-bu_ispugalsya"
    ]
  },
  {
    "id": "meme-cat_table",
    "name": "Мем cat_table",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/cat_table.jpg",
    "tags": [
      "cat_table",
      "мем",
      "meme-cat_table"
    ]
  },
  {
    "id": "meme-change_my_mind",
    "name": "Мем change_my_mind",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/change_my_mind.jpg",
    "tags": [
      "change_my_mind",
      "мем",
      "meme-change_my_mind"
    ]
  },
  {
    "id": "meme-chill_guy",
    "name": "Чилловый парень",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/chill_guy.jpg",
    "tags": [
      "чилл",
      "chill",
      "мем",
      "спокойный",
      "meme-chill_guy",
      "chill_guy"
    ]
  },
  {
    "id": "meme-chinazes",
    "name": "Мем Чиназес",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/chinazes.jpg",
    "tags": [
      "чиназес",
      "мем",
      "отдых",
      "кайф",
      "meme-chinazes",
      "chinazes"
    ]
  },
  {
    "id": "meme-disaster_girl",
    "name": "Мем disaster_girl",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/disaster_girl.jpg",
    "tags": [
      "disaster_girl",
      "мем",
      "meme-disaster_girl"
    ]
  },
  {
    "id": "meme-doge",
    "name": "Мем Доге",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/doge.jpg",
    "tags": [
      "доге",
      "doge",
      "собака",
      "мем",
      "meme-doge"
    ]
  },
  {
    "id": "meme-drake",
    "name": "Мем drake",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/drake.jpg",
    "tags": [
      "drake",
      "мем",
      "meme-drake"
    ]
  },
  {
    "id": "meme-fa_shnele",
    "name": "Мем fa_shnele",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/fa_shnele.jpg",
    "tags": [
      "fa_shnele",
      "мем",
      "meme-fa_shnele"
    ]
  },
  {
    "id": "meme-gigachad",
    "name": "Мем Гигачад",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/gigachad.jpg",
    "tags": [
      "гигачад",
      "мем",
      "силач",
      "meme-gigachad",
      "gigachad"
    ]
  },
  {
    "id": "meme-gryaznulka",
    "name": "Мем Грязнулька",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/gryaznulka.jpg",
    "tags": [
      "грязнулька",
      "мем",
      "собака",
      "meme-gryaznulka",
      "gryaznulka"
    ]
  },
  {
    "id": "meme-harold",
    "name": "Мем harold",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/harold.jpg",
    "tags": [
      "harold",
      "мем",
      "meme-harold"
    ]
  },
  {
    "id": "meme-meme67",
    "name": "Мем 67",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/meme67.jpg",
    "tags": [
      "67",
      "мем",
      "вирусный",
      "число",
      "meme-meme67",
      "meme67"
    ]
  },
  {
    "id": "meme-mognu",
    "name": "Мем кот Могну",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/mognu.jpg",
    "tags": [
      "могну",
      "кот",
      "мем",
      "смешной",
      "meme-mognu",
      "mognu"
    ]
  },
  {
    "id": "meme-pepe",
    "name": "Мем Пепе",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/pepe.jpg",
    "tags": [
      "пепе",
      "лягушка",
      "мем",
      "meme-pepe",
      "pepe"
    ]
  },
  {
    "id": "meme-skuf",
    "name": "Мем Скуф",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/skuf.jpg",
    "tags": [
      "скуф",
      "мем",
      "персонаж",
      "meme-skuf",
      "skuf"
    ]
  },
  {
    "id": "meme-stonks",
    "name": "Мем Стонкс",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/stonks.jpg",
    "tags": [
      "стонкс",
      "бизнес",
      "кликер",
      "экономика",
      "мем",
      "meme-stonks",
      "stonks"
    ]
  },
  {
    "id": "meme-two_buttons",
    "name": "Мем two_buttons",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/two_buttons.jpg",
    "tags": [
      "two_buttons",
      "мем",
      "meme-two_buttons"
    ]
  },
  {
    "id": "meme-voronin",
    "name": "Мем Лёня Воронин",
    "kind": "meme",
    "category": "meme",
    "url": "/assets/memes/voronin.jpg",
    "tags": [
      "леня",
      "лёня",
      "воронин",
      "мем",
      "смешной",
      "meme-voronin",
      "voronin"
    ]
  },
  {
    "id": "scene-bakery-bg",
    "name": "Фон: bakery-bg",
    "kind": "scene",
    "category": "scene",
    "url": "/assets/scenes/bakery-bg.jpg",
    "tags": [
      "scene-bakery-bg",
      "bakery-bg",
      "фон",
      "комната",
      "сцена",
      "пекарня"
    ]
  },
  {
    "id": "scene-dentist-room",
    "name": "Фон: dentist-room",
    "kind": "scene",
    "category": "scene",
    "url": "/assets/scenes/dentist-room.jpg",
    "tags": [
      "scene-dentist-room",
      "dentist-room",
      "фон",
      "комната",
      "сцена",
      "клиника"
    ]
  },
  {
    "id": "scene-doctor-room",
    "name": "Фон: doctor-room",
    "kind": "scene",
    "category": "scene",
    "url": "/assets/scenes/doctor-room.jpg",
    "tags": [
      "scene-doctor-room",
      "doctor-room",
      "фон",
      "комната",
      "сцена",
      "клиника"
    ]
  },
  {
    "id": "scene-farm-bg",
    "name": "Фон: farm-bg",
    "kind": "scene",
    "category": "scene",
    "url": "/assets/scenes/farm-bg.jpg",
    "tags": [
      "scene-farm-bg",
      "farm-bg",
      "фон",
      "комната",
      "сцена",
      "ферма"
    ]
  },
  {
    "id": "hd-item-wrench",
    "name": "Гаечный ключ (пит-стоп)",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-item-wrench.png",
    "tags": [
      "repair",
      "pitstop",
      "ремонт",
      "ключ",
      "механик",
      "гараж",
      "гонки",
      "гаечный ключ (пит-стоп)",
      "hd-item-wrench"
    ]
  },
  {
    "id": "hd-item-fuel",
    "name": "Канистра топлива",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-item-fuel.png",
    "tags": [
      "fuel",
      "gas",
      "бензин",
      "топливо",
      "гонки",
      "заправка",
      "канистра топлива",
      "hd-item-fuel"
    ]
  },
  {
    "id": "hd-item-battery",
    "name": "Энерго-батарея",
    "kind": "sprite",
    "category": "robots",
    "url": "/assets/hd/hd-item-battery.png",
    "tags": [
      "battery",
      "energy",
      "энергия",
      "батарея",
      "заряд",
      "дрон",
      "робот",
      "энерго-батарея",
      "hd-item-battery"
    ]
  },
  {
    "id": "hd-item-magnet",
    "name": "Магнит для сбора",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-item-magnet.png",
    "tags": [
      "magnet",
      "магнит",
      "бонус",
      "сбор",
      "притяжение",
      "магнит для сбора",
      "hd-item-magnet"
    ]
  },
  {
    "id": "hd-vehicle-scooter",
    "name": "Электросамокат",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-scooter.png",
    "tags": [
      "scooter",
      "самокат",
      "город",
      "доставка",
      "транспорт",
      "электросамокат",
      "hd-vehicle-scooter"
    ]
  },
  {
    "id": "hd-vehicle-tractor",
    "name": "Фермерский трактор",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-vehicle-tractor.png",
    "tags": [
      "tractor",
      "трактор",
      "ферма",
      "поле",
      "урожай",
      "транспорт",
      "фермерский трактор",
      "hd-vehicle-tractor"
    ]
  },
  {
    "id": "hd-vehicle-ambulance",
    "name": "Скорая помощь",
    "kind": "sprite",
    "category": "clinic",
    "url": "/assets/hd/hd-vehicle-ambulance.png",
    "tags": [
      "ambulance",
      "скорая",
      "больница",
      "врач",
      "медицина",
      "спасение",
      "скорая помощь",
      "hd-vehicle-ambulance"
    ]
  },
  {
    "id": "hd-vehicle-firetruck",
    "name": "Пожарная машина",
    "kind": "sprite",
    "category": "racing",
    "url": "/assets/hd/hd-vehicle-firetruck.png",
    "tags": [
      "firetruck",
      "пожарная",
      "спасение",
      "город",
      "огонь",
      "транспорт",
      "пожарная машина",
      "hd-vehicle-firetruck"
    ]
  },
  {
    "id": "hd-space-saturn",
    "name": "Планета с кольцами",
    "kind": "sprite",
    "category": "space",
    "url": "/assets/hd/hd-space-saturn.png",
    "tags": [
      "saturn",
      "planet",
      "планета",
      "космос",
      "сатурн",
      "орбита",
      "планета с кольцами",
      "hd-space-saturn"
    ]
  },
  {
    "id": "hd-space-comet",
    "name": "Пылающая комета",
    "kind": "sprite",
    "category": "space",
    "url": "/assets/hd/hd-space-comet.png",
    "tags": [
      "comet",
      "meteor",
      "комета",
      "метеорит",
      "космос",
      "препятствие",
      "пылающая комета",
      "hd-space-comet"
    ]
  },
  {
    "id": "hd-space-satellite",
    "name": "Орбитальный спутник",
    "kind": "sprite",
    "category": "space",
    "url": "/assets/hd/hd-space-satellite.png",
    "tags": [
      "satellite",
      "спутник",
      "космос",
      "связь",
      "станция",
      "орбитальный спутник",
      "hd-space-satellite"
    ]
  },
  {
    "id": "hd-space-moon",
    "name": "Полная луна",
    "kind": "sprite",
    "category": "space",
    "url": "/assets/hd/hd-space-moon.png",
    "tags": [
      "moon",
      "луна",
      "ночь",
      "космос",
      "орбита",
      "полная луна",
      "hd-space-moon"
    ]
  },
  {
    "id": "hd-space-earth",
    "name": "Планета Земля",
    "kind": "sprite",
    "category": "space",
    "url": "/assets/hd/hd-space-earth.png",
    "tags": [
      "earth",
      "земля",
      "космос",
      "планета",
      "оборона",
      "планета земля",
      "hd-space-earth"
    ]
  },
  {
    "id": "hd-sport-goal",
    "name": "Футбольные ворота",
    "kind": "sprite",
    "category": "sport",
    "url": "/assets/hd/hd-sport-goal.png",
    "tags": [
      "goal",
      "ворота",
      "футбол",
      "хоккей",
      "матч",
      "стадион",
      "футбольные ворота",
      "hd-sport-goal"
    ]
  },
  {
    "id": "hd-sport-glove",
    "name": "Боксёрская перчатка",
    "kind": "sprite",
    "category": "sport",
    "url": "/assets/hd/hd-sport-glove.png",
    "tags": [
      "boxing",
      "бокс",
      "удар",
      "спорт",
      "бой",
      "боксёрская перчатка",
      "hd-sport-glove"
    ]
  },
  {
    "id": "hd-sport-hockey",
    "name": "Клюшка и шайба",
    "kind": "sprite",
    "category": "sport",
    "url": "/assets/hd/hd-sport-hockey.png",
    "tags": [
      "hockey",
      "хоккей",
      "лёд",
      "спорт",
      "матч",
      "клюшка и шайба",
      "hd-sport-hockey"
    ]
  },
  {
    "id": "hd-sport-bowling",
    "name": "Шар боулинга",
    "kind": "sprite",
    "category": "sport",
    "url": "/assets/hd/hd-sport-bowling.png",
    "tags": [
      "bowling",
      "боулинг",
      "шар",
      "кегли",
      "спорт",
      "шар боулинга",
      "hd-sport-bowling"
    ]
  },
  {
    "id": "hd-sport-chess",
    "name": "Шахматная фигура",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-sport-chess.png",
    "tags": [
      "chess",
      "шахматы",
      "логика",
      "стратегия",
      "башня",
      "шахматная фигура",
      "hd-sport-chess"
    ]
  },
  {
    "id": "hd-clinic-bandaid",
    "name": "Медицинский пластырь",
    "kind": "sprite",
    "category": "clinic",
    "url": "/assets/hd/hd-clinic-bandaid.png",
    "tags": [
      "bandaid",
      "пластырь",
      "больница",
      "врач",
      "лечение",
      "аптечка",
      "медицинский пластырь",
      "hd-clinic-bandaid"
    ]
  },
  {
    "id": "hd-clinic-microscope",
    "name": "Микроскоп",
    "kind": "sprite",
    "category": "clinic",
    "url": "/assets/hd/hd-clinic-microscope.png",
    "tags": [
      "microscope",
      "микроскоп",
      "лаборатория",
      "наука",
      "врач",
      "hd-clinic-microscope"
    ]
  },
  {
    "id": "hd-clinic-thermometer",
    "name": "Градусник",
    "kind": "sprite",
    "category": "clinic",
    "url": "/assets/hd/hd-clinic-thermometer.png",
    "tags": [
      "thermometer",
      "градусник",
      "температура",
      "больница",
      "врач",
      "hd-clinic-thermometer"
    ]
  },
  {
    "id": "hd-clinic-heart",
    "name": "Пульсирующее сердце",
    "kind": "sprite",
    "category": "clinic",
    "url": "/assets/hd/hd-clinic-heart.png",
    "tags": [
      "heart",
      "pulse",
      "пульс",
      "сердце",
      "здоровье",
      "врач",
      "пульсирующее сердце",
      "hd-clinic-heart"
    ]
  },
  {
    "id": "hd-fantasy-bow",
    "name": "Эльфийский лук",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-bow.png",
    "tags": [
      "bow",
      "лук",
      "стрела",
      "рыцарь",
      "защита",
      "башня",
      "замок",
      "эльфийский лук",
      "hd-fantasy-bow"
    ]
  },
  {
    "id": "hd-fantasy-magicwand",
    "name": "Волшебная палочка",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-magicwand.png",
    "tags": [
      "wand",
      "магия",
      "заклинание",
      "волшебник",
      "кристалл",
      "волшебная палочка",
      "hd-fantasy-magicwand"
    ]
  },
  {
    "id": "hd-fantasy-tower",
    "name": "Сторожевая башня",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-tower.png",
    "tags": [
      "tower",
      "башня",
      "оборона",
      "замок",
      "форт",
      "стратегия",
      "сторожевая башня",
      "hd-fantasy-tower"
    ]
  },
  {
    "id": "hd-fantasy-compass",
    "name": "Компас искателя",
    "kind": "sprite",
    "category": "fantasy",
    "url": "/assets/hd/hd-fantasy-compass.png",
    "tags": [
      "compass",
      "компас",
      "карта",
      "приключение",
      "квест",
      "компас искателя",
      "hd-fantasy-compass"
    ]
  },
  {
    "id": "hd-fantasy-hourglass",
    "name": "Песочные часы",
    "kind": "sprite",
    "category": "general",
    "url": "/assets/hd/hd-fantasy-hourglass.png",
    "tags": [
      "hourglass",
      "время",
      "таймер",
      "квест",
      "раунд",
      "песочные часы",
      "hd-fantasy-hourglass"
    ]
  },
  {
    "id": "hd-food-strawberry",
    "name": "Клубника",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-strawberry.png",
    "tags": [
      "strawberry",
      "клубника",
      "ягода",
      "ферма",
      "десерт",
      "еда",
      "hd-food-strawberry"
    ]
  },
  {
    "id": "hd-food-cheese",
    "name": "Сыр",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-cheese.png",
    "tags": [
      "cheese",
      "сыр",
      "кухня",
      "ферма",
      "пицца",
      "еда",
      "hd-food-cheese"
    ]
  },
  {
    "id": "hd-food-croissant",
    "name": "Свежий круассан",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-croissant.png",
    "tags": [
      "croissant",
      "пекарня",
      "булочка",
      "выпечка",
      "кафе",
      "еда",
      "свежий круассан",
      "hd-food-croissant"
    ]
  },
  {
    "id": "hd-food-honey",
    "name": "Горшочек мёда",
    "kind": "sprite",
    "category": "farm",
    "url": "/assets/hd/hd-food-honey.png",
    "tags": [
      "honey",
      "мёд",
      "ферма",
      "пасека",
      "сладости",
      "еда",
      "горшочек мёда",
      "hd-food-honey"
    ]
  },
  {
    "id": "hd-weather-sun",
    "name": "Яркое солнце",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-weather-sun.png",
    "tags": [
      "sun",
      "солнце",
      "лето",
      "ферма",
      "погода",
      "энергия",
      "яркое солнце",
      "hd-weather-sun"
    ]
  },
  {
    "id": "hd-weather-storm",
    "name": "Грозовая туча",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-weather-storm.png",
    "tags": [
      "storm",
      "гроза",
      "молния",
      "облако",
      "погода",
      "препятствие",
      "грозовая туча",
      "hd-weather-storm"
    ]
  },
  {
    "id": "hd-weather-rainbow",
    "name": "Радуга",
    "kind": "sprite",
    "category": "nature",
    "url": "/assets/hd/hd-weather-rainbow.png",
    "tags": [
      "rainbow",
      "радуга",
      "бонус",
      "магия",
      "сказка",
      "hd-weather-rainbow"
    ]
  },
  {
    "id": "hd-weather-snowflake",
    "name": "Снежинка",
    "kind": "sprite",
    "category": "winter",
    "url": "/assets/hd/hd-weather-snowflake.png",
    "tags": [
      "snowflake",
      "снежинка",
      "зима",
      "лёд",
      "мороз",
      "холод",
      "hd-weather-snowflake"
    ]
  },
  {
    "id": "hd-music-drum",
    "name": "Барабан ритма",
    "kind": "sprite",
    "category": "music",
    "url": "/assets/hd/hd-music-drum.png",
    "tags": [
      "drum",
      "барабан",
      "ритм",
      "музыка",
      "бит",
      "концерт",
      "барабан ритма",
      "hd-music-drum"
    ]
  },
  {
    "id": "tex-night-city",
    "name": "Ночной мегаполис",
    "kind": "texture",
    "category": "city",
    "url": "/assets/textures/tex-night-city.png",
    "tags": [
      "город",
      "ночь",
      "мегаполис",
      "дома",
      "улица",
      "сити",
      "ночной мегаполис",
      "tex-night-city",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-ocean-deep",
    "name": "Глубокий океан",
    "kind": "texture",
    "category": "water",
    "url": "/assets/textures/tex-ocean-deep.png",
    "tags": [
      "океан",
      "море",
      "вода",
      "корабль",
      "волны",
      "подводный",
      "глубокий океан",
      "tex-ocean-deep",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-volcano-rock",
    "name": "Вулканический камень",
    "kind": "texture",
    "category": "fantasy",
    "url": "/assets/textures/tex-volcano-rock.png",
    "tags": [
      "вулкан",
      "лава",
      "огонь",
      "скалы",
      "подземелье",
      "магма",
      "вулканический камень",
      "tex-volcano-rock",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-desert-dunes",
    "name": "Песчаные барханы",
    "kind": "texture",
    "category": "nature",
    "url": "/assets/textures/tex-desert-dunes.png",
    "tags": [
      "пустыня",
      "барханы",
      "песок",
      "ралли",
      "дюны",
      "песчаные барханы",
      "tex-desert-dunes",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-dungeon-stone",
    "name": "Камень подземелья",
    "kind": "texture",
    "category": "fantasy",
    "url": "/assets/textures/tex-dungeon-stone.png",
    "tags": [
      "подземелье",
      "замок",
      "башня",
      "стена",
      "камень",
      "рыцарь",
      "камень подземелья",
      "tex-dungeon-stone",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-forest-moss",
    "name": "Лесная поляна",
    "kind": "texture",
    "category": "nature",
    "url": "/assets/textures/tex-forest-moss.png",
    "tags": [
      "лес",
      "поляна",
      "трава",
      "мох",
      "природа",
      "ферма",
      "лесная поляна",
      "tex-forest-moss",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-circuit-board",
    "name": "Кибер-плата",
    "kind": "texture",
    "category": "robots",
    "url": "/assets/textures/tex-circuit-board.png",
    "tags": [
      "плата",
      "микросхема",
      "кибер",
      "робот",
      "дрон",
      "техно",
      "хакер",
      "кибер-плата",
      "tex-circuit-board",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-candy-stripes",
    "name": "Кондитерская витрина",
    "kind": "texture",
    "category": "farm",
    "url": "/assets/textures/tex-candy-stripes.png",
    "tags": [
      "кафе",
      "пекарня",
      "торт",
      "сладости",
      "конфеты",
      "магазин",
      "кондитерская витрина",
      "tex-candy-stripes",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-race-curb",
    "name": "Гоночное полотно",
    "kind": "texture",
    "category": "racing",
    "url": "/assets/textures/tex-race-curb.png",
    "tags": [
      "трасса",
      "гонки",
      "полоса",
      "f1",
      "автодром",
      "дрифт",
      "гоночное полотно",
      "tex-race-curb",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-galaxy-nebula",
    "name": "Космическая туманность",
    "kind": "texture",
    "category": "space",
    "url": "/assets/textures/tex-galaxy-nebula.png",
    "tags": [
      "туманность",
      "космос",
      "галактика",
      "орбита",
      "звёзды",
      "космическая туманность",
      "tex-galaxy-nebula",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-parquet-floor",
    "name": "Паркетный пол",
    "kind": "texture",
    "category": "city",
    "url": "/assets/textures/tex-parquet-floor.png",
    "tags": [
      "паркет",
      "дом",
      "квартира",
      "комната",
      "больница",
      "пол",
      "паркетный пол",
      "tex-parquet-floor",
      "текстура",
      "фон"
    ]
  },
  {
    "id": "tex-toxic-slime",
    "name": "Инопланетная слизь",
    "kind": "texture",
    "category": "space",
    "url": "/assets/textures/tex-toxic-slime.png",
    "tags": [
      "слизь",
      "босс",
      "инопланетный",
      "мутант",
      "арена",
      "зомби",
      "инопланетная слизь",
      "tex-toxic-slime",
      "текстура",
      "фон"
    ]
  }
];
