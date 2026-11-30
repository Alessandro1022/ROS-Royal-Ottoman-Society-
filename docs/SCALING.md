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
