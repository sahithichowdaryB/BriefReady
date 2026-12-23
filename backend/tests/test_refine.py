import asyncio

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.pipeline import refine as ref
from app.schemas.llm import RefinedEmail

EMAIL = "Hi,\n\n1. What is your budget?\n2. When is the deadline?\n\nThanks,\n[Name]"


def with_model(monkeypatch, says):
    async def fake_parse(system, user, schema):
        fake_parse.seen = user
        return RefinedEmail(email=says)

    monkeypatch.setattr(ref, "parse", fake_parse)
    return fake_parse


def test_a_reworded_email_is_returned(monkeypatch):
    fake = with_model(monkeypatch, "Hey!\n\n1. What's your budget?\n2. When do you need it?\n\nCheers,\n[Name]")
    out = asyncio.run(ref.refine(EMAIL, "friendlier"))
    assert out.startswith("Hey!") and "friendlier" in fake.seen


def test_a_rewrite_that_drops_a_question_is_refused(monkeypatch):
    with_model(monkeypatch, "Hi,\n\n1. What is your budget?\n\nThanks")
    with pytest.raises(ref.RefineRejected):
        asyncio.run(ref.refine(EMAIL, "shorter"))


def test_the_endpoint_answers_and_refuses(monkeypatch):
    client = TestClient(app)
    with_model(monkeypatch, "Hi\n\n1. Budget?\n2. Deadline?")
    r = client.post("/api/refine", json={"email": EMAIL, "instruction": "shorter"})
    assert r.status_code == 200 and "Budget?" in r.json()["email"]

    with_model(monkeypatch, "Hi\n\n1. Budget?")
    r = client.post("/api/refine", json={"email": EMAIL, "instruction": "shorter"})
    assert r.status_code == 502 and "dropped" in r.json()["detail"]

    r = client.post("/api/refine", json={"email": EMAIL, "instruction": "x" * 301})
    assert r.status_code == 422
