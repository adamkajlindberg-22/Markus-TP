import { resolve } from 'node:path'
import { bildlager } from '../lib/hink.ts'
import { serverklient } from '../lib/serverklient.ts'
import { medDatabas } from './databas.ts'
import { aterstall } from './kopior.ts'

/** Fyller en ny, tom databas från en säkerhetskopia. Rör aldrig en databas som redan har innehåll. */
const kopia = process.argv[2]
if (!kopia) {
  console.error('Skriv så här: npm run kopia:aterstall -- kopior/2027-01-10T08-00-00-000Z')
  process.exit(1)
}

await medDatabas(async (db, { hostname, pathname }) => {
  console.log(`Återställer till databasen ${pathname.slice(1)} på ${hostname}.`)
  const { rader, bilder } = await aterstall(db, bildlager(serverklient()), resolve(kopia))
  console.log(`Klart. ${rader} rader och ${bilder} bilder är tillbaka, och antalet stämmer i varje tabell.`)
}, { hellre: 'KOPIA_DATABAS' }).catch((fel: Error) => {
  console.error(`Det gick inte. ${fel.message}`)
  process.exitCode = 1
})
