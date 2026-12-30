-- List only members of a space the caller belongs to.
create or replace function app_private.list_space_members(target_space uuid)
returns table(user_id uuid,email text,role text,is_creator boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app_private.is_space_member(target_space) then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  return query
    select m.user_id,u.email::text,m.role,(s.created_by=m.user_id)
    from public.space_members m
    join auth.users u on u.id=m.user_id
    join public.spaces s on s.id=m.space_id
    where m.space_id=target_space
    order by (s.created_by=m.user_id) desc, m.role, u.email;
end;
$$;
revoke all on function app_private.list_space_members(uuid) from public,anon,authenticated;
grant execute on function app_private.list_space_members(uuid) to authenticated;

create or replace function public.list_space_members(target_space uuid)
returns table(user_id uuid,email text,role text,is_creator boolean)
language sql stable security invoker set search_path = '' as $$
  select * from app_private.list_space_members(target_space);
$$;
revoke all on function public.list_space_members(uuid) from public,anon,authenticated;
grant execute on function public.list_space_members(uuid) to authenticated;

-- A space creator cannot be removed or demoted through membership management.
create or replace function app_private.protect_space_creator()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.spaces s where s.id=old.space_id and s.created_by=old.user_id) then
    if tg_op='DELETE' then
      raise exception 'O fundador não pode ser removido' using errcode='42501';
    end if;
    if new.space_id is distinct from old.space_id or new.user_id is distinct from old.user_id
       or new.role is distinct from 'admin' then
      raise exception 'O fundador deve permanecer administrador' using errcode='42501';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  if old.user_id=auth.uid() and new.role is distinct from old.role then
    raise exception 'Não altere seu próprio nível de acesso' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function app_private.protect_space_creator() from public,anon,authenticated;
create trigger protect_space_creator_membership before update or delete on public.space_members
  for each row execute function app_private.protect_space_creator();

create or replace function app_private.protect_space_owner_id()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.created_by is distinct from old.created_by then
    raise exception 'O fundador do espaço não pode ser alterado' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function app_private.protect_space_owner_id() from public,anon,authenticated;
create trigger protect_space_owner_id before update on public.spaces
  for each row execute function app_private.protect_space_owner_id();

create policy invites_admin_update on public.space_invites for update to authenticated
  using (app_private.has_space_role(space_id,array['admin']))
  with check (app_private.has_space_role(space_id,array['admin']) and role in ('editor','viewer'));

-- Check the verified address in Auth when an invited person accepts.
create or replace function app_private.can_accept_space_invite(target_space uuid,target_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and target_role in ('editor','viewer') and exists (
    select 1 from auth.users u join public.space_invites i on lower(i.email)=lower(u.email)
    where u.id=auth.uid() and u.email_confirmed_at is not null
      and i.space_id=target_space and i.role=target_role
  );
$$;
revoke all on function app_private.can_accept_space_invite(uuid,text) from public,anon,authenticated;
grant execute on function app_private.can_accept_space_invite(uuid,text) to authenticated;
drop policy members_admin_add on public.space_members;
create policy members_admin_add on public.space_members for insert to authenticated with check (
  (user_id=(select auth.uid()) and role='admin' and exists (
    select 1 from public.spaces s where s.id=space_id and s.created_by=(select auth.uid())
  ))
  or app_private.has_space_role(space_id,array['admin'])
  or (user_id=(select auth.uid()) and app_private.can_accept_space_invite(space_id,role))
);
