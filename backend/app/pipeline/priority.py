"""Step 5 · Priority assignment.

Base version: each template field carries a default priority and question.
TODO: have the model propose priorities and tailored questions from the
project context, then validate them here before they reach the brief.
"""

from app.schemas.brief import Priority, TemplateField

PRIORITY_ORDER: dict[Priority, int] = {"critical": 0, "important": 1, "optional": 2}


def assign_priority(field: TemplateField) -> Priority:
    return field.default_priority


def question_for(field: TemplateField, label: str, ambiguity: str | None) -> str | None:
    if label == "confirmed":
        return None
    if label == "unclear" and ambiguity:
        return f"{field.question} ({ambiguity})"
    return field.question
