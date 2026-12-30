-- Additive changes. Existing income and expense records are preserved.
alter table public.income
  add column if not exists allocation_type text not null default 'unassigned',
  add column if not exists destination_month date;
alter table public.income add constraint income_allocation_valid check (
  (allocation_type = 'month' and destination_month is not null and extract(day from destination_month) = 1)
  or (allocation_type in ('unassigned','reserve') and destination_month is null)
);
alter table public.expenses add column if not exists paid_date date;
alter table public.expense_occurrences add column if not exists paid_date date;
