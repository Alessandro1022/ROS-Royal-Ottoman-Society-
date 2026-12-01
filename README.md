# Royal Ottoman Society

App för iOS, Android och webben för en sluten gemenskap av vänner till det osmanska arvet: chatt som i WhatsApp, en community med kanal och landsgrupper, ett flöde med inlägg, ett bibliotek med historiska artiklar och en AI man kan fråga. Byggd med **Expo SDK 58** och **Supabase**.

## Funktioner

**Design**
- Ren, modern layout i WhatsApp-stil: sökfält, filter (Alla, Olästa, Grupper), flytande knapp för ny chatt, vita kort och mjuka bubblor.
- İznik-mönstret ligger som bakgrund i hela appen (kan stängas av under Profil → Tema · Språk). Ljust och mörkt läge.
- Flikar: **Chats**, **Community**, **Feed**, **Library** och **Profile**.

**Community (som WhatsApp Communities)**
- Fliken **Community** har genvägar till Feed, Library, Ask AI och Members. Där finns också meddelandekanalen, grupperna man är med i och grupperna man kan gå med i själv, till exempel en per land.
- Är databasen inte uppdaterad visar appen exakt vad en admin ska göra i stället för ett felmeddelande.
- Admins skapar kanalen, ROS-grupperna och 20 landsgrupper med ett tryck (**Create starter groups**).
- Kanal: bara admins skriver, alla medlemmar (även nya) är med automatiskt.
- Admins och moderatorer skapar grupper direkt i appen och kan göra vilken grupp som helst offentlig, till en kanal eller automatisk för alla.
- Offentliga grupper rymmer 5 000 medlemmar och kanaler med automatiskt medlemskap rymmer alla.

**Chatt**
- Privata chattar och grupper med upp till 1 024 medlemmar.
- Text, bilder (komprimeras automatiskt), svar på meddelanden, reaktioner (❤️ 👍 😂 😮 😢 🌷), redigera inom 15 minuter och radera för alla.
- Läskvitton (blå dubbelbock), "skriver…", "senast aktiv" (kan döljas) och olästräknare.
- Optimistisk sändning: meddelandet syns direkt och skickas om automatiskt vid fel.
- Fäst, arkivera, tysta, rensa och radera chattar.
- Gruppadmins kan lägga till och ta bort medlemmar, utse admins och byta namn och bild.

**Feed (Kahvehane)**
- Inlägg med text och bild, gilla-markeringar och kommentarer.

**Library**
- Artiklar om osmansk historia och kultur i fyra kategorier (History, Culture, Society, Guides), med sök.
- Sju startartiklar följer med, bland annat om Konstantinopel 1453, Süleyman den store, Mimar Sinan, tulpaneran och İznik-kakel.
- Admins och moderatorer skriver, redigerar och raderar artiklar i appen. Omslagsbild och utkast stöds. `##` blir rubrik och `-` blir punktlista.

**Ask AI**
- En AI som svarar på frågor om osmansk historia och kultur, på medlemmens eget språk.
- Historiken sparas per medlem och går att rensa. Varje medlem får 20 frågor per dygn (admins och moderatorer 100).
- Går via Edge Function `ask-ai`, så att API-nyckeln aldrig finns i appen. Fungerar med Google Gemini (har en gratisnivå) eller Claude från Anthropic (steg 9).

**Medlemmar och profil**
- Medlemskatalog med sök, profiler, blockering och rapportering.
- Tema (ljust, Topkapı natt eller automatiskt) och tio språk: engelska (huvudspråk), svenska, turkiska, norska, tyska, franska, spanska, arabiska, urdu och bengali. Språket väljs på startskärmen eller under Profil → Tema · Språk.

**Säkerhet och moderering**
- Radradsäkerhet (RLS) på varje tabell, kolumnbehörigheter och spamspärrar i databasen.
- Inbjudningskoder (valfritt), rapporter, avstängning, roller (medlem, moderator, admin) och adminpanel med statistik.
- Radera konto direkt i appen, vilket App Store kräver.

**Push**
- Notiser via Expo Push med stöd för tystade chattar, blockeringar och att dölja meddelandetexten.

## Kom igång

> Allt i den här guiden är gratis att komma igång med. Se [docs/SCALING.md](docs/SCALING.md) för vad som gäller när ni växer.

### 1. Skapa Supabase-projektet (5 min)

