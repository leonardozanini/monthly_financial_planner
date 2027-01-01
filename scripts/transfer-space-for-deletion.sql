-- Operator only. Run after verifying identity and consent of the parties.
-- Replace all three placeholders with reviewed UUIDs.
begin;
lock table public.spaces, public.space_members in share row exclusive mode;
do $$
declare target_space uuid := '<SPACE_UUID>'; departing uuid := '<DEPARTING_USER_UUID>';
  successor uuid := '<SUCCESSOR_USER_UUID>';
begin
  perform 1 from app_private.account_deletion_requests r
    where r.user_id=departing and r.status='pending' for update;
  if not found then raise exception 'Solicitação não está pendente'; end if;
  if departing=successor or not exists (
    select 1 from app_private.account_deletion_requests r where r.user_id=departing and r.status='pending'
  ) or not exists (
    select 1 from public.spaces s where s.id=target_space and s.created_by=departing
  ) or not exists (
    select 1 from public.space_members m join auth.users u on u.id=m.user_id
    where m.space_id=target_space and m.user_id=successor and m.role='admin' and u.email_confirmed_at is not null
  ) then raise exception 'Titularidade, solicitação ou administrador sucessor inválido'; end if;
end;
$$;
-- DDL locks prevent concurrent writes while this guard is disabled.
alter table public.spaces disable trigger protect_space_owner_id;
update public.spaces set created_by='<SUCCESSOR_USER_UUID>'::uuid where id='<SPACE_UUID>'::uuid;
alter table public.spaces enable trigger protect_space_owner_id;
commit;
