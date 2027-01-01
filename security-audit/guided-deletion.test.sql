-- Test project only. This exception rolls back every fixture.
do $test$
declare owner_id uuid:=gen_random_uuid(); successor uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid(); admin_id uuid:=gen_random_uuid();
  sid_owner uuid:=gen_random_uuid(); sid_next uuid:=gen_random_uuid();
  sid_other uuid:=gen_random_uuid(); sid_admin uuid:=gen_random_uuid();
  space_a uuid:=gen_random_uuid(); space_b uuid:=gen_random_uuid(); expense_id uuid:=gen_random_uuid();
  result jsonb;
begin
  insert into auth.users(id,email,email_confirmed_at)
    select id,id::text||'@example.invalid',now() from unnest(array[owner_id,successor,outsider,admin_id]) id;
  insert into auth.sessions(id,user_id,created_at,updated_at) values
    (sid_owner,owner_id,now(),now()),(sid_next,successor,now(),now()),
    (sid_other,outsider,now(),now()),(sid_admin,admin_id,now(),now());
  insert into app_private.system_admins(user_id) values(admin_id);
  insert into public.spaces(id,name,created_by) values(space_a,'Transfer test',owner_id),(space_b,'Closure test',owner_id);
  insert into public.space_members(space_id,user_id,role) values
    (space_a,owner_id,'admin'),(space_a,successor,'viewer'),(space_b,owner_id,'admin'),(space_b,successor,'viewer');
  insert into public.expenses(id,space_id,description,amount,due_date,created_by)
    values(expense_id,space_a,'Test',100,current_date,owner_id);
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated','session_id',sid_owner)::text,true);
  perform public.request_account_deletion();
  perform public.guided_account_deletion('offer',space_a,successor);
  perform public.cancel_account_deletion_request();
  perform set_config('request.jwt.claim.sub',successor::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',successor,'role','authenticated','session_id',sid_next)::text,true);
  result:=public.guided_account_deletion('state');
  if jsonb_array_length(result->'offers')<>0 then raise exception 'cancelled offer still active'; end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated','session_id',sid_owner)::text,true);
  perform public.request_account_deletion();
  result:=public.guided_account_deletion('offer',space_a,successor);
  if jsonb_array_length(result->'spaces')<>2 then raise exception 'owned spaces missing'; end if;
  perform public.guided_account_deletion('request_close',space_b);
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',outsider,'role','authenticated','session_id',sid_other)::text,true);
  begin
    perform public.guided_account_deletion('accept',space_a);
    raise exception 'outsider accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.guided_account_deletion('approve_close',space_b,null,'Closure test');
    raise exception 'outsider approved closure';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',successor::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',successor,'role','authenticated','session_id',sid_next)::text,true);
  result:=public.guided_account_deletion('state');
  if jsonb_array_length(result->'offers')<>1 then raise exception 'offer missing'; end if;
  perform public.guided_account_deletion('accept',space_a);
  perform set_config('role','none',true);
  if not exists(select 1 from public.spaces where id=space_a and created_by=successor)
    or not exists(select 1 from public.space_members where space_id=space_a and user_id=successor and role='admin')
    or not exists(select 1 from public.space_members where space_id=space_a and user_id=owner_id and role='editor')
    or not exists(select 1 from public.expenses where id=expense_id) then raise exception 'transfer failed'; end if;
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated','session_id',sid_admin)::text,true);
  begin
    perform public.guided_account_deletion('approve_close',space_b,null,'Wrong name');
    raise exception 'wrong confirmation accepted';
  exception when invalid_parameter_value then null; end;
  perform public.guided_account_deletion('approve_close',space_b,null,'Closure test');
  perform set_config('role','none',true);
  if exists(select 1 from public.spaces where id=space_b) then raise exception 'space not closed'; end if;
  if not exists(select 1 from app_private.account_notices where user_id=successor and kind='space_closed') then
    raise exception 'closure notice missing'; end if;
  raise exception 'GUIDED_DELETION_PASS_ROLLBACK';
end $test$;
