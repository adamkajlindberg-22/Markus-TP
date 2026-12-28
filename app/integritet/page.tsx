import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { DAGAR, MANADER } from '@/lib/gallring.ts'
import { INTEGRITETSPOLICY, MEJL, TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'
import { TESTVERSION } from '@/lib/testversion.ts'

export const metadata: Metadata = {
  title: 'Så hanteras dina uppgifter',
  description: 'Vilka uppgifter sidan sparar, varför och hur länge, och hur du får dem raderade.',
  alternates: { canonical: '/integritet' },
}

function Del({ id, rubrik, vad, varfor, tid }: { id: string; rubrik: string; vad: ReactNode; varfor: ReactNode; tid: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{rubrik}</h2>
      <dl className="fact">
        <div>
          <dt>Vad</dt>
          <dd>{vad}</dd>
        </div>
        <div>
          <dt>Varför</dt>
          <dd>{varfor}</dd>
        </div>
        <div>
          <dt>Hur länge</dt>
          <dd>{tid}</dd>
        </div>
      </dl>
    </section>
  )
}

/** Tiderna kommer från lib/gallring.ts, som också styr den automatiska raderingen. Ändra dem bara där. */
export default function Integritet() {
  return (
    <div className="pg integritet">
      <h1>Så hanteras dina uppgifter</h1>
      <p>Här står vad sidan sparar om dig, varför och hur länge. När tiden har gått raderas uppgifterna av sig själva.</p>
      {/* Ta bort rutan och fyll i det som är Ej angivet när Mäklarringen har godkänt texten. */}
      <div className="priv" role="note">
        <p>
          <b>Det här är ett utkast.</b> Mäklarringen har inte godkänt texten eller tiderna än.
          {TESTVERSION && ' Testversionen har ingen server, så där stannar allt i din webbläsare.'}
        </p>
      </div>

      <Del
        id="meddelanden"
        rubrik="Meddelanden till Markus"
        vad="Namn, mejladress, telefonnummer om du lämnar det, det du skriver och vilket hem eller vilken visning det gäller. Meddelandet mejlas också till Markus."
        varfor="För att Markus ska kunna svara dig. Du säger ja till det i formuläret och kan ändra dig när du vill."
        tid={`${MANADER.klarAnmalan} månader efter att Markus har markerat det som klart. Har det aldrig markerats raderas det ${MANADER.oppenAnmalan} månader efter att du skickade det. Mejlet som Markus har fått kan sidan inte radera. Hör av dig om du vill att det också tas bort.`}
      />
      <Del
        id="konto"
        rubrik="Konto och det du sparar"
        vad="Mejladressen du loggar in med, ditt namn om du fyller i det, dina sparade hem, anteckningar, svep, sökningar och önskemål, och vilken dag kontot senast användes."
        varfor="För att du ska hitta det du har sparat på alla dina enheter. Du behöver inget konto för att använda sidan."
        tid={`Tills du raderar kontot under Mitt konto, eller ${MANADER.konto} månader efter att kontot senast användes. Har du slagit på mejl om nya hem räknas kontot som använt. Loggar du aldrig in färdigt raderas adressen efter ${DAGAR.obekraftat} dagar.`}
      />
      <Del
        id="mejl"
        rubrik="Mejl om nya hem"
        vad="Vad du bevakar och vilka hem du redan har fått mejl om."
        varfor="För att du ska få de mejl du har bett om, och bara ett om varje hem."
        tid="Tills du stänger av mejlen, med länken i varje mejl eller under Mitt konto, eller raderar kontot."
      />
      <Del
        id="svep"
        rubrik="Svep tillsammans"
        vad="Rummets kod och vad ni har svept. Namn och mejladress sparas inte. Den andra ser bara de hem som båda gillar."
        varfor="För att ni ska kunna svepa på var sin telefon."
        tid={`${DAGAR.sveprum} dagar efter att rummet skapades.`}
      />
      <Del
        id="skrappost"
        rubrik="Skydd mot skräppost"
        vad="Kodade värden som räknas fram från din nätadress när du skickar ett formulär, loggar in eller råkar ut för ett fel på sidan, och från mejladressen du loggar in med. Inloggningstjänsten får också nätadressen."
        varfor="För att stoppa den som skickar många meddelanden eller prövar många koder."
        tid="Ett dygn hos sidan. Tiden hos inloggningstjänsten är Ej angivet än."
      />
      <Del
        id="besok"
        rubrik="Besök och fel"
        vad="Hur många gånger varje hem har öppnats per dag, och vad som gick fel om något på sidan slutar fungera. Vem du är sparas inte."
        varfor="För att Markus ska se vilka hem som väcker intresse, och för att fel ska kunna rättas."
        tid="Antalet besök sparas så länge hemmet finns på sidan. Tiden för felrapporter är Ej angivet än."
      />
      <Del
        id="kopior"
        rubrik="Säkerhetskopior"
        vad="En kopia av allt ovanför utom de kodade värdena i skyddet mot skräppost."
        varfor="För att inget ska gå förlorat om något går sönder."
        tid={`${DAGAR.kopia} dagar. Något du har raderat kan alltså finnas kvar i en kopia så länge.`}
      />
      <section aria-labelledby="webblasaren">
        <h2 id="webblasaren">I din webbläsare</h2>
        <p>
          Det du sparar utan konto ligger bara i din webbläsare, tillsammans med vilka hem du redan har sett på kartan.
          Är du inloggad finns där också en kopia av det som är sparat på kontot, med din mejladress. Du kan radera allt
          under Mitt konto. Sidan använder bara kakor som behövs för att den ska fungera: för
          inloggningen, och för att känna igen dig i Svep tillsammans i högst {DAGAR.sveprum + 1} dagar. Inga kakor
          används för statistik eller reklam.
        </p>
      </section>
      <section aria-labelledby="ansvar">
        <h2 id="ansvar">Vem som ansvarar</h2>
        <dl className="fact">
          <div>
            <dt>Personuppgiftsansvarig</dt>
            <dd>Ej angivet</dd>
          </div>
          <div>
            <dt>Företag som hjälper till att driva sidan</dt>
            <dd>Ej angivet</dd>
          </div>
        </dl>
        <p>
          Mäklarringen har också en{' '}
          <a href={INTEGRITETSPOLICY} target="_blank" rel="noopener">
            egen integritetspolicy
          </a>{' '}
          för sin verksamhet.
        </p>
      </section>
      <section aria-labelledby="rattigheter">
        <h2 id="rattigheter">Det här kan du be om</h2>
        <p>
          Du kan få veta vad som finns om dig, få det rättat eller raderat och ta tillbaka ett ja. Med ett konto laddar
          du ner och raderar det mesta själv. Annars mejlar du <a href={`mailto:${MEJL}`}>{MEJL}</a> eller ringer{' '}
          <a href={TELEFONLANK}>{TELEFON}</a>. Är du inte nöjd kan du klaga hos{' '}
          <a href="https://www.imy.se/privatperson/utfora-arenden/lamna-ett-klagomal/" target="_blank" rel="noopener">
            Integritetsskyddsmyndigheten
          </a>
          .
        </p>
      </section>
    </div>
  )
}
