import os
from dataclasses import dataclass
from pathlib import Path


def _load_dotenv_files() -> None:
    root = Path(__file__).resolve().parents[2]
    api_dir = Path(__file__).resolve().parents[1]
    for env_path in (root / ".env", api_dir / ".env"):
        if not env_path.is_file():
            continue
        try:
            for raw_line in env_path.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, val = line.split("=", 1)
                key = key.strip()
                val = val.strip().strip('"').strip("'")
                if key and key not in os.environ:
                    os.environ[key] = val
        except OSError:
            continue


_load_dotenv_files()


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
    daily_ai_limit: int = int(os.getenv("DAILY_AI_LIMIT", "20"))
    default_daily_token_limit: int = int(os.getenv("DEFAULT_DAILY_TOKEN_LIMIT", "25000"))
    max_tokens_per_request: int = int(os.getenv("MAX_TOKENS_PER_REQUEST", "6000"))
    platform_rate_limit_per_min: int = int(os.getenv("RATE_LIMIT_PER_MIN", "60"))

    # Ключи для реального контура Сбера (читаются из .env)
    sber_gigachat_credentials: str = (
        os.getenv("GIGACHAT_AUTH_KEY")
        or os.getenv("SBER_GIGACHAT_CREDENTIALS", "")
    )
    sber_gigachat_client_id: str = os.getenv("GIGACHAT_CLIENT_ID", "")
    sber_gigachat_scope: str = (
        os.getenv("GIGACHAT_SCOPE")
        or os.getenv("SBER_GIGACHAT_SCOPE", "GIGACHAT_API_PERS")
    )
    sber_speech_key: str = os.getenv("SBER_SPEECH_KEY", "")


def get_settings() -> Settings:
    return Settings()
