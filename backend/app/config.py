from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

# The project's .env sits at the repository root, one level above backend/.
# Load it into the process environment so the Anthropic SDK can read
# ANTHROPIC_API_KEY when running locally. Variables already set (for example
# by Docker's env_file) take precedence, and a missing file is ignored.
ROOT_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(ROOT_ENV_FILE)


class Settings(BaseSettings):
    """App settings, read from environment variables or a .env file."""

    model_config = SettingsConfigDict(env_file=ROOT_ENV_FILE, extra="ignore")

    # Claude. Credentials come from ANTHROPIC_API_KEY (or an `ant auth login`
    # profile when running locally); the SDK reads them itself.
    llm_model: str = "claude-haiku-5-5"
    llm_fallback_model: str = "claude-sonnet-5-5"
    llm_max_tokens: int = 4096
    # One model call may take this long (and is retried once); a whole request may take the second figure.
    llm_timeout_seconds: float = 30.0
    request_timeout_seconds: float = 75.0

    # Span verification: normalised exact match, else rapidfuzz partial_ratio >= this.
    span_match_threshold: float = 90.0

    # Login. Both values are public (the same ones the browser uses). When the URL is
    # empty, login is switched off and the API is open.
    supabase_url: str = ""
    supabase_publishable_key: str = ""

    # Model calls one signed-in session may make per day (resets at midnight UTC). 0 means no cap.
    daily_analysis_limit: int = 30
    # The same, for everyone behind one network address: anyone can start another demo session.
    ip_daily_analysis_limit: int = 100
    # Proxies in front of the API that each add to X-Forwarded-For. 1 is the bundled nginx; add one for
    # each load balancer or CDN in front of it. 0 ignores the header and uses the connecting address.
    trusted_proxy_hops: int = 1

    # Longest request accepted, in characters.
    max_input_chars: int = 50_000

    # Voice input: Whisper on Groq (it has a free tier). Off unless GROQ_API_KEY is set.
    groq_api_key: str = ""
    groq_model: str = "whisper-large-v3-turbo"
    # The spoken language as a code such as "en" or "en-US" (only the first two letters are used).
    # Empty lets Whisper detect it.
    transcribe_language: str = "en"
    # Largest recording accepted, in megabytes.
    max_audio_mb: int = 25


@lru_cache
def get_settings() -> Settings:
    return Settings()
