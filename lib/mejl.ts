import { kr, namn, storlekEllerForm, undertext } from './format.ts'
import type { Anmalningstyp } from './anmalan.ts'
import { MEJL } from './kontakt.ts'
import type { Profil } from './passar.ts'
import type { Smak } from './smak.ts'
import type { HemKort, Visning } from './typer.ts'

export type Mejlsort = 'hem' | 'sell' | 'wish' | 'lista' | 'tillsammans' | 'hej'
/** Det som knappen vet om ärendet. */
export type Arende = { hem?: HemKort; visningar?: Visning[]; /** Hemmen som två personer gillar. */ gemensamma?: HemKort[] }
export type Mejlunderlag = Arende & { sparade?: HemKort[]; profil?: Profil | null; smak?: Smak | null }

const harVisning = (h: HemKort, visningar: Visning[]) => h.status === 'salu' || visningar.length > 0

export const knappForHem = (h: HemKort, visningar: Visning[]) => (harVisning(h, visningar) ? 'Boka visning' : 'Anmäl intresse')

const onskemal = (p: Profil, s?: Smak | null) =>
  [
    p.rmin && `Minst ${p.rmin} rum`,
    p.max && `Högst ${kr(Number(p.max))}`,
    p.area && `Område: ${p.area}`,
    p.feats?.length && `Viktigt: ${p.feats.join(', ').toLowerCase()}`,
    p.when && `Vill flytta tidigast ${p.when}`,
    s?.drag.length && `Hem jag gillat har ofta: ${s.drag.map((d) => d.namn).join(', ').toLowerCase()}`,
  ].filter(Boolean)

export type Utkast = {
  rubrik: string
  amne: string
  text: string
  typ: Anmalningstyp
  hem: string | null
  /** Tider att välja bland i formuläret. */
  visningar?: Visning[]
}

/** Färdigt utkast som besökaren kan ändra innan det skickas. */
export function mejl(sort: Mejlsort, u: Mejlunderlag): Utkast {
  const h = u.hem
  if (sort === 'hem' && h) {
    const visningar = u.visningar ?? []
    const salu = harVisning(h, visningar)
    const fraga = visningar.length ? 'Jag vill gärna komma på visning.' : salu ? 'När kan jag komma på visning?' : 'Hör gärna av dig när det blir visning.'
    return {
      rubrik: knappForHem(h, visningar),
      amne: `${salu ? 'Visning av' : 'Intresse för'} ${namn(h)}`,
      text: `Hej Markus!\n\nJag är intresserad av ${namn(h)} (${undertext(h)}). ${fraga}`,
      typ: salu ? 'visning' : 'intresse',
      hem: h.slug,
      visningar,
    }
  }
  if (sort === 'sell') {
    return {
      rubrik: 'Berätta om ditt hem',
      amne: 'Värdering av mitt hem',
      text: 'Hej Markus!\n\nJag funderar på att sälja och vill gärna ha en värdering.\n\nAdress: \nRum och yta: \nNär jag vill sälja: ',
      typ: 'vardering',
      hem: null,
    }
  }
  if (sort === 'wish') {
    const rader = onskemal(u.profil ?? {}, u.smak)
    return {
      rubrik: 'Beskriv vad du söker',
      amne: 'Jag söker hem i Täby',
      text: `Hej Markus!\n\nJag letar efter ett nytt hem, gärna även bland dem som inte annonseras.\n\n${rader.length ? rader.join('\n') : 'Rum: \nBudget: \nOmråde: \nViktigt för mig: '}`,
      typ: 'onskemal',
      hem: null,
    }
  }
  if (sort === 'lista') {
    return {
      rubrik: 'Skicka listan till Markus',
      amne: 'Hem jag är intresserad av',
      text: `Hej Markus!\n\nDe här hemmen har jag fastnat för:\n\n${(u.sparade ?? []).map((x) => `${namn(x)}, ${storlekEllerForm(x)}`).join('\n')}\n\nBerätta gärna mer om dem.`,
      typ: 'intresse',
      hem: null,
    }
  }
  if (sort === 'tillsammans') {
    const hem = u.gemensamma ?? []
    return {
      rubrik: 'Boka visning tillsammans',
      amne: 'Visning tillsammans',
      text: `Hej Markus!\n\nVi är två som har svept bland dina hem och gillar samma:\n\n${hem.map((x) => `${namn(x)}, ${storlekEllerForm(x)}`).join('\n')}\n\nNär kan vi komma på visning?`,
      typ: 'visning',
      hem: hem.length === 1 ? hem[0]!.slug : null,
    }
  }
  return { rubrik: 'Skriv till Markus', amne: 'Hej från din hemsida', text: '', typ: 'fraga', hem: null }
}

/** Öppnar samma meddelande i besökarens eget mejlprogram, för den som inte kan skicka från sidan. */
export const mejllank = (u: Utkast, text: string, avsandare: string) =>
  `mailto:${MEJL}?subject=${encodeURIComponent(u.amne)}&body=${encodeURIComponent(`${text}\n\nHälsningar\n${avsandare}`)}`
