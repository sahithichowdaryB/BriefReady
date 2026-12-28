"""Step 5c · Contradiction detection.

A contradiction is two things the client wrote that cannot both stand, shown with both quotes.
It is found two ways:

  * rules, for common cases that need no judgement (a deadline next to content that is still
    undecided), working from what extraction already verified;
  * the model, for everything else, which only reads the client's text and quotes what it finds.

Whatever the source, both statements must pass the same word-for-word check as every other
quote (see spans.py). A conflict that cannot be traced to two places in the client's own words
is dropped, so a conflict can never be an invention. This step never fails the analysis.
"""

import logging
import re

import anthropic

from app.pipeline.llm import LLMError, parse
from app.pipeline.spans import find_span
from app.pipeline.validate import VerifiedField
from app.schemas.brief import Contradiction, Evidence
from app.schemas.llm import ModelConflict, ModelConflicts

log = logging.getLogger(__name__)

MAX_CONFLICTS = 5
MAX_SENTENCE_CHARS = 300

SYSTEM = """You review a client's request to a freelance web developer for two kinds of problem.

kind "conflict": two statements that contradict each other, so they cannot both be true or both be planned. Examples:
- "no one needs to log in" and "members will log in to update their details"
- "just a simple one-page site" and "we also want an online shop with payments"
- two different dates, amounts or numbers given for the same thing

kind "risk": both statements can be true, but one depends on something the client says is not decided or not ready. One of the two quotes must be the words that say so. Work planned for after launch, or two things that simply both need doing, is not a risk. The dependency must be real: a launch date cannot be met without the content or the features, but it does not depend on the budget being agreed. Example:
- "it must be live by Friday" and "we haven't decided what the content is yet"

Rules:
- Quote each of the two statements exactly, copied character for character from the request. Use short quotes: only the words concerned.
- Report only clear problems between two different statements. Missing information, vague wording and open questions are NOT reported on their own: they are handled elsewhere.
- Report each problem once. If several phrases say the same thing, quote the one that says it most directly.
- Judge only from the client's own words. Do not decide whether a budget or deadline is realistic, and do not use outside knowledge.
- Say why in one neutral sentence. Do not blame the client or give advice.
- Add a short, polite question to the client that would settle it, addressed to them as "you".
- If there is nothing clear, return an empty list. Most requests have none. Report at most five."""


def _overlap(a: Evidence, b: Evidence) -> bool:
    return a.start < b.end and b.start < a.end


def _same_sentence(text: str, a: Evidence, b: Evidence) -> bool:
    first, second = sorted((a, b), key=lambda e: e.start)
    return not any(mark in text[first.end : second.start] for mark in ".!?\n")


def _repeats(text: str, a: Evidence, b: Evidence, known: Contradiction) -> bool:
    """Whether (a, b) is a known problem said again: one statement is the same, and the other is the same
    one too, or another phrase of the same sentence ("keep it simple: nobody needs to log in")."""
    x, y = known.evidence[0], known.evidence[1]
    for shared, other in ((a, b), (b, a)):
        for same, counterpart in ((x, y), (y, x)):
            if _overlap(shared, same) and (_overlap(other, counterpart) or _same_sentence(text, other, counterpart)):
                return True
    return False


# The client saying something is open. A "risk" rests on that, so without it there is none.
UNDECIDED = re.compile(
    r"\b(not (yet|sure|decided|ready|settled|agreed|confirmed|finalised|finalized)|undecided|unsure|don['’]?t know|do not know|"
    r"will not|won['’]t|cannot|can['’]t|until|"
    r"(haven|hasn|isn|aren)['’]t|(have|has|is|are) not|still (deciding|working|thinking|waiting|not)|to be (decided|confirmed)|tbc|tbd|might|maybe|depends)\b",
    re.IGNORECASE,
)


def _trim(quote: str, limit: int = 90) -> str:
    quote = " ".join(quote.split())
    return quote if len(quote) <= limit else quote[: limit - 1].rstrip() + "…"


