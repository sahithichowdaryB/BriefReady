from app.pipeline.gaps import missing_fields
from app.pipeline.validate import validate
from app.schemas.llm import ExtractedRequirement
from app.templates import get_template

SOURCE = (
    "planning to build a website and accessories for our church media presence. "
    "We can go for website. Please let me know how much it would cost etc."
)


def req(field, label, quote, ambiguity=None):
    return ExtractedRequirement(field=field, label=label, summary=quote, quote=quote, ambiguity=ambiguity)


def test_uncited_and_unknown_fields_are_dropped():
    template = get_template("web_application")
    verified = validate(
        [
            req("project_type", "confirmed", "We can go for website"),
            req("budget", "confirmed", "budget of 5000 euros"),  # never said
            req("colour_scheme", "confirmed", "website"),  # not a template field
        ],
        SOURCE,
        template,
        threshold=90,
    )
    assert set(verified) == {"project_type"}
    assert "budget" in missing_fields(template, set(verified))


def test_unclear_wins_when_a_field_has_mixed_labels():
    template = get_template("web_application")
    verified = validate(
        [
            req("core_features", "confirmed", "a website"),
            req("core_features", "unclear", "a website and accessories", "accessories is undefined"),
        ],
        SOURCE,
        template,
        threshold=90,
    )
    assert verified["core_features"].label == "unclear"
    assert verified["core_features"].ambiguities == ["accessories is undefined"]
    assert len(verified["core_features"].evidence) == 2


def test_every_field_is_missing_when_nothing_verifies():
    template = get_template("web_application")
    assert len(missing_fields(template, set())) == len(template.fields) == 11


def test_one_quote_can_fill_two_fields():
    template = get_template("marketing_website")
    source = "Pages:\n- Home\n- Contact (with contact form)\nBudget: $90"
    verified = validate(
        [
            req("core_features", "confirmed", "Home\n- Contact (with contact form)"),
            req("integrations", "confirmed", "Contact (with contact form)"),
            req("integrations", "confirmed", "Contact (with contact form)"),  # repeated: stored once
        ],
        source,
        template,
        threshold=90,
    )
    assert {"core_features", "integrations"} <= set(verified)
    assert len(verified["integrations"].evidence) == 1
    assert "integrations" not in missing_fields(template, set(verified))
