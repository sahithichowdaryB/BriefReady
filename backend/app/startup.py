"""Checks made once when the server starts, so a half set up database is reported in the server log,
where whoever runs the app will see it, and never on a visitor's screen."""

import logging

import httpx

from app.config import Settings

log = logging.getLogger(__name__)

# What to ask for, and the file that creates it.
NEEDED = {
    "briefs?select=id": "supabase/schema.sql",
    "briefs?select=replies": "supabase/briefs_replies.sql",
    "briefs?select=asked": "supabase/briefs_asked.sql",
    "client_links?select=id": "supabase/client_links.sql",
    "templates?select=id": "supabase/templates.sql",
    "pdf_templates?select=id": "supabase/pdf_templates.sql",
    "fun_facts?select=id": "supabase/fun_facts.sql",
}


async def check_database(settings: Settings, client: httpx.AsyncClient | None = None) -> list[str]:
    """Log, and return, anything missing. Never raises: a failed check must not stop the server."""
    if not settings.supabase_url:
        return []
    base = settings.supabase_url.rstrip("/")
    headers = {"apikey": settings.supabase_publishable_key}
    problems: list[str] = []
    own = client is None
    client = client or httpx.AsyncClient(timeout=5.0)
    try:
        for query, file in NEEDED.items():
            response = await client.get(f"{base}/rest/v1/{query}&limit=0", headers=headers)
            code = response.json().get("code") if response.status_code >= 400 else None
            # Undefined column, undefined table (from Postgres, or from the REST layer's own cache).
            if code in ("42703", "42P01", "PGRST205"):
                problems.append(f"The database is out of date: run {file} in the Supabase SQL Editor.")
        auth = (await client.get(f"{base}/auth/v1/settings", headers=headers)).json()
        if not auth.get("external", {}).get("anonymous_users"):
            problems.append("The demo button will not work: allow anonymous sign-ins in Supabase (see supabase/demo_login.sql).")
    except Exception:
        log.warning("Could not check the database setup", exc_info=True)
    finally:
        if own:
            await client.aclose()
    for problem in problems:
        log.error(problem)
    return problems
