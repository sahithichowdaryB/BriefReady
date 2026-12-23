-- BriefReady: freelancer fun facts, shown while a request is being analysed.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again: it only adds facts that are not there yet.
--
-- Everyone who is signed in can read the active facts. Nobody can add, change or delete one from
-- the app: manage them in the dashboard (Table Editor -> fun_facts). Untick "active" to hide one.

create table if not exists public.fun_facts (
  id          uuid primary key default gen_random_uuid(),
  fact        text not null unique check (char_length(fact) between 1 and 300),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

alter table public.fun_facts enable row level security;

drop policy if exists "fun facts: read active" on public.fun_facts;
create policy "fun facts: read active" on public.fun_facts
  for select to authenticated
  using (active);

-- No insert, update or delete policy: with row-level security on, that means nobody can from the app.

insert into public.fun_facts (fact) values
  ('The word "freelance" goes back to medieval mercenaries: a "free lance" was a knight whose lance was not sworn to any one lord. Sir Walter Scott used it in Ivanhoe in 1820.'),
  ('The first website went online in 1991 at CERN. Its whole brief fit on one page.'),
  ('Most scope creep starts with a sentence that sounded small: "and it should also...".'),
  ('A requirement without the client''s own words next to it is a guess. BriefReady never guesses.'),
  ('"Simple", "clean" and "modern" feel like answers, but each one means something different to every client.'),
  ('A question asked on day one costs a minute. The same question asked after launch costs a week.'),
  ('Writing down what the client said, in their words, is the cheapest protection against "that''s not what I asked for".'),
  ('"ASAP" is not a deadline. A date is a deadline.'),
  ('When a client says "about 400 members", ask what happens at 4,000. The answer often changes the design.'),
  ('Hosting and domain names are the most commonly forgotten items in a web project brief.'),
  ('A "Missing" item is not a failure. It is a question you have found before it cost you money.'),
  ('Asking who supplies the content (text, photos, logos) early saves more launch delays than almost any other question.'),
  ('"Done" means different things to different people. Agree what finished looks like before you start.'),
  ('Many freelancers send questions in a single email, numbered. Clients answer numbered questions far more reliably than scattered ones.'),
  ('A client who says "it can''t be too expensive" has told you they have a limit, and not what it is.'),
  ('Good estimates come from the clear parts of a brief. The unclear parts are where the surprises live.'),
  ('Keeping a dated record of what was asked and answered turns "I thought you said..." into a quick check.'),
  ('Saying "maintenance is not included" in writing is far easier than explaining it after the first bug report.'),
  ('Two requests in one email can contradict each other without anyone noticing, such as "no login needed" and "members only".'),
  ('Taking a short break while a long job runs is allowed. You are a freelancer, after all.')
on conflict (fact) do nothing;
