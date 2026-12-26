# BriefReady

**Paste the client's own words. Get a brief that separates what they confirmed from what they never said, and never invents the difference.**

BriefReady is a project-intake tool for freelance web developers and small studios. It takes a raw client request, such as an email, a WhatsApp thread or a platform message, and turns it into a draft brief. Every requirement in the brief is labelled **Confirmed**, **Unclear** or **Missing**, and each label is traced back to the client's exact words.

> Status: in development (Code Warriors 2026, Team Pringles, solo entry).

---

## Getting started

```
BriefReady/
├── backend/            FastAPI app
│   ├── app/
│   │   ├── api/        HTTP routes (/api/health, /api/templates, /api/analyze, /api/reconcile, /api/refine, /api/scope, /api/transcribe)
│   │   ├── pipeline/   the seven pipeline steps, span verification, Claude client
│   │   ├── schemas/    API and model-output schemas
│   │   └── templates/  requirement templates (one JSON file each)
│   └── tests/
├── frontend/           React + Vite + Tailwind app
│   └── src/            components, API client, client-side redaction
└── docker-compose.yml
```

**With Docker**

```bash
cp .env.example .env          # add your ANTHROPIC_API_KEY
docker compose up --build     # open http://localhost:8080
```

**Locally, for development**

```bash
# Backend: http://localhost:8000
cd backend
python3.13 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
ant auth login                # or set ANTHROPIC_API_KEY
.venv/bin/uvicorn app.main:app --reload
.venv/bin/pytest              # run the tests

# Frontend: http://localhost:5173 (forwards /api to the backend)
cd frontend
npm install
npm run dev
```

**Login and saved briefs (optional)**

With Supabase configured, BriefReady opens on a login page and the analysis API refuses requests that carry no valid login. Signed-in users can save briefs and open them later, and keep their own templates. Create a free Supabase project, run [supabase/schema.sql](supabase/schema.sql), [supabase/templates.sql](supabase/templates.sql) and [supabase/pdf_templates.sql](supabase/pdf_templates.sql) once each in its SQL Editor, and add two values to `.env`:

```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Both are public by design; row-level security in the schema is what keeps each user's briefs private. The service role key is never used. In Supabase, enable Email sign-in and add the app's address (for example `http://localhost:5173/**`) under Authentication, URL Configuration. Restart the backend and `npm run dev` after changing `.env`. Leave both values out to run without login.

**Spending limit.** Each signed-in user can run `DAILY_ANALYSIS_LIMIT` analyses per day (default 30, `0` for no cap; resets at midnight UTC). Past that, the API answers 429 with a plain message. The count is kept in memory by the backend, so it resets if the backend restarts; it bounds the cost of one account, it is not billing. It only applies when login is on.

**Password reset.** "Forgot your password?" emails a reset link that opens `/reset-password`, where the user chooses a new password; signed-in users can also pick **Change password** in the profile menu. The link only works if the app's address is in Supabase under Authentication, URL Configuration (the `http://localhost:5173/**` entry covers it in development; add your deployed address too).

