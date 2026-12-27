'use client'
import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { beskriv, filtrera, omraden, tillUrl } from '@/lib/filter.ts'
import { TOMT_MINNE } from '@/lib/minne.ts'
import { hemSomPassar, type Profil } from '@/lib/passar.ts'
import { EGENSKAPER } from '@/lib/smak.ts'
import { Ikon } from './Ikon'
import { MejlKnapp } from './Knappar'
import { Mini } from './Kort'
import { andra, useKlar, useMinne } from './minnet'
import { useSajt } from './Sajt'

const MILJONER = [2, 3, 4, 5, 7, 9]

export function Konto() {
  const { hem, valj, visa } = useSajt()
  const minne = useMinne()
  const klar = useKlar()
  const profil = minne.prof
  const passar = profil ? hemSomPassar(hem, profil) : []
  const sparade = valj(minne.saved).length

  function spara(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const text = (k: string) => String(f.get(k) ?? '').trim()
    andra((m) => ({
      ...m,
      prof: {
        name: text('name'),
        rmin: text('rmin'),
        max: text('max'),
        area: text('area'),
        when: text('when'),
        feats: f.getAll('feats').map(String),
      },
    }))
    visa('Dina önskemål är sparade')
  }

  return (
    <div className="pg">
      <h1>{profil?.name ? `Hej ${profil.name.split(' ')[0]}` : 'Mitt konto'}</h1>
      <p>
        {profil
          ? 'Ändra dina önskemål när du vill. Listan med hem uppdateras direkt.'
          : 'Berätta vad du söker, så samlar vi hemmen som passar. Du behöver inget lösenord.'}
      </p>
      <p className="priv">
        Kontot sparas bara i den här webbläsaren. Ingen annan kan se det, och Markus får inget förrän du själv skickar
        det.
      </p>
      <div className="acc">
        <div>
          <h2>Det här söker jag</h2>
          {/* Nyckeln gör att fälten fylls i på nytt när det sparade har lästs eller raderats. */}
          <Onskemal key={`${klar}-${profil === null}`} profil={profil} omraden={omraden(hem)} spara={spara} />
          {profil && <Radera />}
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
                  Inget hem passar tillräckligt bra just nu. Skicka önskemålen till Markus, som även har hem som inte
                  annonseras.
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
        <button className="btn">{profil ? 'Spara ändringar' : 'Skapa konto'}</button>
        {profil && (
          <MejlKnapp sort="wish" linje>
            Skicka önskemålen till Markus
          </MejlKnapp>
        )}
      </div>
    </form>
  )
}

/** Allt försvinner först vid ett andra tryck inom sex sekunder. */
function Radera() {
  const { visa } = useSajt()
  const [saker, setSaker] = useState(false)
  useEffect(() => {
    if (!saker) return
    const t = setTimeout(() => setSaker(false), 6000)
    return () => clearTimeout(t)
  }, [saker])
  return (
    <button
      type="button"
      className="link"
      style={{ marginTop: 22 }}
      onClick={() => {
        if (!saker) return setSaker(true)
        andra(() => TOMT_MINNE)
        visa('Allt är raderat')
      }}
    >
      {saker ? 'Tryck igen för att radera allt' : 'Radera kontot och allt sparat'}
    </button>
  )
}
