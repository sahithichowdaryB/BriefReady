"""Step 5d · Vague-term flagging.

Clients often write words that sound like an answer but pin nothing down: "clean", "simple",
"ASAP", "cheap", "etc.". This step finds them, shows where they are, and offers a question that
would settle each one.

It is a plain word list, not a model: nothing here can be invented, it costs nothing, and the same
text always gives the same flags. Every flag is the client's own words at the place they wrote them.
"""

import re
from dataclasses import dataclass

from app.schemas.brief import BriefItem, Evidence, VagueTerm

MAX_TERMS = 12
MAX_SPANS_PER_TERM = 5

# The question for each kind of vagueness. {m} is the client's own words.
ASK = {
    "time": "You wrote “{m}”. What date or event do you need this ready for?",
    "date": "You wrote “{m}”. Which date is that?",
    "look": "You described the look as “{m}”. Could you share a site you like, or say what that means for you?",
    "ease": "You wrote “{m}”. What should be easy, and for whom: your visitors, you, or both?",
    "cost": "You wrote “{m}”. What amount or range would that be for you?",
    "scope": "You wrote “{m}”. Which things, exactly, should be included?",
    "quality": "You wrote “{m}”. What would that need to mean in practice, for example how fast, or how many people at once?",
    "hedge": "You wrote “{m}”. Is that a must-have, or a nice-to-have?",
}


@dataclass(frozen=True)
class Entry:
    key: str
    term: str
    category: str
    pattern: re.Pattern[str]


def _e(key: str, term: str, category: str, *patterns: str) -> Entry:
    return Entry(key, term, category, re.compile("|".join(patterns), re.IGNORECASE))


# Phrases are matched as whole words, so "clean" does not match "cleaning" or "breakfast" contain "fast".
LEXICON: list[Entry] = [
    # When
    _e("asap", "ASAP", "time", r"\basap\b", r"\bas soon as (?:possible|you can|we can)\b"),
    _e("urgent", "urgent", "time", r"\burgent(?:ly)?\b"),
    _e("right-away", "right away", "time", r"\bright away\b", r"\bimmediately\b"),
    _e("quickly", "quickly", "time", r"\bquickly\b", r"\bquick turnaround\b"),
    _e("soon", "soon", "time", r"\bsoon\b"),
    # A day described from the moment of writing: only a date settles it ("tomorrow" depends on when it was sent)
    _e("day-after-tomorrow", "the day after tomorrow", "date", r"\bday after tomorrow\b"),
    _e("tomorrow", "tomorrow", "date", r"\btomorrow\b"),
    _e("in-days", "in a number of days or weeks", "date", r"\b(?:in|within)\s+(?:an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\s+(?:days?|weeks?)\b"),
    _e("in-few-days", "in a few days or weeks", "date", r"\bin\s+(?:a\s+few|a\s+couple\s+of|a\s+couple)\s+(?:days?|weeks?)\b"),
    _e("this-week", "this week", "date", r"\bthis week\b"),
    _e("next-period", "next week, month or year", "date", r"\bnext\s+(?:week|month|year)\b"),
    _e("weekend", "this or next weekend", "date", r"\b(?:this|next)\s+weekend\b"),
    _e("end-of", "the end of the week, month or year", "date", r"\bend of\s+(?:the\s+|this\s+|next\s+)?(?:week|month|year)\b"),
    _e("weekday", "a day of the week", "date", r"\b(?:(?:by|before|until|till)\s+(?:(?:this|next)\s+)?|this\s+|next\s+)(?:mon|tues|wednes|thurs|fri|satur|sun)day\b"),
    # How it should look
    _e("clean", "clean", "look", r"\bclean\b(?!\s+up\b)"),
    _e("modern", "modern", "look", r"\bmodern\b"),
    _e("sleek", "sleek", "look", r"\bsleek\b"),
    _e("minimal", "minimal", "look", r"\bminimal(?:ist|istic)?\b"),
    _e("beautiful", "beautiful", "look", r"\bbeautiful(?:ly)?\b"),
    _e("attractive", "attractive", "look", r"\battractive\b"),
    _e("elegant", "elegant", "look", r"\belegant\b"),
    _e("slick", "slick", "look", r"\bslick\b"),
    _e("eye-catching", "eye-catching", "look", r"\beye[- ]catching\b"),
    _e("fresh", "fresh", "look", r"\bfresh(?:er)?\s+(?:look|design|feel|style)\b"),
    _e("professional-looking", "professional-looking", "look", r"\bprofessional[- ]looking\b", r"\blooks?\s+(?:very |really )?professional\b"),
    _e("good-looking", "good-looking", "look", r"\b(?:good|nice)[- ]looking\b", r"\blooks?\s+(?:very |really )?(?:good|nice)\b"),
    # How easy it should be
    _e("simple", "simple", "ease", r"\bsimple\b"),
    _e("user-friendly", "user-friendly", "ease", r"\buser[- ]friendly\b"),
    _e("easy-to-use", "easy to use", "ease", r"\beasy[- ]to[- ](?:use|manage|navigate|update|maintain)\b"),
    _e("intuitive", "intuitive", "ease", r"\bintuitive\b"),
    _e("straightforward", "straightforward", "ease", r"\bstraightforward\b"),
    # What it may cost
    _e("cheap", "cheap", "cost", r"\bcheap(?:er|ly)?\b"),
    _e("affordable", "affordable", "cost", r"\baffordable\b"),
    _e("inexpensive", "inexpensive", "cost", r"\binexpensive\b"),
    _e("low-cost", "low cost", "cost", r"\blow[- ]cost\b"),
    _e("budget-friendly", "budget-friendly", "cost", r"\bbudget[- ]friendly\b"),
    _e("not-too-expensive", "not too expensive", "cost", r"\b(?:not|can['’]?t be|cannot be|shouldn['’]?t be) too expensive\b"),
    _e("tight-budget", "tight budget", "cost", r"\b(?:tight|small|limited|modest) budget\b", r"\bnot (?:a lot|much)(?: of)? (?:money|budget)\b"),
    _e("reasonable-price", "reasonable price", "cost", r"\breasonabl[ey] (?:priced|price|cost|rate)\b"),
    # What is included
    _e("etc", "etc.", "scope", r"\betc\b"),
    _e("and-so-on", "and so on", "scope", r"\band so (?:on|forth)\b"),
    _e("and-more", "and more", "scope", r"\band more\b"),
    _e("stuff", "stuff", "scope", r"\bstuff\b"),
    _e("things-like", "things like that", "scope", r"\bthings like (?:that|this)\b", r"\bthat (?:kind|sort) of thing\b"),
    _e("something-like", "something like", "scope", r"\bsomething like\b"),
    _e("whatever", "whatever", "scope", r"\bwhatever\b"),
    _e("the-basics", "the basics", "scope", r"\bthe (?:basics|usual)\b", r"\bstandard features\b"),
    _e("bells", "bells and whistles", "scope", r"\bbells and whistles\b"),
    _e("all-features", "all the features", "scope", r"\ball (?:the|of the) features\b"),
    # How good it should be
    _e("fast", "fast", "quality", r"\bfast(?:er|est)?\b"),
    _e("high-quality", "high quality", "quality", r"\bhigh[- ]quality\b", r"\bgood quality\b", r"\btop[- ]notch\b"),
    _e("robust", "robust", "quality", r"\brobust\b"),
    _e("scalable", "scalable", "quality", r"\bscalable\b"),
    _e("seamless", "seamless", "quality", r"\bseamless(?:ly)?\b"),
    _e("powerful", "powerful", "quality", r"\bpowerful\b"),
    _e("world-class", "world-class", "quality", r"\bworld[- ]class\b", r"\bstate[- ]of[- ]the[- ]art\b", r"\bcutting[- ]edge\b"),
    # Is it a must, or a wish?
    _e("ideally", "ideally", "hedge", r"\bideally\b"),
    _e("would-be-nice", "would be nice", "hedge", r"\bwould be (?:nice|good|great|helpful)\b", r"\bnice to have\b"),
    _e("if-possible", "if possible", "hedge", r"\bif (?:possible|we can)\b"),
    _e("maybe", "maybe", "hedge", r"\bmaybe\b", r"\bperhaps\b", r"\bpossibly\b"),
    _e("not-sure", "not sure", "hedge", r"\bnot (?:really )?sure\b", r"\bmight want\b"),
]

