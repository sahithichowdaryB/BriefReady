import asyncio

import anthropic

from app.pipeline import wording
from app.pipeline.llm import LLMError
from app.pipeline.validate import VerifiedField
from app.schemas.brief import Evidence
from app.schemas.llm import ClientQuestion, Wording
from app.templates import get_template

TEMPLATE = get_template("web_application")
UNCLEAR = [
    VerifiedField(
        field="budget",
        label="unclear",
        summaries=["Wants it cheap"],
        ambiguities=["No amount given"],
        evidence=[Evidence(quote="can't be too expensive", start=0, end=22, score=100)],
    )
]


def run_wording(monkeypatch, result):
    async def fake_parse(system, user, schema):
        if isinstance(result, Exception):
            raise result
        return result

    monkeypatch.setattr(wording, "parse", fake_parse)
    return asyncio.run(wording.word_questions("text", TEMPLATE, UNCLEAR))


def test_nothing_unclear_makes_no_model_call(monkeypatch):
    async def boom(*args):
        raise AssertionError("model must not be called")

    monkeypatch.setattr(wording, "parse", boom)
    assert asyncio.run(wording.word_questions("text", TEMPLATE, [])) == {}


def test_only_known_unclear_fields_and_sane_questions_are_kept(monkeypatch):
    result = Wording(
        questions=[
            ClientQuestion(field="budget", question="  What budget do you have in mind?  "),
            ClientQuestion(field="budget", question="A second question for the same field"),
            ClientQuestion(field="deadline", question="Not an unclear field"),
            ClientQuestion(field="hosting", question="x" * 500),
        ]
    )
    assert run_wording(monkeypatch, result) == {"budget": "What budget do you have in mind?"}


def test_model_failure_falls_back_to_no_wording(monkeypatch):
    assert run_wording(monkeypatch, LLMError("no output")) == {}
    api_error = anthropic.APIConnectionError(request=None)
    assert run_wording(monkeypatch, api_error) == {}
