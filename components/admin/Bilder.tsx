'use client'
import Image from 'next/image'
import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent as Pekare } from 'react'
import type { AdminBild, AdminHem } from '@/lib/maklare-sql.ts'
import { RUM, altText, egenText } from '@/lib/maklare.ts'
import { infor } from '@/lib/telefonbild.ts'
import { Ikon } from '../Ikon'
import { SakerKnapp } from '../SakerKnapp'
import { useSajt } from '../Sajt'
import { useUtkast } from '../maklarutkast'
import { Punkt } from './Punkt'
import { skicka, useUppdrag } from './uppdrag'

/** Så nära skärmens kant, i pixlar, som listan börjar rulla när man drar en bild. */
const KANT = 110

const flytta = (ids: string[], id: string, till: number) => {
  const kvar = ids.filter((x) => x !== id)
  kvar.splice(till, 0, id)
  return kvar
}

export function Bilder({ hem }: { hem: Pick<AdminHem, 'id' | 'titel' | 'bilder'> }) {
  const { utfor } = useUppdrag()
  const { visa } = useSajt()
  const foton = hem.bilder.filter((b) => b.typ === 'foto')
  const planritningar = hem.bilder.filter((b) => b.typ === 'planritning')
  const franServern = foton.map((b) => b.id)

  // Ordningen ändras här direkt och skickas sedan. Under tiden får gamla uppgifter från servern inte flytta tillbaka något.
  const [ids, setIds] = useState(franServern)
  const [last, setLast] = useState(franServern.join())
  const vantar = useRef(0)
  const ko = useRef<Promise<unknown>>(Promise.resolve())
  if (last !== franServern.join() && vantar.current === 0) {
    setLast(franServern.join())
    setIds(franServern)
  }
  const ordnade = [...ids.filter((id) => franServern.includes(id)), ...franServern.filter((id) => !ids.includes(id))]

  const lista = useRef<HTMLOListElement>(null)
  const [drar, setDrar] = useState<{ id: string; ids: string[] } | null>(null)
  const fokus = useRef<string | null>(null)
  useEffect(() => {
    if (fokus.current) lista.current?.querySelector<HTMLElement>(fokus.current)?.focus()
    fokus.current = null
  }, [ids])

  function spara(nya: string[], id: string) {
    if (nya.join() === ordnade.join()) return
    setIds(nya)
    visa(`Bilden är nu nummer ${nya.indexOf(id) + 1} av ${nya.length}`)
    vantar.current++
    ko.current = ko.current.then(async () => {
      const svar = await utfor({ gor: 'bildordning', id: hem.id, ids: nya })
      vantar.current--
      if (!svar.ok) setIds(franServern)
    })
  }

  function steg(id: string, d: 1 | -1) {
    const till = ordnade.indexOf(id) + d
    if (till < 0 || till >= ordnade.length) return
    // Knappen kan bli avstängd när bilden når början eller slutet. Då tar den andra knappen över.
    const kan = d === 1 ? till < ordnade.length - 1 : till > 0
    fokus.current = `[data-id="${id}"] [data-steg="${kan ? d : -d}"]`
    spara(flytta(ordnade, id, till), id)
  }

  /** Raderna ligger kvar i sidan medan man drar och byter plats med CSS, så att fingret aldrig tappar greppet. */
  function borjaDra(e: Pekare, id: string) {
    if (e.button !== 0) return
    e.preventDefault()
    let nu = ordnade
    let y = e.clientY
    let bild = 0
    setDrar({ id, ids: nu })
    const placera = () => {
      const andra = [...(lista.current?.children ?? [])].filter((r): r is HTMLElement => r instanceof HTMLElement && r.dataset.id !== id)
      const till = andra.filter((r) => {
        const { top, height } = r.getBoundingClientRect()
        return top + height / 2 < y
      }).length
      const nya = flytta(nu, id, till)
      if (nya.join() !== nu.join()) setDrar({ id, ids: (nu = nya) })
    }
    const rulla = () => {
      const fart = y < KANT ? -9 : y > innerHeight - KANT ? 9 : 0
      if (fart) {
        scrollBy({ top: fart, behavior: 'instant' })
        placera()
      }
      bild = requestAnimationFrame(rulla)
    }
    const ror = (p: PointerEvent) => {
      if (p.pointerId !== e.pointerId) return
      y = p.clientY
      placera()
    }
    const slut = (p: PointerEvent) => {
      if (p.pointerId !== e.pointerId) return
      cancelAnimationFrame(bild)
      removeEventListener('pointermove', ror)
      removeEventListener('pointerup', slut)
      removeEventListener('pointercancel', slut)
      setDrar(null)
      if (p.type === 'pointerup') spara(nu, id)
    }
    addEventListener('pointermove', ror)
    addEventListener('pointerup', slut)
    addEventListener('pointercancel', slut)
    bild = requestAnimationFrame(rulla)
  }

  const [laddar, setLaddar] = useState<{ nr: number; av: number } | null>(null)
  const [missade, setMissade] = useState<{ fil: File; fel: string }[]>([])

  async function laddaUpp(filer: File[]) {
    if (!filer.length || laddar) return
    const fel: typeof missade = []
    for (const [i, fil] of filer.entries()) {
      setLaddar({ nr: i + 1, av: filer.length })
      const body = await infor(fil)
      const svar = await skicka(`/api/admin/bild?hem=${hem.id}`, { headers: { 'Content-Type': body.type || 'image/unknown' }, body })
      if (!svar.ok) fel.push({ fil, fel: svar.fel })
    }
    setLaddar(null)
    setMissade(fel)
    const klara = filer.length - fel.length
    if (klara) await utfor({ gor: 'uppdatera', id: hem.id }, { klart: klara === 1 ? 'Bilden är uppladdad. Välj rum.' : `${klara} bilder är uppladdade. Välj rum för dem.` })
  }

  const visad = drar?.ids ?? ordnade
  return (
    <div className="uppg">
      <p className="note">
        Den första bilden är huvudbilden. Välj rum för varje bild, så får den en beskrivning och syns på sidan. Uppgifter om var
        bilden togs följer inte med.
      </p>
      <label className="btn valj" aria-disabled={laddar ? true : undefined}>
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr"
          disabled={laddar !== null}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            const filer = [...(e.target.files ?? [])]
            e.target.value = ''
            void laddaUpp(filer)
          }}
        />
        {laddar ? `Laddar upp ${laddar.nr} av ${laddar.av}` : 'Lägg till bilder'}
      </label>
      <div role="status" className="sr">
        {laddar && `Laddar upp bild ${laddar.nr} av ${laddar.av}`}
      </div>
      {missade.length > 0 && (
        <div className="strul" role="alert">
          <p>
            <b>{missade.length === 1 ? 'En bild kom inte med' : `${missade.length} bilder kom inte med`}</b>
          </p>
          <ul>
            {missade.map(({ fil, fel }) => (
              <li key={fil.name + fil.lastModified}>
                {fil.name}: {fel}
              </li>
            ))}
          </ul>
          <button type="button" className="link" onClick={() => laddaUpp(missade.map((m) => m.fil))}>
            Försök igen
          </button>
        </div>
      )}
      {foton.length > 0 && (
        <ol className={drar ? 'bilder drar' : 'bilder'} ref={lista} aria-label="Foton i ordning">
          {ordnade.map((id, i) => (
            <li key={id} data-id={id} className={drar?.id === id ? 'drag' : undefined} style={{ order: visad.indexOf(id) }}>
              <Rad bild={foton.find((b) => b.id === id)!} titel={hem.titel} nr={visad.indexOf(id) + 1} plan={planritningar[0]}>
                <span className="grepp" aria-hidden="true" onPointerDown={(e) => borjaDra(e, id)}>
                  <Ikon namn="grepp" />
                </span>
                <button type="button" className="rnd" data-steg="-1" disabled={i === 0} aria-label={`Flytta bild ${i + 1} uppåt`} onClick={() => steg(id, -1)}>
                  <Ikon namn="upp" />
                </button>
                <button type="button" className="rnd" data-steg="1" disabled={i === ordnade.length - 1} aria-label={`Flytta bild ${i + 1} nedåt`} onClick={() => steg(id, 1)}>
                  <Ikon namn="ned" />
                </button>
              </Rad>
            </li>
          ))}
        </ol>
      )}
      {planritningar.length > 0 && (
        <section>
          <h2>Planritning</h2>
          {planritningar.length > 1 && <p className="note">Bara den första visas på sidan.</p>}
          <ul className="bilder">
            {planritningar.map((b) => (
              <li key={b.id}>
                <Rad bild={b} titel={hem.titel} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

type RadProps = { bild: AdminBild; titel: string; nr?: number; /** Ritningen där fotots plats kan pekas ut. */ plan?: AdminBild; children?: React.ReactNode }

function Rad({ bild, titel, nr, plan, children }: RadProps) {
  const { utfor } = useUppdrag()
  const [utkast, setUtkast] = useUtkast<{ egen: string }>(`bild:${bild.id}`)
  // Det nyss sparade visas tills sidans uppgifter har hämtats på nytt. Annars gäller alltid serverns uppgifter,
  // så att en sida som stått öppen länge visar det som har sparats på en annan enhet.
  const [sparat, setSparat] = useState<{ fore: AdminBild; rum?: string; egen?: string } | null>(null)
  const nyss = sparat?.fore === bild ? sparat : null
  const rum = nyss?.rum ?? bild.rum ?? ''
  const egen = nyss?.egen ?? egenText(bild.alt, titel)
  const text = utkast.egen ?? egen
  const osparad = text.trim() !== egen
  const sparar = useRef(false)
  const vilken = nr ? `Bild ${nr}` : 'Planritning'

  /** Bara det som har ändrats skickas, så att rummet och beskrivningen aldrig skriver över varandra. */
  const spara = (nytt: { rum?: string; egen?: string }) =>
    utfor(
      { gor: 'bild', id: bild.id, ...nytt },
      { klart: altText(nytt.rum ?? rum, nytt.egen ?? egen, titel) ? 'Sparat' : 'Skriv vad bilden visar, så syns den på sidan' },
    )

  async function bytRum(nytt: string) {
    setSparat({ ...nyss, fore: bild, rum: nytt })
    if (!(await spara({ rum: nytt })).ok) setSparat(null)
  }

  async function sparaText() {
    if (!osparad) return setUtkast({})
    if (sparar.current) return
    sparar.current = true
    const svar = await spara({ egen: text })
    sparar.current = false
    if (!svar.ok) return
    setSparat({ ...nyss, fore: bild, egen: text.trim() })
    setUtkast((u) => (u.egen === text ? {} : u))
  }

  return (
    <>
      <div className={bild.typ === 'planritning' ? 'ph plan' : 'ph'}>
        <Image src={bild.fil} alt={bild.alt || `${vilken}, utan beskrivning`} width={bild.bredd} height={bild.hojd} sizes="200px" />
        {nr === 1 && <span className="tag">Huvudbild</span>}
      </div>
      <div className="bfalt">
        <label className="fld">
          <span>
            Rum<span className="sr"> på {vilken.toLowerCase()}</span>
          </span>
          <select
            value={rum}
            onChange={(e) => bytRum(e.target.value)}
          >
            <option value="">{bild.alt ? 'Inget valt' : 'Välj rum'}</option>
            {RUM.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className="fld">
          <span>
            Egen beskrivning<span className="sr"> av {vilken.toLowerCase()}</span>
          </span>
          <input
            type="text"
            autoComplete="off"
            maxLength={300}
            value={text}
            placeholder={altText(rum, '', titel) || 'Vad visar bilden?'}
            onChange={(e) => setUtkast({ egen: e.target.value })}
            onBlur={sparaText}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        </label>
        {osparad && (
          <button type="button" className="link" onClick={sparaText}>
            Spara beskrivningen<span className="sr"> av {vilken.toLowerCase()}</span>
          </button>
        )}
        {!bild.alt && <p className="fel">Visas inte på sidan än</p>}
        {nr && plan && <Punkt bild={bild} plan={plan} nr={nr} />}
      </div>
      <div className="bknappar">
        {children}
        <SakerKnapp text="Ta bort" dolt={vilken.toLowerCase()} fraga="Tryck igen" gor={() => utfor({ gor: 'bildradera', id: bild.id }, { klart: 'Bilden är borttagen' })} />
      </div>
    </>
  )
}
