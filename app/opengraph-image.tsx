import { ILLUSTRATION_KALLA } from '@/lib/bildkalla.ts'
import { STORLEK, delningsbild } from '@/lib/delningsbild'

export const alt = 'Hitta hem i Täby med någon som växt upp här. Markus Lindhé, Mäklarringen Täby.'
export const size = STORLEK
export const contentType = 'image/png'

export default function Bild() {
  return delningsbild({
    rubrik: 'Hitta hem i Täby med någon som växt upp här',
    rader: [],
    bild: { fil: '/bilder/taby-park-skymning.webp', typ: 'foto', alt: '', bredd: 1126, hojd: 619 },
    bildtext: ILLUSTRATION_KALLA,
  })
}
