-- Store the ready-to-share message with each invitation.
alter table public.space_invites add column if not exists message_text text;

create or replace function app_private.set_space_invite_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare space_name text;
begin
  select s.name into space_name from public.spaces s where s.id=new.space_id;
  if space_name is null then
    raise exception 'Espaço não encontrado';
  end if;
  new.message_text := 'Olá! Você foi convidado para acessar o espaço ' || space_name ||
    ' no Meu Espaço Financeiro.' || chr(10) || chr(10) ||
    'Acesse https://monthly-financial-planner.vercel.app/?convite=' || new.id::text ||
    ' e crie sua conta com o e-mail ' ||
    new.email || '. Se já tiver uma conta, entre com esse mesmo e-mail.' ||
    chr(10) || chr(10) || 'Confirme seu e-mail para acessar o espaço.';
  return new;
end;
$$;
revoke all on function app_private.set_space_invite_message() from public,anon,authenticated;
drop trigger if exists set_space_invite_message on public.space_invites;
create trigger set_space_invite_message before insert or update on public.space_invites
  for each row execute function app_private.set_space_invite_message();

-- Populate invitations that already exist.
update public.space_invites set message_text = '';
alter table public.space_invites alter column message_text set not null;

create or replace function app_private.refresh_invite_messages_on_space_rename()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.space_invites set message_text = '' where space_id=new.id;
  return new;
end;
$$;
revoke all on function app_private.refresh_invite_messages_on_space_rename() from public,anon,authenticated;
drop trigger if exists refresh_invite_messages_on_space_rename on public.spaces;
create trigger refresh_invite_messages_on_space_rename after update of name on public.spaces
  for each row when (old.name is distinct from new.name)
  execute function app_private.refresh_invite_messages_on_space_rename();
