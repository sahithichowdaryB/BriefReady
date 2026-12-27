import asyncio

import anthropic
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.pipeline import contradictions as c
from app.pipeline import run
from app.pipeline.llm import LLMError
from app.pipeline.spans import find_span
from app.pipeline.validate import VerifiedField
from app.schemas.brief import Evidence
from app.schemas.llm import Extraction, Identification, ModelConflict, ModelConflicts

TEXT = (
    "We need the site live by Friday 14 March. "
    "We haven't decided what the content will be yet. "
    "Members shouldn't need to log in. "
    "Later, members will log in to update their own details."
)


def span(quote: str, text: str = TEXT) -> Evidence:
    start = text.index(quote)
    return Evidence(quote=quote, start=start, end=start + len(quote), score=100)


def field(name: str, label: str, quote: str) -> VerifiedField:
    return VerifiedField(field=name, label=label, summaries=["s"], evidence=[span(quote)])


def conflict(a: str, b: str, why: str = "They cannot both hold.", question: str | None = "Which one?") -> ModelConflict:
    return ModelConflict(quote_a=a, quote_b=b, explanation=why, question=question)


def verify(proposed, verified=None, already=None):
    return c.verified_conflicts(proposed, TEXT, 90, verified or {}, already or [])


# --- rules ----------------------------------------------------------------------------------------------


def test_a_deadline_next_to_undecided_content_is_a_conflict():
    verified = {
        "deadline": field("deadline", "confirmed", "live by Friday 14 March"),
        "content_supplier": field("content_supplier", "unclear", "We haven't decided what the content will be yet"),
    }
    [found] = c.rule_conflicts(verified)
    assert found.source == "rule"
    assert [e.quote for e in found.evidence] == ["live by Friday 14 March", "We haven't decided what the content will be yet"]
    assert found.fields == ["deadline", "content_supplier"]
    assert "Friday 14 March" in found.question and "haven't decided" in found.question


@pytest.mark.parametrize(
    "verified",
    [
        {"deadline": field("deadline", "confirmed", "live by Friday 14 March")},  # content never mentioned
        {  # content is settled
            "deadline": field("deadline", "confirmed", "live by Friday 14 March"),
            "content_supplier": field("content_supplier", "confirmed", "We haven't decided what the content will be yet"),
        },
        {"content_supplier": field("content_supplier", "unclear", "We haven't decided what the content will be yet")},  # no deadline
        {},
    ],
)
def test_the_rule_stays_quiet_otherwise(verified):
    assert c.rule_conflicts(verified) == []


def test_the_rule_needs_two_separate_statements():
    same = field("deadline", "confirmed", "live by Friday 14 March")
    assert c.rule_conflicts({"deadline": same, "content_supplier": VerifiedField("content_supplier", "unclear", evidence=same.evidence)}) == []


# --- the model's proposals, checked ---------------------------------------------------------------------


def test_a_conflict_with_two_real_quotes_is_kept_with_their_positions():
    [found] = verify([conflict("Members shouldn't need to log in", "members will log in to update their own details")])
    assert found.source == "model"
    assert [TEXT[e.start : e.end] for e in found.evidence] == ["Members shouldn't need to log in", "members will log in to update their own details"]
    assert found.question == "Which one?" and found.summary == "They cannot both hold."
    assert found.id == f"model-{found.evidence[0].start}-{found.evidence[1].start}"


def test_the_statements_are_ordered_as_they_appear_whatever_order_the_model_gave():
    [found] = verify([conflict("members will log in to update their own details", "Members shouldn't need to log in")])
    assert found.evidence[0].start < found.evidence[1].start


def test_an_invented_quote_drops_the_whole_conflict():
    assert verify([conflict("Members shouldn't need to log in", "the budget is 5000 euros")]) == []
    assert verify([conflict("we never said this either", "the budget is 5000 euros")]) == []


def test_a_quote_the_model_slightly_misremembers_still_counts_if_it_is_close():
    [found] = verify([conflict("members shouldnt need to log in", "Members will log in to update their own details")])
    first = found.evidence[0]
    assert first.quote == TEXT[first.start : first.end]  # the client's own words at that place, not the model's
    assert "shouldn't need to log in" in first.quote and first.score < 100