1. Gå till [supabase.com](https://supabase.com) och skapa ett nytt projekt. Välj region **EU (Stockholm eller Frankfurt)** och spara databaslösenordet.
2. Öppna **SQL Editor**, klistra in hela innehållet i `supabase/setup.sql` och tryck **Run**. Då skapas alla tabeller, säkerhetsregler, funktioner, lagringsbuckets och realtidsregler.
3. Gå till **Realtime → Settings** och stäng av **Allow public access**, så att bara privata, skyddade kanaler kan användas.

### 2. Inloggning och e-post

Supabases inbyggda e-posttjänst skickar bara till projektets egna teammedlemmar. Därför finns två vägar:

- **Snabbast:** **Authentication → Sign In / Providers → Email**, stäng av **Confirm email**. Medlemmar loggas in direkt när de registrerar sig.
- **För produktion:** lägg in en egen SMTP-tjänst under **Authentication → Emails → SMTP Settings** (till exempel Brevo eller Resend, som har gratisnivåer). Det behövs för att "glömt lösenord" ska fungera för alla.

Appen använder **koder** i stället för länkar. Öppna **Authentication → Emails → Templates** och lägg till `{{ .Token }}` i mallarna:
- **Confirm signup:** till exempel `Din kod: {{ .Token }}`
- **Reset password:** till exempel `Din kod för nytt lösenord: {{ .Token }}`

### 3. Starta appen (5 min)

```bash
npm install
cp .env.example .env      # fyll i URL och anon-nyckel från Supabase → Project Settings → API
npx expo start --go       # skanna QR-koden med Expo Go på telefonen
```

Push-notiser kräver en utvecklingsbuild (steg 5). Allt annat fungerar i Expo Go.

### 4. Gör dig själv till admin

Registrera dig i appen och kör sedan detta i SQL Editor:

```sql
update public.profiles set role = 'admin' where username = 'ditt_användarnamn';
```

Starta om appen. Under **Profil** finns nu **Administration**, där du kan skapa inbjudningskoder, kräva kod för att bli medlem, hantera rapporter och stänga av medlemmar.

### 5. Push-notiser

1. Koppla projektet till Expo: `npx eas-cli@latest init` (lägger till `projectId` i `app.json`).
2. Installera Supabase CLI och deploya funktionerna:
   ```bash
   npx supabase login
   npx supabase link --project-ref DIN_PROJECT_REF
   npx supabase functions deploy push --no-verify-jwt
   npx supabase functions deploy delete-account
   npx supabase secrets set PUSH_WEBHOOK_SECRET=ett-långt-slumpat-värde
   ```
3. I Supabase: **Database → Webhooks → Create a new hook**
   - Table: `messages`, Events: **Insert**
   - Type: **Supabase Edge Functions** → `push`
   - HTTP Headers: `x-webhook-secret` = samma värde som ovan
4. Bygg en utvecklingsversion: `npm run build:dev` (iOS kräver ditt Apple Developer-konto).

> `delete-account` behövs för att medlemmar ska kunna radera sitt konto i appen.

### 6. Publicera

```bash
npm run build:ios        # bygger i molnet med EAS
npm run submit:ios       # laddar upp till App Store Connect
npm run build:android
npm run submit:android
```

Läs [docs/APP_STORE.md](docs/APP_STORE.md) innan du skickar in. Där finns det Apple och Google brukar kräva av appar med chatt och inlägg.

### 7. Webbversionen på Vercel

Samma app fungerar i webbläsaren, både på dator och mobil. Repot innehåller `vercel.json`, så Vercel vet hur appen byggs.

1. Importera repot i Vercel. Låt **Root Directory** vara tom och ändra inga bygginställningar.
2. Gå till **Settings → Environment Variables** och lägg in `EXPO_PUBLIC_SUPABASE_URL` och `EXPO_PUBLIC_SUPABASE_ANON_KEY` med samma värden som i `.env`.
3. Gå till **Deployments**, öppna menyn (⋯) på den senaste deployen och välj **Redeploy**. Nycklarna byggs in när appen byggs, så de syns först efter en ny deploy.

Skillnader mot mobilappen:

- Push-notiser finns bara i mobilappen. I webbläsaren kommer nya meddelanden direkt så länge fliken är öppen.
- Högerklick på ett meddelande eller en chatt öppnar samma meny som ett långt tryck. Enter skickar och Shift+Enter ger en ny rad.
- Sidan ska inte synas i sökmotorer (`robots.txt` och `noindex`). Den kan inte heller bäddas in på andra sajter.
- Om Supabase får en egen domän måste den läggas till i `Content-Security-Policy` i `vercel.json`.

### 8. Uppdatera databasen: Community och Library

- **Nytt Supabase-projekt:** allt finns redan i `setup.sql` (steg 1).
- **Databas som redan är igång** (du körde `setup.sql` tidigare): öppna **SQL Editor**, klistra in hela `supabase/update.sql` och tryck **Run**. Filen lägger till Community, Library och historiken för Ask AI. Den rör inga befintliga chattar och går att köra flera gånger.
- **Startgrupperna:** öppna **Community** i appen som admin (steg 4) och tryck **Create starter groups**. Det skapar:
  - 📣 Announcements, där bara admins skriver och alla går med automatiskt.
  - Fyra ROS-grupper: Main Group, Member Chat Group, International Blog Team och New Ottomans.
  - 20 landsgrupper: IND, PAK, UK, RSA, IDN, USA, MUR, FR, BRA, MYS, CAN, BGD, SG, BEL, DZA, CHL, PHL, UGA, AUT och SWE.

  Grupper som redan finns hoppas över. Samma sak går att göra med `supabase/seed_community.sql` i SQL Editor.
- **Fler grupper:** admins och moderatorer trycker **Community → Add group**. Lägg en flagga i namnet, till exempel `SWE 🇸🇪 - Royal Ottoman Society Sweden`, så blir flaggan gruppens bild. I en grupps info (⋮) finns tre reglage:
  - **Show in Community**
  - **Only admins can send messages**
  - **Everyone joins automatically**

Medlemmarna går sedan med själva: **Community → Join** på sitt land.

### 9. Ask AI (valfritt)

AI:n körs i en Edge Function så att nyckeln aldrig hamnar i appen.

1. **Funktionen:** öppna Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**. Döp den till `ask-ai`, klistra in hela `supabase/functions/ask-ai/index.ts` och tryck **Deploy**. Med CLI: `npx supabase functions deploy ask-ai`.
2. **En nyckel** (Edge Functions → **Secrets**). Välj en av dem:
   - `GEMINI_API_KEY`: gratis nyckel från [aistudio.google.com](https://aistudio.google.com) (**Get API key**). Gratisnivån har gränser per minut och dygn, och Google får använda gratisanrop för att förbättra sina tjänster.
   - `ANTHROPIC_API_KEY`: från [console.anthropic.com](https://console.anthropic.com). Kräver inbetalda krediter. Standardmodellen Claude Haiku 5.5 kostar från 0,10 $ per miljon tokens in och 0,50 $ ut, alltså några kronor per tusen frågor.
3. **Valfria hemligheter:**
   - `AI_DAILY_LIMIT`: frågor per medlem och dygn (standard 20).
   - `AI_MODEL`: annan modell.
   - `AI_PROVIDER`: `gemini` eller `anthropic`, om båda nycklarna finns.

Är funktionen inte uppladdad, eller saknas nyckeln, säger appen det till medlemmen. Admins får också en instruktion.

## Kommandon

| Kommando | Vad det gör |
| --- | --- |
| `npx expo start --go` | Startar i Expo Go |
| `npm start` | Startar för en utvecklingsbuild |
| `npm run web` | Startar webbversionen lokalt |
| `npm run build:web` | Bygger webbversionen till `dist/` (det Vercel kör) |
| `npm run typecheck` | TypeScript-kontroll |
| `npm run lint` | ESLint (Expos regler) |
| `npm run db:sql` | Bygger om `supabase/setup.sql` och `supabase/update.sql` från migrationerna |
| `npm run db:test` | Kör databastesterna (150+ kontroller av säkerhetsreglerna mot en lokal Postgres) |
| `npm run db:test:upgrade` | Kör `update.sql` på en databas från första versionen och kontrollerar resultatet |
| `npm run assets` | Skapar om ikoner och splash (kräver `npm i -D @resvg/resvg-js`) |

## Projektstruktur

```
src/
  app/            Skärmar (Expo Router, filbaserad navigering)
    (auth)/       Välkommen, logga in, registrera, verifiera, återställ
    (app)/        Inloggad del: flikar, chatt, grupper, profil, admin
  api/            Alla anrop till Supabase
  components/     UI-komponenter (ui/, chat/, community/, feed/, library/, members/, ottoman/)
  hooks/          Datahämtning, realtid, sändning, närvaro, push
  i18n/           Tio språk – en.ts är källan, övriga måste ha samma nycklar
  lib/            Supabase-klient, cache, media, notiser, fel
  providers/      Auth, tema, språk, toast
  theme/          Färger, typografi och avstånd
  utils/          Datum, validering, meddelandelogik
supabase/
  migrations/     Databasen i ordning (källan)
  setup.sql       Allt i en fil för SQL Editor, för ett nytt projekt (genererad)
  update.sql      Uppdateringen för en databas som redan är igång (genererad)
  seed_community.sql  Valfritt startpaket: kanal och landsgrupper
  functions/      Edge Functions: push, delete-account, ask-ai
  tests/          Automatiska tester av RLS och RPC-funktionerna
docs/             Arkitektur, säkerhet, skalning och App Store
```

## Felsökning

- **"Konfiguration saknas" i appen:** `.env` saknas eller har fel namn. Starta om med `npx expo start -c`.
- **"Email address not authorized":** se steg 2. Stäng av Confirm email eller lägg in egen SMTP.
- **Ingen kod i mejlet:** mallen saknar `{{ .Token }}` (steg 2).
- **Meddelanden kommer inte i realtid:** kontrollera att hela `setup.sql` kördes utan fel. Appen hämtar ändå om när den kommer till förgrunden.
- **"Almost ready" i Community, Library eller Ask AI:** kör `supabase/update.sql` (steg 8).
- **Community-fliken är tom:** tryck **Create starter groups** som admin (steg 8).
- **"The AI is not switched on yet":** ladda upp `ask-ai` och lägg till en nyckel (steg 9).
- **Inga push-notiser:** kräver en riktig telefon, en utvecklingsbuild, `eas init`, deployad funktion och webhooken i steg 5.
