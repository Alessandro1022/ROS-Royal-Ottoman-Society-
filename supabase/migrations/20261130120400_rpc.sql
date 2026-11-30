-- =====================================================================
-- Royal Ottoman Society · 05 · RPC-funktioner
-- All skrivlogik som kräver mer än en enkel insert ligger här, så att
-- reglerna gäller oavsett vilken klient som anropar.
-- Fel kastas med errcode P0001 och en maskinläsbar kod som meddelande.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Publika (även utloggade)
-- ---------------------------------------------------------------------

create or replace function public.get_public_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'require_invite', coalesce(s.require_invite, false),
    'allow_signups', coalesce(s.allow_signups, true)
  )
  from (select true as anchor) a
  left join public.app_settings s on s.id;
$$;

create or replace function public.username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select lower(btrim(coalesce(p_username, ''))) ~ '^[a-z0-9_]{3,24}$'
     and not exists (
       select 1 from public.profiles p where p.username = lower(btrim(p_username))
     );
$$;

create or replace function public.check_invite_code(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.invite_codes c
    where c.code = upper(btrim(coalesce(p_code, '')))
      and c.revoked_at is null
      and (c.expires_at is null or c.expires_at > now())
      and c.uses < c.max_uses
  );
$$;

-- ---------------------------------------------------------------------
-- Intern hjälpare: systemmeddelanden i grupper
-- ---------------------------------------------------------------------

