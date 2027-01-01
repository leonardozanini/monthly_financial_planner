-- Choices are private. Only the authenticated RPC can change them.
create table app_private.space_deletion_choices (
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid not null,
  space_name text not null,
  successor_id uuid references auth.users(id) on delete set null,
  status text not null check (status in ('transfer_pending','transferring','transferred',
    'transfer_declined','closure_pending','closure_declined','closed','cancelled')),
  updated_at timestamptz not null default now(),
  primary key(owner_id,space_id)
);
create unique index one_active_space_choice on app_private.space_deletion_choices(space_id)
  where status in ('transfer_pending','transferring','closure_pending');
create table app_private.account_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  space_name text not null,
  kind text not null check (kind in ('transfer_offer','transfer_accepted','transfer_declined',
    'transfer_cancelled','closure_requested','closure_rejected','space_closed')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
alter table app_private.space_deletion_choices enable row level security;
alter table app_private.account_notices enable row level security;
revoke all on app_private.space_deletion_choices,app_private.account_notices from public,anon,authenticated;

create function app_private.add_account_notice(recipient uuid,space_label text,notice_kind text)
returns void language sql security definer set search_path='' as $$
  insert into app_private.account_notices(user_id,space_name,kind)
    select recipient,space_label,notice_kind where recipient is not null;
$$;
revoke all on function app_private.add_account_notice(uuid,text,text) from public,anon,authenticated;

-- Only the transient state inside the acceptance transaction permits an ownership change.
create or replace function app_private.protect_space_owner_id()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.created_by is distinct from old.created_by and not exists (
    select 1 from app_private.space_deletion_choices c where c.space_id=old.id
      and c.owner_id=old.created_by and c.successor_id=new.created_by and c.status='transferring'
  ) then raise exception 'Transferência não autorizada' using errcode='42501'; end if;
  return new;
end;
$$;
revoke all on function app_private.protect_space_owner_id() from public,anon,authenticated;

create or replace function app_private.protect_space_creator()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.spaces s where s.id=old.space_id and s.created_by=old.user_id) then
    if tg_op='DELETE' then raise exception 'O fundador não pode ser removido' using errcode='42501'; end if;
    if new.space_id is distinct from old.space_id or new.user_id is distinct from old.user_id
      or new.role is distinct from 'admin' then
      raise exception 'O fundador deve permanecer administrador' using errcode='42501';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  if old.user_id=auth.uid() and new.role is distinct from old.role and not (
    new.role='admin' and new.space_id=old.space_id and new.user_id=old.user_id and exists (
      select 1 from app_private.space_deletion_choices c where c.space_id=old.space_id
        and c.successor_id=old.user_id and c.status='transferring'
    )
  ) then raise exception 'Não altere seu próprio nível de acesso' using errcode='42501'; end if;
  return new;
end;
$$;
revoke all on function app_private.protect_space_creator() from public,anon,authenticated;

