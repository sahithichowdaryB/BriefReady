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

    # Span verification: normalised exact match, else rapidfuzz partial_ratio >= this.
    span_match_threshold: float = 90.0

    # Login. Both values are public (the same ones the browser uses). When the URL is
    # empty, login is switched off and the API is open.
    supabase_url: str = ""
    supabase_publishable_key: str = ""

    # Analyses one signed-in user may run per day (resets at midnight UTC). 0 means no cap.
    # Only applies when login is on, since without login there is no one to count.
    daily_analysis_limit: int = 30

    # Longest request accepted, in characters.
    max_input_chars: int = 50_000

    # Voice input. "groq" (Whisper, has a free tier) or "aws" (Amazon Transcribe). Empty picks Groq when
    # GROQ_API_KEY is set, else AWS when a bucket is named, else voice input is off.
    transcribe_provider: str = ""
    groq_api_key: str = ""
    groq_model: str = "whisper-large-v3-turbo"

    # Amazon Transcribe. Off unless a bucket is named. The bucket holds a recording
    # only while its job runs. Credentials come from the usual AWS places (an instance role on AWS).
    transcribe_bucket: str = ""
    aws_region: str = ""
    # "" lets Transcribe detect the language; otherwise a code such as "en-US" or "en-IN".
    transcribe_language: str = "en-US"
    # Largest recording accepted, in megabytes.
    max_audio_mb: int = 25


@lru_cache
def get_settings() -> Settings:
    return Settings()
