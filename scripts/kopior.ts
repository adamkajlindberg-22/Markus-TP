import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import type { Client } from 'pg'
import { DAGAR } from '../lib/gallring.ts'
import { EGNA } from '../lib/hink.ts'

const kor = promisify(execFile)

/** Platsen där de uppladdade bilderna ligger, i drift Supabase. */
export type Bildlager = {
  hamta: (namn: string) => Promise<Buffer | null>
  lagg: (namn: string, data: Buffer) => Promise<void>
}

type Innehall = {
  gjord: string
  sql: { sha256: string }
  /** Antal rader i varje tabell. */
  tabeller: Record<string, number>
  /** Alla kolumner med typ, för att se att databasen som fylls är av samma version. */
  kolumner: string[]
  bilder: { namn: string; sha256: string }[]
}

/** Räknar försök och jobbens livstecken. Behövs inte i en kopia, och det första kommer från nätadresser. */
const UTAN = ['intern.forsok', 'intern.puls']
const KOPIA = /^\d{4}-\d\d-\d\dT[\d-]+Z$/
const PABORJAD = '.paborjad-'

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex')

/** Går något fel startas inget mer, och felet kastas först när det som redan pågår är klart. */
async function fyraITaget<T>(lista: T[], gor: (x: T) => Promise<unknown>) {
  const ko = [...lista]
  const fel: unknown[] = []
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (ko.length && !fel.length) await gor(ko.shift()!).catch((f) => fel.push(f))
  }))
  if (fel.length) throw fel[0]
}

/** Lösenordet lämnas i miljön, så att det inte syns i datorns lista över program. */
const miljo = (db: Client) => ({
  ...process.env,
  PGHOST: db.host, PGPORT: String(db.port), PGUSER: db.user, PGDATABASE: db.database,
  ...(db.password && { PGPASSWORD: db.password }),
  ...(db.ssl && { PGSSLMODE: 'require' }),
})

async function tabellerna(db: Client): Promise<string[]> {
  const { rows } = await db.query(
    `select schemaname || '.' || tablename as t from pg_tables
     where schemaname in ('public', 'intern') or (schemaname = 'auth' and tablename in ('users', 'identities')) order by 1`,
  )
  return rows.map(({ t }) => t).filter((t) => !UTAN.includes(t))
}

async function antalRader(db: Client): Promise<Record<string, number>> {
  const ut: Record<string, number> = {}
  for (const t of await tabellerna(db)) ut[t] = (await db.query(`select count(*)::int as n from ${t}`)).rows[0].n
  return ut
}

const kolumnerna = async (db: Client): Promise<string[]> =>
  (await db.query(
    `select table_schema || '.' || table_name || '.' || column_name || ' ' || udt_name as k
     from information_schema.columns where table_schema in ('public', 'intern') order by 1`,
  )).rows.map(({ k }) => k)

const summa = (tabeller: Record<string, number>) => Object.values(tabeller).reduce((s, n) => s + n, 0)

/** Allt läses från samma ögonblick, så att en ändring mitt i aldrig ger en kopia som inte går ihop. */
async function skrivDatabas(db: Client, fil: string): Promise<Omit<Innehall, 'gjord' | 'bilder'> & { bilder: string[] }> {
  await db.query('begin transaction isolation level repeatable read, read only')
  try {
    const { rows: [{ ogonblick }] } = await db.query('select pg_export_snapshot() as ogonblick')
    await kor('pg_dump', [
      '--data-only', '--no-owner', '--no-privileges', `--snapshot=${ogonblick}`, `--file=${fil}`,
      '--table=public.*', '--table=intern.*', '--table=auth.users', '--table=auth.identities',
      ...UTAN.map((t) => `--exclude-table=${t}`),
    ], { env: miljo(db) })
    const { rows } = await db.query('select distinct substr(fil, $2) as namn from public.listing_images where fil like $1 order by 1', [`${EGNA}%`, EGNA.length + 1])
    return {
      sql: { sha256: sha256(await readFile(fil)) },
      tabeller: await antalRader(db),
      kolumner: await kolumnerna(db),
      bilder: rows.map(({ namn }) => namn),
    }
  } finally {
    await db.query('rollback')
  }
}

const finns = (fil: string) => access(fil).then(() => true, () => false)
const lasInnehall = async (mapp: string): Promise<Innehall> => JSON.parse(await readFile(join(mapp, 'innehall.json'), 'utf8'))

/**
 * Lägger en ny kopia av databasen och de uppladdade bilderna i `mapp`. Bilderna ändras aldrig, så de delas av alla
 * kopior och hämtas bara en gång. Kopior som är äldre än 30 dagar tas bort när den nya är klar.
 */