create function app_private.cancel_guided_choices(owner_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare c app_private.space_deletion_choices%rowtype;
begin
  for c in select * from app_private.space_deletion_choices where owner_id=owner_user
    and status in ('transfer_pending','closure_pending') for update loop
    if c.status='transfer_pending' then
      perform app_private.add_account_notice(c.successor_id,c.space_name,'transfer_cancelled');
    end if;
    if c.status='closure_pending' then
      insert into app_private.account_notices(user_id,space_name,kind)
        select user_id,c.space_name,'closure_rejected' from public.space_members where space_id=c.space_id;
    end if;
    update app_private.space_deletion_choices set status='cancelled',updated_at=now()
      where owner_id=c.owner_id and space_id=c.space_id;
  end loop;
end;
$$;
revoke all on function app_private.cancel_guided_choices(uuid) from public,anon,authenticated;

create or replace function public.cancel_account_deletion_request()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_security.has_active_session() then
    raise exception 'Sessão válida necessária' using errcode='42501';
  end if;
  update app_private.account_deletion_requests set status='cancelled',updated_at=now()
    where user_id=auth.uid() and status='pending';
  perform app_private.cancel_guided_choices(auth.uid());
  return public.account_deletion_request_status();
end;
$$;
revoke all on function public.cancel_account_deletion_request() from public,anon;
grant execute on function public.cancel_account_deletion_request() to authenticated;

create function app_private.guided_deletion_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); pending boolean; system_admin boolean; result jsonb;
begin
  if me is null or not app_security.has_active_session() then
    raise exception 'Sessão válida necessária' using errcode='42501';
  end if;
  select exists(select 1 from app_private.account_deletion_requests r
    where r.user_id=me and r.status='pending') into pending;
  system_admin:=app_private.is_system_admin();
  select jsonb_build_object(
    'pending',pending,'is_system_admin',system_admin,
    'spaces',coalesce((
      select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'choice',c.status,
        'successor_id',c.successor_id,'members',coalesce((
          select jsonb_agg(jsonb_build_object('id',m.user_id,'email',u.email,'role',m.role) order by u.email)
          from public.space_members m join auth.users u on u.id=m.user_id
          where m.space_id=s.id and m.user_id<>me and u.email_confirmed_at is not null
        ),'[]'::jsonb)) order by s.name,s.id)
      from public.spaces s left join app_private.space_deletion_choices c
        on c.space_id=s.id and c.owner_id=me
      where s.created_by=me and pending
    ),'[]'::jsonb),
    'offers',coalesce((
      select jsonb_agg(jsonb_build_object('space_id',c.space_id,'name',c.space_name) order by c.updated_at)
      from app_private.space_deletion_choices c join public.spaces s on s.id=c.space_id and s.created_by=c.owner_id
      join public.space_members m on m.space_id=s.id and m.user_id=me
      where c.successor_id=me and c.status='transfer_pending'
    ),'[]'::jsonb),
    'closures',case when system_admin then coalesce((
      select jsonb_agg(jsonb_build_object('space_id',c.space_id,'name',c.space_name) order by c.updated_at)
      from app_private.space_deletion_choices c join public.spaces s on s.id=c.space_id and s.created_by=c.owner_id
      where c.status='closure_pending'
    ),'[]'::jsonb) else '[]'::jsonb end,
    'notices',coalesce((
      select jsonb_agg(jsonb_build_object('id',n.id,'name',n.space_name,'kind',n.kind) order by n.created_at desc)
      from (select * from app_private.account_notices where user_id=me and read_at is null
        order by created_at desc limit 50) n
    ),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function app_private.guided_deletion_state() from public,anon,authenticated;

create function app_private.guided_deletion_action(p_action text,p_space uuid,p_target uuid,p_confirmation text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid(); owner_user uuid; s public.spaces%rowtype;
  c app_private.space_deletion_choices%rowtype; request_status text; recipient uuid;
begin
  if me is null or not app_security.has_active_session() then
    raise exception 'Sessão válida necessária' using errcode='42501';
  end if;
  if p_action='state' then return app_private.guided_deletion_state(); end if;
  if p_action='notice_count' then
    return jsonb_build_object('count',(select count(*) from app_private.account_notices where user_id=me and read_at is null));
  end if;
  if p_action='read_notices' then
    update app_private.account_notices set read_at=now() where id in (
      select id from app_private.account_notices where user_id=me and read_at is null
      order by created_at desc limit 50
    );
    return app_private.guided_deletion_state();
  end if;
  if p_action not in ('offer','request_close','clear_choice','accept','decline','approve_close','reject_close') or p_space is null then
    raise exception 'Ação inválida' using errcode='22023';
  end if;
  if p_action in ('accept','decline') then
    select owner_id into owner_user from app_private.space_deletion_choices
      where space_id=p_space and successor_id=me and status='transfer_pending';
  elsif p_action in ('approve_close','reject_close') then
    if not app_private.is_system_admin() then raise exception 'Acesso negado' using errcode='42501'; end if;
    select owner_id into owner_user from app_private.space_deletion_choices
      where space_id=p_space and status='closure_pending';
  else owner_user:=me;
  end if;
  if owner_user is null then raise exception 'Solicitação não encontrada' using errcode='42501'; end if;
  select status into request_status from app_private.account_deletion_requests
    where user_id=owner_user for update;
  if request_status is distinct from 'pending' then raise exception 'Pedido de exclusão inativo' using errcode='42501'; end if;
  select * into s from public.spaces where id=p_space for update;
  if not found or s.created_by<>owner_user then raise exception 'Titularidade alterada' using errcode='42501'; end if;
  select * into c from app_private.space_deletion_choices where owner_id=owner_user and space_id=p_space for update;
  if p_action in ('offer','request_close','clear_choice') and me<>s.created_by then
    raise exception 'Acesso negado' using errcode='42501';
  end if;
  if p_action='offer' then
    if p_target is null or p_target=me or not exists (
      select 1 from public.space_members m join auth.users u on u.id=m.user_id
      where m.space_id=p_space and m.user_id=p_target and u.email_confirmed_at is not null
    ) then raise exception 'Sucessor precisa ser membro confirmado' using errcode='42501'; end if;
    if c.status='transfer_pending' and c.successor_id=p_target then return app_private.guided_deletion_state(); end if;
    if c.status='transfer_pending' then perform app_private.add_account_notice(c.successor_id,s.name,'transfer_cancelled'); end if;
    if c.status='closure_pending' then
      for recipient in select user_id from public.space_members where space_id=p_space loop
        perform app_private.add_account_notice(recipient,s.name,'closure_rejected');
      end loop;
    end if;
    insert into app_private.space_deletion_choices(owner_id,space_id,space_name,successor_id,status)
      values(owner_user,p_space,s.name,p_target,'transfer_pending')
      on conflict(owner_id,space_id) do update set successor_id=excluded.successor_id,
        space_name=excluded.space_name,status=excluded.status,updated_at=now();
    perform app_private.add_account_notice(p_target,s.name,'transfer_offer');
  elsif p_action='request_close' then
    if c.status='closure_pending' then return app_private.guided_deletion_state(); end if;
    if c.status='transfer_pending' then perform app_private.add_account_notice(c.successor_id,s.name,'transfer_cancelled'); end if;
    insert into app_private.space_deletion_choices(owner_id,space_id,space_name,status)
      values(owner_user,p_space,s.name,'closure_pending')
      on conflict(owner_id,space_id) do update set successor_id=null,space_name=excluded.space_name,
        status='closure_pending',updated_at=now();
    for recipient in select user_id from public.space_members where space_id=p_space loop
      perform app_private.add_account_notice(recipient,s.name,'closure_requested');
    end loop;
  elsif p_action='clear_choice' then
    if c.status='transfer_pending' then perform app_private.add_account_notice(c.successor_id,s.name,'transfer_cancelled'); end if;
    if c.status='closure_pending' then
      for recipient in select user_id from public.space_members where space_id=p_space loop
        perform app_private.add_account_notice(recipient,s.name,'closure_rejected');
      end loop;
    end if;
    update app_private.space_deletion_choices set status='cancelled',updated_at=now()
      where owner_id=owner_user and space_id=p_space;
  elsif p_action in ('accept','decline') then
    perform 1 from public.space_members where space_id=p_space and user_id=me for update;
    if not found then raise exception 'Membro não encontrado' using errcode='42501'; end if;
    if c.status is distinct from 'transfer_pending' or c.successor_id is distinct from me or not exists (
      select 1 from public.space_members where space_id=p_space and user_id=me
    ) then raise exception 'Oferta inválida' using errcode='42501'; end if;
    if p_action='accept' then
      update app_private.space_deletion_choices set status='transferring',updated_at=now()
        where owner_id=owner_user and space_id=p_space;
      update public.space_members set role='admin' where space_id=p_space and user_id=me;
      update public.spaces set created_by=me where id=p_space;
      update public.space_members set role='editor' where space_id=p_space and user_id=owner_user;
      update app_private.space_deletion_choices set status='transferred',updated_at=now()
        where owner_id=owner_user and space_id=p_space;
      perform app_private.add_account_notice(owner_user,s.name,'transfer_accepted');
    else
      update app_private.space_deletion_choices set status='transfer_declined',updated_at=now()
        where owner_id=owner_user and space_id=p_space;
      perform app_private.add_account_notice(owner_user,s.name,'transfer_declined');
    end if;
  elsif p_action in ('approve_close','reject_close') then
    if c.status is distinct from 'closure_pending' then raise exception 'Encerramento inativo'; end if;
    if p_action='approve_close' and p_confirmation is distinct from s.name then
      raise exception 'Confirme o nome exato do espaço' using errcode='22023';
    end if;
    for recipient in select user_id from public.space_members where space_id=p_space loop
      perform app_private.add_account_notice(recipient,s.name,case when p_action='approve_close' then 'space_closed' else 'closure_rejected' end);
    end loop;
    update app_private.space_deletion_choices set status=case when p_action='approve_close' then 'closed' else 'closure_declined' end,
      updated_at=now() where owner_id=owner_user and space_id=p_space;
    if p_action='approve_close' then delete from public.spaces where id=p_space; end if;
  end if;
  return app_private.guided_deletion_state();
end;
$$;
revoke all on function app_private.guided_deletion_action(text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function app_private.guided_deletion_action(text,uuid,uuid,text) to authenticated;
create function public.guided_account_deletion(p_action text,p_space uuid default null,p_target uuid default null,p_confirmation text default null)
returns jsonb language sql security invoker set search_path='' as $$
  select app_private.guided_deletion_action(p_action,p_space,p_target,p_confirmation);
$$;
revoke all on function public.guided_account_deletion(text,uuid,uuid,text) from public,anon;
grant execute on function public.guided_account_deletion(text,uuid,uuid,text) to authenticated;
