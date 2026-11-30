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
