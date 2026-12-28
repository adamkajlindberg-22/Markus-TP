import { after } from 'next/server'
import { taBortFiler } from '@/lib/bildlager.ts'
import { med } from '@/lib/databas.ts'
import { raderaDolt, sparaDolt } from '@/lib/ej-annonserade-sql.ts'
import { lasDolt } from '@/lib/ej-annonserade.ts'
import { hamtaHem } from '@/lib/hamta.ts'
import { arUuid, lasJson, svara } from '@/lib/http.ts'
import { larma } from '@/lib/larm.ts'
import {
  foljKallan, laggTillHem, ordnaBilder, publicera, raderaAnmalan, raderaBild, raderaHem, sparaBild, sparaHem, sparaPunkt, sparaVisning,
  svaraOmSaknat, sattAnmalningsstatus, taBortVisning, type Anmalningsstatus, type Svar,
} from '@/lib/maklare-sql.ts'
import { FALT, RUM, lasFalt, lasVisning, type Formular, type Hemfalt } from '@/lib/maklare.ts'
import { svenskTid } from '@/lib/tid.ts'
import { kravMaklareApi } from '@/lib/vakt.ts'
import { visaAndringen } from '@/lib/visa-andringen.ts'

/** Hämtningen fortsätter efter svaret och kan ta flera minuter. */
export const maxDuration = 600

type Data = Record<string, unknown>

const RATTA = 'Något behöver rättas.'
const BORTA = 'Det finns inte längre. Ladda om sidan.'
const KROCK = 'En nyare uppgift har sparats sedan du öppnade sidan. Titta på de markerade fälten och spara igen.'
const fel = (text: string, falt?: object) => svara({ fel: text, falt }, 400)
const klart = (gick: boolean) => (gick ? svara({}) : svara({ fel: BORTA }, 404))
const text = (v: unknown, hogst: number) => (typeof v === 'string' ? v.trim().slice(0, hogst) : '')

/** Det som stod i formuläret innan mäklaren ändrade. Jämförs bara, så formatet behöver inte prövas närmare. */
const lasFran = (v: unknown): Partial<Formular> =>
  Object.fromEntries(Object.entries(typeof v === 'object' && v ? v : {}).filter(([k]) => FALT.includes(k as keyof Hemfalt)))

/** Uppdrag som inte gäller något som redan finns. */
const UTAN_ID = ['nytt', 'hamta', 'dolt']

