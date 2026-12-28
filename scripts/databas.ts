import { readFile, readdir } from 'node:fs/promises'
import type { Client } from 'pg'
import type { Bild, Status } from '../lib/typer.ts'

const rot = new URL('../', import.meta.url)

type HemIFil = {
  kall_id: string
  slug: string
  titel: string
  tillagg: string | null
  gatuadress: string | null
  omrade: string
  status: Status
  boendeform: string
  pris: number | null
  fran_pris: boolean
  rum: number | null
  boarea: number | null
  biarea: number | null
  tomt: number | null
  avgift: number | null
  avgift_kommentar: string | null
  drift: number | null
  hyrkop: boolean
  rubrik: string | null
  beskrivning: string[]
  hojdpunkter: string[]
  medmaklare: string | null
  annonslank: string
  hus: string | null
  ordning: number
  kallordning: number
  visa_kalkyl: boolean
  bildnotis: string | null
  egenskaper: string[]
  bilder: Bild[]
}

type HusIFil = { slug: string; form: string; nal_x: number; nal_y: number; lage_ungefarligt: boolean; ordning: number }

export type Datafiler = {
  /** `kontrollerad` är dagen då uppgifterna stämdes av mot Mäklarringen, ÅÅÅÅ-MM-DD. */
  hem: { kontrollerad: string; hem: HemIFil[] }
  hus: { hus: HusIFil[] }
}

export async function lasDatafiler(): Promise<Datafiler> {
  const las = async (namn: string) => JSON.parse(await readFile(new URL(`data/${namn}`, rot), 'utf8'))
  return { hem: await las('hem.json'), hus: await las('hus.json') }
}

async function iTransaktion(db: Client, arbete: () => Promise<void>) {
  await db.query('begin')
  try {
    await arbete()
    await db.query('commit')
  } catch (fel) {
    await db.query('rollback')
    throw fel
  }
}

/** Kör de migreringar som inte redan är körda. Används för vanlig Postgres, i Supabase sköter deras CLI det. */
export async function migrera(db: Client, { lokalaRoller }: { lokalaRoller: boolean }): Promise<string[]> {
  if (lokalaRoller) await db.query(await readFile(new URL('supabase/lokal/roller.sql', rot), 'utf8'))
  await db.query('create schema if not exists lokal')
  await db.query('create table if not exists lokal.migreringar (namn text primary key, kord timestamptz not null default now())')
  const klara = new Set((await db.query('select namn from lokal.migreringar')).rows.map((r) => r.namn))
  const mapp = new URL('supabase/migrations/', rot)
  const nya = (await readdir(mapp)).filter((f) => f.endsWith('.sql') && !klara.has(f)).sort()
  for (const namn of nya) {
    await iTransaktion(db, async () => {
      await db.query(await readFile(new URL(namn, mapp), 'utf8'))
      await db.query('insert into lokal.migreringar (namn) values ($1)', [namn])
    })
  }
  return nya
}

const HEMFALT = [
  'kall_id', 'slug', 'titel', 'tillagg', 'gatuadress', 'omrade', 'status', 'boendeform', 'pris', 'fran_pris', 'rum',
  'boarea', 'biarea', 'tomt', 'avgift', 'avgift_kommentar', 'drift', 'hyrkop', 'rubrik', 'beskrivning', 'hojdpunkter',
  'medmaklare', 'annonslank', 'ordning', 'kallordning', 'visa_kalkyl', 'bildnotis',
] as const satisfies readonly (keyof HemIFil)[]

/** Adressen till hemmets sida ändras aldrig, annars slutar delade länkar att fungera. */
const ANDRAS = [...HEMFALT.filter((f) => f !== 'kall_id' && f !== 'slug'), 'building_id'] as const

/**
 * Ett nytt hem publiceras direkt. Finns det redan uppdateras uppgifterna, men aldrig om det är publicerat,
 * aldrig det som mäklaren har ändrat själv och aldrig om databasens uppgifter är nyare än filens.
 */
