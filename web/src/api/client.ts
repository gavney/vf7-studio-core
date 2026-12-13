import type { GameManifest, GameTemplate, UserRole } from '../types/game';

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env
    ?.VITE_API_URL ?? 'http://localhost:8000/api';

export interface BackendHealth {
  status: string;
  providers: Record<string, string>;
}

export interface RemoteGameRecord {
  id: string;
  author_nick: string;
  template: GameTemplate;
  theme: GameManifest['theme'];
  version: string;
  version_number: number;
  plays: number;
  likes: number;
  rating: number;
  status: string;
  manifest: GameManifest;
}

export interface GenerateResponse {
  status: 'ok' | 'refused';
  fallback_used?: boolean;
  pii_stripped?: boolean;
  reachable?: boolean;
  manifest?: GameManifest;
  message?: string;
  safe_themes?: string[];
  daily_ai_left?: number;
}

export interface ModerationQueueItem {
  hash: string;
  kind: string;
  source: string;
  status: string;
}

export interface ModerationReportItem {
  id: number;
  target_id: string;
  reason: string;
  verdict: string;
}

export interface ModerationGameItem {
  id: string;
  title: string;
  template: string;
  status: string;
}

export interface CuratedCollectionItem {
  id: string;
  title: string;
  theme: string;
  description: string;
  game_ids: string[];
}

export interface AdminOverviewData {
  providers: Record<string, string>;
  metrics?: {
    total_games: number;
    total_plays: number;
    total_completions: number;
    estimated_cost_per_game_rub: number;
  };
  mock_failure_rate: number;
  daily_ai_limit: number;
  logs: Array<{
    id: number;
    target_type: string;
    verdict: string;
    reason: string;
  }>;
}

export interface LineageData {
  game_id: string;
  remixed_from: { id: string; title: string; author_nick: string } | null;
  remixes: Array<{ id: string; title: string; author_nick: string }>;
}

export interface VersionRecord {
  id: number;
  version: string;
  version_number: number;
  parent_version_id: number | null;
  status: string;
  title: string;
}

