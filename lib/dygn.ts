import { svenskTid } from './tid.ts'

/**
 * Ljuset över kvarteret. Solens läge räknas ut i webbläsaren med en vanlig förenklad formel, som stämmer på
 * någon grad när. Det räcker för en stämning men är ingen ljusstudie.
 */
const TABY = { latitud: 59.444, longitud: 18.088 }
const RAD = Math.PI / 180
const MINUT = 60_000
export const DYGN = 24 * 60

/** Solens höjd över horisonten och riktning från norr, medurs, i grader. */
export function solen(tidpunkt: number): { hojd: number; riktning: number } {
  // Dagar sedan 1 januari 2000 kl. 12 UTC.
  const d = tidpunkt / 86_400_000 - 10_957.5
  const medel = (357.529 + 0.98560028 * d) * RAD
  const langd = (280.459 + 0.98564736 * d + 1.915 * Math.sin(medel) + 0.02 * Math.sin(2 * medel)) * RAD
  const lutning = 23.439 * RAD
  const deklination = Math.asin(Math.sin(lutning) * Math.sin(langd))
  const rektascension = Math.atan2(Math.cos(lutning) * Math.sin(langd), Math.cos(langd))
  const stjarntid = (280.46062 + 360.98564737 * d + TABY.longitud) * RAD
  const timvinkel = stjarntid - rektascension
  const lat = TABY.latitud * RAD
  const hojd = Math.asin(Math.sin(lat) * Math.sin(deklination) + Math.cos(lat) * Math.cos(deklination) * Math.cos(timvinkel))
  const riktning = Math.atan2(Math.sin(timvinkel), Math.cos(timvinkel) * Math.sin(lat) - Math.tan(deklination) * Math.cos(lat)) / RAD + 180
  return { hojd: hojd / RAD, riktning: ((riktning % 360) + 360) % 360 }
}

/** Dag och minut på dygnet i svensk tid. */
export function minutNu(tidpunkt: number): { dag: string; minut: number } {
  const { dag, kl } = svenskTid(new Date(tidpunkt).toISOString())
  const [timme, minut] = kl.split(':').map(Number)
  return { dag, minut: timme! * 60 + minut! }
}

/** Motsatsen: tidpunkten då klockan i Täby är `minut` minuter efter midnatt. */
export function tidpunkt(dag: string, minut: number): number {
  const somUtc = Date.parse(`${dag}T00:00:00Z`) + minut * MINUT
  for (const forskjutning of [120, 60]) {
    const gissning = somUtc - forskjutning * MINUT
    const blev = minutNu(gissning)
    if (blev.dag === dag && blev.minut === minut) return gissning
  }
  return somUtc - 60 * MINUT // Timmen som hoppas över när klockan ställs om till sommartid.
}

export const klockslag = (minut: number) => `${Math.floor(minut / 60)}.${String(minut % 60).padStart(2, '0')}`

/** Solens övre kant syns när mitten är strax under horisonten. */
const HORISONT = -0.83
const DAGSLJUS = 3
const NATT = -6

export type Skede = 'natt' | 'morgon' | 'dag' | 'skymning'

export function skede(vid: number): Skede {
  const { hojd, riktning } = solen(vid)
  if (hojd < NATT) return 'natt'
  if (hojd >= DAGSLJUS) return 'dag'
  return riktning < 180 ? 'morgon' : 'skymning'
}

const solensMinuter = (dag: string) => {
  const start = tidpunkt(dag, 0)
  return Array.from({ length: DYGN }, (_, m) => ({ vid: start + m * MINUT, ...solen(start + m * MINUT) })).filter((x) => x.hojd > HORISONT)
}

/** När solen går upp och ner, i minuter efter midnatt. I Täby gör den det varje dag. */
export function soltider(dag: string): { upp: number; ner: number } {
  const uppe = solensMinuter(dag)
  // Klockan läses av på nytt, eftersom den hoppar en timme två dagar om året.
  return { upp: minutNu(uppe[0]!.vid).minut, ner: minutNu(uppe.at(-1)!.vid).minut }
}

