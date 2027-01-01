-- Execute in Supabase SQL Editor. All exposed tables use RLS.
create schema if not exists app_private;
revoke all on schema app_private from public, anon;
grant usage on schema app_private to authenticated;

create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  currency text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  locale text not null default 'pt-BR',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create table if not exists public.space_members (
  space_id uuid not null references public.spaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','editor','viewer')),
  created_at timestamptz not null default now(),
  primary key (space_id,user_id)
);
create table if not exists public.space_invites (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  email text not null,
  role text not null check (role in ('editor','viewer')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique(space_id,email)
);
create table if not exists public.space_settings (
  space_id uuid primary key references public.spaces(id) on delete cascade,
  salary_min bigint not null default 0 check (salary_min >= 0),
  pay_frequency text not null default 'monthly' check (pay_frequency in ('monthly','weekly')),
  pay_day smallint not null default 1 check (pay_day between 1 and 28),
  updated_at timestamptz not null default now()
);
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  description text not null check (length(trim(description)) between 1 and 160),
  amount bigint not null check (amount > 0),
  category text not null default 'Outros',
  due_date date not null,
  paid_date date,
  status text not null default 'pending' check (status in ('pending','awaiting','paid')),
  essential boolean not null default true,
  recurrence text not null default 'once' check (recurrence in ('once','weekly','monthly','annual')),
  recurrence_end_date date check (recurrence_end_date is null or recurrence_end_date >= due_date),
  reminder boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.expense_occurrences (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  occurrence_date date not null,
  status text not null default 'pending' check (status in ('pending','awaiting','paid')),
  description text check (description is null or length(trim(description)) between 1 and 160),
  amount bigint check (amount is null or amount > 0),
  category text,
  essential boolean,
  reminder boolean,
  due_date_override date,
  paid_date date,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  primary key (expense_id, occurrence_date)
);
create table if not exists public.expense_revisions (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  effective_date date not null,
  description text not null check (length(trim(description)) between 1 and 160),
  amount bigint not null check (amount > 0),
  category text not null,
  essential boolean not null,
  reminder boolean not null,
  updated_at timestamptz not null default now(),
  primary key (expense_id, effective_date)
);
create table if not exists public.income (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  source text not null check (length(trim(source)) between 1 and 160),
  expected_amount bigint not null default 0 check (expected_amount >= 0),
  received_amount bigint not null default 0 check (received_amount >= 0),
  expected_date date not null,
  received_date date,
  allocation_type text not null default 'unassigned',
  destination_month date,
  constraint income_allocation_valid check (
    (allocation_type = 'month' and destination_month is not null and extract(day from destination_month) = 1)
    or (allocation_type in ('unassigned','reserve') and destination_month is null)
  ),
  status text not null default 'expected' check (status in ('expected','received')),
  recurrence text not null default 'once' check (recurrence in ('once','weekly','monthly','annual')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists expenses_space_date_idx on public.expenses(space_id,due_date);
create index if not exists income_space_date_idx on public.income(space_id,expected_date);

-- Restricted helpers prevent recursive membership policies. Functions are not in an exposed schema.
create or replace function app_private.is_space_member(target_space uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.space_members m where m.space_id=target_space and m.user_id=(select auth.uid()));
$$;
create or replace function app_private.has_space_role(target_space uuid, allowed text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.space_members m where m.space_id=target_space and m.user_id=(select auth.uid()) and m.role=any(allowed));
$$;
-- Populate this private table once in the Supabase SQL Editor for the verified founder.
create table if not exists app_private.system_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
revoke all on table app_private.system_admins from public, anon, authenticated;
create or replace function app_private.is_system_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from app_private.system_admins a where a.user_id=(select auth.uid()));
$$;
revoke all on function app_private.is_space_member(uuid) from public;
revoke all on function app_private.has_space_role(uuid,text[]) from public;
revoke all on function app_private.is_system_admin() from public;
grant execute on function app_private.is_space_member(uuid) to authenticated;
grant execute on function app_private.has_space_role(uuid,text[]) to authenticated;
grant execute on function app_private.is_system_admin() to authenticated;

alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.space_invites enable row level security;
alter table public.space_settings enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_occurrences enable row level security;
alter table public.expense_revisions enable row level security;
alter table public.income enable row level security;

create policy spaces_read on public.spaces for select to authenticated using (created_by=(select auth.uid()) or app_private.is_space_member(id));
-- Only the provisioned system founder may bootstrap a space. The private allowlist
-- is populated only after the founder account is verified, so JWT claim formats
-- do not affect this policy.
create policy spaces_founder_create on public.spaces for insert to authenticated
  with check (created_by=(select auth.uid()) and app_private.is_system_admin());
create policy spaces_admin_update on public.spaces for update to authenticated using (app_private.has_space_role(id,array['admin'])) with check (app_private.has_space_role(id,array['admin']));
create policy spaces_admin_delete on public.spaces for delete to authenticated using (app_private.has_space_role(id,array['admin']));

create policy members_read on public.space_members for select to authenticated
  using (user_id=(select auth.uid()) or app_private.has_space_role(space_id,array['admin']));
create policy members_admin_add on public.space_members for insert to authenticated
  with check ((user_id=(select auth.uid()) and role='admin' and exists(select 1 from public.spaces s where s.id=space_id and s.created_by=(select auth.uid()))) or app_private.has_space_role(space_id,array['admin']) or (user_id=(select auth.uid()) and role in ('editor','viewer') and exists(select 1 from public.space_invites i where i.space_id=space_members.space_id and lower(i.email)=lower((select auth.jwt()->>'email')) and i.role=space_members.role and (select auth.jwt()->>'email_verified')='true')));
create policy members_admin_update on public.space_members for update to authenticated
  using (app_private.has_space_role(space_id,array['admin'])) with check (app_private.has_space_role(space_id,array['admin']));
create policy members_admin_remove on public.space_members for delete to authenticated using (app_private.has_space_role(space_id,array['admin']) and user_id<>(select auth.uid()));
create policy invites_read on public.space_invites for select to authenticated using (app_private.has_space_role(space_id,array['admin']) or lower(email)=lower((select auth.jwt()->>'email')));
create policy invites_admin_add on public.space_invites for insert to authenticated with check (app_private.has_space_role(space_id,array['admin']) and role in ('editor','viewer'));
create policy invites_admin_remove on public.space_invites for delete to authenticated using (app_private.has_space_role(space_id,array['admin']) or lower(email)=lower((select auth.jwt()->>'email')));

create policy settings_read on public.space_settings for select to authenticated using (app_private.is_space_member(space_id));
create policy settings_admin_add on public.space_settings for insert to authenticated with check (app_private.has_space_role(space_id,array['admin']));
create policy settings_admin_update on public.space_settings for update to authenticated using (app_private.has_space_role(space_id,array['admin'])) with check (app_private.has_space_role(space_id,array['admin']));
create policy settings_admin_delete on public.space_settings for delete to authenticated using (app_private.has_space_role(space_id,array['admin']));

create policy expenses_read on public.expenses for select to authenticated using (app_private.is_space_member(space_id));
create policy expenses_editor_add on public.expenses for insert to authenticated with check (app_private.has_space_role(space_id,array['admin','editor']));
create policy expenses_editor_update on public.expenses for update to authenticated using (app_private.has_space_role(space_id,array['admin','editor'])) with check (app_private.has_space_role(space_id,array['admin','editor']));
create policy expenses_admin_remove on public.expenses for delete to authenticated using (app_private.has_space_role(space_id,array['admin']));

create policy income_read on public.income for select to authenticated using (app_private.is_space_member(space_id));
create policy income_editor_add on public.income for insert to authenticated with check (app_private.has_space_role(space_id,array['admin','editor']));
create policy income_editor_update on public.income for update to authenticated using (app_private.has_space_role(space_id,array['admin','editor'])) with check (app_private.has_space_role(space_id,array['admin','editor']));
create policy income_admin_remove on public.income for delete to authenticated using (app_private.has_space_role(space_id,array['admin']));

grant select,insert,update,delete on public.spaces,public.space_members,public.space_invites,public.space_settings,public.expenses,public.income to authenticated;

create policy expense_occurrences_read on public.expense_occurrences for select to authenticated using (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.is_space_member(e.space_id)
));
create policy expense_occurrences_editor_add on public.expense_occurrences for insert to authenticated with check (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.has_space_role(e.space_id, array['admin','editor'])
));
create policy expense_occurrences_editor_update on public.expense_occurrences for update to authenticated using (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.has_space_role(e.space_id, array['admin','editor'])
)) with check (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.has_space_role(e.space_id, array['admin','editor'])
));
grant select,insert,update on public.expense_occurrences to authenticated;
create policy expense_revisions_read on public.expense_revisions for select to authenticated using (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.is_space_member(e.space_id)
));
create policy expense_revisions_editor_add on public.expense_revisions for insert to authenticated with check (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.has_space_role(e.space_id, array['admin','editor'])
));
create policy expense_revisions_editor_update on public.expense_revisions for update to authenticated using (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.has_space_role(e.space_id, array['admin','editor'])
)) with check (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.has_space_role(e.space_id, array['admin','editor'])
));
grant select,insert,update on public.expense_revisions to authenticated;



