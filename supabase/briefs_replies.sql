-- BriefReady: client replies kept with a saved brief.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again, and it changes nothing about briefs you already saved.
--
-- When you paste a client's reply and apply the answers it gives, the reply (redacted, like the
-- original request) and each answer it settled are kept here, with the date, next to the brief.
-- The original analysis is never changed: a reply only adds to it, so removing a reply puts the
-- brief back exactly as it was. The existing row-level security already covers this column.

alter table public.briefs
  add column if not exists replies jsonb not null default '[]'::jsonb
  check (jsonb_typeof(replies) = 'array');
