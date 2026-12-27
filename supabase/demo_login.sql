-- BriefReady: demo login.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run. Safe to run again.
--
-- "Try the demo" signs each visitor in anonymously, so every visitor gets a private workspace of their
-- own (row-level security treats an anonymous user like any other signed-in user, and only ever shows
-- them their own rows). Nobody can create an email account: this function refuses every new user that
-- is not anonymous. Existing accounts are untouched and can still sign in.
--
-- After running this file, switch it on in the dashboard:
--   1. Authentication -> Sign In / Providers -> "Allow anonymous sign-ins": ON.
--   2. Authentication -> Sign In / Providers -> "Allow new users to sign up": leave it ON.
--      Switching it off also blocks anonymous sign-ins, which would break the demo.
--   3. Authentication -> Auth Hooks -> Add hook -> "Before User Created" -> Postgres function ->
--      schema public, function allow_only_anonymous_signups -> Create.

create or replace function public.allow_only_anonymous_signups(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  if coalesce((event -> 'user' ->> 'is_anonymous')::boolean, false) then
    return '{}'::jsonb; -- allowed
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Sign-ups are closed.'));
end;
$$;

-- Only the auth server may call it.
grant usage on schema public to supabase_auth_admin;
grant execute on function public.allow_only_anonymous_signups(jsonb) to supabase_auth_admin;
revoke execute on function public.allow_only_anonymous_signups(jsonb) from authenticated, anon, public;
