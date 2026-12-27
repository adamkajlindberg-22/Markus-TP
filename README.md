# Markus Lindhé, mäklare i Täby

Webbplats för fastighetsmäklare Markus Lindhé på Mäklarringen Täby. Den bygger vidare på en
statisk prototyp, som är facit för utseende, texter och beteende.

Klart hittills är **etapp 1** (samma sida på riktig grund), **etapp 2** (konton, sparat på alla
enheter och formulär som går till Markus), **etapp 3** (Markus egen vy på `/admin` och hämtning av
hem från Mäklarringen) och **etapp 4** (levande karta, svep tillsammans, mejl om nya hem och visningen
längs planritningen). Allt körs än så länge på den egna datorn. Inget riktigt
Supabase-projekt och ingen riktig mejltjänst är kopplad.

## Kom igång

Du behöver Node 22.18 eller senare och Postgres 15 eller senare.

```bash
npm install
cp .env.example .env
npm run db:lokal       # startar en egen databas i .lokal-db/
npm run konto:lokal    # startar inloggning, bildlagring och en testinkorg i .lokal-konto/
npm run db:migrera     # skapar tabellerna
npm run db:importera   # läser in hemmen och husen på kartan
npm run dev            # öppna http://localhost:3000
```

Alla mejl hamnar i testinkorgen på http://127.0.0.1:54324. Inget lämnar datorn.

Stoppa med `npm run konto:stopp` och `npm run db:stopp`.

`konto:lokal` hämtar Supabases inloggningstjänst och bildlagring och är gjort för Linux. På Mac och Windows kan
`npx supabase start` ersätta både `db:lokal` och `konto:lokal`. Det kräver Docker och är inte provat
än. Byt då värdena i `.env` mot dem som kommandot skriver ut.

## Mäklarens vy

Logga in på sidan en gång med adressen som ska få rollen, och kör sedan:

```bash
npm run maklare -- ge namn@example.se
```

`ta-bort` i stället för `ge` tar tillbaka rollen. Öppna `/admin`. Där går det att lägga till, ändra, förhandsgranska och publicera hem, ordna bilder,
sätta visningstider och följa upp anmälningar. Alla andra får svaret att sidan inte finns.

Det som är skrivet men inte sparat ligger kvar i telefonen tills det sparas, ångras eller tills Markus
loggar ut. Har samma uppgift om ett hem ändrats på en annan enhet eller av en hämtning visas båda, och
Markus väljer. Reglerna finns i `lib/hemutkast.ts`.

**Hem som inte annonseras** läggs in på en egen sida i vyn. Besökaren ser område, boendeform, storlek och
en prisnivå i steg om en halv miljon, och bara när Markus har kryssat i att säljaren har godkänt det.
Antalet på sidan räknas därifrån. Finns inga, nämns inget antal.

**Fotona på planritningen** pekas ut under Bilder. Har minst ett foto en plats visas ritningen bredvid
bilderna på hemmets sida. Tas ritningen bort försvinner platserna, eftersom de hörde till den.

## Mejl om nya hem

Den som är inloggad kan slå på mejl för en sparad sökning eller för hem som liknar dem de har gillat.
Allt är avstängt från början. Med `SKICKA_BEVAKNINGAR=ja` skickar servern dem var femte minut, och
`npm run bevakningar:skicka` gör det för hand. Reglerna finns i `lib/bevakning.ts` och `lib/bevakning-sql.ts`:

- Ett hem mejlas tidigast 15 minuter efter att det publicerats, så att ett misstag hinner ångras.
- Samma person får högst ett mejl om samma hem. Ett hem räknas som nytt första gången det syns, så det
  händer inget om Markus döljer det och visar det igen. Hem som personen redan har svept på mejlas inte.
- Går mejlet inte iväg försöker servern igen, med allt längre väntan för en adress som aldrig fungerar.
  Kvitterar mejlservern inte ett mejl den har tagit emot skickas det inte en gång till.
- Mejlet säger varför hemmet passar och har en länk som stänger av allt med ett klick.

## Svep tillsammans

Ett rum är för två personer och kräver inget konto. Den som skapar rummet får en länk att skicka. Vem
som är vem avgörs av en kaka i webbläsaren, och databasen sparar bara ett kontrolltal av den. Servern
lämnar aldrig ut den andras nej eller hur långt den andra har kommit. Hemmen kommer i en egen ordning för
var och en (`lib/blanda.ts`), annars skulle en träff avslöja att den andra har sagt nej till hemmen före.
Svep som inte kommer fram ligger kvar i webbläsaren och skickas när det går. Rummet raderas efter 30 dagar.

## Hämta hem från Mäklarringen