-- Namnen sparas i meta så att texten går att visa även när personen
-- lämnat gruppen eller raderat sitt konto.
create or replace function public.post_system_message(p_conversation uuid, p_type text, p_meta jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(p_meta, '{}'::jsonb);
  v_actor_name text;
  v_target_names jsonb;
begin
  select p.display_name into v_actor_name from public.profiles p where p.id = auth.uid();

  if jsonb_typeof(v_meta -> 'targets') = 'array' then
    select coalesce(jsonb_agg(coalesce(p.display_name, '') order by t.ord), '[]'::jsonb)
      into v_target_names
      from jsonb_array_elements_text(v_meta -> 'targets') with ordinality as t(id, ord)
      left join public.profiles p on p.id = public.try_uuid(t.id);
    v_meta := v_meta || jsonb_build_object('target_names', v_target_names);
  end if;

  insert into public.messages (conversation_id, kind, body, meta)
  values (
    p_conversation,
    'system',
    p_type,
    v_meta || jsonb_build_object('type', p_type, 'actor_name', coalesce(v_actor_name, ''))
  );
end;
$$;

create or replace function public.notify_inbox(p_user uuid, p_conversation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    payload => jsonb_build_object('conversation_id', p_conversation, 'refresh', true),
    event => 'inbox',
    topic => 'user:' || p_user::text,
    private => true
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Samtal
-- ---------------------------------------------------------------------

create or replace function public.get_or_create_direct(p_other uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_key text;
  v_id uuid;
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if public.is_banned() then
    raise exception 'banned' using errcode = 'P0001';
  end if;
  if p_other is null or p_other = v_me then
    raise exception 'invalid_user' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_other and p.banned_at is null) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  v_key := least(v_me::text, p_other::text) || ':' || greatest(v_me::text, p_other::text);

  select c.id into v_id from public.conversations c where c.direct_key = v_key;

  if v_id is null then
    insert into public.conversations (kind, direct_key, created_by)
    values ('direct', v_key, v_me)
    on conflict (direct_key) do nothing
    returning id into v_id;

    if v_id is not null then
      insert into public.conversation_members (conversation_id, user_id)
      values (v_id, v_me), (v_id, p_other)
      on conflict do nothing;
    else
      select c.id into v_id from public.conversations c where c.direct_key = v_key;
    end if;
  end if;

  update public.conversation_members m
     set hidden_at = null
   where m.conversation_id = v_id and m.user_id = v_me and m.hidden_at is not null;

  return v_id;
end;
$$;

create or replace function public.create_group(p_title text, p_member_ids uuid[], p_description text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
  v_title text := btrim(coalesce(p_title, ''));
  v_members uuid[];
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if public.is_banned() then
    raise exception 'banned' using errcode = 'P0001';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 60 then
    raise exception 'invalid_title' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(distinct p.id), '{}'::uuid[]) into v_members
    from public.profiles p
   where p.id = any (coalesce(p_member_ids, '{}'::uuid[]))
     and p.id <> v_me
     and p.banned_at is null
     and not exists (
       select 1 from public.user_blocks b where b.blocker_id = p.id and b.blocked_id = v_me
     );

  if cardinality(v_members) > 255 then
    raise exception 'too_many_members' using errcode = 'P0001';
  end if;

  insert into public.conversations (kind, title, description, created_by)
  values ('group', v_title, left(coalesce(p_description, ''), 500), v_me)
  returning id into v_id;

  insert into public.conversation_members (conversation_id, user_id, role)
  values (v_id, v_me, 'admin');

  insert into public.conversation_members (conversation_id, user_id, role)
  select v_id, u, 'member' from unnest(v_members) as u;

  perform public.post_system_message(v_id, 'group_created', jsonb_build_object('title', v_title));

  return v_id;
end;
$$;

create or replace function public.add_group_members(p_conversation uuid, p_member_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_new uuid[];
  v_count integer;
begin
  if not public.is_conversation_admin(p_conversation) or public.is_banned() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(distinct p.id), '{}'::uuid[]) into v_new
    from public.profiles p
   where p.id = any (coalesce(p_member_ids, '{}'::uuid[]))
     and p.banned_at is null
     and not exists (
       select 1 from public.conversation_members m
        where m.conversation_id = p_conversation and m.user_id = p.id
     )
     and not exists (
       select 1 from public.user_blocks b where b.blocker_id = p.id and b.blocked_id = v_me
     );

  if cardinality(v_new) = 0 then
    return 0;
  end if;

  select c.member_count into v_count from public.conversations c where c.id = p_conversation;
  if coalesce(v_count, 0) + cardinality(v_new) > 1024 then
    raise exception 'too_many_members' using errcode = 'P0001';
  end if;

  insert into public.conversation_members (conversation_id, user_id)
  select p_conversation, u from unnest(v_new) as u
  on conflict do nothing;

  perform public.post_system_message(p_conversation, 'members_added', jsonb_build_object('targets', to_jsonb(v_new)));

  return cardinality(v_new);
end;
$$;

create or replace function public.leave_conversation(p_conversation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_kind text;
  v_role text;
  v_next uuid;
begin
  select c.kind, m.role into v_kind, v_role
    from public.conversations c
    join public.conversation_members m on m.conversation_id = c.id and m.user_id = v_me
   where c.id = p_conversation;

  if not found then
    raise exception 'not_member' using errcode = 'P0001';
  end if;

  if v_kind = 'direct' then
    -- "Radera chatt" för mig: dölj och rensa historiken. Dyker upp igen vid nytt meddelande.
    update public.conversation_members m
       set hidden_at = now(), cleared_at = now(), pinned_at = null, archived_at = null
     where m.conversation_id = p_conversation and m.user_id = v_me;
    return;
  end if;

  delete from public.conversation_members m
   where m.conversation_id = p_conversation and m.user_id = v_me;

  if not exists (select 1 from public.conversation_members m where m.conversation_id = p_conversation) then
    delete from public.conversations c where c.id = p_conversation;
    return;
  end if;

  if v_role = 'admin' and not exists (
    select 1 from public.conversation_members m
     where m.conversation_id = p_conversation and m.role = 'admin'
  ) then
    select m.user_id into v_next
      from public.conversation_members m
     where m.conversation_id = p_conversation
     order by m.joined_at asc
     limit 1;

    update public.conversation_members m
       set role = 'admin'
     where m.conversation_id = p_conversation and m.user_id = v_next;
  end if;

  perform public.post_system_message(p_conversation, 'member_left', '{}'::jsonb);
  perform public.notify_inbox(v_me, p_conversation);
end;
$$;

create or replace function public.remove_group_member(p_conversation uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user = auth.uid() then
    perform public.leave_conversation(p_conversation);
    return;
  end if;

  if not public.is_conversation_admin(p_conversation) or public.is_banned() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  delete from public.conversation_members m
   where m.conversation_id = p_conversation and m.user_id = p_user;

  if not found then
    raise exception 'not_member' using errcode = 'P0001';
  end if;

  perform public.post_system_message(p_conversation, 'member_removed', jsonb_build_object('targets', jsonb_build_array(p_user)));
  perform public.notify_inbox(p_user, p_conversation);
end;
$$;

create or replace function public.set_member_role(p_conversation uuid, p_user uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_role not in ('member', 'admin') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if not public.is_conversation_admin(p_conversation) or public.is_banned() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  if p_role = 'member' and (
    select count(*) from public.conversation_members m
     where m.conversation_id = p_conversation and m.role = 'admin' and m.user_id <> p_user
  ) = 0 then
    raise exception 'last_admin' using errcode = 'P0001';
  end if;

  update public.conversation_members m
     set role = p_role
   where m.conversation_id = p_conversation and m.user_id = p_user;

  if not found then
    raise exception 'not_member' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.update_group(
  p_conversation uuid,
  p_title text,
  p_description text,
  p_avatar_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.conversations;
  v_title text := btrim(coalesce(p_title, ''));
begin
  if not public.is_conversation_admin(p_conversation) or public.is_banned() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 60 then
    raise exception 'invalid_title' using errcode = 'P0001';
  end if;
  if p_avatar_path is not null and p_avatar_path not like 'groups/' || p_conversation::text || '/%' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  select * into v_old from public.conversations c where c.id = p_conversation for update;

  update public.conversations c
     set title = v_title,
         description = left(coalesce(p_description, ''), 500),
         avatar_path = p_avatar_path
   where c.id = p_conversation;

  if v_old.title is distinct from v_title then
    perform public.post_system_message(p_conversation, 'title_changed', jsonb_build_object('title', v_title));
  end if;
  if v_old.avatar_path is distinct from p_avatar_path and p_avatar_path is not null then
    perform public.post_system_message(p_conversation, 'avatar_changed', '{}'::jsonb);
  end if;
end;
$$;

create or replace function public.mark_read(p_conversation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_ts timestamptz := now();
begin
  update public.conversation_members m
     set last_read_at = v_ts
   where m.conversation_id = p_conversation
     and m.user_id = v_me
     and m.last_read_at < v_ts;

  if found then
    perform realtime.send(
      payload => jsonb_build_object('user_id', v_me, 'last_read_at', v_ts),
      event => 'read',
      topic => 'conversation:' || p_conversation::text,
      private => true
    );
  end if;
end;
$$;

create or replace function public.clear_chat(p_conversation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversation_members m
     set cleared_at = now(), last_read_at = greatest(m.last_read_at, now())
   where m.conversation_id = p_conversation and m.user_id = auth.uid();

  if not found then
    raise exception 'not_member' using errcode = 'P0001';
  end if;
end;
$$;

-- Inkorgen: alla samtal för den inloggade, med olästa och motpart.
create or replace function public.get_inbox()
returns table (
  conversation_id uuid,
  kind text,
  title text,
  description text,
  avatar_path text,
  member_count integer,
  created_at timestamptz,
  last_message_id uuid,
  last_message_at timestamptz,
  last_message_preview text,
  last_message_kind text,
  last_message_sender_id uuid,
  last_message_sender_name text,
  unread_count integer,
  last_read_at timestamptz,
  muted_until timestamptz,
  archived_at timestamptz,
  pinned_at timestamptz,
  cleared_at timestamptz,
  my_role text,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  other_avatar_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.kind,
    c.title,
    c.description,
    c.avatar_path,
    c.member_count,
    c.created_at,
    c.last_message_id,
    c.last_message_at,
    c.last_message_preview,
    c.last_message_kind,
    c.last_message_sender_id,
    sp.display_name,
    (
      select count(*)::integer from (
        select 1
          from public.messages msg
         where msg.conversation_id = c.id
           and msg.created_at > greatest(m.last_read_at, coalesce(m.cleared_at, '-infinity'::timestamptz))
           and msg.sender_id is distinct from m.user_id
           and msg.deleted_at is null
           and msg.kind <> 'system'
         limit 100
      ) unread
    ),
    m.last_read_at,
    m.muted_until,
    m.archived_at,
    m.pinned_at,
    m.cleared_at,
    m.role,
    o.id,
    o.username,
    o.display_name,
    o.avatar_path
  from public.conversation_members m
  join public.conversations c on c.id = m.conversation_id
  left join public.profiles sp on sp.id = c.last_message_sender_id
  left join lateral (
    select p.id, p.username, p.display_name, p.avatar_path
      from public.conversation_members om
      join public.profiles p on p.id = om.user_id
     where c.kind = 'direct'
       and om.conversation_id = c.id
       and om.user_id <> m.user_id
     limit 1
  ) o on true
  where m.user_id = (select auth.uid())
    and (m.hidden_at is null or coalesce(c.last_message_at, c.created_at) > m.hidden_at)
    and (c.kind = 'group' or c.last_message_at is not null)
  order by m.pinned_at desc nulls last, coalesce(c.last_message_at, c.created_at) desc
  limit 500;
$$;

-- Ett enskilt samtal i samma form som inkorgen (för chattvyn).
create or replace function public.get_conversation(p_conversation uuid)
returns table (
  conversation_id uuid,
  kind text,
  title text,
  description text,
  avatar_path text,
  member_count integer,
  created_at timestamptz,
  last_message_id uuid,
  last_message_at timestamptz,
  last_message_preview text,
  last_message_kind text,
  last_message_sender_id uuid,
  last_message_sender_name text,
  unread_count integer,
  last_read_at timestamptz,
  muted_until timestamptz,
  archived_at timestamptz,
  pinned_at timestamptz,
  cleared_at timestamptz,
  my_role text,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  other_avatar_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id, c.kind, c.title, c.description, c.avatar_path, c.member_count, c.created_at,
    c.last_message_id, c.last_message_at, c.last_message_preview, c.last_message_kind,
    c.last_message_sender_id, sp.display_name,
    0,
    m.last_read_at, m.muted_until, m.archived_at, m.pinned_at, m.cleared_at, m.role,
    o.id, o.username, o.display_name, o.avatar_path
  from public.conversation_members m
  join public.conversations c on c.id = m.conversation_id
  left join public.profiles sp on sp.id = c.last_message_sender_id
  left join lateral (
    select p.id, p.username, p.display_name, p.avatar_path
      from public.conversation_members om
      join public.profiles p on p.id = om.user_id
     where c.kind = 'direct'
       and om.conversation_id = c.id
       and om.user_id <> m.user_id
     limit 1
  ) o on true
  where m.user_id = (select auth.uid())
    and c.id = p_conversation;
$$;

-- ---------------------------------------------------------------------
-- Meddelanden
-- ---------------------------------------------------------------------

create or replace function public.edit_message(p_message uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg public.messages;
begin
  select * into v_msg from public.messages m where m.id = p_message for update;

  if not found or v_msg.sender_id is distinct from auth.uid() or public.is_banned() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if v_msg.kind <> 'text' or v_msg.deleted_at is not null then
    raise exception 'not_editable' using errcode = 'P0001';
  end if;
  if v_msg.created_at < now() - interval '15 minutes' then
    raise exception 'edit_window_passed' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 or char_length(p_body) > 4000 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  update public.messages m
     set body = p_body, edited_at = now()
   where m.id = p_message;
end;
$$;

-- Raderar för alla. Returnerar mediasökvägen så att klienten kan ta bort filen.
create or replace function public.delete_message(p_message uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_msg public.messages;
begin
  select * into v_msg from public.messages m where m.id = p_message for update;

  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if v_msg.kind = 'system' then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if not (
    coalesce(v_msg.sender_id = v_me, false) and public.is_member(v_msg.conversation_id)
    or public.is_conversation_admin(v_msg.conversation_id)
    or public.is_staff()
  ) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if v_msg.deleted_at is not null then
    return null;
  end if;

  update public.messages m
     set deleted_at = now(),
         body = '',
         media_path = null,
         media_width = null,
         media_height = null,
         meta = case when v_msg.sender_id is distinct from v_me then jsonb_build_object('deleted_by', v_me) else null end
   where m.id = p_message;

  delete from public.message_reactions r where r.message_id = p_message;

  return v_msg.media_path;
end;
$$;

create or replace function public.toggle_reaction(p_message uuid, p_emoji text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_conversation uuid;
  v_existing text;
begin
  if p_emoji is null or char_length(p_emoji) < 1 or char_length(p_emoji) > 16 or p_emoji ~ '[[:alnum:][:space:]]' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  select m.conversation_id into v_conversation
    from public.messages m
   where m.id = p_message and m.deleted_at is null and m.kind <> 'system';

  if v_conversation is null or not public.is_member(v_conversation) or public.is_banned() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select r.emoji into v_existing
    from public.message_reactions r
   where r.message_id = p_message and r.user_id = v_me;

  if v_existing = p_emoji then
    delete from public.message_reactions r where r.message_id = p_message and r.user_id = v_me;
    return null;
  end if;

  insert into public.message_reactions (message_id, user_id, conversation_id, emoji)
  values (p_message, v_me, v_conversation, p_emoji)
  on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();

  return p_emoji;
end;
$$;

-- ---------------------------------------------------------------------
-- Närvaro, push och medlemssök
-- ---------------------------------------------------------------------

create or replace function public.touch_presence()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.user_presence as up (user_id, last_seen_at)
  select auth.uid(), now()
  where auth.uid() is not null
  on conflict (user_id) do update
    set last_seen_at = excluded.last_seen_at
    where up.last_seen_at < now() - interval '30 seconds';
$$;

create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if p_token is null or char_length(p_token) < 10 or char_length(p_token) > 255 or p_platform not in ('ios', 'android', 'web') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  insert into public.push_tokens as t (token, user_id, platform)
  values (p_token, auth.uid(), p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

create or replace function public.unregister_push_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens t where t.token = p_token and t.user_id = auth.uid();
$$;

create or replace function public.search_members(p_query text default '', p_limit integer default 30, p_offset integer default 0)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_path text,
  bio text,
  role text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select public.escape_like(lower(btrim(coalesce(p_query, '')))) as term,
           lower(btrim(coalesce(p_query, ''))) as raw
  )
  select p.id, p.username, p.display_name, p.avatar_path, p.bio, p.role, p.created_at
    from public.profiles p, q
   where (select auth.uid()) is not null
     and p.banned_at is null
     and p.id <> (select auth.uid())
     and (
       q.raw = ''
       or p.username like '%' || q.term || '%'
       or lower(p.display_name) like '%' || q.term || '%'
     )
   order by
     case
       when q.raw <> '' and p.username = q.raw then 0
       when q.raw <> '' and p.username like q.term || '%' then 1
       when q.raw <> '' and lower(p.display_name) like q.term || '%' then 2
       else 3
     end,
     lower(p.display_name),
     p.id
   limit least(greatest(coalesce(p_limit, 30), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- ---------------------------------------------------------------------
-- Kahvehane (flödet)
-- ---------------------------------------------------------------------

create or replace function public.get_feed(p_before timestamptz default null, p_limit integer default 20)
returns table (
  id uuid,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_path text,
  author_role text,
  body text,
  image_path text,
  image_width integer,
  image_height integer,
  like_count integer,
  comment_count integer,
  liked_by_me boolean,
  created_at timestamptz,
  edited_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    po.id, po.author_id, a.username, a.display_name, a.avatar_path, a.role,
    po.body, po.image_path, po.image_width, po.image_height,
    po.like_count, po.comment_count,
    exists (select 1 from public.post_likes l where l.post_id = po.id and l.user_id = (select auth.uid())),
    po.created_at, po.edited_at
  from public.posts po
  join public.profiles a on a.id = po.author_id
  where (select auth.uid()) is not null
    and po.deleted_at is null
    and a.banned_at is null
    and (p_before is null or po.created_at < p_before)
    and not exists (
      select 1 from public.user_blocks b
       where b.blocker_id = (select auth.uid()) and b.blocked_id = po.author_id
    )
  order by po.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

create or replace function public.get_post(p_post uuid)
returns table (
  id uuid,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_path text,
  author_role text,
  body text,
  image_path text,
  image_width integer,
  image_height integer,
  like_count integer,
  comment_count integer,
  liked_by_me boolean,
  created_at timestamptz,
  edited_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    po.id, po.author_id, a.username, a.display_name, a.avatar_path, a.role,
    po.body, po.image_path, po.image_width, po.image_height,
    po.like_count, po.comment_count,
    exists (select 1 from public.post_likes l where l.post_id = po.id and l.user_id = (select auth.uid())),
    po.created_at, po.edited_at
  from public.posts po
  join public.profiles a on a.id = po.author_id
  where (select auth.uid()) is not null
    and po.id = p_post
    and po.deleted_at is null;
$$;

create or replace function public.toggle_post_like(p_post uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null or public.is_banned() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.posts p where p.id = p_post and p.deleted_at is null) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  delete from public.post_likes l where l.post_id = p_post and l.user_id = v_me;
  if found then
    return false;
  end if;

  insert into public.post_likes (post_id, user_id) values (p_post, v_me) on conflict do nothing;
  return true;
end;
$$;

create or replace function public.delete_post(p_post uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.posts;
begin
  select * into v_post from public.posts p where p.id = p_post for update;

  if not found or v_post.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if v_post.author_id is distinct from auth.uid() and not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  update public.posts p
     set deleted_at = now(), image_path = null, image_width = null, image_height = null
   where p.id = p_post;

  return v_post.image_path;
end;
$$;

create or replace function public.delete_comment(p_comment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_comment public.post_comments;
  v_post_author uuid;
begin
  select * into v_comment from public.post_comments c where c.id = p_comment for update;

  if not found or v_comment.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  select p.author_id into v_post_author from public.posts p where p.id = v_comment.post_id;

  if v_comment.author_id is distinct from auth.uid()
     and v_post_author is distinct from auth.uid()
     and not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  update public.post_comments c set deleted_at = now() where c.id = p_comment;
end;
$$;

-- ---------------------------------------------------------------------
-- Rapporter
-- ---------------------------------------------------------------------

create or replace function public.submit_report(
  p_reason text,
  p_details text default '',
  p_target_user uuid default null,
  p_message uuid default null,
  p_post uuid default null,
  p_comment uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_target uuid := p_target_user;
  v_snapshot text;
  v_recent integer;
  v_id uuid;
  v_conversation uuid;
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if p_reason not in ('spam', 'harassment', 'hate', 'violence', 'sexual', 'other') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  select count(*) into v_recent
    from public.reports r
   where r.reporter_id = v_me and r.created_at > now() - interval '1 hour';
  if v_recent >= 20 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  if p_message is not null then
    select m.conversation_id, m.sender_id,
           case when m.kind = 'image' then '[bild] ' || coalesce(m.media_path, '') || ' ' || m.body else m.body end
      into v_conversation, v_target, v_snapshot
      from public.messages m where m.id = p_message;
    if v_conversation is null or not public.is_member(v_conversation) then
      raise exception 'not_allowed' using errcode = 'P0001';
    end if;
  elsif p_post is not null then
    select p.author_id, p.body || case when p.image_path is not null then ' [bild] ' || p.image_path else '' end
      into v_target, v_snapshot
      from public.posts p where p.id = p_post;
    if not found then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
  elsif p_comment is not null then
    select c.author_id, c.body into v_target, v_snapshot
      from public.post_comments c where c.id = p_comment;
    if not found then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
  elsif v_target is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  if v_target = v_me then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  insert into public.reports (reporter_id, target_user_id, message_id, post_id, comment_id, reason, details, snapshot)
  values (v_me, v_target, p_message, p_post, p_comment, p_reason, left(coalesce(p_details, ''), 1000), left(v_snapshot, 4000))
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Administration (moderatorer och admins)
-- ---------------------------------------------------------------------

create or replace function public.create_invite_code(
  p_max_uses integer default 1,
  p_expires_in_days integer default 14,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
  v_attempt integer := 0;
  i integer;
begin
  if not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_max_uses is null or p_max_uses < 1 or p_max_uses > 1000 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if p_expires_in_days is not null and (p_expires_in_days < 1 or p_expires_in_days > 365) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  loop
    v_attempt := v_attempt + 1;
    -- 10 tecken från 32 symboler ur kryptografiskt slumpade uuid-bytes.
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    v_code := '';
    for i in 0..4 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    end loop;
    for i in 10..14 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    end loop;

    exit when not exists (select 1 from public.invite_codes c where c.code = v_code);
    if v_attempt > 5 then
      raise exception 'invite_generation_failed' using errcode = 'P0001';
    end if;
  end loop;

  insert into public.invite_codes (code, created_by, max_uses, note, expires_at)
  values (
    v_code,
    auth.uid(),
    p_max_uses,
    nullif(left(btrim(coalesce(p_note, '')), 100), ''),
    case when p_expires_in_days is null then null else now() + make_interval(days => p_expires_in_days) end
  );

  return v_code;
end;
$$;

create or replace function public.revoke_invite_code(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  update public.invite_codes c set revoked_at = now() where c.code = p_code and c.revoked_at is null;
end;
$$;

create or replace function public.set_user_banned(p_user uuid, p_banned boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target_role text;
begin
  if not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_user = auth.uid() then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  select p.role into v_target_role from public.profiles p where p.id = p_user;
  if v_target_role is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if v_target_role <> 'member' and not public.is_admin() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  update public.profiles p
     set banned_at = case when p_banned then coalesce(p.banned_at, now()) else null end
   where p.id = p_user;

  if p_banned then
    delete from public.push_tokens t where t.user_id = p_user;
  end if;
end;
$$;

create or replace function public.set_user_role(p_user uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_role not in ('member', 'moderator', 'admin') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if p_user = auth.uid() and p_role <> 'admin' and (
    select count(*) from public.profiles p where p.role = 'admin' and p.banned_at is null and p.id <> p_user
  ) = 0 then
    raise exception 'last_admin' using errcode = 'P0001';
  end if;

  update public.profiles p set role = p_role where p.id = p_user;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.resolve_report(p_report uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_status not in ('open', 'resolved', 'dismissed') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  update public.reports r
     set status = p_status,
         resolved_by = case when p_status = 'open' then null else auth.uid() end,
         resolved_at = case when p_status = 'open' then null else now() end
   where r.id = p_report;

  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.update_app_settings(p_require_invite boolean, p_allow_signups boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  insert into public.app_settings (id, require_invite, allow_signups)
  values (true, coalesce(p_require_invite, false), coalesce(p_allow_signups, true))
  on conflict (id) do update
    set require_invite = excluded.require_invite,
        allow_signups = excluded.allow_signups;
end;
$$;

create or replace function public.get_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'members', (select count(*) from public.profiles),
    'new_members_7d', (select count(*) from public.profiles p where p.created_at > now() - interval '7 days'),
    'messages_24h', (select count(*) from public.messages m where m.created_at > now() - interval '24 hours' and m.kind <> 'system'),
    'posts_7d', (select count(*) from public.posts p where p.created_at > now() - interval '7 days' and p.deleted_at is null),
    'open_reports', (select count(*) from public.reports r where r.status = 'open'),
    'banned', (select count(*) from public.profiles p where p.banned_at is not null)
  );
end;
$$;

create or replace function public.admin_search_members(p_query text default '', p_limit integer default 50, p_offset integer default 0)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_path text,
  role text,
  banned_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_term text := public.escape_like(lower(btrim(coalesce(p_query, ''))));
begin
  if not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  return query
    select p.id, p.username, p.display_name, p.avatar_path, p.role, p.banned_at, p.created_at
      from public.profiles p
     where v_term = ''
        or p.username like '%' || v_term || '%'
        or lower(p.display_name) like '%' || v_term || '%'
     order by p.banned_at desc nulls last, lower(p.display_name), p.id
     limit least(greatest(coalesce(p_limit, 50), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
