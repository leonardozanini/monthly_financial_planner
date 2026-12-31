-- Consume invitations on membership creation and invalidate them on removal.
-- The existing RLS policies remain in force.
create or replace function app_private.guard_membership_identity_and_invite()
returns trigger language plpgsql security definer set search_path = '' as $$
declare invite_id uuid;
begin
  if tg_op = 'UPDATE' then
    if new.space_id is distinct from old.space_id or new.user_id is distinct from old.user_id then
      raise exception 'Membership identity cannot be changed' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Administrators and the initial space creator can add members directly.
  -- Other authenticated callers must lock a confirmed, matching invitation.
  if current_setting('role', true) = 'authenticated'
     and not app_private.has_space_role(new.space_id, array['admin']::text[])
     and not (new.user_id = auth.uid() and new.role = 'admin' and exists (
       select 1 from public.spaces s where s.id = new.space_id and s.created_by = auth.uid()
     )) then
    if new.user_id is distinct from auth.uid() or new.role not in ('editor', 'viewer') then
      raise exception 'Acesso negado' using errcode = '42501';
    end if;
    select i.id into invite_id
      from public.space_invites i join auth.users u on lower(u.email) = lower(i.email)
      where i.space_id = new.space_id and i.role = new.role
        and u.id = auth.uid() and u.email_confirmed_at is not null
      for update of i;
    if invite_id is null then
      raise exception 'Convite inválido ou revogado' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create or replace function app_private.invalidate_membership_invites()
returns trigger language plpgsql security definer set search_path = '' as $$
declare member_space uuid; member_user uuid;
begin
  if tg_op = 'DELETE' then
    member_space := old.space_id; member_user := old.user_id;
  else
    member_space := new.space_id; member_user := new.user_id;
  end if;
  delete from public.space_invites i using auth.users u
    where i.space_id = member_space and u.id = member_user and lower(i.email) = lower(u.email);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function app_private.guard_membership_identity_and_invite() from public, anon, authenticated;
revoke all on function app_private.invalidate_membership_invites() from public, anon, authenticated;

create trigger guard_membership_identity_and_invite
  before insert or update on public.space_members for each row
  execute function app_private.guard_membership_identity_and_invite();
create trigger invalidate_membership_invites
  after insert or delete on public.space_members for each row
  execute function app_private.invalidate_membership_invites();


-- Transactional regression check. All synthetic fixtures are rolled back.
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
  begin
  insert into auth.users(id,email,email_confirmed_at) values
    (owner_id,owner_id::text || '@example.invalid',now()),(viewer_id,viewer_email,now());
  insert into public.spaces(id,name,created_by) values(space_id_test,'Synthetic security test',owner_id);
  insert into public.space_members(space_id,user_id,role) values(space_id_test,owner_id,'admin');
  insert into public.space_invites(space_id,email,role,created_by) values(space_id_test,viewer_email,'viewer',owner_id);
  insert into public.expenses(id,space_id,description,amount,due_date,created_by)
    values(expense_id_test,space_id_test,'Synthetic expense',100,current_date,owner_id);

  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claim.sub',viewer_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',viewer_id,'role','authenticated','email',viewer_email)::text,true);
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
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
  -- Simulate a legacy unconsumed invitation for an existing member.
  insert into public.space_invites(space_id,email,role,created_by) values(space_id_test,viewer_email,'viewer',owner_id);
  delete from public.space_members where space_id=space_id_test and user_id=viewer_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Admin could not revoke access'; end if;
  perform set_config('request.jwt.claim.sub',viewer_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',viewer_id,'role','authenticated','email',viewer_email)::text,true);
  begin
    insert into public.space_members(space_id,user_id,role) values(space_id_test,viewer_id,'viewer');
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'Revoked viewer rejoined'; end if;
  select count(*) into n from public.expenses where id=expense_id_test;
  if n <> 0 then raise exception 'Revoked viewer still reads expenses'; end if;
  raise exception 'Rollback synthetic fixtures' using errcode='PZ001';
  exception when sqlstate 'PZ001' then null;
  end;
end;
$test$;
