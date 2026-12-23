"""Built-in requirement templates (step 3: template matching).

Every *.json file in this folder is one template. general.json is the base
checklist: its fields apply to every project, so every other template is
merged with it. A specific template lists only what it adds, and may reword a
base field by reusing its id (for example a web-specific "Project type"
question). general is also the fallback when no specific template fits.

These files are the built-in set. With Supabase configured, templates live in the
database instead (see store.py): the built-ins are seeded there and users can add
and change their own. These files remain the fallback and the seed source.
"""

import json
from functools import lru_cache
from pathlib import Path

from app.schemas.brief import Template, TemplateField

_TEMPLATE_DIR = Path(__file__).parent
BASE_TEMPLATE_ID = "general"


def _with_base(base: Template, template: Template) -> Template:
    """Base fields first (reworded where the template overrides them), then the template's own."""
    own = {f.id: f for f in template.fields}
    fields: list[TemplateField] = [own.pop(f.id, f) for f in base.fields]
    fields.extend(own.values())
    return template.model_copy(update={"fields": fields})


@lru_cache
def load_templates() -> dict[str, Template]:
    raw: dict[str, Template] = {}
    for path in sorted(_TEMPLATE_DIR.glob("*.json")):
        template = Template.model_validate(json.loads(path.read_text()))
        raw[template.id] = template

    base = raw.pop(BASE_TEMPLATE_ID)
    # Specific templates first, so the general fallback is listed last.
    templates = {tid: _with_base(base, t) for tid, t in raw.items()}
    templates[BASE_TEMPLATE_ID] = base
    return templates


def get_template(template_id: str | None, templates: dict[str, Template] | None = None) -> Template:
    """Return the named template, or the general fallback if the id is unknown.

    `templates` is the set the user can see; without it, the built-in files are used.
    """
    templates = templates or load_templates()
    return templates.get(template_id or "") or templates.get(BASE_TEMPLATE_ID) or load_templates()[BASE_TEMPLATE_ID]
