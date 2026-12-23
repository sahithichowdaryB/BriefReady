from fastapi.testclient import TestClient

from app.main import app
from app.pipeline import run
from app.schemas.llm import ExtractedRequirement, Extraction, Identification

client = TestClient(app)

THREAD = (
    "...planning to build a website and accessories for our church media presence.\n"
    "Maybe you will get an idea how to integrate our project with theirs.\n"
    "We can go for website. Please let me know how much it would cost etc."
)


def test_health():
    assert client.get("/api/health").json() == {"status": "ok"}


def test_templates_lists_web_application():
    ids = [t["id"] for t in client.get("/api/templates").json()]
    assert "web_application" in ids


def test_analyze_builds_a_cited_brief(monkeypatch):
    async def fake_identify(text, templates):
        return Identification(
            template_id="web_application", project_type="website", objective="Church media presence"
        )

    async def fake_extract(text, template):
        return Extraction(
            requirements=[
                ExtractedRequirement(
                    field="project_type", label="confirmed", summary="A website", quote="We can go for website"
                ),
                ExtractedRequirement(
                    field="core_features",
                    label="unclear",
                    summary="Website and accessories",
                    quote="a website and accessories",
                    ambiguity="'accessories' names nothing specific",
                ),
                ExtractedRequirement(
                    field="budget", label="confirmed", summary="Invented", quote="budget is 2000"
                ),
            ]
        )

    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)

    res = client.post("/api/analyze", json={"text": THREAD})
    assert res.status_code == 200
    body = res.json()

    labels = {i["field"]: i["label"] for i in body["items"]}
    assert labels["project_type"] == "confirmed"
    assert labels["core_features"] == "unclear"
    assert labels["budget"] == "missing"  # the invented quote was refused
    assert body["completeness"] == {"settled": 1, "total": 11}
    assert body["template_name"] == "Web application"

    project_type = next(i for i in body["items"] if i["field"] == "project_type")
    ev = project_type["evidence"][0]
    assert THREAD[ev["start"] : ev["end"]] == "We can go for website"
    assert project_type["question"] is None


def test_analyze_rejects_empty_text():
    assert client.post("/api/analyze", json={"text": ""}).status_code == 422


def test_analyze_rejects_unknown_template():
    res = client.post("/api/analyze", json={"text": "hi", "template_id": "nope"})
    assert res.status_code == 404


def test_unmatched_project_type_falls_back_to_general(monkeypatch):
    async def fake_identify(text, templates):
        return Identification(template_id="logo_design", project_type="logo", objective="A new logo")

    async def fake_extract(text, template):
        return Extraction(requirements=[])

    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)

    body = client.post("/api/analyze", json={"text": "We need a logo."}).json()
    assert body["template_id"] == "general"
    assert body["completeness"] == {"settled": 0, "total": 6}
    assert all(i["label"] == "missing" for i in body["items"])


def test_join_sentences_avoids_doubled_punctuation():
    assert run.join_sentences(["Login is wanted.", "Reminders too"]) == "Login is wanted. Reminders too."
    assert run.join_sentences(["Is it required?", " "]) == "Is it required?"


def _stub_pipeline(monkeypatch, client_name):
    async def fake_identify(text, templates):
        return Identification(
            template_id="web_application", project_type="member database", objective="x", client_name=client_name
        )

    async def fake_extract(text, template):
        return Extraction(
            requirements=[
                ExtractedRequirement(
                    field="core_features",
                    label="unclear",
                    summary="Website and accessories",
                    quote="a website and accessories",
                    ambiguity="'accessories' names nothing specific",
                )
            ]
        )

    monkeypatch.setattr(run, "identify", fake_identify)
    monkeypatch.setattr(run, "extract", fake_extract)


def test_unclear_items_get_the_client_ready_question(monkeypatch):
    _stub_pipeline(monkeypatch, client_name=None)
    seen = {}

    async def fake_wording(text, template, unclear):
        seen["fields"] = [e.field for e in unclear]
        return {"core_features": "You mentioned accessories. What would they include?"}

    monkeypatch.setattr(run, "word_questions", fake_wording)

    items = {i["field"]: i for i in client.post("/api/analyze", json={"text": THREAD}).json()["items"]}
    assert seen["fields"] == ["core_features"]  # only unclear items are reworded
    assert items["core_features"]["question"] == "You mentioned accessories. What would they include?"
    assert items["budget"]["question"] == "Do you have a budget range in mind for this?"  # missing: template question


def test_unclear_question_falls_back_to_the_template_when_wording_is_empty(monkeypatch):
    _stub_pipeline(monkeypatch, client_name=None)  # the autouse stub returns no wording

    items = {i["field"]: i for i in client.post("/api/analyze", json={"text": THREAD}).json()["items"]}
    question = items["core_features"]["question"]
    assert question.startswith("What are the main things people should be able to do with it?")
    assert "'accessories' names nothing specific" in question


def test_client_name_is_used_only_when_it_appears_in_the_request(monkeypatch):
    _stub_pipeline(monkeypatch, client_name="Margaret")
    assert client.post("/api/analyze", json={"text": THREAD}).json()["client_name"] is None  # not in THREAD
    assert client.post("/api/analyze", json={"text": THREAD + "\nThanks, Margaret"}).json()["client_name"] == "Margaret"
