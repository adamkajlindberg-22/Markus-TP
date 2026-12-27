'use client'
import { useRef, useState, type FormEvent } from 'react'
import type { AdminHem, AdminVisning } from '@/lib/maklare-sql.ts'
import { lasVisning, type Fel, type Visningsfalt } from '@/lib/maklare.ts'
import { kommande, stor, svenskTid, tid } from '@/lib/tid.ts'
import { SakerKnapp } from '../SakerKnapp'
import { useKlar } from '../lagring'
import { useFannsUtkast, useUtkast } from '../maklarutkast'
import { Textfalt } from './falt'
import { Kvar } from './Kvar'
import { useUppdrag } from './uppdrag'

const TOM = { dag: '', fran: '', till: '', platser: '' }
const ORDNING: Visningsfalt[] = ['dag', 'fran', 'till', 'platser']

/** En halvtimme efter starten, som förslag. */
const halvtimme = (kl: string) => {
  const [h = 0, m = 0] = kl.split(':').map(Number)
  const t = Math.min(h * 60 + m + 30, 23 * 60 + 59)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

const somFalt = (v: AdminVisning): typeof TOM => {
  const { dag, kl } = svenskTid(v.start)
  return { dag, fran: kl, till: svenskTid(v.slut).kl, platser: v.platser ? String(v.platser) : '' }
}

export function Visningar({ hem }: { hem: Pick<AdminHem, 'id' | 'syns' | 'visningar'> }) {
  const { utfor } = useUppdrag()
  const klar = useKlar()
  const formular = useRef<HTMLFormElement>(null)
  const [utkast, setUtkast] = useUtkast<{ falt: typeof TOM; andrar: string }>(`visning:${hem.id}`)
  const fannsUtkast = useFannsUtkast(utkast.falt !== undefined)
  const falt = utkast.falt ?? TOM
  // Visningen kan ha tagits bort på en annan enhet. Då blir det en ny i stället.
  const andrar = hem.visningar.find((v) => v.id === utkast.andrar)?.id ?? null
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
    setFel({})
    setStrul('')
    setUtkast(v ? { falt: somFalt(v), andrar: v.id } : {})
    if (!v) return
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
      setUtkast(({ falt: f = TOM, ...u }) => ({ ...u, falt: { ...f, [k]: value, ...(k === 'fran' && value && !f.till && { till: halvtimme(value) }) } }))
      setFel(({ [k]: _, ...resten }) => resten)
    },
  })
  const anmalda = (n: number) => (n === 0 ? 'Ingen har anmält sig än' : n === 1 ? '1 har anmält sig' : `${n} har anmält sig`)

  return (
    <div className="uppg">
      {kvar.length > 0 ? (
        <ul className="vlista">
          {kvar.map((v) => (
            <li key={v.id}>
              <div>
                <b>{stor(tid(v))}</b>
                {v.borta ? (
                  <p className="note">
                    Visningen finns inte längre hos Mäklarringen och syns inte på sidan. {anmalda(v.anmalda)}, så hör av dig till dem.
                  </p>
                ) : (
                  <p className="note">
                    {v.platser === null ? anmalda(v.anmalda) : `Bokade platser: ${v.anmalda} av ${v.platser}`}
                    {v.anmalda > 0 && '. Ingen får besked om du ändrar tiden, så hör av dig till dem som har anmält sig.'}
                  </p>
                )}
              </div>
              <div className="row">
                {v.borta ? (
                  <button
                    type="button"
                    className="link"
                    onClick={() => utfor({ gor: 'visning', id: hem.id, visning: v.id, ...somFalt(v) }, { klart: 'Visningen syns på sidan igen' })}
                  >
                    Visa på sidan igen<span className="sr">, visningen {tid(v)}</span>
                  </button>
                ) : (
                  <button type="button" className="link" onClick={() => borja(v)}>
                    Ändra<span className="sr"> visningen {tid(v)}</span>
                  </button>
                )}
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
          {fannsUtkast && <Kvar borjaOm={() => borja(null)} />}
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
