"""Step 2 · Requirement extraction (LLM).

The model is asked only for what the client *said*, each with a verbatim quote.
It is never asked what is missing: absence is computed in gaps.py.
"""

from app.pipeline.llm import parse
from app.schemas.brief import Template
from app.schemas.llm import Extraction

SYSTEM = """You extract requirements from a client's request to a freelance web developer.

Rules:
- Only report things the client actually wrote. Never infer, assume or fill gaps.
- Every requirement needs a quote copied character for character from the request.
- Use label "confirmed" when the words settle the decision.
- Use label "unclear" when the client mentions the topic but leaves it open
  (for example "upgrade it" names a change without defining one), and say what is unsettled in "ambiguity".
- Use only field ids from the template. Skip anything that fits no field.
- If the request says nothing about a field, leave that field out entirely."""


async def extract(text: str, template: Template) -> Extraction:
    fields = "\n".join(f"- {f.id}: {f.label}. {f.description}" for f in template.fields)
    user = (
        f"Template: {template.name}\nFields:\n{fields}\n\n"
        f"Client request:\n<request>\n{text}\n</request>"
    )
    return await parse(SYSTEM, user, Extraction)
