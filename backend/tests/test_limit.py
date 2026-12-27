from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from app import auth
from app.config import Settings
from app.api import routes
from app.main import app
from app.pipeline import run
from app.ratelimit import DailyLimiter, limiter
from app.schemas.llm import Extraction, Identification
from app.templates import store

client = TestClient(app)
BODY = {"text": "We need a website."}


def at(day, hour=12):
    return datetime(2026, 12, day, hour, 0, tzinfo=UTC)


# --- the limiter itself ---------------------------------------------------------------------------


def test_allows_up_to_the_limit_then_refuses():
    lim = DailyLimiter()
    results = [lim.claim("u1", 3, at(20)).allowed for _ in range(5)]
    assert results == [True, True, True, False, False]


def test_each_user_has_their_own_count():
    lim = DailyLimiter()
    for _ in range(2):
        lim.claim("u1", 2, at(20))
    assert lim.claim("u1", 2, at(20)).allowed is False
    assert lim.claim("u2", 2, at(20)).allowed is True


def test_the_count_resets_the_next_day():
    lim = DailyLimiter()
    lim.claim("u1", 1, at(20, 23))
    assert lim.claim("u1", 1, at(20, 23)).allowed is False
    assert lim.claim("u1", 1, at(21, 0)).allowed is True


def test_retry_after_is_the_time_to_midnight_utc():
    claim = DailyLimiter().claim("u1", 1, at(20, 22))
    assert claim.retry_after == 2 * 3600


@pytest.mark.parametrize("limit", [0, -1])
def test_zero_means_no_cap(limit):
    lim = DailyLimiter()
    assert all(lim.claim("u1", limit, at(20)).allowed for _ in range(100))


# --- through the API ------------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def login_on(monkeypatch):
    app.dependency_overrides.pop(auth.require_login, None)
    settings = Settings(supabase_url="https://p.supabase.co", supabase_publishable_key="k", daily_analysis_limit=2)
    monkeypatch.setattr(auth, "get_settings", lambda: settings)
    monkeypatch.setattr(routes, "get_settings", lambda: settings)
    limiter._day, limiter._counts = None, {}

    async def who(token):  # the token is the user id, for these tests
        return token if token.startswith("user") else None

    async def no_table(token):
        return None

    async def fake_identify(text, templates):
        return Identification(template_id="general", project_type="x", objective="y")

    async def fake_extract(text, template):
        return Extraction(requirements=[])

    monkeypatch.setattr(auth, "user_id_for_token", who)
    monkeypatch.setattr(store, "fetch_rows", no_table)
    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)


def post(user, body=BODY):
    return client.post("/api/analyze", json=body, headers={"Authorization": f"Bearer {user}"})


def test_the_third_analysis_of_the_day_is_refused_with_429():
    assert post("user-a").status_code == 200
    assert post("user-a").status_code == 200
    res = post("user-a")
    assert res.status_code == 429
    assert "all 2 analyses" in res.json()["detail"] and "midnight UTC" in res.json()["detail"]
    assert int(res.headers["Retry-After"]) > 0


def test_one_users_limit_does_not_affect_another():
    post("user-a"); post("user-a")
    assert post("user-a").status_code == 429
    assert post("user-b").status_code == 200


def test_refused_requests_do_not_use_up_an_analysis():
    assert post("user-a", {"text": "hi", "template_id": "no_such_template"}).status_code == 404
    assert post("user-a", {"text": "x" * 60_000}).status_code == 413
    assert post("user-a").status_code == 200
    assert post("user-a").status_code == 200  # both analyses were still available
    assert post("user-a").status_code == 429


def test_no_session_cap_when_login_is_off(monkeypatch):
    off = Settings(supabase_url="", supabase_publishable_key="", daily_analysis_limit=1, ip_daily_analysis_limit=0)
    monkeypatch.setattr(auth, "get_settings", lambda: off)
    monkeypatch.setattr(routes, "get_settings", lambda: off)
    assert all(client.post("/api/analyze", json=BODY).status_code == 200 for _ in range(4))


def test_new_sessions_from_one_address_share_the_address_limit(monkeypatch):
    settings = Settings(supabase_url="https://p.supabase.co", supabase_publishable_key="k", ip_daily_analysis_limit=3)
    monkeypatch.setattr(routes, "get_settings", lambda: settings)
    assert [post(f"user-{n}").status_code for n in range(4)] == [200, 200, 200, 429]
    assert "Your network" in post("user-z").json()["detail"]


def test_a_forged_forwarded_header_does_not_buy_a_new_address(monkeypatch):
    settings = Settings(supabase_url="", ip_daily_analysis_limit=2)
    monkeypatch.setattr(auth, "get_settings", lambda: settings)
    monkeypatch.setattr(routes, "get_settings", lambda: settings)
    # nginx appends the real address on the right; whatever the caller wrote stays on the left.
    statuses = [
        client.post("/api/analyze", json=BODY, headers={"X-Forwarded-For": f"10.0.0.{n}, 203.0.113.9"}).status_code
        for n in range(3)
    ]
    assert statuses == [200, 200, 429]


def test_a_refusal_counts_against_neither_limit():
    lim = DailyLimiter()
    assert all(c.allowed for c in lim.claim_all([("user:a", 1), ("ip:x", 2)], at(20)))
    assert not all(c.allowed for c in lim.claim_all([("user:a", 1), ("ip:x", 2)], at(20)))
    assert lim.claim("ip:x", 2, at(20)).allowed  # the refused call took nothing from the address
