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
