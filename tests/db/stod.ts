import { readFile } from 'node:fs/promises'
import { Client } from 'pg'
import { importera, lasDatafiler, migrera } from '../../scripts/databas.ts'

const BAS = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@127.0.0.1:54329/markus'

/** En tom databas med alla tabeller. Den försvinner när testerna är klara. */
export async function tillfalligDatabas(namn: string) {
  const databas = `test_${namn}_${process.pid}`
  const admin = new Client({ connectionString: BAS })
  await admin.connect()
  await admin.query(`create database ${databas}`)
  const url = new URL(BAS)
  url.pathname = `/${databas}`
  const db = new Client({ connectionString: url.href })
  await db.connect()
  // Rollerna delas av hela servern och måste finnas innan inloggningsschemat ger dem rättigheter.
  await db.query(await readFile(new URL('../../supabase/lokal/roller.sql', import.meta.url), 'utf8'))
  await db.query(await readFile(new URL('../../supabase/lokal/auth-for-test.sql', import.meta.url), 'utf8'))
  await migrera(db, { lokalaRoller: true })
  return {
    db,
    stang: async () => {
      await db.end()
      await admin.query(`drop database if exists ${databas}`)
      await admin.end()
    },
  }
}

export const fyllMedHem = async (db: Client) => importera(db, await lasDatafiler())

/** En koppling till i samma databas, för att prova två saker samtidigt. */
export async function nyKoppling(db: Client) {
  const { host, port, user, database } = db
  const ny = new Client({ host, port, user, database })
  await ny.connect()
  return ny
}