/** Varje uppdrag kontrollerar sina egna uppgifter. Behörigheten prövas både här nedanför och i databasen. */
const UPPDRAG: Record<string, (vem: string, d: Data, id: string) => Promise<Response>> = {
  async nytt(vem, d) {
    const { titel = '', omrade = '', boendeform = '', status = 'snart' } = d
    const last = lasFalt({ titel, omrade, boendeform, status })
    if ('fel' in last) return fel(RATTA, last.fel)
    const { falt } = last
    return svara({ id: await med((db) => laggTillHem(db, vem, falt as Pick<Hemfalt, 'titel' | 'omrade' | 'boendeform' | 'status'>)) })
  },
  async spara(vem, d, id) {
    const last = lasFalt(typeof d.falt === 'object' && d.falt ? (d.falt as Data) : {})
    if ('fel' in last) return fel(RATTA, last.fel)
    if (!Object.keys(last.falt).length) return fel('Det finns inget att spara.')
    const svar = await med((db) => sparaHem(db, vem, id, last.falt, lasFran(d.fran)))
    return svar === 'krock' ? svara({ fel: KROCK, krock: true }, 409) : klart(svar)
  },
  async folj(vem, d, id) {
    const falt = [...FALT, 'bilder' as const].find((k) => k === d.falt)
    return falt ? klart(await med((db) => foljKallan(db, vem, id, falt))) : fel(RATTA)
  },
  /** Hämtningen tar en stund, så svaret går i väg direkt och sidan frågar sedan hur det gick. */
  async hamta() {
    after(async () => {
      const svar = await hamtaHem()
      if (typeof svar === 'object' && !('fel' in svar)) visaAndringen()
    })
    return svara({})
  },
  /** Efter en uppladdning: bara att hämta sidans uppgifter på nytt. */
  uppdatera: async () => svara({}),
  publicera: async (vem, d, id) => klart(await med((db) => publicera(db, vem, id, d.pa === true))),
  async radera(vem, _, id) {
    const filer = await med((db) => raderaHem(db, vem, id))
    if (!filer) return svara({ fel: 'Hemmet går inte att radera, eftersom någon har sparat det eller hört av sig om det. Dölj det i stället.' }, 409)
    await taBortFiler(filer)
    return svara({})
  },
  async saknas(vem, d, id) {
    const svar = (['sald', 'dolj', 'behall'] satisfies Svar[]).find((x) => x === d.svar)
    return svar ? klart(await med((db) => svaraOmSaknat(db, vem, id, svar))) : fel(RATTA)
  },
  async bild(vem, d, id) {
    const nytt = { ...('rum' in d && { rum: text(d.rum, 40) }), ...('egen' in d && { egen: text(d.egen, 300) }) }
    if (nytt.rum && !RUM.includes(nytt.rum)) return fel('Välj ett rum i listan.')
    return klart(await med((db) => sparaBild(db, vem, id, nytt)))
  },
  async punkt(vem, { x, y }, id) {
    const inom = (n: unknown): n is number => typeof n === 'number' && n >= 0 && n <= 100
    const punkt = inom(x) && inom(y) ? { x, y } : null
    if (!punkt && !(x === null && y === null)) return fel(RATTA)
    return klart(await med((db) => sparaPunkt(db, vem, id, punkt)))
  },
  async bildordning(vem, d, id) {
    const ids = Array.isArray(d.ids) && d.ids.length <= 200 && d.ids.every(arUuid) ? (d.ids as string[]) : null
    return ids ? klart(await med((db) => ordnaBilder(db, vem, id, ids))) : fel(RATTA)
  },
  async bildradera(vem, _, id) {
    const fil = await med((db) => raderaBild(db, vem, id))
    if (fil) await taBortFiler([fil])
    return klart(fil !== null)
  },
  async visning(vem, d, id) {
    const last = lasVisning(d, svenskTid(new Date().toISOString()).dag)
    if ('fel' in last) return fel(RATTA, last.fel)
    const visning = arUuid(d.visning) ? d.visning : undefined
    const sparad = await med((db) => sparaVisning(db, vem, id, last.visning, visning))
    return sparad ? svara({ id: sparad }) : fel(RATTA, { fran: 'Det finns redan en visning som börjar då.' })
  },
  /** Ett hem som inte annonseras. Utan id läggs ett nytt till. */
  async dolt(vem, d) {
    const last = lasDolt(d)
    if ('fel' in last) return fel(RATTA, last.fel)
    if (d.id !== undefined && !arUuid(d.id)) return fel('Fel format.')
    const { id } = d
    const sparat = await med((db) => sparaDolt(db, vem, last.dolt, id))
    return sparat ? svara({ id: sparat }) : klart(false)
  },
  doltradera: async (vem, _, id) => klart(await med((db) => raderaDolt(db, vem, id))),
  visningradera: async (vem, _, id) => klart(await med((db) => taBortVisning(db, vem, id))),
  async anmalan(vem, d, id) {
    const status = (['ny', 'kontaktad', 'klar'] satisfies Anmalningsstatus[]).find((x) => x === d.status)
    return status ? klart(await med((db) => sattAnmalningsstatus(db, vem, id, status))) : fel(RATTA)
  },
  anmalanradera: async (vem, _, id) => klart(await med((db) => raderaAnmalan(db, vem, id))),
}

/** Allt mäklaren gör går hit: `{ gor, id, ... }`. Ändringar syns på sidan direkt. */
export async function POST(req: Request) {
  const data = await lasJson(req)
  if (data instanceof Response) return data
  try {
    const vem = await kravMaklareApi()
    if (vem instanceof Response) return vem
    const gor = typeof data.gor === 'string' && Object.hasOwn(UPPDRAG, data.gor) ? data.gor : null
    if (!gor || (!UTAN_ID.includes(gor) && !arUuid(data.id))) return fel('Fel format.')
    const svar = await UPPDRAG[gor]!(vem, data, String(data.id))
    // En anmälan kan höra till en visning med begränsat antal platser, så även den påverkar sidan.
    if (svar.ok) visaAndringen()
    return svar
  } catch (orsak) {
    larma('Mäklarens ändring gick inte att spara', orsak)
    return svara({ fel: 'Det gick inte att spara just nu.' }, 503)
  }
}
