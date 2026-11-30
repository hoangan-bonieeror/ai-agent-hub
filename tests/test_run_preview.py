"""One-line previews that tell runs apart in GET /api/v1/runs."""

from app.api.v1.runs import preview


def test_preview_picks_the_main_text():
    assert preview({"request": "Find a car", "budget_usd": 15000}) == "Find a car"
    assert preview({"topic": "AI Agent Hub", "depth": "deep"}) == "AI Agent Hub"
    assert preview("plain answer") == "plain answer"


def test_preview_strips_markdown_to_one_line():
    text = "### Executive Summary\n\nBuy a **reliable** car.\n\n---\n\n* Use `cash`"
    assert preview({"result": text}) == "Executive Summary Buy a reliable car. Use cash"


def test_preview_shortens_long_text_and_handles_empty_values():
    long = preview({"result": "word " * 100})
    assert long.endswith("…") and len(long) <= 160
    assert preview(None) is None and preview({}) is None
    assert preview({"approved": True}) == '{"approved": true}'
