'use client'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { blanda } from '@/lib/blanda.ts'
import { namn } from '@/lib/format.ts'
import type { Rumsvar } from '@/lib/sveprum-sql.ts'
import { tidskort } from '@/lib/tid.ts'
import type { HemKort } from '@/lib/typer.ts'
import { useKlar } from './lagring'
import { MejlKnapp } from './Knappar'
import { Mini } from './Kort'
import { fragaRummet, glomRummet, laggIKon, skickaVantande, vantande, type Svep } from './rumsko'
import { Rumsknapp } from './Rumsknapp'
import { SakerKnapp } from './SakerKnapp'
import { useSajt } from './Sajt'
import { Svephog } from './Svephog'

/** Så ofta sidan frågar efter nya träffar, i millisekunder. Glesare när inget har hänt på fem minuter. */
const OFTA = 3000
const SALLAN = 20_000
const FEM_MINUTER = 5 * 60_000

/** Rummet på servern. Egna svep syns direkt och läggs i kön i `rumsko.ts` tills de har kommit fram. */
function useRum(kod: string, borjan: Rumsvar) {
  const { valj, visa } = useSajt()
  const [svar, setSvar] = useState(borjan)
  const [ko, setKo] = useState<Svep[]>([])
  /** Hemmen jag har svept på sedan sidan öppnades, för att kunna ångra. */
  const [svepNyss, setSvepNyss] = useState<string[]>([])
  const [avbrott, setAvbrott] = useState(false)
  const pagar = useRef(false)
  const senast = useRef(0)
  const kanda = useRef(borjan.lage === 'med' ? borjan.rum.gemensamma : [])

  const ta = useCallback(
    (nytt: Rumsvar) => {
      if (nytt.lage !== 'med') {
        // Den som har lämnat, kanske i en annan flik, börjar om från början nästa gång.
        glomRummet(kod)
        setSvepNyss([])
      }
      setSvar(nytt)
      setKo(vantande(kod))
      const gemensamma = nytt.lage === 'med' ? nytt.rum.gemensamma : []
      const nya = gemensamma.filter((s) => !kanda.current.includes(s))
      kanda.current = gemensamma
      if (!nya.length) return
      senast.current = Date.now()
      visa(`Ni gillar båda ${valj(nya).map(namn).join(' och ')}`)
    },
    [kod, valj, visa],
  )

  const synka = useCallback(async () => {
    if (pagar.current) return
    pagar.current = true
    try {
      do {
        let fickSvar = false
        await skickaVantande(kod, (s) => {
          fickSvar = true
          ta(s)
        })
        if (!fickSvar) ta(await fragaRummet(kod))
      } while (vantande(kod).length)
      setAvbrott(false)
    } catch {
      setKo(vantande(kod))
      setAvbrott(true)
    } finally {
      pagar.current = false
    }
  }, [kod, ta])

  // Sidan kan ha hämtats ur webbläsarens minne, eller ha ändrats i en annan flik. Därför kontrolleras läget
  // alltid när den öppnas och när man kommer tillbaka till den. Den som är med frågar dessutom hela tiden.
  const inne = svar.lage === 'med'
  useEffect(() => {
    let klocka: ReturnType<typeof setTimeout>
    senast.current = Date.now()
    const varv = () => {
      clearTimeout(klocka)
      if (document.visibilityState === 'visible') void synka()
      if (inne) klocka = setTimeout(varv, Date.now() - senast.current < FEM_MINUTER ? OFTA : SALLAN)
    }
    const tillbaka = () => document.visibilityState === 'visible' && varv()
    varv()
    document.addEventListener('visibilitychange', tillbaka)
    addEventListener('focus', tillbaka)
    addEventListener('online', tillbaka)
    return () => {
      clearTimeout(klocka)
      document.removeEventListener('visibilitychange', tillbaka)
      removeEventListener('focus', tillbaka)
      removeEventListener('online', tillbaka)
    }
  }, [inne, synka])

  const svep = (hem: string, d: Svep['d']) => {
    senast.current = Date.now()
    laggIKon(kod, hem, d)
    setKo(vantande(kod))
    if (d) setSvepNyss((s) => [...s, hem])
    void synka()
  }
  // Det som väntar i kön gäller före serverns svar.
  const svepta = new Set(svar.lage === 'med' ? Object.keys(svar.rum.mina) : [])
  for (const { hem, d } of ko) d ? svepta.add(hem) : svepta.delete(hem)
  const sista = svepNyss.findLast((hem) => svepta.has(hem))
  return {
    svar,
    svepta,
    svep,
    angra: sista ? () => svep(sista, null) : null,
    besked: avbrott && (ko.length ? 'Svepen skickas när uppkopplingen är tillbaka' : 'Listan uppdateras när uppkopplingen är tillbaka'),
    gaMed: async () => {
      try {
        ta(await fragaRummet(kod, { gor: 'med' }))
        return true
      } catch {
        visa('Det gick inte att gå med. Kontrollera uppkopplingen och försök igen.')
        return false
      }
    },
    lamna: async () => {
      try {
        await fragaRummet(kod, { gor: 'lamna' })
        glomRummet(kod)
        return true
      } catch {
        visa('Det gick inte att lämna rummet. Försök igen om en stund.')
        return false
      }
    },
  }
}

