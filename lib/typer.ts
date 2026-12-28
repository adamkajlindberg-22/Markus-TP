export type Status = 'salu' | 'snart' | 'ny' | 'sald'

/** En visningstid. Start och slut är tidpunkter i UTC. */
export type Visning = { id: string; start: string; slut: string; fullbokad: boolean }

export type Bild = {
  fil: string
  typ: 'foto' | 'planritning'
  alt: string
  bredd: number
  hojd: number
}

/** Ett foto på hemmets sida. */
export type Foto = Bild & {
  rum: string | null
  /** Var på planritningen fotot är taget, i procent från vänster och uppifrån. Mäklaren pekar ut det. */
  punkt: Punkt | null
}
export type Punkt = { x: number; y: number }

/** Det som behövs för att visa ett hem i listor, på kartan och i svepet. */
export type HemKort = {
  slug: string
  titel: string
  /** Kort tillägg till adressen, till exempel "Fyran" eller "Våning 2 av 4". */
  tillagg: string | null
  gatuadress: string | null
  omrade: string
  status: Status
  boendeform: string
  pris: number | null
  franPris: boolean
  rum: number | null
  boarea: number | null
  tomt: number | null
  avgift: number | null
  egenskaper: string[]
  /** Tom för hem som inte finns hos Mäklarringen. */
  annonslank: string | null
  /** Första fotot, eller planritningen när hemmet saknar foton. */
  bild: Bild | null
  /** Andra fotot, som visas när man pekar på kortet. */
  bild2: Bild | null
  /** Huset på kartan över Täby Park. */
  hus: string | null
  /** Markus urval. */
  ordning: number
  /** Ordningen i Mäklarringens lista. */
  kallordning: number
}

/** Allt som visas på hemmets egen sida. */
export type Hem = HemKort & {
  biarea: number | null
  drift: number | null
  avgiftKommentar: string | null
  hyrkop: boolean
  rubrik: string | null
  beskrivning: string[]
  hojdpunkter: string[]
  medmaklare: string | null
  visaKalkyl: boolean
  bildnotis: string | null
  foton: Foto[]
  planritning: Bild | null
  /** Tider som inte var slut när uppgifterna hämtades, tidigast först. */
  visningar: Visning[]
  /** Datum då uppgifterna senast stämdes av mot källan, ÅÅÅÅ-MM-DD. */
  synkad: string
}

export type Hus = {
  slug: string
  /** SVG-bana i kartans koordinater. */
  form: string
  nalX: number
  nalY: number
  lageUngefarligt: boolean
}
