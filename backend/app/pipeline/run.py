"""The seven-step pipeline, from pasted text to an editable brief.

Validation (step 6) runs before gap analysis (step 4) is applied, so that any
requirement whose quote fails verification falls through to Missing.
"""

import asyncio
from datetime import UTC, datetime

from app.config import get_settings
from app.pipeline.contradictions import detect_contradictions
from app.pipeline.dates import hold_relative_deadline
from app.pipeline.extract import extract
from app.pipeline.gaps import missing_fields
from app.pipeline.identify import identify
from app.pipeline.text import join_sentences
from app.pipeline.priority import PRIORITY_ORDER, assign_priority, question_for
from app.pipeline.validate import validate
from app.pipeline.vague import find_vague_terms
from app.pipeline.wording import word_questions
from app.schemas.brief import AnalyzeResponse, BriefItem, Completeness, ProvenanceEvent
from app.schemas.brief import Template
from app.templates import get_template


async def analyze(
    text: str, templates: dict[str, Template], template_id: str | None = None
) -> AnalyzeResponse:
    settings = get_settings()
    now = datetime.now(UTC)

    # 1 · Project identification
    identification = await identify(text, list(templates.values()))

    # 3 · Template matching (a template chosen by the user wins)
    template = get_template(template_id or identification.template_id, templates)

    # 2 · Requirement extraction
    extraction = await extract(text, template)

    # 6 · Backend validation
    verified = validate(extraction.requirements, text, template, settings.span_match_threshold)

    # 6b · A deadline that is only "tomorrow" or "by Friday" is not a date yet
    held_dates = hold_relative_deadline(verified)

    # 4 · Gap analysis
    missing = set(missing_fields(template, set(verified)))

    # 5 · Client-ready wording for the questions on unclear items
    unclear = [e for fid, e in verified.items() if fid not in missing and e.label == "unclear"]
    # 5c · Contradictions: independent of the wording step, so both run at once
    client_questions, contradictions = await asyncio.gather(
        word_questions(text, template, unclear),
        detect_contradictions(text, verified, settings.span_match_threshold),
    )

    # Only a name that really appears in the request is used to greet the client.
    name = (identification.client_name or "").strip()
    client_name = name if 0 < len(name) <= 40 and name in text else None

    # 5 · Priority assignment and 7 · brief generation
    items: list[BriefItem] = []
    for field in template.fields:
        entry = verified.get(field.id)
        label = "missing" if field.id in missing else entry.label
        ambiguity = join_sentences(entry.ambiguities) if entry and entry.ambiguities else None
        evidence = entry.evidence if entry else []
        items.append(
            BriefItem(
                field=field.id,
                field_label=field.label,
                label=label,
                summary=join_sentences(entry.summaries) if entry else None,
                evidence=evidence,
                ambiguity=ambiguity,
                question=(held_dates[field.id].question if field.id in held_dates else None) or client_questions.get(field.id) or question_for(field, label, ambiguity),
                priority=assign_priority(field),
                relative_dates=held_dates[field.id].words if field.id in held_dates else [],
                settled_at=now if label == "confirmed" else None,
                history=[
                    ProvenanceEvent(
                        at=now,
                        kind="found",
                        source="initial request",
                        evidence=evidence[0] if evidence else None,
                    )
                ],
            )
        )

    label_order = {"confirmed": 0, "unclear": 1, "missing": 2}
    items.sort(key=lambda i: (label_order[i.label], PRIORITY_ORDER[i.priority]))

    return AnalyzeResponse(
        project_type=identification.project_type,
        objective=identification.objective,
        template_id=template.id,
        template_name=template.name,
        contradictions=contradictions,
        vague_terms=find_vague_terms(text, items),
        client_name=client_name,
        items=items,
        completeness=Completeness(
            settled=sum(i.label == "confirmed" for i in items), total=len(template.fields)
        ),
    )
