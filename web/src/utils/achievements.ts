import { apiClient } from '../api/client';
import type { AchievementDef, CatalogGame, GameManifest, UnlockedAchievement } from '../types/game';

const STORAGE_PREFIX = 'sber_achievements_';
const EVENT_NAME = 'sber:achievements-updated';

function normalizeNick(nick?: string): string {
  return (nick || 'kosmokot').trim().replace(/^@/, '') || 'kosmokot';
}

function storageKey(nick?: string): string {
  return `${STORAGE_PREFIX}${normalizeNick(nick)}`;
}

export function loadAccountAchievements(nick?: string): UnlockedAchievement[] {
  try {
    const raw = localStorage.getItem(storageKey(nick));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UnlockedAchievement[]) : [];
  } catch {
    return [];
  }
}

export function saveAccountAchievements(nick: string, list: UnlockedAchievement[]): void {
  try {
    localStorage.setItem(storageKey(nick), JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { nick: normalizeNick(nick) } }));
}

export function onAchievementsUpdated(handler: (nick: string) => void): () => void {
  const fn = (e: Event) => {
    const detail = (e as CustomEvent<{ nick?: string }>).detail;
    handler(detail?.nick ?? '');
  };
  window.addEventListener(EVENT_NAME, fn);
  return () => window.removeEventListener(EVENT_NAME, fn);
}

export async function syncAccountAchievements(nick?: string): Promise<UnlockedAchievement[]> {
  const cleanNick = normalizeNick(nick);
  const local = loadAccountAchievements(cleanNick);
  const remote = await apiClient.fetchAchievements(cleanNick);
  if (!remote) return local;

  const map = new Map<string, UnlockedAchievement>();
  for (const item of local) {
    map.set(`${item.gameId}:${item.achievementId}`, item);
  }
  for (const r of remote.achievements) {
    const rec: UnlockedAchievement = {
      userNick: r.user_nick || cleanNick,
      gameId: r.game_id,
      gameTitle: r.game_title,
      achievementId: r.achievement_id,
      title: r.title,
      description: r.description,
      rewardCoins: r.reward_coins,
      unlockedAt: r.unlocked_at,
    };
    map.set(`${rec.gameId}:${rec.achievementId}`, rec);
  }
  const merged = Array.from(map.values()).sort((a, b) =>
    b.unlockedAt.localeCompare(a.unlockedAt)
  );
  saveAccountAchievements(cleanNick, merged);
  return merged;
}

export function isAchievementUnlocked(
  nick: string | undefined,
  gameId: string,
  achievementId: string
): boolean {
  const list = loadAccountAchievements(nick);
  return list.some((a) => a.gameId === gameId && a.achievementId === achievementId);
}

export async function unlockPlaceAchievement(
  nick: string | undefined,
  gameId: string,
  gameTitle: string,
  ach: Pick<AchievementDef, 'id' | 'title' | 'description' | 'rewardCoins'>,
  onNewReward?: (coinsAdded: number) => void
): Promise<{ newlyUnlocked: boolean; record: UnlockedAchievement }> {
  const cleanNick = normalizeNick(nick);
  const list = loadAccountAchievements(cleanNick);
  const existing = list.find((a) => a.gameId === gameId && a.achievementId === ach.id);
  if (existing) {
    return { newlyUnlocked: false, record: existing };
  }

  const reward = typeof ach.rewardCoins === 'number' ? ach.rewardCoins : 15;
  const record: UnlockedAchievement = {
    userNick: cleanNick,
    gameId,
    gameTitle,
    achievementId: ach.id,
    title: ach.title,
    description: ach.description,
    rewardCoins: reward,
    unlockedAt: new Date().toISOString(),
  };

  saveAccountAchievements(cleanNick, [record, ...list]);
  if (reward > 0 && onNewReward) {
    onNewReward(reward);
  }

  // Persist to backend per-account (best effort, never blocks gameplay)
  void apiClient.unlockAchievement(cleanNick, {
    gameId,
    gameTitle,
    achievementId: ach.id,
    title: ach.title,
    description: ach.description,
    rewardCoins: reward,
  });

  return { newlyUnlocked: true, record };
}

