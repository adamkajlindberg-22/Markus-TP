'use client'
import { andra, useMinne } from './minnet'

type Props = { slug: string; etikett: string; exempel: string; rader?: number }

/** Besökarens egna ord om ett hem. Sparas medan man skriver. */
export function Anteckning({ slug, etikett, exempel, rader }: Props) {
  const text = useMinne().notes[slug] ?? ''
  return (
    <textarea
      aria-label={etikett}
      rows={rader}
      maxLength={8000}
      placeholder={exempel}
      value={text}
      onChange={(e) => {
        const nytt = e.target.value
        andra((m) => ({ ...m, notes: { ...m.notes, [slug]: nytt } }))
      }}
    />
  )
}
