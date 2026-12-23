import pytest

from app.templates import seed


@pytest.mark.skipif(not seed.SQL_FILE.exists(), reason="supabase/templates.sql is not part of this checkout")
def test_sql_seed_matches_the_template_files():
    assert seed.current_seed(seed.SQL_FILE.read_text()) == seed.render_seed(), (
        "supabase/templates.sql is out of date: run `python -m app.templates.seed` in backend/"
    )


def test_seed_quotes_apostrophes():
    assert seed._quote("it's") == "'it''s'"
