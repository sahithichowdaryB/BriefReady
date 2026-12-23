"""Small text helpers shared by the pipeline steps."""


def join_sentences(parts: list[str]) -> str:
    """Join model-written sentences into one paragraph, each ending in punctuation."""
    cleaned = [p.strip() for p in parts if p.strip()]
    return " ".join(p if p[-1] in ".!?" else f"{p}." for p in cleaned)
