import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.pipeline import scope
from app.schemas.llm import ScopeFinding, ScopeFindings

client = TestClient(app)

MESSAGE = "Thanks for the draft. Can you also add an online shop with card payments? And please move the launch to 1 July."
AGREED = [
    {"field": "core_features", "summary": "Home, About and Contact pages"},
    {"field": "deadline", "summary": "Live by 14 June"},
]


def fake_model(monkeypatch, findings):
    async def parse(system, user, schema):
        assert "Home, About and Contact pages" in user and MESSAGE in user
        return ScopeFindings(findings=findings)

    monkeypatch.setattr(scope, "parse", parse)


def post(**over):
    body = {"text": MESSAGE, "template_id": "marketing_website", "agreed": AGREED, **over}
    return client.post("/api/scope", json=body)


def test_flags_what_the_message_asks_beyond_the_brief(monkeypatch):
    fake_model(
        monkeypatch,
        [
            ScopeFinding(kind="changes", summary="Move the launch", quote="move the launch to 1 July", related_field="deadline"),
            ScopeFinding(kind="outside", summary="An online shop with card payments", quote="add an online shop with card payments"),
        ],
    )
    res = post()
    assert res.status_code == 200
    flags = res.json()["flags"]
    assert [f["kind"] for f in flags] == ["outside", "changes"]  # in the order the client wrote them
    assert flags[0]["evidence"][0]["quote"] == "add an online shop with card payments"
    assert flags[1]["related_field"] == "deadline"


def test_a_quote_that_is_not_in_the_message_is_dropped(monkeypatch):
    fake_model(monkeypatch, [ScopeFinding(kind="outside", summary="A blog", quote="we also want a blog with weekly posts")])
    assert post().json()["flags"] == []


def test_a_change_that_names_nothing_agreed_becomes_outside(monkeypatch):
    fake_model(
        monkeypatch,
        [
            ScopeFinding(kind="changes", summary="Shop", quote="add an online shop", related_field="budget"),
            ScopeFinding(kind="changes", summary="Shop again", quote="add an online shop with card payments", related_field=None),
        ],
    )
    flags = post().json()["flags"]
    assert len(flags) == 1  # the second quote overlaps the first, so it is the same request
    assert flags[0]["kind"] == "outside" and flags[0]["related_field"] is None


def test_nothing_agreed_means_no_model_call(monkeypatch):
    async def boom(*a, **k):
        raise AssertionError("the model must not be called")

    monkeypatch.setattr(scope, "parse", boom)
    assert post(agreed=[{"field": "not_a_field", "summary": "x"}]).json() == {"flags": []}


def test_unknown_template_and_empty_input_are_refused():
    assert post(template_id="nope").status_code == 404
    assert post(agreed=[]).status_code == 422
    assert post(text="").status_code == 422
