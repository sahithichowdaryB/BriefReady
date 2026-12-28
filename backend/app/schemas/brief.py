"""Public API schemas: what the backend sends to and receives from the frontend."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, model_validator

Label = Literal["confirmed", "unclear", "missing"]
Priority = Literal["critical", "important", "optional"]
EventKind = Literal["found", "asked", "answered", "changed", "out_of_scope"]


class Evidence(BaseModel):
    """A verbatim span of the client's text. Offsets index into the analysed text."""

    quote: str
    start: int
    end: int
    score: float = Field(description="100 for an exact match, otherwise the fuzzy score")


class ProvenanceEvent(BaseModel):
    at: datetime
    kind: EventKind
    source: str = Field(description="Which paste, reply or transcript the event came from")
    evidence: Evidence | None = None


class BriefItem(BaseModel):
    field: str
    field_label: str
    label: Label
    summary: str | None = None
    evidence: list[Evidence] = []
    ambiguity: str | None = None
    question: str | None = None
    priority: Priority
    settled_at: datetime | None = None
    history: list[ProvenanceEvent] = []
    relative_dates: list[str] = Field(
        default=[],
        description="The client's own relative-day words this item rests on (\"day after tomorrow\"), set only on a deadline with no calendar date. The app turns them into a date from the day the message was sent.",
    )


class Contradiction(BaseModel):
    """Two things the client wrote that cannot both stand. Both are verbatim quotes from their text."""

    id: str = Field(description="Stable for one analysis; used to dismiss it")
    source: Literal["rule", "model"]
    kind: Literal["conflict", "risk"] = Field(
        default="conflict",
        description="conflict: two statements contradict. risk: one depends on something still undecided",
    )
    summary: str = Field(description="One neutral sentence saying what conflicts, or what is at risk")
    evidence: list[Evidence] = Field(description="The two statements, in the order they appear")
    fields: list[str] = Field(default=[], description="Template fields the statements are about, if any")
    question: str | None = Field(default=None, description="A question to send the client to settle it")


VagueCategory = Literal["time", "date", "look", "ease", "cost", "scope", "quality", "hedge"]


class VagueTerm(BaseModel):
    """A word or phrase in the client's request that sounds like an answer but pins nothing down."""

    id: str = Field(description="Stable for one analysis; used to dismiss it")
    term: str = Field(description="The word, as shown to the user: 'ASAP', 'clean', ...")
    category: VagueCategory
    spans: list[Evidence] = Field(description="Every place the client wrote it, exactly as they wrote it")
    question: str | None = Field(
        default=None, description="A question to send the client; none when an open question already covers it"
    )
    covered_by: str | None = Field(default=None, description="The field whose question already asks about it")


class Completeness(BaseModel):
    settled: int
    total: int


class AnalyzeRequest(BaseModel):
    text: str = Field(min_length=1, description="The client's request, already redacted in the browser")
    template_id: str | None = Field(
        default=None, description="Force a template; when omitted the identified project type picks one"
    )


class AnalyzeResponse(BaseModel):
    project_type: str
    topic: str = Field(
        default="", description="A name for the project of five words at most, as it reads after \"your\" in a sentence"
    )
    objective: str
    template_id: str
    template_name: str
    contradictions: list[Contradiction] = []
    vague_terms: list[VagueTerm] = []
    client_name: str | None = Field(
        default=None, description="First name of the sender, only when it appears in the request"
    )
    items: list[BriefItem]
    completeness: Completeness


MAX_TEMPLATE_FIELDS = 30


class TemplateField(BaseModel):
    id: str = Field(min_length=1, max_length=60)
    label: str = Field(min_length=1, max_length=80)
    description: str = Field(max_length=400)
    default_priority: Priority
    question: str = Field(min_length=1, max_length=300)


class Template(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(max_length=500)
    fields: list[TemplateField] = Field(min_length=1, max_length=MAX_TEMPLATE_FIELDS)

    @model_validator(mode="after")
    def _field_ids_are_unique(self) -> "Template":
        ids = [f.id for f in self.fields]
        if len(ids) != len(set(ids)):
            raise ValueError("decision ids must be unique within a template")
        return self


class OpenField(BaseModel):
    """A decision the brief still has open: the client has not settled it yet."""

    field: str = Field(min_length=1, max_length=60)
    label: Literal["unclear", "missing"]
    ambiguity: str | None = Field(default=None, max_length=400, description="What was left open, if the client touched it")
    asked: str | None = Field(default=None, max_length=300, description="The question that was put to the client")


class ReconcileRequest(BaseModel):
    text: str = Field(min_length=1, description="The client's reply, already redacted in the browser")
    template_id: str
    open_fields: list[OpenField] = Field(min_length=1, max_length=MAX_TEMPLATE_FIELDS)
    our_lines: list[Annotated[str, Field(max_length=1000)]] = Field(
        default_factory=list,
        max_length=40,
        description="Lines of the text that are our own questions (answers from a client link), never the client's words",
    )


class AnswerProposal(BaseModel):
    """What the reply says about one open decision. The user decides whether it is applied."""

    field: str
    label: Literal["confirmed", "unclear"]
    summary: str
    evidence: list[Evidence] = Field(description="Verbatim spans of the REPLY (offsets index into the reply text)")
    ambiguity: str | None = None


class ReconcileResponse(BaseModel):
    answers: list[AnswerProposal]


MAX_REFINE_INSTRUCTION = 300


class RefineRequest(BaseModel):
    email: str = Field(min_length=1, description="The email text as it stands now")
    instruction: str = Field(min_length=1, max_length=MAX_REFINE_INSTRUCTION)


class RefineResponse(BaseModel):
    email: str


class TranscriptionJob(BaseModel):
    job_id: str


class TranscriptionProgress(BaseModel):
    status: Literal["pending", "done", "failed"]
    text: str = ""
    detail: str = ""



class AgreedItem(BaseModel):
    """One Confirmed item of the saved brief: what was agreed."""

    field: str = Field(min_length=1, max_length=60)
    summary: str = Field(min_length=1, max_length=600)


class ScopeRequest(BaseModel):
    text: str = Field(min_length=1, description="The client's new message, already redacted in the browser")
    template_id: str
    agreed: list[AgreedItem] = Field(min_length=1, max_length=MAX_TEMPLATE_FIELDS)


class ScopeFlag(BaseModel):
    """A request in the new message that goes beyond the brief. The user decides what to do about it."""

    kind: Literal["outside", "changes"]
    summary: str
    evidence: list[Evidence] = Field(description="Verbatim spans of the NEW message (offsets index into its text)")
    related_field: str | None = None


class ScopeResponse(BaseModel):
    flags: list[ScopeFlag]
