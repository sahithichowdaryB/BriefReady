"""Run the evaluation.

    python -m evaluation.run --dry-run          what would run and roughly what it would cost; calls nothing
    python -m evaluation.run                    run every request on the real model (this spends credits)
    python -m evaluation.run --only rowing-club,vet-complete
    python -m evaluation.run --limit 3

Run it from the backend/ folder. It needs a working Anthropic key (ANTHROPIC_API_KEY in .env, or `ant auth login`).
The report is written to evaluation/results/.
"""

import argparse
import asyncio
import json
import sys
import time
from datetime import datetime
from pathlib import Path

from app.config import get_settings
from app.templates import load_templates
from evaluation.cases import CASES
from evaluation.report import PRICES, Call, Record, render, summarise, verdict
from evaluation.score import score_case

RESULTS = Path(__file__).parent / "results"

# A rough shape of one analysis: four model calls (identify, extract, wording, conflicts), each sending the request
# plus about 800 tokens of instructions, and answering in about 900 tokens in all.
CALLS_PER_ANALYSIS = 4
OVERHEAD_TOKENS = 800
OUTPUT_TOKENS = 900


def estimate(cases) -> dict:
    tokens_in = sum(CALLS_PER_ANALYSIS * (len(c.text) / 4 + OVERHEAD_TOKENS) for c in cases)
    tokens_out = OUTPUT_TOKENS * len(cases)
    cost = lambda model: tokens_in / 1e6 * PRICES[model][0] + tokens_out / 1e6 * PRICES[model][1]  # noqa: E731
    return {"in": int(tokens_in), "out": int(tokens_out), "primary": cost(get_settings().llm_model), "worst": cost(get_settings().llm_fallback_model)}


def install_spy(calls: list[Call]):
    """Watch every model call (which model, how many tokens, how long) without changing it."""
    import anthropic

    from app.pipeline import llm

    client = anthropic.AsyncAnthropic()
    messages = client.messages
    original = messages.parse

    async def spy(**kwargs):
        began = time.perf_counter()
        response = await original(**kwargs)
        calls.append(Call(kwargs["model"], response.usage.input_tokens, response.usage.output_tokens, time.perf_counter() - began, response.stop_reason))
        return response

    messages.parse = spy
    llm.get_client.cache_clear()
    llm.get_client = lambda: client


async def run_all(cases) -> list[Record]:
    from app.pipeline.run import analyze

    templates = load_templates()
    calls: list[Call] = []
    install_spy(calls)
    records: list[Record] = []
    for n, case in enumerate(cases, 1):
        calls.clear()
        record = Record(case=case)
        began = time.perf_counter()
        try:
            record.analysis = await analyze(case.text, templates, None)
            record.score = score_case(case, record.analysis)
        except Exception as e:  # noqa: BLE001 - one failed request must not stop the rest
            record.error = f"{type(e).__name__}: {e}"[:300]
        record.seconds = time.perf_counter() - began
        record.calls = list(calls)
        records.append(record)
        state = "FAILED" if record.error else ("ok" if not record.score.problems else f"{len(record.score.problems)} to look at")
        print(f"  [{n:>2}/{len(cases)}] {case.id:<28} {record.seconds:5.1f}s  {state}", flush=True)
    return records


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="show the plan and the estimated cost, and call nothing")
    parser.add_argument("--only", help="comma-separated request ids")
    parser.add_argument("--limit", type=int, help="run only the first N requests")
    args = parser.parse_args()

    cases = [c for c in CASES if not args.only or c.id in args.only.split(",")]
    if args.limit:
        cases = cases[: args.limit]
    if not cases:
        print("No requests match.")
        return 2

    settings = get_settings()
    est = estimate(cases)
    print(f"{len(cases)} requests, models: {settings.llm_model} (then {settings.llm_fallback_model} if it fails)")
    print(f"Estimated: about {est['in']:,} tokens in and {est['out']:,} out.")
    print(f"           about ${est['primary']:.2f} if the first model handles everything, at most about ${est['worst']:.2f} if every call used the stronger one.")
    if args.dry_run:
        print("\nDry run: nothing was sent.")
        for c in cases:
            print(f"  {c.id:<28} {len(c.text):>5} chars   {len(c.settled)} settled, {len(c.open)} open, {len(c.missing)} missing, {len(c.conflicts)} conflicts planted")
        return 0

    print("\nRunning on the real model...\n")
    records = asyncio.run(run_all(cases))
    totals = summarise(records, settings.llm_fallback_model)
    RESULTS.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    report = render(records, totals, f"{settings.llm_model} / {settings.llm_fallback_model}")
    (RESULTS / f"{stamp}.md").write_text(report)
    (RESULTS / f"{stamp}.json").write_text(
        json.dumps({"totals": totals, "cases": [{"id": r.case.id, "error": r.error, "problems": r.score.problems if r.score else None, "seconds": r.seconds} for r in records]}, indent=2)
    )
    ok, why = verdict(totals)
    print(f"\nVerdict: {'PASS' if ok else 'NOT YET'}")
    for w in why:
        print(f"  - {w}")
    print(f"Invented confirmations: {totals['false_confirmed']} of {totals['n_open_or_missing']}.  Cost: ${totals['cost']:.3f}.")
    print(f"Report: {RESULTS / (stamp + '.md')}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
