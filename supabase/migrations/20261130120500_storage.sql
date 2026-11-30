-- =====================================================================
-- Royal Ottoman Society · 06 · Lagring
-- avatars     (publik)  {user_id}/{fil} eller groups/{conversation_id}/{fil}
-- chat-media  (privat)  {conversation_id}/{user_id}/{fil}
-- post-media  (privat)  {user_id}/{fil}
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('chat-media', 'chat-media', false, 15728640, array['image/jpeg', 'image/png', 'image/webp']),
  ('post-media', 'post-media', false, 15728640, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------
-- avatars
-- ---------------------------------------------------------------------

create policy "ros avatars: ladda upp"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (
        (storage.foldername(name))[1] = 'groups'
        and public.is_conversation_admin(public.try_uuid((storage.foldername(name))[2]))
      )
    )
  );

create policy "ros avatars: radera"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (
        (storage.foldername(name))[1] = 'groups'
        and public.is_conversation_admin(public.try_uuid((storage.foldername(name))[2]))
      )
    )
  );

-- ---------------------------------------------------------------------
-- chat-media
-- ---------------------------------------------------------------------

create policy "ros chat-media: läs i egna samtal"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-media'
    and public.is_member(public.try_uuid((storage.foldername(name))[1]))
  );

create policy "ros chat-media: ladda upp i egna samtal"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and public.can_post_message(public.try_uuid((storage.foldername(name))[1]))
  );

create policy "ros chat-media: radera"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-media'
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or public.is_conversation_admin(public.try_uuid((storage.foldername(name))[1]))
      or public.is_staff()
    )
  );

-- ---------------------------------------------------------------------
-- post-media
-- ---------------------------------------------------------------------

create policy "ros post-media: inloggade läser"
  on storage.objects for select to authenticated
  using (bucket_id = 'post-media');

create policy "ros post-media: ladda upp egna"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not public.is_banned()
  );

create policy "ros post-media: radera"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'post-media'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_staff()
    )
  );
