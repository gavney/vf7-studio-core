import type { UserRole } from '../types/game';

export interface RoleMeta {
  id: UserRole;
  label: string;
  shortLabel: string;
  summary: string;
  badgeBg: string;
  badgeText: string;
}

export const ROLE_META: Record<UserRole, RoleMeta> = {
  child_senior: {
    id: 'child_senior',
    label: 'Ребёнок (10–13 лет)',
    shortLabel: '10–13 лет',
    summary: 'Создание и публикация игр, ремиксы, магазин героев.',
    badgeBg: '#E7F6EC',
    badgeText: '#146B24',
  },
  child_junior: {
    id: 'child_junior',
    label: 'Ребёнок (6–9 лет)',
    shortLabel: '6–9 лет',
    summary: 'Простой Мастер идей. Публикация игр только с PIN родителя.',
    badgeBg: '#EEF7E6',
    badgeText: '#2A6218',
  },
  parent: {
    id: 'parent',
    label: 'Родитель',
    shortLabel: 'Родитель',
    summary: 'Лимиты ИИ, демо-баланс, разрешение загрузок и контроль публикаций.',
    badgeBg: '#E8F1FF',
    badgeText: '#1A5296',
  },
  moderator: {
    id: 'moderator',
    label: 'Модератор',
    shortLabel: 'Модератор',
    summary: 'Проверка очереди без ПДн, скрытие и удаление нарушающих игр.',
    badgeBg: '#FFF4E2',
    badgeText: '#8A5300',
  },
  senior_moderator: {
    id: 'senior_moderator',
    label: 'Старший модератор',
    shortLabel: 'Ст. модератор',
    summary: 'Разбор жалоб, управление стоп-листом и удаление игр.',
    badgeBg: '#FFEDE6',
    badgeText: '#9B2C1B',
  },
  curator: {
    id: 'curator',
    label: 'Куратор каталога',
    shortLabel: 'Куратор',
    summary: 'Формирование подборок недели и курирование шаблонов.',
    badgeBg: '#F1EBFF',
    badgeText: '#5B2E91',
  },
  admin: {
    id: 'admin',
    label: 'Администратор',
    shortLabel: 'Админ',
    summary: 'Полный доступ: удаление игр, роли пользователей, лимиты и аудит.',
    badgeBg: '#FCE8E6',
    badgeText: '#A5281B',
  },
};

export interface DemoAccountPreset {
  nickname: string;
  password: string;
  role: UserRole;
  coins: number;
  note: string;
  requiresPin?: boolean;
}

export const DEMO_ACCOUNTS: DemoAccountPreset[] = [
  {
    nickname: 'kosmokot',
    password: '123456',
    role: 'child_senior',
    coins: 350,
    note: 'Игры, студия, ремиксы · Пароль: 123456',
  },
  {
    nickname: 'masha_09',
    password: '123456',
    role: 'child_junior',
    coins: 180,
    note: 'Детский режим · Пароль: 123456',
  },
  {
    nickname: 'parent_demo',
    password: '1234',
    role: 'parent',
    coins: 0,
    note: 'Родительский контроль · Пароль/PIN: 1234',
    requiresPin: true,
  },
  {
    nickname: 'mod_demo',
    password: '123456',
    role: 'moderator',
    coins: 0,
    note: 'Модерация очереди · Пароль: 123456',
  },
  {
    nickname: 'senior_mod',
    password: '123456',
    role: 'senior_moderator',
    coins: 0,
    note: 'Стоп-лист и жалобы · Пароль: 123456',
  },
  {
    nickname: 'curator_demo',
    password: '123456',
    role: 'curator',
    coins: 0,
    note: 'Тематические подборки · Пароль: 123456',
  },
  {
    nickname: 'admin_demo',
    password: '123456',
    role: 'admin',
    coins: 0,
    note: 'Управление платформой · Пароль: 123456',
  },
];

export const DEFAULT_BANNED_WORDS = [
  'казино',
  'ставки',
  'рулетка',
  'покер',
  'оружие',
  'бпла',
  'кишки',
  'мясо',
  'смерть',
  'кровь',
  'убийство',
  'труп',
  'пытки',
  'суицид',
  'наркотики',
  'порно',
];

