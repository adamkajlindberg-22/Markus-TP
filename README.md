# Markus Lindhé, mäklare i Täby

Webbplats för fastighetsmäklare Markus Lindhé på Mäklarringen Täby. Den bygger vidare på en
statisk prototyp, som är facit för utseende, texter och beteende.

Det här är **etapp 1**: samma sida på riktig grund. Inloggning, formulär som skickas från sidan och
Markus egen inkorg kommer i senare etapper.

## Kom igång

Du behöver Node 22.18 eller senare och Postgres 15 eller senare.

```bash
npm install
cp .env.example .env
npm run db:lokal       # startar en egen databas i .lokal-db/
npm run db:migrera     # skapar tabellerna
npm run db:importera   # läser in hemmen och husen på kartan
npm run dev            # öppna http://localhost:3000
```

Stoppa databasen med `npm run db:stopp`.

## Ändra ett hem

Hemmen ligger i `data/hem.json` och husen på kartan i `data/hus.json`. Ändra filen och kör
`npm run db:importera` igen. Importen kan köras hur många gånger som helst utan dubbletter, och går
något fel ändras ingenting. Sidan visar nya uppgifter inom ungefär fem minuter.

Hitta aldrig på en uppgift. Saknas den, lämna fältet som `null`, så utelämnas den eller visas som
"Ej angivet".

## Testerna

```bash
npm run typkontroll
npm run test:regler    # kalkyl, smak, matchning, filter
npm run test:db        # behörighet och import, i en tillfällig databas
npm run build          # sidtesterna körs mot den byggda sidan
npm run test:sida      # alla flöden i 360, 390 och 1440 px, och tillgänglighet
```

Sidtesterna behöver en webbläsare. Hämta den med `npx playwright install chromium`, eller peka ut en
som redan finns med `CHROMIUM_PATH=/sökväg/till/chromium`.

## Så hänger det ihop

| Mapp | Innehåll |
| --- | --- |
| `app/` | Sidorna, stilmallen och typsnitten |
| `components/` | Delarna som sidorna byggs av |
| `lib/` | Reglerna: kalkyl, smak, matchning, filter, mejltexter |
| `data/` | Hemmen och husen som läses in i databasen |
| `supabase/migrations/` | Databasens tabeller och behörighet |
| `scripts/` | Lokal databas, tabeller och import |
| `tests/` | Alla tester |

- **Behörighet.** Radbaserad behörighet är på för alla tabeller. Sidan läser med den öppna rollen
  `anon`, så bara publicerade hem syns och inget går att ändra.
- **Det besökaren sparar** ligger bara i den egna webbläsaren. I etapp 2 flyttas det till ett konto.
- **Gamla länkar** som `/#hem-boulevarden-51` leder till `/hem/boulevarden-51`.

## Inför lansering

- Sidan ber sökmotorer att inte ta med den tills `TILLAT_INDEXERING=ja` är satt. Sätt också `SAJT_URL`
  till den riktiga adressen. Båda kräver ett nytt bygge.
- Kopplingen är hittills bara körd mot en lokal Postgres. Supabase provas i etapp 2.
- Reglerna för amortering och ränteavdrag i `lib/kalkyl.ts` ska stämmas av med Finansinspektionen och
  Skatteverket.
- Startbilden och bilden till "Högst upp i Täby Park" är AI-bearbetade efter ett foto av
  Wafflelover2025 på Wikimedia Commons, CC BY-SA 4.0. Källan måste stå kvar så länge bilderna används.
  Byt dem mot riktiga foton före lansering.
- Markus behöver bekräfta att han har 22 hem som inte annonseras, annars ska texten bort.
