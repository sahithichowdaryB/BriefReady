from app.pipeline.spans import find_span, normalise

SOURCE = "We can go for website.  Please let me know how\nmuch it would cost etc."


def test_normalise_maps_back_to_original_offsets():
    norm, index = normalise("A\u2019B  \u201cC\u201d")
    assert norm == "a'b \"c\""
    assert len(norm) == len(index)
    assert index[-1] == 7


def test_exact_match_ignores_case_and_whitespace():
    ev = find_span("let me know how much it would cost", SOURCE, threshold=90)
    assert ev is not None
    assert ev.score == 100.0
    assert SOURCE[ev.start : ev.end] == "let me know how\nmuch it would cost"


def test_curly_quotes_match_straight_quotes():
    ev = find_span("we\u2019re upgrading", "Yes, we're upgrading the database", threshold=90)
    assert ev is not None and ev.score == 100.0


def test_small_typo_passes_fuzzy_match():
    ev = find_span("We can go for webiste", SOURCE, threshold=90)
    assert ev is not None
    assert 90 <= ev.score < 100


def test_invented_quote_is_rejected():
    assert find_span("Budget is 5000 euros", SOURCE, threshold=90) is None


def test_empty_quote_is_rejected():
    assert find_span("   ", SOURCE, threshold=90) is None
