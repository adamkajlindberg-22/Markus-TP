import { gorTillAgent, taBortAgent } from '../lib/agent-sql.ts'
import { medDatabas } from './databas.ts'

const [val, epost] = process.argv.slice(2)
if (!epost || !['ge', 'ta-bort'].includes(val!)) {
  console.error('Skriv så här: npm run maklare -- ge namn@example.se\nTa tillbaka:  npm run maklare -- ta-bort namn@example.se')
  process.exit(1)
}

await medDatabas(async (db) => {
  if (await (val === 'ge' ? gorTillAgent : taBortAgent)(db, epost)) {
    console.log(val === 'ge' ? `${epost} når nu /admin.` : `${epost} når inte längre /admin.`)
  } else {
    console.error(`Det finns inget konto för ${epost}. Logga in på sidan med adressen en gång och kör sedan kommandot igen.`)
    process.exitCode = 1
  }
})