async function requestJson<T>(
  path: string,
  options?: RequestInit,
  nick = 'kosmokot',
  timeoutMs = 3500
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-User-Nick': nick,
        ...(options?.headers ?? {}),
      },
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(detail || `HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const apiClient = {
  apiBase: API_BASE,

  async login(
    nickname: string,
    role: UserRole = 'child_senior',
    pin?: string
  ): Promise<{
    nickname: string;
    role: UserRole;
    coins: number;
    daily_ai_used?: number;
    daily_ai_limit?: number;
    uploads_allowed?: boolean;
  } | null> {
    try {
      return await requestJson<{
        nickname: string;
        role: UserRole;
        coins: number;
        daily_ai_used?: number;
        daily_ai_limit?: number;
        uploads_allowed?: boolean;
      }>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ nickname, role, pin }),
        },
        nickname
      );
    } catch {
      return null;
    }
  },

  async deleteGame(gameId: string, nick = 'admin_demo'): Promise<boolean> {
    try {
      await requestJson<{ deleted: boolean }>(
        `/games/${encodeURIComponent(gameId)}`,
        { method: 'DELETE' },
        nick
      );
      return true;
    } catch {
      return false;
    }
  },

  async fetchAdminUsers(nick = 'admin_demo'): Promise<
    Array<{
      nickname: string;
      role: UserRole;
      coins: number;
      daily_ai_used: number;
      daily_ai_limit: number;
      uploads_allowed: boolean;
    }> | null
  > {
    try {
      const res = await requestJson<{
        users: Array<{
          nickname: string;
          role: UserRole;
          coins: number;
          daily_ai_used: number;
          daily_ai_limit: number;
          uploads_allowed: boolean;
        }>;
      }>('/admin/users', undefined, nick);
      return res.users;
    } catch {
      return null;
    }
  },

  async updateUserRoleByAdmin(
    nickname: string,
    role: UserRole,
    adminNick = 'admin_demo'
  ): Promise<boolean> {
    try {
      await requestJson(
        '/admin/users/role',
        {
          method: 'POST',
          body: JSON.stringify({ nickname, role }),
        },
        adminNick
      );
      return true;
    } catch {
      return false;
    }
  },

  async callAssistant(
    mode: 'create' | 'pick' | 'edit',
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    catalogSummary: Array<{ id: string; title: string; template: string; shortHook: string }>,
    nick = 'kosmokot'
  ): Promise<{
    reply: string;
    ready_to_build: boolean;
    template_hint?: GameTemplate;
    recommended_ids?: string[];
    quick_replies?: string[];
    provider?: string;
  } | null> {
    try {
      return await requestJson<{
        reply: string;
        ready_to_build: boolean;
        template_hint?: GameTemplate;
        recommended_ids?: string[];
        quick_replies?: string[];
        provider?: string;
      }>(
        '/studio/assistant',
        {
          method: 'POST',
          body: JSON.stringify({
            mode,
            messages,
            catalog_summary: catalogSummary,
          }),
        },
        nick,
        25000
      );
    } catch {
      return null;
    }
  },

  async fetchAssistantHistory(
    mode: 'create' | 'pick' | 'edit',
    nick = 'kosmokot'
  ): Promise<Array<{ id: number; role: 'user' | 'assistant'; content: string; created_at: string }> | null> {
    try {
      const res = await requestJson<{
        messages: Array<{
          id: number;
          role: 'user' | 'assistant';
          content: string;
          created_at: string;
        }>;
      }>(`/studio/assistant/history?mode=${mode}`, undefined, nick);
      return res.messages;
    } catch {
      return null;
    }
  },

  async clearAssistantHistory(mode: 'create' | 'pick' | 'edit', nick = 'kosmokot'): Promise<boolean> {
    try {
      await requestJson(
        `/studio/assistant/history?mode=${mode}`,
        { method: 'DELETE' },
        nick
      );
      return true;
    } catch {
      return false;
    }
  },

  async reportGame(gameId: string, reason: string): Promise<boolean> {
    try {
      await requestJson(`/games/${gameId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      return true;
    } catch {
      return false;
    }
  },

  async fetchVersions(
    gameId: string
  ): Promise<{ current_version_id: number; versions: VersionRecord[] } | null> {
    try {
      return await requestJson<{
        current_version_id: number;
        versions: VersionRecord[];
      }>(`/games/${gameId}/versions`);
    } catch {
      return null;
    }
  },

  async rollbackVersion(
    gameId: string,
    versionId: number,
    nick = 'kosmokot'
  ): Promise<{ version: string; manifest: GameManifest } | null> {
    try {
      return await requestJson<{ version: string; manifest: GameManifest }>(
        `/games/${gameId}/rollback/${versionId}`,
        { method: 'POST' },
        nick
      );
    } catch {
      return null;
    }
  },

  async linkParent(
    childNick: string,
    linkCode: string
  ): Promise<{ child_nick: string; parent_link_code: string } | null> {
    try {
      return await requestJson<{ child_nick: string; parent_link_code: string }>(
        '/parent/link',
        {
          method: 'POST',
          body: JSON.stringify({ child_nick: childNick, link_code: linkCode }),
        },
        'parent_demo'
      );
    } catch {
      return null;
    }
  },

  async checkHealth(): Promise<BackendHealth | null> {
    try {
      return await requestJson<BackendHealth>('/health');
    } catch {
      return null;
    }
  },

  async fetchSchema(): Promise<Record<string, unknown> | null> {
    try {
      return await requestJson<Record<string, unknown>>('/schema');
    } catch {
      return null;
    }
  },

  async fetchGames(nick = 'kosmokot'): Promise<RemoteGameRecord[] | null> {
    try {
      return await requestJson<RemoteGameRecord[]>('/games', undefined, nick);
    } catch {
      return null;
    }
  },

  async generateGame(
    template: GameTemplate,
    idea: string,
    nick = 'kosmokot'
  ): Promise<GenerateResponse | null> {
    try {
      return await requestJson<GenerateResponse>(
        '/studio/generate',
        {
          method: 'POST',
          body: JSON.stringify({ template, idea }),
        },
        nick,
        180000
      );
    } catch {
      return null;
    }
  },

  async editCustomGame(
    manifest: GameManifest,
    instruction: string,
    nick = 'kosmokot'
  ): Promise<{ status: 'ok' | 'refused'; manifest?: GameManifest; message?: string } | null> {
    try {
      return await requestJson<{ status: 'ok' | 'refused'; manifest?: GameManifest; message?: string }>(
        '/studio/edit-custom',
        {
          method: 'POST',
          body: JSON.stringify({ manifest, instruction }),
        },
        nick,
        150000
      );
    } catch {
      return null;
    }
  },

  async publishGame(
    manifest: GameManifest,
    parentPin?: string,
    nick = 'kosmokot'
  ): Promise<{ id: string; version: string } | null> {
    try {
      return await requestJson<{ id: string; version: string }>(
        '/games',
        {
          method: 'POST',
          body: JSON.stringify({ manifest, parent_pin: parentPin }),
        },
        nick
      );
    } catch {
      return null;
    }
  },

  async editGame(
    gameId: string,
    manifest: GameManifest,
    nick = 'kosmokot'
  ): Promise<{ id: string; version: string; version_number: number } | null> {
    try {
      return await requestJson<{
        id: string;
        version: string;
        version_number: number;
      }>(
        `/games/${gameId}/edit`,
        {
          method: 'PUT',
          body: JSON.stringify({ manifest }),
        },
        nick
      );
    } catch {
      return null;
    }
  },

  async likeGame(gameId: string): Promise<{ id: string; likes: number } | null> {
    try {
      return await requestJson<{ id: string; likes: number }>(
        `/games/${gameId}/like`,
        { method: 'POST' }
      );
    } catch {
      return null;
    }
  },

  async uploadAsset(
    file: File,
    nick = 'kosmokot'
  ): Promise<{ hash: string; status: string; fallback_hash: string } | null> {
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`${API_BASE}/assets/upload`, {
        method: 'POST',
        headers: { 'X-User-Nick': nick },
        body: form,
      });
      if (!res.ok) return null;
      return (await res.json()) as {
        hash: string;
        status: string;
        fallback_hash: string;
      };
    } catch {
      return null;
    }
  },

  async fetchModerationQueue(nick = 'mod_demo'): Promise<{
    assets: ModerationQueueItem[];
    reports: ModerationReportItem[];
    games: ModerationGameItem[];
  } | null> {
    try {
      return await requestJson<{
        assets: ModerationQueueItem[];
        reports: ModerationReportItem[];
        games: ModerationGameItem[];
      }>('/moderation/queue', undefined, nick);
    } catch {
      return null;
    }
  },

  async decideModeration(
    targetId: string,
    decision: 'approved' | 'rejected',
    reason: string,
    nick = 'mod_demo',
    targetType: 'asset' | 'game' = 'asset'
  ): Promise<{ hash?: string; game_id?: string; status: string } | null> {
    try {
      return await requestJson<{
        hash?: string;
        game_id?: string;
        status: string;
      }>(
        '/moderation/decide',
        {
          method: 'POST',
          body: JSON.stringify({
            target_type: targetType,
            target_id: targetId,
            decision,
            reason,
          }),
        },
        nick
      );
    } catch {
      return null;
    }
  },

  async fetchBannedWords(): Promise<Array<{ word: string; added_by: string }> | null> {
    try {
      const res = await requestJson<{
        words: Array<{ word: string; added_by: string }>;
      }>('/moderation/banned', undefined, 'senior_mod');
      return res.words;
    } catch {
      return null;
    }
  },

  async addBannedWord(word: string): Promise<boolean> {
    try {
      await requestJson(
        '/moderation/banned',
        { method: 'POST', body: JSON.stringify({ word }) },
        'senior_mod'
      );
      return true;
    } catch {
      return false;
    }
  },

  async deleteBannedWord(word: string): Promise<boolean> {
    try {
      await requestJson(
        `/moderation/banned/${encodeURIComponent(word)}`,
        { method: 'DELETE' },
        'senior_mod'
      );
      return true;
    } catch {
      return false;
    }
  },

  async fetchCollections(): Promise<CuratedCollectionItem[] | null> {
    try {
      const res = await requestJson<{ collections: CuratedCollectionItem[] }>(
        '/collections'
      );
      return res.collections;
    } catch {
      return null;
    }
  },

  async createCollection(
    title: string,
    theme: string,
    description: string,
    gameIds: string[] = []
  ): Promise<boolean> {
    try {
      await requestJson(
        '/collections',
        {
          method: 'POST',
          body: JSON.stringify({ title, theme, description, game_ids: gameIds }),
        },
        'curator_demo'
      );
      return true;
    } catch {
      return false;
    }
  },

  async fetchAdminOverview(): Promise<AdminOverviewData | null> {
    try {
      return await requestJson<AdminOverviewData>(
        '/admin/overview',
        undefined,
        'admin_demo'
      );
    } catch {
      return null;
    }
  },

  async updateAdminSettings(
    mockFailureRate: number,
    dailyAiLimit: number
  ): Promise<boolean> {
    try {
      await requestJson(
        '/admin/settings',
        {
          method: 'POST',
          body: JSON.stringify({
            mock_failure_rate: mockFailureRate,
            daily_ai_limit: dailyAiLimit,
          }),
        },
        'admin_demo'
      );
      return true;
    } catch {
      return false;
    }
  },

  async generateSprite(
    prompt: string,
    nick = 'kosmokot'
  ): Promise<{ hash: string; fallback_used: boolean } | null> {
    try {
      return await requestJson<{ hash: string; fallback_used: boolean }>(
        `/studio/image?prompt=${encodeURIComponent(prompt)}&slot=hero`,
        { method: 'POST' },
        nick
      );
    } catch {
      return null;
    }
  },

  async recordPlay(
    gameId: string,
    completed: boolean
  ): Promise<{ plays: number; completions: number } | null> {
    try {
      return await requestJson<{ plays: number; completions: number }>(
        `/games/${gameId}/play`,
        { method: 'POST', body: JSON.stringify({ completed }) }
      );
    } catch {
      return null;
    }
  },

  async fetchLineage(gameId: string): Promise<LineageData | null> {
    try {
      return await requestJson<LineageData>(`/games/${gameId}/lineage`);
    } catch {
      return null;
    }
  },

  async fetchAchievements(
    nick = 'kosmokot',
    gameId?: string
  ): Promise<{
    user_nick: string;
    coins: number;
    achievements: Array<{
      user_nick: string;
      game_id: string;
      game_title: string;
      achievement_id: string;
      title: string;
      description: string;
      reward_coins: number;
      unlocked_at: string;
    }>;
  } | null> {
    try {
      const q = gameId ? `?game_id=${encodeURIComponent(gameId)}` : '';
      return await requestJson(`/achievements${q}`, undefined, nick);
    } catch {
      return null;
    }
  },

  async unlockAchievement(
    nick: string,
    payload: {
      gameId: string;
      gameTitle: string;
      achievementId: string;
      title: string;
      description: string;
      rewardCoins?: number;
    }
  ): Promise<{
    newly_unlocked: boolean;
    coins: number;
  } | null> {
    try {
      return await requestJson(
        '/achievements/unlock',
        {
          method: 'POST',
          body: JSON.stringify({
            game_id: payload.gameId,
            game_title: payload.gameTitle,
            achievement_id: payload.achievementId,
            title: payload.title,
            description: payload.description,
            reward_coins: payload.rewardCoins ?? 15,
          }),
        },
        nick
      );
    } catch {
      return null;
    }
  },
};
