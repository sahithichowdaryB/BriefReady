import json

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.transcribe import AwsTranscriber, GroqTranscriber, Progress, UnknownJob, get_transcriber, new_job_id, owns, transcript_text

client = TestClient(app)


class FakeTranscriber:
    extensions = frozenset({"mp3", "opus", "wav"})

    def __init__(self):
        self.started = []
        self.states = []

    def start(self, audio, extension, owner):
        self.started.append((len(audio), extension, owner))
        return new_job_id(owner)

    def poll(self, job_id, owner):
        if not owns(job_id, owner):
            raise UnknownJob()
        return self.states.pop(0) if self.states else Progress("pending")


@pytest.fixture
def voice():
    fake = FakeTranscriber()
    app.dependency_overrides[get_transcriber] = lambda: fake
    yield fake
    app.dependency_overrides.pop(get_transcriber, None)


def test_voice_is_off_when_no_bucket_is_set():
    app.dependency_overrides[get_transcriber] = lambda: None
    try:
        res = client.post("/api/transcribe?format=mp3", content=b"audio")
    finally:
        app.dependency_overrides.pop(get_transcriber, None)
    assert res.status_code == 503


def test_upload_starts_a_job_and_progress_returns_the_text(voice):
    res = client.post("/api/transcribe?format=mp3", content=b"x" * 100)
    assert res.status_code == 200
    job_id = res.json()["job_id"]
    assert voice.started == [(100, "mp3", "anonymous")]

    voice.states = [Progress("pending"), Progress("done", text="We need a website by June.")]
    assert client.get(f"/api/transcribe/{job_id}").json()["status"] == "pending"
    done = client.get(f"/api/transcribe/{job_id}").json()
    assert done == {"status": "done", "text": "We need a website by June.", "detail": ""}


def test_opus_files_are_accepted_as_ogg(voice):
    assert client.post("/api/transcribe?format=opus", content=b"audio").status_code == 200
    assert voice.started[0][1] == "opus"


def test_opus_is_sent_to_amazon_as_ogg():
    t = aws()
    t.start(b"audio", "opus", "user-1")
    assert t.transcribe.started["MediaFormat"] == "ogg"


def test_unknown_format_is_refused(voice):
    res = client.post("/api/transcribe?format=exe", content=b"audio")
    assert res.status_code == 415
    assert voice.started == []


def test_empty_upload_is_refused(voice):
    assert client.post("/api/transcribe?format=mp3", content=b"").status_code == 400


def test_too_large_upload_is_refused(voice, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "max_audio_mb", 1)
    res = client.post("/api/transcribe?format=mp3", content=b"x" * (1024 * 1024 + 1))
    assert res.status_code == 413
    assert voice.started == []


def test_someone_elses_job_is_not_found(voice):
    other = new_job_id("someone-else")
    assert client.get(f"/api/transcribe/{other}").status_code == 404


def test_transcript_text_reads_amazons_result_file():
    result = json.dumps({"results": {"transcripts": [{"transcript": " Hello there. "}]}}).encode()
    assert transcript_text(result) == "Hello there."
    assert transcript_text(json.dumps({"results": {"transcripts": []}}).encode()) == ""


class FakeS3:
    def __init__(self, result=b""):
        self.objects = {}
        self.result = result

    def put_object(self, Bucket, Key, Body, **kw):
        self.objects[Key] = Body

    def get_object(self, Bucket, Key):
        import io

        return {"Body": io.BytesIO(self.result)}

    def delete_object(self, Bucket, Key):
        self.objects.pop(Key, None)


class FakeTranscribeClient:
    class exceptions:
        class BadRequestException(Exception):
            pass

    def __init__(self, status="COMPLETED"):
        self.status = status
        self.deleted = []
        self.started = None

    def start_transcription_job(self, **kw):
        self.started = kw

    def get_transcription_job(self, TranscriptionJobName):
        return {"TranscriptionJob": {"TranscriptionJobStatus": self.status, "Media": {"MediaFileUri": f"s3://bkt/voice/{TranscriptionJobName}.mp3"}}}

    def delete_transcription_job(self, TranscriptionJobName):
        self.deleted.append(TranscriptionJobName)


def aws(status="COMPLETED", result=b""):
    t = AwsTranscriber.__new__(AwsTranscriber)
    t.bucket, t.language = "bkt", "en-US"
    t.s3, t.transcribe = FakeS3(result), FakeTranscribeClient(status)
    return t


