import type { CatalogGame } from '../types/game';

export function downloadGameAsHtml(game: CatalogGame): void {
  const safeJson = JSON.stringify(game.manifest, null, 2).replace(/</g, '\\u003c');
  const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${game.title} — Сбер Игры (Экспорт)</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #F4F4F2; color: #141413; margin: 0; padding: 24px; }
    .card { max-width: 720px; margin: 0 auto; background: #F9F8F6; border: 1px solid #E2E2DC; border-radius: 8px; padding: 20px; }
    h1 { margin: 0 0 8px; font-size: 22px; }
    .meta { color: #575752; font-size: 13px; margin-bottom: 16px; }
    pre { background: #1C1C1A; color: #D4E6D6; padding: 14px; border-radius: 6px; overflow: auto; font-size: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${game.title}</h1>
    <div class="meta">Автор: @${game.authorNick} · Шаблон: ${game.template} · Версия: ${game.version}</div>
    <p>Игра экспортирована как безопасный JSON-манифест без произвольного кода:</p>
    <pre id="manifest"></pre>
  </div>
  <script>
    const manifest = ${safeJson};
    document.getElementById('manifest').textContent = JSON.stringify(manifest, null, 2);
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${game.id || 'sber-game'}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