export function Sveprum({ kod, borjan }: { kod: string; borjan: Rumsvar }) {
  const { hem, valj } = useSajt()
  const router = useRouter()
  const klar = useKlar()
  const { svar, svepta, svep, angra, besked, gaMed, lamna } = useRum(kod, borjan)
  const rubrik = useRef<HTMLHeadingElement>(null)
  const nyssMed = useRef(false)
  const inne = svar.lage === 'med'

  // Knappen som trycktes försvinner, så den som använder tangentbord eller skärmläsare flyttas till rubriken.
  useEffect(() => {
    if (inne && nyssMed.current) rubrik.current?.focus()
    nyssMed.current = false
  }, [inne])

  if (svar.lage === 'borta') {
    return (
      <Besked rubrik="Rummet finns inte längre" text="Ett rum försvinner efter 30 dagar, eller när alla har lämnat det. Kontrollera länken, eller börja om i ett nytt.">
        <Rumsknapp>Skapa ett nytt rum</Rumsknapp>
      </Besked>
    )
  }
  if (svar.lage === 'full') {
    return (
      <Besked rubrik="Rummet är fullt" text="Ett rum är för två personer, och båda platserna är tagna. Var du med här från en annan enhet eller webbläsare, öppna länken där.">
        <Rumsknapp>Skapa ett eget rum</Rumsknapp>
      </Besked>
    )
  }
  if (svar.lage === 'ledig') {
    return (
      <Besked
        rubrik="Svep tillsammans"
        text="Någon vill hitta hem tillsammans med dig. Ni sveper var för sig, och hemmen ni båda gillar samlas i en lista. Ingen ser vad den andra säger nej till. Du behöver inget konto."
      >
        <button
          type="button"
          className="btn"
          onClick={async () => {
            nyssMed.current = true
            if (!(await gaMed())) nyssMed.current = false
          }}
        >
          Gå med och svep
        </button>
      </Besked>
    )
  }

  const { antal, giltigTill, gemensamma, ordning } = svar.rum
  const traffar = valj(gemensamma)
  const kvar = blanda(hem, ordning).filter((h) => !svepta.has(h.slug))
  const rummet = (
    <div className="rum">
      <p>
        <b>{antal === 2 ? 'Ni är två i rummet' : 'Väntar på att någon ska gå med'}</b>
      </p>
      {antal === 1 && <Lank />}
      <p role="status">{besked}</p>
    </div>
  )
  const villkor = (
    <div className="villkor">
      <p className="note">Ingen ser vad den andra säger nej till. Rummet försvinner {tidskort(giltigTill)}.</p>
      <SakerKnapp
        text="Lämna rummet"
        fraga="Tryck igen för att lämna"
        gor={async () => {
          if (await lamna()) router.push('/svep')
        }}
      />
    </div>
  )

  if (!kvar.length) {
    return (
      <div className="sv">
        <div className="done">
          <h1 ref={rubrik} tabIndex={-1}>
            Du har sett alla hem
          </h1>
          {rummet}
          <Traffar hem={traffar} tomt="Inga ännu. Listan fylls på när den andra sveper vidare." />
          {angra && (
            <button type="button" className="link" onClick={angra}>
              Ångra senaste svepet
            </button>
          )}
          {villkor}
        </div>
      </div>
    )
  }
  return (
    <div className="sv tva">
      <div className="in">
        <h1 ref={rubrik} tabIndex={-1}>
          Gillar du det här hemmet?
        </h1>
        <p className="keys">Dra kortet, använd knapparna eller tryck på piltangenterna.</p>
        {rummet}
        <p className="antal">
          Du har svept {hem.length - kvar.length} av {hem.length} hem
          {traffar.length > 0 && (
            <>
              . <a href="#gemensamma">Ni gillar båda {traffar.length} hem</a>
            </>
          )}
        </p>
      </div>
      <div style={{ visibility: klar ? undefined : 'hidden' }}>
        <Svephog
          andel={1 - kvar.length / hem.length}
          kvar={kvar}
          angra={angra}
          svep={(slug, d) => {
            svep(slug, d)
            // Efter det sista hemmet försvinner knapparna.
            if (kvar.length === 1) requestAnimationFrame(() => rubrik.current?.focus())
          }}
        />
      </div>
      <div className="bredvid">
        <Traffar hem={traffar} tomt="Inga ännu. När ni båda gillar samma hem dyker det upp här." />
        {villkor}
      </div>
    </div>
  )
}

