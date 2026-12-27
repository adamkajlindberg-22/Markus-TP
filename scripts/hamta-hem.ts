import { medDatabas } from './databas.ts'

// Databasen öppnas bara för att läsa in .env och se att adressen stämmer.
await medDatabas(async () => {})
const { hamtaHem } = await import('../lib/hamta.ts')
const svar = await hamtaHem()
if (svar === 'pagar') console.log('En annan hämtning pågår redan.')
else if ('fel' in svar) {
  console.error(`Hämtningen misslyckades: ${svar.fel}\nInget har ändrats.`)
  process.exitCode = 1
} else console.log(`Klart. Nya utkast: ${svar.nya}. Ändrade hem: ${svar.andrade}. Hem som saknas hos Mäklarringen: ${svar.saknade}.`)
process.exit()
