'use client'
import Image from 'next/image'
import { useRef, useState, type CSSProperties } from 'react'
import type { AdminBild } from '@/lib/maklare-sql.ts'
import type { Punkt as Plats } from '@/lib/typer.ts'
import { useUppdrag } from './uppdrag'

/** Så länge reglaget ska vara stilla innan platsen sparas, i millisekunder. */
const STILLA = 500
const MITTEN: Plats = { x: 50, y: 50 }
const avrunda = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10

/** Pekar ut var på planritningen fotot är taget, med ett tryck på ritningen eller med reglagen. */
export function Punkt({ bild, plan, nr }: { bild: AdminBild; plan: AdminBild; nr: number }) {
  const { utfor } = useUppdrag()
  const klocka = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Det nyss valda visas tills sidans uppgifter har hämtats på nytt.
  const [vald, setVald] = useState<{ fore: AdminBild; punkt: Plats | null } | null>(null)
  const punkt = vald?.fore === bild ? vald.punkt : bild.punkt

  async function spara(nytt: Plats | null) {
    clearTimeout(klocka.current)
    setVald({ fore: bild, punkt: nytt })
    const svar = await utfor({ gor: 'punkt', id: bild.id, x: nytt?.x ?? null, y: nytt?.y ?? null }, { klart: nytt ? `Bild ${nr} är utmärkt på planritningen` : 'Punkten är borttagen' })
    if (!svar.ok) setVald(null)
  }
  function dra(nytt: Plats) {
    setVald({ fore: bild, punkt: nytt })
    clearTimeout(klocka.current)
    klocka.current = setTimeout(() => void spara(nytt), STILLA)
  }
  const reglage = (k: 'x' | 'y', text: string) => (
    <label>
      {text}
      <input type="range" min={0} max={100} value={(punkt ?? MITTEN)[k]} onChange={(e) => dra({ ...(punkt ?? MITTEN), [k]: Number(e.target.value) })} />
    </label>
  )

  return (
    <details className="pek">
      <summary>{punkt ? `Bild ${nr} är utmärkt på planritningen. Ändra` : `Var är bild ${nr} tagen?`}</summary>
      <div role="group" aria-label={`Bild ${nr} på planritningen`}>
        <p className="note">Tryck där du stod när du tog fotot, eller använd reglagen.</p>
        <div
          className="punktyta"
          style={{ '--form': plan.bredd / plan.hojd } as CSSProperties}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            void spara({ x: avrunda(((e.clientX - r.left) / r.width) * 100), y: avrunda(((e.clientY - r.top) / r.height) * 100) })
          }}
        >
          <Image src={plan.fil} alt="" width={plan.bredd} height={plan.hojd} sizes="(max-width: 760px) 90vw, 520px" />
          {punkt && (
            <span className="prick" style={{ left: `${punkt.x}%`, top: `${punkt.y}%` }}>
              {nr}
            </span>
          )}
        </div>
        <div className="reglage">
          {reglage('x', 'Från vänster')}
          {reglage('y', 'Uppifrån')}
        </div>
        {punkt && (
          <button type="button" className="link" onClick={() => spara(null)}>
            Ta bort punkten
          </button>
        )}
      </div>
    </details>
  )
}
