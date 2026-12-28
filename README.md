# BriefReady

**Paste a client's own words and get a brief that separates what they confirmed from what they never said, without inventing the difference.**

**Live app:** http://13.53.136.63/

![A brief in BriefReady: the client's request with highlighted quotes on the left, the draft brief with Confirmed and Unclear labels on the right](docs/screenshot.png)

## 60-second judge guide

No account and nothing to type.

1. Press **Try the demo**. You get a private workspace of your own.
2. A sample that contradicts itself is already filled in (there are also a clear one, a vague one and a rushed one with contact details to hide).
3. Press **Analyse**. A live analysis usually takes 5 to 15 seconds.
4. Click an item in the draft brief: its source words light up in the request. Green is Confirmed, yellow is Unclear.
5. Scroll to the conflict ("no one logs in" against "members log in") and the risk (a fixed date with undecided content).
6. Read the drafted email, press **Record that I asked** beside **Copy email**, then **Record**. The status becomes **Waiting for reply**.
7. Open **Saved briefs**: your brief is there with the same status, next to a ready-made example brief.

### Try every feature

Each brief opens with a **Things to try** list. Its buttons take you to a feature, and **Try a sample** fills the box there, so you never need text of your own. Items are ticked once you have used them.

| Feature | Sample to use |
|---|---|
| Voice input | **Try a sample recording**: a made-up client call, transcribed live |
| Reword the email | **Shorter**, **Friendlier** or **More formal**, then **Refine** |
| Client link | Press **Create client link**, then **Open the client's page**, **Fill in sample answers** and **Send answers**. Back on the brief, press **Match to open decisions**, then **Apply** |
| Client's reply | A reply that settles everything, or a vague one that should settle nothing |
| New request from the client | A message asking for extras, or one that stays within the brief and should not be flagged |
| Hidden contact details and "in 3 weeks" turned into a date | **A rushed message with contact details** |
| Save as PDF, Saved briefs, Templates | Nothing needed |

Trying everything uses about 6 of the 30 AI requests each session has per day.

If live analysis is unavailable, an unchanged sample shows a result prepared earlier, under a banner that says so. The sample recording falls back to an earlier transcript in the same way.

## Results

Run on 27 December 2026 against the real models (Claude Haiku 5.5, Sonnet 5.5 as fallback): **27 made-up client requests** whose right answers are known by construction, scored by code with no model judging a model. Full output: [run 5](backend/evaluation/reports/2026-12-27-run5.md).

| Measure | Result |
|---|---|
| **Invented confirmations** (not settled by the request, yet marked Confirmed) | **0 of 92** |
| Stated facts found | 47 of 48 (98%) |
| Quote supports the fact | 47 of 47 |
| Never-mentioned decisions left Missing | 92 of 92 |
| Mentioned decisions not left Missing | 9 of 10 |
| Right template | 21 of 21 |
| Planted conflicts and risks found | 7 of 8 |
| False conflict alarms | 1, across 15 requests with nothing contradictory |
| Time per request | median 5.3 s, slowest 14.2 s |
| Cost of the whole run | about $0.030 |

**Known failures in this run**

- Undecided online shop: the project type is stated but was not Confirmed, and one false conflict was reported.
- Two people who disagree about booking: booking is recorded under other decisions, but "pages and sections" is left Missing although the test expects it to be mentioned.
- One of the eight planted conflicts or risks was not reported.

**Read these figures with care.** The analysis was adjusted on this same day in response to what the set showed: the conflict rules after [run 1](backend/evaluation/reports/2026-12-27-run1.md) and [run 2](backend/evaluation/reports/2026-12-27-run2.md), and four rules about project type, reused content and website versus web application after [run 3](backend/evaluation/reports/2026-12-27-run3.md) and [run 4](backend/evaluation/reports/2026-12-27-run4.md). Eight requests were added to test those four rules. So expect worse on unseen requests. Results also vary between runs: conflicts found ranged from 6 to 8 of 8, partly because of rule changes. Invented confirmations were 0 in all five runs. The requests were written for this test; they are not real client messages.

## How it works

### The problem

Clients write requests, not specifications. A real first approach looked like this:

> "We have this member database, we want to upgrade it — how do you do it and what's the cost?"

You cannot quote on that sentence. It leaves out what holds the data now (Excel, Access, paper), how many records there are, what "upgrade" means, who supplies the data, when it is needed and what the budget is. In the real six-week thread behind this example, only one of eleven decisions a web project needs was ever settled: that it would be a website.

**Why the gap persists**

- **The client has a goal, not a spec.** They describe the outcome they want. They cannot list the decisions it implies, because nobody has told them what those decisions are.
- **The freelancer is quoting.** Asking twenty questions before a quote can cost them the job, so the gaps get absorbed as assumptions.
- **Nobody owns the brief.** Solo freelancers have no account manager, no CRM and no formal intake step. The decision to start work usually happens inside a chat thread.
- **Naive AI tools make it worse.** Existing tools (Briefance, ScopePilot, BriefPilot, Taskade, Briefly) all produce a brief that *looks* complete. When they fill gaps silently, a guess becomes a document both sides believe was agreed.

**Evidence**

- **55%** of freelancers name unclear requirements and briefs as their most common project-communication challenge, ahead of delayed responses at 47%. *(freelancermap Freelancer Study 2026, DACH, supplied by the publisher with permission to cite.)*
- **9%** have turned down a project outright because of insufficient project information. *(Same source.)*
- The publisher confirmed that no data exists on *which* project details clients most often leave out.

**What makes BriefReady different:** it refuses to assert anything the client did not say. The brief it produces is *traceable* rather than complete-looking. A line without a source quote cannot exist in it.

#### Target users

- **Primary:** solo freelance web developers and designers, and studios of two to five people, whose inbound work arrives by email, WhatsApp and platform messages.
- **Secondary:** the client, usually a small-business owner. They are not evasive, just unaware of which decisions a builder needs before quoting. They benefit from a short, specific list of questions.

**Scope:** BriefReady covers project intake only. It is not a proposal generator, a CRM or a contract tool.

### Core concept: three labels, one rule each

| Label | Meaning | Rule |
|---|---|---|
| **Confirmed** | Stated in the request | Cannot exist without a verbatim quote, highlighted in the original request. |
| **Unclear** | Said, but not settled | Quoted, with the ambiguity named. For example, "upgrade it" names a change without defining one. |
| **Missing** | Never addressed | A decision the template expects that the request never touches. It becomes a question. |

**Templates** make "Missing" something the system computes rather than a judgement call. A template is the set of decisions a given project type requires. Every template builds on a **general checklist** (project type, core features, definition of done, who supplies content, deadline, budget) that applies to any client project. Built-in templates for web applications, e-commerce stores and marketing websites add the decisions specific to that kind of work. When no specific template fits, the request is checked against the general checklist and the brief says so. The primary template, **Web application**, has eleven decisions:

1. Project type
2. Core features
3. Existing system
4. Record volume
5. User roles
6. Definition of done
7. Who supplies content
8. Deadline
9. Budget range
10. Hosting and domain
11. Maintenance

The brief and the deliverables checklist are built **from Confirmed items only**.

### How absence is proved

A model can tell you what a request *contains*. It cannot reliably tell you what the request *omits*: when asked, it invents. So BriefReady never asks the model what is missing:

- **Absence is computed** as a set difference between the template's categories and the categories the model extracted.
- **Presence is verified in code.** Every quote the model returns must actually appear in the client's text.
- Anything that fails either check becomes **Missing**: a question, not a claim.

#### Classification pipeline

BriefReady uses a fixed pipeline rather than an agent, because reproducibility and auditability are the product. The order of steps never changes (the model's wording and judgement can vary between runs), and each step's output is validated before the next step runs.

| # | Step | Runs in | What it does |
|---|---|---|---|
| 1 | Project identification | LLM | Identifies the project type and the client's underlying objective. |
| 2 | Requirement extraction | LLM | Pulls out explicitly stated requirements, each with the original phrase that carries it and the template field it fills. |
| 3 | Template matching | Backend | Retrieves the requirement checklist for the identified project type (built-in or freelancer-authored). |
| 4 | Gap analysis | Backend | Template categories minus the categories filled in step 2. Absence is computed, never asked for. |
| 5 | Priority assignment | Backend | Takes Critical, Important or Optional from the default priority on each template field. (The question wording and the contradiction check are separate model calls.) |
| 6 | Backend validation | Backend | Drops requirements for fields not in the template and any whose quote fails span verification, and merges several requirements for one field (if any is unclear, the field stays unclear). Rejects anything the client did not say. |
| 7 | Generate editable brief | Backend | Returns the confirmed requirements, the unresolved decisions and the prioritised question list. |

Steps 1 and 2 only *propose*. Step 4 *computes* absence, and step 6 *refuses* anything uncited. One quote may fill more than one field when it answers both. One error survives all of these checks: a correct quote given the wrong label. That is why the review screen puts the source phrase beside every item, so the user can overrule it.

#### Span verification (step 6)

For each Confirmed or Unclear item:

1. Normalise both the quoted span and the source text (case, whitespace, and curly quotes and dashes).
2. Accept the span if it appears in the source as an exact substring.
3. Otherwise compute `rapidfuzz.fuzz.partial_ratio(span, source)` and accept the span if the score is **≥ 90**.
4. If both checks fail, drop the item's claim and mark its category as **Missing**.

If the model refuses, is cut off or returns output that fails schema validation, the request is retried once on Sonnet 5.5. There is no repair step.

#### Data model (outline)

Each brief item carries its own provenance:

```
BriefItem
  field          template category (e.g. "deadline")
  label          confirmed | unclear | missing
  summary        short statement of the requirement (Confirmed/Unclear only)
  evidence       list of verbatim spans from the client's text (none if Missing), each with
                 quote, start/end offsets in the source (used for highlighting) and match score
  ambiguity      why the item is Unclear (Unclear only)
  question       question to send to the client (Unclear/Missing)
  priority       critical | important | optional
  settled_at     timestamp when the item became Confirmed
  relative_dates the client's relative-day words a deadline rests on, if any
  history        list of ProvenanceEvent, append-only

ProvenanceEvent
  at             timestamp
  kind           found | asked | answered | changed | out_of_scope (defined but not used yet: scope checks are kept separately, as dated records in the brief's edits)
  source         which paste, reply or transcript the event came from
  evidence       verbatim span supporting the event, if any
```

Events are only ever appended, so the brief keeps a full, dated record of how each decision was reached.

#### Beyond the first analysis

- **Reconcile:** the client's reply runs through steps 2 and 6 against the saved brief. Only items whose new evidence passes span verification change label, and each change is added as an `answered` event.
- **Client link:** the client can answer on a page instead of by email, with no account ([supabase/client_links.sql](supabase/client_links.sql)). A signed-out visitor can only call two database functions, which need the link's 244-bit random token: one returns the questions, the other stores the answers once. The answers then go through Reconcile. Our own question lines are masked before quotes are checked, so a question can never be quoted as the client's answer.
- **Contradiction detection:** after extraction, the request is checked for conflicts and risks (see [docs/DETAILS.md](docs/DETAILS.md)). Both quotes must pass span verification or the entry is dropped.
- **Scope creep detection:** the new message is read by one model call against the brief's Confirmed items, which proposes requests they do not cover (or that alter them). Every flag's quote must pass span verification against the new message, or it is dropped. Kept checks are dated and shown in the History.
- **Voice input:** the transcript is treated exactly like pasted text, so the same citation rule applies to what was said on a call.

### Demo workspaces and limits

- **Try the demo** uses Supabase anonymous sign-in, so every visitor gets a separate user. Row-level security lets a user read and change only their own rows. A database hook refuses every new account that is not anonymous ([supabase/demo_login.sql](supabase/demo_login.sql)).
- Each new workspace starts with one finished example brief (prepared earlier, and labelled as an example).
- AI requests are limited on the server: 30 per session and 100 per network address per day. The counts are kept in memory, so they reset when the backend restarts and at midnight UTC. A visitor can start new sessions, and a determined one can change address, so also set a spend limit in the Anthropic console.
- If the AI key is missing, the quota is spent, the call times out or the answer is unusable, the user sees a plain message and the detail goes to the server log.

### Tech stack

| Layer | Choice |
|---|---|
| Models | Claude Haiku 5.5, retried once on Sonnet 5.5 if it refuses, is cut off or returns invalid output |
| API | FastAPI (Python), with rapidfuzz for quote matching |
| Frontend | React, Vite, Tailwind CSS |
| Sign-in and storage | Supabase (Postgres with row-level security) |
| Voice input (optional) | Whisper on Groq |
| Hosting | Docker on AWS |

### Privacy, security and human oversight

- **Redaction first.** Redaction happens in the browser before anything reaches the model. With Supabase configured, every analysis is saved automatically to the visitor's own workspace (row-level security keeps it private) and can be deleted; without it, nothing is stored.
- **Three named data processors:** Anthropic for extraction (API inputs are not used for training), Supabase for storage and AWS for hosting. Voice input adds one more: Groq, which transcribes the audio (Whisper). Data is minimised, and saved briefs can be deleted from the app.
- **Human oversight by construction.** Every field is editable, and nothing is sent to a client automatically.
- **Transparency.** Each label states its reason and shows the matched phrase.
- **Limits are stated in the product.** At export, the interface says that a draft brief is not a contract and not legal advice.
- **Security:** Supabase row-level security, TLS in transit, secrets kept in environment variables and never in the repository, input sanitisation, no personal data in URLs or query strings, and no brief made shareable without a deliberate action by the user.

Every feature is described in [docs/DETAILS.md](docs/DETAILS.md), and [EXAMPLES.md](EXAMPLES.md) has more requests to try.

## What is not built

**Next on the roadmap**

1. An evaluation on real, hand-labelled job-board postings. Today's test requests are made up.
2. Rate-limit counts that survive a restart, and automatic clean-up of old demo accounts.

**Not built, and not planned for this entry**

- Sending email: you copy the draft (or the client link) and send it yourself, and you record that you did.
- Creating new accounts. Only the demo and existing accounts can sign in.
- Proposals, contracts, a CRM or integrations. BriefReady covers project intake only.
- An editor for PDF layouts.

**Known limits:** tested in Chromium only; the sample requests and interface are in English; a correct quote can still be given the wrong label, which is why the source words sit beside every item.

## Setup

```
backend/     FastAPI app (app/), tests/, evaluation/
frontend/    React app (src/), scripts/
supabase/    SQL files to run once in the Supabase SQL Editor
docs/        feature details and screenshot
```

### 1. Supabase

Needed for the demo button, sign-in and saved briefs. Without it the app opens straight to the paste box and stores nothing.

1. Create a free project. In the SQL Editor, run these once each, in this order: [schema.sql](supabase/schema.sql), [templates.sql](supabase/templates.sql), [pdf_templates.sql](supabase/pdf_templates.sql), [fun_facts.sql](supabase/fun_facts.sql), [briefs_replies.sql](supabase/briefs_replies.sql), [briefs_asked.sql](supabase/briefs_asked.sql), [client_links.sql](supabase/client_links.sql), [demo_login.sql](supabase/demo_login.sql).
2. Authentication, Sign In / Providers: turn **Allow anonymous sign-ins** on. Leave **Allow new users to sign up** on: turning it off also blocks the demo.
3. Authentication, Auth Hooks: add **Before User Created**, type Postgres function, `public.allow_only_anonymous_signups`. This is what blocks email sign-up.
4. Authentication, URL Configuration: add the app's address followed by `/**` (for password reset).

Updating an existing project: run `briefs_replies.sql`, `briefs_asked.sql`, `client_links.sql` and `demo_login.sql` if you have not, run `pdf_templates.sql` again for the current built-in layout, then do steps 2 and 3. The backend logs a warning at start-up for anything still missing.

### 2. Environment

```bash
cp .env.example .env
```

Set `ANTHROPIC_API_KEY`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. The two Supabase values are public by design; the service role key is not used and should not be there. `.env.example` lists the optional settings (limits, voice input, support page). Behind a load balancer or CDN, raise `TRUSTED_PROXY_HOPS` by one for each.

### 3. Run

```bash
docker compose up -d --build     # then open http://localhost:8080
```

The Supabase values are built into the frontend, so rebuild after changing them. Use https in production.

For development:

```bash
cd backend
python3.13 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --reload     # http://localhost:8000

cd frontend
npm install && npm run dev                  # http://localhost:5173
```

### Tests

```bash
cd backend && .venv/bin/pytest
cd frontend && npm test && npm run build && npm run lint
cd frontend && node --env-file=../.env scripts/check-demo-access.mjs   # two demo sessions cannot see each other; client links; email sign-up is refused
cd backend && .venv/bin/python -m evaluation.run                       # real model, costs a few cents
```

The access check creates two demo users of its own and removes their data afterwards.
