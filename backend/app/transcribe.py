"""Voice input: turn an uploaded call recording into text with Whisper, hosted by Groq (it has a free tier).

Groq answers in one request, so a transcription is a background thread and `poll` reads its result.
Nothing is written to disk: the recording lives in memory until the answer is back, and the transcript
is handed over once (finished jobs nobody collected are dropped after an hour). Jobs are held in this
process, so the backend must run as a single process, as it does.

The text that comes back goes into the paste box like any pasted request. The browser redacts it and
the pipeline checks every quote against it, so nothing downstream treats a transcript differently from
typed text.

Each job id starts with a short hash of its owner, so one user cannot read another's job by guessing its
id. The module is behind the `Transcriber` protocol so tests (and, later, another provider) can stand in.
"""

import hashlib
import logging
import threading
import time
import uuid
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass
from typing import Literal, Protocol

import httpx

from app.config import get_settings

log = logging.getLogger(__name__)

GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
# File extension (as the browser reports it) -> the content type sent with the file.
GROQ_MIME = {
    "mp3": "audio/mpeg",
    "mp4": "audio/mp4",
    "m4a": "audio/mp4",
    "wav": "audio/wav",
    "flac": "audio/flac",
    "ogg": "audio/ogg",
    "opus": "audio/ogg",  # a .opus file is Opus audio in an Ogg container (WhatsApp voice notes, for one)
    "webm": "audio/webm",
}
KEEP_FINISHED_SECONDS = 3600


class TranscriptionError(Exception):
    """Something went wrong that the user can be told about in one plain sentence."""


class UnknownJob(TranscriptionError):
    """No such job for this user (never started, already collected, or someone else's)."""


@dataclass(frozen=True)
class Progress:
    status: Literal["pending", "done", "failed"]
    text: str = ""
    detail: str = ""


class Transcriber(Protocol):
    extensions: frozenset[str]  # the file types this provider takes

    def start(self, audio: bytes, extension: str, owner: str) -> str: ...

    def poll(self, job_id: str, owner: str) -> Progress: ...


def owner_prefix(owner: str) -> str:
    return "br-" + hashlib.sha256(owner.encode()).hexdigest()[:12]


def new_job_id(owner: str) -> str:
    return f"{owner_prefix(owner)}-{uuid.uuid4().hex}"


def owns(job_id: str, owner: str) -> bool:
    return job_id.startswith(owner_prefix(owner) + "-")


class GroqTranscriber:
    """OpenAI's Whisper model, hosted by Groq."""

    extensions = frozenset(GROQ_MIME)

    def __init__(self, api_key: str, model: str, language: str, client: httpx.Client | None = None) -> None:
        self.api_key = api_key
        self.model = model
        # Whisper takes a two-letter code ("en"), not a locale like "en-US". Empty means detect it.
        self.language = language.split("-")[0].lower() if language else ""
        self.client = client or httpx.Client(timeout=300)
        self._pool = ThreadPoolExecutor(max_workers=2)
        self._jobs: dict[str, tuple[float, Future[Progress]]] = {}
        self._lock = threading.Lock()

    def start(self, audio: bytes, extension: str, owner: str) -> str:
        job_id = new_job_id(owner)
        future = self._pool.submit(self._transcribe, audio, extension)
        now = time.monotonic()
        with self._lock:
            self._jobs = {
                k: v for k, v in self._jobs.items() if not (v[1].done() and now - v[0] > KEEP_FINISHED_SECONDS)
            }
            self._jobs[job_id] = (now, future)
        return job_id

    def poll(self, job_id: str, owner: str) -> Progress:
        if not owns(job_id, owner):
            raise UnknownJob()
        with self._lock:
            entry = self._jobs.get(job_id)
        if entry is None:
            raise UnknownJob()
        future = entry[1]
        if not future.done():
            return Progress("pending")
        with self._lock:
            self._jobs.pop(job_id, None)
        return future.result()

    def _transcribe(self, audio: bytes, extension: str) -> Progress:
        data = {"model": self.model, "response_format": "json"}
        if self.language:
            data["language"] = self.language
        try:
            response = self.client.post(
                GROQ_URL,
                headers={"Authorization": f"Bearer {self.api_key}"},
                data=data,
                files={"file": (f"recording.{extension}", audio, GROQ_MIME[extension])},
            )
        except httpx.HTTPError:
            log.exception("Could not reach the transcription service")
            return Progress("failed", detail="The transcription service could not be reached. Please try again.")
        if response.status_code == 429:
            return Progress("failed", detail="Voice input is busy right now. Wait a minute and try again.")
        if response.status_code in (401, 403):
            log.error("The transcription API key was refused (status %s)", response.status_code)
            return Progress("failed", detail="Voice input is not available right now. Paste the text instead.")
        if response.status_code != 200:
            log.error("Transcription failed with status %s: %s", response.status_code, response.text[:300])
            return Progress("failed", detail="The recording could not be transcribed. Check that it is a supported audio file.")
        text = str(response.json().get("text", "")).strip()
        if not text:
            return Progress("failed", detail="No speech was found in this recording.")
        return Progress("done", text=text)


_instance: GroqTranscriber | None = None


def get_transcriber() -> Transcriber | None:
    """The transcriber, or None when no GROQ_API_KEY is set. A FastAPI dependency, so tests can replace it.

    One shared instance, because it holds the jobs that are still running.
    """
    global _instance
    settings = get_settings()
    if not settings.groq_api_key:
        return None
    if _instance is None or (_instance.api_key, _instance.model) != (settings.groq_api_key, settings.groq_model):
        _instance = GroqTranscriber(settings.groq_api_key, settings.groq_model, settings.transcribe_language)
    return _instance
