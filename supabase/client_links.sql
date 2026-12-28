-- BriefReady: a link where the client answers your questions.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again, and it changes nothing about briefs you already saved. Run schema.sql first.
--
-- A link is a copy of the open questions of one saved brief, behind a long random token. Whoever has the
-- link can read those questions and answer them once, without an account. They can see nothing else:
-- signed-out callers have no access to the table at all, only to the two functions at the end, and those
-- never return the brief, the request, who made the link or what was answered.

create table if not exists public.client_links (
  id          uuid primary key default gen_random_uuid(),
  brief_id    uuid not null references public.briefs (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  -- Two random UUIDs, 244 random bits: it cannot be guessed.
  token       text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  topic       text not null check (char_length(topic) <= 200),
  -- [{id, question}, ...] in the order they are asked.
  questions   jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 40),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '14 days',
  -- Set when the owner turns the link off, or makes a newer one.
  closed_at   timestamptz,
  -- {question id: answer}, contact details already removed in the client's browser. Written once.
  answers     jsonb,
  answered_at timestamptz,
  -- Set while the owner has the answers put aside without applying them.
  handled_at  timestamptz
);

create index if not exists client_links_brief_idx on public.client_links (brief_id, created_at desc);
create index if not exists client_links_user_idx on public.client_links (user_id);

alter table public.client_links enable row level security;

-- The owner may read their links, and change only whether one is off or its answers put aside. Everything else goes through
-- the functions below, so nobody, the owner included, can write an answer in the client's name.
revoke all on public.client_links from public, anon, authenticated;
grant select on public.client_links to authenticated;
grant update (closed_at, handled_at) on public.client_links to authenticated;

drop policy if exists "client links: read own" on public.client_links;
create policy "client links: read own" on public.client_links
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "client links: update own" on public.client_links;
create policy "client links: update own" on public.client_links
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Make a link for one of the caller's own briefs. An earlier link that is still unanswered is turned off,
-- so a brief never has two open links (pressing the button twice included).
create or replace function public.create_client_link(p_brief uuid, p_topic text, p_questions jsonb)
returns public.client_links
language plpgsql
security definer
set search_path = ''
as $$
declare
  made public.client_links;
begin
  -- The lock makes two calls at once take turns.
  perform 1 from public.briefs where id = p_brief and user_id = auth.uid() for update;
  if not found then
    raise exception 'brief not found' using errcode = 'P0002';
  end if;

  if jsonb_typeof(p_questions) is distinct from 'array'
    or exists (
      select 1 from jsonb_array_elements(p_questions) q
      where coalesce(char_length(q ->> 'id'), 0) not between 1 and 200
         or coalesce(char_length(q ->> 'question'), 0) not between 1 and 600
    )
    or (select count(*) <> count(distinct q ->> 'id') from jsonb_array_elements(p_questions) q)
  then
    raise exception 'invalid questions' using errcode = '22023';
  end if;

  update public.client_links set closed_at = now()
  where brief_id = p_brief and answered_at is null and closed_at is null;

  insert into public.client_links (brief_id, user_id, topic, questions)
  values (p_brief, auth.uid(), left(coalesce(p_topic, ''), 200), p_questions)
  returning * into made;
  return made;
end;
$$;

-- What the client's page shows: {state, topic, questions}. The questions only come with state "open".
create or replace function public.client_link(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  link public.client_links;
begin
  select * into link from public.client_links where token = p_token;
  if not found then
    return jsonb_build_object('state', 'unknown');
  elsif link.answered_at is not null then
    return jsonb_build_object('state', 'answered');
  elsif link.closed_at is not null then
    return jsonb_build_object('state', 'closed');
  elsif link.expires_at <= now() then
    return jsonb_build_object('state', 'expired');
  end if;
  return jsonb_build_object('state', 'open', 'topic', link.topic, 'questions', link.questions, 'expires_at', link.expires_at);
end;
$$;

-- Store the client's answers, once. Returns {state}: "saved"; "invalid" (nothing usable was sent); or why
-- the link takes no answers. Anything that is not an answer to one of the link's questions is ignored.
create or replace function public.answer_client_link(p_token text, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  link public.client_links;
  kept jsonb;
begin
  select * into link from public.client_links where token = p_token for update;
  if not found then
    return jsonb_build_object('state', 'unknown');
  elsif link.answered_at is not null then
    return jsonb_build_object('state', 'answered');
  elsif link.closed_at is not null then
    return jsonb_build_object('state', 'closed');
  elsif link.expires_at <= now() then
    return jsonb_build_object('state', 'expired');
  end if;

  if jsonb_typeof(p_answers) is distinct from 'object' then
    return jsonb_build_object('state', 'invalid');
  end if;
  select jsonb_object_agg(q ->> 'id', p_answers ->> (q ->> 'id')) into kept
  from jsonb_array_elements(link.questions) q
  where jsonb_typeof(p_answers -> (q ->> 'id')) = 'string'
    and p_answers ->> (q ->> 'id') ~ '\S';
  -- The page stops at 1000 characters an answer; this is the backstop.
  if kept is null or exists (select 1 from jsonb_each_text(kept) a where char_length(a.value) > 1500) then
    return jsonb_build_object('state', 'invalid');
  end if;

  update public.client_links set answers = kept, answered_at = now() where id = link.id;
  return jsonb_build_object('state', 'saved');
end;
$$;

revoke execute on function public.create_client_link(uuid, text, jsonb) from public, anon;
grant execute on function public.create_client_link(uuid, text, jsonb) to authenticated;
revoke execute on function public.client_link(text) from public;
grant execute on function public.client_link(text) to anon, authenticated;
revoke execute on function public.answer_client_link(text, jsonb) from public;
grant execute on function public.answer_client_link(text, jsonb) to anon, authenticated;

-- Tell the API about the new table and functions straight away.
notify pgrst, 'reload schema';
