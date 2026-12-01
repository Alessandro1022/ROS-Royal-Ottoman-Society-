-- =====================================================================
-- Royal Ottoman Society · komplett databas
-- GENERERAD FIL – ändra i supabase/migrations och kör
--   node scripts/build-setup-sql.mjs
-- Klistra in allt i Supabase → SQL Editor → Run (en gång, på ett tomt projekt).
-- =====================================================================

-- >>> 20261130120000_core.sql
-- =====================================================================
-- Royal Ottoman Society · 01 · Kärna
-- Profiler, närvaro, appinställningar, inbjudningskoder och
-- registreringstriggern som skapar en profil för varje nytt konto.
-- =====================================================================

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------
-- Generella hjälpfunktioner
-- ---------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Konverterar text till uuid utan att kasta fel (null vid ogiltig text).
create or replace function public.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

-- Escapar LIKE-jokertecken så att användarens sökord tolkas bokstavligt.
create or replace function public.escape_like(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(replace(replace(coalesce(p_value, ''), '\', '\\'), '%', '\%'), '_', '\_');
$$;

-- ---------------------------------------------------------------------
-- Profiler
-- ---------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique
    constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null
    constraint profiles_display_name_length check (char_length(btrim(display_name)) between 1 and 50),
  bio text not null default ''
    constraint profiles_bio_length check (char_length(bio) <= 280),
  avatar_path text,
  role text not null default 'member'
    constraint profiles_role_check check (role in ('member', 'moderator', 'admin')),
  show_last_seen boolean not null default true,
  push_previews boolean not null default true,
  banned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'En profil per konto. Skapas automatiskt av handle_new_user().';

create index profiles_username_trgm_idx on public.profiles using gin (username extensions.gin_trgm_ops);
create index profiles_display_name_trgm_idx on public.profiles using gin (lower(display_name) extensions.gin_trgm_ops);
create index profiles_display_name_sort_idx on public.profiles (lower(display_name));

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Närvaro (senast aktiv) – separat tabell så att den kan döljas per användare
-- ---------------------------------------------------------------------

create table public.user_presence (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Rollhjälpare (security definer för att undvika rekursiv RLS)
-- ---------------------------------------------------------------------

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('moderator', 'admin')
      and p.banned_at is null
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.banned_at is null
  );
$$;

create or replace function public.is_banned()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.banned_at is not null
  );
$$;

create or replace function public.shows_last_seen(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.show_last_seen from public.profiles p where p.id = p_user), false);
$$;

-- ---------------------------------------------------------------------
-- Appinställningar (en rad)
-- ---------------------------------------------------------------------

create table public.app_settings (
  id boolean primary key default true constraint app_settings_singleton check (id),
  require_invite boolean not null default false,
  allow_signups boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id) values (true) on conflict (id) do nothing;

create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Inbjudningskoder
-- ---------------------------------------------------------------------

create table public.invite_codes (
  code text primary key
    constraint invite_codes_format check (code ~ '^[A-Z0-9]{6,16}$'),
  created_by uuid references public.profiles (id) on delete set null,
  max_uses integer not null default 1
    constraint invite_codes_max_uses check (max_uses between 1 and 1000),
  uses integer not null default 0
    constraint invite_codes_uses check (uses >= 0),
  note text
    constraint invite_codes_note_length check (note is null or char_length(note) <= 100),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index invite_codes_created_by_idx on public.invite_codes (created_by);

-- ---------------------------------------------------------------------
-- Ny användare -> profil (validerar inbjudningskod när det krävs)
-- ---------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.app_settings;
  v_code text;
  v_username text;
  v_display text;
begin
  select * into v_settings from public.app_settings where id;

  if v_settings.id is not null and not v_settings.allow_signups then
    raise exception 'signups_disabled' using errcode = 'P0001';
  end if;

  v_code := upper(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'invite_code', '')), ''));

  if coalesce(v_settings.require_invite, false) then
    update public.invite_codes c
       set uses = c.uses + 1
     where c.code = v_code
       and c.revoked_at is null
       and (c.expires_at is null or c.expires_at > now())
       and c.uses < c.max_uses;
    if not found then
      raise exception 'invalid_invite_code' using errcode = 'P0001';
    end if;
  end if;

  v_username := lower(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')), ''));
  if v_username is null
     or v_username !~ '^[a-z0-9_]{3,24}$'
     or exists (select 1 from public.profiles p where p.username = v_username) then
    v_username := 'medlem_' || substr(replace(new.id::text, '-', ''), 1, 10);
  end if;

  v_display := left(coalesce(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), ''), v_username), 50);

  insert into public.profiles (id, username, display_name)
  values (new.id, v_username, v_display);

  insert into public.user_presence (user_id) values (new.id);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.user_presence enable row level security;