def test_aws_finished_job_returns_text_and_leaves_nothing_behind():
    t = aws(result=json.dumps({"results": {"transcripts": [{"transcript": "Budget is 2000."}]}}).encode())
    job = t.start(b"audio", "mp3", "user-1")
    assert t.transcribe.started["MediaFormat"] == "mp3" and t.transcribe.started["LanguageCode"] == "en-US"
    t.s3.objects[f"voice/{job}.json"] = b"result"
    progress = t.poll(job, "user-1")
    assert progress == Progress("done", text="Budget is 2000.")
    assert t.s3.objects == {}
    assert t.transcribe.deleted == [job]


def test_aws_running_job_keeps_the_audio():
    t = aws(status="IN_PROGRESS")
    job = t.start(b"audio", "mp3", "user-1")
    assert t.poll(job, "user-1").status == "pending"
    assert f"voice/{job}.mp3" in t.s3.objects


def test_aws_failed_or_silent_job_is_cleaned_up():
    t = aws(status="FAILED")
    job = t.start(b"audio", "mp3", "user-1")
    assert t.poll(job, "user-1").status == "failed"
    assert t.s3.objects == {}
    silent = aws(result=json.dumps({"results": {"transcripts": [{"transcript": ""}]}}).encode())
    job = silent.start(b"audio", "mp3", "user-1")
    assert silent.poll(job, "user-1").status == "failed"


def test_aws_job_of_another_user_is_unknown():
    t = aws()
    job = t.start(b"audio", "mp3", "user-1")
    with pytest.raises(UnknownJob):
        t.poll(job, "user-2")


import httpx  # noqa: E402


def groq(handler, language="en-US"):
    return GroqTranscriber("key", "whisper-large-v3-turbo", language, client=httpx.Client(transport=httpx.MockTransport(handler)))


def wait(t, job, owner="u"):
    for _ in range(200):
        p = t.poll(job, owner)
        if p.status != "pending":
            return p
        import time

        time.sleep(0.01)
    raise AssertionError("still pending")


def test_groq_sends_the_recording_and_returns_the_text():
    seen = {}

    def handler(request):
        seen["auth"] = request.headers["authorization"]
        seen["body"] = request.content
        return httpx.Response(200, json={"text": " We need a shop by June. "})

    t = groq(handler)
    job = t.start(b"AUDIO", "opus", "u")
    assert wait(t, job) == Progress("done", text="We need a shop by June.")
    assert seen["auth"] == "Bearer key"
    assert b"AUDIO" in seen["body"] and b"whisper-large-v3-turbo" in seen["body"]
    assert b'name="language"' in seen["body"] and b"\r\n\r\nen\r\n" in seen["body"]  # "en-US" is sent as "en"
    with pytest.raises(UnknownJob):  # the text is handed over once
        t.poll(job, "u")


def test_groq_detects_the_language_when_none_is_set():
    seen = {}

    def handler(request):
        seen["body"] = request.content
        return httpx.Response(200, json={"text": "hi"})

    t = groq(handler, language="")
    wait(t, t.start(b"A", "mp3", "u"))
    assert b'name="language"' not in seen["body"]


@pytest.mark.parametrize(
    "status, words",
    [(429, "busy"), (401, "not set up"), (500, "could not be transcribed")],
)
def test_groq_failures_become_plain_messages(status, words):
    t = groq(lambda request: httpx.Response(status, text="nope"))
    p = wait(t, t.start(b"A", "mp3", "u"))
    assert p.status == "failed" and words in p.detail


def test_groq_silence_and_network_errors_fail_politely():
    t = groq(lambda request: httpx.Response(200, json={"text": "  "}))
    assert "No speech" in wait(t, t.start(b"A", "mp3", "u")).detail

    def down(request):
        raise httpx.ConnectError("down")

    t = groq(down)
    assert "could not be reached" in wait(t, t.start(b"A", "mp3", "u")).detail


def test_groq_job_of_another_user_is_unknown_and_amr_is_not_accepted():
    t = groq(lambda request: httpx.Response(200, json={"text": "x"}))
    job = t.start(b"A", "mp3", "u")
    with pytest.raises(UnknownJob):
        t.poll(job, "someone-else")
    assert "amr" not in t.extensions
