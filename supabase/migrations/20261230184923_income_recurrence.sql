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