**Export.** Every analysis can be taken out of the app without an account: **Save as PDF** (the browser's print dialog, which prints only the brief). The export has the objective, a checklist of the **Confirmed items only** with the client's own words beside each, what is still open (grouped by how much it holds up a quote), and the "not a contract" note. Anything you edited is marked "Edited by you", and an item you confirmed with no client quote is marked "Added by you". Ticking "Include the client's request" appends the redacted request. The export logic is tested with `npm test` in `frontend/`.

**Reconcile.** When the client replies to your questions, paste their reply into the **Client's reply** card. BriefReady matches it against the decisions still open (the reply is redacted in your browser first, like the request) and **proposes** which it answers, each with the client's exact words and the change it would make (for example Unclear → Confirmed). Nothing changes until you tick the answers you want and apply them. The reply goes through the same two steps as the first request: extraction, then the word-for-word check against the reply, so a quote the model cannot find in the reply is dropped. Only decisions that are open can be answered; a reply cannot overturn something already confirmed. An applied reply is kept with the brief, dated, with its answers highlighted, and each answer adds an "answered" entry to that decision's **History**. The original analysis is never changed: replies are layered on top, so **Remove reply** puts everything back exactly, and your own edits still have the last word. Answered decisions drop out of the question list and the email, and the replies appear in both exports. Matching a reply is one model call and counts as one of the day's analyses. Saved replies need a one-time database change: run `supabase/briefs_replies.sql` (and, if you already ran `supabase/pdf_templates.sql`, run it again to add the reply lines to the built-in PDF layout). Until then the brief itself still saves, with a message saying what was left out; the part that could not be stored stays on screen and is saved by the next **Save changes** once the file has been run.

**History view.** Under every brief, a timeline shows its story in date order: when the request was **analysed** (with how many decisions were settled, unclear or missing), when you **asked** the client, when they **replied** (with what changed and their exact words), and when you **changed or dismissed** something yourself. BriefReady never sends email, so it cannot know when you asked: use **Record that I asked** to enter the date you sent your questions and tick the decisions they covered. Each record also shows in that decision's own History, can be removed, and changes no label. Your own edits are dated from now on, and only the last change per decision is kept, so the timeline shows when it was last changed. Edits made before this existed have no date and are listed under "No date recorded". Recorded asks need a one-time database change: run `supabase/briefs_asked.sql`. Until then the brief itself still saves, with a message saying what was left out; the part that could not be stored stays on screen and is saved by the next **Save changes** once the file has been run.

**Voice input.** With `GROQ_API_KEY` set (Whisper on Groq, which has a free tier; create the key at console.groq.com), the paste box gets an **Upload a call** button. The recording (mp3, m4a, mp4, wav, flac, ogg, opus or webm, up to `MAX_AUDIO_MB`, default 25) goes to the backend, which has it transcribed and returns the text to the box for you to read and correct; the browser checks on progress every few seconds. From there it is exactly pasted text: the browser redacts it when you press **Brief**, every quote is checked against it, and the saved brief keeps the redacted transcript as its source text. Audio cannot be redacted before it is transcribed, so the recording reaches Groq as it is. The backend holds it in memory only while it is transcribed, never writes it to disk, and hands the transcript over once. A transcription counts as one of the day's analyses. The free tier has request limits; when they are hit the box says "Voice input is busy right now". `TRANSCRIBE_LANGUAGE` (default `en`) sets the spoken language; leave it empty to detect it. The transcript does not say who spoke, and spoken details such as an email address are redacted only where they come out looking like one.

**Scope check.** On a saved brief, the **New request from the client** card compares a later message with what was agreed. The agreed items are the brief's **Confirmed** items (after any replies and your edits). Paste the message and press **Check scope**: the message is redacted in your browser, one model call reads it against those items, and it proposes what the message asks for that they do not cover. Each flag is either **Beyond the agreement** (a new page, feature or service) or **Changes something agreed** (naming the item it alters, such as the deadline), and each carries the client's exact words. As everywhere else, a quote the model cannot show word for word in the message is dropped, so a flag can never be an invention, and the model is never asked what the brief lacks. It only flags: nothing changes in the brief, and you decide whether to quote extra, agree or decline. **Keep this check** records it, dated with the day the client wrote the message, and it appears in the brief's History; **Remove check** deletes it. Kept checks live in the brief's edits, so no database change is needed. A check counts as one of the day's analyses, and with nothing confirmed there is nothing to compare with and no model call. The card is on saved briefs only, so it needs login to be on.

**Examples to test with.** [EXAMPLES.md](EXAMPLES.md) has ready-made client requests (and a client reply) for each feature, with what to expect from each.

**Saved by default.** Every analysis is saved the moment it is made, so there is no Save button to remember: the page becomes the saved brief (its address is `/brief/<id>`) and it is already in **Saved briefs**. If the automatic save fails (no connection, say), the analysis is still shown, with the reason and a **Save brief** button to try again. Later changes (your edits, a pasted reply, a recorded ask) are still saved with **Save changes**, which appears in the bar at the top only when there is something to save. Analysing again always makes a new brief; delete the ones you do not want from the list.

**Saved briefs and their status.** The **Brief** menu entry is only for new requests: with a saved brief open it closes that brief (asking first if it has unsaved changes) and gives an empty box, and while a saved brief is open the menu highlights **Saved briefs**. A saved brief opens on its own address (`/brief/<id>`) as a page for working on that one brief: a bar at the top shows its title, where it stands and how many decisions are settled, with **Analyse a new request** to start another, and the Client's reply card sits at the top of the right-hand column. In the Saved briefs list every tile carries the same status. The status is never stored: it is worked out each time from what is kept with the brief. **All settled** when every decision is settled; otherwise **Reply received** when the client's latest reply is on or after the day you last asked (something to read and act on); **Waiting for reply** when you asked and they have not replied since; **Not asked yet** when no questions are recorded. Because BriefReady never sends the email, "asked" is the day you record in the History card, so record it to get "Waiting for reply". Asking again after a reply puts a brief back to waiting. No database change is needed, but the list now reads each brief's full record to work this out.

**Support page.** The last entry in the menu, **Support**, shows how to reach you: an email address (with a button that opens a message and one that copies it), a phone number (with a call button), opening hours and a help or website link. The details are not in the code: set `SUPPORT_EMAIL`, `SUPPORT_PHONE`, `SUPPORT_HOURS` and `SUPPORT_URL` in `.env` (all optional; anything left empty is left out, and with none set the page says so). They are public contact details, so, like the Supabase values, they are baked into the site when it is built: restart `npm run dev`, or rebuild the Docker image, after changing them. A malformed email or phone number is ignored, and the link must start with http or https.

**Product tour.** A new account is walked through the app once, as soon as it first signs in. The screen dims and a spotlight glides to the real controls, one after another, with a small tip card beside each: the paste box, the **Brief** button, where the brief stands, the highlighted words, the labelled decisions, the questions, the drafted email, **Save as PDF**, the reply box, **Find answers**, **Apply**, and what changes once the client has replied; then the **Saved briefs** and **Templates** entries in the menu, each followed by a look at that page, and finally the profile menu. Where a step is an action (**Brief**, **Find answers**, **Apply**) you can click the lit-up button yourself, or press **Next** and it is done for you. **Back**, **Skip tour**, the arrow keys and Escape all work. It runs on a private, locked copy of the app filled with a sample request (a rowing club's member list), built from the app's own menu, header and cards, so it shows exactly what you will get and is kept apart from your real screen: your half-typed request and open briefs are untouched, and the tour never calls the model, saves a brief or sends anything, so it costs no analyses. Who sees it: the sign-up form marks the new account (`show_tour` in the account's metadata, so no database change is needed) and the tour clears the mark when it is finished or skipped; accounts that already exist are never shown it unasked. Anyone can replay it from the profile menu, **Take the tour**. The steps and the spotlight live in `frontend/src/components/FeatureTour.tsx`, the locked copy in `TourDemo.tsx`, and the sample in `frontend/src/lib/tourSample.ts`. To point the tour at a new control, give it a `data-tour="name"` marker and add a step.

**Evaluation.** `backend/evaluation/` runs the analysis on 19 realistic requests whose right answers are known by construction (hedges that must not become Confirmed, facts that must, things never mentioned that must stay Missing, planted contradictions, vague words, a deadline that is only "the day after tomorrow") and scores it without a model judging a model. The headline number is **invented confirmations**, which should be zero; it also reports stated facts found, whether the quote supports each fact, conflicts found and false alarms, speed and cost, and writes a readable report with what the model said for every request. `python -m evaluation.run --dry-run` shows the plan and the estimated cost and sends nothing; the real run costs roughly two cents. See `backend/evaluation/README.md`. The cases and the scoring are themselves tested offline (`tests/test_evaluation.py`).

**Look and feel.** Black and white carry the structure, with one violet-to-cyan accent used for the moments that matter (the active menu entry, progress bars, the loading screen, focus), and soft depth from layered shadows and a faint glow behind the page. Status uses colour on top of a shape and a symbol, never colour alone: **Confirmed** is green with a check, **Unclear** is amber with a question mark, **Missing** is grey with a dashed outline and a dash; priorities and conflicts have their own colours. The Brief page opens with a four-step strip (Paste, Brief, Ask, Reconcile), and **Saved briefs** opens with five tiles counting your briefs by status (all, not asked yet, waiting for reply, reply received, all settled), worked out from the same statuses as the list. A faint dot pattern sits behind the pages. Pages ease in, result cards rise one after another, and buttons, menu entries and dropdowns respond to the pointer. Every animation is switched off for people who have asked their system for reduced motion. The tokens and animations live in `frontend/src/index.css`, and the controls in `frontend/src/widgets/`, so the look can be changed in those two places.

**Widgets.** Every reusable control lives in one folder, `frontend/src/widgets/`, and pages import them from there (`import { Button, Dropdown } from '../widgets'`). A page never styles a button or dropdown itself, so changing how buttons look or behave is done in one place. The folder has `Button` (primary, secondary, ghost, link; also renders links), `IconButton`, `MenuItem`, `NavItem`, `RowButton`, `PillButton` and `Dropdown` (keyboard-friendly, opens upwards when there is no room below). When a new kind of control is needed, add it there rather than in a page.

**Fun facts while you wait.** Whenever the app has to wait (analysing a request, reading a client's reply, saving, opening or deleting a brief, saving or deleting a template or layout, logging in), one loading screen covers the page area (the menu on the left stays usable) and shows a freelancer fact, swapped every seven seconds. Loading a page and anything that always takes a while (analysing, reading a reply, opening a saved brief or the list) shows it from the first moment, so the page never flashes before it. Quick actions (saving, deleting) only show it if they turn out to take more than about a third of a second, so they never flash it. The facts live in the database (table `fun_facts`): run `supabase/fun_facts.sql` once to create it with a starter set, then add, edit or hide facts in the Supabase Table Editor (untick `active` to hide one). Signed-in users can read them and nobody can change them from the app. If the table is missing or empty, the card is simply not shown.

**Dated provenance record.** Every answer a client gives is kept with its date, and nothing is overwritten: a reply is added next to the original analysis, never over it. Each reply carries two dates: the day the **client wrote it** (you set it when you apply the reply, today by default, never in the future, and you can correct it later) and the moment the **app recorded it** (automatic, never editable). Answers are ordered by the day the client wrote them, not the order you entered them, so a late-entered older reply does not overwrite a newer one. Each answer also remembers what it changed ("Unclear → Confirmed"). All of it shows in the decision's **History** and in both exports, which use the day the client wrote it. No database change is needed: it all lives in the replies already saved with the brief, and replies saved before this existed fall back to the day they were recorded.

**Contradiction detection.** After extraction, the analysis looks for two statements in the request that cannot both stand, and shows each with **both quotes**. Two sources feed it: rules for common cases that need no judgement (today: a deadline next to content the client left undecided), and one extra model call, which only reads the client's text and quotes what it finds. Whatever the source, both statements must pass the same word-for-word check as every other quote, in two separate places in the text, or the conflict is dropped: a conflict can never be an invention. At most five are reported, and if the model call fails the analysis simply has none. Conflicts appear in a panel at the top of the results, underlined and numbered in the client's text, first in the question list and in the clarification email, and in both exports. "Not a conflict" dismisses one (kept with the saved brief). The built-in PDF layout has a "Conflicts to resolve" section: if you already ran `supabase/pdf_templates.sql`, run it again to refresh the built-in layout in your database (it never touches layouts you made).

**Vague-term flagging.** Words that sound like an answer but pin nothing down (*clean*, *simple*, *ASAP*, *cheap*, *etc.*, *ideally*, *fast* …) are flagged in the client's request with a dotted underline and listed in a "Vague wording" panel, each with a question in the client's own words ("You wrote “clean”. Could you share a site you like…"). It is a plain word list in `backend/app/pipeline/vague.py`, not a model: nothing can be invented, it costs nothing, and the same text always gives the same flags. Eight kinds: when, which date, the look, ease of use, cost, what is included, how good, and must-have versus wish. Words are matched whole (so "cleaning" and "breakfast" do not count), a sign-off like "hear from you soon" is not flagged, and a word an open question already asks about says "already asked" instead of asking twice. "Fine as it is" dismisses a word (kept with the saved brief). Vague words appear after the real gaps in the question list and the email, and in both exports; if you already ran `supabase/pdf_templates.sql`, run it again to add the new section to the built-in PDF layout.

**Browsers.** BriefReady targets current browsers: Chrome and Edge 111+, Safari 16.4+, Firefox 128+ (the floor Tailwind 4 sets for the styling). It is tested in Chrome only. Copy buttons and template ids work on any page, secure or not, but serve it over https in production anyway: login and the clipboard are built for it.

**Relative dates.** "Tomorrow", "the day after tomorrow", "in 3 days", "next week", "by Friday", "the end of the month" and similar are flagged as **A date to pin down**. What they mean depends on the day the client wrote them, so the app counts from a **Message sent on** date: it starts as the day you analysed the request, you can change it if the message arrived earlier, and it is saved with the brief (inside its edits, so no database change is needed). When the words come to exactly one day, that day is treated as a fact: a **Deadline** that rests only on such words is **Confirmed** again, with the date and the day it was counted from written into its summary ("Live the day after tomorrow, which is Thursday 24 December 2026 (counted from the message date, Tuesday 22 December 2026)."), and the flag in **Vague wording** shows the day and asks the client nothing. Change **Message sent on** and the summary, the flags, the settled count and the saved list all follow. Anything that could still mean more than one day (a week, a weekend, "next Friday", which has two readings) stays open: the Deadline is held as **Unclear** and the client is asked "Which date is that?", with the possible days shown as a guide. A deadline that contains a calendar date ("live by 14 March") is never touched. "Today" and a day named with "on" ("we spoke on Monday") are not flagged, because they are too often not deadlines. The one thing to watch is **Message sent on**: it assumes you analyse a message the day it arrives.

**PDF layouts.** The PDF is made from an HTML layout with `{{placeholders}}` (`{{title}}`, `{{#confirmed}} … {{/confirmed}}` for each item, and so on). The built-in "Standard brief" layout is the file `frontend/src/lib/default-layout.html`, seeded into the `pdf_templates` table by `supabase/pdf_templates.sql`; nobody can change or delete it from the app. There is no page for editing layouts: to change how the PDF looks, edit that file (or the row in the database). If more than one layout is in the table, a **Layout** dropdown appears on the Export card. After editing the built-in file, run `npm run seed:layout` in `frontend/` (a test fails if the SQL falls out of step). Layouts are HTML written outside the app, so three layers keep them harmless: values are HTML-escaped when filled in, a sanitizer strips scripts, frames, forms, event handlers and anything that loads from the network, and the page is shown and printed in a sandboxed frame with scripting off and a content security policy that blocks all network loads. Without the table, the bundled layout is used.

**Page addresses.** Each page has its own address (`/`, `/saved`, `/templates`, `/support`), and each saved brief has one too (`/brief/<id>`), so a refresh, a bookmark and the back button all land where you were.

**Templates in the database.** `templates.sql` creates the tables and the starter set. The first time a user signs in, the starter templates are copied to them; from then on those are their own. They can edit them, delete the ones they do not need, add new ones, duplicate one, or restore the defaults they deleted (templates they still have are never overwritten). Nobody else can see or change them. The one rule: the `general` template can be edited but never deleted, because it is the fallback when nothing else fits; the database enforces this, and a template's id cannot be changed. The files in `backend/app/templates/` stay the source of the starter set: after editing one, run `python -m app.templates.seed` in `backend/` to refresh the seed in `templates.sql` (a test fails if they drift apart). Without the tables, the built-in files are used, read-only. If you ran an earlier version of `templates.sql`, run `drop table if exists public.templates cascade;` first.

---

## The problem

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

### Target users

- **Primary:** solo freelance web developers and designers, and studios of two to five people, whose inbound work arrives by email, WhatsApp and platform messages.
- **Secondary:** the client, usually a small-business owner. They are not evasive, just unaware of which decisions a builder needs before quoting. They benefit from a short, specific list of questions.

**Scope:** BriefReady covers project intake only. It is not a proposal generator, a CRM or a contract tool.

---

## Core concept: three labels, one rule each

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

---

## Features

Everything below ships in the hackathon build.

### Intake

- **Paste input with client-side redaction.** Paste a whole thread in one text field: no integrations needed. Emails, phone numbers and URLs are swapped for placeholders in the browser before anything reaches the model.
- **Voice input.** Upload a recording of a call; Whisper (on Groq) converts it to a transcript, which goes into the paste box, is redacted like pasted text and is stored with the saved brief.
- **Requirement templates.** Starter templates for web applications, e-commerce stores, marketing websites and a general fallback; each has eleven decisions once the general checklist is added. Templates are edited on the Templates page.
- **Freelancer-authored templates.** Each account gets its own copy of the starter templates and can edit, add, duplicate or delete them.

### Analysis and review

- **Cited three-state labelling.** Each item is Confirmed, Unclear or Missing and is traceable to the phrase that produced it.
- **Gap analysis.** Every template category is either confirmed or turned into a question.
- **Priority assignment.** Each open question is marked Critical, Important or Optional, from the default priority set on its template field.
- **Cited review screen.** The original request stays beside the draft brief at all times, with click-to-highlight between an item and its source phrase.
- **Editable brief.** Every field can be edited. The tool proposes and the user decides.
- **Prioritised question list.** The questions to send to the client, in priority order.
- **Project completeness score.** Shows how well defined the project is (for example, "1 of 11 settled"), with unresolved critical requirements called out.
- **Client clarification email.** A ready-to-send email containing only the questions that need answers. It opens as a draft and is never sent automatically.
- **Vague-term flagging.** Words like *simple*, *clean* and *ASAP* are flagged.
- **Contradiction detection.** Requests that conflict with themselves (for example, "live by Friday" next to "content not decided") are surfaced before a quote goes out.
- **Copy and export.** Copy the questions, or export the brief as PDF with a choice of layouts and nothing locked in.

### After the questions are sent

- **Reconcile step.** Paste the client's reply, and the items it answers move from Missing or Unclear to Confirmed, with the same span verification as the first analysis.
- **Dated provenance record.** Every client answer attaches to its requirement with a timestamp. Nothing is overwritten.
- **History view.** A timeline for each brief showing when each gap was found, when it was asked about and when it was settled.
- **Scope creep detection.** A later message from the client is compared with the saved brief's Confirmed items, and anything outside the agreed scope, or altering it, is flagged with the client's own words. Needs a saved brief.

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| LLM | **Claude Haiku 5.5** (Sonnet 5.5 as fallback) | The work is extraction and classification over short text, not reasoning, so a small model is the right one. Uses strict JSON schema output. The request is retried once on Sonnet 5.5 if Haiku refuses, is cut off or returns invalid output. |
| API | **FastAPI (Python)** | Pydantic and rapidfuzz are both Python libraries, and rapidfuzz runs in C++ underneath, so span checks take microseconds. Validation runs where the schema lives, so the check isn't written twice. |
| Span matching | **rapidfuzz** | Normalised exact match first, then `partial_ratio ≥ 90` as a fallback. |
| Frontend | **React + Vite + Tailwind CSS** | The brief is one piece of state, edited in two panes with click-to-highlight between them. Updates are fine-grained, without page re-renders. |
| Voice input | **Whisper on Groq** (free tier) | Whisper is open-source speech recognition; Groq hosts it with a free tier. The recording is held in memory while it is transcribed and is not kept once the text is back; only the text continues down the pipeline. |
| Storage (opt-in) | **Supabase** | Auth and row-level security out of the box, so a saved brief cannot leak between users. Also holds each account's templates, saved briefs, replies and history. |
| Hosting | **AWS** (Docker) | Runs a stateless API that can be rebuilt at any time. |
| Integrations | None required | |

**Estimated cost per analysis:** about 8k input and 1.5k output tokens, roughly **$0.0016** (an estimate, not a measurement; prompt caching is not used).

---

## Implementation

### The hard part: proving a negative

A model can tell you what a request *contains*. It cannot reliably tell you what the request *omits*: when asked, it invents. So BriefReady never asks the model what is missing:

- **Absence is computed** as a set difference between the template's categories and the categories the model extracted.
- **Presence is verified in code.** Every quote the model returns must actually appear in the client's text.
- Anything that fails either check becomes **Missing**: a question, not a claim.

### Classification pipeline

BriefReady uses a fixed pipeline rather than an agent, because reproducibility and auditability are the product. The same request gives the same result, and each step's output is validated before the next step runs.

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

### Span verification (step 6)

For each Confirmed or Unclear item:

1. Normalise both the quoted span and the source text (case, whitespace, and curly quotes and dashes).
2. Accept the span if it appears in the source as an exact substring.
3. Otherwise compute `rapidfuzz.fuzz.partial_ratio(span, source)` and accept the span if the score is **≥ 90**.
4. If both checks fail, drop the item's claim and mark its category as **Missing**.

If the model refuses, is cut off or returns output that fails schema validation, the request is retried once on Sonnet 5.5. There is no repair step.

### Data model (outline)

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

### Beyond the first analysis

- **Reconcile:** the client's reply runs through steps 2 and 6 against the saved brief. Only items whose new evidence passes span verification change label, and each change is added as an `answered` event.
- **Contradiction detection:** after extraction, the request is checked for two statements that cannot both stand, using rules for common cases (a tight deadline next to undecided content, say) and one extra model call for the rest. Both quotes must pass span verification or the conflict is dropped.
- **Scope creep detection:** the new message is read by one model call against the brief's Confirmed items, which proposes requests they do not cover (or that alter them). Every flag's quote must pass span verification against the new message, or it is dropped. Kept checks are dated and shown in the History.
- **Voice input:** the transcript is treated exactly like pasted text, so the same citation rule applies to what was said on a call.

### Privacy, security and human oversight

- **Redaction first.** Redaction happens in the browser before anything reaches the model. With login on, every analysis is saved automatically to the user's own account (row-level security keeps it private) and can be deleted; with login off, nothing is stored.
- **Three named data processors:** Anthropic for extraction (API inputs are not used for training), Supabase for storage and AWS for hosting. Voice input adds one more: Groq, which transcribes the audio (Whisper). Data is minimised and deleted on request, as GDPR and India's DPDP Act both require.
- **Human oversight by construction.** Every field is editable, and nothing is sent to a client automatically.
- **Transparency.** Each label states its reason and shows the matched phrase.
- **Limits are stated in the product.** At export, the interface says that a draft brief is not a contract and not legal advice.
- **Security:** Supabase row-level security, TLS in transit, secrets kept in environment variables and never in the repository, input sanitisation, no personal data in URLs or query strings, and no brief made shareable without a deliberate action by the user.

### Development plan

| Phase | What ships |
|---|---|
| Day 1 · AM | Schema with provenance events, span verification, the API |
| Day 1 · PM | Built-in templates (Web application first), template authoring, storage on Supabase |
| Day 2 · AM | Paste input with client-side redaction, cited review, editable brief, prioritised questions |
| Day 2 · PM | Contradiction detection, vague-term flagging, relative dates, completeness score |
| Day 3 · AM | Reconcile step, dated record, history view, clarification email, copy and PDF export with layouts |
| Day 3 · PM | Accessibility basics, product tour, support page, Docker packaging, deploy on AWS |
| Round 3 | Scope creep detection and voice input (both built; client answer link next) |

### Evaluation

Today the test set is 19 realistic requests written for the purpose, with answers known by construction (see the Evaluation paragraph above). Replacing them with about twenty real public job-board postings, labelled by hand, is in progress. Two metrics:

- **Precision on Confirmed:** no claim the client didn't make
- **Recall on Missing:** no gap left unflagged

Target: **zero uncited requirements**. Every Confirmed item carries a span that has been checked against the client's own words.
