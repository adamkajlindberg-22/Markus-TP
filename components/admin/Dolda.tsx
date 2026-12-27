'use client'
import { useRef, useState, type FormEvent } from 'react'
import type { MittDolda } from '@/lib/ej-annonserade-sql.ts'
import { beskrivDolt, lasDolt, type DoltFalt } from '@/lib/ej-annonserade.ts'
import { decimal, heltal } from '@/lib/format.ts'
import { BOENDEFORMER, type Fel } from '@/lib/maklare.ts'
import { SakerKnapp } from '../SakerKnapp'
import { useFannsUtkast, useUtkast } from '../maklarutkast'
import { Textfalt, Valfalt } from './falt'
import { Kvar } from './Kvar'
import { useUppdrag } from './uppdrag'

const TOMT = { egetNamn: '', omrade: '', boendeform: '', rum: '', boarea: '', pris: '', godkant: false, synlig: false }
const ORDNING: DoltFalt[] = ['egetNamn', 'omrade', 'boendeform', 'rum', 'boarea', 'pris', 'godkant']

const somFalt = (h: MittDolda): typeof TOMT => ({
  egetNamn: h.egetNamn,
  omrade: h.omrade,
  boendeform: h.boendeform,
  rum: h.rum ? decimal(h.rum) : '',
  boarea: h.boarea ? decimal(h.boarea) : '',
  pris: h.prisFran === null ? '' : heltal(h.prisFran).replace(/\u00a0/g, ' '),
  godkant: h.godkant !== null,
  synlig: h.synlig,
})

export function Dolda({ hem }: { hem: MittDolda[] }) {
  const { utfor } = useUppdrag()
  const formular = useRef<HTMLFormElement>(null)
  const [utkast, setUtkast] = useUtkast<{ falt: typeof TOMT; andrar: string }>('dolt')
  const fannsUtkast = useFannsUtkast(utkast.falt !== undefined)
  const falt = utkast.falt ?? TOMT
  // Hemmet kan ha tagits bort på en annan enhet. Då blir det ett nytt i stället.
  const andrar = hem.find((h) => h.id === utkast.andrar)?.id
  const [fel, setFel] = useState<Fel<DoltFalt>>({})
  const [strul, setStrul] = useState('')
  const [sparar, setSparar] = useState(false)

  const visaFel = (nya: Fel<DoltFalt>) => {
    setFel(nya)
    const forsta = ORDNING.find((k) => nya[k])
    if (forsta) formular.current?.querySelector<HTMLElement>(`[name=${forsta}]`)?.focus()
  }
  const borja = (h: MittDolda | null) => {
    setFel({})
    setStrul('')
    setUtkast(h ? { falt: somFalt(h), andrar: h.id } : {})
    if (h) formular.current?.querySelector<HTMLElement>('[name=egetNamn]')?.focus()
  }

  async function spara(e: FormEvent) {
    e.preventDefault()
    if (sparar) return
    setStrul('')
    const last = lasDolt(falt)
    if ('fel' in last) return visaFel(last.fel)
    setSparar(true)
    const svar = await utfor({ gor: 'dolt', id: andrar, ...falt }, { klart: falt.synlig ? 'Hemmet är sparat och syns på sidan' : 'Hemmet är sparat', tyst: true })
    setSparar(false)
    if (svar.ok) return borja(null)
    if (svar.falt) visaFel(svar.falt)
    else setStrul(svar.fel)
  }

  const andra = (nytt: Partial<typeof TOMT>) => {
    setUtkast(({ falt: f = TOMT, ...u }) => ({ ...u, falt: { ...f, ...nytt } }))
    setFel((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !(k in nytt))))
  }
  const satt = (k: Exclude<DoltFalt, 'godkant'>) => ({
    namn: k,
    value: falt[k],
    fel: fel[k],
    onChange: (e: { target: { value: string } }) => andra({ [k]: e.target.value }),
  })

  return (
    <div className="uppg">
      {hem.length > 0 ? (
        <ul className="vlista">
          {hem.map((h) => (
            <li key={h.id}>
              <div>
                <b>{h.egetNamn || beskrivDolt(h)}</b>
                <p className="note">
                  {h.synlig ? 'Syns för besökare som' : h.godkant ? 'Syns inte, men säljaren har godkänt det' : 'Syns inte, och säljaren har inte godkänt det än'}
                  {h.synlig && `: ${beskrivDolt(h)}`}
                </p>
              </div>
              <div className="row">
                <button type="button" className="link" onClick={() => borja(h)}>
                  Ändra<span className="sr"> {h.egetNamn || beskrivDolt(h)}</span>
                </button>
                <SakerKnapp
                  text="Ta bort"
                  dolt={h.egetNamn || beskrivDolt(h)}
                  fraga="Tryck igen"
                  gor={async () => {
                    const svar = await utfor({ gor: 'doltradera', id: h.id }, { klart: 'Hemmet är borttaget' })
                    if (svar.ok && andrar === h.id) borja(null)
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p>Du har inte lagt in några än. Då nämner sidan inget antal.</p>
      )}
      <section>
        <h2>{andrar ? 'Ändra hemmet' : 'Lägg till ett hem'}</h2>
        <form className="frm" ref={formular} noValidate onSubmit={spara}>
          {fannsUtkast && <Kvar borjaOm={() => borja(null)} />}
          <Textfalt etikett="Eget namn" hel hjalp="Bara du ser det, till exempel adressen" {...satt('egetNamn')} />
          <Textfalt etikett="Område" hjalp="Till exempel Täby Park" {...satt('omrade')} />
          <Valfalt etikett="Boendeform" val={[['', 'Välj'], ...BOENDEFORMER.map((x) => [x, x] as const)]} {...satt('boendeform')} />
          <Textfalt etikett="Rum" inputMode="decimal" {...satt('rum')} />
          <Textfalt etikett="Boarea, m²" inputMode="decimal" {...satt('boarea')} />
          <Textfalt etikett="Ungefärligt pris, kr" hel inputMode="numeric" hjalp="Avrundas nedåt till närmaste halva miljon innan det sparas" {...satt('pris')} />
          <div className="full">
            <label className="chk">
              <input
                type="checkbox"
                name="godkant"
                checked={falt.godkant}
                aria-invalid={fel.godkant ? true : undefined}
                aria-describedby={fel.godkant ? 'fel-godkant' : undefined}
                onChange={(e) => andra({ godkant: e.target.checked })}
              />
              Säljaren har godkänt att hemmet visas så här
            </label>
            {fel.godkant && (
              <span className="fel" id="fel-godkant">
                {fel.godkant}
              </span>
            )}
            <br />
            <label className="chk">
              <input type="checkbox" name="synlig" checked={falt.synlig} onChange={(e) => andra({ synlig: e.target.checked })} />
              Visa för besökare
            </label>
          </div>
          {strul && (
            <p className="strul full" role="alert">
              {strul}
            </p>
          )}
          <div className="full row">
            <button className="btn" aria-disabled={sparar || undefined}>
              {sparar ? 'Sparar' : 'Spara hemmet'}
            </button>
            {andrar && (
              <button type="button" className="link" onClick={() => borja(null)}>
                Avbryt
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  )
}
