-- =====================================================================
-- Royal Ottoman Society · 08 · Behörigheter
-- Princip: utloggade (anon) når bara tre publika RPC-funktioner.
-- Inloggade läser via RLS och skriver bara de kolumner som uttryckligen
-- tillåts nedan – allt annat går via RPC-funktionerna.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabeller
-- ---------------------------------------------------------------------

revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;

-- Profil: bara egna, ofarliga fält (roll och avstängning sköts av RPC).
grant update (username, display_name, bio, avatar_path, show_last_seen, push_previews)
  on public.profiles to authenticated;

-- Medlemskap: andra medlemmar ser inte dina personliga inställningar.
revoke select on public.conversation_members from authenticated;
grant select (conversation_id, user_id, role, joined_at, last_read_at)
  on public.conversation_members to authenticated;
grant update (muted_until, archived_at, pinned_at)
  on public.conversation_members to authenticated;

-- Meddelanden: avsändare, tid och systemfält sätts av servern.
grant insert (id, conversation_id, kind, body, media_path, media_width, media_height, reply_to_id)
  on public.messages to authenticated;

grant insert (blocked_id) on public.user_blocks to authenticated;
grant delete on public.user_blocks to authenticated;

grant insert (id, body, image_path, image_width, image_height) on public.posts to authenticated;
grant insert (id, post_id, body) on public.post_comments to authenticated;

-- ---------------------------------------------------------------------
-- Funktioner
-- ---------------------------------------------------------------------

revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;
revoke execute on all functions in schema public from authenticated;

-- Publika
grant execute on function public.get_public_settings() to anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.check_invite_code(text) to anon, authenticated;

-- Hjälpare som används i RLS-policyer (körs som den inloggade)
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_banned() to authenticated;
grant execute on function public.shows_last_seen(uuid) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.is_conversation_admin(uuid) to authenticated;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;
grant execute on function public.can_post_message(uuid) to authenticated;
grant execute on function public.can_access_topic(text) to authenticated;
grant execute on function public.try_uuid(text) to authenticated;
grant execute on function public.escape_like(text) to authenticated;

-- Chatt
grant execute on function public.get_or_create_direct(uuid) to authenticated;
grant execute on function public.create_group(text, uuid[], text) to authenticated;
grant execute on function public.add_group_members(uuid, uuid[]) to authenticated;
grant execute on function public.leave_conversation(uuid) to authenticated;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.update_group(uuid, text, text, text) to authenticated;
grant execute on function public.mark_read(uuid) to authenticated;
grant execute on function public.clear_chat(uuid) to authenticated;
grant execute on function public.get_inbox() to authenticated;
grant execute on function public.get_conversation(uuid) to authenticated;
grant execute on function public.edit_message(uuid, text) to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.toggle_reaction(uuid, text) to authenticated;

-- Profil, närvaro, push, sök
grant execute on function public.touch_presence() to authenticated;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;
grant execute on function public.search_members(text, integer, integer) to authenticated;

-- Kahvehane
grant execute on function public.get_feed(timestamptz, integer) to authenticated;
grant execute on function public.get_post(uuid) to authenticated;
grant execute on function public.toggle_post_like(uuid) to authenticated;
grant execute on function public.delete_post(uuid) to authenticated;
grant execute on function public.delete_comment(uuid) to authenticated;

-- Moderering och administration (funktionerna kontrollerar själva roll)
grant execute on function public.submit_report(text, text, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.create_invite_code(integer, integer, text) to authenticated;
grant execute on function public.revoke_invite_code(text) to authenticated;
grant execute on function public.set_user_banned(uuid, boolean) to authenticated;
grant execute on function public.set_user_role(uuid, text) to authenticated;
grant execute on function public.resolve_report(uuid, text) to authenticated;
grant execute on function public.update_app_settings(boolean, boolean) to authenticated;
grant execute on function public.get_admin_stats() to authenticated;
grant execute on function public.admin_search_members(text, integer, integer) to authenticated;
