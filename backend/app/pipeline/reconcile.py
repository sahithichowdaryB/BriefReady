"""Reconcile · match a client's reply to the decisions that are still open.

The reply runs through the same two steps as the first request (extraction, then span
verification), but only against the open decisions of the brief. Nothing here changes a brief:
the answers come back as proposals, each with a verbatim quote from the reply, and the user
decides which to apply. Anything the model says that cannot be found word for word in the reply
is dropped, exactly as in the first analysis.
"""

from app.pipeline.llm import parse
from app.pipeline.text import join_sentences
from app.pipeline.validate import validate
from app.schemas.brief import AnswerProposal, OpenField, Template
from app.schemas.llm import Extraction

SYSTEM = """You read a client's reply to questions a freelance web developer sent them, and say which open decisions the reply answers.

Rules:
- Only report what the reply actually says. Never infer, assume or fill gaps, and ignore anything not in the reply.
- Every answer needs a quote copied character for character from the reply.
- The reply may be short and rely on the question ("About 400", "Yes, by 14 March"). Quote the client's own words, and use the question to see which decision they answer.
- Use label "confirmed" when the words settle the decision.
- Use label "unclear" when the reply touches a decision but still leaves it open, and say what is still unsettled in "ambiguity".
- Use only the field ids listed. If the reply does not mention a decision, leave it out entirely.
- A decision the reply mentions twice gets one answer per quote."""


def describe(template: Template, open_fields: list[OpenField]) -> tuple[Template, str]:
    """The template cut down to the open decisions, and the list the model is shown."""
    by_id = {o.field: o for o in open_fields}
    fields = [f for f in template.fields if f.id in by_id]
    lines = []
    for f in fields:
        o = by_id[f.id]
        state = "never mentioned" if o.label == "missing" else "mentioned, but left open"
        if o.ambiguity:
            state += f" ({o.ambiguity})"
        lines.append(f"- {f.id}: {f.label}. {f.description}\n  Question put to the client: {o.asked or f.question}\n  So far: {state}")
    return template.model_copy(update={"fields": fields}), "\n".join(lines)


async def reconcile(
    text: str, template: Template, open_fields: list[OpenField], threshold: float
) -> list[AnswerProposal]:
    subset, listing = describe(template, open_fields)
    if not subset.fields:
        return []

    user = f"Open decisions:\n{listing}\n\nClient's reply:\n<reply>\n{text}\n</reply>"
    extraction = await parse(SYSTEM, user, Extraction)

    # Same check as the first analysis, against the reply. Unknown fields and invented quotes fall away.
    verified = validate(extraction.requirements, text, subset, threshold)
    return [
        AnswerProposal(
            field=f.id,
            label=verified[f.id].label,  # type: ignore[arg-type]
            summary=join_sentences(verified[f.id].summaries),
            evidence=verified[f.id].evidence,
            ambiguity=join_sentences(verified[f.id].ambiguities) or None,
        )
        for f in subset.fields  # template order
        if f.id in verified
    ]
