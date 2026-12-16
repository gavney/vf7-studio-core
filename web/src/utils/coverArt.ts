const GEMINI_COVERS: Record<string, string> = {
  // 3D-игры (Three.js)
  'game3d-cosmo-obby': '/assets/covers/space-obby-1.jpg',
  'game3d-neon-racing': '/assets/covers/game3d-neon-racing.jpg',
  'game3d-laser-arena': '/assets/covers/game3d-laser-arena.jpg',
  'game3d-voxel-craft': '/assets/covers/game3d-voxel-craft.jpg',

  // Сюжетные аркады, RPG и симуляторы
  'firestone-idle-rpg': '/assets/covers/firestone-idle-rpg.jpg',
  'citadel-shooter': '/assets/covers/citadel-shooter.jpg',
  'fire-temple-knight': '/assets/covers/fire-temple-knight.jpg',
  'star-interceptor': '/assets/covers/star-interceptor.jpg',
  'mansion-mystery': '/assets/covers/mansion-mystery.jpg',
  'cyber-brawler': '/assets/covers/cyber-brawler.jpg',
  'drone-bunker-lab': '/assets/covers/drone-bunker-lab.jpg',
  'mage-arena-royale': '/assets/covers/mage-arena-royale.jpg',
  'lost-star-map': '/assets/covers/lost-star-map.jpg',
  'chatsim-messenger': '/assets/covers/chatsim-messenger.jpg',
  'meme-arena-clicker': '/assets/covers/meme-arena.jpg',
  'dressup-garage': '/assets/covers/dressup-garage.jpg',
  'cat-alchemy-merge': '/assets/covers/cat-alchemy-merge.jpg',
  'runner-monorail': '/assets/covers/runner-monorail.jpg',
  'clinic-doctor-1': '/assets/covers/clinic-doctor-1.jpg',
  'clinic-dentist-zoo': '/assets/covers/clinic-dentist-zoo.jpg',
  'clicker-bakery': '/assets/covers/clicker-bakery.jpg',

  // Кастомные игры на ГигаКод JS
  'custom-night-drift': '/assets/covers/custom-night-drift.jpg',
  'custom-laser-ops': '/assets/covers/custom-laser-ops.jpg',
  'custom-football-cup': '/assets/covers/custom-football-cup.jpg',
  'custom-block-craft': '/assets/covers/custom-block-craft.jpg',
  'custom-brawl-crystals': '/assets/covers/custom-brawl-crystals.jpg',
  'custom-fairy-atelier': '/assets/covers/custom-fairy-atelier.jpg',

  // Связь с демо-записями FastAPI-бэкенда
  'g-starmap': '/assets/covers/lost-star-map.jpg',
  'g-greenhouse': '/assets/covers/cat-alchemy-merge.jpg',
  'g-runner-rails': '/assets/covers/runner-monorail.jpg',
  'g-clicker-drone': '/assets/covers/drone-bunker-lab.jpg',
  'g-custom-drift': '/assets/covers/custom-night-drift.jpg',
  'g-custom-tactical': '/assets/covers/custom-laser-ops.jpg',
  'g-3d-parkour': '/assets/covers/space-obby-1.jpg',
  'g-3d-drift': '/assets/covers/game3d-neon-racing.jpg',
};

export function getGameCoverUrl(gameId: string): string | null {
  return GEMINI_COVERS[gameId] ?? null;
}