def test_one_statement_cannot_conflict_with_itself():
    assert verify([conflict("live by Friday 14 March", "live by Friday 14 March")]) == []
    assert verify([conflict("We need the site live by Friday", "live by Friday 14 March")]) == []  # overlapping


@pytest.mark.parametrize("why", ["", "   ", "x" * 301])
def test_a_missing_or_runaway_explanation_drops_the_conflict(why):
    assert verify([conflict("Members shouldn't need to log in", "members will log in to update their own details", why=why)]) == []


def test_a_missing_question_is_made_from_the_two_quotes():
    [found] = verify([conflict("Members shouldn't need to log in", "members will log in to update their own details", question=None)])
    assert "Members shouldn't need to log in" in found.question and "will log in" in found.question


def test_a_pair_already_found_by_a_rule_is_not_reported_twice():
    verified = {
        "deadline": field("deadline", "confirmed", "live by Friday 14 March"),
        "content_supplier": field("content_supplier", "unclear", "We haven't decided what the content will be yet"),
    }
    already = c.rule_conflicts(verified)
    assert verify([conflict("We need the site live by Friday", "We haven't decided what the content will be yet")], verified, already) == []


def test_the_same_pair_proposed_twice_is_kept_once():
    pair = conflict("Members shouldn't need to log in", "members will log in to update their own details")
    assert len(verify([pair, pair])) == 1


def test_conflicts_name_the_template_fields_they_touch():
    verified = {"user_roles": field("user_roles", "confirmed", "Members shouldn't need to log in")}
    [found] = verify([conflict("Members shouldn't need to log in", "members will log in to update their own details")], verified)
    assert found.fields == ["user_roles"]


# --- the whole step -------------------------------------------------------------------------------------


def detect(model_says, verified=None):
    async def fake_parse(system, user, schema):
        if isinstance(model_says, Exception):
            raise model_says
        return ModelConflicts(conflicts=model_says)

    c.parse = fake_parse
    return asyncio.run(c.detect_contradictions(TEXT, verified or {}, 90))


@pytest.fixture(autouse=True)
def restore_parse():
    original = c.parse
    yield
    c.parse = original


def test_rules_and_model_results_come_back_together_in_reading_order():
    verified = {
        "deadline": field("deadline", "confirmed", "live by Friday 14 March"),
        "content_supplier": field("content_supplier", "unclear", "We haven't decided what the content will be yet"),
    }
    found = detect([conflict("Members shouldn't need to log in", "members will log in to update their own details")], verified)
    assert [f.source for f in found] == ["rule", "model"]
    assert found[0].evidence[0].start < found[1].evidence[0].start


@pytest.mark.parametrize("error", [LLMError("no output"), anthropic.APIConnectionError(request=None)])
def test_a_failing_model_never_breaks_the_analysis(error):
    assert detect(error) == []


def test_a_request_without_conflicts_gives_none():
    assert detect([]) == []


def test_no_more_than_five_are_reported():
    text_pairs = [(f"alpha {i}", f"omega {i}") for i in range(8)]
    long_text = " ".join(f"alpha {i} and omega {i}." for i in range(8))

    async def fake_parse(system, user, schema):
        return ModelConflicts(conflicts=[conflict(a, b) for a, b in text_pairs])

    c.parse = fake_parse
    assert len(asyncio.run(c.detect_contradictions(long_text, {}, 90))) == c.MAX_CONFLICTS


def test_the_model_is_given_only_the_clients_text():
    seen = {}

    async def fake_parse(system, user, schema):
        seen["user"] = user
        return ModelConflicts(conflicts=[])

    c.parse = fake_parse
    asyncio.run(c.detect_contradictions(TEXT, {"deadline": field("deadline", "confirmed", "live by Friday 14 March")}, 90))
    assert seen["user"] == f"<request>\n{TEXT}\n</request>"


# --- through the API --------------------------------------------------------------------------------------

client = TestClient(app)


