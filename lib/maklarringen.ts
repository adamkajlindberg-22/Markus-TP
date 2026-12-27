import { Hamtfel, type Kallbild, type Kallfalt, type Kallhem } from './hamtning.ts'
import { MAKLARRINGEN, MEJL } from './kontakt.ts'
import { stada, stycken } from './maklare.ts'
import { svenskTid } from './tid.ts'
import type { Status } from './typer.ts'

const SAJT = 'https://www.maklarringen.se'
const BILDER = 'https://api.maklarringen.se/images/'
const NY_FORM = 'Mäklarringens sida är byggd på ett annat sätt än förut.'
const SVARADE_INTE = 'Mäklarringens sida svarade inte.'

type Post = Record<string, unknown>
const arPost = (v: unknown): v is Post => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown) => (typeof v === 'string' && stada(v)) || undefined
const tal = (v: unknown, decimaler = 0) => (typeof v === 'number' && v > 0 ? Math.round(v * 10 ** decimaler) / 10 ** decimaler : undefined)

function poster(v: unknown): Post[] {
  if (!Array.isArray(v) || !v.every(arPost)) throw new Hamtfel(NY_FORM)
  return v
}

/** Mäklarringens sidor bär med sig sina uppgifter i en egen ruta, som är stadigare att läsa än själva utseendet. */
function lasData(html: string, typ: string): Post {
  const ruta = /<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s.exec(html)?.[1]
  try {
    const { pageType, pageData } = JSON.parse(ruta ?? '').props.pageProps
    if (pageType === typ && arPost(pageData)) return pageData
  } catch {
    // Samma svar som när rutan har fel innehåll.
  }
  throw new Hamtfel(NY_FORM)
}

type Adress = Pick<Kallhem, 'kallId' | 'lank'>

export function tolkaLista(html: string): Adress[] {
  const data = lasData(html, 'BrokerPage')
  if (data.EmailAddress !== MEJL) throw new Hamtfel('Sidan som svarade var någon annans än Markus.')
  const objekt = poster(data.Objects)
  if (objekt.length !== data.ObjectsCount) throw new Hamtfel(`Sidan visade bara ${objekt.length} av ${String(data.ObjectsCount)} hem.`)
  const lankar = [...html.matchAll(/href="(\/maklare\/[\w/-]+)"/g)].map((m) => m[1]!)
  return objekt.map(({ _id }) => {
    if (typeof _id !== 'string') throw new Hamtfel(NY_FORM)
    const kallId = _id.toLowerCase()
    const lank = lankar.find((l) => l.endsWith(`-${kallId}`))
    if (!lank) throw new Hamtfel(`Hemmet ${kallId} saknade länk.`)
    return { kallId, lank: SAJT + lank }
  })
}

/** Nyproduktion visas som egen status. En status som inte finns här, till exempel Reserverad, ändrar inget på sidan. */
function status(kod: unknown, nybyggt: boolean): Status | undefined {
  if (['4', '10', '16', '22'].includes(String(kod))) return 'sald'
  if (['2', '3', '11', '12', '17'].includes(String(kod)) && nybyggt) return 'ny'
  return ({ 2: 'snart', 3: 'salu', 11: 'snart', 17: 'snart' } as Record<string, Status>)[String(kod)]
}

/** Boendeformen står i hemmets adress, till exempel /maklare/taby/bostadsratt/… */
const FORMER: Record<string, string> = {
  bostadsratt: 'Bostadsrätt', agarlagenhet: 'Ägarlägenhet', villa: 'Villa', radhus: 'Radhus', kedjehus: 'Kedjehus', parhus: 'Parhus',
  fritidshus: 'Fritidshus', tomt: 'Tomt', projekt: 'Nybyggnadsprojekt',
}

/** "PARKALLÉN 3B, VÅN 2/4" blir "Parkallén 3B, vån 2/4". Text som redan har små bokstäver lämnas som den är. */
const utanVersaler = (s: string | undefined) =>
  s && !/\p{Ll}/u.test(s)
    ? s
        .toLowerCase()
        .replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase())
        .replace(/\d\p{L}(?!\p{L})/gu, (x) => x.toUpperCase())
        .replaceAll('Vån ', 'vån ')
    : s

const svenska = (v: unknown) => (Array.isArray(v) ? v.filter(arPost).find((x) => x.language === 'sv')?.value : undefined)

const arPlanritning = (b: Post) => /^planritning/i.test(text(b.Category) ?? '') || /^planritning/i.test(text(b.Text) ?? '')

