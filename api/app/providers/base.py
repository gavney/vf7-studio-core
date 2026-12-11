from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Protocol

from app.schemas.manifest import GameManifest, GenerationRefusal, TemplateType


@dataclass(frozen=True)
class ModerationVerdict:
    verdict: Literal["ok", "review", "block"]
    reasons: list[str]


class LlmProvider(Protocol):
    def generate_game(
        self, template: TemplateType, idea: str, language: str = "ru"
    ) -> GameManifest | GenerationRefusal:
        ...


class ImageProvider(Protocol):
    def generate(self, prompt: str, slot: str) -> bytes:
        ...


class SpeechToText(Protocol):
    def recognize(self, audio: bytes) -> str:
        ...


class TextToSpeech(Protocol):
    def say(self, text: str, voice: str = "kind_robot") -> bytes:
        ...


class ModerationProvider(Protocol):
    def check_text(self, text: str) -> ModerationVerdict:
        ...

    def check_image(self, file_bytes: bytes) -> ModerationVerdict:
        ...
