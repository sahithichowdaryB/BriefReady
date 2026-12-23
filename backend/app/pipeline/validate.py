"""Step 6 · Backend validation.

Drops every proposed requirement that cannot be traced to the client's words:
unknown fields and quotes that fail span verification. Requirements for the same
field are merged; if any of them is unclear, the field stays unclear.
"""

from dataclasses import dataclass, field

from app.pipeline.spans import find_span
from app.schemas.brief import Evidence, Template
from app.schemas.llm import ExtractedRequirement


@dataclass
class VerifiedField:
    field: str
    label: str  # "confirmed" or "unclear"
    summaries: list[str] = field(default_factory=list)
    ambiguities: list[str] = field(default_factory=list)
    evidence: list[Evidence] = field(default_factory=list)


def validate(
    requirements: list[ExtractedRequirement],
    source: str,
    template: Template,
    threshold: float,
) -> dict[str, VerifiedField]:
    known_fields = {f.id for f in template.fields}
    verified: dict[str, VerifiedField] = {}

    for req in requirements:
        if req.field not in known_fields:
            continue
        evidence = find_span(req.quote, source, threshold)
        if evidence is None:
            continue  # uncited: the field falls through to Missing

        entry = verified.setdefault(req.field, VerifiedField(field=req.field, label=req.label))
        if req.label == "unclear":
            entry.label = "unclear"
            if req.ambiguity:
                entry.ambiguities.append(req.ambiguity)
        if req.summary not in entry.summaries:
            entry.summaries.append(req.summary)
        if all((e.start, e.end) != (evidence.start, evidence.end) for e in entry.evidence):
            entry.evidence.append(evidence)

    return verified
