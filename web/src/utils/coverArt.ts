const GEMINI_COVERS: Record<string, string> = {
  'citadel-shooter': '/assets/covers/citadel-shooter.jpg',
  'fire-temple-knight': '/assets/covers/fire-temple-knight.jpg',
  'star-interceptor': '/assets/covers/star-interceptor.jpg',
  'mansion-mystery': '/assets/covers/mansion-mystery.jpg',
  'cyber-brawler': '/assets/covers/cyber-brawler.jpg',
  'drone-bunker-lab': '/assets/covers/drone-bunker-lab.jpg',
  'mage-arena-royale': '/assets/covers/mage-arena-royale.jpg',
  'space-obby-1': '/assets/covers/space-obby-1.jpg',
  'lost-star-map': '/assets/covers/lost-star-map.jpg',
  'cat-alchemy-merge': '/assets/covers/cat-alchemy-merge.jpg',
  'runner-monorail': '/assets/covers/runner-monorail.jpg',
  'clinic-doctor-1': '/assets/covers/clinic-doctor-1.jpg',
  'clinic-dentist-zoo': '/assets/covers/clinic-dentist-zoo.jpg',
  'construct-robot-school': '/assets/covers/construct-robot-school.jpg',
  'construct-lava-castle': '/assets/covers/construct-lava-castle.jpg',
  'clicker-bakery': '/assets/covers/clicker-bakery.jpg',
  // Связь с демо-записями FastAPI-бэкенда
  'g-crater': '/assets/covers/space-obby-1.jpg',
  'g-starmap': '/assets/covers/lost-star-map.jpg',
  'g-greenhouse': '/assets/covers/cat-alchemy-merge.jpg',
  'g-runner-rails': '/assets/covers/runner-monorail.jpg',
  'g-clicker-drone': '/assets/covers/drone-bunker-lab.jpg',
};

export function getGameCoverUrl(gameId: string): string | null {
  return GEMINI_COVERS[gameId] ?? null;
}
