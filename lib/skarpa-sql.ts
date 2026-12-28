import { ILLUSTRATION } from './bildkalla.ts'
import { forminska } from './forminska.ts'
import type { Koppling } from './hem-sql.ts'
import type { Kallhem } from './hamtning.ts'
import { avtryck, narmast } from './skarpa.ts'
import type { Bild } from './typer.ts'

export type Skarpkalla = {
  hamta: () => Promise<Kallhem[]>
  /** Bilden hos Mäklarringen i full storlek. Null om just den saknas. */
  original: (url: string) => Promise<Buffer | null>
  /** En bild som sidan visar i dag. */
  las: (fil: string) => Promise<Buffer>
  /** Lägger den stora i sidans egen lagring och svarar med adressen. */
  spara: (hem: string, data: Buffer) => Promise<string>
  taBort: (filer: string[]) => Promise<void>
}
type Med = <T>(arbete: (db: Koppling) => Promise<T>) => Promise<T>
type Rad = { id: string; hem: string; kall_id: string; typ: Bild['typ']; fil: string; bredd: number; punkter: boolean }

const SAMTIDIGT = 4

/** Bilderna som följde med prototypen. Det som mäklaren själv har laddat upp rörs aldrig. */
const SMA_SQL = `
  select i.id, l.id as hem, l.kall_id, i.typ, i.fil, i.bredd,
    i.typ = 'planritning' and exists (select from listing_images f where f.listing_id = l.id and f.plan_x is not null) as punkter
  from listing_images i join listings l on l.id = i.listing_id
  where l.kall_id is not null and i.fil like '/bilder/hem/%' and i.fil <> $1
  order by l.ordning, i.typ, i.ordning`

/**
 * Byter de små bilderna mot originalen hos Mäklarringen. Raden är densamma, så text, rum och ordning ligger kvar.
 * Ett hem i taget: går något fel är de hem som redan är klara klara, och kommandot kan köras igen.
 */
export async function bytTillSkarpa(med: Med, kalla: Skarpkalla): Promise<{ bytta: number; kvar: number }> {
  const sma: Rad[] = await med(async (db) => (await db.query(SMA_SQL, [ILLUSTRATION])).rows)
  const svar = { bytta: 0, kvar: 0 }
  for (const h of sma.length ? await kalla.hamta() : []) {
    const mina = sma.filter((b) => b.kall_id === h.kallId)
    if (mina.length) svar.bytta += await bytHem(med, kalla, h, mina)
  }
  svar.kvar = sma.length - svar.bytta
  return svar
}

async function bytHem(med: Med, kalla: Skarpkalla, h: Kallhem, sma: Rad[]): Promise<number> {
  const stora: { id: string; typ: Bild['typ']; data: Buffer; avtryck: Buffer }[] = []
  const attLasa = h.bilder.filter((b) => sma.some((s) => s.typ === b.typ))
  for (let i = 0; i < attLasa.length; i += SAMTIDIGT) {
    const nu = attLasa.slice(i, i + SAMTIDIGT).map(async ({ id, url, typ }) => {
      const data = await kalla.original(url)
      return data && { id, typ, data, avtryck: await avtryck(data, typ) }
    })
    stora.push(...(await Promise.all(nu)).filter((b) => b !== null))
  }

  const alla: { id: string; typ: Bild['typ']; fil: string }[] = await med(
    async (db) => (await db.query('select id, typ, fil from listing_images where listing_id = $1', [sma[0]!.hem])).rows,
  )
  const visade = new Map<string, { typ: Bild['typ']; avtryck: Buffer }>()
  for (const b of alla) visade.set(b.id, { typ: b.typ, avtryck: await avtryck(await kalla.las(b.fil), b.typ) })

  const uppladdade: string[] = []
  const nya: { rad: Rad; fil: string; bredd: number; hojd: number }[] = []
  const anvanda = new Set<string>()
  try {
    for (const rad of sma.filter((s) => !s.punkter)) {
      const kandidater = stora.filter((s) => s.typ === rad.typ && !anvanda.has(s.id))
      const min = visade.get(rad.id)
      const andra = [...visade].filter(([id, b]) => id !== rad.id && b.typ === rad.typ).map(([, b]) => b.avtryck)
      const id = min && narmast(min.avtryck, kandidater, rad.typ, andra)
      const bild = id && (await forminska(stora.find((s) => s.id === id)!.data))
      if (!bild || bild.bredd <= rad.bredd) continue
      anvanda.add(id)
      const fil = await kalla.spara(rad.hem, bild.data)
      uppladdade.push(fil)
      nya.push({ rad, fil, bredd: bild.bredd, hojd: bild.hojd })
    }
    // En fråga per hem, så att sidan aldrig visar ett halvt byte. Har mäklaren hunnit byta bild själv gäller den.
    const bytta: string[] = await med(async (db) =>
      (
        await db.query(
          `update listing_images i set fil = ny.fil, bredd = ny.bredd, hojd = ny.hojd
           from unnest($1::uuid[], $2::text[], $3::text[], $4::int[], $5::int[]) ny (id, forut, fil, bredd, hojd)
           where i.id = ny.id and i.fil = ny.forut returning i.fil`,
          [nya.map((n) => n.rad.id), nya.map((n) => n.rad.fil), nya.map((n) => n.fil), nya.map((n) => n.bredd), nya.map((n) => n.hojd)],
        )
      ).rows.map((r) => r.fil),
    )
    await kalla.taBort(uppladdade.filter((f) => !bytta.includes(f)))
    return bytta.length
  } catch (fel) {
    await kalla.taBort(uppladdade)
    throw fel
  }
}
