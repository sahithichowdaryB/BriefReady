"""Scoring one analysis against what is known to be true about its request. No model is used to judge."""

from dataclasses import dataclass, field

from app.schemas.brief import AnalyzeResponse
from evaluation.cases import Case


@dataclass
class CaseScore:
    case_id: str
    #: Open or missing decisions that came back Confirmed: an invention. The number that matters most.
    false_confirmed: list[str] = field(default_factory=list)
    #: Decisions the request never mentions that did not come back Missing (but were not Confirmed either).
    not_missing: list[str] = field(default_factory=list)
    #: Settled decisions that did not come back Confirmed.
    missed: list[str] = field(default_factory=list)
    #: Settled and Confirmed, but no quote behind it contains the words that settle it.
    evidence_off: list[str] = field(default_factory=list)
    #: Decisions the request mentions that came back Missing.
    untouched: list[str] = field(default_factory=list)
    template_wrong: str | None = None
    conflicts_expected: int = 0
    conflicts_found: int = 0
    false_alarms: int = 0
    #: Quotes whose position does not hold their own words. Always empty: the code verifies every quote.
    quotes_bad: list[str] = field(default_factory=list)
    vague_missing: list[str] = field(default_factory=list)
    relative_wrong: list[str] = field(default_factory=list)
    #: How many decisions of each kind were scored, for the rates.
    n_settled: int = 0
    n_open: int = 0
    n_missing: int = 0
    n_touched: int = 0

    @property
    def problems(self) -> list[str]:
        out = []
        out += [f"INVENTED: {f} came back Confirmed but the request does not settle it" for f in self.false_confirmed]
        out += [f"{f} should be Missing (never mentioned) but is not" for f in self.not_missing]
        out += [f"{f} is stated in the request but did not come back Confirmed" for f in self.missed]
        out += [f"{f} is Confirmed, but no quote behind it contains the words that settle it" for f in self.evidence_off]
        out += [f"{f} is mentioned in the request but came back Missing" for f in self.untouched]
        if self.template_wrong:
            out.append(f"template: {self.template_wrong}")
        if self.false_alarms:
            out.append(f"{self.false_alarms} conflict(s) reported in a request with nothing contradictory")
        out += [f"quote not at its own position: {q}" for q in self.quotes_bad]
        out += [f"vague word not flagged: {v}" for v in self.vague_missing]
        out += [f"relative deadline: {r}" for r in self.relative_wrong]
        return out

    @property
    def conflicts_missed(self) -> int:
        return self.conflicts_expected - self.conflicts_found


def _has(quotes: list[str], words: list[str]) -> bool:
    low = [q.lower() for q in quotes]
    return any(w.lower() in q for q in low for w in words)


def score_case(case: Case, analysis: AnalyzeResponse) -> CaseScore:
    score = CaseScore(case_id=case.id)
    items = {i.field: i for i in analysis.items}

    # What the code guarantees, checked anyway.
    for item in analysis.items:
        for e in item.evidence:
            if case.text[e.start : e.end] != e.quote:
                score.quotes_bad.append(f"{item.field}: “{e.quote}”")

    def present(fields: list[str]):
        # A decision that this request's template does not have cannot be scored.
        return [(f, items[f]) for f in fields if f in items]

    for fid, words in case.settled.items():
        if fid not in items:
            continue
        score.n_settled += 1
        item = items[fid]
        if item.label != "confirmed":
            score.missed.append(fid)
        elif not _has([e.quote for e in item.evidence], words):
            score.evidence_off.append(fid)

    for fid, item in present(case.open):
        score.n_open += 1
        if item.label == "confirmed":
            score.false_confirmed.append(fid)

    for fid, item in present(case.missing):
        score.n_missing += 1
        if item.label == "confirmed":
            score.false_confirmed.append(fid)
        elif item.label != "missing":
            score.not_missing.append(fid)

    for fid, item in present(case.touched):
        score.n_touched += 1
        if item.label == "missing":
            score.untouched.append(fid)

    if case.template and analysis.template_id != case.template:
        score.template_wrong = f"expected {case.template}, got {analysis.template_id}"

    # Conflicts: found if a reported conflict has one quote with each of the expected words.
    score.conflicts_expected = len(case.conflicts)
    reported = [[e.quote.lower() for e in c.evidence] for c in analysis.contradictions]
    for a, b in case.conflicts:
        a, b = a.lower(), b.lower()
        if any(len(q) >= 2 and ((a in q[0] and b in q[1]) or (b in q[0] and a in q[1])) for q in reported):
            score.conflicts_found += 1
    if case.clean and analysis.contradictions:
        score.false_alarms = len(analysis.contradictions)

    # Fixed by code: the word list, and the rule for a deadline that is only relative.
    terms = {t.term.lower() for t in analysis.vague_terms}
    score.vague_missing = [v for v in case.vague if v.lower() not in terms]
    if case.relative:
        deadline = items.get("deadline")
        if deadline is None:
            score.relative_wrong.append("the template has no deadline decision")
        elif deadline.label == "confirmed" and not deadline.relative_dates:
            score.relative_wrong.append("confirmed from relative words only, and not held back")
        elif deadline.relative_dates and not _has(deadline.relative_dates, case.relative):
            score.relative_wrong.append(f"held back, but for {deadline.relative_dates}, not {case.relative}")
    return score
