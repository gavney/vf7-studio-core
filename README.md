# Сбер Игры
Команда дядя джун

## Деплой на сервер (со всеми ассетами)

Перенос на удалённый сервер по SSH (включая все статические ассеты `web/public/`, каталоги ИИ `api/app/data/`, БД/ассеты `api/data/` и `.env`):

```bash
./deploy.sh user@your-server-ip
```

Опции:
- `./deploy.sh user@your-server-ip /opt/sber-games --https` — запуск с автоматическим HTTPS через Caddy (нужен `DOMAIN=your-domain.ru` в `.env`).
- `./deploy.sh user@your-server-ip /opt/sber-games --overwrite-db` — перезаписать серверную `api/data/sber_games.db` локальной (предварительно сделает `.bak`).
- `./deploy.sh --pack` — собрать переносимый архив `sber-games-deploy.tar.gz` со всеми ассетами для ручного переноса.

На сервере вручную (после копирования проекта):

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

## Локальный запуск (dev)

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