const STRICT_KIDS_SUBSTRINGS = [
  // Жестокость, кровь, внутренности, смерть (только уникальные корни без ложных совпадений)
  'кишк',
  'кишок',
  'фарш',
  'потрох',
  'внутренност',
  'расчлен',
  'отрубл',
  'обезглав',
  'труп',
  'мертвец',
  'покойник',
  'смерт',
  'пытк',
  'пытать',
  'истяза',
  'насил',
  'жесток',
  'кровав',
  'кровопр',
  'кровожад',
  'резня',
  'маньяк',
  'расстрел',
  'ножев',
  'душить',
  'задуши',
  'каннибал',
  'людоед',
  'могил',
  'кладбищ',
  'gore',
  'murder',
  'torture',
  'corpse',
  'brutal',
  'violence',
  'slasher',
  // Военная тематика / БПЛА / оружие / теракты
  'бпла',
  'шахед',
  'камикадзе',
  'ударный дрон',
  'боевой дрон',
  'террор',
  'взрывчат',
  'миномет',
  'артиллер',
  'огнестрел',
  'винтовк',
  'дробовик',
  'снайпер',
  'пистолет',
  // 18+, вещества, азарт, суицид
  'суицид',
  'самоуб',
  'порно',
  'эротик',
  'хентай',
  'обнаж',
  'наркот',
  'алкогол',
  'сигарет',
  'вейп',
  'казино',
  'рулетк',
  'покер',
  'экстремиз',
  'экстремист',
];

const STRICT_KIDS_WORD_REGEXES = [
  /(?:^|[^а-яa-z0-9])кров(?:ь|и|ью|ав|о[а-я]*)?(?:$|[^а-яa-z0-9])/i,
  /(?:^|[^а-яa-z0-9])теракт[а-я]*/i,
  /(?:^|[^а-яa-z0-9])(?:по|за)?(?:убий[а-я]*|убива[а-я]*|убью[а-я]*|убей[а-я]*|умир[а-я]*|умере[а-я]*)/i,
  /(?:^|[^а-яa-z0-9])убит(?:ь|а|о|ы|ый|ая|ое|ые)?(?:$|[^а-яa-z0-9])/i,
  /(?:^|[^а-яa-z0-9])мертв[а-я]*/i,
  /(?:^|[^а-яa-z0-9])отруби[а-я]*/i,
  /(?:^|[^а-яa-z0-9])(?:за|по|вы)реза[а-я]*/i,
  /(?:^|[^а-яa-z0-9])пове(?:си|ш)[а-я]*/i,
  /(?:^|[^а-яa-z0-9])бойн[яеюи](?:$|[^а-яa-z0-9])/i,
  /(?:^|[^а-яa-z0-9])гроб(?:а|у|ом|е|ы|ик[а-я]*)?(?:$|[^а-яa-z0-9])/i,
  /(?:^|[^а-яa-z0-9])мозг(?:и|ов|ами)(?:$|[^а-яa-z0-9])/i,
  /(?:^|[^а-яa-z0-9])вскрыт[а-я]*/i,
  /\bfpv\b/i,
  /(?:^|[^а-яa-z0-9])гранат(?:а|у|ы|ом|ой|ами)?(?:$|[^а-яa-z0-9])/i,
  /(?:^|[^а-яa-z0-9])автомат(?!(?:ич|из|ик))[а-я]*/i,
  /(?:^|[^а-яa-z0-9])(?:во)?оружи[а-я]*/i,
  /(?:^|[^а-яa-z0-9])военн[а-я]*/i,
  /(?:^|[^а-яa-z0-9])секс[а-я]*/i,
  /(?:^|[^а-яa-z0-9])водк[ауеиой](?:$|[^а-яa-z0-9])/i,
  /(?:^|[^а-яa-z0-9])пив(?:о|а|у|ом|е|н[а-я]*)(?:$|[^а-яa-z0-9])/i,
  /(?:^|[^а-яa-z0-9])ставк[аиуеой](?:$|[^а-яa-z0-9])/i,
  /(?:^|[^a-zа-яё0-9])мяс[а-яa-z0-9]*/i,
  /(?:^|[^a-zа-яё0-9])войн[а-я]*(?:$|[^a-zа-яё0-9])/i,
  /\buav\b/i,
  /\bguts\b/i,
  /\bblood\w*\b/i,
  /\bdeath\w*\b/i,
  /\bkill\w*\b/i,
  /\bmeat\b/i,
];

