from __future__ import annotations

import httpx

from app.config import Settings
from app.providers.base import ModerationVerdict
from app.schemas.manifest import GameManifest, GenerationRefusal, TemplateType


class SberLlmProvider:
    """
    Интеграция с GigaChat API (Сбер).
    Документация: https://developers.sber.ru/portal/products/gigachat-api
    Подтверждённые модели: Lite, Pro, MAX.
    """

    def __init__(self, settings: Settings) -> None:
        self.credentials = settings.sber_gigachat_credentials
        self.scope = settings.sber_gigachat_scope
        self.client = httpx.Client(timeout=15.0)

    def generate_game(
        self, template: TemplateType, idea: str, language: str = "ru"
    ) -> GameManifest | GenerationRefusal:
        _ = (template, idea, language)
        # TODO: Реализовать OAuth-токен Сбера и POST /chat/completions на GigaChat API
        # со строгим JSON-ответом по схеме GameManifest (см. https://developers.sber.ru/portal/products/gigachat-api).
        raise NotImplementedError(
            "SberLlmProvider не настроен: установите PROVIDER_LLM=mock или добавьте интеграцию GigaChat API."
        )


class SberImageProvider:
    """
    Заглушка генератора изображений в контуре Сбера.
    TODO: Проверить доступность и условия API генерации изображений в документации Сбера:
    https://developers.sber.ru/portal/products/gigachat-api
    """

    def __init__(self, settings: Settings) -> None:
        self.credentials = settings.sber_gigachat_credentials

    def generate(self, prompt: str, slot: str) -> bytes:
        _ = (prompt, slot)
        # TODO: Подключить подтверждённый endpoint генерации изображений Сбера.
        raise NotImplementedError("SberImageProvider требует настройки и уточнения API.")


class SberSpeechProvider:
    """
    Заглушка распознавания и синтеза речи (STT/TTS) в контуре Сбера.
    TODO: Уточнить доступность и параметры речевых сервисов в документации Сбера.
    """

    def __init__(self, settings: Settings) -> None:
        self.api_key = settings.sber_speech_key

    def recognize(self, audio: bytes) -> str:
        _ = audio
        # TODO: Подключить потоковое распознавание речи без сохранения аудиозаписи.
        raise NotImplementedError("SberSpeechProvider.recognize требует настройки.")

    def say(self, text: str, voice: str = "kind_robot") -> bytes:
        _ = (text, voice)
        # TODO: Подключить синтез речи для озвучки диалогов.
        raise NotImplementedError("SberSpeechProvider.say требует настройки.")


class SberModerationProvider:
    """
    Заглушка сервиса модерации на технологиях Сбера.
    TODO: Подключить модельную модерацию текстов и изображений из контура Сбера.
    """

    def __init__(self, settings: Settings) -> None:
        self.credentials = settings.sber_gigachat_credentials

    def check_text(self, text: str) -> ModerationVerdict:
        _ = text
        # TODO: Вызвать модерацию текста через Сбер API.
        raise NotImplementedError("SberModerationProvider.check_text требует настройки.")

    def check_image(self, file_bytes: bytes) -> ModerationVerdict:
        _ = file_bytes
        # TODO: Вызвать проверку изображений (включая отсев фото с лицами).
        raise NotImplementedError("SberModerationProvider.check_image требует настройки.")
