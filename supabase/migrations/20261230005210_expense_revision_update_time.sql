alter table public.expense_revisions add column if not exists updated_at timestamptz not null default now();

