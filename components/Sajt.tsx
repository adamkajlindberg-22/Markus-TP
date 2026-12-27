'use client'
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MEJL, TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'
import { mejl, type Mejlsort } from '@/lib/mejl.ts'
import { smak } from '@/lib/smak.ts'
import type { HemKort } from '@/lib/typer.ts'
import { Ikon } from './Ikon'
import { useMinne } from './minnet'

type Sajt = {
  /** Alla publicerade hem i Markus urval. */
  hem: HemKort[]
  /** Hemmen med de här adresserna. Hem som inte finns kvar hoppas över. */
  valj: (slugs: string[]) => HemKort[]
  /** Öppnar rutan med ett färdigt mejl. */
  skriv: (sort: Mejlsort, hem?: HemKort) => void
  /** Kort besked längst ned på skärmen. */
  visa: (text: string) => void
}

const SajtContext = createContext<Sajt | null>(null)

export function useSajt() {
  const sajt = use(SajtContext)
  if (!sajt) throw new Error('useSajt behöver SajtProvider')
  return sajt
}

type Utkast = ReturnType<typeof mejl>

export function SajtProvider({ hem, children }: { hem: HemKort[]; children: ReactNode }) {
  const minne = useMinne()
  const [besked, setBesked] = useState('')
  const [utkast, setUtkast] = useState<Utkast | null>(null)
  const klocka = useRef<ReturnType<typeof setTimeout>>(undefined)

  const visa = useCallback((text: string) => {
    setBesked(text)
    clearTimeout(klocka.current)
    klocka.current = setTimeout(() => setBesked(''), 2600)
  }, [])

  const sajt = useMemo<Sajt>(() => {
    const valj = (slugs: string[]) => slugs.flatMap((s) => hem.find((h) => h.slug === s) ?? [])
    return {
      hem,
      valj,
      visa,
      skriv: (sort, h) =>
        setUtkast(
          mejl(sort, {
            hem: h,
            profil: minne.prof,
            sparade: valj(minne.saved),
            smak: smak(valj(minne.liked), valj(minne.nope)),
          }),
        ),
    }
  }, [hem, minne, visa])

  return (
    <SajtContext value={sajt}>
      {children}
      {utkast && <Mejlruta utkast={utkast} stang={() => setUtkast(null)} />}
      <div role="status">{besked && <div className="toast">{besked}</div>}</div>
    </SajtContext>
  )
}

function Mejlruta({ utkast, stang }: { utkast: Utkast; stang: () => void }) {
  const ruta = useRef<HTMLDialogElement>(null)
  const falt = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState(utkast.text)
  const [kopiera, setKopiera] = useState('Kopiera texten')

  useEffect(() => ruta.current?.showModal(), [])

  async function kopieraTexten() {
    try {
      await navigator.clipboard.writeText(text)
      setKopiera('Kopierat')
    } catch {
      falt.current?.select()
      setKopiera('Markerat, kopiera med tangenterna')
    }
  }

  return (
    <dialog
      ref={ruta}
      aria-labelledby="mejlrubrik"
      onClose={stang}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
    >
      <div className="dlg">
        <button type="button" className="x" aria-label="Stäng" onClick={() => ruta.current?.close()}>
          <Ikon namn="x" />
        </button>
        <h2 id="mejlrubrik">{utkast.rubrik}</h2>
        <p>Ändra texten om du vill. Mejlet skickas från ditt eget mejlprogram till {MEJL}.</p>
        <label className="sr" htmlFor="mejltext">
          Meddelande
        </label>
        <textarea id="mejltext" ref={falt} rows={10} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="row">
          <a
            className="btn"
            href={`mailto:${MEJL}?subject=${encodeURIComponent(utkast.amne)}&body=${encodeURIComponent(text)}`}
          >
            Öppna i mejlen
          </a>
          <button type="button" className="btn line" onClick={kopieraTexten}>
            {kopiera}
          </button>
        </div>
        <p className="note" style={{ marginTop: 14 }}>
          Hellre prata? Ring <a href={TELEFONLANK}>{TELEFON}</a>.
        </p>
      </div>
    </dialog>
  )
}
