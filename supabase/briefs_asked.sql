-- BriefReady: a record of when you asked the client your questions.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again, and it changes nothing about briefs you already saved.
--
-- BriefReady never sends the email itself, so it cannot know when you did. In a brief's History you
-- can record that you asked: the day, and which decisions' questions. Each record is kept here with
-- the brief and shows up as a dated "asked" entry in the History. The existing row-level security
-- already covers this column.

alter table public.briefs
  add column if not exists asked jsonb not null default '[]'::jsonb
  check (jsonb_typeof(asked) = 'array');
