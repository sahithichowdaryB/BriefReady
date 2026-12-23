-- BriefReady: saved briefs.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
--
-- Row-level security is what keeps one user's briefs away from everyone else.
-- The browser holds only the public (anon) key, so these policies are the lock.
-- Never switch row-level security off for this table.

create table public.briefs (
  id          uuid primary key default gen_random_uuid(),
  -- Filled in by the database from the signed-in user, never trusted from the browser.
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  -- The REDACTED request text. The original is never sent to the server.
  source_text text not null check (char_length(source_text) <= 50000),
  -- The analysis exactly as the backend returned it.
  analysis    jsonb not null,
  -- The user's edits on top of the analysis (see frontend/src/lib/edits.ts).
  edits       jsonb not null default '{}'::jsonb,
  -- Client replies applied to the brief, each with its date and the answers it settled (see briefs_replies.sql).
  replies     jsonb not null default '[]'::jsonb check (jsonb_typeof(replies) = 'array'),
  -- When the user asked the client their questions, and which (see briefs_asked.sql).
  asked       jsonb not null default '[]'::jsonb check (jsonb_typeof(asked) = 'array'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index briefs_user_created_idx on public.briefs (user_id, created_at desc);

alter table public.briefs enable row level security;

create policy "briefs: read own" on public.briefs
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "briefs: insert own" on public.briefs
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "briefs: update own" on public.briefs
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "briefs: delete own" on public.briefs
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- "Delete my data": removes the signed-in user's account, and with it every brief
-- (the foreign key above cascades). Runs with elevated rights, but can only ever
-- touch the caller's own row.
create function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
