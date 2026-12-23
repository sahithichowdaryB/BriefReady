import httpx
import pytest
from fastapi.testclient import TestClient

from app import auth
from app.config import Settings
from app.main import app
from app.pipeline import run
from app.templates import store
from app.schemas.llm import Extraction, Identification

client = TestClient(app)
BODY = {"text": "We need a website."}


@pytest.fixture(autouse=True)
def real_login_check(monkeypatch):
    """Switch the login check back on, with Supabase configured and the network call stubbed."""
    app.dependency_overrides.pop(auth.require_login, None)
    monkeypatch.setattr(
        auth, "get_settings", lambda: Settings(supabase_url="https://p.supabase.co", supabase_publishable_key="k")
    )

    async def no_table(token):
        return None  # templates table not created: the built-in templates are used

    monkeypatch.setattr(store, "fetch_rows", no_table)

    async def fake_identify(text, templates):
        return Identification(template_id="general", project_type="website", objective="x")

    async def fake_extract(text, template):
        return Extraction(requirements=[])

    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)


def accept_only(good_token):
    async def fake(token):
        return "user-1" if token == good_token else None

    return fake


def test_no_token_is_refused():
    res = client.post("/api/analyze", json=BODY)
    assert res.status_code == 401
    assert "log in" in res.json()["detail"].lower()


@pytest.mark.parametrize("header", ["abc", "Basic abc", "Bearer", "Bearer   "])
def test_malformed_authorization_is_refused(header):
    assert client.post("/api/analyze", json=BODY, headers={"Authorization": header}).status_code == 401


def test_a_rejected_token_is_refused(monkeypatch):
    monkeypatch.setattr(auth, "user_id_for_token", accept_only("good"))
    res = client.post("/api/analyze", json=BODY, headers={"Authorization": "Bearer stale"})
    assert res.status_code == 401
    assert "expired" in res.json()["detail"].lower()


def test_a_valid_token_reaches_the_analysis(monkeypatch):
    monkeypatch.setattr(auth, "user_id_for_token", accept_only("good"))
    res = client.post("/api/analyze", json=BODY, headers={"Authorization": "bearer good"})
    assert res.status_code == 200
    assert res.json()["template_id"] == "general"


def test_supabase_being_unreachable_is_not_reported_as_a_bad_login(monkeypatch):
    async def down(token):
        raise httpx.ConnectError("no route")

    monkeypatch.setattr(auth, "user_id_for_token", down)
    res = client.post("/api/analyze", json=BODY, headers={"Authorization": "Bearer good"})
    assert res.status_code == 503


def test_login_is_off_when_supabase_is_not_configured(monkeypatch):
    monkeypatch.setattr(auth, "get_settings", lambda: Settings(supabase_url="", supabase_publishable_key=""))
    assert client.post("/api/analyze", json=BODY).status_code == 200


def test_health_and_templates_stay_public():
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/templates").status_code == 200
