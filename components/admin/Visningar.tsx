'use client'
import { useRef, useState, type FormEvent } from 'react'
import type { AdminHem, AdminVisning } from '@/lib/maklare-sql.ts'
import { lasVisning, type Fel, type Visningsfalt } from '@/lib/maklare.ts'
import { kommande, stor, svenskTid, tid } from '@/lib/tid.ts'
import { SakerKnapp } from '../SakerKnapp'
import { useKlar } from '../lagring'
import { Textfalt } from './falt'
import { useUppdrag } from './uppdrag'

const TOM = { dag: '', fran: '', till: '', platser: '' }
const ORDNING: Visningsfalt[] = ['dag', 'fran', 'till', 'platser']

/** En halvtimme efter starten, som förslag. */
const halvtimme = (kl: string) => {
  const [h = 0, m = 0] = kl.split(':').map(Number)
  const t = Math.min(h * 60 + m + 30, 23 * 60 + 59)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

export function Visningar({ hem }: { hem: Pick<AdminHem, 'id' | 'syns' | 'visningar'> }) {
  const { utfor } = useUppdrag()
  const klar = useKlar()
  const formular = useRef<HTMLFormElement>(null)
  const [falt, setFalt] = useState(TOM)
  const [andrar, setAndrar] = useState<string | null>(null)
  const [fel, setFel] = useState<Fel<Visningsfalt>>({})
  const [strul, setStrul] = useState('')
  const [sparar, setSparar] = useState(false)

  const kvar = kommande(hem.visningar, klar ? Date.now() : 0)
  const tidigare = hem.visningar.filter((v) => !kvar.includes(v))

  const visaFel = (nya: Fel<Visningsfalt>) => {
    setFel(nya)
    const forsta = ORDNING.find((k) => nya[k])
    if (forsta) formular.current?.querySelector<HTMLElement>(`[name=${forsta}]`)?.focus()
  }
  const borja = (v: AdminVisning | null) => {
    setAndrar(v?.id ?? null)
    setFel({})
    setStrul('')
    if (!v) return setFalt(TOM)
    const start = svenskTid(v.start)
    setFalt({ dag: start.dag, fran: start.kl, till: svenskTid(v.slut).kl, platser: v.platser ? String(v.platser) : '' })
    formular.current?.querySelector<HTMLElement>('[name=dag]')?.focus()
  }

  async function spara(e: FormEvent) {
    e.preventDefault()
    if (sparar) return
    setStrul('')
    const last = lasVisning(falt, svenskTid(new Date().toISOString()).dag)
    if ('fel' in last) return visaFel(last.fel)
    setSparar(true)
    const svar = await utfor(
      { gor: 'visning', id: hem.id, visning: andrar, ...falt },
      { klart: hem.syns ? 'Visningen är sparad och syns på sidan' : 'Visningen är sparad', tyst: true },
    )
    setSparar(false)
    if (svar.ok) return borja(null)
    if (svar.falt) visaFel(svar.falt)
    else setStrul(svar.fel)
  }

  const satt = (k: Visningsfalt) => ({
    namn: k,
    value: falt[k],
    fel: fel[k],
    onChange: (e: { target: { value: string } }) => {
      const { value } = e.target
      setFalt((f) => ({ ...f, [k]: value, ...(k === 'fran' && value && !f.till && { till: halvtimme(value) }) }))
      setFel(({ [k]: _, ...resten }) => resten)
    },
  })
  const anmalda = (n: number) => (n === 1 ? '1 har anmält sig' : `${n} har anmält sig`)

  return (
    <div className="uppg">
      {kvar.length > 0 ? (
        <ul className="vlista">
          {kvar.map((v) => (
            <li key={v.id}>
              <div>
                <b>{stor(tid(v))}</b>
                <p className="note">
                  {v.platser === null ? anmalda(v.anmalda) : `Bokade platser: ${v.anmalda} av ${v.platser}`}
                  {v.anmalda > 0 && '. Ingen får besked om du ändrar tiden, så hör av dig till dem som har anmält sig.'}
                </p>
              </div>
              <div className="row">
                <button type="button" className="link" onClick={() => borja(v)}>
                  Ändra<span className="sr"> visningen {tid(v)}</span>
                </button>
                <SakerKnapp
                  text="Ta bort"
                  dolt={`visningen ${tid(v)}`}
                  fraga="Tryck igen"
                  gor={async () => {
                    const svar = await utfor({ gor: 'visningradera', id: v.id }, { klart: 'Visningen är borttagen' })
                    if (svar.ok && andrar === v.id) borja(null)
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p>Hemmet har inga kommande visningar.</p>
      )}
      <section>
        <h2>{andrar ? 'Ändra visningen' : 'Lägg till en visning'}</h2>
        <form className="frm" ref={formular} noValidate onSubmit={spara}>
          <Textfalt etikett="Dag" type="date" {...satt('dag')} />
          <Textfalt etikett="Antal platser" inputMode="numeric" hjalp="Lämna tomt om det inte finns någon gräns" {...satt('platser')} />
          <Textfalt etikett="Börjar" type="time" {...satt('fran')} />
          <Textfalt etikett="Slutar" type="time" {...satt('till')} />
          {strul && (
            <p className="strul full" role="alert">
              {strul}
            </p>
          )}
          <div className="full row">
            <button className="btn" aria-disabled={sparar || undefined}>
              {sparar ? 'Sparar' : andrar ? 'Spara visningen' : 'Lägg till visningen'}
            </button>
            {andrar && (
              <button type="button" className="link" onClick={() => borja(null)}>
                Avbryt
              </button>
            )}
          </div>
        </form>
      </section>
      {klar && tidigare.length > 0 && (
        <details>
          <summary>Tidigare visningar ({tidigare.length})</summary>
          <ul className="vlista">
            {tidigare.map((v) => (
              <li key={v.id}>
                <div>
                  {stor(tid(v))}
                  <p className="note">{anmalda(v.anmalda)}</p>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
