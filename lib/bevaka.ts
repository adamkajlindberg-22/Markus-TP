import { mejlaResten } from './anmalan-sql.ts'
import { skickaBevakningar } from './bevakning-sql.ts'
import { med } from './databas.ts'
import { hamtaHem } from './hamta.ts'
import { arDagsAttHamta, stangAvbrutna } from './hamtning-sql.ts'
import { mejlaBevakning, mejlaHamtfel, mejlaMarkus } from './post.ts'
import { stadaRum } from './sveprum-sql.ts'

const FEM_MINUTER = 5 * 60 * 1000

async function skickaVantande() {
  try {
    const { skickade, fel } = await med((db) => mejlaResten(db, mejlaMarkus))
    if (skickade) console.log(`Skickade ${skickade} anmälningar som väntade`)
    for (const f of fel) console.error('En anmälan väntar fortfarande på att mejlas', f)
  } catch (fel) {
    console.error('Det gick inte att leta efter anmälningar som väntar', fel)
  }
}

/** Till andra än Markus skickas inget förrän någon aktivt har slagit på det. */
async function mejlaNyaHem() {
  if (process.env.SKICKA_BEVAKNINGAR !== 'ja') return
  try {
    const { skickade, fel } = await med((db) => skickaBevakningar(db, mejlaBevakning))
    if (skickade) console.log(`Mejlade nya hem till ${skickade} personer`)
    for (const f of fel) console.error('Ett mejl om nya hem väntar på att skickas', f)
  } catch (fel) {
    console.error('Det gick inte att leta efter nya hem att mejla om', fel)
  }
}

async function stada() {
  try {
    await med(stadaRum)
  } catch (fel) {
    console.error('Gamla sveprum gick inte att städa bort', fel)
  }
}

async function skotHamtningen() {
  await stangAvbrutna(med, mejlaHamtfel)
  if (process.env.HAMTA_HEM !== 'ja') return
  try {
    if (await med(arDagsAttHamta)) console.log('Hämtning från Mäklarringen:', await hamtaHem())
  } catch (fel) {
    console.error('Det gick inte att se om det är dags att hämta hem', fel)
  }
}

/**
 * Körs direkt när servern startar och sedan var femte minut. Skickar anmälningar som inte kom iväg och
 * mejlar nya hem till dem som bevakar. Hämtar också hem från Mäklarringen när det är dags. De två senare måste slås på.
 */
export function borjaBevaka() {
  const varv = () => {
    void skickaVantande()
    void skotHamtningen()
    void mejlaNyaHem()
    void stada()
  }
  varv()
  setInterval(varv, FEM_MINUTER).unref()
}
