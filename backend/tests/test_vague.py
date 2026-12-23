import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.pipeline import run
from app.pipeline.vague import LEXICON, MAX_SPANS_PER_TERM, MAX_TERMS, find_vague_terms
from app.schemas.brief import BriefItem, Evidence
from app.schemas.llm import ExtractedRequirement, Extraction, Identification


def terms(text: str) -> dict[str, list[str]]:
    """{term: [the client's words at each place]} for a text."""
    return {t.term: [s.quote for s in t.spans] for t in find_vague_terms(text)}


# --- what is flagged -----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("text", "term", "category"),
    [
        ("We need it ASAP.", "ASAP", "time"),
        ("Please finish this as soon as possible.", "ASAP", "time"),
        ("It's urgent for us.", "urgent", "time"),
        ("We want it live soon.", "soon", "time"),
        ("I want a clean design.", "clean", "look"),
        ("Something modern and sleek.", "modern", "look"),
        ("A professional looking site.", "professional-looking", "look"),
        ("It should look professional.", "professional-looking", "look"),
        ("A fresh look would help.", "fresh", "look"),
        ("Keep it simple.", "simple", "ease"),
        ("It must be user-friendly.", "user-friendly", "ease"),
        ("Easy to use for the staff.", "easy to use", "ease"),
        ("We need something cheap.", "cheap", "cost"),
        ("We're a small club so it can't be too expensive.", "not too expensive", "cost"),
        ("We have a tight budget.", "tight budget", "cost"),
        ("Pages for services, contact, etc.", "etc.", "scope"),
        ("Login, bookings and so on.", "and so on", "scope"),
        ("All the usual stuff.", "stuff", "scope"),
        ("It needs to be fast.", "fast", "quality"),
        ("High-quality photos throughout.", "high quality", "quality"),
        ("Ideally members could log in.", "ideally", "hedge"),
        ("A reminder would be nice.", "would be nice", "hedge"),
        ("Maybe we add a shop later.", "maybe", "hedge"),
    ],
)
def test_the_common_vague_words_are_flagged(text, term, category):
    [found] = [t for t in find_vague_terms(text) if t.term == term]
    assert found.category == category


def test_every_flag_is_the_clients_own_words_at_the_right_place():
    text = "Make it CLEAN and Simple, and fast. As soon as possible!"
    for t in find_vague_terms(text):
        for s in t.spans:
            assert text[s.start : s.end] == s.quote and s.score == 100.0


def test_matching_ignores_case_and_keeps_what_the_client_typed():
    assert terms("It must be ASAP and Clean.") == {"ASAP": ["ASAP"], "clean": ["Clean"]}


# --- what must NOT be flagged ------------------------------------------------------------------------


@pytest.mark.parametrize(
    "text",
    [
        "Nice to meet you, I'm Tom.",
        "I have a quick question about pricing.",
        "I look forward to hearing from you soon.",
        "Hope to see you soon, thanks!",
        "Please get back to me soon.",
        "We sell fresh bread and cakes.",
        "Please clean up the old data first.",
        "We run a cleaning company.",
        "We eat breakfast together.",
        "We are a professional physiotherapy practice.",
        "We have 400 members and a website already.",
        "",
    ],
)
def test_ordinary_text_is_not_flagged(text):
    assert terms(text) == {}


def test_soon_is_flagged_about_the_project_but_not_in_a_sign_off():
    assert terms("We need the site live soon. Hope to hear from you soon.") == {"soon": ["soon"]}


# --- grouping ------------------------------------------------------------------------------------------------


def test_the_same_word_is_one_flag_with_every_place_it_appears():
    [t] = find_vague_terms("A clean look. Really clean. Keep the footer clean too.")
    assert t.term == "clean" and len(t.spans) == 3 and t.id == "look-clean"


def test_two_ways_of_saying_it_are_one_flag():
    [t] = find_vague_terms("We need it ASAP. Or at least as soon as possible after the launch party.")
    assert t.term == "ASAP" and [s.quote for s in t.spans] == ["ASAP", "as soon as possible"]


