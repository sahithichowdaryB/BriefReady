import asyncio
import logging

import anthropic
from fastapi import APIRouter, Depends, HTTPException, Request

from app.auth import Login, require_login
from app.config import get_settings
from app.pipeline.llm import LLMError
from app.pipeline.reconcile import reconcile
from app.pipeline.refine import RefineRejected, refine
from app.pipeline.run import analyze
from app.pipeline.scope import check_scope
from app.ratelimit import limiter
from app.schemas.brief import (
    AnalyzeRequest,
    AnalyzeResponse,
    ReconcileRequest,
    ReconcileResponse,
    RefineRequest,
    RefineResponse,
    ScopeRequest,
    ScopeResponse,
    Template,
    TranscriptionJob,
    TranscriptionProgress,
)
from app.templates import load_templates
from app.templates.store import TemplatesUnavailable, templates_for
from app.transcribe import Transcriber, TranscriptionError, UnknownJob, get_transcriber

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


@router.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/templates", response_model=list[Template])
async def list_templates() -> list[Template]:
    return list(load_templates().values())


def client_ip(request: Request) -> str:
    """The caller's address. Only the entries our own proxies appended to X-Forwarded-For are believed:
    anything to the left of them was written by the caller."""
    hops = get_settings().trusted_proxy_hops
    forwarded = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
    if hops > 0 and len(forwarded) >= hops:
        return forwarded[-hops]
    return request.client.host if request.client else "unknown"


def _use_one_analysis(login: Login | None, request: Request) -> None:
    """Count this call against the session's and the address's daily limits, or refuse it.
    Counted only once the request is known to be valid."""
    settings = get_settings()
    wanted = [(f"ip:{client_ip(request)}", settings.ip_daily_analysis_limit)]
    if login:
        wanted.insert(0, (f"user:{login.user_id}", settings.daily_analysis_limit))
    claims = limiter.claim_all(wanted)
    refused = [c for c in claims if not c.allowed]
    if not refused:
        return
    claim = refused[0]
    who = "You have" if login and not claims[0].allowed else "Your network has"
    raise HTTPException(
        status_code=429,
        detail=f"{who} used all {claim.limit} analyses allowed today. The limit resets at midnight UTC.",
        headers={"Retry-After": str(claim.retry_after)},
    )


UNAVAILABLE = "Live analysis is not available right now. Please try again later."


async def _with_model(call, failure: str):
    """Run a model-backed step, turning each way it can fail into a plain HTTP answer.

    What went wrong is logged here; the caller is only told what they can do about it.
    """
    try:
        return await asyncio.wait_for(call, get_settings().request_timeout_seconds)
    except (TimeoutError, anthropic.APITimeoutError) as exc:
        log.warning("The model did not answer in time")
        raise HTTPException(status_code=504, detail="This took too long. Please try again.") from exc
    except LLMError as exc:
        log.warning("Neither model returned a usable answer")
        raise HTTPException(status_code=502, detail=f"{failure}. Please try again.") from exc
    except anthropic.RateLimitError as exc:
        log.error("Claude API rate limit or quota reached: %s", exc)
        raise HTTPException(status_code=503, detail="Live analysis is busy right now. Please try again in a few minutes.") from exc
    except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as exc:
        log.error("Claude API credentials are invalid or not allowed: %s", exc)
        raise HTTPException(status_code=503, detail=UNAVAILABLE) from exc
    except anthropic.APIError as exc:
        # A spent credit balance arrives here too, as a 400.
        log.exception("Claude API call failed")
        raise HTTPException(status_code=502, detail=UNAVAILABLE) from exc
    except (anthropic.AnthropicError, TypeError) as exc:
        # With no API key at all the SDK raises its own credentials error, or a TypeError, before any request.
        if isinstance(exc, TypeError) and "authentication" not in str(exc).lower():
            raise
        log.error("No Claude API credentials: set ANTHROPIC_API_KEY. %s", exc)
        raise HTTPException(status_code=503, detail=UNAVAILABLE) from exc


async def _templates(login: Login | None) -> dict[str, Template]:
    try:
        return await templates_for(login.token if login else None)
    except TemplatesUnavailable as exc:
        raise HTTPException(status_code=503, detail="Could not load your templates. Please try again.") from exc


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_request(body: AnalyzeRequest, request: Request, login: Login | None = Depends(require_login)) -> AnalyzeResponse:
    if len(body.text) > get_settings().max_input_chars:
        raise HTTPException(status_code=413, detail="Request text is too long")
    templates = await _templates(login)
    if body.template_id and body.template_id not in templates:
        raise HTTPException(status_code=404, detail="Unknown template")

    _use_one_analysis(login, request)
    return await _with_model(analyze(body.text, templates, body.template_id), "The model could not analyse this request")


