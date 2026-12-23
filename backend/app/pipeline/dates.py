"""Step 6b · A deadline that is only relative.

"Live the day after tomorrow" does not name a day by itself: the day it means depends on when the client
wrote it, which this step does not know. So a Deadline that is confirmed only by words like that is held as
unclear, with a question that asks for the real date, and the client's words are passed on in
`relative_dates`. The app, which knows the day the message was sent (and lets the user correct it), turns
them into a date and, when that is exactly one day, settles the Deadline again. It is a plain rule, not a
model, and this step never invents a date.
"""

import re
from dataclasses import dataclass

from app.pipeline.validate import VerifiedField
from app.pipeline.vague import relative_dates

_MONTH = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"

# 14 March, 14th of March, March 14, 14/03, 2026-03-14, a year, or a month on its own ("end of February").
_CALENDAR = re.compile(
    rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s+(?:of\s+)?{_MONTH}\b"
    rf"|\b{_MONTH}\.?\s+\d{{1,2}}(?:st|nd|rd|th)?\b"
    r"|\b\d{1,2}[/.\-]\d{1,2}(?:[/.\-]\d{2,4})?\b"
    r"|\b\d{4}-\d{2}-\d{2}\b"
    # A month on its own counts too, except "may", which is far more often a verb than a month.
    rf"|\b(?!may\b){_MONTH}\b"
    r"|\b20\d{2}\b",
    re.IGNORECASE,
)

FIELD = "deadline"


def has_calendar_date(text: str) -> bool:
    return bool(_CALENDAR.search(text))


@dataclass(frozen=True)
class Held:
    question: str
    #: The client's relative-day words, in the order they appear.
    words: list[str]


def hold_relative_deadline(verified: dict[str, VerifiedField]) -> dict[str, Held]:
    """Turn a deadline that is only relative into an unclear one. Returns {field: what was held}."""
    entry = verified.get(FIELD)
    if entry is None or entry.label != "confirmed" or not entry.evidence:
        return {}
    quotes = [e.quote for e in entry.evidence]
    if any(has_calendar_date(q) for q in quotes):
        return {}
    words = list(dict.fromkeys(w for q in quotes for w in relative_dates(q)))
    if not words:
        return {}

    entry.label = "unclear"
    entry.ambiguities.append(f"The client gave a day relative to when they wrote (“{words[0]}”), not a calendar date.")
    return {FIELD: Held(question=f"You wrote “{words[0]}”. Which date is that?", words=words)}
