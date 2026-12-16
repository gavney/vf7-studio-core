import type { CatalogGame, GameTemplate, HeroSkin } from '../types/game';
import { apiClient } from '../api/client';
import { checkSafeContent } from './roles';
import { validateManifest } from './validateManifest';

export interface GeneratedGameOutcome {
  status: 'ok' | 'refused' | 'error';
  game?: CatalogGame;
  message?: string;
  fromServer?: boolean;
}

export async function executeCreateGameJob(params: {
  cleanIdea: string;
  detectedTemplate: GameTemplate;
  combinedPrompt: string;
  currentNick: string;
  activeSkin: HeroSkin;
  onProgress?: (stageIndex: number, percent: number, label: string) => void;
}): Promise<GeneratedGameOutcome> {
  const { cleanIdea, detectedTemplate, combinedPrompt, currentNick, onProgress } = params;
  const safeCheck = checkSafeContent(`${cleanIdea} ${combinedPrompt}`);
  if (!safeCheck.ok) {
    return {
      status: 'refused',
      message: safeCheck.reason || 'Запрос отклонён модерацией безопасности.',
    };
  }
  const targetTemplate: GameTemplate = detectedTemplate === 'game3d' ? 'game3d' : 'custom';

  onProgress?.(1, 40, 'ГигаЧат проектирует мир и код игры…');

  const remote = await apiClient.generateGame(targetTemplate, combinedPrompt, currentNick);
  if (remote?.status === 'refused') {
    return {
      status: 'refused',
      message: remote.message || 'Запрос отклонён модерацией безопасности.',
    };
  }

  const finalManifest =
    remote?.status === 'ok' && remote.manifest && validateManifest(remote.manifest).valid
      ? remote.manifest
      : null;

  if (!finalManifest) {
    return {
      status: 'error',
      message:
        remote?.message ||
        'Нейросеть ГигаЧат не ответила. Убедитесь, что сервер API запущен и доступен, и повторите запрос.',
    };
  }

  onProgress?.(2, 85, 'Финальная проверка кода и публикация в каталог…');

  const publishedOnServer = await apiClient.publishGame(finalManifest, '1234', currentNick);
  const newGame: CatalogGame = {
    id: publishedOnServer?.id || `giga-${Date.now()}`,
    title: finalManifest.title,
    authorNick: currentNick,
    version: publishedOnServer?.version || 'v1.0',
    updatedAt: 'сейчас',
    status: 'Опубликовано',
    template: finalManifest.template,
    categories: ['all', 'new', finalManifest.template],
    theme: finalManifest.theme,
    rating: 95,
    badge: 'Новое',
    plays: 1,
    likes: 1,
    durationSec: 120,
    coverTone: '#1D3326',
    coverInk: '#D8F3DC',
    coverMotif: finalManifest.template === 'game3d' ? 'world3d' : 'ridge',
    shortHook: `Создано ГигаЧатом: ${cleanIdea}`,
    manifest: finalManifest,
  };

  return {
    status: 'ok',
    game: newGame,
    fromServer: true,
  };
}

export async function executeEditGameJob(params: {
  editingGame: CatalogGame;
  editInstruction: string;
  currentNick: string;
  onProgress?: (stageIndex: number, percent: number, label: string) => void;
}): Promise<GeneratedGameOutcome> {
  const { editingGame, editInstruction, currentNick, onProgress } = params;
  const safeCheck = checkSafeContent(editInstruction);
  if (!safeCheck.ok) {
    return {
      status: 'refused',
      message: safeCheck.reason || 'Правка отклонена фильтром безопасности.',
    };
  }
  onProgress?.(1, 55, 'ГигаЧат обновляет игровой код и карту…');
  const editRes = await apiClient.editCustomGame(editingGame.manifest, editInstruction, currentNick);
  if (editRes?.status === 'refused') {
    return {
      status: 'refused',
      message: editRes.message || 'Правка отклонена фильтром безопасности.',
    };
  }
  const nextManifest =
    editRes?.status === 'ok' && editRes.manifest && validateManifest(editRes.manifest).valid
      ? editRes.manifest
      : null;

  if (!nextManifest) {
    return {
      status: 'error',
      message: editRes?.message || 'Нейросеть не смогла обновить игру — попробуйте переформулировать правку.',
    };
  }

  onProgress?.(2, 85, 'Сохранение новой версии игры…');
  const savedVer = await apiClient.editGame(editingGame.id, nextManifest, currentNick);
  const updatedGame: CatalogGame = {
    ...editingGame,
    version: savedVer?.version || editingGame.version,
    updatedAt: 'только что',
    manifest: nextManifest,
  };
  return {
    status: 'ok',
    game: updatedGame,
    fromServer: true,
  };
}
