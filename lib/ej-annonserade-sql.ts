import type { Dolt, NyttDolt } from './ej-annonserade.ts'
import { iso, somBesokare, type Koppling } from './hem-sql.ts'
import { som } from './som.ts'

const KOLUMNER = `u.id, u.omrade, u.boendeform, u.rum::float8 as rum, u.boarea::float8 as boarea, u.pris_fran as "prisFran"`

/** Hem som säljaren har godkänt att vi visar, lästa med besökarens behörighet. */
export const doldaHem = (db: Koppling) => somBesokare<Dolt>(db, `select ${KOLUMNER} from unlisted_homes u order by u.skapad desc`)

export type MittDolda = Dolt & { egetNamn: string; synlig: boolean; /** När säljarens godkännande intygades. */ godkant: string | null }

/** Alla hem som inte annonseras, med mäklarens egna namn. */
export const mina = (db: Koppling, vem: string): Promise<MittDolda[]> =>
  som(db, vem, async () => {
    const { rows } = await db.query(
      `select ${KOLUMNER}, coalesce(n.eget_namn, '') as "egetNamn", u.synlig, ${iso('u.saljaren_godkant')} as godkant
       from unlisted_homes u left join unlisted_home_notes n on n.unlisted_home_id = u.id
       where (select intern.ar_agent()) order by u.skapad desc`,
    )
    return rows
  })

/** Lägger till, eller ändrar när `id` finns med. Null om hemmet inte finns. */
export const sparaDolt = (db: Koppling, vem: string, d: NyttDolt, id?: string): Promise<string | null> =>
  som(db, vem, async () => {
    const varden = [d.omrade, d.boendeform, d.rum, d.boarea, d.prisFran, d.synlig, d.godkant]
    const { rows } = id
      ? await db.query(
          `update unlisted_homes set omrade = $1, boendeform = $2, rum = $3, boarea = $4, pris_fran = $5, synlig = $6,
             saljaren_godkant = case when $7 then coalesce(saljaren_godkant, now()) end where id = $8 and (select intern.ar_agent()) returning id`,
          [...varden, id],
        )
      : await db.query(
          `insert into unlisted_homes (omrade, boendeform, rum, boarea, pris_fran, synlig, saljaren_godkant)
           values ($1, $2, $3, $4, $5, $6, case when $7 then now() end) returning id`,
          varden,
        )
    if (!rows[0]) return null
    await db.query(
      `insert into unlisted_home_notes (unlisted_home_id, eget_namn) values ($1, $2)
       on conflict (unlisted_home_id) do update set eget_namn = excluded.eget_namn`,
      [rows[0].id, d.egetNamn],
    )
    return rows[0].id
  })

export const raderaDolt = (db: Koppling, vem: string, id: string): Promise<boolean> =>
  som(db, vem, async () => (await db.query('delete from unlisted_homes where id = $1 returning id', [id])).rows.length > 0)
