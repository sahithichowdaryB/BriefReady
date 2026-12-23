"""Step 4 · Gap analysis (backend).

Missing = the template's fields minus the fields with verified evidence.
Absence is computed here, never asked of the model.
"""

from app.schemas.brief import Template


def missing_fields(template: Template, filled: set[str]) -> list[str]:
    return [f.id for f in template.fields if f.id not in filled]
