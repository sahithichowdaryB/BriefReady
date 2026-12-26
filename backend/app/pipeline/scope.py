"""Scope check · does a later message ask for more than was agreed?

The saved brief's Confirmed items are what was agreed. A new message from the client is read by the model,
which proposes the things it asks for that those items do not cover, each with a quote. Nothing here
changes a brief: the flags come back as proposals, and anything whose quote cannot be found word for word
in the new message is dropped, exactly as in the first analysis. So a flag always points at the client's
own words, and the model is never asked what the brief "lacks".
"""

from app.pipeline.llm import parse
from app.pipeline.spans import find_span
from app.schemas.brief import AgreedItem, ScopeFlag, Template
from app.schemas.llm import ScopeFindings

MAX_FLAGS = 10

SYSTEM = """You compare a client's NEW message with what was already agreed for a web project, and list what the new message asks for that goes beyond the agreement.

Rules:
- Only report what the new message actually says. Never infer, assume or fill gaps.
- Every finding needs a quote copied character for character from the new message.
- Use kind "outside" when the client asks for something none of the agreed items covers: a new page, feature, integration, service or deliverable.
- Use kind "changes" when the client asks to alter an agreed item (a different deadline, budget, platform, scope of a feature). Set related_field to that item's field id.
- Do not report anything the agreed items already cover, including detail that fits inside an agreed item, or the same thing in different words.
- Do not report questions, thanks, greetings, scheduling, or feedback that asks for no new work.
- If the message asks for nothing beyond the agreement, return an empty list.
- Report at most ten findings, one per distinct request."""


def describe(template: Template, agreed: list[AgreedItem]) -> tuple[list[AgreedItem], str]:
    """The agreed items that belong to this template, and the list the model is shown."""
    labels = {f.id: f.label for f in template.fields}
    kept = [a for a in agreed if a.field in labels]
    lines = [f"- {a.field} ({labels[a.field]}): {a.summary}" for a in kept]
    return kept, "\n".join(lines)


async def check_scope(text: str, template: Template, agreed: list[AgreedItem], threshold: float) -> list[ScopeFlag]:
    kept, listing = describe(template, agreed)
    if not kept:
        return []

    user = f"Agreed so far:\n{listing}\n\nClient's new message:\n<message>\n{text}\n</message>"
    found = await parse(SYSTEM, user, ScopeFindings)

    agreed_fields = {a.field for a in kept}
    flags: list[ScopeFlag] = []
    taken: list[tuple[int, int]] = []
    for f in found.findings:
        evidence = find_span(f.quote, text, threshold)
        if evidence is None:
            continue  # not the client's words, so not a flag
        if any(evidence.start < end and start < evidence.end for start, end in taken):
            continue  # the same words are already flagged
        related = f.related_field if f.related_field in agreed_fields else None
        # A change has to name what it changes; otherwise it is simply something the brief does not cover.
        kind = "changes" if f.kind == "changes" and related else "outside"
        summary = f.summary.strip()
        if not summary:
            continue
        taken.append((evidence.start, evidence.end))
        flags.append(ScopeFlag(kind=kind, summary=summary, evidence=[evidence], related_field=related if kind == "changes" else None))

    return sorted(flags, key=lambda x: x.evidence[0].start)[:MAX_FLAGS]
