begin;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000001','admin@test.invalid'),('00000000-0000-0000-0000-000000000002','viewer@test.invalid');
insert into auth.sessions(id,user_id,created_at,updated_at) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',now(),now()),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002',now(),now());
insert into public.spaces(id,name,created_by) values ('20000000-0000-0000-0000-000000000001','Test','00000000-0000-0000-0000-000000000001');
insert into public.space_members values ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','admin'),
 ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','viewer');
insert into public.expenses(id,space_id,description,amount,due_date,created_by) values
 ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','Reserva',10000,'2026-12-09','00000000-0000-0000-0000-000000000001');
insert into public.expense_occurrences(expense_id,occurrence_date,status,description,amount) values
 ('30000000-0000-0000-0000-000000000001','2027-01-09','pending','Reserva',10000),
 ('30000000-0000-0000-0000-000000000001','2027-02-09','paid','Reserva paga',11000);
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"10000000-0000-0000-0000-000000000001"}',true);
select public.save_expense_future('30000000-0000-0000-0000-000000000001','2027-01-09','Reserva nova',15000,'Investimentos',true,false);
do $$ begin
 if not exists(select 1 from public.expense_occurrences where occurrence_date='2027-01-09' and status='pending' and amount is null) then raise exception 'Pending override not cleared'; end if;
 if not exists(select 1 from public.expense_occurrences where occurrence_date='2027-02-09' and status='paid' and amount=11000) then raise exception 'Paid snapshot changed'; end if;
 if not exists(select 1 from public.expense_revisions where effective_date='2027-01-09' and amount=15000) then raise exception 'Revision missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
select set_config('request.jwt.claims','{"session_id":"10000000-0000-0000-0000-000000000002"}',true);
do $$ begin
 begin
  perform public.save_expense_future('30000000-0000-0000-0000-000000000001','2027-01-09','Unauthorized',1,'Outros',false,false);
  raise exception 'Viewer unexpectedly allowed';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
select 'FUTURE_EXPENSE_PASS_ROLLBACK';