def _fields_for(span: Evidence, verified: dict[str, VerifiedField]) -> list[str]:
    return [fid for fid, entry in verified.items() if any(_overlap(span, e) for e in entry.evidence)]


def _make(
    source: str, a: Evidence, b: Evidence, summary: str, question: str | None, fields: list[str], kind: str = "conflict"
) -> Contradiction:
    first, second = sorted((a, b), key=lambda e: e.start)
    return Contradiction(
        id=f"{source}-{first.start}-{second.start}",
        source=source,  # type: ignore[arg-type]
        kind=kind,  # type: ignore[arg-type]
        summary=summary,
        evidence=[first, second],
        fields=fields,
        question=question,
    )


def rule_conflicts(verified: dict[str, VerifiedField]) -> list[Contradiction]:
    """Conflicts that need no judgement: they follow from what extraction already verified."""
    found: list[Contradiction] = []

    # A date is set, but the client has said the content for it is still open.
    deadline, content = verified.get("deadline"), verified.get("content_supplier")
    if deadline and deadline.evidence and content and content.label == "unclear" and content.evidence:
        a = deadline.evidence[0]
        # The words that say it is open. Without any, there is no risk to show.
        b = next((e for e in content.evidence if UNDECIDED.search(e.quote)), None)
        if b and not _overlap(a, b):
            found.append(
                _make(
                    "rule",
                    a,
                    b,
                    "A deadline is set, but the content it depends on is still undecided.",
                    f"You mentioned “{_trim(a.quote)}”, and also “{_trim(b.quote)}”. "
                    "When can the content be ready, and does the date still hold?",
                    ["deadline", "content_supplier"],
                    kind="risk",
                )
            )
    return found


async def model_conflicts(text: str) -> list[ModelConflict]:
    """Ask the model for conflicts. Returns nothing, rather than failing, if it cannot."""
    try:
        result = await parse(SYSTEM, f"<request>\n{text}\n</request>", ModelConflicts)
    except (LLMError, anthropic.APIError):
        log.warning("Could not check for contradictions; continuing without", exc_info=True)
        return []
    return result.conflicts


def verified_conflicts(
    proposed: list[ModelConflict],
    text: str,
    threshold: float,
    verified: dict[str, VerifiedField],
    already: list[Contradiction],
) -> list[Contradiction]:
    """Keep only the proposed conflicts whose two quotes are really in the client's text, in two different places."""
    kept: list[Contradiction] = []
    for item in proposed:
        a = find_span(item.quote_a, text, threshold)
        b = find_span(item.quote_b, text, threshold)
        if a is None or b is None or _overlap(a, b):
            continue  # not traceable to two separate statements: dropped, never repaired

        summary = " ".join(item.explanation.split())
        if not summary or len(summary) > MAX_SENTENCE_CHARS:
            continue
        question = " ".join((item.question or "").split()) or None
        if question and len(question) > MAX_SENTENCE_CHARS:
            question = None

        if item.kind == "risk" and not (UNDECIDED.search(a.quote) or UNDECIDED.search(b.quote)):
            continue

        # Already found by a rule or earlier in this list.
        if any(_repeats(text, a, b, known) for known in [*already, *kept]):
            continue

        fields = sorted(set(_fields_for(a, verified)) | set(_fields_for(b, verified)))
        question = question or f"You wrote “{_trim(a.quote)}” and also “{_trim(b.quote)}”. Which should we plan around?"
        kept.append(_make("model", a, b, summary, question, fields, item.kind))
    return kept


async def detect_contradictions(
    text: str, verified: dict[str, VerifiedField], threshold: float
) -> list[Contradiction]:
    found = rule_conflicts(verified)
    found += verified_conflicts(await model_conflicts(text), text, threshold, verified, found)
    return sorted(found, key=lambda c: c.evidence[0].start)[:MAX_CONFLICTS]
