import pytest

from app.pipeline import run


@pytest.fixture(autouse=True)
def no_real_wording_call(monkeypatch):
    """Tests never call the model. Individual tests replace this stub when they need wording."""

    async def no_wording(text, template, unclear):
        return {}

    async def no_conflicts(text, verified, threshold):
        return []

    monkeypatch.setattr(run, "word_questions", no_wording)
    monkeypatch.setattr(run, "detect_contradictions", no_conflicts)


@pytest.fixture(autouse=True)
def login_not_required(monkeypatch):
    """Most tests are about the analysis, not login: skip the check unless a test asks for it."""
    from app.auth import require_login
    from app.main import app

    app.dependency_overrides[require_login] = lambda: None
    yield
    app.dependency_overrides.pop(require_login, None)
