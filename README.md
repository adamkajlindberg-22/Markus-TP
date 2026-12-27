# Markus Lindhé, mäklare i Täby

Webbplats för fastighetsmäklare Markus Lindhé på Mäklarringen Täby. Den bygger vidare på en
statisk prototyp, som är facit för utseende, texter och beteende.

Klart hittills är **etapp 1** (samma sida på riktig grund) och **etapp 2** (konton, sparat på alla
enheter och formulär som går till Markus). Allt körs än så länge på den egna datorn. Inget riktigt
Supabase-projekt och ingen riktig mejltjänst är kopplad.

## Kom igång

Du behöver Node 22.18 eller senare och Postgres 15 eller senare.

```bash
npm install
cp .env.example .env
npm run db:lokal       # startar en egen databas i .lokal-db/
npm run konto:lokal    # startar inloggningen och en testinkorg i .lokal-konto/
npm run db:migrera     # skapar tabellerna
npm run db:importera   # läser in hemmen och husen på kartan
npm run dev            # öppna http://localhost:3000
```

Alla mejl hamnar i testinkorgen på http://127.0.0.1:54324. Inget lämnar datorn.

Stoppa med `npm run konto:stopp` och `npm run db:stopp`.

`konto:lokal` hämtar Supabases inloggningstjänst och är gjort för Linux. På Mac och Windows kan
`npx supabase start` ersätta både `db:lokal` och `konto:lokal`. Det kräver Docker och är inte provat
än. Byt då värdena i `.env` mot dem som kommandot skriver ut.

## Ändra ett hem

Hemmen ligger i `data/hem.json` och husen på kartan i `data/hus.json`. Ändra filen och kör
`npm run db:importera` igen. Importen kan köras hur många gånger som helst utan dubbletter, och går
något fel ändras ingenting. Sidan visar nya uppgifter inom ungefär fem minuter.

Hitta aldrig på en uppgift. Saknas den, lämna fältet som `null`, så utelämnas den eller visas som
"Ej angivet".

## Testerna

```bash
npm run typkontroll
npm run test:regler    # kalkyl, smak, matchning, filter, sammanslagning, formulär
npm run test:db        # behörighet, konton, anmälningar och import, i tillfälliga databaser
npm run build          # sidtesterna körs mot den byggda sidan
npm run test:sida      # alla flöden i 360, 390 och 1440 px, och tillgänglighet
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
| `app/api/` | Inloggning, konto och anmälningar |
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
- **Rollen agent**, som får läsa anmälningar, sätts för hand i databasen och går inte att ändra från
  sidan: `update profiles set roll = 'agent' where id = ...`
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
- **Anmälningar.** Sätt `ANMALAN_TILL` till Markus adress först när Markus har sagt ja. Stänger
  driftmiljön av servern när ingen besöker sidan måste den köra `npm run anmalningar:skicka`
  regelbundet, annars kan en försenad anmälan bli liggande.
- **Integritet.** Texten vid formuläret, integritetstexten och hur länge anmälningar sparas ska
  godkännas av Mäklarringen innan formulären tar emot riktiga uppgifter. Inget raderas automatiskt än.
- Reglerna för amortering och ränteavdrag i `lib/kalkyl.ts` ska stämmas av med Finansinspektionen och
  Skatteverket.
- Startbilden och bilden till "Högst upp i Täby Park" är AI-bearbetade efter ett foto av
  Wafflelover2025 på Wikimedia Commons, CC BY-SA 4.0. Källan måste stå kvar så länge bilderna används.
  Byt dem mot riktiga foton före lansering.
- Markus behöver bekräfta att han har 22 hem som inte annonseras, annars ska texten bort.
