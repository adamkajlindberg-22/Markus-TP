import { fileURLToPath } from 'node:url'
import { bildlager } from '../lib/hink.ts'
import { serverklient } from '../lib/serverklient.ts'
import { medDatabas } from './databas.ts'
import { kopiera } from './kopior.ts'

/** Säkerhetskopierar databasen och de uppladdade bilderna till mappen kopior/, eller till mappen du anger. */
const mapp = process.argv[2] ?? fileURLToPath(new URL('../kopior', import.meta.url))

await medDatabas(async (db) => {
  const { namn, rader, bilder, trasiga } = await kopiera(db, bildlager(serverklient()), mapp)
  console.log(`Kopian ${namn} är klar med ${rader} rader och ${bilder} bilder.\nDen ligger i ${mapp} och innehåller personuppgifter, så förvara den krypterat.`)
  if (trasiga.length) console.error(`De här äldre kopiorna går inte att läsa: ${trasiga.join(', ')}`)
}, { hellre: 'KOPIA_DATABAS' }).catch((fel: Error) => {
  console.error(`Det gick inte. ${fel.message}`)
  process.exitCode = 1
})
