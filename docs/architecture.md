# Архитектура прототипа «Сбер Игры»

## Поток данных: от идеи до ленты

```mermaid
flowchart LR
    Child["Ребёнок (6–13 лет)"] -->|"Голос / Картинки / Блоки"| Filter["Фильтр входа (удаление ПДн)"]
    Filter -->|"Очищенный запрос"| ModIn["ModerationProvider.check_text"]
    ModIn -->|"block"| Refusal["Мягкий отказ + 3 темы"]
    ModIn -->|"ok"| LLM["LlmProvider (mock / GigaChat)"]
    LLM -->|"Сбой"| Retry["Повтор -> Заготовка библиотеки"]
    LLM -->|"JSON"| Schema["Pydantic v2 + Ajv"]
    Schema --> Bot["Автотест проходимости"]
    Bot --> Version["GameVersion (неизменяемая)"]
    Version --> Feed["Каталог и лента (Phaser 3 / React)"]
```

## Безопасность загрузки изображений

1. Клиент отправляет файл на `POST /api/assets/upload`.
2. Сервер проверяет разрешение родителя (`uploads_allowed`) и размер файла.
3. `LocalHashStorage.save_image_strip_exif` перерисовывает буфер через Pillow, удаляя EXIF и геолокацию, и вычисляет SHA-256 хэш.
4. Ассет получает статус `pending_review`. Пока модератор не одобрит его через `POST /api/moderation/decide`, другие игроки на `GET /api/assets/{hash}` получают `library_default.png`.
