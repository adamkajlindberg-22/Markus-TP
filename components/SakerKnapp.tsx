'use client'
import { useEffect, useState } from 'react'

type Props = { text: string; fraga: string; dolt?: string; klass?: string; gor: () => Promise<unknown> }

/** Raderar först vid ett andra tryck inom sex sekunder, så att ett feltryck inte tar bort något. */
export function SakerKnapp({ text, fraga, dolt, klass = 'link', gor }: Props) {
  const [saker, setSaker] = useState(false)
  const [pagar, setPagar] = useState(false)
  useEffect(() => {
    if (!saker || pagar) return
    const t = setTimeout(() => setSaker(false), 6000)
    return () => clearTimeout(t)
  }, [saker, pagar])

  async function tryck() {
    if (pagar) return
    if (!saker) return setSaker(true)
    setPagar(true)
    await gor()
    setPagar(false)
    setSaker(false)
  }
  return (
    <button type="button" className={klass} aria-disabled={pagar || undefined} onClick={tryck}>
      <span aria-live="polite">{saker ? fraga : text}</span>
      {dolt && <span className="sr"> {dolt}</span>}
    </button>
  )
}
