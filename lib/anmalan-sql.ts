import type { Anmalan, SparadAnmalan } from './anmalan.ts'
import type { Koppling } from './hem-sql.ts'

export type Skicka = (a: SparadAnmalan) => Promise<void>

/** Sparar anmälan. Samma id en gång till ändrar ingenting. Har kontot hunnit raderas sparas den utan koppling. */
export async function sparaAnmalan(db: Koppling, a: Anmalan, anvandare: string | null) {
  await db.query(
    `insert into public.leads (id, typ, listing_id, user_id, namn, epost, telefon, meddelande, samtycke)
     values ($1, $2, (select id from public.listings where slug = $3 and publicerad <= now()),
       (select id from auth.users where id = $4), $5, $6, $7, $8, now())
     on conflict (id) do nothing`,
    [a.id, a.typ, a.hem, anvandare, a.namn, a.epost, a.telefon, a.meddelande],
  )
}

/**
 * Mejlar en sparad anmälan om det inte redan är gjort. Raden är låst så länge, så två försök
 * samtidigt ger ett mejl. Går det fel står anmälan kvar som oskickad.
 *
 * Skickas den redan av någon annan väntar anropet in hur det gick, så att svaret till besökaren
 * stämmer. Med `hoppaOver` lämnas den i stället åt den andra.
 */
export async function mejlaAnmalan(db: Koppling, id: string, skicka: Skicka, hoppaOver = false): Promise<boolean> {
  await db.query('begin')
  try {
    const { rows } = await db.query(
      `select a.id, a.typ, h.titel as hem, h.slug, a.namn, a.epost, a.telefon, a.meddelande, a.skapad
       from public.leads a left join public.listings h on h.id = a.listing_id
       where a.id = $1 and a.mejlad is null for update of a ${hoppaOver ? 'skip locked' : ''}`,
      [id],
    )
    if (rows[0]) {
      await skicka(rows[0])
      await db.query('update public.leads set mejlad = now() where id = $1', [id])
    }
    await db.query('commit')
    return rows.length > 0
  } catch (fel) {
    await db.query('rollback')
    throw fel
  }
}

/**
 * Skickar anmälningar som inte kom iväg första gången. En som inte går att skicka stoppar inte de
 * andra, men efter tre fel i samma omgång är det mejltjänsten som strular och då får det vänta.
 */
export async function mejlaResten(db: Koppling, skicka: Skicka) {
  const { rows } = await db.query('select id from public.leads where mejlad is null order by skapad desc limit 20')
  const svar = { skickade: 0, fel: [] as unknown[] }
  for (const { id } of rows) {
    try {
      if (await mejlaAnmalan(db, id, skicka, true)) svar.skickade++
    } catch (fel) {
      if (svar.fel.push(fel) === 3) break
    }
  }
  return svar
}
