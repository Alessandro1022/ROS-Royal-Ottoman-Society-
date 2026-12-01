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
