-- Account deletion is reviewed by an operator. Financial records belong to spaces.
create table app_private.account_deletion_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null check (status in ('pending','cancelled')),
  requested_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table app_private.account_deletion_requests enable row level security;
revoke all on app_private.account_deletion_requests from public, anon, authenticated;

-- Preserve shared records when an author is removed. Space ownership remains restricted.
alter table public.expenses alter column created_by drop not null;
alter table public.expenses drop constraint expenses_created_by_fkey;
alter table public.expenses add constraint expenses_created_by_fkey
  foreign key (created_by) references auth.users(id) on delete set null;
alter table public.income alter column created_by drop not null;
alter table public.income drop constraint income_created_by_fkey;
alter table public.income add constraint income_created_by_fkey
  foreign key (created_by) references auth.users(id) on delete set null;
alter table public.space_invites alter column created_by drop not null;
alter table public.space_invites drop constraint space_invites_created_by_fkey;
alter table public.space_invites add constraint space_invites_created_by_fkey
  foreign key (created_by) references auth.users(id) on delete set null;

-- Keep authorship trustworthy for new records and immutable while the author exists.
create function app_private.protect_record_author()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is distinct from old.created_by and not (
    new.created_by is null and old.created_by is not null
    and not exists (select 1 from auth.users u where u.id=old.created_by)
  ) then
    raise exception 'O autor não pode ser alterado' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function app_private.protect_record_author() from public,anon,authenticated;
do $$
declare t text;
begin
  foreach t in array array['expenses','income','space_invites'] loop
    execute format('create policy require_record_author on public.%I as restrictive for insert to authenticated with check (created_by=(select auth.uid()))',t);
    execute format('create trigger protect_record_author before update of created_by on public.%I for each row execute function app_private.protect_record_author()',t);
  end loop;
end;
$$;

create function public.account_deletion_request_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null or not app_security.has_active_session() then
    raise exception 'Sessão válida necessária' using errcode = '42501';
  end if;
  select jsonb_build_object('status',r.status,'requested_at',r.requested_at)
    into result from app_private.account_deletion_requests r where r.user_id=auth.uid();
  return coalesce(result, jsonb_build_object('status','none'));
end;
$$;

create function public.request_account_deletion()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app_security.has_active_session() then
    raise exception 'Sessão válida necessária' using errcode = '42501';
  end if;
  insert into app_private.account_deletion_requests(user_id,status)
  values (auth.uid(),'pending')
  on conflict (user_id) do update set status='pending',
    requested_at=case when account_deletion_requests.status='pending'
      then account_deletion_requests.requested_at else now() end,
    updated_at=now();
  return public.account_deletion_request_status();
end;
$$;

create function public.cancel_account_deletion_request()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app_security.has_active_session() then
    raise exception 'Sessão válida necessária' using errcode = '42501';
  end if;
  update app_private.account_deletion_requests set status='cancelled',updated_at=now()
    where user_id=auth.uid() and status='pending';
  return public.account_deletion_request_status();
end;
$$;

revoke all on function public.account_deletion_request_status() from public,anon;
revoke all on function public.request_account_deletion() from public,anon;
revoke all on function public.cancel_account_deletion_request() from public,anon;
grant execute on function public.account_deletion_request_status() to authenticated;
grant execute on function public.request_account_deletion() to authenticated;
grant execute on function public.cancel_account_deletion_request() to authenticated;
