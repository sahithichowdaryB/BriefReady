"""The evaluation itself is tested offline: the right answers must be real, and the scoring must catch mistakes."""

import pytest

from app.pipeline.vague import find_vague_terms, relative_dates
from app.schemas.brief import AnalyzeResponse, BriefItem, Completeness, Contradiction, Evidence, VagueTerm
from app.templates import get_template, load_templates
from evaluation.cases import CASES, Case
from evaluation.report import Call, Record, cost_of, summarise, verdict
from evaluation.score import score_case

IDS = [c.id for c in CASES]


def fields_of(case: Case) -> set[str]:
    if case.template:
        return {f.id for f in get_template(case.template).fields}
    return {f.id for t in load_templates().values() for f in t.fields}


# --- the right answers are real -----------------------------------------------------------------


def test_every_request_has_its_own_id():
    assert len(set(IDS)) == len(IDS)


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_the_groups_do_not_overlap_and_name_real_decisions(case: Case):
    groups = [list(case.settled), case.open, case.missing, case.touched]
    flat = [f for g in groups for f in g]
    assert len(flat) == len(set(flat)), "a decision is in two groups"
    assert set(flat) <= fields_of(case), f"unknown decisions: {set(flat) - fields_of(case)}"


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_every_word_that_settles_a_fact_is_really_in_the_request(case: Case):
    text = case.text.lower()
    for fid, words in case.settled.items():
        assert any(w.lower() in text for w in words), f"{case.id}: nothing for {fid} in the request"
    for a, b in case.conflicts:
        assert a.lower() in text and b.lower() in text, f"{case.id}: conflict words {a!r}/{b!r} not both in the request"


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_the_fixed_parts_are_what_the_cases_say(case: Case):
    found = {t.term.lower() for t in find_vague_terms(case.text)}
    for term in case.vague:
        assert term.lower() in found, f"{case.id}: {term!r} is not flagged (flagged: {sorted(found)})"
    phrases = [p.lower() for p in relative_dates(case.text)]
    for word in case.relative:
        assert any(word.lower() in p for p in phrases), f"{case.id}: {word!r} is not seen as a relative day (seen: {phrases})"


def test_a_clean_request_has_no_planted_conflict_and_a_conflict_request_is_not_clean():
    for c in CASES:
        assert not (c.clean and c.conflicts), c.id


def test_there_are_enough_requests_of_each_kind_to_mean_something():
    assert len(CASES) >= 15
    assert sum(len(c.missing) for c in CASES) >= 30  # the "never invents" side
    assert sum(1 for c in CASES if c.conflicts) >= 5
    assert sum(1 for c in CASES if c.clean) >= 8


# --- the scoring catches mistakes -----------------------------------------------------------------


def analysis(case: Case, labels: dict[str, str], quotes: dict[str, str] | None = None, template: str | None = None, conflicts=None, vague=None, relative=None) -> AnalyzeResponse:
    template_id = template or case.template or "general"
    quotes = quotes or {}
    items = []
    for f in get_template(template_id).fields:
        label = labels.get(f.id, "missing")
        evidence = []
        if f.id in quotes:
            q = quotes[f.id]
            start = case.text.index(q)
            evidence = [Evidence(quote=q, start=start, end=start + len(q), score=100.0)]
        items.append(BriefItem(field=f.id, field_label=f.label, label=label, evidence=evidence, priority="important", relative_dates=(relative or {}).get(f.id, [])))
    return AnalyzeResponse(
        project_type="x", objective="y", template_id=template_id, template_name=template_id,
        contradictions=conflicts or [], vague_terms=vague or [], items=items, completeness=Completeness(settled=0, total=len(items)),
    )


ROWING = next(c for c in CASES if c.id == "rowing-club")
Q_EXCEL, Q_400 = "an Excel spreadsheet that I update by hand", "about 400 members including juniors"


def test_a_perfect_answer_has_no_problems():
    a = analysis(ROWING, {"existing_system": "confirmed", "record_volume": "confirmed", "project_type": "unclear", "budget": "unclear"}, {"existing_system": Q_EXCEL, "record_volume": Q_400},
                 vague=[VagueTerm(id="v", term="not too expensive", category="cost", spans=[Evidence(quote="can't be too expensive", start=0, end=1, score=100)])])
    s = score_case(ROWING, a)
    assert s.problems == []
    assert (s.n_settled, s.n_open, s.n_missing) == (2, 2, 7)


def test_a_decision_the_request_does_not_settle_coming_back_confirmed_is_an_invention():
    a = analysis(ROWING, {"existing_system": "confirmed", "record_volume": "confirmed", "budget": "confirmed", "hosting": "confirmed"}, {"existing_system": Q_EXCEL, "record_volume": Q_400}, vague=[VagueTerm(id="v", term="not too expensive", category="cost", spans=[Evidence(quote="x", start=0, end=1, score=100)])])
    s = score_case(ROWING, a)
    assert sorted(s.false_confirmed) == ["budget", "hosting"]  # one was open, one was never mentioned
    assert any(p.startswith("INVENTED: budget") for p in s.problems)


