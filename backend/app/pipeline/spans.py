"""Span verification: is a quote really in the client's text, and where?

1. Normalise both strings (case, whitespace, quote and dash characters).
2. Accept an exact substring match.
3. Otherwise accept rapidfuzz partial_ratio >= threshold.
Offsets are mapped back to the original text so the UI can highlight them.
"""

from rapidfuzz import fuzz

from app.schemas.brief import Evidence

_CHAR_MAP = str.maketrans(
    {
        "\u2018": "'", "\u2019": "'", "\u201b": "'", "\u2032": "'",
        "\u201c": '"', "\u201d": '"', "\u201f": '"', "\u2033": '"',
        "\u2013": "-", "\u2014": "-", "\u2212": "-",
        "\u00a0": " ", "\u2026": "...",
    }
)


def normalise(text: str) -> tuple[str, list[int]]:
    """Return the normalised text and, for each of its characters, the index in `text`."""
    out: list[str] = []
    index: list[int] = []
    prev_space = True  # also strips leading whitespace
    for i, ch in enumerate(text):
        for c in ch.translate(_CHAR_MAP).lower():
            if c.isspace():
                if prev_space:
                    continue
                c = " "
                prev_space = True
            else:
                prev_space = False
            out.append(c)
            index.append(i)
    while out and out[-1] == " ":
        out.pop()
        index.pop()
    return "".join(out), index


def find_span(quote: str, source: str, threshold: float) -> Evidence | None:
    norm_quote, _ = normalise(quote)
    norm_source, index = normalise(source)
    if not norm_quote or not norm_source:
        return None

    pos = norm_source.find(norm_quote)
    if pos != -1:
        start, end, score = pos, pos + len(norm_quote), 100.0
    else:
        alignment = fuzz.partial_ratio_alignment(norm_quote, norm_source, score_cutoff=threshold)
        if alignment is None:
            return None
        start, end, score = alignment.dest_start, alignment.dest_end, alignment.score

    orig_start, orig_end = index[start], index[end - 1] + 1
    return Evidence(quote=source[orig_start:orig_end], start=orig_start, end=orig_end, score=score)