export async function kopiera(db: Client, lager: Bildlager, mapp: string, nu = new Date()) {
  const namn = nu.toISOString().replace(/[:.]/g, '-')
  const har = join(mapp, PABORJAD + namn)
  await mkdir(har, { recursive: true, mode: 0o700 })
  try {
    const fil = join(har, 'databas.sql')
    await writeFile(fil, '', { mode: 0o600 })
    const { bilder: namnen, ...databas } = await skrivDatabas(db, fil)
    const { kanda, trasiga } = await tidigare(mapp)
    const bilder: Innehall['bilder'] = []
    await fyraITaget(namnen, async (bild) => {
      if (!/^[\w-]+\/[\w-]+\.webp$/.test(bild)) throw new Error(`Bilden ${bild} har ett oväntat namn.`)
      const dit = join(mapp, 'bilder', bild)
      let data: Buffer | null = await readFile(dit).catch(() => null)
      // En fil som ingen tidigare kopia känner igen kan vara skadad eller halvfärdig.
      if (!data || kanda.get(bild) !== sha256(data)) {
        data = await lager.hamta(bild)
        if (!data) throw new Error(`Bilden ${bild} gick inte att hämta.`)
        await mkdir(dirname(dit), { recursive: true, mode: 0o700 })
        await writeFile(`${dit}.ny`, data, { mode: 0o600 })
        await rename(`${dit}.ny`, dit)
      }
      bilder.push({ namn: bild, sha256: sha256(data) })
    })
    const innehall: Innehall = { gjord: nu.toISOString(), ...databas, bilder }
    await writeFile(join(har, 'innehall.json'), JSON.stringify(innehall, null, 1), { mode: 0o600 })
    await rename(har, join(mapp, namn))
    await rensa(mapp, nu)
    return { namn, rader: summa(innehall.tabeller), bilder: bilder.length, trasiga: trasiga.filter((t) => tiden(t) >= gransen(nu)) }
  } catch (fel) {
    await rm(har, { recursive: true, force: true })
    throw fel
  }
}

/** Tiden står i namnet, så att den går att läsa även när kopian är skadad. "2027-01-10T08-00-00-000Z" */
const tiden = (namn: string) => Date.parse(namn.replace(/T(\d\d)-(\d\d)-(\d\d)-/, 'T$1:$2:$3.'))
const gransen = (nu: Date) => nu.getTime() - DAGAR.kopia * 24 * 60 * 60 * 1000

/** Bilderna i de kopior som finns, och namnen på de kopior som inte går att läsa. */
async function tidigare(mapp: string) {
  const kanda = new Map<string, string>()
  const trasiga: string[] = []
  for (const namn of (await readdir(mapp)).filter((n) => KOPIA.test(n))) {
    const innehall = await lasInnehall(join(mapp, namn)).catch(() => null)
    if (innehall) for (const b of innehall.bilder) kanda.set(b.namn, b.sha256)
    else trasiga.push(namn)
  }
  return { kanda, trasiga }
}

/** Tar bara bort det som `kopiera` själv har skrivit. */
async function rensa(mapp: string, nu: Date) {
  for (const namn of await readdir(mapp)) {
    if (namn.startsWith(PABORJAD) || (KOPIA.test(namn) && tiden(namn) < gransen(nu))) await rm(join(mapp, namn), { recursive: true })
  }
  const { kanda } = await tidigare(mapp)
  if (!(await finns(join(mapp, 'bilder')))) return
  for (const fil of await readdir(join(mapp, 'bilder'), { recursive: true })) {
    if (/\.webp(\.ny)?$/.test(fil) && !kanda.has(fil.replaceAll('\\', '/'))) await rm(join(mapp, 'bilder', fil))
  }
}

/**
 * Lägger tillbaka en kopia i en ny, tom databas där migreringarna är körda. Allt kontrolleras innan något ändras,
 * och databasen fylls i en enda transaktion.
 */
export async function aterstall(db: Client, lager: Bildlager, kopia: string) {
  const innehall = await lasInnehall(kopia)
  const fil = join(kopia, 'databas.sql')
  if (sha256(await readFile(fil)) !== innehall.sql.sha256) throw new Error('Filen databas.sql är skadad. Välj en annan kopia.')
  const bildfil = (namn: string) => join(dirname(kopia), 'bilder', namn)
  await fyraITaget(innehall.bilder, async ({ namn, sha256: ratt }) => {
    if (sha256(await readFile(bildfil(namn))) !== ratt) throw new Error(`Bilden ${namn} är skadad. Välj en annan kopia.`)
  })
  const kolumner = await kolumnerna(db)
  const skiljer = [...new Set([...kolumner, ...innehall.kolumner])].filter((k) => !kolumner.includes(k) || !innehall.kolumner.includes(k))
  if (!kolumner.length) throw new Error('Databasen saknar tabeller. Kör migreringarna först.')
  if (skiljer.length) {
    const fler = skiljer.length > 5 ? ` och ${skiljer.length - 5} till` : ''
    throw new Error(`Databasens tabeller är inte av samma version som kopian. Det här skiljer: ${skiljer.slice(0, 5).join(', ')}${fler}`)
  }
  const redan = Object.entries(await antalRader(db)).filter(([, n]) => n)
  if (redan.length) throw new Error(`Databasen är inte tom: ${redan.map(([t, n]) => `${t} (${n})`).join(', ')}. Återställ till en ny databas.`)

  await fyraITaget(innehall.bilder, async ({ namn }) => lager.lagg(namn, await readFile(bildfil(namn))))
  // Kopplingarna mellan tabellerna kontrolleras inte medan de fylls, eftersom ordningen annars spelar roll.
  await kor('psql', [
    '--no-psqlrc', '--quiet', '--single-transaction', '--set=ON_ERROR_STOP=1', '--output=/dev/null',
    '--command=set session_replication_role = replica', `--file=${fil}`,
  ], { env: miljo(db) })
  const nu = await antalRader(db)
  const fel = Object.keys(innehall.tabeller).filter((t) => nu[t] !== innehall.tabeller[t])
  if (fel.length) throw new Error(`Antalet rader stämmer inte efteråt i ${fel.join(', ')}. Använd inte databasen.`)
  return { rader: summa(nu), bilder: innehall.bilder.length }
}
