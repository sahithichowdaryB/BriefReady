import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.pipeline import run
from app.pipeline.dates import has_calendar_date, hold_relative_deadline
from app.pipeline.spans import find_span
from app.pipeline.validate import VerifiedField
from app.pipeline.vague import find_vague_terms, relative_dates
from app.schemas.llm import ExtractedRequirement, Extraction, Identification


def words(text: str) -> list[str]:
    return relative_dates(text)


# --- which words count as a relative day ----------------------------------------------------------


@pytest.mark.parametrize(
    ("text", "found"),
    [
        ("It has to be live the day after tomorrow.", ["day after tomorrow"]),
        ("I need it tomorrow.", ["tomorrow"]),
        ("Can you do it in 3 days?", ["in 3 days"]),
        ("Ready within two weeks please.", ["within two weeks"]),
        ("We'd like it in a few days.", ["in a few days"]),
        ("We need it this week.", ["this week"]),
        ("Maybe next week, or next month.", ["next week", "next month"]),
        ("Before next year if possible.", ["next year"]),
        ("Done by the end of the month.", ["end of the month"]),
        ("Live by Friday.", ["by Friday"]),
        ("Not before next Monday.", ["before next Monday"]),
        ("Until this Thursday.", ["Until this Thursday"]),
        ("It is for this weekend.", ["this weekend"]),
    ],
)
def test_relative_days_are_found_in_the_clients_own_words(text, found):
    assert words(text) == found


@pytest.mark.parametrize(
    "text",
    [
        "Thanks for chatting on Monday.",  # a day mentioned, not a deadline from the moment of writing
        "We met last Friday.",
        "Live by 14 March.",
        "It is a bakery.",
    ],
)
def test_ordinary_text_has_no_relative_day(text):
    assert words(text) == []


def test_a_day_after_tomorrow_is_one_phrase_not_two():
    assert words("the day after tomorrow") == ["day after tomorrow"]


def test_the_flag_asks_which_date_it_is():
    [term] = find_vague_terms("It has to be live the day after tomorrow.")
    assert term.category == "date"
    assert term.question == "You wrote “day after tomorrow”. Which date is that?"
    assert term.spans[0].quote == "day after tomorrow"


def test_each_kind_is_its_own_flag_with_every_place():
    terms = {t.term: [s.quote for s in t.spans] for t in find_vague_terms("By Friday, or at the latest next week. Friday is better: by Friday.")}
    assert terms["a day of the week"] == ["By Friday", "by Friday"]
    assert terms["next week, month or year"] == ["next week"]


# --- what counts as a calendar date -------------------------------------------------------------


@pytest.mark.parametrize(
    "text",
    ["14 March", "14th of March", "March 14", "14/03", "14.03.2026", "2026-03-14", "end of February", "in 2027", "Dec 5"],
)
def test_calendar_dates(text):
    assert has_calendar_date(text)


@pytest.mark.parametrize("text", ["the day after tomorrow", "by Friday", "we may need it", "next week", "tomorrow at 9"])
def test_relative_words_and_the_verb_may_are_not_calendar_dates(text):
    assert not has_calendar_date(text)


# --- holding a relative deadline as unclear -----------------------------------------------------

TEXT = "We need the site live the day after tomorrow, because we open on Thursday."


def verified(label="confirmed", quote="live the day after tomorrow", text=TEXT):
    span = find_span(quote, text, 85)
    return {"deadline": VerifiedField(field="deadline", label=label, summaries=["Live soon."], evidence=[span])}


def test_a_deadline_that_is_only_relative_is_held_as_unclear_with_a_question():
    v = verified()
    held = hold_relative_deadline(v)
    assert v["deadline"].label == "unclear"
    assert "relative to when they wrote" in v["deadline"].ambiguities[0]
    assert held["deadline"].question == "You wrote “day after tomorrow”. Which date is that?"
    assert held["deadline"].words == ["day after tomorrow"]


def test_every_relative_phrase_in_the_deadline_is_passed_on_once():
    text = "Live tomorrow, or by Friday at the latest. Tomorrow is better."
    v = verified(quote="Live tomorrow, or by Friday at the latest", text=text)
    assert hold_relative_deadline(v)["deadline"].words == ["tomorrow", "by Friday"]


def test_a_deadline_with_a_real_date_stays_confirmed():
    text = "It must be live before Mother's Day on 15 March, not just tomorrow."
    v = verified(quote="live before Mother's Day on 15 March, not just tomorrow", text=text)
    assert hold_relative_deadline(v) == {}
    assert v["deadline"].label == "confirmed"


def test_a_deadline_with_no_relative_words_is_left_alone():
    text = "We would like it finished by the end of March."
    v = verified(quote="finished by the end of March", text=text)
    assert hold_relative_deadline(v) == {}
    assert v["deadline"].label == "confirmed"


def test_only_the_deadline_is_affected_and_an_unclear_one_stays_as_it_is():
    v = verified(label="unclear")
    assert hold_relative_deadline(v) == {}
    other = {"budget": VerifiedField(field="budget", label="confirmed", evidence=[find_span("live the day after tomorrow", TEXT, 85)])}
    assert hold_relative_deadline(other) == {}
    assert hold_relative_deadline({}) == {}


# --- through the whole analysis -------------------------------------------------------------------


def test_an_analysis_holds_a_relative_deadline_and_asks_which_date(monkeypatch):
    async def fake_identify(text, templates):
        return Identification(template_id="general", project_type="pop-up site", objective="A one-page site.", client_name=None)

    async def fake_extract(text, template):
        return Extraction(
            requirements=[
                ExtractedRequirement(field="deadline", label="confirmed", summary="Live the day after tomorrow.", quote="live the day after tomorrow")
            ]
        )

    async def fake_words(text, template, unclear):
        return {}

    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)
    monkeypatch.setattr(run, "word_questions", fake_words)
    from app.pipeline import contradictions as C

    async def none(system, user, schema):
        from app.schemas.llm import ModelConflicts

        return ModelConflicts(conflicts=[])

    monkeypatch.setattr(C, "parse", none)

    res = TestClient(app).post("/api/analyze", json={"text": TEXT})
    assert res.status_code == 200, res.text
    body = res.json()
    item = next(i for i in body["items"] if i["field"] == "deadline")
    assert item["label"] == "unclear"
    assert item["relative_dates"] == ["day after tomorrow"]
    assert item["question"] == "You wrote “day after tomorrow”. Which date is that?"
    assert "not a calendar date" in item["ambiguity"]
    assert body["completeness"]["settled"] == 0
    assert {t["category"] for t in body["vague_terms"]} >= {"date"}
