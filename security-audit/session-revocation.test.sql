-- Teste com sessões e usuários fictícios. Execute no SQL Editor como postgres.
-- O erro final SESSION_REVOCATION_PASS_ROLLBACK indica sucesso e reverte os dados.
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); n bigint; checks int:=0;
begin
insert into auth.users(id,email,email_confirmed_at) select x,x::text||'@example.invalid',now() from unnest(array[a,b]) x;
insert into auth.sessions(id,user_id,created_at,updated_at) select id,id,now(),now() from auth.users where id=any(array[a,b]);
insert into public.spaces(id,name,created_by) values(s,'Session audit',a);
insert into public.space_members(space_id,user_id,role) values(s,a,'admin'),(s,b,'editor');
insert into public.space_settings(space_id) values(s);
insert into public.expenses(id,space_id,description,amount,due_date,created_by) values(e,s,'Audit only',100,current_date,a);
perform set_config('role','authenticated',true);
perform set_config('request.jwt.claim.sub',b::text,true);
perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'session_id',b,'role','authenticated','email',b::text||'@example.invalid')::text,true);
select count(*) into n from public.expenses where id=e; if n<>1 then raise exception 'editor initial read %',n; end if; checks:=checks+1;
perform set_config('request.jwt.claim.sub',a::text,true);
perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',a,'role','authenticated','email',a::text||'@example.invalid')::text,true);
update public.space_members set role='viewer' where space_id=s and user_id=b; get diagnostics n=row_count; if n<>1 then raise exception 'admin downgrade %',n; end if; checks:=checks+1;
perform set_config('request.jwt.claim.sub',b::text,true);
perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'session_id',b,'role','authenticated','email',b::text||'@example.invalid')::text,true);
select count(*) into n from public.expenses where id=e; if n<>1 then raise exception 'viewer read %',n; end if; checks:=checks+1;
update public.expenses set amount=101 where id=e; get diagnostics n=row_count; if n<>0 then raise exception 'viewer write %',n; end if; checks:=checks+1;
perform set_config('request.jwt.claim.sub',a::text,true);
perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',a,'role','authenticated','email',a::text||'@example.invalid')::text,true);
delete from public.space_members where space_id=s and user_id=b; get diagnostics n=row_count; if n<>1 then raise exception 'admin remove %',n; end if; checks:=checks+1;
perform set_config('request.jwt.claim.sub',b::text,true);
perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'session_id',b,'role','authenticated','email',b::text||'@example.invalid')::text,true);
select count(*) into n from public.expenses where id=e; if n<>0 then raise exception 'removed read %',n; end if; checks:=checks+1;
select count(*) into n from public.spaces where id=s; if n<>0 then raise exception 'removed space %',n; end if; checks:=checks+1;
select count(*) into n from public.space_settings where space_id=s; if n<>0 then raise exception 'removed settings %',n; end if; checks:=checks+1;
update public.expenses set amount=101 where id=e; get diagnostics n=row_count; if n<>0 then raise exception 'removed write %',n; end if; checks:=checks+1;
begin insert into public.space_members(space_id,user_id,role) values(s,b,'editor'); raise exception 'self rejoin allowed'; exception when insufficient_privilege then checks:=checks+1; end;
raise exception 'SESSION_REVOCATION_PASS_ROLLBACK checks=%',checks;
end $test$;

