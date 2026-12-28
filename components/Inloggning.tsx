'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { TESTVERSION } from '@/lib/testversion.ts'
import { ensam } from './ensam'
import { useKonto, valkommen } from './minnet'
import { useSajt } from './Sajt'

/** Null när det gick bra, annars ett besked att visa. */
async function begar(data: object): Promise<string | null> {
  try {
    const svar = await fetch('/api/inloggning', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    return svar.ok ? null : ((await svar.json()) as { fel: string }).fel
  } catch {
    return 'Det gick inte att nå sidan. Kontrollera uppkopplingen och försök igen.'
  }
}

/** Loggar in, flyttar det sparade till kontot och går vidare till Mitt konto. */
function useLoggaIn() {
  const router = useRouter()
  const { visa } = useSajt()
  return async (data: object) => {
    const fel = await ensam(() => begar(data))
    if (fel) return fel
    const { ok, behollKontots } = await valkommen()
    if (!ok) return 'Du är inloggad, men det du har sparat kunde inte hämtas. Ladda om sidan för att försöka igen.'
    visa(behollKontots ? 'Du är inloggad. Önskemålen på kontot gäller.' : 'Du är inloggad')
    router.replace('/konto')
    return null
  }
}

/** Kör en sak i taget och håller reda på beskedet om den misslyckas. Efter en inloggning är sidan på väg bort. */
function useForsok() {
  const [pagar, setPagar] = useState(false)
  const [fel, setFel] = useState<string | null>(null)
  const forsok = async (gor: () => Promise<string | null>, lamnar = false) => {
    if (pagar) return false
    setPagar(true)
    setFel(null)
    const svar = await gor()
    setFel(svar)
    if (svar !== null || !lamnar) setPagar(false)
    return svar === null
  }
  return { pagar, fel, forsok }
}

const Fel = ({ children }: { children: ReactNode }) => (
  <div className="strul" role="alert">
    {children}
  </div>
)

export function LoggaIn() {
  const konto = useKonto()
  const loggaIn = useLoggaIn()
  const { visa } = useSajt()
  const { pagar, fel, forsok } = useForsok()
  const [epost, setEpost] = useState('')
  const [kod, setKod] = useState('')
  const [skickat, setSkickat] = useState(false)
  const rubrik = useRef<HTMLHeadingElement>(null)
  const adressfalt = useRef<HTMLInputElement>(null)
  const kodfalt = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (skickat) rubrik.current?.focus()
  }, [skickat])
  useEffect(() => {
    if (fel) (adressfalt.current ?? kodfalt.current)?.focus()
  }, [fel])

  if (konto && !konto.utgangen && !pagar) {
    return (
      <div className="pg smal">
        <h1>Logga in</h1>
        <p>Du är redan inloggad{konto.epost && ` som ${konto.epost}`}.</p>
        <Link className="btn" href="/konto">
          Gå till Mitt konto
        </Link>
      </div>
    )
  }

  if (TESTVERSION) {
    return (
      <div className="pg smal">
        <h1>Logga in</h1>
        <p>
          Det går inte att logga in i testversionen. Det du sparar ligger kvar i den här webbläsaren, så du kan prova
          resten av sidan ändå.
        </p>
        <Link className="btn" href="/konto">
          Gå till Mitt konto
        </Link>
      </div>
    )
  }

  async function bestall(e: FormEvent) {
    e.preventDefault()
    if (await forsok(() => begar({ epost }))) setSkickat(true)
  }

  if (!skickat) {
    return (
      <div className="pg smal">
        <h1>Logga in</h1>
        <p>
          Skriv din mejladress så får du ett mejl med en länk och en kod. Du behöver inget lösenord.{' '}
          {konto?.epost ? (
            <>
              För att få med dina senaste ändringar behöver du logga in som <b>{konto.epost}</b>.
            </>
          ) : (
            'Första gången skapas ett konto, och det du redan har sparat här följer med.'
          )}
        </p>
        <form noValidate onSubmit={bestall}>
          <label className="fld">
            <span>Mejladress</span>
            <input
              ref={adressfalt}
              type="email"
              name="epost"
              autoComplete="email"
              maxLength={254}
              value={epost}
              onChange={(e) => setEpost(e.target.value)}
              aria-invalid={fel ? true : undefined}
              aria-describedby={fel ? 'inloggningsfel' : undefined}
            />
          </label>
          {fel && (
            <Fel>
              <p id="inloggningsfel">{fel}</p>
            </Fel>
          )}
          <button className="btn" aria-disabled={pagar || undefined}>
            {pagar ? 'Skickar' : 'Skicka inloggningsmejl'}
          </button>
        </form>
        <Link className="link" href="/integritet">
          Så hanteras dina uppgifter
        </Link>
      </div>
    )
  }

  return (
    <div className="pg smal">
      <h1 ref={rubrik} tabIndex={-1}>
        Titta i din mejl
      </h1>
      <p>
        Vi har skickat ett mejl till <b>{epost.trim()}</b>. Öppna länken i mejlet, eller skriv koden här. Den gäller i en
        timme.
      </p>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void forsok(() => loggaIn({ epost, kod: kod || '0' }), true)
        }}
      >
        <label className="fld">
          <span>Kod</span>
          <input
            ref={kodfalt}
            className="kod"
            type="text"
            name="kod"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={10}
            value={kod}
            onChange={(e) => setKod(e.target.value)}
            aria-invalid={fel ? true : undefined}
            aria-describedby={fel ? 'inloggningsfel' : undefined}
          />
        </label>
        {fel && (
          <Fel>
            <p id="inloggningsfel">{fel}</p>
          </Fel>
        )}
        <button className="btn" aria-disabled={pagar || undefined}>
          {pagar ? 'Loggar in' : 'Logga in'}
        </button>
      </form>
      <p className="note">Kommer inget mejl? Titta i skräpposten, eller börja om.</p>
      <div className="row">
        <button
          type="button"
          className="link"
          onClick={async () => {
            if (await forsok(() => begar({ epost }))) visa('Ett nytt mejl är på väg')
          }}
        >
          Skicka ett nytt mejl
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            setSkickat(false)
            setKod('')
          }}
        >
          Byt mejladress
        </button>
      </div>
    </div>
  )
}

