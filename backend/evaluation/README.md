# Evaluation

Does the analysis ever **invent** something? This answers that on realistic requests whose right answers are
known by construction, with no model judging another model.

## How it works

Each request in `cases.py` is written with explicit facts and deliberate omissions, so what is true about it is
not a matter of opinion. For every decision of its template it records one of:

- **settled**: the request states it outright. It must come back Confirmed, and the quote behind it must contain
  the words that settle it.
- **open**: the request touches it but does not settle it (a hedge, "not sure", no amount). It must **not** come
  back Confirmed.
- **missing**: the request never mentions it. It must come back Missing.
- **touched**: the request mentions it, so it must not come back Missing.

Anything not listed is left out of the score, because a careful reader could go either way.

Some requests also carry planted contradictions (checked, but a miss is not a failure, since the model judges
them), clean requests (any conflict reported is a false alarm), vague words, and a deadline that is only
"the day after tomorrow" (these last two are fixed by code and must be exact).

## Run it

From the `backend/` folder:

    python -m evaluation.run --dry-run     # the plan and the estimated cost; sends nothing
    python -m evaluation.run               # all requests, on the real model (spends credits)
    python -m evaluation.run --only rowing-club,vet-complete
    python -m evaluation.run --limit 3

It needs a working Anthropic key (`ANTHROPIC_API_KEY` in `.env`). The report goes to `evaluation/results/`
(a `.md` to read, a `.json` to compare over time). Expect roughly two cents on the first model, and at most about
thirty cents even if every call fell back to the stronger one.

## Reading the result

The number that matters is **invented confirmations**: a decision the request does not settle that came back
Confirmed. The bar is **zero**. The report also lists, request by request, exactly what the model said with its
quote, so you can read the real output yourself. Do read it: the scoring can tell you a label is wrong, but only
you can tell whether a question sounds like something you would send.

## Adding a request

Add a `Case` to `cases.py`. `tests/test_evaluation.py` checks, without any model, that every expected word really
is in the request, every decision name is real for the template, and the fixed parts are what you say they are.
Write requests from real clients (with the names removed) when you have them: they are better than anything made up.