alter table public.app_settings enable row level security;
alter table public.invite_codes enable row level security;

create policy "profiles: läsbara för inloggade"
  on public.profiles for select to authenticated
  using (true);

create policy "profiles: uppdatera egen profil"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and (avatar_path is null or avatar_path like (select auth.uid())::text || '/%')
  );

create policy "presence: synlig enligt integritetsval"
  on public.user_presence for select to authenticated
  using (user_id = (select auth.uid()) or public.shows_last_seen(user_id));

create policy "app_settings: läsbara för inloggade"
  on public.app_settings for select to authenticated
  using (true);

create policy "invite_codes: personal läser"
  on public.invite_codes for select to authenticated
  using (public.is_staff());


-- >>> 20261130120100_chat.sql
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


-- >>> 20261130120200_feed.sql
-- =====================================================================
-- Royal Ottoman Society · 03 · Kahvehane (flödet)
-- Inlägg med text och bild, gilla-markeringar och kommentarer.
-- =====================================================================

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null default ''
    constraint posts_body_length check (char_length(body) <= 2000),
  image_path text,
  image_width integer
    constraint posts_image_width check (image_width is null or image_width between 1 and 20000),
  image_height integer
    constraint posts_image_height check (image_height is null or image_height between 1 and 20000),
  like_count integer not null default 0,
  comment_count integer not null default 0,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint posts_not_empty check (
    deleted_at is not null or char_length(btrim(body)) > 0 or image_path is not null
  )
);

create index posts_created_idx on public.posts (created_at desc) where deleted_at is null;
create index posts_author_created_idx on public.posts (author_id, created_at desc);

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index post_likes_user_idx on public.post_likes (user_id);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null
    constraint post_comments_body_length check (char_length(btrim(body)) between 1 and 1000),
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create index post_comments_post_created_idx on public.post_comments (post_id, created_at);
create index post_comments_author_created_idx on public.post_comments (author_id, created_at desc);

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------

create or replace function public.posts_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
begin
  new.created_at := now();
  new.like_count := 0;
  new.comment_count := 0;
  new.edited_at := null;
  new.deleted_at := null;

  if auth.uid() is not null then
    new.author_id := auth.uid();

    select count(*) into v_recent
      from public.posts p
     where p.author_id = new.author_id
       and p.created_at > now() - interval '10 minutes';

    if v_recent >= 10 then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger posts_before_insert
  before insert on public.posts
  for each row execute function public.posts_before_insert();

create or replace function public.post_comments_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
begin
  new.created_at := now();
  new.deleted_at := null;

  if auth.uid() is not null then
    new.author_id := auth.uid();

    select count(*) into v_recent
      from public.post_comments c
     where c.author_id = new.author_id
       and c.created_at > now() - interval '1 minute';

    if v_recent >= 20 then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger post_comments_before_insert
  before insert on public.post_comments
  for each row execute function public.post_comments_before_insert();

create or replace function public.post_likes_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts p set like_count = p.like_count + 1 where p.id = new.post_id;
  elsif tg_op = 'DELETE' then
    update public.posts p set like_count = greatest(p.like_count - 1, 0) where p.id = old.post_id;
  end if;
  return null;
end;
$$;

create trigger post_likes_count
  after insert or delete on public.post_likes
  for each row execute function public.post_likes_count();

create or replace function public.post_comments_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts p set comment_count = p.comment_count + 1 where p.id = new.post_id;
  elsif tg_op = 'UPDATE' and old.deleted_at is null and new.deleted_at is not null then
    update public.posts p set comment_count = greatest(p.comment_count - 1, 0) where p.id = new.post_id;
  elsif tg_op = 'DELETE' and old.deleted_at is null then
    update public.posts p set comment_count = greatest(p.comment_count - 1, 0) where p.id = old.post_id;
  end if;
  return null;
end;
$$;

create trigger post_comments_count
  after insert or update or delete on public.post_comments
  for each row execute function public.post_comments_count();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------

alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

create policy "posts: inloggade läser"
  on public.posts for select to authenticated
  using (deleted_at is null);

create policy "posts: publicera"
  on public.posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and not public.is_banned()
    and (image_path is null or image_path like (select auth.uid())::text || '/%')
  );

create policy "post_likes: se egna"
  on public.post_likes for select to authenticated
  using (user_id = (select auth.uid()));

