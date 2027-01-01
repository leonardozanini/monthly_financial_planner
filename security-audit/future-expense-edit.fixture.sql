alter table public.expenses add column recurrence text default 'monthly', add column status text default 'pending',
  add column paid_date date, add column category text default 'Investimentos', add column essential boolean default true,
  add column reminder boolean default false;
create function app_private.is_space_member(s uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.space_members where space_id=s and user_id=auth.uid());
$$;
create function app_private.has_space_role(s uuid, roles text[]) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.space_members where space_id=s and user_id=auth.uid() and role=any(roles));
$$;
alter table public.expenses enable row level security;
create policy expense_read on public.expenses for select to authenticated using (app_private.is_space_member(space_id));
create policy expense_update on public.expenses for update to authenticated using (app_private.has_space_role(space_id,array['admin','editor']))
 with check (app_private.has_space_role(space_id,array['admin','editor']));
grant select, update on public.expenses to authenticated;
