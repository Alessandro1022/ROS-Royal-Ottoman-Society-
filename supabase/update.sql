-- =====================================================================
-- Royal Ottoman Society · uppdatering (Community, bibliotek och AI)
-- GENERERAD FIL – ändra i supabase/migrations och kör
--   node scripts/build-setup-sql.mjs
-- För en databas som redan är igång (setup.sql kördes tidigare).
-- Klistra in allt i Supabase → SQL Editor → Run. Säker att köra flera gånger.
-- =====================================================================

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
