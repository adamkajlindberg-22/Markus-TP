import sharp from 'sharp'
import type { Bild } from './typer.ts'

type Typ = Bild['typ']
/** En grov miniatyr av bilden som färgvärden. Samma bild ger nästan samma värden oavsett storlek och kvalitet. */
export type Avtryck = Buffer

const RUTOR = { width: 36, height: 24 }
/**
 * Så mycket får två avtryck skilja i medel, av 255. Ett foto är beskuret på lite olika sätt i de två storlekarna.
 * En planritning måste vara samma fil, för annars kan den stora sakna något som den lilla visar.
 */
const HOGST: Record<Typ, number> = { foto: 20, planritning: 6 }

export async function avtryck(bild: Buffer, typ: Typ): Promise<Avtryck> {
  const liten = sharp(bild).rotate().flatten({ background: '#fff' }).resize(300, 300, { fit: 'inside' }).toColourspace('srgb')
  // Den vita ramen runt en planritning är olika bred i de två storlekarna.
  const utsnitt = typ === 'foto' ? liten : sharp(await liten.png().toBuffer()).trim({ background: '#fff', threshold: 40 })
  return sharp(await utsnitt.png().toBuffer())
    .resize({ ...RUTOR, fit: typ === 'foto' ? 'cover' : 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer()
}

const skillnad = (a: Avtryck, b: Avtryck) => a.reduce((summa, v, i) => summa + Math.abs(v - b[i]!), 0) / a.length

/**
 * Id för den bild som är samma motiv, eller null om ingen är tillräckligt lik. `andra` är hemmets övriga bilder. Liknar
 * den stora någon av dem mer hör den dit, till exempel när två hus är nästan lika och det enas original saknas.
 */
export function narmast(liten: Avtryck, stora: { id: string; avtryck: Avtryck }[], typ: Typ, andra: Avtryck[] = []): string | null {
  const [bast] = stora.map((s) => ({ ...s, hur: skillnad(liten, s.avtryck) })).sort((a, b) => a.hur - b.hur)
  if (!bast || bast.hur > HOGST[typ] || andra.some((a) => skillnad(a, bast.avtryck) <= bast.hur)) return null
  return bast.id
}
