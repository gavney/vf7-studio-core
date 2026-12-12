export interface SharedMeme {
  id: string;
  name: string;
  origin: 'ru' | 'world';
  phrase: string;
  shortTag: string;
  imageUrl: string;
}

export const MEME_POOL: SharedMeme[] = [
  {
    id: 'voronin',
    name: 'Лёня Воронин',
    origin: 'ru',
    phrase: 'Египетская сила!',
    shortTag: 'Египетская сила',
    imageUrl: '/assets/memes/voronin.jpg',
  },
  {
    id: 'meme67',
    name: '67 (Six Seven)',
    origin: 'world',
    phrase: 'Six-Seven!!',
    shortTag: '67!',
    imageUrl: '/assets/memes/meme67.jpg',
  },
  {
    id: 'mognu',
    name: 'Могну (Mogged)',
    origin: 'ru',
    phrase: 'Я тебя могну!',
    shortTag: 'МОГНУ',
    imageUrl: '/assets/memes/mognu.jpg',
  },
  {
    id: 'altushka',
    name: 'Альтушка с Госуслуг',
    origin: 'ru',
    phrase: 'Заявка одобрена на Госуслугах!',
    shortTag: 'Альтушка',
    imageUrl: '/assets/memes/altushka.jpg',
  },
  {
    id: 'gryaznulka',
    name: 'Грязнулька',
    origin: 'ru',
    phrase: 'Пуховик, энергетик и вайб двора!',
    shortTag: 'Грязнулька',
    imageUrl: '/assets/memes/gryaznulka.jpg',
  },
  {
    id: 'skuf',
    name: 'Скуф',
    origin: 'ru',
    phrase: 'После завода — в танки!',
    shortTag: 'Скуф',
    imageUrl: '/assets/memes/skuf.jpg',
  },
  {
    id: 'bu_ispugalsya',
    name: 'Бу! Испугался?',
    origin: 'ru',
    phrase: 'Бу! Испугался? Не бойся, я друг!',
    shortTag: 'БУ!',
    imageUrl: '/assets/memes/bu_ispugalsya.jpg',
  },
  {
    id: 'chinazes',
    name: 'Чиназес',
    origin: 'ru',
    phrase: 'Сюда! Чиназес, респект!',
    shortTag: 'Чиназес',
    imageUrl: '/assets/memes/chinazes.jpg',
  },
  {
    id: 'fa_shnele',
    name: 'Фэ шнеле пепе',
    origin: 'ru',
    phrase: 'Фэ шнеле у магазина!',
    shortTag: 'Фэ шнеле',
    imageUrl: '/assets/memes/fa_shnele.jpg',
  },
  {
    id: 'chill_guy',
    name: 'Чилловый парень',
    origin: 'world',
    phrase: 'Я просто чилловый парень, который не парится.',
    shortTag: 'Chill Guy',
    imageUrl: '/assets/memes/chill_guy.jpg',
  },
  {
    id: 'gigachad',
    name: 'Гигачад (Gigachad)',
    origin: 'world',
    phrase: 'Абсолютная база и уверенность!',
    shortTag: 'GIGACHAD',
    imageUrl: '/assets/memes/gigachad.jpg',
  },
  {
    id: 'stonks',
    name: 'Stonks',
    origin: 'world',
    phrase: 'Акции летят вверх — чистый профит!',
    shortTag: 'STONKS',
    imageUrl: '/assets/memes/stonks.jpg',
  },
  {
    id: 'doge',
    name: 'Доге (Doge)',
    origin: 'world',
    phrase: 'Much skill! Very game! Wow!',
    shortTag: 'WOW',
    imageUrl: '/assets/memes/doge.jpg',
  },
  {
    id: 'pepe',
    name: 'Лягушонок Пепе',
    origin: 'world',
    phrase: 'FeelsGoodMan — всё по красоте!',
    shortTag: 'PEPE',
    imageUrl: '/assets/memes/pepe.jpg',
  },
  {
    id: 'harold',
    name: 'Гарольд, скрывающий боль',
    origin: 'world',
    phrase: 'Улыбаюсь сквозь дедлайны и сложные уровни.',
    shortTag: 'Терплю',
    imageUrl: '/assets/memes/harold.jpg',
  },
  {
    id: 'disaster_girl',
    name: 'Девочка на фоне пожара',
    origin: 'world',
    phrase: 'Когда всё прошло строго по плану.',
    shortTag: 'По плану',
    imageUrl: '/assets/memes/disaster_girl.jpg',
  },
  {
    id: 'drake',
    name: 'Дрейк одобряет',
    origin: 'world',
    phrase: 'Скучный уровень — нет. Мемный комбо — да!',
    shortTag: 'Одобряю',
    imageUrl: '/assets/memes/drake.jpg',
  },
  {
    id: 'cat_table',
    name: 'Кот за столом',
    origin: 'world',
    phrase: 'Я просто сидел и ел салат!',
    shortTag: 'Кот-салат',
    imageUrl: '/assets/memes/cat_table.jpg',
  },
  {
    id: 'boyfriend',
    name: 'Неверный парень',
    origin: 'world',
    phrase: 'Оглядывается на крутой бонус!',
    shortTag: 'Выбор',
    imageUrl: '/assets/memes/boyfriend.jpg',
  },
  {
    id: 'two_buttons',
    name: 'Две кнопки',
    origin: 'world',
    phrase: 'Нажать левую или рискнуть на правую?',
    shortTag: 'Выбор!',
    imageUrl: '/assets/memes/two_buttons.jpg',
  },
  {
    id: 'change_my_mind',
    name: 'Change My Mind',
    origin: 'world',
    phrase: 'Это лучшая игра каталога, переубеди меня!',
    shortTag: 'Факт',
    imageUrl: '/assets/memes/change_my_mind.jpg',
  },
];

export function getMemeById(id: string): SharedMeme {
  return MEME_POOL.find((m) => m.id === id) ?? MEME_POOL[0];
}