```bash
npm run hem:hamta
```

Hemmen läses från Markus egen sida på maklarringen.se. Knappen "Hämta nu" i `/admin` gör samma sak, och
med `HAMTA_HEM=ja` gör servern det själv var sjätte timme. Reglerna finns i `lib/hamtning.ts`:

- Allt läses och kontrolleras innan något ändras. Går något fel ligger de senaste uppgifterna kvar, och
  Markus får en varning i `/admin` och ett mejl.
- Nya hem blir utkast. Ett foto syns först när Markus har valt rum.
- Det Markus själv har ändrat skrivs inte över. "Följ Mäklarringen igen" lämnar tillbaka ett fält.
- Ett hem raderas aldrig. Saknas det hos Mäklarringen får Markus en fråga.
- En visning som försvinner hos Mäklarringen döljs. Har någon bokat den syns den i `/admin`, och
  bokningarna gäller igen om visningen kommer tillbaka.
- Startar servern om mitt i en hämtning räknas den som misslyckad efter tio minuter. Bilder som hann
  laddas upp ligger då kvar i lagringen utan att synas någonstans.
- Den första hämtningen rör inte de texter och bilder som redan finns på sidan.

Sidorna läses av `lib/maklarringen.ts`. Bygger Mäklarringen om sin sida stoppas hämtningen med ett
tydligt besked, och den filen behöver ändras. Bara det sidan behöver läses ut. Spara inte Mäklarringens
sidor som testfiler, utan skriv egna exempel.

## Testversionen på GitHub Pages

`npm run testversion` bygger en kopia av besökarens sida till mappen `testversion/`, och `npm run test:testversion`
provar den. Kopian klarar sig utan server, så där går det inte att logga in eller skicka formulär, och `/admin`
finns inte med. Varje sida är märkt "Testversion" och ber sökmotorerna att inte ta med den. Hemmen kommer från
`data/hem.json`, aldrig från den lokala databasen. Databasen måste vara igång när kopian byggs.

Sidan hamnar på `https://adamkajlindberg-22.github.io/Markus-TP/`. Ska den ligga någon annanstans anges adressen
sist: `npm run testversion -- https://exempel.se/mapp`.

## Startuppgifterna

Den nya databasen fylls från `data/hem.json` och `data/hus.json` med `npm run db:importera`. Den kan
köras hur många gånger som helst utan dubbletter, och går något fel ändras ingenting. Hem som har
hämtats senare än filen och fält som Markus har ändrat lämnas orörda.

Hitta aldrig på en uppgift. Saknas den, lämna fältet som `null`, så utelämnas den eller visas som
"Ej angivet".

## Testerna

```bash
npm run typkontroll
npm run test:regler    # kalkyl, smak, matchning, filter, sammanslagning, formulär
npm run test:db        # behörighet, konton, anmälningar och import, i tillfälliga databaser
npm run build          # sidtesterna körs mot den byggda sidan
npm run test:sida      # alla flöden i 360, 390 och 1440 px, mäklarens vy och tillgänglighet
```

Sidtesterna behöver databasen och `npm run konto:lokal`. De skapar testkonton och testanmälningar i
den lokala databasen.

Sidtesterna behöver en webbläsare. Hämta den med `npx playwright install chromium`, eller peka ut en
som redan finns med `CHROMIUM_PATH=/sökväg/till/chromium`.

## Så hänger det ihop

| Mapp | Innehåll |
| --- | --- |
| `app/` | Sidorna, stilmallen och typsnitten |
| `components/` | Delarna som sidorna byggs av |
| `app/admin/` | Mäklarens vy |
| `app/api/` | Inloggning, konto, anmälningar, svep tillsammans och mäklarens ändringar |
| `lib/` | Reglerna: kalkyl, smak, matchning, filter, konto, anmälningar |
| `data/` | Hemmen och husen som läses in i databasen |
| `supabase/migrations/` | Databasens tabeller och behörighet |
| `supabase/mallar/` | Inloggningsmejlet |
| `scripts/` | Lokal databas och inloggning, tabeller och import |
| `tests/` | Alla tester |

- **Behörighet.** Radbaserad behörighet är på för alla tabeller. Hemmen läses med den öppna rollen
  `anon`, så bara publicerade hem syns. Kontots uppgifter läses och ändras i databasen som den
  inloggade användaren, så en miss i koden kan inte visa någon annans uppgifter.
- **Inloggning.** Mejlet har en länk och en kod. Länken öppnar en sida med en knapp, eftersom
  mejlprogram kan öppna länkar i förväg och annars skulle förbruka dem. Adressen står efter # i länken
  och visas på sidan. Servern nekar länken om adressen inte stämmer, så att ingen luras in på någon
  annans konto. Nycklarna ligger i kakor som sidans skript inte kommer åt.
