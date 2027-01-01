-- Execute only on a test Supabase project after the migration.
-- ACCOUNT_DELETION_PASS_ROLLBACK indicates success. All fixtures roll back.
do $test$
declare owner_id uuid:=gen_random_uuid(); member_id uuid:=gen_random_uuid();
  session_id uuid:=gen_random_uuid(); owner_session uuid:=gen_random_uuid();
  space_id uuid:=gen_random_uuid(); expense_id uuid:=gen_random_uuid();
  result jsonb; n bigint;
begin
  insert into auth.users(id,email,email_confirmed_at) values
    (owner_id,owner_id::text||'@example.invalid',now()),(member_id,member_id::text||'@example.invalid',now());
  insert into auth.sessions(id,user_id,created_at,updated_at) values(session_id,member_id,now(),now());
  insert into auth.sessions(id,user_id,created_at,updated_at) values(owner_session,owner_id,now(),now());
  insert into public.spaces(id,name,created_by) values(space_id,'Test space',owner_id);
  insert into public.space_members(space_id,user_id,role) values(space_id,owner_id,'admin'),(space_id,member_id,'editor');
  insert into public.expenses(id,space_id,description,amount,due_date,created_by)
    values(expense_id,space_id,'Test only',100,current_date,member_id);
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claim.sub',member_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member_id,'role','authenticated','session_id',session_id)::text,true);
  result:=public.request_account_deletion();
  if result->>'status' <> 'pending' then raise exception 'request failed'; end if;
  result:=public.request_account_deletion();
  if result->>'status' <> 'pending' then raise exception 'repeat failed'; end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated','session_id',owner_session)::text,true);
  result:=public.account_deletion_request_status();
  if result->>'status' <> 'none' then raise exception 'another account request visible'; end if;
  perform set_config('request.jwt.claim.sub',member_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member_id,'role','authenticated','session_id',session_id)::text,true);
  result:=public.cancel_account_deletion_request();
  if result->>'status' <> 'cancelled' then raise exception 'cancel failed'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member_id,'role','authenticated','session_id',gen_random_uuid())::text,true);
  begin
    perform public.request_account_deletion();
    raise exception 'invalid session accepted';
  exception when insufficient_privilege then null; end;
  perform set_config('role','none',true);
  delete from auth.users where id=member_id;
  select count(*) into n from public.expenses where id=expense_id and created_by is null;
  if n<>1 then raise exception 'shared expense not preserved'; end if;
  raise exception 'ACCOUNT_DELETION_PASS_ROLLBACK';
end $test$;
