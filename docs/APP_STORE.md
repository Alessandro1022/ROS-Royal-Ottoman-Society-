# Inför App Store och Google Play

Appar med chatt och användarinnehåll granskas extra noga. Det här är redan byggt, och det här behöver du göra själv.

## Redan på plats i appen

- [x] **Användarvillkor godkänns vid registrering** (riktlinjer med nolltolerans mot stötande innehåll)
- [x] **Rapportera** meddelanden, inlägg, kommentarer och medlemmar
- [x] **Blockera** medlemmar
- [x] **Moderering**: rapportkö, borttagning av innehåll och avstängning av konton
- [x] **Radera konto** direkt i appen (Profil → Konto)
- [x] Behörighetstexter för kamera och bilder (svenska, i `app.json`)
- [x] `ITSAppUsesNonExemptEncryption: false` (appen använder bara standardkryptering, HTTPS)
- [x] Ikon, splash och mörkt läge

## Att göra innan du skickar in

1. **Integritetspolicy:** publicera en sida (t.ex. på aetossystems.se) som beskriver vilka uppgifter som sparas: e-post, profil, meddelanden, bilder och push-token. Supabase lagrar dem i EU. Länken ska in i App Store Connect och Play Console.
2. **Support-URL och kontakt-e-post.**
3. **App Privacy (Apple) och Data safety (Google):**
   - Kontaktinfo: e-post (för konto)
   - Användarinnehåll: meddelanden, foton och inlägg (för appens funktion)
   - Identifierare: användar-id och enhetstoken (för notiser)
   - Ingen spårning och inga annonser
4. **Demokonto för granskaren:** skapa ett testkonto och skriv inloggningen i "App Review Information". Är inbjudningskod påslaget, skapa en kod med flera användningar till granskaren.
5. **Skärmdumpar:** chattlistan, en chatt, Kahvehane och profilen, i både ljust och mörkt läge.
6. **Åldersgräns:** fyll i enkäten. Appar med användarinnehåll hamnar oftast på 12+ eller 17+ (Apple) beroende på svaren.
7. **Moderering i praktiken:** se till att någon går igenom rapporter dagligen.

## Bygga och skicka

```bash
npx eas-cli@latest init                # en gång
npm run build:ios && npm run submit:ios
npm run build:android && npm run submit:android
```

Första gången frågar EAS efter ditt Apple-konto och skapar certifikat automatiskt.
