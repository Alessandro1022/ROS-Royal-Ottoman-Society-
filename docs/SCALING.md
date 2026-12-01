# Skalning och kostnader

## Supabase gratisnivå (kontrollerad november 2026)

| Resurs | Gratis | Vad det räcker till |
| --- | --- | --- |
| Månatligt aktiva användare | 50 000 | Mer än nog |
| Databas | 500 MB | Miljontals textmeddelanden |
| Fillagring | 1 GB | Ca 3 000–6 000 bilder (150–300 kB efter komprimering) |
| Datatrafik | 5 GB/mån | Bilder står för det mesta |
| Samtidiga realtidsanslutningar | 200 | Ca 200 personer med appen öppen samtidigt |
| Realtidsmeddelanden | 2 miljoner/mån | Se nedan |
| Edge Function-anrop | 500 000/mån | Ett anrop per skickat meddelande (push) |
| Inaktivitet | Pausas efter 1 vecka utan aktivitet | Aktiv app → inget problem |

**Tumregel:** några hundra medlemmar med normal aktivitet ryms gratis. När fler än cirka 200 har appen öppen samtidigt, eller bilderna närmar sig 1 GB, är det dags för **Pro (25 $/mån)**. Pro har 500 samtidiga anslutningar och sedan 10 $ per ytterligare 1 000.

## Realtidsmeddelanden

Varje skickat meddelande ger:
- 1 händelse på samtalskanalen per mottagare som har chatten öppen,
- 1 inkorgshändelse per medlem som är online (bara grupper upp till 256 medlemmar).

En grupp med 100 aktiva medlemmar som skickar 500 meddelanden per dag ger i värsta fall cirka 100 × 500 × 30 = 1,5 miljoner händelser per månad. Därför har stora grupper ingen inkorgshändelse per medlem.

## Tusentals medlemmar i communityn

- **Samtidiga anslutningar styr kostnaden.** Varje öppen app är en realtidsanslutning. Brukar 5–10 % av medlemmarna ha appen öppen samtidigt räcker gratisnivåns 200 till ungefär 2 000 medlemmar. Därefter behövs Pro (500 samtidiga, sedan 10 $ per ytterligare 1 000).
- **Kanalen:** ett inlägg i 📣 Announcements ger ett anrop till push-funktionen, som skickar notiserna i omgångar om 100. 3 000 medlemmar blir 30 anrop till Expo Push – inga problem.
- **Stora grupper:** grupper över 256 medlemmar får ingen inkorgshändelse per medlem. Listan uppdateras i stället när appen kommer till förgrunden och varje minut.
- **Gränser:** privata grupper 1 024 medlemmar, offentliga community-grupper 5 000. Kanaler med automatiskt medlemskap rymmer alla. Spamspärren (20 meddelanden per 10 sekunder och person) gäller överallt.
- **Struktur:** en kanal för nyheter och en grupp per land håller samtalen lagom stora, precis som i WhatsApp-communityn.

## Ask AI

- Varje fråga är ett anrop till Edge Function `ask-ai` och ett till AI-tjänsten. Gratisnivån för Edge Functions (500 000 anrop i månaden) räcker långt.
- Dagsgränsen (`AI_DAILY_LIMIT`, standard 20 per medlem) skyddar både kostnaden och gratisnivåerna.
- Google Geminis gratisnivå har gränser per minut och dygn per projekt. Blir det trångt: byt till en betald nivå eller till Claude (`ANTHROPIC_API_KEY`). Med Claude Haiku 5.5 kostar tusen frågor runt 0,30 $.

## Inbyggda optimeringar

- Index på alla sökvägar: meddelanden per samtal och tid, medlemskap per användare, trigram-index för medlemssök.
- Bilder komprimeras på telefonen före uppladdning och cachas på disk.
- Inkorgen uppdateras lokalt från händelser i stället för att hämtas om.
- Olästräkningen begränsas till 100 per samtal (visas som "99+").
- Sidhämtning: 40 meddelanden, 15 inlägg och 30 medlemmar per sida.

## När ni växer förbi gratis

1. **Pro-plan:** mer anslutningar, lagring, backup och ingen pausning.
2. **CDN för bilder:** Supabase Storage har CDN inbyggt på Pro.
3. **Arkivering:** flytta meddelanden äldre än X år till en arkivtabell om databasen blir stor.
4. **Moderering:** fler moderatorer i takt med antalet medlemmar (rapporter ska hanteras inom 24 timmar).

## Expo och butikerna

- Expo Push API: gratis.
- EAS Build: gratisnivån räcker för enstaka byggen per månad.
- Apple Developer: 99 $/år. Google Play: 25 $ engångsavgift.
