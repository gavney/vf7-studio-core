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
  role: UserRole;
  coins: number;
  note: string;
  requiresPin?: boolean;
}

export const DEMO_ACCOUNTS: DemoAccountPreset[] = [
  {
    nickname: 'kosmokot',
    role: 'child_senior',
    coins: 350,
    note: 'Игры, студия, ремиксы',
  },
  {
    nickname: 'masha_09',
    role: 'child_junior',
    coins: 180,
    note: 'Публикация с PIN родителя (1234)',
  },
  {
    nickname: 'parent_demo',
    role: 'parent',
    coins: 0,
    note: 'Родительский контроль (PIN: 1234)',
    requiresPin: true,
  },
  {
    nickname: 'mod_demo',
    role: 'moderator',
    coins: 0,
    note: 'Модерация очереди и удаление игр',
  },
  {
    nickname: 'senior_mod',
    role: 'senior_moderator',
    coins: 0,
    note: 'Стоп-лист и спорные жалобы',
  },
  {
    nickname: 'curator_demo',
    role: 'curator',
    coins: 0,
    note: 'Тематические подборки',
  },
  {
    nickname: 'admin_demo',
    role: 'admin',
    coins: 0,
    note: 'Управление платформой и удаление любых игр',
  },
];

export const DEFAULT_BANNED_WORDS = ['казино', 'ставки', 'оружие', 'рулетка'];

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
  return canModerateGames(role) || authorNick === currentNick;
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
  const lower = text.toLowerCase();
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
  const banned = Array.from(new Set([...DEFAULT_BANNED_WORDS, ...extraBannedWords]));
  const hit = banned.find((w) => w && lower.includes(w.toLowerCase()));
  if (hit) {
    return {
      ok: false,
      reason: `Слово «${hit}» находится в стоп-листе платформы.`,
    };
  }
  return { ok: true };
}
