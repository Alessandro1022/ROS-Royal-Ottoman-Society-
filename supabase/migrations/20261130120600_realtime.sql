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
