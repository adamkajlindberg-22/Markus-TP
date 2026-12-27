import { mejlaResten } from './anmalan-sql.ts'
import { med } from './databas.ts'
import { mejlaMarkus } from './post.ts'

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

/** Skickar anmälningar som inte kom iväg, direkt när servern startar och sedan var femte minut. */
export function borjaSkickaOm() {
  void skickaVantande()
  setInterval(() => void skickaVantande(), FEM_MINUTER).unref()
}
