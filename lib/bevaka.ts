import { mejlaResten } from './anmalan-sql.ts'
import { skickaBevakningar } from './bevakning-sql.ts'
import { med } from './databas.ts'
import { gallra } from './gallring-sql.ts'
import { hamtaHem } from './hamta.ts'
import { arDagsAttHamta, stangAvbrutna } from './hamtning-sql.ts'
import { korAlla, type Jobb } from './jobb-sql.ts'
import { KORTAST, nyckelnDuger } from './jobbnyckel.ts'
import { larma } from './larm.ts'
import { mejlaBevakning, mejlaHamtfel, mejlaMarkus } from './post.ts'
import { stadaRum } from './sveprum-sql.ts'

const FEM_MINUTER = 5 * 60 * 1000

async function skickaVantande() {
  const { skickade, fel } = await med((db) => mejlaResten(db, mejlaMarkus))
  if (skickade) console.log(`Skickade ${skickade} anmälningar som väntade`)
  for (const f of fel) larma('En anmälan väntar fortfarande på att mejlas', f)
}

/** Till andra än Markus skickas inget förrän någon aktivt har slagit på det. */
async function mejlaNyaHem() {
  if (process.env.SKICKA_BEVAKNINGAR !== 'ja') return
  const { skickade, fel } = await med((db) => skickaBevakningar(db, mejlaBevakning))
  if (skickade) console.log(`Mejlade nya hem till ${skickade} personer`)
  for (const f of fel) larma('Ett mejl om nya hem väntar på att skickas', f)
}

async function raderaGammalt() {
  const { anmalningar, konton } = await med(async (db) => {
    await stadaRum(db)
    return gallra(db)
  })
  if (anmalningar || konton) console.log(`Raderade ${anmalningar} gamla anmälningar och ${konton} konton som inte används`)
}

async function skotHamtningen() {
  await stangAvbrutna(med, mejlaHamtfel)
  if (process.env.HAMTA_HEM !== 'ja') return
  if (await med(arDagsAttHamta)) console.log('Hämtning från Mäklarringen:', await hamtaHem())
}

const JOBB: Jobb[] = [
  ['Det gick inte att leta efter anmälningar som väntar', skickaVantande],
  ['Det gick inte att leta efter nya hem att mejla om', mejlaNyaHem],
  ['Gamla uppgifter gick inte att radera', raderaGammalt],
  ['Det gick inte att se om det är dags att hämta hem', skotHamtningen],
]

/** Jobben låser det de arbetar med, så det gör inget om två varv råkar köras samtidigt eller om ett uteblir. */
export const korJobben = () => korAlla(med, JOBB)

/**
 * Körs direkt när servern startar och sedan var femte minut. Med CRON_SECRET satt anropas /api/jobb utifrån i
 * stället. Det behövs när servern somnar mellan besöken, som hos Vercel.
 */
export function borjaBevaka() {
  if (nyckelnDuger()) return
  if (process.env.CRON_SECRET) larma(`CRON_SECRET är för kort. Den behöver minst ${KORTAST} tecken, så /api/jobb är stängd och servern kör jobben själv.`)
  void korJobben()
  setInterval(() => void korJobben(), FEM_MINUTER).unref()
}
