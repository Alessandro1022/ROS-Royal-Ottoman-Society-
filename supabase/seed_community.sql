-- =====================================================================
-- Royal Ottoman Society · Community-grupper (valfritt startpaket)
-- Skapar meddelandekanalen, ROS-grupperna och landsgrupperna från
-- WhatsApp-communityn. Samma sak som knappen "Create starter groups"
-- i appens Community-flik.
-- Kör i Supabase → SQL Editor EFTER att du gjort dig själv till admin.
-- Säker att köra flera gånger: grupper som redan finns hoppas över.
-- =====================================================================

do $$
declare
  v_admin uuid;
  v_created integer;
begin
  select p.id into v_admin
    from public.profiles p
   where p.role = 'admin' and p.banned_at is null
   order by p.created_at
   limit 1;

  if v_admin is null then
    raise exception 'Ingen admin hittades. Gör dig själv till admin först (se README, steg 4) och kör filen igen.';
  end if;

  v_created := public.community_starter_pack_for(v_admin);
  raise notice 'Skapade % nya grupper.', v_created;
end;
$$;
