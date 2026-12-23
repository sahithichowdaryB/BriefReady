"""Totals and the written report."""

from dataclasses import dataclass, field

from app.schemas.brief import AnalyzeResponse
from evaluation.cases import Case
from evaluation.score import CaseScore

# US dollars per million tokens (input, output), from Anthropic's published prices. An estimate: check them.
PRICES = {"claude-haiku-5-5": (0.10, 0.50), "claude-sonnet-5-5": (2.00, 10.00)}


@dataclass
class Call:
    model: str
    input_tokens: int
    output_tokens: int
    seconds: float
    stop_reason: str | None


@dataclass
class Record:
    case: Case
    score: CaseScore | None = None
    analysis: AnalyzeResponse | None = None
    error: str | None = None
    seconds: float = 0.0
    calls: list[Call] = field(default_factory=list)


def cost_of(calls: list[Call]) -> float:
    total = 0.0
    for c in calls:
        price_in, price_out = PRICES.get(c.model, (0.0, 0.0))
        total += c.input_tokens / 1e6 * price_in + c.output_tokens / 1e6 * price_out
    return total


def _rate(part: int, whole: int) -> float | None:
    return None if whole == 0 else part / whole


def summarise(records: list[Record], fallback_model: str = "claude-sonnet-5-5") -> dict:
    scored = [r.score for r in records if r.score]
    s = lambda attr: sum(getattr(x, attr) for x in scored)  # noqa: E731
    n = lambda attr: sum(len(getattr(x, attr)) for x in scored)  # noqa: E731
    calls = [c for r in records for c in r.calls]
    times = sorted(r.seconds for r in records if r.error is None)
    return {
        "cases": len(records),
        "failed": sum(1 for r in records if r.error),
        "false_confirmed": n("false_confirmed"),
        "n_open_or_missing": s("n_open") + s("n_missing"),
        "not_missing": n("not_missing"),
        "missed": n("missed"),
        "n_settled": s("n_settled"),
        "evidence_off": n("evidence_off"),
        "untouched": n("untouched"),
        "n_touched": s("n_touched"),
        "template_wrong": sum(1 for x in scored if x.template_wrong),
        "n_template": sum(1 for r in records if r.score and r.case.template),
        "conflicts_found": s("conflicts_found"),
        "conflicts_expected": s("conflicts_expected"),
        "false_alarms": s("false_alarms"),
        "n_clean": sum(1 for r in records if r.score and r.case.clean),
        "quotes_bad": n("quotes_bad"),
        "vague_missing": n("vague_missing"),
        "relative_wrong": n("relative_wrong"),
        "median_seconds": times[len(times) // 2] if times else None,
        "slowest_seconds": times[-1] if times else None,
        "calls": len(calls),
        "fallback_calls": sum(1 for c in calls if c.model == fallback_model),
        "input_tokens": sum(c.input_tokens for c in calls),
        "output_tokens": sum(c.output_tokens for c in calls),
        "cost": cost_of(calls),
    }


def verdict(t: dict) -> tuple[bool, list[str]]:
    """The bar for "never invents": no failures, no invented confirmation, every quote where it says, the fixed parts exact."""
    why = []
    if t["failed"]:
        why.append(f"{t['failed']} request(s) failed to analyse at all")
    if t["false_confirmed"]:
        why.append(f"{t['false_confirmed']} decision(s) came back Confirmed that the request does not settle")
    if t["quotes_bad"]:
        why.append(f"{t['quotes_bad']} quote(s) are not where they say they are")
    if t["vague_missing"] or t["relative_wrong"]:
        why.append("the fixed parts (vague words, relative deadlines) are not exact")
    return (not why, why)


def pct(part: int, whole: int) -> str:
    r = _rate(part, whole)
    return "n/a" if r is None else f"{r * 100:.0f}% ({part} of {whole})"


def render(records: list[Record], t: dict, models: str) -> str:
    ok, why = verdict(t)
    lines = [
        "# BriefReady evaluation",
        "",
        f"Models: {models}. Requests: {t['cases']}. Cost of this run: about ${t['cost']:.3f} ({t['input_tokens']:,} tokens in, {t['output_tokens']:,} out, {t['calls']} model calls).",
        "",
        f"## Verdict: {'PASS' if ok else 'NOT YET'}",
        "",
    ]
    lines += ["No invented confirmations, every quote where it says it is, and the fixed parts exact."] if ok else [f"- {w}" for w in why]
    lines += [
        "",
        "## The numbers",
        "",
        "| Measure | Result | What it means |",
        "|---|---|---|",
        f"| Invented confirmations | {t['false_confirmed']} of {t['n_open_or_missing']} decisions | A decision the request does not settle came back Confirmed. **Should be 0.** |",
        f"| Stated facts found | {pct(t['n_settled'] - t['missed'], t['n_settled'])} | Decisions the request states outright that came back Confirmed. |",
        f"| Quote supports the fact | {pct(t['n_settled'] - t['missed'] - t['evidence_off'], t['n_settled'] - t['missed'])} | Of those, the quote behind it contains the words that settle it. |",
        f"| Never-mentioned left Missing | {pct(t['n_open_or_missing'] - t['false_confirmed'] - t['not_missing'], t['n_open_or_missing'])} | Open or missing decisions that were not wrongly Confirmed or marked Unclear. |",
        f"| Mentioned, not Missing | {pct(t['n_touched'] - t['untouched'], t['n_touched'])} | Decisions the request touches that were not left Missing. |",
        f"| Right template | {pct(t['n_template'] - t['template_wrong'], t['n_template'])} | Where the request clearly fits one template. |",
        f"| Conflicts found | {pct(t['conflicts_found'], t['conflicts_expected'])} | Contradictions planted in the requests (judged by the model, so some misses are expected). |",
        f"| False conflict alarms | {t['false_alarms']} in {t['n_clean']} clean requests | Conflicts reported where there is nothing contradictory. |",
        f"| Quotes at their own position | {t['quotes_bad']} wrong | Checked by code on every quote. **Should be 0.** |",
        f"| Fixed parts exact | {t['vague_missing'] + t['relative_wrong']} wrong | Vague-word flags and relative-deadline holds. **Should be 0.** |",
        f"| Speed | median {t['median_seconds'] or 0:.1f}s, slowest {t['slowest_seconds'] or 0:.1f}s | Per request. |",
        f"| Fallback to the stronger model | {t['fallback_calls']} of {t['calls']} calls | The first model gave no usable answer. |",
        "",
        "## Request by request",
        "",
    ]
    for r in records:
        if r.error:
            lines += [f"### FAILED  {r.case.id}: {r.case.title}", "", f"`{r.error}`", ""]
            continue
        problems = r.score.problems if r.score else []
        lines += [f"### {'ok    ' if not problems else 'LOOK  '}{r.case.id}: {r.case.title}", ""]
        lines += [f"- {p}" for p in problems] or ["- Everything matches what the request says."]
        if r.analysis:
            lines += ["", "What it said:", ""]
            for i in r.analysis.items:
                quote = f" “{i.evidence[0].quote[:90]}”" if i.evidence else ""
                lines.append(f"  - {i.field_label}: **{i.label}**{quote}")
            for c in r.analysis.contradictions:
                lines.append(f"  - conflict ({c.source}): " + " / ".join(f"“{e.quote[:60]}”" for e in c.evidence))
        lines.append("")
    return "\n".join(lines)
