"""The short name used for a saved brief and in the email."""

import pytest

from app.pipeline.run import short_topic

TEXT = "I run Greenleaf Bakery and we need a website. We have a member database."


@pytest.mark.parametrize(
    "proposed,expected",
    [
        ("Greenleaf Bakery website", "Greenleaf Bakery website"),
        ("Member database upgrade", "member database upgrade"),
        ("Website refresh", "website refresh"),
    ],
)
def test_a_short_name_is_used_as_it_reads_mid_sentence(proposed, expected):
    assert short_topic(proposed, "website", TEXT) == expected


@pytest.mark.parametrize("proposed", ["", "a very long name with far too many words in it", "Oakwood Bakery website"])
def test_a_missing_long_or_invented_name_falls_back_to_the_project_type(proposed):
    assert short_topic(proposed, "Business website with menu and cake enquiry form", TEXT) == "business website with menu"