export function getPlaceAchievements(
  gameOrManifest: CatalogGame | GameManifest,
  gameIdHint?: string
): AchievementDef[] {
  const manifest =
    'manifest' in gameOrManifest ? gameOrManifest.manifest : gameOrManifest;
  const id = 'id' in gameOrManifest ? gameOrManifest.id : gameIdHint || '';

  if (manifest.achievements && manifest.achievements.length > 0) {
    return manifest.achievements;
  }

  const title = manifest.title || 'Плейс';

  // Situational defaults matched strictly to place template / genre
  switch (manifest.template) {
    case 'dressup': {
      const lowerDressup = `${id} ${title}`.toLowerCase();
      if (/гон|болид|гараж|дрифт|трасс|race/.test(lowerDressup)) {
        return [
          {
            id: 'race_fast_start',
            title: 'Чистый старт',
            description: `Первый уверенный обгон в «${title}»`,
            trigger: 'Обгон на трассе',
            rewardCoins: 10,
          },
          {
            id: 'race_no_crash',
            title: 'Уверенный пилот',
            description: 'Обгон 3 соперников без критических столкновений',
            trigger: '3+ обгона',
            rewardCoins: 15,
          },
          {
            id: 'race_podium',
            title: 'Подиум трассы',
            description: `Финиш в «${title}» в тройке лидеров`,
            trigger: 'Финиш в топ-3',
            rewardCoins: 25,
          },
        ];
      }
      return [
        {
          id: 'style_match',
          title: 'Идеальный образ',
          description: `Собран комплект для «${title}»`,
          trigger: 'Подбор образа',
          rewardCoins: 15,
        },
        {
          id: 'style_final',
          title: 'Финальный показ',
          description: `Утверждена полная стилизация в «${title}»`,
          trigger: 'Утверждение образа',
          rewardCoins: 25,
        },
      ];
    }
    case 'runner':
      return [
        {
          id: 'runner_streak',
          title: 'Серия сборов',
          description: `Уверенная полоса препятствий в «${title}»`,
          trigger: 'Дистанция 35%+',
          rewardCoins: 10,
        },
        {
          id: 'runner_shield',
          title: 'Крепкие рефлексы',
          description: 'Пройдена основная часть маршрута без потери сердец',
          trigger: 'Дистанция 70%+',
          rewardCoins: 15,
        },
        {
          id: 'runner_finish',
          title: 'Чемпион дистанции',
          description: `Полное прохождение забега «${title}»`,
          trigger: 'Финиш забега',
          rewardCoins: 25,
        },
      ];
    case 'clinic':
      return [
        {
          id: 'clinic_triage',
          title: 'Первичный приём',
          description: 'Проведена диагностика первого пациента',
          trigger: '1-й пациент вылечен',
          rewardCoins: 10,
        },
        {
          id: 'clinic_sterile',
          title: 'Аккуратный врач',
          description: 'Все процедуры выполнены без ошибок инструментами',
          trigger: 'Серия процедур',
          rewardCoins: 15,
        },
        {
          id: 'clinic_shift',
          title: 'Смена завершена',
          description: `Все пациенты клиники «${title}» здоровы`,
          trigger: 'Завершение смены',
          rewardCoins: 25,
        },
      ];
    case 'builder':
      return [
        {
          id: 'farm_first_step',
          title: 'Первые всходы',
          description: `Создано или собрано первое улучшение в «${title}»`,
          trigger: 'Первая постройка/урожай',
          rewardCoins: 10,
        },
        {
          id: 'farm_combo',
          title: 'Хозяйственный подход',
          description: 'Налажен стабильный цикл производства',
          trigger: 'Уровень хозяйства 3+',
          rewardCoins: 15,
        },
        {
          id: 'farm_tycoon',
          title: 'Мастер дела',
          description: `Выполнена главная цель в «${title}»`,
          trigger: 'Главная постройка',
          rewardCoins: 25,
        },
      ];
    case 'clicker':
      return [
        {
          id: 'click_start',
          title: 'Первый рывок',
          description: `Накоплен стартовый капитал в «${title}»`,
          trigger: 'Первое улучшение',
          rewardCoins: 10,
        },
        {
          id: 'click_master',
          title: 'Золотой мастер',
          description: `Достигнута цель сбора в «${title}»`,
          trigger: 'Цель кликера',
          rewardCoins: 25,
        },
      ];
    case 'merge':
      return [
        {
          id: 'merge_tier3',
          title: 'Точный синтез',
          description: `Открыт элемент 3-го уровня в «${title}»`,
          trigger: 'Слияние уровня 3',
          rewardCoins: 10,
        },
        {
          id: 'merge_goal',
          title: 'Редкий рецепт',
          description: `Собран целевой предмет в «${title}»`,
          trigger: 'Целевой уровень',
          rewardCoins: 25,
        },
      ];
    case 'quest':
      return [
        {
          id: 'quest_clue',
          title: 'Первая зацепка',
          description: `Найден первый ключ или артефакт в «${title}»`,
          trigger: 'Сбор ресурса',
          rewardCoins: 10,
        },
        {
          id: 'quest_clear',
          title: 'Тайна раскрыта',
          description: `Завершён квест «${title}»`,
          trigger: 'Финал квеста',
          rewardCoins: 25,
        },
      ];
    case 'arcade':
    case 'obby':
    case 'construct':
    case 'game3d':
      return [
        {
          id: 'arc_first_stage',
          title: 'Уверенный старт',
          description: `Первая боевая или паркур-волна в «${title}»`,
          trigger: 'Первая цель / враг',
          rewardCoins: 10,
        },
        {
          id: 'arc_stage2',
          title: 'Прохождение этапа',
          description: `Открыта следующая зона в «${title}»`,
          trigger: 'Следующий уровень',
          rewardCoins: 15,
        },
        {
          id: 'arc_victory',
          title: 'Победа на арене',
          description: `Завершены все испытания «${title}»`,
          trigger: 'Финал игры',
          rewardCoins: 25,
        },
      ];
    case 'custom':
    default: {
      const lower = `${id} ${title}`.toLowerCase();
      if (lower.includes('футбол') || lower.includes('football') || lower.includes('гол')) {
        return [
          {
            id: 'goal_first',
            title: 'Первый гол',
            description: 'Мяч точно отправлен в ворота соперника',
            trigger: '1-й гол',
            rewardCoins: 15,
          },
          {
            id: 'match_win',
            title: 'Кубок матча',
            description: `Победа в матче «${title}»`,
            trigger: 'Победа в матче',
            rewardCoins: 25,
          },
        ];
      }
      if (lower.includes('контр') || lower.includes('лазер') || lower.includes('laser') || lower.includes('cs')) {
        return [
          {
            id: 'ops_first_hit',
            title: 'Точный выстрел',
            description: 'Первая победа в раунде без промаха по цели',
            trigger: 'Первая волна / фраг',
            rewardCoins: 15,
          },
          {
            id: 'ops_ace',
            title: 'Командир отряда',
            description: `Высокий результат в «${title}»`,
            trigger: 'Серия побед',
            rewardCoins: 25,
          },
        ];
      }
      return [
        {
          id: 'place_progress',
          title: 'Первые успехи',
          description: `Набраны первые игровые очки в «${title}»`,
          trigger: 'Прогресс в игре',
          rewardCoins: 10,
        },
        {
          id: 'place_win',
          title: 'Мастер плейса',
          description: `Достигнут высокий результат в «${title}»`,
          trigger: 'Победа или рекорд',
          rewardCoins: 25,
        },
      ];
    }
  }
}
