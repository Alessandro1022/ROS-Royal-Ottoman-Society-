# Säkerhet

## Principer

1. **Databasen är sista försvarslinjen.** Appen kan manipuleras, så alla regler ligger i Postgres: RLS, kolumnbehörigheter, triggers och RPC-funktioner.
2. **Minsta möjliga behörighet.** Utloggade (`anon`) når bara tre funktioner: publika inställningar, ledigt användarnamn och kontroll av inbjudningskod.
3. **Servern bestämmer.** Avsändare, tidsstämplar, räknare och roller sätts alltid av servern, aldrig av klienten.

## Vad skyddas och hur

| Område | Skydd |
| --- | --- |
| Meddelanden | Bara medlemmar läser och skriver (`is_member`). Avsändaren sätts av en trigger. Systemmeddelanden kan inte skapas av klienter. |
| Blockering | Privata meddelanden nekas åt båda hållen (`can_post_message`). Man kan inte se vem som blockerat en. |
| Roller | `profiles.role` och `banned_at` går inte att ändra via kolumnbehörighet, bara via admin-RPC. |
| Medlemskap | Andra medlemmar ser inte dina personliga inställningar (tystat, arkiverat, fäst), tack vare kolumnbehörighet. |
| Bilder | Privata buckets. Uppladdning bara i den egna mappen och i samtal man får skriva i. Läsning bara för medlemmar. |
| Realtid | Privata kanaler med RLS på `realtime.messages`. "Allow public access" ska vara avstängt. |
| Spam | Max 20 meddelanden per 10 sekunder, 10 inlägg per 10 minuter, 20 kommentarer per minut och 20 rapporter per timme. |
| Avstängda | Kan inte skriva, publicera eller starta chattar, och deras push-tokens tas bort. |
| Sökningar | LIKE-tecken escapas och resultaten begränsas (max 50 per anrop). |
| Push | Edge Function skyddad med en hemlig header. `get_push_targets` kan bara anropas med service role. |
| Community | Bara admins och moderatorer skapar offentliga grupper och kanaler. I kanaler (`admins_only`) nekar databasen vanliga medlemmar att skriva. |
| Bibliotek | Alla aktiva medlemmar läser publicerade artiklar. Bara admins och moderatorer skriver, ändrar och raderar. Författaren sätts av servern. |
| Ask AI | API-nyckeln finns bara som hemlighet i Edge Function `ask-ai`, som kontrollerar inloggningen, avstängning och dagsgränsen. Klienten kan bara läsa och radera sin egen historik, aldrig skriva svar själv. |
| Session | Lagras krypterad i iOS Keychain och Android Keystore (`expo-secure-store`). I webbläsaren ligger den i `localStorage`, som i de flesta webbappar. |
| Webben | `vercel.json` sätter en strikt Content-Security-Policy (bara egna skript och Supabase), förbjuder inbäddning (`frame-ancestors 'none'`) och blockerar sökmotorer. |

Alla regler verifieras av `supabase/tests` (`npm run db:test`) mot en riktig Postgres.

## Hemligheter

- `EXPO_PUBLIC_SUPABASE_ANON_KEY` är gjord för att ligga i appen.
- `SUPABASE_SERVICE_ROLE_KEY` får **aldrig** finnas i appen eller i Git. Den används bara automatiskt inuti Edge Functions.
- `GEMINI_API_KEY` och `ANTHROPIC_API_KEY` läggs bara som hemligheter i Supabase (Edge Functions → Secrets), aldrig i appen, i Vercel eller i Git.
- `.env` ligger i `.gitignore`.

## Kryptering

- **I transit:** TLS för alla anrop (HTTPS/WSS).
- **I vila:** Supabase krypterar lagring och databas på disk.
- **Ändpunktskryptering (E2EE):** finns inte i version 1. Tekniskt kan den som har full åtkomst till databasen (projektägaren, Supabase) läsa innehållet. Om föreningen kräver E2EE senare är rekommendationen att byta meddelandelagret mot Matrix eller MLS i stället för att bygga egen kryptografi.

## Rutiner

- Uppdatera beroenden varje månad: `npx expo install --fix`, sedan `npm run typecheck` och `npm run db:test`.
- Gå igenom rapporter dagligen. Apple kräver att anmält innehåll hanteras inom 24 timmar.
- Ge bara betrodda personer rollen moderator eller admin.
- Aktivera 2FA på Supabase-, Expo-, Apple- och Google-kontona.
