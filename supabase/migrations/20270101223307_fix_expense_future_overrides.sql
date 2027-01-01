create or replace function public.save_expense_future(
  p_expense uuid, p_effective date, p_description text, p_amount bigint,
  p_category text, p_essential boolean, p_reminder boolean
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  e public.expenses%rowtype;
  o public.expense_occurrences%rowtype;
  r public.expense_revisions%rowtype;
  result public.expense_revisions%rowtype;
begin
  if auth.uid() is null or not app_security.has_active_session() then
    raise exception 'Active session required' using errcode = '42501';
  end if;
  select * into e from public.expenses where id = p_expense for update;
  if not found or not app_private.has_space_role(e.space_id, array['admin','editor']) then
    raise exception 'Permission denied' using errcode = '42501';
  end if;
  if e.recurrence not in ('weekly','monthly','annual') or p_effective < e.due_date
     or p_effective is null or p_description is null or length(trim(p_description)) not between 1 and 160
     or p_amount is null or p_amount <= 0 or p_category is null or p_essential is null or p_reminder is null then
    raise exception 'Invalid expense revision' using errcode = '22023';
  end if;

  -- Preserve the values of paid occurrences before changing the series.
  if e.status = 'paid' and e.due_date >= p_effective and not exists (
    select 1 from public.expense_occurrences where expense_id = e.id and occurrence_date = e.due_date
  ) then
    select * into r from public.expense_revisions where expense_id = e.id and effective_date <= e.due_date
      order by updated_at desc, effective_date desc limit 1;
    insert into public.expense_occurrences(expense_id, occurrence_date, status, paid_date, description, amount, category, essential, reminder, updated_by)
    values(e.id, e.due_date, 'paid', e.paid_date, coalesce(r.description,e.description), coalesce(r.amount,e.amount),
      coalesce(r.category,e.category), coalesce(r.essential,e.essential), coalesce(r.reminder,e.reminder), auth.uid());
  end if;
  for o in select * from public.expense_occurrences where expense_id = e.id and occurrence_date >= p_effective and status = 'paid' for update loop
    select * into r from public.expense_revisions where expense_id = e.id and effective_date <= o.occurrence_date
      order by updated_at desc, effective_date desc limit 1;
    update public.expense_occurrences set
      description = coalesce(o.description,r.description,e.description), amount = coalesce(o.amount,r.amount,e.amount),
      category = coalesce(o.category,r.category,e.category), essential = coalesce(o.essential,r.essential,e.essential),
      reminder = coalesce(o.reminder,r.reminder,e.reminder)
    where expense_id = e.id and occurrence_date = o.occurrence_date;
  end loop;

  -- A series edit supersedes earlier per-occurrence values for unpaid items.
  update public.expense_occurrences set description = null, amount = null, category = null,
    essential = null, reminder = null, updated_at = clock_timestamp(), updated_by = auth.uid()
  where expense_id = e.id and occurrence_date >= p_effective and status <> 'paid';
  insert into public.expense_revisions(expense_id,effective_date,description,amount,category,essential,reminder,updated_at)
  values(e.id,p_effective,trim(p_description),p_amount,p_category,p_essential,p_reminder,clock_timestamp())
  on conflict (expense_id,effective_date) do update set description = excluded.description, amount = excluded.amount,
    category = excluded.category, essential = excluded.essential, reminder = excluded.reminder, updated_at = excluded.updated_at
  returning * into result;
  return to_jsonb(result);
end;
$$;
revoke all on function public.save_expense_future(uuid,date,text,bigint,text,boolean,boolean) from public, anon;
grant execute on function public.save_expense_future(uuid,date,text,bigint,text,boolean,boolean) to authenticated;
