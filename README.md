# Сбер Игры
Команда дядя джун

**Деплой:** позже.

## Запуск

Нужен Docker Compose:

```bash
docker compose up --build
```

- Web: http://localhost:5173
- API и Swagger: http://localhost:8000/docs

Без Docker: установите зависимости (`pip install -r api/requirements.txt` и `npm --prefix web install`), затем запустите `./start.sh`.

## Архитектура

- `web/` — React, TypeScript, Vite, Phaser.
- `api/` — FastAPI, SQLite, локальное хранилище ассетов; провайдеры ИИ.
- `docs/architecture.md` — схема потока данных и модерации.

## Тесты

```bash
cd api
python -m pytest -v
```
