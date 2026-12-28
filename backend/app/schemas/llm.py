"""Structured-output schemas for the model. The model only ever proposes; the backend verifies."""

from typing import Literal

from pydantic import BaseModel, Field


class Identification(BaseModel):
    """Step 1: what kind of project this is."""

    template_id: str = Field(description="The id of the closest matching template from the list given")
    project_type: str = Field(description="The project type in a few words, in the client's terms")
    topic: str = Field(
        default="",
        description="A name for this project of 5 words at most, as it would read after 'your' in a sentence: "
        "'Greenleaf Bakery website', 'member database upgrade'. Use a business name only if the client wrote it",
    )
    objective: str = Field(description="The client's underlying goal in one sentence")
    client_name: str | None = Field(
        default=None,
        description="The sender's first name, only if it is written in the request (signature or greeting); otherwise null",
    )


class ExtractedRequirement(BaseModel):
    """Step 2: one requirement the client actually stated."""

    field: str = Field(description="The template field id this requirement fills")
    label: Literal["confirmed", "unclear"]
    summary: str = Field(description="Short statement of what was said")
    quote: str = Field(description="The exact words from the client's text, copied verbatim")
    ambiguity: str | None = Field(
        default=None, description="For unclear items only: what is left unsettled"
    )


class ModelConflict(BaseModel):
    """Step 5c: two statements in the request that conflict, or put each other at risk, quoted verbatim."""

    kind: Literal["conflict", "risk"] = Field(
        default="conflict",
        description="conflict: the two statements contradict each other. risk: both can be true, but one depends on something the client has not decided",
    )
    quote_a: str = Field(description="The first statement, copied character for character from the request")
    quote_b: str = Field(description="The conflicting statement, copied character for character from the request")
    explanation: str = Field(description="One neutral sentence saying why they conflict")
    question: str | None = Field(default=None, description="A short question for the client that would settle it")


class ModelConflicts(BaseModel):
    conflicts: list[ModelConflict]


class Extraction(BaseModel):
    requirements: list[ExtractedRequirement]


class ClientQuestion(BaseModel):
    """Step 5b: one open decision, reworded as a question to send to the client."""

    field: str = Field(description="The field id the question is about")
    question: str = Field(description="One short, polite question addressed to the client as 'you'")


class Wording(BaseModel):
    questions: list[ClientQuestion]


class RefinedEmail(BaseModel):
    """The rewritten body of a clarification email."""

    email: str


class ScopeFinding(BaseModel):
    """One thing a later message asks for that the agreed brief does not cover."""

    kind: Literal["outside", "changes"] = Field(
        description="outside: asks for something the agreed items do not cover. changes: asks to alter an agreed item"
    )
    summary: str = Field(description="What the client is asking for, in a few words")
    quote: str = Field(description="The exact words from the new message, copied verbatim")
    related_field: str | None = Field(
        default=None, description="For changes: the field id of the agreed item it alters. Otherwise null"
    )


class ScopeFindings(BaseModel):
    findings: list[ScopeFinding]
