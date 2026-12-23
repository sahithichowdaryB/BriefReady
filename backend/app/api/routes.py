import logging

import anthropic
from fastapi import APIRouter, Depends, HTTPException

from app.auth import Login, require_login
from app.config import get_settings
from app.pipeline.llm import LLMError
from app.pipeline.reconcile import reconcile
from app.pipeline.refine import RefineRejected, refine
from app.pipeline.run import analyze
from app.ratelimit import limiter
from app.schemas.brief import (
    AnalyzeRequest,
    AnalyzeResponse,
    ReconcileRequest,
    ReconcileResponse,
    RefineRequest,
    RefineResponse,
    Template,
)
from app.templates import load_templates
from app.templates.store import TemplatesUnavailable, templates_for

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


@router.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/templates", response_model=list[Template])
async def list_templates() -> list[Template]:
    return list(load_templates().values())


def _use_one_analysis(login: Login | None) -> None:
    """Count this call against the user's daily limit, or refuse it. Counted only once the request is known to be valid."""
    if not login:
        return
    claim = limiter.claim(login.user_id, get_settings().daily_analysis_limit)
    if not claim.allowed:
        raise HTTPException(
            status_code=429,
            detail=f"You have used all {claim.limit} analyses allowed today. The limit resets at midnight UTC.",
            headers={"Retry-After": str(claim.retry_after)},
        )


async def _with_model(call, failure: str):
    """Run a model-backed step, turning each way it can fail into a plain HTTP answer."""
    try:
        return await call
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=failure) from exc
    except anthropic.AuthenticationError as exc:
        log.error("Claude API credentials are missing or invalid")
        raise HTTPException(status_code=503, detail="The analysis service is not configured") from exc
    except anthropic.APIError as exc:
        log.exception("Claude API call failed")
        raise HTTPException(status_code=502, detail="The analysis service is unavailable") from exc


async def _templates(login: Login | None) -> dict[str, Template]:
    try:
        return await templates_for(login.token if login else None)
    except TemplatesUnavailable as exc:
        raise HTTPException(status_code=503, detail="Could not load your templates. Please try again.") from exc


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_request(body: AnalyzeRequest, login: Login | None = Depends(require_login)) -> AnalyzeResponse:
    if len(body.text) > get_settings().max_input_chars:
        raise HTTPException(status_code=413, detail="Request text is too long")
    templates = await _templates(login)
    if body.template_id and body.template_id not in templates:
        raise HTTPException(status_code=404, detail="Unknown template")

    _use_one_analysis(login)
    return await _with_model(analyze(body.text, templates, body.template_id), "The model could not analyse this request")


@router.post("/reconcile", response_model=ReconcileResponse)
async def reconcile_reply(body: ReconcileRequest, login: Login | None = Depends(require_login)) -> ReconcileResponse:
    """Match a client's reply to the decisions still open. Proposes answers; changes nothing."""
    if len(body.text) > get_settings().max_input_chars:
        raise HTTPException(status_code=413, detail="The reply is too long")
    templates = await _templates(login)
    template = templates.get(body.template_id)
    if template is None:
        raise HTTPException(status_code=404, detail="Unknown template")

    known = {f.id for f in template.fields}
    open_fields = [o for o in body.open_fields if o.field in known]
    if not open_fields:
        return ReconcileResponse(answers=[])  # nothing to match, so no model call and nothing counted

    _use_one_analysis(login)
    answers = await _with_model(
        reconcile(body.text, template, open_fields, get_settings().span_match_threshold),
        "The model could not read this reply",
    )
    return ReconcileResponse(answers=answers)


@router.post("/refine", response_model=RefineResponse)
async def refine_email(body: RefineRequest, login: Login | None = Depends(require_login)) -> RefineResponse:
    """Reword the clarification email from one instruction. The questions in it must survive."""
    if len(body.email) > get_settings().max_input_chars:
        raise HTTPException(status_code=413, detail="The email is too long")
    _use_one_analysis(login)
    try:
        revised = await _with_model(refine(body.email, body.instruction), "The model could not rewrite this email")
    except RefineRejected as exc:
        raise HTTPException(
            status_code=502, detail="The rewrite dropped one of your questions, so it was not used. Try rephrasing."
        ) from exc
    return RefineResponse(email=revised)