const HEM_SQL = `
  insert into public.listings as l (${HEMFALT.join(', ')}, building_id, senast_synkad, publicerad)
  values (${HEMFALT.map((_, i) => `$${i + 1}`).join(', ')},
    (select id from public.buildings where slug = $${HEMFALT.length + 1}),
    ($${HEMFALT.length + 2}::date + time '12:00') at time zone 'Europe/Stockholm',
    now())
  on conflict (kall_id) do update set
    ${ANDRAS.map((f) => `${f} = case when '${f}' = any (l.egna) then l.${f} else excluded.${f} end`).join(', ')},
    senast_synkad = excluded.senast_synkad
  where l.senast_synkad <= excluded.senast_synkad
  returning id, egna`

/**
 * Läser in datafilerna. Går att köra hur många gånger som helst: hemmen känns igen på Mäklarringens
 * objekt-id. Allt sker i en transaktion, så ett fel ändrar ingenting. Hem som saknas i filen ligger kvar.
 */
export async function importera(db: Client, { hem, hus }: Datafiler) {
  await iTransaktion(db, async () => {
    for (const b of hus.hus) {
      await db.query(
        `insert into public.buildings (slug, form, nal_x, nal_y, lage_ungefarligt, ordning) values ($1, $2, $3, $4, $5, $6)
         on conflict (slug) do update set form = excluded.form, nal_x = excluded.nal_x, nal_y = excluded.nal_y,
           lage_ungefarligt = excluded.lage_ungefarligt, ordning = excluded.ordning`,
        [b.slug, b.form, b.nal_x, b.nal_y, b.lage_ungefarligt, b.ordning],
      )
    }
    for (const h of hem.hem) {
      if (h.hus && !hus.hus.some((b) => b.slug === h.hus)) throw new Error(`${h.slug} pekar på ett okänt hus: ${h.hus}`)
      const { rows } = await db.query(HEM_SQL, [...HEMFALT.map((f) => h[f]), h.hus, hem.kontrollerad])
      if (!rows[0]) continue
      const { id, egna } = rows[0] as { id: string; egna: string[] }

      // Har hemmet fått bilder i den egna lagringen är de bättre än filens små.
      const { rows: stora } = await db.query("select from public.listing_images where listing_id = $1 and fil like '/bilder/egna/%' limit 1", [id])
      if (!egna.includes('bilder') && !stora.length) {
        await db.query('delete from public.listing_images where listing_id = $1', [id])
        const raknare = { foto: 0, planritning: 0 }
        for (const b of h.bilder) {
          await db.query(
            'insert into public.listing_images (listing_id, typ, ordning, fil, alt_text, bredd, hojd) values ($1, $2, $3, $4, $5, $6, $7)',
            [id, b.typ, ++raknare[b.typ], b.fil, b.alt, b.bredd, b.hojd],
          )
        }
      }
      if (egna.includes('egenskaper')) continue
      for (const [i, egenskap] of h.egenskaper.entries()) {
        await db.query(
          `insert into public.listing_features (listing_id, egenskap, ordning) values ($1, $2, $3)
           on conflict (listing_id, egenskap) do update set ordning = excluded.ordning`,
          [id, egenskap, i + 1],
        )
      }
      await db.query('delete from public.listing_features where listing_id = $1 and egenskap <> all ($2)', [id, h.egenskaper])
    }
  })
  return { hem: hem.hem.length, hus: hus.hus.length }
}

/** Öppnar databasen i DATABASE_URL, kör arbetet och stänger. För kommandona i package.json. */
export async function medDatabas(arbete: (db: Client, url: URL) => Promise<void>, { hellre }: { hellre?: string } = {}) {
  const { Client } = await import('pg')
  try {
    process.loadEnvFile(new URL('.env', rot))
  } catch {
    // Utan .env används miljövariabler som redan är satta.
  }
  // Vissa kommandon behöver en annan väg till samma databas. Finns den inte används den vanliga.
  const adress = (hellre && process.env[hellre]) || process.env.DATABASE_URL
  if (!adress) {
    console.error('DATABASE_URL saknas. Kopiera .env.example till .env och fyll i den.')
    process.exit(1)
  }
  const db = new Client({ connectionString: adress })
  await db.connect()
  try {
    await arbete(db, new URL(adress))
  } finally {
    await db.end()
  }
}
