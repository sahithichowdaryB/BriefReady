"""Voice input: turn an uploaded call recording into text with Amazon Transcribe.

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
from typing import Literal, Protocol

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


def get_transcriber() -> Transcriber | None:
    """The configured transcriber, or None when voice input is not set up. A FastAPI dependency, so tests can replace it."""
    settings = get_settings()
    if not settings.transcribe_bucket:
        return None
    return AwsTranscriber(settings.transcribe_bucket, settings.aws_region, settings.transcribe_language)
