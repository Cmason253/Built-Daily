-- BUILT DAILY — 0007 Private storage buckets (Supabase Storage)
-- Files are stored under <owner_client_id>/<uuid>.<ext>. Buckets are private; the app serves
-- files via short-lived signed URLs (60s) created server-side after an authorization check.
-- Guarded so the migration is a no-op on plain Postgres (used for RLS tests).

do $$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'storage schema not present — skipping bucket setup';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
    ('progress-photos',      'progress-photos',      false, 10485760, array['image/jpeg','image/png','image/webp','image/heic']),
    ('message-attachments',  'message-attachments',  false, 20971520, null),
    ('avatars',              'avatars',              false, 5242880,  array['image/jpeg','image/png','image/webp'])
  on conflict (id) do nothing;

  -- Progress photos: only the owning client can read/write objects directly.
  -- Mentors receive signed URLs from the server only for photos the client shared.
  execute $p$create policy progress_photos_owner_rw on storage.objects for all to authenticated
    using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)$p$;

  -- Message attachments: folder is the client id of the conversation.
  execute $p$create policy message_attachments_rw on storage.objects for all to authenticated
    using (bucket_id = 'message-attachments' and app_private.can_view_client(((storage.foldername(name))[1])::uuid))
    with check (bucket_id = 'message-attachments' and app_private.can_view_client(((storage.foldername(name))[1])::uuid))$p$;

  -- Avatars: owner writes; readable by anyone who can see the profile.
  execute $p$create policy avatars_owner_write on storage.objects for all to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)$p$;
end $$;