create policy "post_comments: inloggade läser"
  on public.post_comments for select to authenticated
  using (deleted_at is null);

create policy "post_comments: kommentera"
  on public.post_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and not public.is_banned()
    and exists (select 1 from public.posts p where p.id = post_id and p.deleted_at is null)
  );


-- >>> 20261130120300_moderation.sql
-- =====================================================================
-- Royal Ottoman Society · 04 · Moderering och push
-- Rapporter (krav från App Store för appar med användarinnehåll)
-- och push-tokens för notiser.
-- =====================================================================

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  target_user_id uuid references public.profiles (id) on delete cascade,
  message_id uuid references public.messages (id) on delete set null,
  post_id uuid references public.posts (id) on delete set null,
  comment_id uuid references public.post_comments (id) on delete set null,
  reason text not null
    constraint reports_reason_check check (reason in ('spam', 'harassment', 'hate', 'violence', 'sexual', 'other')),
  details text not null default ''
    constraint reports_details_length check (char_length(details) <= 1000),
  snapshot text,
  status text not null default 'open'
    constraint reports_status_check check (status in ('open', 'resolved', 'dismissed')),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index reports_status_created_idx on public.reports (status, created_at desc);
create index reports_reporter_idx on public.reports (reporter_id, created_at desc);
create index reports_target_idx on public.reports (target_user_id);
create index reports_message_idx on public.reports (message_id);
create index reports_post_idx on public.reports (post_id);
create index reports_comment_idx on public.reports (comment_id);
create index reports_resolved_by_idx on public.reports (resolved_by);

