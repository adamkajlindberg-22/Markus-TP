'use client'
import { Anteckning } from './Anteckning'
import { useMinne } from './minnet'

export const SkrivUt = () => (
  <button type="button" className="btn" onClick={() => print()}>
    Skriv ut
  </button>
)

/** Anteckningarna om hemmet. På skärmen går de att ändra, på pappret får de rader att skriva svaren på. */
export function Fragor({ slug }: { slug: string }) {
  const text = useMinne().notes[slug] ?? ''
  return (
    <>
      <div className="skarm">
        <Anteckning slug={slug} etikett="Dina frågor till visningen" exempel="Vad vill du fråga Markus om?" rader={6} />
        <p className="note">Det är samma text som i dina anteckningar om hemmet.</p>
      </div>
      <div className="papper">
        {text && <p>{text}</p>}
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
    </>
  )
}
