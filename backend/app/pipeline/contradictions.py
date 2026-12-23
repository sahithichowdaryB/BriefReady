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

import anthropic

from app.pipeline.llm import LLMError, parse
from app.pipeline.spans import find_span
from app.pipeline.validate import VerifiedField
from app.schemas.brief import Contradiction, Evidence
from app.schemas.llm import ModelConflict, ModelConflicts

log = logging.getLogger(__name__)

MAX_CONFLICTS = 5
MAX_SENTENCE_CHARS = 300

SYSTEM = """You review a client's request to a freelance web developer for statements that conflict with each other.

A conflict is two statements the client wrote that cannot both hold, or cannot both be planned for as written. Examples:
- "it must be live by Friday" and "we haven't decided what the content is yet"
- "no one needs to log in" and "members will log in to update their details"
- "just a simple one-page site" and "we also want an online shop with payments"
- two different dates, amounts or numbers given for the same thing

Rules:
- Quote each of the two statements exactly, copied character for character from the request. Use short quotes: only the words that conflict.
- Report only clear conflicts between two different statements. Missing information, vague wording and open questions are NOT conflicts: they are handled elsewhere.
- Judge only from the client's own words. Do not decide whether a budget or deadline is realistic, and do not use outside knowledge.
- Say why they conflict in one neutral sentence. Do not blame the client or give advice.
- Add a short, polite question to the client that would settle it, addressed to them as "you".
- If nothing clearly conflicts, return an empty list. Most requests have no conflicts. Report at most five."""


def _overlap(a: Evidence, b: Evidence) -> bool:
    return a.start < b.end and b.start < a.end


def _trim(quote: str, limit: int = 90) -> str:
    quote = " ".join(quote.split())
    return quote if len(quote) <= limit else quote[: limit - 1].rstrip() + "…"


def _fields_for(span: Evidence, verified: dict[str, VerifiedField]) -> list[str]:
    return [fid for fid, entry in verified.items() if any(_overlap(span, e) for e in entry.evidence)]


def _make(source: str, a: Evidence, b: Evidence, summary: str, question: str | None, fields: list[str]) -> Contradiction:
    first, second = sorted((a, b), key=lambda e: e.start)
    return Contradiction(
        id=f"{source}-{first.start}-{second.start}",
        source=source,  # type: ignore[arg-type]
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
        a, b = deadline.evidence[0], content.evidence[0]
        if not _overlap(a, b):
            found.append(
                _make(
                    "rule",
                    a,
                    b,
                    "A deadline is set, but the content it depends on is still undecided.",
                    f"You mentioned “{_trim(a.quote)}”, and also “{_trim(b.quote)}”. "
                    "When can the content be ready, and does the date still hold?",
                    ["deadline", "content_supplier"],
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

        # The same pair of statements, already found by a rule or earlier in this list.
        if any(
            (_overlap(a, e0) or _overlap(a, e1)) and (_overlap(b, e0) or _overlap(b, e1))
            for known in [*already, *kept]
            for e0, e1 in [(known.evidence[0], known.evidence[1])]
        ):
            continue

        fields = sorted(set(_fields_for(a, verified)) | set(_fields_for(b, verified)))
        question = question or f"You wrote “{_trim(a.quote)}” and also “{_trim(b.quote)}”. Which should we plan around?"
        kept.append(_make("model", a, b, summary, question, fields))
    return kept


async def detect_contradictions(
    text: str, verified: dict[str, VerifiedField], threshold: float
) -> list[Contradiction]:
    found = rule_conflicts(verified)
    found += verified_conflicts(await model_conflicts(text), text, threshold, verified, found)
    return sorted(found, key=lambda c: c.evidence[0].start)[:MAX_CONFLICTS]
