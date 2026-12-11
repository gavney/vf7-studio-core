# Сбер Игры — рабочий прототип платформы 2D-игр для детей 6–13 лет

Монорепозиторий с фронтендом (`web/`), бэкендом (`api/`) и документацией (`docs/`).

## Структура репозитория

- `web/` — React 19, Vite, TypeScript, Tailwind CSS, Phaser 3 (рантайм обби), Ajv (валидация манифеста по JSON Schema бэкенда).
- `api/` — Python, FastAPI, Pydantic v2, SQLAlchemy 2 (SQLite), Pillow (удаление EXIF), хранилище по SHA-256 хэшу, абстракции ИИ-провайдеров (`mock` и TODO-заглушки `sber`).
- `docs/` — схема архитектуры и пайплайна модерации.

## Запуск одной командой

### Через Docker Compose (на заглушках)

```bash
cp .env.example .env
docker compose up --build
```

- Фронтенд: `http://localhost:5173`
- Бэкенд и Swagger OpenAPI: `http://localhost:8000/docs`

### Локально без Docker (одной командой)

```bash
./start.sh
```

Либо вручную в двух терминалах:

Терминал 1 (API):

```bash
cd api
PYTHONPATH=. uvicorn app.main:app --reload --port 8000
```

Терминал 2 (Web):

```bash
cd web
npm install
npm run dev
```

## Включение провайдеров Сбера

В `.env` задайте переменные и заполните ключи:

```env
PROVIDER_LLM=sber
PROVIDER_IMAGE=sber
PROVIDER_STT=sber
PROVIDER_TTS=sber
PROVIDER_MODERATION=sber
SBER_GIGACHAT_CREDENTIALS=...
```

Классы интеграции находятся в `api/app/providers/sber.py` со ссылкой на документацию [GigaChat API](https://developers.sber.ru/portal/products/gigachat-api). При значениях `mock` вызовы во внешние API не выполняются.

## Добавление нового шаблона или темы

1. Добавить описание мира в Pydantic-схему `api/app/schemas/manifest.py` (`GameManifest`).
2. Добавить генерацию заготовки в `api/app/providers/mock.py` и проверку достижимости в `verify_game_reachability` (`api/app/services/safety.py`).
3. Добавить клиентский раннер шаблона в `web/src/components/PlayableGameStage.tsx`.

## Настройка лимитов и себестоимость генерации

Лимиты задаются в `.env` (`DAILY_AI_LIMIT=5`, `RATE_LIMIT_PER_MIN=60`) и в кабинете родителя (`POST /api/parent/limits`).

Ориентировочная оценка себестоимости одной генерации игры (при подключении платных API):

| Шаг конвейера | Объём | Примечание |
| --- | --- | --- |
| Текст (LLM: манифест + диалоги) | ~800 входных + ~600 выходных токенов | Строгий JSON, без генерации кода |
| Картинки (герой / фон) | 1–2 генерации (256×256 / 512×512) | Кэширование по тексту запроса и хэшу |
| Проверка текста (модерация) | ~300 токенов | После локального фильтра ПДн и стоп-слов |

## Таблица автоматических тестов

| Проверка | Ожидание | Результат |
| --- | --- | --- |
| `test_different_ideas_produce_different_games` | Разные идеи дают разные игры; повторная даёт ту же | PASSED |
| `test_game_reaches_win_or_lose` | Автотест-бот подтверждает достижимость `win` | PASSED |
| `test_edit_creates_new_version` | Правка создаёт `v2` с `parent_version_id` и видна в списке | PASSED |
| `test_provider_failure_graceful_fallback` | При `MOCK_FAILURE_RATE=1.0` возвращается заготовка без падения | PASSED |
| `test_contacts_and_links_never_published` | Телефоны, email и URL вырезаются/блокируются | PASSED |
| `test_inappropriate_content_refused` | Запрещённые темы возвращают `refused` и 3 безопасные темы | PASSED |
| `test_uploaded_image_hidden_until_approved` | До одобрения модератором другие игроки получают замену из библиотеки | PASSED |
| `test_server_side_role_checks` | Сервер отклоняет доступ ребёнка к модерации/лимитам (`403`) и требует PIN | PASSED |
| `test_schema_export_and_voice_no_audio_saved` | Схема экспортируется через `/api/schema`, аудио не сохраняется | PASSED |
| `test_exif_metadata_stripped_on_upload` | При загрузке JPEG удаляются EXIF-метаданные и GPS | PASSED |
| `test_like_increments_counter` | Лайк на `/api/games/{id}/like` увеличивает счётчик | PASSED |
| `test_all_new_templates_generate_validate_and_publish` | Все новые шаблоны (`clicker`, `runner`, `match`, `dressup`, `builder`) проходят генерацию, автотест и публикацию | PASSED |
| `test_version_history_and_rollback` | История версий (`v1 -> v2`) и откат на `v1` работают через `/rollback` | PASSED |
| `test_report_game_and_parent_link` | Жалоба пишется в журнал модерации; код привязки родителя защищён ролью | PASSED |
| `test_full_platform_demo_scenario` | Сквозной сценарий: Ребёнок А (Волшебник + PIN) -> лента -> Ребёнок Б (лайк + Мастер) | PASSED |
| `test_senior_mod_curator_admin_roles` | Динамический стоп-лист (ст. модератор), подборки (куратор), скрытие игр и обзор админа | PASSED |
| `test_play_completion_and_remix_lineage` | Учёт запусков/прохождений и цепочка ремиксов (`remixed_from` -> `remixes`) | PASSED |

Запуск тестов:

```bash
cd api
PYTHONPATH=. pytest -v
```