create table public.push_tokens (
  token text primary key
    constraint push_tokens_length check (char_length(token) between 10 and 255),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null
    constraint push_tokens_platform check (platform in ('ios', 'android', 'web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.reports enable row level security;
alter table public.push_tokens enable row level security;

create policy "reports: egna eller personal"
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_staff());

create policy "push_tokens: se egna"
  on public.push_tokens for select to authenticated
  using (user_id = (select auth.uid()));


-- >>> 20261130120400_rpc.sql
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


-- >>> 20261130120500_storage.sql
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


-- >>> 20261130120600_realtime.sql
-- =====================================================================
-- Royal Ottoman Society · 07 · Realtid
-- Privata Broadcast-kanaler:
--   conversation:{id}  nya/ändrade meddelanden, reaktioner, läskvitton, skriver…
--   user:{id}          inkorgsuppdateringar till en specifik användare
-- Slå även av "Allow public access" under Realtime → Settings.
-- =====================================================================

create or replace function public.can_access_topic(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_topic like 'conversation:%' then
      public.is_member(public.try_uuid(split_part(p_topic, ':', 2)))
    when p_topic like 'user:%' then
      split_part(p_topic, ':', 2) = (select auth.uid())::text
    else false
  end;
$$;

create policy "ros realtime: ta emot i egna kanaler"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension in ('broadcast')
    and public.can_access_topic((select realtime.topic()))
  );

create policy "ros realtime: skicka i egna samtal"
  on realtime.messages for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast')
    and (select realtime.topic()) like 'conversation:%'
    and public.can_access_topic((select realtime.topic()))
  );


-- >>> 20261130120700_grants.sql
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


-- >>> 20261130120800_push.sql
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


-- >>> 20261201090000_community.sql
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


-- >>> 20261201190000_library_ai.sql
-- =====================================================================
-- Royal Ottoman Society · 11 · Bibliotek, AI och community-startpaket
-- • Startpaketet (kanal, ROS-grupper och landsgrupper) kan skapas av
--   admins direkt i appen.
-- • Bibliotek: artiklar om historia och kultur. Alla medlemmar läser,
--   admins och moderatorer skriver. Några startartiklar följer med.
-- • AI: historiken för "Ask AI" (Edge Function ask-ai skriver, varje
--   medlem läser och raderar bara sin egen).
-- Filen går att köra flera gånger.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Community: startpaket och siffror
-- ---------------------------------------------------------------------

-- Skapar kanalen, ROS-grupperna och landsgrupperna som saknas.
-- Intern: anropas av create_community_starter_pack() och seed_community.sql.
create or replace function public.community_starter_pack_for(p_admin uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_id uuid;
  v_created integer := 0;
begin
  if p_admin is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  for r in
    select * from (values
      (0,  '📣 Announcements', 'News from the Royal Ottoman Society. Only admins can post here.', true, true),
      (1,  '☪️ ROS Main Group', 'The main group for all members', false, false),
      (2,  '💬 Member Chat Group', 'Open chat for members from every country', false, false),
      (3,  'ROS International Blog Team', 'Writers and editors of the ROS blog', false, false),
      (4,  'ROS - New Ottomans', 'For the next generation of Ottoman lovers', false, false),
      (10, 'IND 🇮🇳 - Royal Ottoman Society India', 'Members in India', false, false),
      (10, 'PAK 🇵🇰 - Royal Ottoman Society Pakistan', 'Members in Pakistan', false, false),
      (10, 'UK 🇬🇧 - Royal Ottoman Society UK', 'Members in the United Kingdom', false, false),
      (10, 'RSA 🇿🇦 - Royal Ottoman Society South Africa', 'Members in South Africa', false, false),
      (10, 'IDN 🇮🇩 - Royal Ottoman Society Indonesia', 'Members in Indonesia', false, false),
      (10, 'USA 🇺🇸 - Royal Ottoman Society USA', 'Members in the United States', false, false),
      (10, 'MUR 🇲🇺 - Royal Ottoman Society Mauritius', 'Members in Mauritius', false, false),
      (10, 'FR 🇫🇷 - Royal Ottoman Society France', 'Members in France', false, false),
      (10, 'BRA 🇧🇷 - Royal Ottoman Society Brazil', 'Members in Brazil', false, false),
      (10, 'MYS 🇲🇾 - Royal Ottoman Society Malaysia', 'Members in Malaysia', false, false),
      (10, 'CAN 🇨🇦 - Royal Ottoman Society Canada', 'Members in Canada', false, false),
      (10, 'BGD 🇧🇩 - Royal Ottoman Society Bangladesh', 'Members in Bangladesh', false, false),
      (10, 'SG 🇸🇬 - Royal Ottoman Society Singapore', 'Members in Singapore', false, false),
      (10, 'BEL 🇧🇪 - Royal Ottoman Society Belgium', 'Members in Belgium', false, false),
      (10, 'DZA 🇩🇿 - Royal Ottoman Society Algeria', 'Members in Algeria', false, false),
      (10, 'CHL 🇨🇱 - Royal Ottoman Society Chile', 'Members in Chile', false, false),
      (10, 'PHL 🇵🇭 - Royal Ottoman Society Philippines', 'Members in the Philippines', false, false),
      (10, 'UGA 🇺🇬 - Royal Ottoman Society Uganda', 'Members in Uganda', false, false),
      (10, 'AUT 🇦🇹 - Royal Ottoman Society Austria', 'Members in Austria', false, false),
      (10, 'SWE 🇸🇪 - Royal Ottoman Society Sweden', 'Members in Sweden', false, false)
    ) as t(sort_order, title, description, admins_only, auto_join)
  loop
    if exists (select 1 from public.conversations c where c.kind = 'group' and c.is_public and c.title = r.title) then
      continue;
    end if;

    insert into public.conversations (kind, title, description, created_by, is_public, admins_only, auto_join, sort_order)
    values ('group', r.title, r.description, p_admin, true, r.admins_only, r.auto_join, r.sort_order)
    returning id into v_id;

    insert into public.conversation_members (conversation_id, user_id, role)
    values (v_id, p_admin, 'admin');

    if r.auto_join then
      perform public.fill_auto_join_group(v_id);
    end if;

    perform public.post_system_message(v_id, 'group_created', jsonb_build_object('title', r.title));
    v_created := v_created + 1;
  end loop;

  return v_created;
end;
$$;

-- Knappen "Create starter groups" i appen (bara admins och moderatorer).
create or replace function public.create_community_starter_pack()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return public.community_starter_pack_for(auth.uid());
end;
$$;

-- Antal aktiva medlemmar, för Community-sidan.
create or replace function public.get_community_stats()
returns table (members integer, groups integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*)::integer from public.profiles p where p.banned_at is null),
    (select count(*)::integer from public.conversations c where c.kind = 'group' and c.is_public)
  where auth.uid() is not null and not public.is_banned();
$$;

-- ---------------------------------------------------------------------
-- Bibliotek
-- ---------------------------------------------------------------------

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  category text not null default 'history'
    constraint articles_category_check check (category in ('history', 'culture', 'society', 'guide')),
  title text not null
    constraint articles_title_length check (char_length(btrim(title)) between 3 and 140),
  summary text not null default ''
    constraint articles_summary_length check (char_length(summary) <= 300),
  body text not null
    constraint articles_body_length check (char_length(btrim(body)) between 1 and 40000),
  cover_path text,
  author_id uuid default auth.uid() references public.profiles (id) on delete set null,
  published boolean not null default true,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.articles is 'Bibliotekets artiklar. Startartiklarna saknar författare och visas som Royal Ottoman Society.';

create index if not exists articles_published_idx on public.articles (published_at desc) where published;
create index if not exists articles_category_idx on public.articles (category, published_at desc);

drop trigger if exists articles_set_updated_at on public.articles;
create trigger articles_set_updated_at
  before update on public.articles
  for each row execute function public.set_updated_at();

alter table public.articles enable row level security;

drop policy if exists "articles: medlemmar läser" on public.articles;
create policy "articles: medlemmar läser"
  on public.articles for select to authenticated
  using ((published and not public.is_banned()) or public.is_staff());

drop policy if exists "articles: personal skriver" on public.articles;
create policy "articles: personal skriver"
  on public.articles for insert to authenticated
  with check (public.is_staff() and author_id = (select auth.uid()));

drop policy if exists "articles: personal ändrar" on public.articles;
create policy "articles: personal ändrar"
  on public.articles for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "articles: personal raderar" on public.articles;
create policy "articles: personal raderar"
  on public.articles for delete to authenticated
  using (public.is_staff());

revoke all on table public.articles from anon, authenticated;
grant select, delete on table public.articles to authenticated;
grant insert (id, category, title, summary, body, cover_path, published) on table public.articles to authenticated;
grant update (category, title, summary, body, cover_path, published) on table public.articles to authenticated;

-- Startartiklar (läggs bara till om de saknas).
insert into public.articles (slug, category, title, summary, body, author_id, published_at)
values
(
  'welcome-library',
  'guide',
  'Welcome to the ROS Library',
  'How the library works and how to get the most out of it.',
  $body$Welcome to the library of the Royal Ottoman Society. Here you will find articles about Ottoman history, culture and art, and news from the society.

## How it works
- Browse by category: History, Culture, Society and Guides
- Tap an article to read it
- Ask the AI if you want to know more about a topic – it answers in your own language

## Writing articles
Admins and moderators can publish new articles from the Library tab with the pen button. Members who would like to contribute can send their text to an admin.

Enjoy reading – and share what you learn in the Feed.$body$,
  null,
  now() - interval '1 minute'
),
(
  'rise-of-the-ottomans',
  'history',
  'The Rise of the Ottomans (1299–1453)',
  'How a small frontier principality in Anatolia grew into an empire on two continents.',
  $body$Around 1299, Osman I led one of many small Turkish principalities (beyliks) in northwestern Anatolia, on the frontier with the Byzantine Empire. His name gave the dynasty and the state their name: the Ottomans (Osmanlı).

## From frontier to capital
Osman's son Orhan captured Bursa in 1326 and made it the first Ottoman capital. Under Orhan the state struck its first coins and organised its first standing troops, and in 1354 the Ottomans crossed into Europe by taking Gallipoli.

## Into the Balkans
Murad I moved the capital to Edirne (Adrianople) and extended Ottoman rule deep into the Balkans. At the Battle of Kosovo in 1389 the Ottomans defeated a Serbian-led coalition, although Murad himself was killed. His son Bayezid I, known as Yıldırım ("the Thunderbolt"), expanded quickly in both Anatolia and the Balkans.

## Crisis and recovery
In 1402 Bayezid was defeated and captured by Timur at the Battle of Ankara. Eleven years of civil war between his sons followed, known as the Interregnum. Mehmed I reunited the state in 1413, and Murad II restored its strength, defeating a crusader army at Varna in 1444.

## Why the Ottomans succeeded
- A flexible system that brought local elites and soldiers into Ottoman service
- The timar system, which tied land revenues to military service
- A professional infantry, the Janissaries, loyal directly to the sultan
- Pragmatic rule over Muslims, Christians and Jews alike

When Mehmed II came to the throne for the second time in 1451, the Ottomans held most of Anatolia and the Balkans – and Constantinople stood alone in the middle of their lands.$body$,
  null,
  now() - interval '6 days'
),
(
  'conquest-of-constantinople-1453',
  'history',
  'The Conquest of Constantinople, 1453',
  'Mehmed II, the Theodosian walls and the 53-day siege that changed world history.',
  $body$On 29 May 1453 the army of Sultan Mehmed II entered Constantinople, ending more than eleven centuries of Byzantine rule. Mehmed was only 21 years old. From that day he was remembered as Fatih – "the Conqueror".

## Preparing the siege
In 1452 Mehmed built the fortress of Rumeli Hisarı on the European shore of the Bosphorus, opposite the older Anadolu Hisarı, so that he could control ships heading for the city. He also had enormous cannons cast, among them a giant bombard made by the engineer Orban.

## Fifty-three days
The siege began on 6 April 1453. The city's land walls, built in the 5th century under Theodosius II, had resisted attackers for a thousand years, and a great chain blocked the entrance to the Golden Horn. On 22 April Mehmed had dozens of ships hauled overland on greased wooden rollers behind Galata and launched into the Golden Horn, forcing the defenders to spread their few troops even thinner.

After weeks of bombardment, mining and assaults, the final attack came before dawn on 29 May. The last Byzantine emperor, Constantine XI Palaiologos, died defending the walls.

## A new capital
Mehmed made the city his capital and set about repopulating and rebuilding it. Hagia Sophia was converted into a mosque, and new mosques, markets and the Topkapı Palace followed. He appointed a new Orthodox patriarch and invited Muslims, Christians and Jews to settle in the city.

## Why it mattered
- It united the Ottoman lands in Europe and Asia around one capital
- It marked the end of the Byzantine Empire
- Istanbul remained the Ottoman capital until the end of the empire in 1922$body$,
  null,
  now() - interval '5 days'
),
(
  'suleyman-the-magnificent',
  'history',
  'Süleyman the Magnificent',
  'The sultan known in Turkish as Kanuni – the Lawgiver – and the golden age of the empire.',
  $body$Süleyman I ruled the Ottoman Empire from 1520 to 1566, longer than any other sultan. In Europe he was called "the Magnificent"; in Turkish he is remembered as Kanuni, "the Lawgiver".

## Conquests
In his first years Süleyman took Belgrade (1521) and the island of Rhodes (1522). In 1526 he defeated the Hungarian army at Mohács, and in 1529 he laid siege to Vienna, though the city held. In the east he campaigned against Safavid Iran and took Baghdad in 1534. At sea, his admiral Hayreddin Barbarossa won the Battle of Preveza in 1538, making the Ottoman fleet the strongest in the Mediterranean.

## The Lawgiver
Süleyman's government collected and harmonised the sultan's laws (kanun) alongside Islamic law (sharia), covering land, taxes and criminal justice. To his subjects this legal order mattered as much as his victories.

## Art and architecture
His reign was a golden age for culture. The chief architect Mimar Sinan built the Süleymaniye Mosque in Istanbul (1550–1557) for him. Court workshops produced illuminated manuscripts, carpets and Iznik tiles, and Süleyman himself wrote poetry under the pen name Muhibbi.

## Family and legacy
His wife Hürrem Sultan became one of the most influential women in Ottoman history. Süleyman died in 1566 during the siege of Szigetvár in Hungary. The empire he left behind stretched from Hungary to the Persian Gulf and from Algeria to the Caucasus.$body$,
  null,
  now() - interval '4 days'
),
(
  'mimar-sinan',
  'culture',
  'Mimar Sinan: Architect of an Empire',
  'From Janissary engineer to chief architect – the man behind the Süleymaniye and the Selimiye.',
  $body$Mimar Sinan (c. 1490–1588) is the most celebrated architect of the Ottoman world. For almost fifty years he served as chief royal architect, and hundreds of mosques, schools, bridges, baths and caravanserais are attributed to him.

## From soldier to architect
Sinan was recruited through the devşirme system and served in the Janissary corps as a military engineer. He built bridges and ships on campaigns with Süleyman the Magnificent, and in 1539 he was appointed chief architect of the empire.

## Three masterpieces
Sinan is said to have described three of his works as stages in his career:
- The Şehzade Mosque in Istanbul (completed 1548) – his "apprentice" work
- The Süleymaniye Mosque in Istanbul (1550–1557) – his "journeyman" work
- The Selimiye Mosque in Edirne (1568–1575) – his "master" work

The Selimiye's great dome rests on eight piers, creating a vast, light-filled space. The mosque is a UNESCO World Heritage Site.

## His style
Sinan perfected the central-dome mosque surrounded by half-domes, slender pencil-shaped minarets and harmonious courtyards. He paid close attention to light, acoustics and the setting of each building in the city.

## Legacy
Sinan trained a generation of architects, including Sedefkâr Mehmed Ağa, who later built the Sultan Ahmed (Blue) Mosque. Sinan is buried in a modest tomb he designed himself, next to the Süleymaniye Mosque.$body$,
  null,
  now() - interval '3 days'
),
(
  'tulip-era',
  'history',
  'The Tulip Era (1718–1730)',
  'Gardens, poetry, the first Ottoman printing press – and a sudden end.',
  $body$The Tulip Era (Lale Devri) is the name later historians gave to the years 1718–1730, during the reign of Sultan Ahmed III and his grand vizier Nevşehirli Damat İbrahim Pasha.

## A time of peace
The period began with the Treaty of Passarowitz in 1718, which ended a costly war with Austria and Venice. With peace came new interest in diplomacy and in Europe: an Ottoman embassy led by Yirmisekiz Mehmed Çelebi visited Paris in 1720–1721 and reported on French palaces and gardens.

## Tulips everywhere
The tulip had long been a beloved motif in Ottoman art. In these years it became a passion among the Istanbul elite. Rare bulbs fetched high prices, and garden parties were held at night by the light of candles and lanterns. Elegant summer palaces and gardens were built at Sadabad, at the end of the Golden Horn.

## Printing and learning
In 1727 İbrahim Müteferrika received permission to open the first Ottoman Turkish printing press using Arabic letters. Its first book, the Vankulu dictionary, appeared in 1729. New libraries were founded, and poets such as Nedim celebrated the pleasures of the age.

## The end
In 1730 the Patrona Halil revolt broke out in Istanbul, fuelled by war, taxes and resentment of the elite's luxury. İbrahim Pasha was killed and Ahmed III gave up the throne. The name "Tulip Era" itself became popular only in the early 20th century.$body$,
  null,
  now() - interval '2 days'
),
(
  'iznik-tiles',
  'culture',
  'Iznik Tiles and the Colours of the Empire',
  'Cobalt blue, turquoise and a famous tomato red – the story of Ottoman ceramics.',
  $body$Iznik, the ancient city of Nicaea in northwestern Anatolia, gave its name to the finest ceramics of the Ottoman Empire. From the late 15th to the 17th century its workshops produced dishes, lamps and above all tiles for the palaces and mosques of Istanbul.

## How they were made
Iznik ware is not porcelain. Potters used fritware (stonepaste), a white body made mostly of ground quartz. Designs were painted under a clear, glassy glaze, which gave the colours their depth and shine.

## A changing palette
- Early pieces were painted in cobalt blue on white, inspired by Chinese porcelain
- Turquoise was added in the early 16th century, followed by sage green and purple
- From around the 1550s a raised, brilliant red made from an iron-rich clay became the hallmark of the finest work

## Flowers of the empire
Court designers in Istanbul supplied the patterns: tulips, carnations, hyacinths, roses and spring blossoms, often among curving saz leaves. The same motifs appear in textiles, carpets and manuscripts of the time.

## Where to see them
- The Rüstem Pasha Mosque in Istanbul, by Mimar Sinan, covered inside with tiles
- The Sultan Ahmed (Blue) Mosque, decorated with more than 20,000 tiles
- The Topkapı Palace, especially the Circumcision Room and the Harem

The pattern in the background of this app is inspired by these designs.$body$,
  null,
  now() - interval '1 day'
)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------
-- AI: frågor och svar per medlem
-- ---------------------------------------------------------------------

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null
    constraint ai_messages_role_check check (role in ('user', 'assistant')),
  content text not null
    constraint ai_messages_content_length check (char_length(content) between 1 and 12000),
  created_at timestamptz not null default now()
);

