-- =====================================================================
-- Royal Ottoman Society · 10 · Community
-- Som en WhatsApp-community: offentliga grupper (t.ex. landsgrupper) som
-- medlemmar själva går med i, och kanaler där bara administratörer skriver
-- (meddelanden till alla). Kanaler med auto_join får alla medlemmar direkt.
-- Säker att köra på en databas som redan har setup.sql.
-- =====================================================================

alter table public.conversations
  add column if not exists is_public boolean not null default false,
  add column if not exists admins_only boolean not null default false,
  add column if not exists auto_join boolean not null default false,
  add column if not exists sort_order integer not null default 0;

alter table public.conversations drop constraint if exists conversations_community_shape;
alter table public.conversations add constraint conversations_community_shape
  check (kind = 'group' or (not is_public and not admins_only and not auto_join));

create index if not exists conversations_public_idx
  on public.conversations (sort_order, member_count desc)
  where is_public;

-- Max antal medlemmar: vanliga grupper 1024, community-grupper 5000,
-- kanaler som alla går med i automatiskt har ingen praktisk gräns.
create or replace function public.group_member_limit(p_conversation uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when c.auto_join then 1000000
    when c.is_public then 5000
    else 1024
  end
  from public.conversations c
  where c.id = p_conversation;
$$;

-- Skrivrätt: som tidigare, men i kanaler (admins_only) får bara gruppens
-- administratörer och appens moderatorer/administratörer skriva.
create or replace function public.can_post_message(p_conversation uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_kind text;
  v_admins_only boolean;
  v_other uuid;
begin
  if v_me is null or p_conversation is null or public.is_banned() then
    return false;
  end if;

  if not public.is_member(p_conversation) then
    return false;
  end if;

  select c.kind, c.admins_only into v_kind, v_admins_only
    from public.conversations c
   where c.id = p_conversation;

  if v_kind = 'group' and v_admins_only
     and not public.is_conversation_admin(p_conversation)
     and not public.is_staff() then
    return false;
  end if;

  if v_kind = 'direct' then
    select m.user_id into v_other
      from public.conversation_members m
     where m.conversation_id = p_conversation and m.user_id <> v_me
     limit 1;

    if v_other is null then
      return false; -- den andra personen har raderat sitt konto
    end if;

    if public.is_blocked_between(v_me, v_other) then
      return false;
    end if;

    if exists (select 1 from public.profiles p where p.id = v_other and p.banned_at is not null) then
      return false;
    end if;
  end if;

  return true;
end;
$$;

-- Samma som tidigare, men med gräns per grupptyp (se group_member_limit).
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
  if coalesce(v_count, 0) + cardinality(v_new) > public.group_member_limit(p_conversation) then
    raise exception 'too_many_members' using errcode = 'P0001';
  end if;

  insert into public.conversation_members (conversation_id, user_id)
  select p_conversation, u from unnest(v_new) as u
  on conflict do nothing;

  perform public.post_system_message(p_conversation, 'members_added', jsonb_build_object('targets', to_jsonb(v_new)));

  return cardinality(v_new);
end;
$$;

-- Alla offentliga grupper i communityn, kanalerna först. Förhandsvisning
-- och olästa visas bara för den som är medlem.
create or replace function public.list_community_groups()
returns table (
  conversation_id uuid,
  title text,
  description text,
  avatar_path text,
  member_count integer,
  is_member boolean,
  admins_only boolean,
  auto_join boolean,
  sort_order integer,
  last_message_at timestamptz,
  last_message_preview text,
  last_message_kind text,
  last_message_sender_name text,
  unread_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.title,
    c.description,
    c.avatar_path,
    c.member_count,
    m.user_id is not null,
    c.admins_only,
    c.auto_join,
    c.sort_order,
    c.last_message_at,
    case when m.user_id is not null then c.last_message_preview end,
    case when m.user_id is not null then c.last_message_kind end,
    case when m.user_id is not null then sp.display_name end,
    case when m.user_id is null then 0 else (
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
    ) end
  from public.conversations c
  left join public.conversation_members m
    on m.conversation_id = c.id and m.user_id = (select auth.uid())
  left join public.profiles sp on sp.id = c.last_message_sender_id
  where c.is_public
    and (select auth.uid()) is not null
    and not public.is_banned()
  order by c.admins_only desc, c.sort_order, c.member_count desc, c.title
  limit 500;
$$;

-- Gå med i en offentlig grupp själv.
create or replace function public.join_community_group(p_conversation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_group public.conversations;
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if public.is_banned() then
    raise exception 'banned' using errcode = 'P0001';
  end if;

  select * into v_group from public.conversations c where c.id = p_conversation for update;
  if not found or not v_group.is_public then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.conversation_members m
     where m.conversation_id = p_conversation and m.user_id = v_me
  ) then
    return;
  end if;

  if v_group.member_count + 1 > public.group_member_limit(p_conversation) then
    raise exception 'too_many_members' using errcode = 'P0001';
  end if;

  insert into public.conversation_members (conversation_id, user_id, role)
  values (p_conversation, v_me, 'member');

  -- Kanaler som alla går med i får inga "X gick med"-rader.
  if not v_group.auto_join then
    perform public.post_system_message(p_conversation, 'member_joined', '{}'::jsonb);
  end if;
end;
$$;

-- Lägger till alla aktiva medlemmar i en kanal (används när auto_join slås på).
create or replace function public.fill_auto_join_group(p_conversation uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_added integer;
begin
  insert into public.conversation_members (conversation_id, user_id, role)
  select p_conversation, p.id, 'member'
    from public.profiles p
   where p.banned_at is null
  on conflict do nothing;
  get diagnostics v_added = row_count;
  return v_added;
end;
$$;

-- Appens moderatorer/administratörer skapar community-grupper och kanaler.
create or replace function public.create_community_group(
  p_title text,
  p_description text default '',
  p_admins_only boolean default false,
  p_auto_join boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
  v_title text := btrim(coalesce(p_title, ''));
begin
  if not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 60 then
    raise exception 'invalid_title' using errcode = 'P0001';
  end if;

  insert into public.conversations (kind, title, description, created_by, is_public, admins_only, auto_join)
  values ('group', v_title, left(coalesce(p_description, ''), 500), v_me, true, coalesce(p_admins_only, false), coalesce(p_auto_join, false))
  returning id into v_id;

  insert into public.conversation_members (conversation_id, user_id, role)
  values (v_id, v_me, 'admin');

  if coalesce(p_auto_join, false) then
    perform public.fill_auto_join_group(v_id);
  end if;

  perform public.post_system_message(v_id, 'group_created', jsonb_build_object('title', v_title));

  return v_id;
end;
$$;

-- Gör en befintlig grupp offentlig, till kanal eller tillbaka (bara personal).
create or replace function public.update_community_settings(
  p_conversation uuid,
  p_is_public boolean,
  p_admins_only boolean,
  p_auto_join boolean,
  p_sort_order integer default 0
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
  v_was_auto boolean;
begin
  if not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select c.kind, c.auto_join into v_kind, v_was_auto
    from public.conversations c
   where c.id = p_conversation
   for update;
  if not found or v_kind <> 'group' then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  update public.conversations c
     set is_public = coalesce(p_is_public, false) or coalesce(p_auto_join, false),
         admins_only = coalesce(p_admins_only, false),
         auto_join = coalesce(p_auto_join, false),
         sort_order = coalesce(p_sort_order, 0)
   where c.id = p_conversation;

  if coalesce(p_auto_join, false) and not coalesce(v_was_auto, false) then
    perform public.fill_auto_join_group(p_conversation);
  end if;
end;
$$;

-- Nya medlemmar går automatiskt med i kanaler med auto_join.
create or replace function public.profiles_join_auto_groups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.conversation_members (conversation_id, user_id, role)
  select c.id, new.id, 'member'
    from public.conversations c
   where c.auto_join and c.kind = 'group'
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists profiles_join_auto_groups on public.profiles;
create trigger profiles_join_auto_groups
  after insert on public.profiles
  for each row execute function public.profiles_join_auto_groups();

-- Rättigheter: bara de nya funktionerna som appen anropar.
revoke execute on function public.group_member_limit(uuid) from public, anon, authenticated;
revoke execute on function public.fill_auto_join_group(uuid) from public, anon, authenticated;
revoke execute on function public.profiles_join_auto_groups() from public, anon, authenticated;
revoke execute on function public.list_community_groups() from public, anon;
revoke execute on function public.join_community_group(uuid) from public, anon;
revoke execute on function public.create_community_group(text, text, boolean, boolean) from public, anon;
revoke execute on function public.update_community_settings(uuid, boolean, boolean, boolean, integer) from public, anon;
grant execute on function public.list_community_groups() to authenticated;
grant execute on function public.join_community_group(uuid) to authenticated;
grant execute on function public.create_community_group(text, text, boolean, boolean) to authenticated;
grant execute on function public.update_community_settings(uuid, boolean, boolean, boolean, integer) to authenticated;
grant execute on function public.can_post_message(uuid) to authenticated;
grant execute on function public.add_group_members(uuid, uuid[]) to authenticated;
