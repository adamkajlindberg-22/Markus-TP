import { med } from '@/lib/databas.ts'
import { lasJson, svara } from '@/lib/http.ts'
import { larma } from '@/lib/larm.ts'
import { minRumsnyckel, rumsnyckel } from '@/lib/rumskaka.ts'
import { KODEN, gaMed, lamnaRum, oppnaRum, svepaIRum, type Rumsvar } from '@/lib/sveprum-sql.ts'

type Props = { params: Promise<{ kod: string }> }

const BORTA: Rumsvar = { lage: 'borta' }

async function forsok(gor: () => Promise<Response>) {
  try {
    return await gor()
  } catch (fel) {
    larma('Sveprummet gick inte att nå', fel)
    return svara({ fel: 'Det gick inte att nå rummet just nu.' }, 503)
  }
}

export const GET = (_: Request, { params }: Props) =>
  forsok(async () => {
    const { kod } = await params
    const nyckel = await rumsnyckel()
    return svara(KODEN.test(kod) ? await med((db) => oppnaRum(db, kod, nyckel)) : BORTA)
  })

/** `{ gor: 'med' }`, `{ gor: 'svep', hem, d }` där d är y, n eller null för att ångra, eller `{ gor: 'lamna' }`. */
export async function POST(req: Request, { params }: Props) {
  const data = await lasJson(req)
  if (data instanceof Response) return data
  return forsok(async () => {
    const { kod } = await params
    if (!KODEN.test(kod)) return svara(BORTA)
    if (data.gor === 'med') {
      const nyckel = await minRumsnyckel()
      return svara(await med((db) => gaMed(db, kod, nyckel)))
    }
    const nyckel = await rumsnyckel()
    if (data.gor === 'lamna') {
      if (nyckel) await med((db) => lamnaRum(db, kod, nyckel))
      return svara({})
    }
    const { hem, d } = data
    if (data.gor !== 'svep' || typeof hem !== 'string' || !(d === 'y' || d === 'n' || d === null)) return svara({ fel: 'Fel format.' }, 400)
    return svara(await med((db) => (nyckel ? svepaIRum(db, kod, nyckel, hem, d) : oppnaRum(db, kod, null))))
  })
}