comment on table public.ai_messages is 'Historik för Ask AI. Skrivs av Edge Function ask-ai (service role).';

create index if not exists ai_messages_user_idx on public.ai_messages (user_id, created_at desc);

alter table public.ai_messages enable row level security;

drop policy if exists "ai_messages: läs egna" on public.ai_messages;
create policy "ai_messages: läs egna"
  on public.ai_messages for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "ai_messages: radera egna" on public.ai_messages;
create policy "ai_messages: radera egna"
  on public.ai_messages for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.ai_messages from anon, authenticated;
grant select, delete on table public.ai_messages to authenticated;

-- ---------------------------------------------------------------------
-- Rättigheter för funktionerna
-- ---------------------------------------------------------------------

revoke execute on function public.community_starter_pack_for(uuid) from public, anon, authenticated;
revoke execute on function public.create_community_starter_pack() from public, anon;
revoke execute on function public.get_community_stats() from public, anon;
grant execute on function public.create_community_starter_pack() to authenticated;
grant execute on function public.get_community_stats() to authenticated;


-- >>> 20261201210000_ai_chats.sql
-- =====================================================================
-- Royal Ottoman Society · 12 · AI-chattar och bilder
-- • Varje medlem kan ha flera chattar med AI:n och öppna gamla igen.
-- • Man kan skicka en bild (privat bucket ai-media, egen mapp) eller en
--   längre text som AI:n granskar.
-- • Historik från den första versionen flyttas in i en egen chatt per
--   medlem.
-- Edge Function ask-ai skriver chattar och meddelanden (service role);
-- medlemmar läser och raderar bara sina egna.
-- Filen går att köra flera gånger.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Chattar
-- ---------------------------------------------------------------------

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default ''
    constraint ai_conversations_title_length check (char_length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.ai_conversations is 'Chattar med AI:n. Skapas av Edge Function ask-ai (service role).';

create index if not exists ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);

