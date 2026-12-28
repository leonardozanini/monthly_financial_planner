drop policy if exists spaces_founder_create on public.spaces;

create policy spaces_founder_create on public.spaces
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and app_private.is_system_admin()
);