-- Recurring income is projected from one source. Individual payments are stored as overrides.
alter table public.income
  add column recurrence_interval smallint not null default 1,
  add column recurrence_end_date date,
  add column recurrence_amount bigint,
  add constraint income_recurrence_interval_valid check (
    recurrence_interval = 1 or (recurrence = 'weekly' and recurrence_interval = 4)
  ),
  add constraint income_recurrence_end_valid check (
    recurrence_end_date is null or recurrence_end_date >= expected_date
  ),
  add constraint income_recurrence_amount_valid check (
    recurrence_amount is null or recurrence_amount >= 0
  );

create table public.income_occurrences (
  income_id uuid not null references public.income(id) on delete cascade,
  scheduled_date date not null,
  expected_date date not null,
  expected_amount bigint not null check (expected_amount >= 0),
  received_amount bigint not null default 0 check (received_amount >= 0),
  received_date date,
  status text not null default 'expected' check (status in ('expected','received')),
  allocation_type text not null default 'unassigned',
  destination_month date,
  updated_at timestamptz not null default now(),
  primary key (income_id, scheduled_date),
  constraint income_occurrence_allocation_valid check (
    (allocation_type = 'month' and destination_month is not null and extract(day from destination_month) = 1)
    or (allocation_type in ('unassigned','reserve') and destination_month is null)
  )
);
alter table public.income_occurrences enable row level security;
create policy income_occurrences_read on public.income_occurrences for select to authenticated using (exists (
  select 1 from public.income i where i.id=income_id and app_private.is_space_member(i.space_id)
));
create policy income_occurrences_add on public.income_occurrences for insert to authenticated with check (exists (
  select 1 from public.income i where i.id=income_id and app_private.has_space_role(i.space_id,array['admin','editor'])
));
create policy income_occurrences_update on public.income_occurrences for update to authenticated using (exists (
  select 1 from public.income i where i.id=income_id and app_private.has_space_role(i.space_id,array['admin','editor'])
)) with check (exists (
  select 1 from public.income i where i.id=income_id and app_private.has_space_role(i.space_id,array['admin','editor'])
));
revoke all on public.income_occurrences from public,anon,authenticated;
grant select,insert,update on public.income_occurrences to authenticated;


