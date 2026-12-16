-- BUILT DAILY — 0027 Profile photos
-- Profile photos live in the private `avatars` bucket at <user_id>/<uuid>.jpg (owner write, 0007).
-- This adds who may READ someone's photo: yourself, staff, anyone looking at a mentor/admin, and
-- fellow members of the community chat. The app serves photos through /api/avatar/<id> after the
-- same check, so the bucket stays private and photos never get public URLs.

create or replace function app_private.can_view_avatar(p_target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and p_target is not null and (
    p_target = (select auth.uid())
    or app_private.is_staff()
    or exists (select 1 from public.user_roles r where r.user_id = p_target and r.role in ('mentor', 'super_admin'))
    or (app_private.is_community_member() and exists (
      select 1 from public.community_members m where m.user_id = p_target and m.removed_at is null))
  );
$$;
revoke all on function app_private.can_view_avatar(uuid) from public;
grant execute on function app_private.can_view_avatar(uuid) to authenticated, service_role;

do $$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'storage schema not present — skipping avatar read policy';
    return;
  end if;
  execute 'drop policy if exists avatars_read on storage.objects';
  execute $p$create policy avatars_read on storage.objects for select to authenticated
    using (bucket_id = 'avatars'
      and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and app_private.can_view_avatar(((storage.foldername(name))[1])::uuid))$p$;
end $$;
