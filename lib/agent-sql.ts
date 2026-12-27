import type { Koppling } from './hem-sql.ts'

const KONTO = "(select id from auth.users where lower(email) = lower(btrim($1)) and email_confirmed_at is not null)"

/** Ger mäklarrollen till ett konto som redan har loggat in. Falskt om det inte finns något sådant konto. */
export async function gorTillAgent(db: Koppling, epost: string): Promise<boolean> {
  const { rows } = await db.query(
    `insert into public.profiles (id, roll) select id, 'agent' from ${KONTO} k
     on conflict (id) do update set roll = 'agent' returning id`,
    [epost],
  )
  return rows.length > 0
}

export async function taBortAgent(db: Koppling, epost: string): Promise<boolean> {
  const { rows } = await db.query(`update public.profiles set roll = 'besokare' where id in ${KONTO} returning id`, [epost])
  return rows.length > 0
}
