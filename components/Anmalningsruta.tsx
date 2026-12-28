'use client'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { lasAnmalan, MAX_MEDDELANDE, type Falt, type Falttext } from '@/lib/anmalan.ts'
import { TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'
import { mejllank, type Utkast } from '@/lib/mejl.ts'
import { BAS, TESTVERSION } from '@/lib/testversion.ts'
import { kommande, stor, tid } from '@/lib/tid.ts'
import { Ikon } from './Ikon'
import { useKonto, useMinne } from './minnet'
import { paborjade } from './paborjat'

type Lage = { sort: 'skriver' } | { sort: 'skickar' } | { sort: 'fel'; text: string } | { sort: 'tack'; mejlad: boolean }

const ORDNING: Falt[] = ['visning', 'namn', 'epost', 'telefon', 'meddelande', 'samtycke']

/** Som crypto.randomUUID, som saknas när sidan provas utan https från en telefon på samma nät. */
function nyttId() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
}

export function Anmalningsruta({ utkast, stang }: { utkast: Utkast; stang: () => void }) {
  const ruta = useRef<HTMLDialogElement>(null)
  const tack = useRef<HTMLHeadingElement>(null)
  const namn = useMinne().prof?.name ?? ''
  const epost = useKonto()?.epost ?? ''
  const nyckel = JSON.stringify([utkast.typ, utkast.hem, utkast.text])
  const [forra] = useState(() => paborjade.get(nyckel))
  const forsok = useRef(forra?.forsok ?? null)
  // Rutan öppnas alltid av ett tryck, så klockan läses bara i webbläsaren.
  const [visningar] = useState(() => kommande(utkast.visningar ?? [], Date.now()))
  const [falt, setFalt] = useState(
    forra?.falt ?? { namn, epost, telefon: '', meddelande: utkast.text, visning: visningar.find((v) => !v.fullbokad)?.id ?? '', samtycke: false, webbplats: '' },
  )
  const [fel, setFel] = useState<Falttext>({})
  const [lage, setLage] = useState<Lage>({ sort: 'skriver' })

  useEffect(() => ruta.current?.showModal(), [])
  useEffect(() => {
    if (lage.sort === 'tack') tack.current?.focus()
  }, [lage.sort])

  useEffect(() => {
    if (lage.sort !== 'tack') paborjade.set(nyckel, { falt, forsok: forsok.current })
  }, [nyckel, falt, lage.sort])

  const visaFel = (nya: Falttext) => {
    setFel(nya)
    const forsta = ORDNING.find((k) => nya[k])
    if (forsta) ruta.current?.querySelector<HTMLElement>(`[name=${forsta}]`)?.focus()
  }

  async function skicka(e: FormEvent) {
    e.preventDefault()
    if (lage.sort === 'skickar') return
    // Ett försök kan ha kommit fram fast svaret försvann. Oförändrat skickas det om med samma id och ger ingen
    // dubblett. Har något rättats är det en ny anmälan, annars skulle rättelsen aldrig nå Markus.
    const innehall = JSON.stringify(falt)
    // De tidigare försöken följer med, så att den som redan har fått den sista platsen på en visning behåller den.
    const forra = forsok.current
    if (forra?.innehall !== innehall) forsok.current = { id: nyttId(), innehall, rattar: forra ? [...forra.rattar, forra.id] : [] }
    const { id, rattar } = forsok.current!
    const data = { id, rattar, typ: utkast.typ, hem: utkast.hem, ...falt }
    const last = lasAnmalan(data)
    if ('fel' in last) return visaFel(last.fel)
    if (TESTVERSION) {
      paborjade.delete(nyckel)
      return setLage({ sort: 'tack', mejlad: false })
    }
    setLage({ sort: 'skickar' })
    try {
      const svar = await fetch('/api/anmalan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const s: { mejlad?: boolean; fel?: string; falt?: Falttext } = await svar.json()
      if (svar.ok) {
        paborjade.delete(nyckel)
        return setLage({ sort: 'tack', mejlad: s.mejlad === true })
      }
      setLage({ sort: 'fel', text: s.fel ?? 'Det gick inte att skicka.' })
      if (s.falt) visaFel(s.falt)
    } catch {
      setLage({ sort: 'fel', text: 'Det gick inte att skicka. Kontrollera uppkopplingen och försök igen.' })
    }
  }

  const satt = (k: Exclude<Falt, 'samtycke'> | 'webbplats') => ({
    name: k,
    value: falt[k],
    onChange: (e: { target: { value: string } }) => {
      const { value } = e.target
      setFalt((f) => ({ ...f, [k]: value }))
      setFel(({ [k as Falt]: _, ...kvar }) => kvar)
    },
    'aria-invalid': (k in fel && true) || undefined,
    'aria-describedby': k in fel ? `fel-${k}` : undefined,
  })
  const vald = visningar.find((v) => v.id === falt.visning)
  const besked = (k: Falt) =>
    fel[k] && (
      <span className="fel" id={`fel-${k}`}>
        {fel[k]}
      </span>
    )

  return (
    <dialog
      ref={ruta}
      aria-labelledby="anmalningsrubrik"
      onClose={stang}
      onClick={(e) => e.target === e.currentTarget && lage.sort === 'tack' && e.currentTarget.close()}
    >
      <div className="dlg">
        <button type="button" className="x" aria-label="Stäng" onClick={() => ruta.current?.close()}>
          <Ikon namn="x" />
        </button>
        {lage.sort === 'tack' ? (
          <>
            <h2 id="anmalningsrubrik" ref={tack} tabIndex={-1}>
              Tack, {falt.namn.trim().split(' ')[0]}
            </h2>
            {TESTVERSION ? (
              <p>
                Inget har skickats eller sparats, eftersom det här är en testversion. På den färdiga sidan får Markus ditt
                meddelande nu.
              </p>
            ) : lage.mejlad ? (
              <p>Ditt meddelande är skickat till Markus.</p>
            ) : (
              <p>
                Ditt meddelande är sparat, men mejlet till Markus är försenat och skickas senare. Är det bråttom, ring{' '}
                <a href={TELEFONLANK}>{TELEFON}</a>.
              </p>
            )}
            {vald && <p>Du har valt visningen {tid(vald)}. Markus hör av sig och bekräftar.</p>}
            <p style={{ margin: '10px 0 24px' }}>
              {TESTVERSION ? 'Svaret skulle ha kommit' : 'Svaret kommer'} till{' '}
              {[falt.epost.trim(), falt.telefon.trim()].filter(Boolean).join(' eller ')}.
            </p>
            <button type="button" className="btn" onClick={() => ruta.current?.close()}>
              Stäng
            </button>
          </>
        ) : (
          <form className="frm" noValidate onSubmit={skicka}>
            <div className="full">
              <h2 id="anmalningsrubrik">{utkast.rubrik}</h2>
              <p>Fyll i din mejladress eller ditt telefonnummer, så att Markus kan svara.</p>
              {TESTVERSION && (
                <p>
                  <b>Testversionen skickar inget.</b> Du kan fylla i vad som helst.
                </p>
              )}
            </div>
            {visningar.length > 0 && (
              <label className="fld full">
                <span>Visning</span>
                <select {...satt('visning')}>
                  <option value="">Ingen av tiderna passar</option>
                  {visningar.map((v) => (
                    <option key={v.id} value={v.id} disabled={v.fullbokad}>
                      {stor(tid(v))}
                      {v.fullbokad && ', fullbokad'}
                    </option>
                  ))}
                </select>
                {besked('visning')}
              </label>
            )}
            <label className="fld full">
              <span>Namn</span>
              <input type="text" autoComplete="name" maxLength={120} {...satt('namn')} />
              {besked('namn')}
            </label>
            <label className="fld">
              <span>Mejl</span>
              <input type="email" autoComplete="email" maxLength={254} {...satt('epost')} />
              {besked('epost')}
            </label>
            <label className="fld">
              <span>Telefon</span>
              <input type="tel" autoComplete="tel" maxLength={40} {...satt('telefon')} />
              {besked('telefon')}
            </label>
            <label className="fld full">
              <span>Meddelande</span>
              <textarea rows={8} maxLength={MAX_MEDDELANDE} {...satt('meddelande')} />
              {besked('meddelande')}
            </label>
            {/* Syns inte. En robot som fyller i alla fält avslöjar sig här. */}
            <div className="dolt" aria-hidden="true">
              <label>
                Lämna tomt
                <input type="text" tabIndex={-1} autoComplete="off" {...satt('webbplats')} />
              </label>
            </div>
            <div className="full">
              <label className="chk">
                <input
                  type="checkbox"
                  name="samtycke"
                  checked={falt.samtycke}
                  onChange={(e) => {
                    const samtycke = e.target.checked
                    setFalt((f) => ({ ...f, samtycke }))
                    setFel(({ samtycke: _, ...kvar }) => kvar)
                  }}
                  aria-invalid={fel.samtycke ? true : undefined}
                  aria-describedby={fel.samtycke ? 'fel-samtycke' : undefined}
                />
                Mina uppgifter får sparas så att Markus kan svara mig
              </label>
              {besked('samtycke')}
              <p className="note">
                {/* I en ny flik, så att det som redan är ifyllt inte försvinner. */}
                <a href={`${BAS}/integritet`} target="_blank" rel="noopener">
                  Så hanteras dina uppgifter
                </a>
              </p>
            </div>
            {lage.sort === 'fel' && (
              <div className="full strul" role="alert">
                <p>
                  <b>{lage.text}</b>
                </p>
                <p>
                  Din text finns kvar. Du kan också ringa <a href={TELEFONLANK}>{TELEFON}</a> eller{' '}
                  <a href={mejllank(utkast, falt.meddelande, falt.namn)}>mejla själv</a>.
                </p>
              </div>
            )}
            <div className="full">
              <button className="btn" aria-disabled={lage.sort === 'skickar' || undefined}>
                {lage.sort === 'skickar' ? 'Skickar' : 'Skicka till Markus'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  )
}
