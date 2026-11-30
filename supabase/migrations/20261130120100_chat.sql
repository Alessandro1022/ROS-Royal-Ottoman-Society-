-- =====================================================================
-- Royal Ottoman Society · 02 · Chatt
-- Samtal (privata och grupper), medlemskap, meddelanden, reaktioner
-- och blockeringar.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabeller
-- ---------------------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null
    constraint conversations_kind_check check (kind in ('direct', 'group')),
  title text
    constraint conversations_title_length check (title is null or char_length(btrim(title)) between 1 and 60),
  description text not null default ''
    constraint conversations_description_length check (char_length(description) <= 500),
  avatar_path text,
  direct_key text unique,
  created_by uuid references public.profiles (id) on delete set null,
  member_count integer not null default 0,
  last_message_id uuid,
  last_message_at timestamptz,
  last_message_preview text,
  last_message_kind text,
  last_message_sender_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_shape check (
    (kind = 'direct' and direct_key is not null and title is null)
    or (kind = 'group' and direct_key is null and title is not null)
  )
);

create index conversations_created_by_idx on public.conversations (created_by);
create index conversations_last_sender_idx on public.conversations (last_message_sender_id);

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member'
    constraint conversation_members_role_check check (role in ('member', 'admin')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  muted_until timestamptz,
  archived_at timestamptz,
  pinned_at timestamptz,
  hidden_at timestamptz,
  cleared_at timestamptz,
  primary key (conversation_id, user_id)
);

create index conversation_members_user_idx on public.conversation_members (user_id);

create table public.user_blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

create index user_blocks_blocked_idx on public.user_blocks (blocked_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid default auth.uid() references public.profiles (id) on delete set null,
  kind text not null default 'text'
    constraint messages_kind_check check (kind in ('text', 'image', 'system')),
  body text not null default ''
    constraint messages_body_length check (char_length(body) <= 4000),
  media_path text,
  media_width integer
    constraint messages_media_width check (media_width is null or media_width between 1 and 20000),
  media_height integer
    constraint messages_media_height check (media_height is null or media_height between 1 and 20000),
  reply_to_id uuid references public.messages (id) on delete set null,
  meta jsonb,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint messages_shape check (
    deleted_at is not null
    or (kind = 'text' and char_length(btrim(body)) > 0 and media_path is null)
    or (kind = 'image' and media_path is not null)
    or kind = 'system'
  )
);

create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc, id desc);
create index messages_sender_created_idx on public.messages (sender_id, created_at desc);
create index messages_reply_to_idx on public.messages (reply_to_id) where reply_to_id is not null;

create table public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  emoji text not null
    constraint message_reactions_emoji check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index message_reactions_conversation_idx on public.message_reactions (conversation_id);
create index message_reactions_user_idx on public.message_reactions (user_id);

-- ---------------------------------------------------------------------
-- Hjälpfunktioner för behörighet
-- ---------------------------------------------------------------------