- **Det besökaren sparar** ligger alltid i webbläsaren, så sidan fungerar utan konto och uppkoppling.
  För den som är inloggad läggs varje ändring också i en kö som skickas till kontot
  (`components/minnet.ts`). Vid första inloggningen slås båda sidor ihop (`slaIhop` i `lib/konto.ts`).
  En flik i taget pratar med kontot. Ändras samma anteckning på två enheter gäller den som skickas sist.
- **Anmälningar** sparas i `leads` innan de mejlas till `ANMALAN_TILL`. Går mejlet inte iväg får
  besökaren veta det. Servern försöker igen när den startar och sedan var femte minut
  (`lib/bevaka.ts`), och `npm run anmalningar:skicka` gör det för hand.
- **Skräppost.** Ett dolt fält stoppar robotar. Dessutom finns gränser per timme: tio anmälningar per
  avsändare, fem inloggningsmejl per adress och tio försök per kod.
- **Rollen agent** delas bara ut med `npm run maklare` och går inte att ändra från sidan. Mäklarens vy
  skyddas två gånger: i koden (`lib/vakt.ts`) och av databasens och bildlagringens egna regler.
- **Bilder** som Markus väljer förminskas i telefonen och ritas om på servern (`lib/forminska.ts`), så
  att uppgifter om plats och tid aldrig följer med. De ligger i Supabases bildlagring och visas via
  `/bilder/egna/`.
- **Kartan** ritas som en inbäddad bild vars färger styrs av stilmallen. Tiden på dygnet räknas ut i
  `lib/dygn.ts` från solens läge över Täby. Solbanan är en förenkling och tar inte hänsyn till skuggor.
- **Gamla länkar** som `/#hem-boulevarden-51` leder till `/hem/boulevarden-51`.

## Inför lansering

- Sidan ber sökmotorer att inte ta med den tills `TILLAT_INDEXERING=ja` är satt. Sätt också `SAJT_URL`
  till den riktiga adressen. Båda kräver ett nytt bygge.
- **Supabase.** Skapa projektet i EU, kör `npx supabase db push` och `npx supabase config push` och
  sätt `site_url` i `supabase/config.toml` till den riktiga adressen. Egen mejltjänst måste vara
  inställd för att inloggningsmejlen ska nå andra än projektets medlemmar. Slå på vidarebefordran av
  besökarens nätadress, annars räknas alla besökare som en i Supabases egna gränser. Prova sedan
  särskilt att radera ett konto, eftersom det tar bort en rad i Supabases egen tabell `auth.users`.
- **Nätadresser.** Gränserna för antal försök läser `x-forwarded-for`. Driftmiljön måste skriva över
  det värdet, annars kan avsändaren hitta på det.
- **Hämtningen.** Mäklarringen behöver godkänna att hemmen hämtas till en egen sida. Servern måste nå
  `www.maklarringen.se` och `api.maklarringen.se`. Sätt sedan `HAMTA_HEM=ja`. Stänger driftmiljön av
  servern när ingen besöker sidan måste den köra `npm run hem:hamta` regelbundet i stället. Då syns
  ändringarna inom fem minuter.
- **Anmälningar.** Sätt `ANMALAN_TILL` till Markus adress först när Markus har sagt ja. Stänger
  driftmiljön av servern när ingen besöker sidan måste den köra `npm run anmalningar:skicka`
  regelbundet, annars kan en försenad anmälan bli liggande.
- **Mejl om nya hem.** Sätt `SKICKA_BEVAKNINGAR=ja` först när Mäklarringen har godkänt utskicken. Tills
  dess står det på Mitt konto att utskicken inte är i gång.
  Stänger driftmiljön av servern när ingen besöker sidan måste den köra `npm run bevakningar:skicka`
  regelbundet.
- **Integritet.** Texten vid formuläret, integritetstexten och hur länge anmälningar sparas ska
  godkännas av Mäklarringen innan formulären tar emot riktiga uppgifter. Inget raderas automatiskt än.
- Reglerna för amortering och ränteavdrag i `lib/kalkyl.ts` ska stämmas av med Finansinspektionen och
  Skatteverket.
- Startbilden och bilden till "Högst upp i Täby Park" är AI-bearbetade efter ett foto av
  Wafflelover2025 på Wikimedia Commons, CC BY-SA 4.0. Källan måste stå kvar så länge bilderna används.
  Byt dem mot riktiga foton före lansering.
- Hem som inte annonseras läggs in av Markus, ett i taget, när säljaren har sagt ja.