@router.post("/reconcile", response_model=ReconcileResponse)
async def reconcile_reply(body: ReconcileRequest, request: Request, login: Login | None = Depends(require_login)) -> ReconcileResponse:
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

    _use_one_analysis(login, request)
    answers = await _with_model(
        reconcile(body.text, template, open_fields, get_settings().span_match_threshold, body.our_lines),
        "The model could not read this reply",
    )
    return ReconcileResponse(answers=answers)


@router.post("/scope", response_model=ScopeResponse)
async def scope_check(body: ScopeRequest, request: Request, login: Login | None = Depends(require_login)) -> ScopeResponse:
    """Compare a later message from the client with the agreed items. Proposes flags; changes nothing."""
    if len(body.text) > get_settings().max_input_chars:
        raise HTTPException(status_code=413, detail="The message is too long")
    templates = await _templates(login)
    template = templates.get(body.template_id)
    if template is None:
        raise HTTPException(status_code=404, detail="Unknown template")

    known = {f.id for f in template.fields}
    agreed = [a for a in body.agreed if a.field in known]
    if not agreed:
        return ScopeResponse(flags=[])  # nothing was agreed, so nothing to compare with and no model call

    _use_one_analysis(login, request)
    flags = await _with_model(
        check_scope(body.text, template, agreed, get_settings().span_match_threshold),
        "The model could not read this message",
    )
    return ScopeResponse(flags=flags)


@router.post("/refine", response_model=RefineResponse)
async def refine_email(body: RefineRequest, request: Request, login: Login | None = Depends(require_login)) -> RefineResponse:
    """Reword the clarification email from one instruction. The questions in it must survive."""
    if len(body.email) > get_settings().max_input_chars:
        raise HTTPException(status_code=413, detail="The email is too long")
    _use_one_analysis(login, request)
    try:
        revised = await _with_model(refine(body.email, body.instruction), "The model could not rewrite this email")
    except RefineRejected as exc:
        raise HTTPException(
            status_code=502, detail="The rewrite dropped one of your questions, so it was not used. Try rephrasing."
        ) from exc
    return RefineResponse(email=revised)


def _voice(transcriber: Transcriber | None) -> Transcriber:
    if transcriber is None:
        raise HTTPException(status_code=503, detail="Voice input is not set up on this server")
    return transcriber


@router.post("/transcribe", response_model=TranscriptionJob)
async def start_transcription(
    request: Request,
    format: str,
    login: Login | None = Depends(require_login),
    transcriber: Transcriber | None = Depends(get_transcriber),
) -> TranscriptionJob:
    """Start turning a call recording (the request body, as raw audio) into text. Poll the job it returns."""
    voice = _voice(transcriber)
    extension = format.lower().lstrip(".")
    if extension not in voice.extensions:
        allowed = ", ".join(sorted(voice.extensions))
        raise HTTPException(status_code=415, detail=f"This audio format is not supported. Use {allowed}.")
    limit = get_settings().max_audio_mb * 1024 * 1024
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > limit:
        raise HTTPException(status_code=413, detail=f"The recording is too large. The limit is {get_settings().max_audio_mb} MB.")
    audio = bytearray()
    async for chunk in request.stream():
        audio.extend(chunk)
        if len(audio) > limit:
            raise HTTPException(status_code=413, detail=f"The recording is too large. The limit is {get_settings().max_audio_mb} MB.")
    if not audio:
        raise HTTPException(status_code=400, detail="No audio was received")

    _use_one_analysis(login, request)  # transcribing costs money, so it counts against the day's limit
    owner = login.user_id if login else "anonymous"
    try:
        job_id = await asyncio.to_thread(voice.start, bytes(audio), extension, owner)
    except Exception as exc:
        log.exception("Could not start transcription")
        raise HTTPException(status_code=502, detail="The transcription service is unavailable") from exc
    return TranscriptionJob(job_id=job_id)


@router.get("/transcribe/{job_id}", response_model=TranscriptionProgress)
async def transcription_progress(
    job_id: str,
    login: Login | None = Depends(require_login),
    transcriber: Transcriber | None = Depends(get_transcriber),
) -> TranscriptionProgress:
    """Where a transcription stands. When it is done, the text comes back once and nothing is kept at AWS."""
    voice = _voice(transcriber)
    owner = login.user_id if login else "anonymous"
    try:
        progress = await asyncio.to_thread(voice.poll, job_id, owner)
    except UnknownJob as exc:
        raise HTTPException(status_code=404, detail="This transcription is no longer available. Upload the recording again.") from exc
    except TranscriptionError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:
        log.exception("Could not read transcription progress")
        raise HTTPException(status_code=502, detail="The transcription service is unavailable") from exc
    return TranscriptionProgress(status=progress.status, text=progress.text, detail=progress.detail)
