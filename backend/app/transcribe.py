"""Voice input: turn an uploaded call recording into text, with Whisper on Groq or Amazon Transcribe.

Transcribe works on files in S3, so a transcription is a job, not a single call:
`start` uploads the audio and starts the job, `poll` reports on it. When the job is
done, `poll` reads the transcript and deletes the audio, the result file and the job,
so nothing is kept at AWS once the text has been handed back. (The S3 bucket should
also have a lifecycle rule that expires the `voice/` prefix after a day, for
recordings whose transcript was never fetched. See the README.)

The text that comes back goes into the paste box like any pasted request. The browser
redacts it and the pipeline checks every quote against it, so nothing downstream
treats a transcript differently from typed text.

Each job name starts with a short hash of its owner, so one user cannot read another's
job by guessing its id. The module is behind the `Transcriber` protocol so tests (and,
later, another provider) can stand in for AWS.
"""

import hashlib
import json
import logging
import uuid
from dataclasses import dataclass
import threading
import time
from concurrent.futures import Future, ThreadPoolExecutor
from typing import Literal, Protocol

import httpx

from app.config import get_settings

log = logging.getLogger(__name__)

# File extension (as the browser reports it) -> Amazon Transcribe's MediaFormat.
FORMATS: dict[str, str] = {
    "mp3": "mp3",
    "mp4": "mp4",
    "m4a": "mp4",
    "wav": "wav",
    "flac": "flac",
    "ogg": "ogg",
    "opus": "ogg",  # a .opus file is Opus audio in an Ogg container (WhatsApp voice notes, for one)
    "webm": "webm",
    "amr": "amr",
}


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


def transcript_text(result_json: bytes) -> str:
    """The plain transcript out of Amazon Transcribe's result file."""
    data = json.loads(result_json)
    transcripts = data.get("results", {}).get("transcripts", [])
    return " ".join(t.get("transcript", "").strip() for t in transcripts).strip()


class AwsTranscriber:
    """Amazon Transcribe, with the audio and the result held in one S3 bucket for the length of the job."""

    extensions = frozenset(FORMATS)

    def __init__(self, bucket: str, region: str, language: str) -> None:
        import boto3  # imported here so the app runs, and tests pass, without AWS configured

        self.bucket = bucket
        self.language = language
        self.s3 = boto3.client("s3", region_name=region or None)
        self.transcribe = boto3.client("transcribe", region_name=region or None)

    def _audio_key(self, job_id: str, extension: str) -> str:
        return f"voice/{job_id}.{extension}"

    def _result_key(self, job_id: str) -> str:
        return f"voice/{job_id}.json"

    def start(self, audio: bytes, extension: str, owner: str) -> str:
        media_format = FORMATS[extension]
        job_id = new_job_id(owner)
        audio_key = self._audio_key(job_id, extension)
        self.s3.put_object(Bucket=self.bucket, Key=audio_key, Body=audio, ServerSideEncryption="AES256")
        options: dict = (
            {"LanguageCode": self.language} if self.language else {"IdentifyLanguage": True}
        )
        try:
            self.transcribe.start_transcription_job(
                TranscriptionJobName=job_id,
                Media={"MediaFileUri": f"s3://{self.bucket}/{audio_key}"},
                MediaFormat=media_format,
                OutputBucketName=self.bucket,
                OutputKey=self._result_key(job_id),
                **options,
            )
        except Exception:
            self._delete_objects(audio_key)
            raise
        return job_id

    def poll(self, job_id: str, owner: str) -> Progress:
        if not owns(job_id, owner):
            raise UnknownJob()
        try:
            job = self.transcribe.get_transcription_job(TranscriptionJobName=job_id)["TranscriptionJob"]
        except self.transcribe.exceptions.BadRequestException as exc:  # Transcribe's "no such job"
            raise UnknownJob() from exc

        status = job["TranscriptionJobStatus"]
        if status in ("QUEUED", "IN_PROGRESS"):
            return Progress("pending")

        media_key = job["Media"]["MediaFileUri"].split(f"s3://{self.bucket}/", 1)[-1]
        try:
            if status == "FAILED":
                log.warning("Transcription job %s failed: %s", job_id, job.get("FailureReason"))
                return Progress("failed", detail="The recording could not be transcribed. Check that it is a supported audio file.")
            result = self.s3.get_object(Bucket=self.bucket, Key=self._result_key(job_id))["Body"].read()
            text = transcript_text(result)
            if not text:
                return Progress("failed", detail="No speech was found in this recording.")
            return Progress("done", text=text)
        finally:
            # Done or failed, nothing is left at AWS.
            self._delete_objects(media_key, self._result_key(job_id))
            try:
                self.transcribe.delete_transcription_job(TranscriptionJobName=job_id)
            except Exception:
                log.warning("Could not delete transcription job %s", job_id)

    def _delete_objects(self, *keys: str) -> None:
        for key in keys:
            try:
                self.s3.delete_object(Bucket=self.bucket, Key=key)
            except Exception:
                log.warning("Could not delete s3://%s/%s", self.bucket, key)


GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
GROQ_MIME = {
    "mp3": "audio/mpeg",
    "mp4": "audio/mp4",
    "m4a": "audio/mp4",
    "wav": "audio/wav",
    "flac": "audio/flac",
    "ogg": "audio/ogg",
    "opus": "audio/ogg",
    "webm": "audio/webm",
}
KEEP_FINISHED_SECONDS = 3600


class GroqTranscriber:
    """OpenAI's Whisper model, hosted by Groq (it has a free tier).

    Groq answers in one request, so the job is a background thread and `poll` reads its result. Nothing
    is written to disk: the recording lives in memory until the answer is back, and the transcript is
    handed over once (finished jobs nobody collected are dropped after an hour).
    """

    extensions = frozenset(GROQ_MIME)

    def __init__(self, api_key: str, model: str, language: str, client: httpx.Client | None = None) -> None:
        self.api_key = api_key
        self.model = model
        # Whisper takes a two-letter code ("en"), not Amazon's "en-US". Empty means detect it.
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
            return Progress("failed", detail="Voice input is not set up correctly on this server.")
        if response.status_code != 200:
            log.error("Transcription failed with status %s: %s", response.status_code, response.text[:300])
            return Progress("failed", detail="The recording could not be transcribed. Check that it is a supported audio file.")
        text = str(response.json().get("text", "")).strip()
        if not text:
            return Progress("failed", detail="No speech was found in this recording.")
        return Progress("done", text=text)


def get_transcriber() -> Transcriber | None:
    """The configured transcriber, or None when voice input is not set up. A FastAPI dependency, so tests can replace it."""
    settings = get_settings()
    provider = settings.transcribe_provider.lower()
    if provider == "groq" or (not provider and settings.groq_api_key):
        if not settings.groq_api_key:
            return None
        return _groq(settings.groq_api_key, settings.groq_model, settings.transcribe_language)
    if settings.transcribe_bucket:
        return AwsTranscriber(settings.transcribe_bucket, settings.aws_region, settings.transcribe_language)
    return None


_groq_instance: GroqTranscriber | None = None


def _groq(api_key: str, model: str, language: str) -> GroqTranscriber:
    """One shared instance, because it holds the jobs that are still running."""
    global _groq_instance
    if _groq_instance is None or (_groq_instance.api_key, _groq_instance.model) != (api_key, model):
        _groq_instance = GroqTranscriber(api_key, model, language)
    return _groq_instance
