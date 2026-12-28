import { BAS } from './testversion.ts'

/** Mappen med de skarpa bilderna i testversionen. `npm run testversion` lägger varje bild där i alla bredder. */
export const SKARPA = '/bilder/skarpa/'
export const BREDDER = [640, 1080, 1600] as const

export const medBredd = (fil: string, bredd: number) => fil.replace(/\.webp$/, `-${bredd}.webp`)

/** I testversionen finns ingen server som förminskar bilder, så storlekarna är gjorda i förväg. */
export default function bildadress({ src, width }: { src: string; width: number }) {
  if (!src.startsWith(SKARPA)) return BAS + src
  return BAS + medBredd(src, BREDDER.find((b) => b >= width) ?? BREDDER[BREDDER.length - 1]!)
}
