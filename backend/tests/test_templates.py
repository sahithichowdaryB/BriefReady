import pytest

from app.templates import BASE_TEMPLATE_ID, get_template, load_templates

BASE_IDS = [f.id for f in load_templates()[BASE_TEMPLATE_ID].fields]


def test_built_in_templates_are_loaded():
    assert set(load_templates()) == {"general", "web_application", "ecommerce_store", "marketing_website"}


@pytest.mark.parametrize("template_id", list(load_templates()))
def test_every_template_includes_the_base_checklist(template_id):
    ids = [f.id for f in load_templates()[template_id].fields]
    assert ids[: len(BASE_IDS)] == BASE_IDS
    assert len(ids) == len(set(ids)), "field ids must be unique"


def test_a_template_can_reword_a_base_field():
    general = get_template("general").fields[0]
    web = get_template("web_application").fields[0]
    assert general.id == web.id == "project_type"
    assert "website" in web.question and "website" not in general.question


def test_web_application_keeps_its_eleven_decisions():
    assert len(get_template("web_application").fields) == 11


@pytest.mark.parametrize("template_id", [None, "", "no_such_template"])
def test_unknown_or_missing_template_falls_back_to_general(template_id):
    assert get_template(template_id).id == "general"


def test_general_is_listed_last():
    assert list(load_templates())[-1] == "general"
