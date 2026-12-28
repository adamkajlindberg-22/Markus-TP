import type { Koppling } from './hem-sql.ts'

/** Jobben ska köras var femte minut. Efter så lång tystnad har något gått fel. */
const FOR_LANGE = "interval '20 minutes'"

export const slaPuls = (db: Koppling) =>
  db.query('insert into intern.puls (senast) values (now()) on conflict (bara_en) do update set senast = excluded.senast')

/** Sant om de schemalagda jobben har körts nyligen. */
export const slarPulsen = async (db: Koppling): Promise<boolean> =>
  (await db.query(`select exists (select from intern.puls where senast > now() - ${FOR_LANGE}) as ja`)).rows[0].ja
