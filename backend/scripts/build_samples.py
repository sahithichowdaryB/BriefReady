"""Run the real pipeline on the demo's sample requests and keep the results.

The demo seeds each new workspace with one of these, and offers the others, clearly labelled as
prepared samples, when the model cannot be reached. They are real pipeline output: every quote in
them passed the same word-for-word check as any other. Run from backend/ after changing a sample or
the pipeline (it calls the model, so it costs a little):

    python -m scripts.build_samples
"""

import asyncio
import json
import time
from pathlib import Path

from app.pipeline.run import analyze
from app.templates import load_templates

LIB = Path(__file__).resolve().parents[2] / "frontend" / "src" / "lib"


async def build(sample: dict) -> dict:
    text = sample.get("redacted", sample["text"])  # what the browser would send
    started = time.perf_counter()
    response = await analyze(text, load_templates())
    for item in response.items:
        for e in item.evidence:
            assert text[e.start : e.end] == e.quote, "a quote is not where its position says"
    print(
        f"{sample['id']}: {time.perf_counter() - started:.1f}s, {response.project_type!r}, {response.template_id}, "
        f"{response.completeness.settled}/{response.completeness.total} settled",
        *(f"\n    {c.kind} ({c.source}): {[e.quote for e in c.evidence]}" for c in response.contradictions),
        flush=True,
    )
    return response.model_dump(mode="json")


async def main() -> None:
    source = json.loads((LIB / "samples.json").read_text())
    samples = [*source["samples"], source["seed"]]
    built = await asyncio.gather(*(build(s) for s in samples))
    results = {s["id"]: r for s, r in zip(samples, built)}
    (LIB / "sample-results.json").write_text(json.dumps(results, indent=1, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    asyncio.run(main())
