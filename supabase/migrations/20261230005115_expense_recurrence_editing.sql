alter table public.expenses add column if not exists recurrence_end_date date;
alter table public.expenses add constraint expenses_recurrence_end_check check (recurrence_end_date is null or recurrence_end_date >= due_date);
alter table public.expense_occurrences
  add column if not exists description text check (description is null or length(trim(description)) between 1 and 160),
  add column if not exists amount bigint check (amount is null or amount > 0),
  add column if not exists category text,
  add column if not exists essential boolean,
  add column if not exists reminder boolean,
  add column if not exists due_date_override date;

create table if not exists public.expense_revisions (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  effective_date date not null,
  description text not null check (length(trim(description)) between 1 and 160),
  amount bigint not null check (amount > 0),
  category text not null,
  essential boolean not null,
  reminder boolean not null,
  primary key (expense_id, effective_date)
);
alter table public.expense_revisions enable row level security;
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
grant select, insert, update on public.expense_revisions to authenticated;

