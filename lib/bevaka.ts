import { mejlaResten } from './anmalan-sql.ts'
import { med } from './databas.ts'
import { hamtaHem } from './hamta.ts'
import { arDagsAttHamta, stangAvbrutna } from './hamtning-sql.ts'
import { mejlaHamtfel, mejlaMarkus } from './post.ts'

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
 * hämtar hem från Mäklarringen när det är dags, om det är påslaget.
 */
export function borjaBevaka() {
  const varv = () => {
    void skickaVantande()
    void skotHamtningen()
  }
  varv()
  setInterval(varv, FEM_MINUTER).unref()
}
