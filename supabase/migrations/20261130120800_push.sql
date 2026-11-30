-- =====================================================================
-- Royal Ottoman Society · 09 · Push-mottagare
-- Används av Edge Function "push" (service role). Returnerar en rad per
-- enhet som ska få en notis för ett nytt meddelande: inga avsändare,
-- tystade samtal, avstängda konton eller personer som blockerat avsändaren.
-- =====================================================================

create or replace function public.get_push_targets(p_message uuid)
returns table (
  token text,
  platform text,
  user_id uuid,
  show_preview boolean,
  conversation_id uuid,
  conversation_kind text,
  conversation_title text,
  sender_name text,
  message_kind text,
  message_body text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.token,
    t.platform,
    t.user_id,
    rp.push_previews,
    c.id,
    c.kind,
    c.title,
    coalesce(sp.display_name, ''),
    msg.kind,
    msg.body
  from public.messages msg
  join public.conversations c on c.id = msg.conversation_id
  join public.profiles sp on sp.id = msg.sender_id
  join public.conversation_members m on m.conversation_id = msg.conversation_id
  join public.profiles rp on rp.id = m.user_id
  join public.push_tokens t on t.user_id = m.user_id
  where msg.id = p_message
    and msg.kind <> 'system'
    and msg.deleted_at is null
    and m.user_id <> msg.sender_id
    and rp.banned_at is null
    and (m.muted_until is null or m.muted_until < now())
    and not exists (
      select 1 from public.user_blocks b
       where b.blocker_id = m.user_id and b.blocked_id = msg.sender_id
    );
$$;

revoke execute on function public.get_push_targets(uuid) from public, anon, authenticated;
grant execute on function public.get_push_targets(uuid) to service_role;
