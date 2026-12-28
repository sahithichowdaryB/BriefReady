import asyncio

import anthropic
import pytest
from fastapi.testclient import TestClient

from app import auth
from app.api import routes
from app.config import Settings
from app.main import app
from app.pipeline import reconcile as rec
from app.pipeline.llm import LLMError
from app.ratelimit import limiter
from app.schemas.brief import OpenField
from app.schemas.llm import ExtractedRequirement as R
from app.schemas.llm import Extraction
from app.templates import get_template, store

REPLY = "Thanks! The budget is about 3000 euros. We have 400 members. Not sure about hosting yet, maybe your suggestion."
TEMPLATE = get_template("web_application")


def open_(field: str, label: str = "missing", **kw) -> OpenField:
    return OpenField(field=field, label=label, **kw)


def req(field, label, quote, summary="s", ambiguity=None):
    return R(field=field, label=label, summary=summary, quote=quote, ambiguity=ambiguity)


def run(model_says, open_fields, text=REPLY, template=TEMPLATE):
    async def fake_parse(system, user, schema):
        if isinstance(model_says, Exception):
            raise model_says
        fake_parse.seen = user
        return Extraction(requirements=model_says)

    rec.parse = fake_parse
    out = asyncio.run(rec.reconcile(text, template, open_fields, 90))
    return out, getattr(fake_parse, "seen", None)


@pytest.fixture(autouse=True)
def restore_parse():
    original = rec.parse
    yield
    rec.parse = original


# --- the pipeline ----------------------------------------------------------------------------------------


def test_an_answer_is_a_proposal_with_the_replys_own_words_and_position():
    [a], _ = run([req("budget", "confirmed", "about 3000 euros", "Around 3000 euros.")], [open_("budget")])
    assert (a.field, a.label, a.summary) == ("budget", "confirmed", "Around 3000 euros.")
    [e] = a.evidence
    assert REPLY[e.start : e.end] == e.quote == "about 3000 euros" and e.score == 100


def test_an_invented_quote_is_dropped_and_the_decision_stays_open():
    out, _ = run([req("budget", "confirmed", "the budget is 5000 euros")], [open_("budget")])
    assert out == []


def test_only_the_open_decisions_can_be_answered():
    out, seen = run(
        [req("record_volume", "confirmed", "400 members"), req("budget", "confirmed", "about 3000 euros")],
        [open_("budget")],  # record_volume is already settled, so it is not offered
    )
    assert [a.field for a in out] == ["budget"]
    assert "record_volume" not in seen and "budget" in seen


def test_a_field_the_template_does_not_have_is_ignored():
    out, _ = run([req("colour_scheme", "confirmed", "about 3000 euros")], [open_("colour_scheme")])
    assert out == []


def test_a_reply_can_leave_a_decision_open():
    [a], _ = run([req("hosting", "unclear", "Not sure about hosting yet", ambiguity="Wants a suggestion")], [open_("hosting", "missing")])
    assert a.label == "unclear" and a.ambiguity == "Wants a suggestion."


def test_two_quotes_for_one_decision_become_one_answer_with_both():
    [a], _ = run(
        [req("record_volume", "confirmed", "We have 400 members"), req("record_volume", "confirmed", "about 3000 euros")],
        [open_("record_volume", "unclear")],
    )
    assert len(a.evidence) == 2


def test_answers_come_back_in_template_order():
    out, _ = run(
        [req("hosting", "unclear", "Not sure about hosting yet"), req("budget", "confirmed", "about 3000 euros")],
        [open_("hosting"), open_("budget")],
    )
    order = [f.id for f in TEMPLATE.fields]
    assert [a.field for a in out] == sorted([a.field for a in out], key=order.index)


def test_the_model_is_told_what_was_asked_and_what_was_left_open():
    _, seen = run(
        [], [open_("budget", "unclear", ambiguity="No amount given", asked="You said it can't be too expensive. What range?")]
    )
    assert "You said it can't be too expensive. What range?" in seen
    assert "mentioned, but left open (No amount given)" in seen
    assert f"<reply>\n{REPLY}\n</reply>" in seen


def test_the_template_question_is_used_when_none_was_recorded():
    _, seen = run([], [open_("budget")])
    assert next(f for f in TEMPLATE.fields if f.id == "budget").question in seen and "never mentioned" in seen


def test_nothing_open_means_no_model_call():
    called = []

    async def boom(*a):
        called.append(1)

    rec.parse = boom
    assert asyncio.run(rec.reconcile(REPLY, TEMPLATE, [open_("colour_scheme")], 90)) == []
    assert called == []


LINK_REPLY = "You asked: Do you have a budget of about 3000 euros?\nYes, that is fine\n\nYou asked: Who writes the texts?\nMy sister"
OURS = ["You asked: Do you have a budget of about 3000 euros?", "You asked: Who writes the texts?"]


def run_link(model_says, open_fields):
    async def fake_parse(system, user, schema):
        return Extraction(requirements=model_says)

    rec.parse = fake_parse
    return asyncio.run(rec.reconcile(LINK_REPLY, TEMPLATE, open_fields, 90, OURS))