/** Adressen står efter # i länken, så att den aldrig skickas till servern när sidan öppnas. */
function adressILanken() {
  try {
    return decodeURIComponent(location.hash.slice(1))
  } catch {
    return ''
  }
}
const lyssnaPaAdress = (l: () => void) => {
  addEventListener('hashchange', l)
  return () => removeEventListener('hashchange', l)
}

/** Hit leder länken i mejlet. Den förbrukas först vid trycket, eftersom mejlprogram kan öppna länkar i förväg. */
export function Bekrafta({ lank }: { lank: string }) {
  const epost = useSyncExternalStore(lyssnaPaAdress, adressILanken, () => null)
  const konto = useKonto()
  const loggaIn = useLoggaIn()
  const { pagar, fel, forsok } = useForsok()
  return (
    <div className="pg smal">
      <h1>Logga in</h1>
      {epost && (
        <p>
          Tryck på knappen för att logga in som <b>{epost}</b>.{' '}
          {konto?.epost && konto.epost !== epost.toLowerCase()
            ? `Det du ser sparat här hör till ${konto.epost} och följer inte med.`
            : 'Det du har sparat här följer med till det kontot.'}
        </p>
      )}
      {(fel || epost === '') && (
        <Fel>
          <p>{fel ?? 'Länken är inte hel. Öppna den från mejlet igen, eller skicka ett nytt.'}</p>
          <p>
            <Link href="/logga-in">Skicka ett nytt mejl</Link>
          </p>
        </Fel>
      )}
      {epost !== '' && (
        <button
          type="button"
          className="btn"
          aria-disabled={pagar || !epost || undefined}
          onClick={() => epost && void forsok(() => loggaIn({ epost, lank }), true)}
        >
          {pagar ? 'Loggar in' : 'Logga in'}
        </button>
      )}
    </div>
  )
}
