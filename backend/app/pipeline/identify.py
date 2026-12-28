"""Step 1 · Project identification (LLM)."""

from app.pipeline.llm import parse
from app.schemas.brief import Template
from app.schemas.llm import Identification

SYSTEM = """You classify client requests sent to freelance web developers.
Pick the template that best fits the request and state the client's goal.
Choose "general" only when none of the specific templates fits.
A website that presents a business or organisation is still a website when one of the wishes for it is a
feature such as booking or a form. Choose a web application only when the thing asked for is itself a system
people work in: records to keep, accounts with their own data, or staff managing things through it.
Use only what the client wrote. Do not guess details they did not give."""


async def identify(text: str, templates: list[Template]) -> Identification:
    options = "\n".join(f"- {t.id}: {t.name}. {t.description}" for t in templates)
    user = f"Templates:\n{options}\n\nClient request:\n<request>\n{text}\n</request>"
    return await parse(SYSTEM, user, Identification)