create or replace function public.is_member(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_members m
    where m.conversation_id = p_conversation
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_conversation_admin(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_members m
    join public.conversations c on c.id = m.conversation_id
    where m.conversation_id = p_conversation
      and m.user_id = (select auth.uid())
      and m.role = 'admin'
      and c.kind = 'group'
  );
$$;

create or replace function public.is_blocked_between(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b)
       or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

-- Får den inloggade användaren skriva i samtalet just nu?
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
  v_other uuid;
begin
  if v_me is null or p_conversation is null or public.is_banned() then
    return false;
  end if;

  if not public.is_member(p_conversation) then
    return false;
  end if;

  select c.kind into v_kind from public.conversations c where c.id = p_conversation;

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

-- ---------------------------------------------------------------------
-- Triggers: meddelanden
-- ---------------------------------------------------------------------

-- Servern bestämmer tid och avsändare. Enkel spamspärr.
create or replace function public.messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_recent integer;
begin
  new.created_at := now();
  new.edited_at := null;
  new.deleted_at := null;

  if v_uid is not null then
    new.sender_id := v_uid;

    if new.kind <> 'system' then
      select count(*) into v_recent
        from public.messages m
       where m.sender_id = v_uid
         and m.created_at > now() - interval '10 seconds';

      if v_recent >= 20 then
        raise exception 'rate_limited' using errcode = 'P0001';
      end if;
    end if;
  end if;

  if new.reply_to_id is not null and not exists (
    select 1 from public.messages r
    where r.id = new.reply_to_id and r.conversation_id = new.conversation_id
  ) then
    raise exception 'invalid_reply' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger messages_before_insert
  before insert on public.messages
  for each row execute function public.messages_before_insert();

-- Uppdaterar samtalets förhandsvisning, avsändarens läsmarkör och
-- skickar realtidshändelser (samtalskanal + inkorgskanaler).
create or replace function public.messages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid;
  v_member_count integer;
  v_sender_name text;
  v_preview text;
begin
  v_preview := case when new.kind = 'system' then null else left(new.body, 160) end;

  update public.conversations c
     set last_message_id = new.id,
         last_message_at = new.created_at,
         last_message_preview = v_preview,
         last_message_kind = new.kind,
         last_message_sender_id = new.sender_id
   where c.id = new.conversation_id
  returning c.member_count into v_member_count;

  if new.sender_id is not null then
    update public.conversation_members m
       set last_read_at = greatest(m.last_read_at, new.created_at)
     where m.conversation_id = new.conversation_id
       and m.user_id = new.sender_id;
  end if;

  -- Alla som har samtalet öppet får hela raden.
  perform realtime.broadcast_changes(
    'conversation:' || new.conversation_id::text,
    'INSERT',
    'INSERT',
    'messages',
    'public',
    new,
    old
  );

  -- Inkorgsuppdateringar per medlem. Stora grupper (> 256) hämtar
  -- inkorgen själva för att hålla nere antalet realtidsmeddelanden.
  if coalesce(v_member_count, 0) <= 256 then
    select p.display_name into v_sender_name from public.profiles p where p.id = new.sender_id;

    for v_member in
      select m.user_id from public.conversation_members m where m.conversation_id = new.conversation_id
    loop
      perform realtime.send(
        payload => jsonb_build_object(
          'conversation_id', new.conversation_id,
          'message_id', new.id,
          'sender_id', new.sender_id,
          'sender_name', v_sender_name,
          'kind', new.kind,
          'preview', v_preview,
          'created_at', new.created_at
        ),
        event => 'inbox',
        topic => 'user:' || v_member::text,
        private => true
      );
    end loop;
  end if;

  return null;
end;
$$;

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.messages_after_insert();

-- Redigering och radering: uppdatera förhandsvisning och sänd ändringen.
create or replace function public.messages_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.body is distinct from old.body
     or new.deleted_at is distinct from old.deleted_at
     or new.edited_at is distinct from old.edited_at then

    update public.conversations c
       set last_message_preview = case when new.deleted_at is not null then null else left(new.body, 160) end,
           last_message_kind = case when new.deleted_at is not null then 'deleted' else new.kind end
     where c.id = new.conversation_id
       and c.last_message_id = new.id;

    perform realtime.broadcast_changes(
      'conversation:' || new.conversation_id::text,
      'UPDATE',
      'UPDATE',
      'messages',
      'public',
      new,
      old
    );
  end if;

  return null;
end;
$$;

create trigger messages_after_update
  after update on public.messages
  for each row execute function public.messages_after_update();

-- ---------------------------------------------------------------------
-- Triggers: medlemsantal och reaktioner
-- ---------------------------------------------------------------------

create or replace function public.conversation_members_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.conversations c set member_count = c.member_count + 1 where c.id = new.conversation_id;
  elsif tg_op = 'DELETE' then
    update public.conversations c set member_count = greatest(c.member_count - 1, 0) where c.id = old.conversation_id;
  end if;
  return null;
end;
$$;

create trigger conversation_members_count
  after insert or delete on public.conversation_members
  for each row execute function public.conversation_members_count();

create or replace function public.message_reactions_broadcast()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.message_reactions;
begin
  if tg_op = 'DELETE' then
    v_row := old;
  else
    v_row := new;
  end if;

  perform realtime.send(
    payload => jsonb_build_object(
      'message_id', v_row.message_id,
      'user_id', v_row.user_id,
      'emoji', case when tg_op = 'DELETE' then null else v_row.emoji end
    ),
    event => 'reaction',
    topic => 'conversation:' || v_row.conversation_id::text,
    private => true
  );

  return null;
end;
$$;

create trigger message_reactions_broadcast
  after insert or update or delete on public.message_reactions
  for each row execute function public.message_reactions_broadcast();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.user_blocks enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;

create policy "conversations: medlemmar läser"
  on public.conversations for select to authenticated
  using (public.is_member(id));

create policy "conversation_members: medlemmar ser varandra"
  on public.conversation_members for select to authenticated
  using (public.is_member(conversation_id));

create policy "conversation_members: ändra egna inställningar"
  on public.conversation_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "user_blocks: se egna"
  on public.user_blocks for select to authenticated
  using (blocker_id = (select auth.uid()));

create policy "user_blocks: blockera"
  on public.user_blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()));

create policy "user_blocks: avblockera"
  on public.user_blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

create policy "messages: medlemmar läser"
  on public.messages for select to authenticated
  using (public.is_member(conversation_id));

create policy "messages: medlemmar skickar"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and kind in ('text', 'image')
    and meta is null
    and public.can_post_message(conversation_id)
    and (
      kind <> 'image'
      or media_path like conversation_id::text || '/' || (select auth.uid())::text || '/%'
    )
  );

create policy "message_reactions: medlemmar läser"
  on public.message_reactions for select to authenticated
  using (public.is_member(conversation_id));