/** Läser ett hem. Bara det som sidan behöver plockas ut, för i Mäklarringens uppgifter finns också namn på besökare. */
export function tolkaHem(html: string, adress: Adress, nu = new Date()): Kallhem {
  const d = lasData(html, 'ObjectPresentationPage')
  const titel = utanVersaler(text(d.StreetAddress))
  if (String(d.VitecId).toLowerCase() !== adress.kallId || !titel) throw new Hamtfel(`Sidan för hemmet ${adress.kallId} visade något annat.`)

  const oversikt = arPost(d.AccordionsData) && Array.isArray(d.AccordionsData.SmallOverview) ? d.AccordionsData.SmallOverview.filter(arPost) : []
  const iOversikten = (namn: string) => oversikt.find((x) => x.title === namn && x.text)?.text
  const bilder = poster(d.Images)
    .filter((b) => b.ShowImageOnInternet === true)
    .sort((a, b) => Number(a.OrderNumber) - Number(b.OrderNumber))
  const rader = String(svenska(d.LongSaleDescription) || svenska(d.ShortSaleDescription) || '').split('\n')
  const arPunkt = (rad: string) => /^\s*\+/.test(rad)
  const hojdpunkter = rader.filter(arPunkt).flatMap((rad) => stada(rad.replace('+', '')) || [])
  const beskrivning = stycken(rader.filter((rad) => !arPunkt(rad)).join('\n'))

  const falt: { [K in keyof Kallfalt]: Kallfalt[K] | undefined } = {
    titel,
    omrade: utanVersaler(text(d.AreaName)),
    boendeform: FORMER[new URL(adress.lank).pathname.split('/')[3] ?? ''],
    status: status(d.Status, d.NewConstruction === true),
    pris: tal(d.Price),
    franPris: text(d.PriceText)?.toLowerCase() === 'från',
    rum: tal(d.Rooms, 1),
    boarea: tal(d.LivingSpace, 1),
    biarea: tal(iOversikten('Biarea'), 1),
    tomt: tal(iOversikten('Tomtarea')),
    avgift: tal(d.MonthlyFee),
    drift: tal(d.SumOperationCost),
    hyrkop: d.LeasePurchase === true,
    rubrik: text(svenska(d.SaleHeadline)),
    beskrivning: beskrivning.length ? beskrivning : undefined,
    hojdpunkter: hojdpunkter.length ? hojdpunkter : undefined,
    // Mäklarringen skriver själv "AI Styling" eller "AI - Skymning" vid bilderna det gäller.
    bildnotis: bilder.some((b) => /^AI\b/.test(text(b.Text) ?? '')) ? 'Minst en bild är bearbetad med AI.' : undefined,
  }
  return {
    ...adress,
    falt: Object.fromEntries(Object.entries(falt).filter(([, v]) => v !== undefined)),
    bilder: bilder.map((b): Kallbild => ({ id: String(b._key), url: String(b.Url), typ: arPlanritning(b) ? 'planritning' : 'foto' })),
    visningar: visningar(poster(d.Viewings), nu),
  }
}

/**
 * Tiderna är märkta som UTC men är svensk tid. Mäklarringens egen sida stryker också märkningen. En visning
 * som börjar och slutar samtidigt saknar klockslag och går inte att visa som en tid.
 */
function visningar(alla: Post[], nu: Date): Kallhem['visningar'] {
  const { dag, kl } = svenskTid(nu.toISOString())
  return alla
    .filter((v) => v.showOnInternet === true)
    .map((v) => ({ id: String(v.id), start: String(v.startTime).slice(0, 16), slut: String(v.endTime).slice(0, 16) }))
    .filter((v) => v.start !== v.slut && v.slut > `${dag}T${kl}`)
}

const vanta = (ms: number) => new Promise((klart) => setTimeout(klart, ms))

/** Läser listan och sedan ett hem i taget, med paus emellan för att inte belasta Mäklarringens sida. */
export async function lasHemmen(hamta: (url: string) => Promise<string> = hamtaSida, paus = 500): Promise<Kallhem[]> {
  const hem: Kallhem[] = []
  for (const adress of tolkaLista(await hamta(`${MAKLARRINGEN}?numberOfResults=200`))) {
    await vanta(paus)
    hem.push(tolkaHem(await hamta(adress.lank), adress))
  }
  return hem
}

const MAX_BYTE = 40_000_000

/** Provar en gång till vid ett tillfälligt fel. */
async function anropa(url: string, omtag = 1): Promise<Response> {
  try {
    const svar = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; hemsidans-hamtning/1.0)' } })
    if (svar.status < 500) return svar
    await svar.body?.cancel()
  } catch (fel) {
    if (!omtag) console.error('Mäklarringen gick inte att nå', url, fel)
  }
  if (!omtag) throw new Hamtfel(SVARADE_INTE)
  await vanta(2000)
  return anropa(url, omtag - 1)
}

async function lasSvar(svar: Response): Promise<Buffer> {
  const delar: Uint8Array[] = []
  let langd = 0
  try {
    for await (const del of svar.body ?? []) {
      langd += del.length
      if (langd > MAX_BYTE) throw new Hamtfel('Mäklarringens sida skickade för mycket på en gång.')
      delar.push(del)
    }
  } catch (fel) {
    throw fel instanceof Hamtfel ? fel : new Hamtfel('Svaret från Mäklarringens sida avbröts.')
  }
  return Buffer.concat(delar)
}

export async function hamtaSida(url: string): Promise<string> {
  const svar = await anropa(url)
  if (!svar.ok || new URL(svar.url).origin !== SAJT) throw new Hamtfel(`${SVARADE_INTE.slice(0, -1)} som den ska (${svar.status}).`)
  return (await lasSvar(svar)).toString('utf8')
}

/** Null om just den bilden saknas. Svarar bildservern inte alls stoppas hela hämtningen och provas igen senare. */
export async function lasKallbild(url: string): Promise<Buffer | null> {
  if (!url.startsWith(BILDER)) return null
  const svar = await anropa(url)
  if (svar.ok && svar.url.startsWith(BILDER)) return lasSvar(svar)
  await svar.body?.cancel()
  if ([404, 410].includes(svar.status)) return null
  throw new Hamtfel(`Bilderna hos Mäklarringen gick inte att läsa (${svar.status}).`)
}
