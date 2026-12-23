import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import app
from app.pipeline import run
from app.schemas.brief import Template
from app.schemas.llm import Extraction, Identification
from app.templates import load_templates, store

SETTINGS = Settings(supabase_url="https://p.supabase.co", supabase_publishable_key="k")


def field(fid, label="Label", priority="important"):
    return {"id": fid, "label": label, "description": "d", "default_priority": priority, "question": f"Q {fid}?"}


def row(slug, name="T", fields=None):
    fields = [field("a")] if fields is None else fields
    return {"slug": slug, "name": name, "description": "desc", "fields": fields}


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setattr(store, "get_settings", lambda: SETTINGS)


def load(monkeypatch, rows=None, error=None, token="tok"):
    async def fake_fetch(_token):
        if error:
            raise error
        return rows

    monkeypatch.setattr(store, "fetch_rows", fake_fetch)
    return asyncio.run(store.templates_for(token))


def test_without_a_token_or_supabase_the_built_in_files_are_used(monkeypatch):
    assert set(load(monkeypatch, token=None)) == set(load_templates())
    monkeypatch.setattr(store, "get_settings", lambda: Settings(supabase_url="", supabase_publishable_key=""))
    assert set(load(monkeypatch)) == set(load_templates())


def test_database_rows_become_templates(monkeypatch):
    got = load(monkeypatch, [row("web", "Web"), row("custom_1", "Mine", fields=[field("x"), field("y")])])
    assert got["custom_1"].name == "Mine"
    assert [f.id for f in got["custom_1"].fields] == ["x", "y"]


def test_order_is_starters_then_general_then_the_users_own(monkeypatch):
    rows = [row("custom_1", "Zed"), row("general", "General"), row("web", "Web"), row("custom_2", "Alpha")]
    assert list(load(monkeypatch, rows)) == ["web", "general", "custom_2", "custom_1"]


def test_general_always_exists_even_if_the_row_is_gone(monkeypatch):
    got = load(monkeypatch, [row("web", "Web")])
    assert "general" in got


def test_invalid_rows_are_skipped_not_fatal(monkeypatch):
    bad_duplicate_ids = row("dup", fields=[field("a"), field("a")])
    bad_empty = row("empty", fields=[])
    bad_shape = {"slug": "broken"}
    got = load(monkeypatch, [row("ok"), bad_duplicate_ids, bad_empty, bad_shape])
    assert "ok" in got and not {"dup", "empty", "broken"} & set(got)


def test_missing_table_or_no_rows_falls_back_to_the_built_ins(monkeypatch):
    assert set(load(monkeypatch, None)) == set(load_templates())
    assert set(load(monkeypatch, [])) == set(load_templates())


def test_a_database_failure_is_an_error_not_a_silent_fallback(monkeypatch):
    with pytest.raises(store.TemplatesUnavailable):
        load(monkeypatch, error=httpx.ConnectError("down"))


def test_template_limits():
    with pytest.raises(ValueError):
        Template(id="t", name="T", description="", fields=[field("a")] * 2)  # duplicate ids
    with pytest.raises(ValueError):
        Template(id="t", name="T", description="", fields=[field(f"f{i}") for i in range(31)])  # too many
    with pytest.raises(ValueError):
        Template(id="t", name="x" * 81, description="", fields=[field("a")])  # name too long


# --- through the API -------------------------------------------------------------

client = TestClient(app)


def stub_analysis(monkeypatch, seen):
    async def fake_identify(text, templates):
        seen["offered"] = [t.id for t in templates]
        return Identification(template_id="custom_1", project_type="x", objective="y")

    async def fake_extract(text, template):
        seen["template"] = template
        return Extraction(requirements=[])

    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)


def test_analysis_uses_the_users_own_template(monkeypatch):
    mine = Template(id="custom_1", name="Mine", description="d", fields=[field("only_one", "Only one")])

    async def fake_templates(token):
        return {"custom_1": mine, "general": load_templates()["general"]}

    seen = {}
    stub_analysis(monkeypatch, seen)
    from app.api import routes

    monkeypatch.setattr(routes, "templates_for", fake_templates)
    body = client.post("/api/analyze", json={"text": "hello"}).json()

    assert seen["offered"] == ["custom_1", "general"]  # the model can choose among the user's templates
    assert body["template_id"] == "custom_1" and body["template_name"] == "Mine"
    assert [i["field"] for i in body["items"]] == ["only_one"]
    assert body["completeness"] == {"settled": 0, "total": 1}


def test_unknown_template_is_judged_against_the_users_set(monkeypatch):
    async def fake_templates(token):
        return {"general": load_templates()["general"]}

    from app.api import routes

    monkeypatch.setattr(routes, "templates_for", fake_templates)
    # web_application exists as a built-in file but is not in this user's set
    assert client.post("/api/analyze", json={"text": "hi", "template_id": "web_application"}).status_code == 404


def test_an_unreadable_template_set_gives_503(monkeypatch):
    async def broken(token):
        raise store.TemplatesUnavailable("down")

    from app.api import routes

    monkeypatch.setattr(routes, "templates_for", broken)
    res = client.post("/api/analyze", json={"text": "hi"})
    assert res.status_code == 503 and "templates" in res.json()["detail"].lower()