# "soon" is only vague when it is about the project, not a sign-off: "hope to hear from you soon".
_SIGN_OFF = re.compile(r"(?:hear|hearing|see|talk|speak|write|reply|respond|get back|catch up|meet)\b[^.!?\n]{0,25}$", re.IGNORECASE)


def _is_sign_off(text: str, start: int) -> bool:
    return bool(_SIGN_OFF.search(text[max(0, start - 40) : start]))


def _matches(text: str) -> list[tuple[int, int, Entry]]:
    found: list[tuple[int, int, Entry]] = []
    for entry in LEXICON:
        for m in entry.pattern.finditer(text):
            if entry.key == "soon" and _is_sign_off(text, m.start()):
                continue
            found.append((m.start(), m.end(), entry))
    # Longest first at each place, so "as soon as possible" wins over the "soon" inside it.
    found.sort(key=lambda t: (t[0], -(t[1] - t[0])))
    kept: list[tuple[int, int, Entry]] = []
    end = -1
    for start, stop, entry in found:
        if start >= end:
            kept.append((start, stop, entry))
            end = stop
    return kept


def relative_dates(text: str) -> list[str]:
    """The client's own words wherever they gave a day relative to when they wrote ("tomorrow", "by Friday")."""
    return [text[start:stop] for start, stop, entry in _matches(text) if entry.category == "date"]


def _overlaps(span: Evidence, other: Evidence) -> bool:
    return span.start < other.end and other.start < span.end


def find_vague_terms(text: str, items: list[BriefItem] | None = None) -> list[VagueTerm]:
    """The vague words in the client's text, one entry per word, with every place it appears.

    `items` (the finished brief) lets a flag stay quiet when an open question already asks about the
    same words, so the client is not asked the same thing twice.
    """
    grouped: dict[str, tuple[Entry, list[Evidence]]] = {}
    for start, stop, entry in _matches(text):
        _, spans = grouped.setdefault(entry.key, (entry, []))
        if len(spans) < MAX_SPANS_PER_TERM:
            spans.append(Evidence(quote=text[start:stop], start=start, end=stop, score=100.0))

    terms: list[VagueTerm] = []
    for key, (entry, spans) in list(grouped.items())[:MAX_TERMS]:
        covering = next(
            (i for i in (items or []) if i.question and any(_overlaps(s, e) for s in spans for e in i.evidence)), None
        )
        terms.append(
            VagueTerm(
                id=f"{entry.category}-{key}",
                term=entry.term,
                category=entry.category,  # type: ignore[arg-type]
                spans=spans,
                question=None if covering else ASK[entry.category].format(m=spans[0].quote),
                covered_by=covering.field if covering else None,
            )
        )
    return terms
