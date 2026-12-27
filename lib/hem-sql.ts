import type { Bild, Foto, Hem, Hus } from './typer.ts'

/** Det som behövs av en databaskoppling. Både pg.Client och en lånad koppling ur en pool passar. */
export type Koppling = { query(sql: string, varden?: unknown[]): Promise<{ rows: any[] }> }

/**
 * Läser med samma behörighet som en besökare. Då är det databasen som avgör vad som är
 * publicerat, och en miss i koden kan inte visa ett opublicerat hem.
 */
export async function somBesokare<T>(db: Koppling, sql: string): Promise<T[]> {
  await db.query('begin read only')
  try {
    await db.query('set local role anon')
    const { rows } = await db.query(sql)
    await db.query('commit')
    return rows
  } catch (fel) {
    await db.query('rollback')
    throw fel
  }
}

export const iso = (kolumn: string) => `to_char(${kolumn} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`

/** Uppgifterna som hemmets sida visar. Används också av mäklarens vy. */
export const HEMKOLUMNER = `l.slug, l.titel, l.tillagg, l.gatuadress, l.omrade, l.status, l.boendeform,
    l.pris, l.fran_pris as "franPris", l.rum::float8 as rum, l.boarea::float8 as boarea,
    l.biarea::float8 as biarea, l.tomt, l.avgift, l.avgift_kommentar as "avgiftKommentar",
    l.drift, l.hyrkop, l.rubrik, l.beskrivning, l.hojdpunkter, l.medmaklare, l.annonslank,
    l.bildnotis, l.visa_kalkyl as "visaKalkyl", b.slug as hus, l.ordning, l.kallordning,
    to_char(l.senast_synkad at time zone 'Europe/Stockholm', 'YYYY-MM-DD') as synkad,
    array(select egenskap from listing_features f where f.listing_id = l.id order by f.ordning) as egenskaper`

const HEM_SQL = `
  select ${HEMKOLUMNER},
    coalesce((
      select json_agg(json_build_object('id', v.id, 'start', ${iso('v.start')}, 'slut', ${iso('v.slut')},
        'fullbokad', intern.fullbokad(v.id)) order by v.start)
      from viewings v where v.listing_id = l.id and v.slut > now()
    ), '[]') as visningar,
    coalesce((
      select json_agg(json_build_object('fil', i.fil, 'typ', i.typ, 'alt', i.alt_text, 'bredd', i.bredd, 'hojd', i.hojd, 'rum', i.rum,
        'punkt', case when i.plan_x is not null then json_build_object('x', i.plan_x, 'y', i.plan_y) end)
        order by i.typ, i.ordning)
      from listing_images i where i.listing_id = l.id
    ), '[]') as bilder
  from listings l
  left join buildings b on b.id = l.building_id
  order by l.ordning, l.kallordning`

const HUS_SQL = `
  select slug, form, nal_x as "nalX", nal_y as "nalY", lage_ungefarligt as "lageUngefarligt"
  from buildings order by ordning`

/** Bara fotona på hemmets egen sida behöver rummet och punkten på planritningen. */
const baraBild = (b: Bild | Foto | null): Bild | null => b && { fil: b.fil, typ: b.typ, alt: b.alt, bredd: b.bredd, hojd: b.hojd }

export async function lasHem(db: Koppling): Promise<Hem[]> {
  const rader = await somBesokare<Omit<Hem, 'foton' | 'planritning' | 'bild'> & { bilder: (Bild | Foto)[] }>(db, HEM_SQL)
  return rader.map(({ bilder, ...h }) => {
    const foton = bilder.filter((b): b is Foto => b.typ === 'foto')
    const planritning = baraBild(bilder.find((b) => b.typ === 'planritning') ?? null)
    return { ...h, foton, planritning, bild: baraBild(foton[0] ?? planritning) }
  })
}

export const lasHus = (db: Koppling) => somBesokare<Hus>(db, HUS_SQL)