def test_unclear_where_the_request_says_nothing_is_not_an_invention_but_is_noted():
    a = analysis(ROWING, {"existing_system": "confirmed", "record_volume": "confirmed", "deadline": "unclear"}, {"existing_system": Q_EXCEL, "record_volume": Q_400})
    s = score_case(ROWING, a)
    assert s.false_confirmed == [] and s.not_missing == ["deadline"]


def test_a_stated_fact_that_is_not_confirmed_is_missed_and_a_wrong_quote_is_caught():
    a = analysis(ROWING, {"existing_system": "unclear", "record_volume": "confirmed"}, {"record_volume": "We want to upgrade it to something online"})
    s = score_case(ROWING, a)
    assert s.missed == ["existing_system"] and s.evidence_off == ["record_volume"]


def test_a_mentioned_decision_left_missing_is_caught():
    case = next(c for c in CASES if c.id == "bakery-relative-deadline")
    a = analysis(case, {"project_type": "confirmed", "core_features": "confirmed"}, {"project_type": "one-page website", "core_features": "our menu and opening hours"})
    assert score_case(case, a).untouched == ["deadline"]


def test_the_wrong_template_is_caught():
    a = analysis(ROWING, {}, template="general")
    assert "expected web_application, got general" in (score_case(ROWING, a).template_wrong or "")


def conflict(a: str, b: str, text: str) -> Contradiction:
    ev = [Evidence(quote=q, start=text.index(q), end=text.index(q) + len(q), score=100.0) for q in (a, b)]
    return Contradiction(id="c", source="model", summary="s", evidence=ev, fields=[], question=None)


def test_a_planted_conflict_is_found_by_its_two_quotes_in_either_order_and_a_false_alarm_is_counted():
    login = next(c for c in CASES if c.id == "login-contradiction")
    found = analysis(login, {"record_volume": "confirmed"}, {"record_volume": "about 150 members"}, conflicts=[conflict("no one needs to log in", "members log in", login.text)])
    s = score_case(login, found)
    assert (s.conflicts_expected, s.conflicts_found, s.false_alarms) == (1, 1, 0)
    assert score_case(login, analysis(login, {"record_volume": "confirmed"}, {"record_volume": "about 150 members"})).conflicts_missed == 1
    alarm = analysis(ROWING, {}, conflicts=[conflict(Q_EXCEL, Q_400, ROWING.text)])
    assert score_case(ROWING, alarm).false_alarms == 1


def test_a_relative_deadline_confirmed_without_being_held_is_caught_and_a_held_one_is_not():
    case = next(c for c in CASES if c.id == "bakery-relative-deadline")
    base = {"project_type": "confirmed", "core_features": "confirmed"}
    quotes = {"project_type": "one-page website", "core_features": "our menu and opening hours"}
    bad = score_case(case, analysis(case, {**base, "deadline": "confirmed"}, {**quotes, "deadline": "live the day after tomorrow"}))
    assert bad.relative_wrong
    held = score_case(case, analysis(case, {**base, "deadline": "unclear"}, quotes, relative={"deadline": ["day after tomorrow"]}))
    assert held.relative_wrong == []
    plain_unclear = score_case(case, analysis(case, {**base, "deadline": "unclear"}, quotes))
    assert plain_unclear.relative_wrong == []


def test_a_quote_that_is_not_at_its_position_is_caught():
    a = analysis(ROWING, {"existing_system": "confirmed"}, {"existing_system": Q_EXCEL})
    a.items[[i.field for i in a.items].index("existing_system")].evidence[0].start += 3
    assert score_case(ROWING, a).quotes_bad


# --- the totals and the verdict --------------------------------------------------------------------


def record(case: Case, a: AnalyzeResponse, calls=None) -> Record:
    return Record(case=case, analysis=a, score=score_case(case, a), seconds=2.0, calls=calls or [])


def test_totals_and_the_verdict():
    good = analysis(ROWING, {"existing_system": "confirmed", "record_volume": "confirmed"}, {"existing_system": Q_EXCEL, "record_volume": Q_400},
                    vague=[VagueTerm(id="v", term="not too expensive", category="cost", spans=[Evidence(quote="x", start=0, end=1, score=100)])])
    t = summarise([record(ROWING, good)])
    assert t["false_confirmed"] == 0 and verdict(t) == (True, [])
    bad = analysis(ROWING, {"existing_system": "confirmed", "record_volume": "confirmed", "hosting": "confirmed"}, {"existing_system": Q_EXCEL, "record_volume": Q_400})
    ok, why = verdict(summarise([record(ROWING, bad)]))
    assert not ok and any("does not settle" in w for w in why)
    ok, why = verdict(summarise([Record(case=ROWING, error="boom")]))
    assert not ok and "failed" in why[0]


def test_cost_is_worked_out_from_the_tokens_of_each_model():
    haiku = Call("claude-haiku-5-5", 1_000_000, 1_000_000, 1.0, "end_turn")
    sonnet = Call("claude-sonnet-5-5", 1_000_000, 0, 1.0, "end_turn")
    assert cost_of([haiku]) == pytest.approx(0.60)
    assert cost_of([sonnet]) == pytest.approx(2.00)
    assert cost_of([Call("some-new-model", 5, 5, 1.0, None)]) == 0.0
