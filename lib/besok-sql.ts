import { innanforGransen } from './grans.ts'
import type { Koppling } from './hem-sql.ts'
import { som } from './som.ts'

/** Fler än så här i minuten på samma hem är knappast människor. */
const HOGST_I_MINUTEN = 100
const I_DAG = "(now() at time zone 'Europe/Stockholm')::date"

/**
 * Räknar upp dagens besök på ett hem. Inget om besökaren sparas. `konto` kommer från en kaka som vem som helst
 * kan ändra, och används bara för att mäklarens egna besök inte ska räknas.
 */
export async function raknaBesok(db: Koppling, slug: string, konto: string | null): Promise<void> {
  const { rows } = await db.query(
    `select id from public.listings where slug = $1 and publicerad <= now()
       and not exists (select from public.profiles where id = $2 and roll = 'agent')`,
    [slug, konto],
  )
  if (!rows[0] || !(await innanforGransen(db, 'besok', rows[0].id, HOGST_I_MINUTEN, '1 minute'))) return
  await db.query(
    `insert into public.listing_visits as b (listing_id, dag, antal) values ($1, ${I_DAG}, 1)
     on conflict (listing_id, dag) do update set antal = b.antal + 1`,
    [rows[0].id],
  )
}

export type Hembesok = { id: string; titel: string; tillagg: string | null; vecka: number; manad: number; totalt: number }
export type Besok = {
  /** Alla publicerade hem, det mest besökta den senaste månaden först. */
  hem: Hembesok[]
  /** De senaste 30 dagarna för alla hem tillsammans, äldst först. */
  dagar: { dag: string; antal: number }[]
  /** Första dagen med ett räknat besök, eller null. */
  sedan: string | null
}

export const besoken = (db: Koppling, vem: string): Promise<Besok> =>
  som(db, vem, async () => {
    const hem = await db.query(
      `select l.id, l.titel, l.tillagg,
         coalesce(sum(b.antal) filter (where b.dag > ${I_DAG} - 7), 0)::int as vecka,
         coalesce(sum(b.antal) filter (where b.dag > ${I_DAG} - 30), 0)::int as manad,
         coalesce(sum(b.antal), 0)::int as totalt
       from listings l left join listing_visits b on b.listing_id = l.id
       where l.publicerad <= now() and (select intern.ar_agent())
       group by l.id order by manad desc, totalt desc, l.ordning, l.kallordning`,
    )
    const dagar = await db.query(
      `select to_char(d, 'YYYY-MM-DD') as dag, coalesce((select sum(antal) from listing_visits where dag = d::date), 0)::int as antal
       from generate_series(${I_DAG} - 29, ${I_DAG}, interval '1 day') d order by d`,
    )
    const sedan = await db.query("select to_char(min(dag), 'YYYY-MM-DD') as sedan from listing_visits")
    return { hem: hem.rows, dagar: dagar.rows, sedan: sedan.rows[0].sedan }
  })