def test_a_longer_phrase_wins_over_the_word_inside_it():
    assert terms("Finish this as soon as possible.") == {"ASAP": ["as soon as possible"]}  # not also "soon"


def test_flags_come_in_reading_order():
    assert list(terms("Simple, cheap and fast, ASAP.")) == ["simple", "cheap", "fast", "ASAP"]


def test_a_word_repeated_many_times_keeps_only_a_few_places():
    [t] = find_vague_terms(" ".join(["clean"] * 20))
    assert len(t.spans) == MAX_SPANS_PER_TERM


def test_there_is_a_limit_on_how_many_different_words_are_flagged():
    everything = " ".join(entry.term.strip(".") for entry in LEXICON if entry.key not in {"soon"})
    assert len(find_vague_terms(everything)) <= MAX_TERMS


# --- the questions ------------------------------------------------------------------------------------------------


def test_each_flag_comes_with_a_question_in_the_clients_words():
    by_term = {t.term: t for t in find_vague_terms("Simple, clean and cheap, ASAP, etc. Ideally fast.")}
    assert "What date or event" in by_term["ASAP"].question and "“ASAP”" in by_term["ASAP"].question
    assert "a site you like" in by_term["clean"].question
    assert "for whom" in by_term["simple"].question
    assert "amount or range" in by_term["cheap"].question
    assert "Which things, exactly" in by_term["etc."].question
    assert "must-have" in by_term["ideally"].question
    assert "in practice" in by_term["fast"].question


def _item(field: str, question: str | None, spans: list[Evidence]) -> BriefItem:
    return BriefItem(field=field, field_label=field, label="unclear", evidence=spans, question=question, priority="important")


def test_a_flag_stays_quiet_when_an_open_question_already_asks_about_it():
    text = "We need it ASAP, and a clean look."
    asap = Evidence(quote="ASAP", start=text.index("ASAP"), end=text.index("ASAP") + 4, score=100)
    found = {t.term: t for t in find_vague_terms(text, [_item("deadline", "Is there a date this needs to be ready for?", [asap])])}
    assert found["ASAP"].question is None and found["ASAP"].covered_by == "deadline"
    assert found["clean"].question and found["clean"].covered_by is None  # nothing else asks about it


def test_a_flag_still_asks_when_the_matching_item_has_no_question():
    text = "We need it ASAP."
    asap = Evidence(quote="ASAP", start=text.index("ASAP"), end=text.index("ASAP") + 4, score=100)
    [t] = find_vague_terms(text, [_item("deadline", None, [asap])])  # e.g. wrongly taken as a settled deadline
    assert t.question and t.covered_by is None


def test_the_same_text_always_gives_the_same_flags():
    text = "Keep it clean, simple and cheap, ASAP."
    assert find_vague_terms(text) == find_vague_terms(text)


# --- through the API -----------------------------------------------------------------------------------------------

client = TestClient(app)


def test_the_analysis_response_carries_the_vague_terms(monkeypatch):
    text = "We want a clean website, ASAP. We can go for website."

    async def fake_identify(text, templates):
        return Identification(template_id="web_application", project_type="website", objective="x")

    async def fake_extract(text, template):
        return Extraction(
            requirements=[
                ExtractedRequirement(field="deadline", label="unclear", summary="ASAP", quote="ASAP", ambiguity="no date"),
            ]
        )

    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)

    body = client.post("/api/analyze", json={"text": text}).json()
    flags = {t["term"]: t for t in body["vague_terms"]}
    assert set(flags) == {"clean", "ASAP"}
    assert text[flags["clean"]["spans"][0]["start"] : flags["clean"]["spans"][0]["end"]] == "clean"
    assert flags["ASAP"]["question"] is None and flags["ASAP"]["covered_by"] == "deadline"  # the deadline question covers it
    assert flags["clean"]["question"] and flags["clean"]["covered_by"] is None


def test_a_response_without_vague_words_has_an_empty_list(monkeypatch):
    async def fake_identify(text, templates):
        return Identification(template_id="general", project_type="x", objective="y")

    async def fake_extract(text, template):
        return Extraction(requirements=[])

    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)
    assert client.post("/api/analyze", json={"text": "We have 400 members."}).json()["vague_terms"] == []
