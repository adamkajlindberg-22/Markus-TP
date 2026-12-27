'use client'
import { useRef, useState, type FormEvent } from 'react'
import { STATUS } from '@/lib/format.ts'
import type { AdminHem, Forslag } from '@/lib/maklare-sql.ts'
import { efterSparat, krockar, skriv, utan, type Hemutkast } from '@/lib/hemutkast.ts'
import { BOENDEFORMER, FALT, andradeFalt, lasFalt, tillFormular, type Fel, type Formular, type Hemfalt } from '@/lib/maklare.ts'
import { EGENSKAPER } from '@/lib/smak.ts'
import { useKlar } from '../lagring'
import { Textfalt, Textruta, Valfalt } from './falt'
import { useUppdrag } from './uppdrag'
import { useFannsUtkast, useUtkast } from '../maklarutkast'

type Textnyckel = { [K in keyof Formular]: Formular[K] extends string ? K : never }[keyof Formular]
type Janyckel = { [K in keyof Formular]: Formular[K] extends boolean ? K : never }[keyof Formular]

export function Uppgifter({ hem, forslag }: { hem: AdminHem; forslag: Forslag }) {
  const { utfor } = useUppdrag()
  const formular = useRef<HTMLFormElement>(null)
  const [utkast, setUtkast] = useUtkast<Hemutkast>(hem.id)
  const [fel, setFel] = useState<Fel<keyof Hemfalt>>({})
  const [strul, setStrul] = useState('')
  const [sparar, setSparar] = useState(false)
  // Det nyss sparade visas tills sidans uppgifter har hämtats på nytt, annars blinkar det gamla till.
  const [sparat, setSparat] = useState<{ fore: AdminHem; falt: Partial<Formular> } | null>(null)
  const klar = useKlar()

  const franServern = { ...tillFormular(hem), ...(sparat?.fore === hem ? sparat.falt : {}) }
  const varden: Formular = { ...franServern, ...utkast.falt }
  const andrat = andradeFalt(franServern, varden)
  const antal = Object.keys(andrat).length
  const fannsUtkast = useFannsUtkast(antal > 0)
  const krock = krockar(utkast, franServern)

  const satt = <K extends keyof Formular>(k: K, v: Formular[K]) => {
    setUtkast((u) => skriv(u, franServern, k, v))
    setFel(({ [k]: _, ...kvar }) => kvar as typeof fel)
  }
  /** Fältet hamnar mitt på skärmen, så att den fasta sparraden inte ligger över det. */
  const gaTill = (k: keyof Hemfalt | undefined) => {
    const falt = k && formular.current?.querySelector<HTMLElement>(`[name=${k}]`)
    if (!falt) return
    falt.focus({ preventScroll: true })
    falt.scrollIntoView({ block: 'center' })
  }
  const visaFel = (nya: Fel<keyof Hemfalt>) => {
    setFel(nya)
    gaTill(FALT.find((k) => nya[k]))
  }

  async function spara(e: FormEvent) {
    e.preventDefault()
    if (sparar || !antal) return
    setStrul('')
    const last = lasFalt(andrat)
    if ('fel' in last) return visaFel(last.fel)
    setSparar(true)
    const svar = await utfor(
      { gor: 'spara', id: hem.id, falt: andrat, fran: Object.fromEntries(FALT.filter((k) => k in andrat).map((k) => [k, franServern[k]])) },
      { klart: hem.syns ? 'Sparat. Ändringen syns på sidan.' : 'Sparat', tyst: true },
    )
    setSparar(false)
    if (!svar.ok) {
      // Vid en krock hämtas sidans uppgifter om, och då visar fälten själva vad som har ändrats.
      if (!svar.krock) setStrul(svar.fel)
      if (svar.falt) visaFel(svar.falt)
      return
    }
    setSparat({ fore: hem, falt: { ...(sparat?.fore === hem ? sparat.falt : {}), ...andrat } })
    setUtkast((u) => efterSparat(u, andrat))
  }

  const lasbart = (k: keyof Hemfalt) => {
    const v = franServern[k]
    if (k === 'status') return STATUS[hem.status]
    if (k === 'hus') return forslag.hus.find((h) => h.slug === v)?.namn ?? 'Inte på kartan'
    const text = Array.isArray(v) ? v.join(', ') : String(v)
    return text.length > 200 ? `${text.slice(0, 200).trimEnd()} …` : text
  }
  /** Visar det som en annan enhet eller en hämtning har sparat i ett fält som mäklaren också har skrivit i. */
  const nyare = (k: keyof Hemfalt) =>
    krock.includes(k) ? (
      <span className="nyare">
        {lasbart(k) ? `Sparat efter att du började skriva: ”${lasbart(k)}”` : 'Fältet har tömts efter att du började skriva.'}{' '}
        <button
          type="button"
          className="link"
          onClick={() => {
            setUtkast((u) => utan(u, k))
            gaTill(k)
          }}
        >
          Använd det sparade
        </button>
      </span>
    ) : undefined

  /** Säger när mäklarens egen uppgift gäller före Mäklarringens, och låter den följa källan igen. */
  const eget = (k: keyof Hemfalt) =>
    hem.franMaklarringen && hem.egna.includes(k) ? (
      <span className="eget">
        Ändrat av dig.{' '}
        <button
          type="button"
          className="link"
          onClick={() => utfor({ gor: 'folj', id: hem.id, falt: k }, { klart: 'Uppgiften uppdateras vid nästa hämtning' })}
        >
          Följ Mäklarringen igen
        </button>
      </span>
    ) : undefined

  const text = (k: Textnyckel) => ({
    namn: k,
    value: varden[k],
    fel: fel[k],
    efter: nyare(k) ?? eget(k),
    onChange: (e: { target: { value: string } }) => satt(k, e.target.value as Formular[typeof k]),
  })
  const tal = (k: Textnyckel, decimaler = false) => ({ ...text(k), inputMode: decimaler ? ('decimal' as const) : ('numeric' as const) })
  const ja = (k: Janyckel, etikett: string) => (
    <label className="chk full">
      <input type="checkbox" name={k} checked={varden[k]} onChange={(e) => satt(k, e.target.checked)} />
      {etikett}
    </label>
  )
  const egenskaper = [...new Set([...EGENSKAPER, ...forslag.egenskaper, ...varden.egenskaper])]
  const former = [...new Set([...BOENDEFORMER, varden.boendeform])]

  return (
    <form className="uppg" ref={formular} noValidate onSubmit={spara}>
      {fannsUtkast && (
        <p className="priv">Det du skrev senast finns kvar men är inte sparat än.</p>
      )}
      <fieldset className="frm">
        <legend>Grunduppgifter</legend>
        <Textfalt etikett="Adress eller namn" hel {...text('titel')} />
        <Textfalt etikett="Tillägg" hjalp="Till exempel Fyran eller Våning 2 av 4" {...text('tillagg')} />
        <Textfalt etikett="Område" list="omraden" {...text('omrade')} />
        <datalist id="omraden">
          {forslag.omraden.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
        <Valfalt etikett="Boendeform" val={former.map((x) => [x, x] as const)} {...text('boendeform')} />
        <Valfalt etikett="Status" val={Object.entries(STATUS)} {...text('status')} />
        <Valfalt
          etikett="Hus på kartan"
          hel
          hjalp="Huset lyser på kartan över Täby Park. Saknas huset syns hemmet bara i listorna."
          val={[['', 'Inte på kartan'], ...forslag.hus.map((h) => [h.slug, h.namn] as const)]}
          {...text('hus')}
        />
      </fieldset>
      <fieldset className="frm">
        <legend>Storlek</legend>
        <Textfalt etikett="Rum" {...tal('rum', true)} />
        <Textfalt etikett="Boarea, m²" {...tal('boarea', true)} />
        <Textfalt etikett="Biarea, m²" {...tal('biarea', true)} />
        <Textfalt etikett="Tomt, m²" {...tal('tomt')} />
      </fieldset>
      <fieldset className="frm">
        <legend>Pris och kostnader</legend>
        <Textfalt etikett="Pris, kr" hjalp="Lämna tomt om priset inte är satt" {...tal('pris')} />
        <Textfalt etikett="Månadsavgift, kr" {...tal('avgift')} />
        <Textfalt etikett="Driftkostnad per år, kr" {...tal('drift')} />
        <Textfalt etikett="Om avgiften" {...text('avgiftKommentar')} />
        {ja('franPris', 'Visa priset som ”Från”')}
        {ja('hyrkop', 'Möjligt som hyrköp')}
        {ja('visaKalkyl', 'Visa kalkylen för månadskostnad')}
      </fieldset>
      <fieldset className="frm">
        <legend>Texter</legend>
        <Textruta etikett="Rubrik" rows={2} {...text('rubrik')} />
        <Textruta etikett="Beskrivning" rows={12} hjalp="En tom rad ger ett nytt stycke" {...text('beskrivning')} />
        <Textruta etikett="Höjdpunkter" rows={6} hjalp="En per rad" {...text('hojdpunkter')} />
        <Textfalt etikett="Säljs tillsammans med" {...text('medmaklare')} />
        <Textfalt etikett="Text om bilderna" hjalp="Till exempel om de är digitalt möblerade" {...text('bildnotis')} />
      </fieldset>
      <fieldset>
        <legend>Det här finns</legend>
        <div className="fchk">
          {egenskaper.map((x) => (
            <label className="chk" key={x}>
              <input
                type="checkbox"
                name="egenskaper"
                checked={varden.egenskaper.includes(x)}
                onChange={(e) => satt('egenskaper', e.target.checked ? [...varden.egenskaper, x] : varden.egenskaper.filter((y) => y !== x))}
              />
              {x}
            </label>
          ))}
        </div>
        {nyare('egenskaper') ?? eget('egenskaper')}
      </fieldset>
      <div className="sparrad">
        {strul && (
          <p className="strul" role="alert">
            {strul}
          </p>
        )}
        {krock.length > 0 && (
          <p className="strul" role="alert">
            {krock.length === 1 ? 'Ett fält har' : `${krock.length} fält har`} ändrats på en annan enhet eller hos Mäklarringen. Sparar du
            nu gäller din text.{' '}
            <button type="button" className="link" onClick={() => gaTill(krock[0])}>
              Visa fältet
            </button>
          </p>
        )}
        <div className="row">
          <button className="btn" aria-disabled={sparar || !antal || undefined}>
            {sparar ? 'Sparar' : 'Spara ändringarna'}
          </button>
          {antal > 0 && !sparar && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setUtkast({})
                setFel({})
                setStrul('')
              }}
            >
              Ångra
            </button>
          )}
          <span className="note" role="status">
            {klar && (antal ? (antal === 1 ? '1 ändring är inte sparad' : `${antal} ändringar är inte sparade`) : 'Allt är sparat')}
          </span>
        </div>
      </div>
    </form>
  )
}