def test_the_analysis_response_carries_the_contradictions(monkeypatch):
    async def fake_identify(text, templates):
        return Identification(template_id="general", project_type="site", objective="x")

    async def fake_extract(text, template):
        return Extraction(requirements=[])

    async def fake_detect(text, verified, threshold):
        a, b = span("Members shouldn't need to log in"), span("members will log in to update their own details")
        return [c._make("model", a, b, "They cannot both hold.", "Which one?", [])]

    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)
    monkeypatch.setattr(run, "detect_contradictions", fake_detect)

    body = client.post("/api/analyze", json={"text": TEXT}).json()
    [found] = body["contradictions"]
    assert found["summary"] == "They cannot both hold." and found["question"] == "Which one?"
    assert [e["quote"] for e in found["evidence"]] == ["Members shouldn't need to log in", "members will log in to update their own details"]
    assert TEXT[found["evidence"][0]["start"] : found["evidence"][0]["end"]] == found["evidence"][0]["quote"]


def test_a_response_without_conflicts_has_an_empty_list(monkeypatch):
    async def fake_identify(text, templates):
        return Identification(template_id="general", project_type="x", objective="y")

    async def fake_extract(text, template):
        return Extraction(requirements=[])

    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)
    assert client.post("/api/analyze", json={"text": "hello"}).json()["contradictions"] == []


def test_a_deadline_on_undecided_content_is_a_risk_not_a_conflict():
    text = "Live by Friday. We have not decided the content."
    verified = {
        "deadline": VerifiedField("deadline", "confirmed", evidence=[find_span("Live by Friday", text, 90)]),
        "content_supplier": VerifiedField("content_supplier", "unclear", evidence=[find_span("not decided the content", text, 90)]),
    }
    assert c.rule_conflicts(verified)[0].kind == "risk"


def test_one_problem_said_three_ways_in_a_sentence_is_reported_once():
    text = "Keep it simple: nobody needs to log in, it is just information. Members will log in to book."
    proposed = [
        ModelConflict(quote_a=a, quote_b="Members will log in to book", explanation="They disagree.")
        for a in ("Keep it simple", "nobody needs to log in", "it is just information")
    ]
    assert len(c.verified_conflicts(proposed, text, 90, {}, [])) == 1


def test_a_risk_needs_the_client_to_say_something_is_undecided():
    text = "Monthly updates after launch. Done when it is live. We haven't chosen the photos. Live by May."
    risk = lambda a, b: ModelConflict(kind="risk", quote_a=a, quote_b=b, explanation="One rests on the other.")
    proposed = [risk("Monthly updates after launch", "Done when it is live"), risk("We haven't chosen the photos", "Live by May")]
    assert [k.kind for k in c.verified_conflicts(proposed, text, 90, {}, [])] == ["risk"]


def test_content_that_will_not_be_ready_in_time_can_be_a_risk():
    text = "We need it live by 5 March. We will not have the photos until April."
    proposed = [ModelConflict(kind="risk", quote_a="live by 5 March", quote_b="We will not have the photos until April", explanation="Late content.")]
    assert len(c.verified_conflicts(proposed, text, 90, {}, [])) == 1


def test_the_rule_quotes_the_words_that_leave_the_content_open():
    text = "Live by Friday. I have a logo. I haven't written the text yet."
    content = VerifiedField("content_supplier", "unclear", evidence=[find_span("I have a logo", text, 90), find_span("I haven't written the text yet", text, 90)])
    verified = {"deadline": VerifiedField("deadline", "confirmed", evidence=[find_span("Live by Friday", text, 90)]), "content_supplier": content}
    assert c.rule_conflicts(verified)[0].evidence[1].quote == "I haven't written the text yet"


def test_the_rule_is_quiet_when_nothing_the_client_said_about_content_is_open():
    text = "Live by Friday. I'll write the text myself."
    verified = {
        "deadline": VerifiedField("deadline", "confirmed", evidence=[find_span("Live by Friday", text, 90)]),
        "content_supplier": VerifiedField("content_supplier", "unclear", evidence=[find_span("I'll write the text myself", text, 90)]),
    }
    assert c.rule_conflicts(verified) == []
