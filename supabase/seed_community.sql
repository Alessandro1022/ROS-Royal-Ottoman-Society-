-- =====================================================================
-- Royal Ottoman Society · Community-grupper (valfritt startpaket)
-- Skapar meddelandekanalen och landsgrupperna från WhatsApp-communityn.
-- Kör i Supabase → SQL Editor EFTER att du gjort dig själv till admin.
-- Säker att köra flera gånger: grupper som redan finns hoppas över.
-- Namn, beskrivning och ordning kan ändras i appen efteråt.
-- =====================================================================

do $$
declare
  v_admin uuid;
  v_id uuid;
  r record;
begin
  select p.id into v_admin
    from public.profiles p
   where p.role = 'admin' and p.banned_at is null
   order by p.created_at
   limit 1;

  if v_admin is null then
    raise exception 'Ingen admin hittades. Gör dig själv till admin först (se README, steg 4) och kör filen igen.';
  end if;

  for r in
    select * from (values
      -- ordning, namn, beskrivning, bara admins skriver, alla går med automatiskt
      (0,  '📣 Announcements', 'News and updates from Royal Ottoman Society', true, true),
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
    values ('group', r.title, r.description, v_admin, true, r.admins_only, r.auto_join, r.sort_order)
    returning id into v_id;

    insert into public.conversation_members (conversation_id, user_id, role)
    values (v_id, v_admin, 'admin');

    if r.auto_join then
      perform public.fill_auto_join_group(v_id);
    end if;
  end loop;
end;
$$;
