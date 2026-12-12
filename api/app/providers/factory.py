from __future__ import annotations

from app.config import Settings
from app.providers.base import (
    ImageProvider,
    LlmProvider,
    ModerationProvider,
    SpeechToText,
    TextToSpeech,
)
from app.providers.mock import (
    MockImageProvider,
    MockLlmProvider,
    MockModerationProvider,
    MockSpeechToText,
    MockTextToSpeech,
)
from app.providers.sber import (
    SberImageProvider,
    SberLlmProvider,
    SberModerationProvider,
    SberSpeechProvider,
)


def get_llm_provider(settings: Settings) -> LlmProvider:
    if settings.provider_llm in ("sber", "gigachat"):
        return SberLlmProvider(settings)
    return MockLlmProvider(failure_rate=settings.mock_failure_rate)


def get_image_provider(settings: Settings) -> ImageProvider:
    if settings.provider_image == "sber":
        return SberImageProvider(settings)
    return MockImageProvider(failure_rate=settings.mock_failure_rate)


def get_stt_provider(settings: Settings) -> SpeechToText:
    if settings.provider_stt == "sber":
        return SberSpeechProvider(settings)
    return MockSpeechToText(failure_rate=settings.mock_failure_rate)


def get_tts_provider(settings: Settings) -> TextToSpeech:
    if settings.provider_tts == "sber":
        return SberSpeechProvider(settings)
    return MockTextToSpeech(failure_rate=settings.mock_failure_rate)


def get_moderation_provider(settings: Settings) -> ModerationProvider:
    if settings.provider_moderation == "sber":
        return SberModerationProvider(settings)
    return MockModerationProvider()
