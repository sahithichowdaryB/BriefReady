import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.transcribe import GroqTranscriber, Progress, UnknownJob, get_transcriber, new_job_id, owns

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
    [(429, "busy"), (401, "not available"), (500, "could not be transcribed")],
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
