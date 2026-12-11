import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    database_url: str = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{Path(__file__).resolve().parents[1] / 'data' / 'sber_games.db'}",
    )
    storage_dir: Path = Path(
        os.getenv(
            "STORAGE_DIR",
            str(Path(__file__).resolve().parents[1] / "data" / "assets"),
        )
    )
    provider_llm: str = os.getenv("PROVIDER_LLM", "mock")
    provider_image: str = os.getenv("PROVIDER_IMAGE", "mock")
    provider_stt: str = os.getenv("PROVIDER_STT", "mock")
    provider_tts: str = os.getenv("PROVIDER_TTS", "mock")
    provider_moderation: str = os.getenv("PROVIDER_MODERATION", "mock")
    mock_failure_rate: float = float(os.getenv("MOCK_FAILURE_RATE", "0.0"))
    daily_ai_limit: int = int(os.getenv("DAILY_AI_LIMIT", "5"))
    platform_rate_limit_per_min: int = int(os.getenv("RATE_LIMIT_PER_MIN", "60"))

    # Ключи для реального контура Сбера (читаются из .env, при mock не используются)
    sber_gigachat_credentials: str = os.getenv("SBER_GIGACHAT_CREDENTIALS", "")
    sber_gigachat_scope: str = os.getenv("SBER_GIGACHAT_SCOPE", "GIGACHAT_API_PERS")
    sber_speech_key: str = os.getenv("SBER_SPEECH_KEY", "")


def get_settings() -> Settings:
    return Settings()