-- List only members of a space the caller belongs to.
create or replace function app_private.list_space_members(target_space uuid)
returns table(user_id uuid,email text,role text,is_creator boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app_private.is_space_member(target_space) then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  return query
    select m.user_id,u.email::text,m.role,(s.created_by=m.user_id)
    from public.space_members m
    join auth.users u on u.id=m.user_id
    join public.spaces s on s.id=m.space_id
    where m.space_id=target_space
    order by (s.created_by=m.user_id) desc, m.role, u.email;
end;
$$;
revoke all on function app_private.list_space_members(uuid) from public,anon,authenticated;
grant execute on function app_private.list_space_members(uuid) to authenticated;

create or replace function public.list_space_members(target_space uuid)
returns table(user_id uuid,email text,role text,is_creator boolean)
language sql stable security invoker set search_path = '' as $$
  select * from app_private.list_space_members(target_space);
$$;
revoke all on function public.list_space_members(uuid) from public,anon,authenticated;
grant execute on function public.list_space_members(uuid) to authenticated;

-- A space creator cannot be removed or demoted through membership management.
create or replace function app_private.protect_space_creator()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.spaces s where s.id=old.space_id and s.created_by=old.user_id) then
    if tg_op='DELETE' then
      raise exception 'O fundador não pode ser removido' using errcode='42501';
    end if;
    if new.space_id is distinct from old.space_id or new.user_id is distinct from old.user_id
       or new.role is distinct from 'admin' then
      raise exception 'O fundador deve permanecer administrador' using errcode='42501';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  if old.user_id=auth.uid() and new.role is distinct from old.role then
    raise exception 'Não altere seu próprio nível de acesso' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function app_private.protect_space_creator() from public,anon,authenticated;
