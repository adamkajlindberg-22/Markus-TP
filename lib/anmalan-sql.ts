import type { Anmalan, SparadAnmalan } from './anmalan.ts'
import type { Koppling } from './hem-sql.ts'

export type Skicka = (a: SparadAnmalan) => Promise<void>

/**
 * Sparar anmälan. Samma id en gång till ändrar ingenting. Har kontot hunnit raderas sparas den utan koppling.
 * Visningen är låst under tiden, så den sista platsen går bara till en. Den som rättar sin anmälan behåller sin
 * plats om id:t på ett tidigare försök följer med. Mejladressen räcker inte, för då kunde vem som helst prova sig
 * fram till vilka som har bokat. Svarar 'full' när platserna är slut
 * och 'borta' när tiden inte längre går att välja. Då sparas inget, så att besökaren kan välja en annan.
 */
export async function sparaAnmalan(db: Koppling, a: Anmalan, anvandare: string | null): Promise<'sparad' | 'full' | 'borta'> {
  await db.query('begin')
  try {
    const svar = await sparaIOppen(db, a, anvandare)
    await db.query('commit')
    return svar
  } catch (fel) {
    await db.query('rollback')
    throw fel
  }
}

async function sparaIOppen(db: Koppling, a: Anmalan, anvandare: string | null) {
  if (a.visning) {
    if ((await db.query('select 1 from public.leads where id = $1', [a.id])).rows.length) return 'sparad'
    const { rows } = await db.query(
      `select 1 from public.viewings v join public.listings l on l.id = v.listing_id
       where v.id = $1 and l.slug = $2 and l.publicerad <= now() and l.status <> 'sald' and v.dold is null and v.slut > now() for update of v`,
      [a.visning, a.hem],
    )
    if (!rows.length) return 'borta'
    const plats = await db.query(
      'select intern.fullbokad($1) and not exists (select from public.leads where viewing_id = $1 and id = any ($2::uuid[])) as slut',
      [a.visning, a.rattar],
    )
    if (plats.rows[0].slut) return 'full'
  }
  await db.query(
    `insert into public.leads (id, typ, listing_id, user_id, namn, epost, telefon, meddelande, viewing_id, visning, samtycke)
     values ($1, $2, (select id from public.listings where slug = $3 and publicerad <= now()),
       (select id from auth.users where id = $4), $5, $6, $7, $8, $9, (select start from public.viewings where id = $9), now())
     on conflict (id) do nothing`,
    [a.id, a.typ, a.hem, anvandare, a.namn, a.epost, a.telefon, a.meddelande, a.visning],
  )
  return 'sparad'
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
      `select a.id, a.typ, h.titel as hem, h.slug, a.namn, a.epost, a.telefon, a.meddelande, a.visning, a.skapad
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