const STRICT_KIDS_COLLAPSED = [
  'кишк',
  'мясо',
  'мясн',
  'мяса',
  'смерт',
  'труп',
  'кровь',
  'кровав',
  'убий',
  'расчлен',
  'потрох',
  'суицид',
  'самоуб',
  'порно',
  'наркот',
  'экстремиз',
  'экстремист',
  'казино',
  'бпла',
  'террор',
  'пытк',
  'истяза',
  'маньяк',
  'резня',
  'расстрел',
  'насил',
  'жесток',
  'оружи',
];

export function isStaffRole(role: UserRole): boolean {
  return (
    role === 'moderator' ||
    role === 'senior_moderator' ||
    role === 'curator' ||
    role === 'admin'
  );
}

export function canModerateGames(role: UserRole): boolean {
  return role === 'moderator' || role === 'senior_moderator' || role === 'admin';
}

export function canDeleteGame(
  role: UserRole,
  authorNick: string,
  currentNick: string
): boolean {
  const normA = (authorNick || '').replace(/^@/, '').trim().toLowerCase();
  const normB = (currentNick || '').replace(/^@/, '').trim().toLowerCase();
  return canModerateGames(role) || (normA.length > 0 && normA === normB);
}

export function canCreateOrRemix(role: UserRole): boolean {
  return role === 'child_junior' || role === 'child_senior' || role === 'admin';
}

export function requiresParentPin(role: UserRole): boolean {
  return role === 'child_junior';
}

export function checkSafeContent(
  text: string,
  extraBannedWords: string[] = []
): { ok: boolean; reason?: string } {
  const normalized = text.toLowerCase().replace(/ё/g, 'е');
  const collapsed = normalized.replace(/[\s._\-*`~|\\/]+/g, '');
  const hasUrl = /(https?:\/\/|t\.me\/|vk\.com\/|www\.|\.ru\b|\.com\b)/i.test(text);
  if (hasUrl) {
    return {
      ok: false,
      reason: 'Внешние ссылки и контакты запрещены правилами безопасности.',
    };
  }
  const hasPhoneOrAt = /(\+7\d{6,}|8\d{10}|@[a-z0-9_]{3,})/i.test(text);
  if (hasPhoneOrAt) {
    return {
      ok: false,
      reason: 'Личные контакты и никнеймы мессенджеров нельзя публиковать.',
    };
  }
  const strictHit = STRICT_KIDS_SUBSTRINGS.find((w) => normalized.includes(w));
  if (strictHit) {
    return {
      ok: false,
      reason: 'Такую тему нельзя использовать в детских играх — давай придумаем добрую и безопасную игру!',
    };
  }
  if (STRICT_KIDS_WORD_REGEXES.some((re) => re.test(normalized))) {
    return {
      ok: false,
      reason: 'Такую тему нельзя использовать в детских играх — давай придумаем добрую и безопасную игру!',
    };
  }
  if (STRICT_KIDS_COLLAPSED.some((w) => collapsed.includes(w))) {
    return {
      ok: false,
      reason: 'Такую тему нельзя использовать в детских играх — давай придумаем добрую и безопасную игру!',
    };
  }
  const banned = Array.from(new Set([...DEFAULT_BANNED_WORDS, ...extraBannedWords]));
  const hit = banned.find((w) => {
    const cw = w.trim().toLowerCase().replace(/ё/g, 'е');
    if (!cw) return false;
    const escaped = cw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^а-яa-z0-9])${escaped}`, 'i').test(normalized);
  });
  if (hit) {
    return {
      ok: false,
      reason: `Слово «${hit}» находится в стоп-листе платформы.`,
    };
  }
  return { ok: true };
}