create trigger protect_space_creator_membership before update or delete on public.space_members
  for each row execute function app_private.protect_space_creator();

create or replace function app_private.protect_space_owner_id()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.created_by is distinct from old.created_by then
    raise exception 'O fundador do espaço não pode ser alterado' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function app_private.protect_space_owner_id() from public,anon,authenticated;
create trigger protect_space_owner_id before update on public.spaces
  for each row execute function app_private.protect_space_owner_id();

create policy invites_admin_update on public.space_invites for update to authenticated
  using (app_private.has_space_role(space_id,array['admin']))
  with check (app_private.has_space_role(space_id,array['admin']) and role in ('editor','viewer'));


-- List only members of a space the caller belongs to.
create or replace function app_private.list_space_members(target_space uuid)
returns table(user_id uuid,email text,role text,is_creator boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app_private.is_space_member(target_space) then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  return query
    select m.user_id,u.email::text,m.role,(s.created_by=m.user_id)
    from public.space_members m
    join auth.users u on u.id=m.user_id
    join public.spaces s on s.id=m.space_id
    where m.space_id=target_space
    order by (s.created_by=m.user_id) desc, m.role, u.email;
end;
$$;
revoke all on function app_private.list_space_members(uuid) from public,anon,authenticated;
grant execute on function app_private.list_space_members(uuid) to authenticated;

create or replace function public.list_space_members(target_space uuid)
returns table(user_id uuid,email text,role text,is_creator boolean)
language sql stable security invoker set search_path = '' as $$
  select * from app_private.list_space_members(target_space);
$$;
revoke all on function public.list_space_members(uuid) from public,anon,authenticated;
grant execute on function public.list_space_members(uuid) to authenticated;

-- A space creator cannot be removed or demoted through membership management.
create or replace function app_private.protect_space_creator()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.spaces s where s.id=old.space_id and s.created_by=old.user_id) then
    if tg_op='DELETE' then
      raise exception 'O fundador não pode ser removido' using errcode='42501';
    end if;
    if new.space_id is distinct from old.space_id or new.user_id is distinct from old.user_id
       or new.role is distinct from 'admin' then
      raise exception 'O fundador deve permanecer administrador' using errcode='42501';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  if old.user_id=auth.uid() and new.role is distinct from old.role then
    raise exception 'Não altere seu próprio nível de acesso' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function app_private.protect_space_creator() from public,anon,authenticated;