def test_our_own_question_never_counts_as_the_clients_words():
    says = [req("budget", "confirmed", "a budget of about 3000 euros"), req("budget", "confirmed", "budget of about 3000 euros?\nYes, that is fine")]
    assert run_link(says, [open_("budget")]) == []


def test_an_answer_under_our_question_keeps_its_place_in_the_text():
    says = [req("budget", "confirmed", "a budget of about 3000 euros"), req("budget", "confirmed", "Yes, that is fine")]
    [a] = run_link(says, [open_("budget")])  # the quote of our question falls away, the client's own stays
    [e] = a.evidence
    assert LINK_REPLY[e.start : e.end] == e.quote == "Yes, that is fine"


def test_masking_keeps_every_position():
    masked = rec.mask_lines(LINK_REPLY, OURS)
    assert len(masked) == len(LINK_REPLY) and "budget" not in masked and masked.endswith("My sister")
    assert rec.mask_lines(LINK_REPLY, []) == LINK_REPLY


# --- the endpoint -----------------------------------------------------------------------------------------

client = TestClient(app)


def body(open_fields=None, text=REPLY, template_id="web_application"):
    return {"text": text, "template_id": template_id, "open_fields": open_fields or [{"field": "budget", "label": "missing"}]}


@pytest.fixture
def model(monkeypatch):
    """A pretend model for the endpoint tests."""
    state = {"calls": 0, "says": [req("budget", "confirmed", "about 3000 euros", "Around 3000 euros.")]}

    async def fake_parse(system, user, schema):
        state["calls"] += 1
        if isinstance(state["says"], Exception):
            raise state["says"]
        return Extraction(requirements=state["says"])

    rec.parse = fake_parse
    return state


def test_the_endpoint_returns_the_proposed_answers(model):
    res = client.post("/api/reconcile", json=body())
    assert res.status_code == 200
    [a] = res.json()["answers"]
    assert a["field"] == "budget" and a["label"] == "confirmed"
    assert REPLY[a["evidence"][0]["start"] : a["evidence"][0]["end"]] == "about 3000 euros"


def test_an_unknown_template_is_404(model):
    assert client.post("/api/reconcile", json=body(template_id="nope")).status_code == 404


def test_an_overlong_reply_is_413(model):
    assert client.post("/api/reconcile", json=body(text="x" * 60_000)).status_code == 413


@pytest.mark.parametrize("bad", [{"text": ""}, {"open_fields": []}, {"open_fields": [{"field": "budget", "label": "confirmed"}]}])
def test_malformed_requests_are_rejected(model, bad):
    assert client.post("/api/reconcile", json={**body(), **bad}).status_code == 422


def test_open_fields_the_template_lacks_mean_no_model_call(model):
    res = client.post("/api/reconcile", json=body([{"field": "colour_scheme", "label": "missing"}]))
    assert res.status_code == 200 and res.json() == {"answers": []} and model["calls"] == 0


@pytest.mark.parametrize(
    ("error", "detail"),
    [
        (LLMError("none"), "The model could not read this reply. Please try again."),
        (anthropic.APIConnectionError(request=None), "Live analysis is not available right now. Please try again later."),
    ],
)
def test_a_failing_model_is_a_502_not_a_crash(model, error, detail):
    model["says"] = error
    res = client.post("/api/reconcile", json=body())
    assert res.status_code == 502 and res.json()["detail"] == detail


# --- the daily limit and login ----------------------------------------------------------------------------


@pytest.fixture
def login_on(monkeypatch):
    app.dependency_overrides.pop(auth.require_login, None)
    settings = Settings(supabase_url="https://p.supabase.co", supabase_publishable_key="k", daily_analysis_limit=2)
    monkeypatch.setattr(auth, "get_settings", lambda: settings)
    monkeypatch.setattr(routes, "get_settings", lambda: settings)
    limiter._day, limiter._counts = None, {}

    async def who(token):
        return token if token.startswith("user") else None

    async def no_table(token):
        return None

    monkeypatch.setattr(auth, "user_id_for_token", who)
    monkeypatch.setattr(store, "fetch_rows", no_table)


def post(user):
    return client.post("/api/reconcile", json=body(), headers={"Authorization": f"Bearer {user}"})


def test_a_reply_needs_a_login(model, login_on):
    assert client.post("/api/reconcile", json=body()).status_code == 401


def test_matching_a_reply_uses_one_of_the_days_analyses(model, login_on):
    assert post("user-a").status_code == 200
    assert post("user-a").status_code == 200
    third = post("user-a")
    assert third.status_code == 429 and "midnight UTC" in third.json()["detail"]
    assert post("user-b").status_code == 200


def test_refused_requests_do_not_use_one_up(model, login_on):
    assert client.post("/api/reconcile", json=body(template_id="nope"), headers={"Authorization": "Bearer user-a"}).status_code == 404
    assert client.post("/api/reconcile", json=body([{"field": "colour_scheme", "label": "missing"}]), headers={"Authorization": "Bearer user-a"}).status_code == 200
    assert post("user-a").status_code == 200 and post("user-a").status_code == 200  # both still available
