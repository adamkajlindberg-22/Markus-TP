'use client'
import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { beskriv, filtrera, omraden, tillUrl } from '@/lib/filter.ts'
import { TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'
import { hemSomPassar, type Profil } from '@/lib/passar.ts'
import { EGENSKAPER } from '@/lib/smak.ts'
import { Bevakningar } from './Bevakningar'
import { Ikon } from './Ikon'
import { MejlKnapp } from './Knappar'
import { Mini } from './Kort'
import { andra, gattUt, loggaUt, raderaAllt, useKlar, useKonto, useMinne } from './minnet'
import { useSajt } from './Sajt'

const MILJONER = [2, 3, 4, 5, 7, 9]

export function Konto() {
  const { hem, valj, visa } = useSajt()
  const minne = useMinne()
  const konto = useKonto()
  const klar = useKlar()
  const profil = minne.prof
  const passar = profil ? hemSomPassar(hem, profil) : []
  const sparade = valj(minne.saved).length

  // Fälten fylls i på nytt när önskemålen har lästs, hämtats från kontot eller raderats, men inte när
  // besökaren själv sparar. Då skulle knappen tappa fokus.
  const nu = JSON.stringify(profil)
  const [ifyllt, setIfyllt] = useState({ profil: nu, omgang: 0 })
  if (ifyllt.profil !== nu) setIfyllt({ profil: nu, omgang: ifyllt.omgang + 1 })

  function spara(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const text = (k: string) => String(f.get(k) ?? '').trim()
    const prof: Profil = {
      name: text('name'),
      rmin: text('rmin'),
      max: text('max'),
      area: text('area'),
      when: text('when'),
      feats: f.getAll('feats').map(String),
    }
    setIfyllt((x) => ({ ...x, profil: JSON.stringify(prof) }))
    andra((m) => ({ ...m, prof }))
    visa('Dina önskemål är sparade')
  }

  return (
    <div className="pg">
      <h1>{profil?.name ? `Hej ${profil.name.split(' ')[0]}` : 'Mitt konto'}</h1>
      <p>
        {profil
          ? 'Ändra dina önskemål när du vill. Listan med hem uppdateras direkt.'
          : 'Berätta vad du söker, så samlar vi hemmen som passar.'}
      </p>
      {/* Tom tills det sparade har lästs, så att den som är inloggad inte ombeds logga in. */}
      <div className="priv">{klar && <Inloggad />}</div>
      <div className="acc">
        <div>
          <h2>Det här söker jag</h2>
          <Onskemal key={ifyllt.omgang} profil={profil} omraden={omraden(hem)} spara={spara} />
        </div>
        <div>
          {profil && (
            <>
              <h2>Hem som passar</h2>
              {passar.length ? (
                passar.map((x) => (
                  <div key={x.hem.slug}>
                    <Mini hem={x.hem} />
                    <p className="note" style={{ margin: '-4px 0 12px 106px' }}>
                      Stämmer: {x.stammer.join(', ')}
                      {x.saknar.length > 0 && `. Saknar: ${x.saknar.join(', ')}`}
                    </p>
                  </div>
                ))
              ) : (
                <p>
                  Inget hem passar tillräckligt bra just nu. Skicka önskemålen till Markus, eller slå på mejl om nya hem här nedanför.
                </p>
              )}
            </>
          )}
          <h2 style={{ marginTop: profil ? 44 : 0 }}>Sparade sökningar</h2>
          {minne.searches.length ? (
            minne.searches.map((s) => (
              <div className="ss" key={beskriv(s)}>
                <Link className="link" href={`/hem?${tillUrl(s)}`}>
                  {beskriv(s)}
                </Link>
                <span>
                  {filtrera(hem, s).length} hem{' '}
                  <button
                    type="button"
                    className="rnd"
                    style={{ boxShadow: 'none', display: 'inline-grid', verticalAlign: 'middle' }}
                    aria-label={`Ta bort sökningen ${beskriv(s)}`}
                    onClick={() => andra((m) => ({ ...m, searches: m.searches.filter((x) => beskriv(x) !== beskriv(s)) }))}
                  >
                    <Ikon namn="x" />
                  </button>
                </span>
              </div>
            ))
          ) : (
            <p>Filtrera bland hemmen och välj Spara sökningen, så hittar du tillbaka hit.</p>
          )}
          {klar && <Bevakningar />}
          <h2 style={{ marginTop: 44 }}>Sparade hem</h2>
          <p>
            {sparade ? (
              <>
                Du har sparat {sparade} hem. <Link href="/sparat">Öppna listan</Link>
              </>
            ) : (
              'Inga ännu.'
            )}
          </p>
        </div>
        {(konto || profil || sparade > 0) && <Uppgifter inloggad={Boolean(konto && !konto.utgangen)} />}
        <p>
          <Link className="link" href="/integritet">
            Så hanteras dina uppgifter
          </Link>
        </p>
      </div>
    </div>
  )
}

type OnskemalProps = { profil: Profil | null; omraden: string[]; spara: (e: FormEvent<HTMLFormElement>) => void }

function Onskemal({ profil, omraden, spara }: OnskemalProps) {
  const p = profil ?? {}
  return (
    <form className="frm" onSubmit={spara}>
      <label className="fld full">
        <span>Namn</span>
        <input type="text" name="name" required maxLength={60} autoComplete="name" defaultValue={p.name} />
      </label>
      <label className="fld">
        <span>Minst antal rum</span>
        <select name="rmin" defaultValue={p.rmin}>
          <option value="">Spelar ingen roll</option>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n} rum
            </option>
          ))}
        </select>
      </label>
      <label className="fld">
        <span>Högsta pris</span>
        <select name="max" defaultValue={p.max}>
          <option value="">Spelar ingen roll</option>
          {MILJONER.map((n) => (
            <option key={n} value={n * 1e6}>
              {n} miljoner
            </option>
          ))}
        </select>
      </label>
      <label className="fld">
        <span>Område</span>
        <select name="area" defaultValue={p.area}>
          <option value="">Spelar ingen roll</option>
          {omraden.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <label className="fld">
        <span>Vill flytta tidigast</span>
        <input type="date" name="when" defaultValue={p.when} />
      </label>
      <fieldset className="full">
        <legend>Viktigt för mig</legend>
        <div className="fchk">
          {EGENSKAPER.map((f) => (
            <label className="chk" key={f}>
              <input type="checkbox" name="feats" value={f} defaultChecked={p.feats?.includes(f)} />
              {f}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="full row">
        <button className="btn">{profil ? 'Spara ändringar' : 'Spara önskemålen'}</button>
        {profil && (
          <MejlKnapp sort="wish" linje>
            Skicka önskemålen till Markus
          </MejlKnapp>
        )}
      </div>
    </form>
  )
}

/** Vem som är inloggad, och vad det betyder för det som sparas. */
function Inloggad() {
  const { visa } = useSajt()
  const konto = useKonto()
  const [loggarUt, setLoggarUt] = useState(false)
  if (!konto || konto.utgangen) {
    return (
      <>
        <p>
          {konto ? (
            <>
              <b>Du har loggats ut.</b> Det du har sparat ligger kvar här. Logga in igen, så följer dina senaste ändringar
              med till kontot.
            </>
          ) : (
            <>
              <b>Du är inte inloggad.</b> Det du sparar ligger bara i den här webbläsaren. Logga in, så finns det på alla
              dina enheter.
            </>
          )}
        </p>
        <Link className="btn" href="/logga-in">
          Logga in
        </Link>
      </>
    )
  }
  return (
    <>
      <p>
        <b>Inloggad{konto.epost && ` som ${konto.epost}`}.</b> Det du sparar finns på alla enheter där du loggar in. Markus
        får inget förrän du själv skickar det.
      </p>
      {konto.maklare && (
        <Link className="btn" href="/admin" style={{ marginRight: 12 }}>
          Till mäklarens vy
        </Link>
      )}
      <button
        type="button"
        className="btn line"
        aria-disabled={loggarUt || undefined}
        onClick={async () => {
          if (loggarUt) return
          setLoggarUt(true)
          const ok = await loggaUt()
          setLoggarUt(false)
          visa(ok ? 'Du är utloggad' : 'Dina senaste ändringar har inte sparats än. Försök igen om en stund.')
        }}
      >
        {loggarUt ? 'Loggar ut' : 'Logga ut'}
      </button>
    </>
  )
}

/** Ladda ner och radera. Allt försvinner först vid ett andra tryck inom sex sekunder. */
function Uppgifter({ inloggad }: { inloggad: boolean }) {
  const { visa } = useSajt()
  const [saker, setSaker] = useState(false)
  const [raderar, setRaderar] = useState(false)
  useEffect(() => {
    if (!saker) return
    const t = setTimeout(() => setSaker(false), 6000)
    return () => clearTimeout(t)
  }, [saker])

  async function laddaNer() {
    try {
      const svar = await fetch('/api/konto/uppgifter')
      if (svar.status === 401) {
        gattUt()
        return visa('Du har loggats ut. Logga in igen för att hämta uppgifterna.')
      }
      if (!svar.ok) throw new Error(String(svar.status))
      const adress = URL.createObjectURL(new Blob([JSON.stringify(await svar.json(), null, 2)], { type: 'application/json' }))
      Object.assign(document.createElement('a'), { href: adress, download: 'mina-uppgifter.json' }).click()
      setTimeout(() => URL.revokeObjectURL(adress), 10_000)
    } catch {
      visa('Det gick inte att hämta uppgifterna. Försök igen om en stund.')
    }
  }

  async function radera() {
    if (raderar) return
    if (!saker) return setSaker(true)
    setRaderar(true)
    const svar = await raderaAllt(inloggad)
    setRaderar(false)
    setSaker(false)
    visa(
      svar === 'utloggad'
        ? 'Du har loggats ut. Logga in igen för att radera kontot.'
        : svar === 'fel'
          ? 'Det gick inte att radera kontot. Försök igen om en stund.'
          : inloggad
            ? 'Kontot och allt sparat är raderat'
            : 'Allt i den här webbläsaren är raderat',
    )
  }

  return (
    <section className="mina">
      <h2>Dina uppgifter</h2>
      <p>
        {inloggad ? (
          <>
            När du raderar kontot försvinner allt du har sparat, och de meddelanden du har skickat som inloggad eller med
            kontots mejladress. Andra meddelanden, och mejl som Markus redan har fått, kan sidan inte radera. Ring{' '}
            <a href={TELEFONLANK}>{TELEFON}</a> om du vill att de också tas bort.
          </>
        ) : (
          <>
            Raderar du allt töms den här webbläsaren. Det som finns på ett konto, och meddelanden du har skickat med din
            mejladress, kan du ladda ner och radera när du har loggat in med den adressen. Lämnade du bara
            telefonnummer, ring <a href={TELEFONLANK}>{TELEFON}</a>.
          </>
        )}
      </p>
      <div className="row">
        {inloggad && (
          <button type="button" className="btn line" onClick={laddaNer}>
            Ladda ner mina uppgifter
          </button>
        )}
        <button type="button" className="link" aria-disabled={raderar || undefined} onClick={radera}>
          {raderar
            ? 'Raderar'
            : saker
              ? 'Tryck igen för att radera allt'
              : inloggad
                ? 'Radera kontot och allt sparat'
                : 'Radera allt sparat'}
        </button>
      </div>
    </section>
  )
}