alter table public.ai_conversations enable row level security;

drop policy if exists "ai_conversations: läs egna" on public.ai_conversations;
create policy "ai_conversations: läs egna"
  on public.ai_conversations for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "ai_conversations: radera egna" on public.ai_conversations;
create policy "ai_conversations: radera egna"
  on public.ai_conversations for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.ai_conversations from anon, authenticated;
grant select, delete on table public.ai_conversations to authenticated;

-- ---------------------------------------------------------------------
-- Meddelanden: chatt och bild
-- ---------------------------------------------------------------------

alter table public.ai_messages
  add column if not exists conversation_id uuid references public.ai_conversations (id) on delete cascade;
alter table public.ai_messages
  add column if not exists image_path text;

-- Ett meddelande med bild får sakna text.
alter table public.ai_messages drop constraint if exists ai_messages_content_length;
alter table public.ai_messages add constraint ai_messages_content_length
  check (char_length(content) <= 12000 and (char_length(content) >= 1 or image_path is not null));

-- Bilden ligger i avsändarens egen mapp i ai-media.
alter table public.ai_messages drop constraint if exists ai_messages_image_path_check;
alter table public.ai_messages add constraint ai_messages_image_path_check
  check (
    image_path is null
    or (role = 'user' and char_length(image_path) <= 200 and split_part(image_path, '/', 1) = user_id::text)
  );

