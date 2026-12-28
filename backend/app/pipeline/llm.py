"""Thin wrapper around the Claude API for structured extraction.

The primary model (Haiku) handles every call. If it returns no valid output
(a refusal, a truncated response or output that fails validation), the same
request is retried once on the fallback model (Sonnet).
"""

import logging
from functools import lru_cache
from typing import TypeVar

import anthropic
from pydantic import BaseModel, ValidationError

from app.config import get_settings

log = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


class LLMError(RuntimeError):
    """Neither model produced a valid structured response."""


@lru_cache
def get_client() -> anthropic.AsyncAnthropic:
    return anthropic.AsyncAnthropic(timeout=get_settings().llm_timeout_seconds, max_retries=1)


async def _parse_once(model: str, system: str, user: str, schema: type[T]) -> T | None:
    settings = get_settings()
    response = await get_client().messages.parse(
        model=model,
        max_tokens=settings.llm_max_tokens,
        system=system,
        messages=[{"role": "user", "content": user}],
        output_format=schema,
    )
    if response.stop_reason in ("refusal", "max_tokens"):
        log.warning("model %s stopped with %s", model, response.stop_reason)
        return None
    return response.parsed_output


async def parse(system: str, user: str, schema: type[T]) -> T:
    settings = get_settings()
    for model in (settings.llm_model, settings.llm_fallback_model):
        try:
            result = await _parse_once(model, system, user, schema)
        except ValidationError as exc:
            log.warning("model %s returned invalid output: %s", model, exc)
            result = None
        if result is not None:
            return result
    raise LLMError("No model returned a valid structured response")
