-- Only mentors/admins own mentor settings. Previously any authenticated user could create a row for themselves.
drop policy mentor_settings_own on public.mentor_settings;
create policy mentor_settings_own on public.mentor_settings for all to authenticated
  using ((mentor_id = (select auth.uid()) and app_private.is_staff()) or app_private.is_admin())
  with check ((mentor_id = (select auth.uid()) and app_private.is_staff()) or app_private.is_admin());
