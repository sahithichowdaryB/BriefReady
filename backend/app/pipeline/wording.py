"""Step 5b · Client-ready wording for open questions (LLM).

Missing items use the template's own question. Unclear items need a question
that points back at what the client actually said, so the model rewords them.
It adds no facts: it only turns what the client wrote and what is left open
into a question. If the call fails, the template question is used instead.
"""

import logging

import anthropic

from app.pipeline.llm import LLMError, parse
from app.pipeline.validate import VerifiedField
from app.schemas.brief import Template
from app.schemas.llm import Wording

log = logging.getLogger(__name__)

MAX_QUESTION_CHARS = 300

SYSTEM = """You help a freelance web developer write to a client who sent a vague request.
For each open point, write ONE short, polite question to the client.

Rules:
- Address the client as "you". Plain, friendly language, no jargon.
- Refer to what the client said, in their own terms (for example: "You mentioned ...").
- Ask only about what is left open. Never add facts, assumptions or suggestions the client did not write.
- Do not mention labels, templates, "unclear", or any analysis.
- Use only the field ids given. Write exactly one question per field."""


async def word_questions(text: str, template: Template, unclear: list[VerifiedField]) -> dict[str, str]:
    """Return {field id: question for the client} for the unclear fields; {} on any failure."""
    if not unclear:
        return {}

    labels = {f.id: f.label for f in template.fields}
    points = []
    for entry in unclear:
        said = "; ".join(f'"{e.quote}"' for e in entry.evidence)
        open_point = " ".join(entry.ambiguities) or " ".join(entry.summaries)
        points.append(f"- {entry.field} ({labels[entry.field]})\n  Client wrote: {said}\n  Left open: {open_point}")
    user = (
        "Open points:\n" + "\n".join(points) + f"\n\nFull request, for context only:\n<request>\n{text}\n</request>"
    )

    try:
        wording = await parse(SYSTEM, user, Wording)
    except (LLMError, anthropic.APIError):
        log.warning("Could not word client questions; using the template questions", exc_info=True)
        return {}

    allowed = {e.field for e in unclear}
    questions: dict[str, str] = {}
    for item in wording.questions:
        question = item.question.strip()
        if item.field in allowed and item.field not in questions and 0 < len(question) <= MAX_QUESTION_CHARS:
            questions[item.field] = question
    return questions
