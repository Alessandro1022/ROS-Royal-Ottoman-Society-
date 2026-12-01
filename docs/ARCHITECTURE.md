# Arkitektur

## Översikt

```
Expo-app (React Native)
 ├─ Expo Router         navigering, skyddade rutter (Stack.Protected)
 ├─ React Query         cache, sidhämtning, optimistiska ändringar
 ├─ Supabase JS         Auth · PostgREST · Storage · Realtime · Functions
 └─ Expo Notifications  push-token och notiser
        │ HTTPS / WSS
Supabase (Postgres 15+)
 ├─ Tabeller med RLS    profiler, samtal, meddelanden, flöde, moderering
 ├─ RPC-funktioner      all skrivlogik med regler (security definer)
 ├─ Triggers            förhandsvisning, räknare, spamspärr, realtid
 ├─ Storage             avatars (publik), chat-media och post-media (privata)
 ├─ Realtime Broadcast  privata kanaler skyddade av RLS
 └─ Edge Functions      push (via Expo Push API), delete-account
```

## Realtid

All realtid går via **Broadcast** på privata kanaler. Postgres Changes används inte, eftersom det skalar dåligt när varje klient ska RLS-kontrolleras för varje rad.

| Kanal | Händelser | Avsändare |
| --- | --- | --- |
| `conversation:{id}` | `INSERT`, `UPDATE` (meddelanden) | Trigger med `realtime.broadcast_changes` |
| | `reaction` | Trigger på `message_reactions` |
| | `read` (läskvitto) | RPC `mark_read` |
| | `typing` | Klienten (kräver INSERT-policy) |
| `user:{id}` | `inbox` (ny rad i inkorgen) | Trigger på `messages` och vissa RPC:er |

Behörighet styrs av `public.can_access_topic()` i policyer på `realtime.messages`. Bara medlemmar når en samtalskanal, och bara du själv når din inkorgskanal.

**Stora grupper:** grupper med fler än 256 medlemmar skickar inga inkorgshändelser per medlem (det blir för många realtidsmeddelanden). Inkorgen hämtas då om varje minut och när appen kommer till förgrunden. Samtalskanalen fungerar som vanligt.

## Dataflöde: skicka ett meddelande

1. Klienten skapar ett UUID (`expo-crypto`) och lägger meddelandet i cachen med status `sending`.
2. Bilder komprimeras (max 1 600 px, JPEG 72 %) och laddas upp till `chat-media/{samtal}/{avsändare}/{id}.jpg`.
3. `insert` i `messages`. Servern sätter avsändare och tid, kontrollerar spamspärren och RLS.
4. Triggern uppdaterar samtalets förhandsvisning och sänder `INSERT` till samtalskanalen och `inbox` till medlemmarna.
5. Database Webhook anropar Edge Function `push`, som hämtar mottagare via `get_push_targets()` och skickar via Expo.
6. Cachen ersätter det optimistiska meddelandet med serverns version (matchat på id). Vid fel visas "tryck för att försöka igen".

## Cachning

- `['inbox']` uppdateras direkt från `inbox`-händelser, utan att hämta om.
- `['messages', id]` är oändlig sidhämtning (40 per sida, markör på `created_at` och `id`).
- Bilder i privata buckets visas via signerade länkar (1 timme). expo-image cachar själva filen på disk med sökvägen som nyckel.
- När appen kommer tillbaka till förgrunden hämtas öppna samtal och inkorgen om, så att inget missas.

## Navigering

```
/                     omdirigerar till /chats eller /welcome
(auth)/               welcome, sign-in, sign-up, verify, forgot-password, reset-password
(app)/(tabs)/         chats, kahvehane, members, profile
(app)/chat/[id]       chattvy (egen rubrik för exakt tangentbordshantering)
(app)/chat/[id]/info  info, medlemmar, tysta, blockera, lämna
(app)/...             new-chat, new-group, add-members, edit-group, member, post,
                      compose-post, report, image-viewer, settings/*, admin/*
```

## Lägga till en funktion

1. Ny migration i `supabase/migrations/` (tabell, RLS, behörigheter i samma fil).
2. Testfall i `supabase/tests/run-tests.mjs` och sedan `npm run db:test`.
3. `npm run db:sql` för att uppdatera `setup.sql`.
4. API-funktion i `src/api/`, hook i `src/hooks/` och skärm i `src/app/`.
5. Texter i alla språkfiler: lägg först till nyckeln i `src/i18n/en.ts` (engelska är källan), sedan i övriga språk. TypeScript varnar om någon nyckel saknas.
