const GEMINI_COVERS: Record<string, string> = {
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
  // Связь с демо-записями FastAPI-бэкенда
  'g-starmap': '/assets/covers/lost-star-map.jpg',
  'g-greenhouse': '/assets/covers/cat-alchemy-merge.jpg',
  'g-runner-rails': '/assets/covers/runner-monorail.jpg',
  'g-clicker-drone': '/assets/covers/drone-bunker-lab.jpg',
};

export function getGameCoverUrl(gameId: string): string | null {
  return GEMINI_COVERS[gameId] ?? null;
}
