"""Step 1 · Project identification (LLM)."""

from app.pipeline.llm import parse
from app.schemas.brief import Template
from app.schemas.llm import Identification

SYSTEM = """You classify client requests sent to freelance web developers.
Pick the template that best fits the request and state the client's goal.
Choose "general" only when none of the specific templates fits.
Use only what the client wrote. Do not guess details they did not give."""


async def identify(text: str, templates: list[Template]) -> Identification:
    options = "\n".join(f"- {t.id}: {t.name}. {t.description}" for t in templates)
    user = f"Templates:\n{options}\n\nClient request:\n<request>\n{text}\n</request>"
    return await parse(SYSTEM, user, Identification)
