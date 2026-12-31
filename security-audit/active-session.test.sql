-- O erro ACTIVE_SESSION_PASS_ROLLBACK indica sucesso e desfaz os dados fictícios.
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); n bigint; checks int:=0;
begin
insert into auth.users(id,email,email_confirmed_at) select x,x::text||'@example.invalid',now() from unnest(array[a,b]) x;
insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,b,now(),now());
insert into public.spaces(id,name,created_by) values(s,'Session audit',a);
insert into public.space_members(space_id,user_id,role) values(s,a,'admin'),(s,b,'editor');
insert into public.expenses(id,space_id,description,amount,due_date,created_by) values(e,s,'Audit only',100,current_date,a);
perform set_config('role','authenticated',true);
perform set_config('request.jwt.claim.sub',b::text,true);
perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','session_id',sid)::text,true);
if not app_security.has_active_session() then raise exception 'valid session rejected'; end if; checks:=checks+1;
select count(*) into n from public.expenses where id=e; if n<>1 then raise exception 'valid read %',n; end if; checks:=checks+1;
update public.expenses set amount=101 where id=e; get diagnostics n=row_count; if n<>1 then raise exception 'valid update %',n; end if; checks:=checks+1;
perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','session_id',gen_random_uuid())::text,true);
if app_security.has_active_session() then raise exception 'unknown session accepted'; end if; checks:=checks+1;
select count(*) into n from public.expenses where id=e; if n<>0 then raise exception 'unknown session read %',n; end if; checks:=checks+1;
perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
if app_security.has_active_session() then raise exception 'missing session accepted'; end if; checks:=checks+1;
perform set_config('role','none',true);
delete from auth.sessions where id=sid;
perform set_config('role','authenticated',true);
perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','session_id',sid)::text,true);
if app_security.has_active_session() then raise exception 'revoked session accepted'; end if; checks:=checks+1;
select count(*) into n from public.expenses where id=e; if n<>0 then raise exception 'revoked read %',n; end if; checks:=checks+1;
select count(*) into n from public.spaces where id=s; if n<>0 then raise exception 'revoked space %',n; end if; checks:=checks+1;
select count(*) into n from public.space_members where space_id=s; if n<>0 then raise exception 'revoked members %',n; end if; checks:=checks+1;
update public.expenses set amount=102 where id=e; get diagnostics n=row_count; if n<>0 then raise exception 'revoked write %',n; end if; checks:=checks+1;
begin insert into public.expenses(id,space_id,description,amount,due_date,created_by) values(gen_random_uuid(),s,'Audit rejected',100,current_date,b); raise exception 'revoked insert accepted'; exception when insufficient_privilege then checks:=checks+1; end;
raise exception 'ACTIVE_SESSION_PASS_ROLLBACK checks=%',checks;
end $test$;

