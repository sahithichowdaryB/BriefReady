"""Every way the model can fail ends in a plain sentence, never a stack trace or setup advice."""

import asyncio

import anthropic
import httpx
import pytest
from fastapi.testclient import TestClient

from app import startup
from app.api import routes
from app.config import Settings
from app.main import app
from app.pipeline import run
from app.pipeline.llm import LLMError
from app.ratelimit import limiter

client = TestClient(app, raise_server_exceptions=False)
REQUEST = httpx.Request("POST", "https://api.anthropic.com/v1/messages")


def status_error(cls, code, message):
    return cls(message, response=httpx.Response(code, request=REQUEST), body=None)


FAILURES = [
    (anthropic.CredentialsError("Config file not found"), 503, "not available"),
    (TypeError('"Could not resolve authentication method. Expected api_key"'), 503, "not available"),
    (status_error(anthropic.AuthenticationError, 401, "invalid x-api-key"), 503, "not available"),
    (status_error(anthropic.BadRequestError, 400, "Your credit balance is too low"), 502, "not available"),
    (status_error(anthropic.RateLimitError, 429, "rate limit"), 503, "busy"),
    (anthropic.APITimeoutError(request=REQUEST), 504, "too long"),
    (LLMError("no valid output"), 502, "could not analyse"),
    (RuntimeError("Traceback: secret internals"), 500, "our side"),
]


@pytest.mark.parametrize("error,status,words", FAILURES, ids=lambda v: type(v).__name__ if isinstance(v, Exception) else "")
def test_a_failed_analysis_gives_a_plain_message(monkeypatch, error, status, words):
    limiter._day, limiter._counts = None, {}

    async def fail(text, templates):
        raise error

    monkeypatch.setattr(run, "identify", fail)
    res = client.post("/api/analyze", json={"text": "We need a website."})
    assert res.status_code == status
    detail = res.json()["detail"]
    assert words in detail
    for leak in ("api_key", "x-api-key", "credit", "Traceback", "internals", "Config file"):
        assert leak not in detail


def test_a_slow_model_is_cut_off(monkeypatch):
    limiter._day, limiter._counts = None, {}
    monkeypatch.setattr(routes, "get_settings", lambda: Settings(supabase_url="", request_timeout_seconds=0.05))

    async def slow(text, templates):
        await asyncio.sleep(5)

    monkeypatch.setattr(run, "identify", slow)
    assert client.post("/api/analyze", json={"text": "We need a website."}).status_code == 504


def test_the_startup_check_names_the_files_to_run():
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/auth/v1/settings":
            return httpx.Response(200, json={"external": {"anonymous_users": False}})
        if request.url.params.get("select") == "asked":
            return httpx.Response(400, json={"code": "42703"})
        return httpx.Response(200, json=[])

    settings = Settings(supabase_url="https://p.supabase.co", supabase_publishable_key="k")
    problems = asyncio.run(startup.check_database(settings, httpx.AsyncClient(transport=httpx.MockTransport(handler))))
    assert len(problems) == 2
    assert "briefs_asked.sql" in problems[0] and "anonymous" in problems[1]