-- Historik utan chatt (från första versionen av Ask AI) blir en chatt per
-- medlem, med första frågan som rubrik.
do $$
declare
  r record;
  v_id uuid;
begin
  for r in
    select m.user_id, min(m.created_at) as first_at, max(m.created_at) as last_at
    from public.ai_messages m
    where m.conversation_id is null
    group by m.user_id
  loop
    insert into public.ai_conversations (user_id, title, created_at, updated_at)
    values (
      r.user_id,
      coalesce((
        select left(btrim(regexp_replace(m.content, '\s+', ' ', 'g')), 80)
        from public.ai_messages m
        where m.user_id = r.user_id and m.conversation_id is null and m.role = 'user'
        order by m.created_at
        limit 1
      ), ''),
      r.first_at,
      r.last_at
    )
    returning id into v_id;

    update public.ai_messages
    set conversation_id = v_id
    where user_id = r.user_id and conversation_id is null;
  end loop;
end
$$;

alter table public.ai_messages alter column conversation_id set not null;

create index if not exists ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);

-- ---------------------------------------------------------------------
-- Listan med chattar: rubrik, senaste meddelandet (kort) och om chatten
-- har en bild. Körs med anroparens rättigheter, så RLS gäller.
-- ---------------------------------------------------------------------

create or replace function public.list_ai_conversations()
returns table (
  id uuid,
  title text,
  created_at timestamptz,
  updated_at timestamptz,
  preview text,
  preview_role text,
  has_image boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.id,
    c.title,
    c.created_at,
    c.updated_at,
    coalesce(left(last_message.content, 160), '') as preview,
    coalesce(last_message.role, 'user') as preview_role,
    exists (
      select 1 from public.ai_messages i
      where i.conversation_id = c.id and i.image_path is not null
    ) as has_image
  from public.ai_conversations c
  left join lateral (
    select m.content, m.role
    from public.ai_messages m
    where m.conversation_id = c.id
    order by m.created_at desc
    limit 1
  ) last_message on true
  where c.user_id = (select auth.uid())
  order by c.updated_at desc
  limit 100;
$$;

revoke execute on function public.list_ai_conversations() from public, anon;
grant execute on function public.list_ai_conversations() to authenticated;

-- ---------------------------------------------------------------------
-- Bilder till AI:n: privat bucket, en mapp per medlem
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ai-media', 'ai-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ros ai-media: läs egna" on storage.objects;
create policy "ros ai-media: läs egna"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'ai-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "ros ai-media: ladda upp egna" on storage.objects;
create policy "ros ai-media: ladda upp egna"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ai-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not public.is_banned()
  );

drop policy if exists "ros ai-media: radera egna" on storage.objects;
create policy "ros ai-media: radera egna"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'ai-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