/**
 * Kartan är ritad snett ovanifrån. Riktningarna är uträknade ur husens lägen på kartan och i verkligheten:
 * så många bildpunkter flyttar sig en punkt på kartan per meter österut, norrut och uppåt.
 */
const OSTER = { x: 1.44, y: -0.45 }
const NORR = { x: -0.58, y: -0.92 }
const UPP = -1.05
const MITTEN = { x: 790, y: 356 }
const RADIE = 228

/** Var solen ritas på kartan. */
export function solpunkt(hojd: number, riktning: number): { x: number; y: number } {
  const [h, r] = [hojd * RAD, riktning * RAD]
  const ost = Math.cos(h) * Math.sin(r)
  const nord = Math.cos(h) * Math.cos(r)
  return {
    x: Math.round(MITTEN.x + RADIE * (ost * OSTER.x + nord * NORR.x)),
    y: Math.round(MITTEN.y + RADIE * (ost * OSTER.y + nord * NORR.y + Math.sin(h) * UPP)),
  }
}

/** Solens väg över kartan från uppgång till nedgång. */
export const solbana = (dag: string) =>
  solensMinuter(dag)
    .filter((_, i) => i % 10 === 0)
    .map((x) => solpunkt(x.hojd, x.riktning))

const SKYMNING = {
  mark: '#35101f', gront: '#3f2030', vag: '#4d1c30', vagg: '#582a3d', skugga: '#481d2f', fonster: '#7a465b', tak: '#6d3a4e', kant: '#93586d',
  husvagg: '#6a3048', husskugga: '#572238', hustak: '#8a4860', ljus: '#ffc857',
  text: '#ffffff', dampad: '#e2cbd3', nal: '#ffffff', naltext: '#1d1216', fokus: '#8fc0e8', bana: '#c69aa8',
}
export type Farger = typeof SKYMNING

const NATTEN: Farger = {
  ...SKYMNING,
  mark: '#150910', gront: '#1c1017', vag: '#2a1520', vagg: '#33202a', skugga: '#291720', fonster: '#432b37', tak: '#3e2733', kant: '#5c3c4a',
  husvagg: '#4f2738', husskugga: '#411d2c', hustak: '#673649',
}
const LAG_SOL: Farger = {
  mark: '#f3e4e7', gront: '#ecdadd', vag: '#e3c9cf', vagg: '#d6b7bf', skugga: '#c5a0aa', fonster: '#b3899a', tak: '#fbf3f4', kant: '#b48c98',
  husvagg: '#6d2239', husskugga: '#4f1527', hustak: '#8f3a55', ljus: '#ffc857',
  text: '#1d1216', dampad: '#54414a', nal: '#5b1a2e', naltext: '#ffffff', fokus: '#1d1216', bana: '#8a4860',
}
const DAGEN: Farger = {
  ...LAG_SOL,
  mark: '#e4edf5', gront: '#d8e5e4', vag: '#cbdae6', vagg: '#c0d1e0', skugga: '#a9bed1', fonster: '#8ea8be', tak: '#fafcfe', kant: '#8ba4b9',
}

const kanal = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
const blanda = (a: string, b: string, t: number) =>
  `#${[0, 1, 2].map((i) => Math.round(kanal(a, i) + (kanal(b, i) - kanal(a, i)) * t).toString(16).padStart(2, '0')).join('')}`

/**
 * Kartans färger vid en viss solhöjd. Från mörkt till ljust byts de tvärt när solen går upp, eftersom ingen
 * text går att läsa mot en bakgrund mitt emellan. Sidan tonar över bytet.
 */
export function farger(hojd: number): Farger {
  const mellan = (a: Farger, b: Farger, fran: number, till: number) => {
    const t = Math.min(1, Math.max(0, (hojd - fran) / (till - fran)))
    return Object.fromEntries(Object.keys(a).map((k) => [k, blanda(a[k as keyof Farger], b[k as keyof Farger], t)])) as Farger
  }
  return hojd < HORISONT ? mellan(NATTEN, SKYMNING, -12, -5) : mellan(LAG_SOL, DAGEN, 1.5, 6)
}
