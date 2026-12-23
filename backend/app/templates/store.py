"""Templates from the database.

Each user has their own set: a copy of the starter templates made the first time they
sign in, plus any they write. The backend reads them with the signed-in user's own
token, so row-level security means each person only ever gets their own. No service
key is involved.

Without Supabase, or before the tables exist, the built-in files are used instead.
"""

import logging

import httpx
from pydantic import ValidationError

from app.config import get_settings
from app.schemas.brief import Template
from app.templates import BASE_TEMPLATE_ID, load_templates

log = logging.getLogger(__name__)

TIMEOUT_SECONDS = 5.0
TABLE_MISSING_CODES = {"PGRST205", "42P01"}
# The ids of templates a user wrote themselves (the starter ones are named after what they are).
CUSTOM_PREFIX = "custom_"


class TemplatesUnavailable(RuntimeError):
    """The user's templates could not be read, so analysing against stale ones would be wrong."""


async def fetch_rows(token: str) -> list[dict] | None:
    """The template rows visible to this user; None if the table does not exist yet."""
    settings = get_settings()
    async with httpx.AsyncClient(timeout=TIMEOUT_SECONDS) as client:
        response = await client.get(
            f"{settings.supabase_url.rstrip('/')}/rest/v1/templates",
            params={"select": "slug,name,description,fields"},
            headers={"apikey": settings.supabase_publishable_key, "Authorization": f"Bearer {token}"},
        )
    if response.status_code == 200:
        return response.json()
    try:
        code = response.json().get("code")
    except ValueError:
        code = None
    if response.status_code == 404 and code in TABLE_MISSING_CODES:
        return None
    raise httpx.HTTPStatusError(
        f"Unexpected status {response.status_code} reading templates", request=response.request, response=response
    )


def _order(row: dict) -> tuple:
    # Starter templates first, the general fallback after them, then ones the user wrote, each by name.
    slug = row.get("slug", "")
    return (slug.startswith(CUSTOM_PREFIX), slug == BASE_TEMPLATE_ID, row.get("name", "").lower())


async def templates_for(token: str | None) -> dict[str, Template]:
    """Every template this user can analyse against, keyed by id."""
    builtins = load_templates()
    if not (get_settings().supabase_url and token):
        return builtins

    try:
        rows = await fetch_rows(token)
    except httpx.HTTPError as exc:
        log.warning("Could not read templates from Supabase: %s", exc)
        raise TemplatesUnavailable("Could not load your templates") from exc

    if not rows:
        log.warning("No templates in the database (table missing, or this user is not set up yet); using the built-in ones")
        return builtins

    templates: dict[str, Template] = {}
    for row in sorted(rows, key=_order):
        try:
            template = Template(
                id=row["slug"], name=row["name"], description=row["description"], fields=row["fields"]
            )
        except (KeyError, ValidationError):
            log.warning("Skipping an invalid template row: %s", row.get("slug"))
            continue
        templates[template.id] = template

    # The fallback must always exist, whatever has been done to the table.
    templates.setdefault(BASE_TEMPLATE_ID, builtins[BASE_TEMPLATE_ID])
    return templates
