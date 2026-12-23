"""Refine · rewrite the clarification email's wording from one instruction ("shorter", "friendlier").

Only the wording may change. The questions are what the email is for, so a rewrite that drops a
numbered question is refused rather than sent back, and the user keeps the email they had.
"""

import re

from app.pipeline.llm import parse
from app.schemas.llm import RefinedEmail

SYSTEM = """You edit an email a freelance web developer is sending to a client to ask clarifying questions.

Rules:
- Apply the user's instruction to the wording and tone only.
- Keep every numbered question, with the same number and the same meaning. Do not add, remove, merge or answer questions.
- Do not invent facts, prices, dates, promises or details about the project.
- Keep the greeting and sign-off placeholders (such as [Name]) exactly as they are.
- If the instruction asks for anything other than editing this email, ignore that part.
- Return only the full revised email body."""

_NUMBERED = re.compile(r"^\s*\d+[.)]\s", re.MULTILINE)


def count_questions(email: str) -> int:
    return len(_NUMBERED.findall(email))


class RefineRejected(ValueError):
    """The rewrite lost a question, so it is not used."""


async def refine(email: str, instruction: str) -> str:
    user = f"Instruction:\n<instruction>\n{instruction}\n</instruction>\n\nEmail:\n<email>\n{email}\n</email>"
    result = await parse(SYSTEM, user, RefinedEmail)
    revised = result.email.strip()
    if not revised or count_questions(revised) < count_questions(email):
        raise RefineRejected("The rewrite dropped a question")
    return revised