function Besked({ rubrik, text, children }: { rubrik: string; text: string; children: React.ReactNode }) {
  return (
    <div className="sv">
      <div className="done">
        <h1>{rubrik}</h1>
        <p style={{ margin: '14px 0 26px', maxWidth: '36em' }}>{text}</p>
        {children}
      </div>
    </div>
  )
}

function Traffar({ hem, tomt }: { hem: HemKort[]; tomt: string }) {
  return (
    <section className="taste" id="gemensamma" aria-labelledby="gemensamma-rubrik">
      <h2 id="gemensamma-rubrik">Ni gillar båda</h2>
      {hem.length ? (
        <>
          <ul>
            {hem.map((h) => (
              <li key={h.slug}>
                <Mini hem={h} />
              </li>
            ))}
          </ul>
          <MejlKnapp sort="tillsammans" gemensamma={hem}>
            Boka visning tillsammans
          </MejlKnapp>
        </>
      ) : (
        <p>{tomt}</p>
      )}
    </section>
  )
}

/** Länken till rummet, med telefonens egen delning när den finns. */
function Lank() {
  const { visa } = useSajt()
  const klar = useKlar()
  const falt = useRef<HTMLInputElement>(null)
  const adress = klar ? location.origin + location.pathname : ''
  const kanDela = klar && typeof navigator.share === 'function'

  async function skicka() {
    if (kanDela) {
      try {
        return await navigator.share({ title: 'Svep tillsammans', text: 'Ska vi se vilka hem vi båda gillar?', url: adress })
      } catch (fel) {
        // Avbruten delning är inget fel.
        if (fel instanceof DOMException && fel.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(adress)
      visa('Länken är kopierad')
    } catch {
      falt.current?.select()
      visa('Kopiera länken som är markerad')
    }
  }
  return (
    <div className="lank">
      <input ref={falt} readOnly value={adress} aria-label="Länk till rummet" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn" onClick={skicka}>
        {kanDela ? 'Skicka länken' : 'Kopiera länken'}
      </button>
    </div>
  )
}
