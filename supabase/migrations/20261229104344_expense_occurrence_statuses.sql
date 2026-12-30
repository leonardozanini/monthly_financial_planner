create table if not exists public.expense_occurrences (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  occurrence_date date not null,
  status text not null default 'pending' check (status in ('pending','awaiting','paid')),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  primary key (expense_id, occurrence_date)
);

alter table public.expense_occurrences enable row level security;

drop policy if exists expense_occurrences_read on public.expense_occurrences;
create policy expense_occurrences_read on public.expense_occurrences
for select to authenticated using (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.is_space_member(e.space_id)
));

drop policy if exists expense_occurrences_editor_add on public.expense_occurrences;
create policy expense_occurrences_editor_add on public.expense_occurrences
for insert to authenticated with check (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.has_space_role(e.space_id, array['admin','editor'])
));

drop policy if exists expense_occurrences_editor_update on public.expense_occurrences;
create policy expense_occurrences_editor_update on public.expense_occurrences
for update to authenticated using (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.has_space_role(e.space_id, array['admin','editor'])
)) with check (exists (
  select 1 from public.expenses e where e.id = expense_id and app_private.has_space_role(e.space_id, array['admin','editor'])
));

grant select, insert, update on public.expense_occurrences to authenticated;

