-- Require a live Supabase Auth session for authenticated application data access.
create schema if not exists app_security;
revoke all on schema app_security from public;
grant usage on schema app_security to authenticated;

create or replace function app_security.has_active_session()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = nullif(auth.jwt()->>'session_id','')::uuid
      and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > now())
  );
$$;
revoke all on function app_security.has_active_session() from public, anon;
grant execute on function app_security.has_active_session() to authenticated;

-- Restrictive policies are combined with the existing membership policies.
do $$
declare t text;
begin
  foreach t in array array['spaces','space_members','space_invites','space_settings','expenses','income','expense_occurrences','expense_revisions','income_occurrences'] loop
    execute format('create policy require_active_session on public.%I as restrictive for all to authenticated using ((select app_security.has_active_session())) with check ((select app_security.has_active_session()))',t);
  end loop;
end $$;