drop trigger if exists protect_space_creator_membership on public.space_members;
create trigger protect_space_creator_membership before update or delete on public.space_members
  for each row execute function app_private.protect_space_creator();

create or replace function app_private.protect_space_owner_id()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.created_by is distinct from old.created_by then
    raise exception 'O fundador do espaço não pode ser alterado' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function app_private.protect_space_owner_id() from public,anon,authenticated;
drop trigger if exists protect_space_owner_id on public.spaces;
create trigger protect_space_owner_id before update on public.spaces
  for each row execute function app_private.protect_space_owner_id();

drop policy if exists invites_admin_update on public.space_invites;
create policy invites_admin_update on public.space_invites for update to authenticated
  using (app_private.has_space_role(space_id,array['admin']))
  with check (app_private.has_space_role(space_id,array['admin']) and role in ('editor','viewer'));

-- Check the verified address in Auth when an invited person accepts.
create or replace function app_private.can_accept_space_invite(target_space uuid,target_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and target_role in ('editor','viewer') and exists (
    select 1 from auth.users u join public.space_invites i on lower(i.email)=lower(u.email)
    where u.id=auth.uid() and u.email_confirmed_at is not null
      and i.space_id=target_space and i.role=target_role
  );
$$;
revoke all on function app_private.can_accept_space_invite(uuid,text) from public,anon,authenticated;
grant execute on function app_private.can_accept_space_invite(uuid,text) to authenticated;
drop policy members_admin_add on public.space_members;
drop policy if exists members_admin_add on public.space_members;
create policy members_admin_add on public.space_members for insert to authenticated with check (
  (user_id=(select auth.uid()) and role='admin' and exists (
    select 1 from public.spaces s where s.id=space_id and s.created_by=(select auth.uid())
  ))
  or app_private.has_space_role(space_id,array['admin'])
  or (user_id=(select auth.uid()) and app_private.can_accept_space_invite(space_id,role))
);


-- Store the ready-to-share message with each invitation.
alter table public.space_invites add column if not exists message_text text;

create or replace function app_private.set_space_invite_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare space_name text;
begin
  select s.name into space_name from public.spaces s where s.id=new.space_id;
  if space_name is null then
    raise exception 'Espaço não encontrado';
  end if;
  new.message_text := 'Olá! Você foi convidado para acessar o espaço ' || space_name ||
    ' no Meu Espaço Financeiro.' || chr(10) || chr(10) ||
    'Acesse https://monthly-financial-planner.vercel.app/?convite=' || new.id::text ||
    ' e crie sua conta com o e-mail ' ||
    new.email || '. Se já tiver uma conta, entre com esse mesmo e-mail.' ||
    chr(10) || chr(10) || 'Confirme seu e-mail para acessar o espaço.';
  return new;
end;
$$;
revoke all on function app_private.set_space_invite_message() from public,anon,authenticated;
drop trigger if exists set_space_invite_message on public.space_invites;
create trigger set_space_invite_message before insert or update on public.space_invites
  for each row execute function app_private.set_space_invite_message();

-- Populate invitations that already exist.
update public.space_invites set message_text = '';
alter table public.space_invites alter column message_text set not null;

create or replace function app_private.refresh_invite_messages_on_space_rename()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.space_invites set message_text = '' where space_id=new.id;
  return new;
end;
$$;
revoke all on function app_private.refresh_invite_messages_on_space_rename() from public,anon,authenticated;
drop trigger if exists refresh_invite_messages_on_space_rename on public.spaces;
create trigger refresh_invite_messages_on_space_rename after update of name on public.spaces
  for each row when (old.name is distinct from new.name)
  execute function app_private.refresh_invite_messages_on_space_rename();
