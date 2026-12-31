-- Run only against an isolated Supabase test database after invitation-guard.sql.
-- All synthetic fixtures are rolled back. No real accounts are used.
begin;
do $test$
declare
  owner_id uuid := gen_random_uuid();
  viewer_id uuid := gen_random_uuid();
  space_id_test uuid := gen_random_uuid();
  expense_id_test uuid := gen_random_uuid();
  viewer_email text := viewer_id::text || '@example.invalid';
  n bigint;
  denied boolean := false;
begin
  insert into auth.users(id,email,email_confirmed_at) values
    (owner_id,owner_id::text || '@example.invalid',now()),(viewer_id,viewer_email,now());
  insert into auth.sessions(id,user_id,created_at,updated_at) values
    (owner_id,owner_id,now(),now()),(viewer_id,viewer_id,now(),now());
  insert into public.spaces(id,name,created_by) values(space_id_test,'Synthetic security test',owner_id);
  insert into public.space_members(space_id,user_id,role) values(space_id_test,owner_id,'admin');
  insert into public.space_invites(space_id,email,role,created_by) values(space_id_test,viewer_email,'viewer',owner_id);
  insert into public.expenses(id,space_id,description,amount,due_date,created_by)
    values(expense_id_test,space_id_test,'Synthetic expense',100,current_date,owner_id);

  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claim.sub',viewer_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',viewer_id,'session_id',viewer_id,'role','authenticated','email',viewer_email)::text,true);
  select count(*) into n from public.expenses where id=expense_id_test;
  if n <> 0 then raise exception 'Outsider read was allowed'; end if;
  insert into public.space_members(space_id,user_id,role) values(space_id_test,viewer_id,'viewer');
  select count(*) into n from public.expenses where id=expense_id_test;
  if n <> 1 then raise exception 'Invited viewer cannot read'; end if;
  select count(*) into n from public.space_invites where space_id=space_id_test and email=viewer_email;
  if n <> 0 then raise exception 'Invitation was not consumed'; end if;
  update public.expenses set amount=200 where id=expense_id_test;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'Viewer modified an expense'; end if;

  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'session_id',owner_id,'role','authenticated')::text,true);
  delete from public.space_members where space_id=space_id_test and user_id=viewer_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Admin could not revoke access'; end if;
  perform set_config('request.jwt.claim.sub',viewer_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',viewer_id,'session_id',viewer_id,'role','authenticated','email',viewer_email)::text,true);
  begin
    insert into public.space_members(space_id,user_id,role) values(space_id_test,viewer_id,'viewer');
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'Revoked viewer rejoined'; end if;
  select count(*) into n from public.expenses where id=expense_id_test;
  if n <> 0 then raise exception 'Revoked viewer still reads expenses'; end if;
end;
$test$;
rollback;

