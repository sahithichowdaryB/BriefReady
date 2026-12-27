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


async def main() -> None:
    source = json.loads((LIB / "samples.json").read_text())
    results = {}
    for sample in [*source["samples"], source["seed"]]:
        started = time.perf_counter()
        response = await analyze(sample["text"], load_templates())
        for item in response.items:
            for e in item.evidence:
                assert sample["text"][e.start : e.end], "evidence outside the text"
        results[sample["id"]] = response.model_dump(mode="json")
        print(
            f"{sample['id']}: {time.perf_counter() - started:.1f}s, {response.project_type!r}, {response.template_id}, "
            f"{response.completeness.settled}/{response.completeness.total} settled, {len(response.contradictions)} conflicts"
        )
        for c in response.contradictions:
            print("    conflict:", c.source, [e.quote for e in c.evidence])
    (LIB / "sample-results.json").write_text(json.dumps(results, indent=1, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    asyncio.run(main())
