"""Login check for the analysis API.

The browser sends the Supabase access token of the signed-in user. We ask Supabase
whether it is valid (GET /auth/v1/user), so no signing secret lives in this app and
a revoked or expired session is refused straight away.

When SUPABASE_URL is not set, login is switched off and the API is open: that is
for running the backend without Supabase. Docker and any real deployment set it.
"""

import logging
from dataclasses import dataclass

import httpx
from fastapi import Header, HTTPException

from app.config import get_settings

log = logging.getLogger(__name__)

VERIFY_TIMEOUT_SECONDS = 5.0


@dataclass(frozen=True)
class Login:
    """A signed-in caller: their access token (to read their own data) and who they are."""

    token: str
    user_id: str


async def user_id_for_token(token: str) -> str | None:
    """The user's id if Supabase accepts the token, else None. Raises httpx.HTTPError if Supabase cannot be reached."""
    settings = get_settings()
    async with httpx.AsyncClient(timeout=VERIFY_TIMEOUT_SECONDS) as client:
        response = await client.get(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
            headers={"apikey": settings.supabase_publishable_key, "Authorization": f"Bearer {token}"},
        )
    if response.status_code == 200:
        return response.json().get("id") or None
    if response.status_code in (401, 403):
        return None
    raise httpx.HTTPStatusError(
        f"Unexpected status {response.status_code} from Supabase", request=response.request, response=response
    )


async def require_login(authorization: str | None = Header(default=None)) -> Login | None:
    """FastAPI dependency: refuse the request unless it carries a valid login.

    Returns who is calling (None when login is switched off).
    """
    if not get_settings().supabase_url:
        return None

    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(status_code=401, detail="Please log in to use BriefReady.")

    try:
        user_id = await user_id_for_token(token.strip())
    except httpx.HTTPError as exc:
        log.warning("Could not verify the login with Supabase: %s", exc)
        raise HTTPException(status_code=503, detail="Could not check your login. Please try again.") from exc
    if user_id is None:
        raise HTTPException(status_code=401, detail="Your session has expired. Please log in again.")
    return Login(token=token.strip(), user_id=user_id)
