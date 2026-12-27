import { kr, namn, storlekEllerForm, undertext } from './format.ts'
import type { Profil } from './passar.ts'
import type { Smak } from './smak.ts'
import type { HemKort } from './typer.ts'

export type Mejlsort = 'hem' | 'sell' | 'wish' | 'lista' | 'hej'
export type Mejlunderlag = { hem?: HemKort; sparade?: HemKort[]; profil?: Profil | null; smak?: Smak | null }

export const knappForHem = (h: HemKort) => (h.status === 'salu' ? 'Boka visning' : 'Anmäl intresse')

const onskemal = (p: Profil, s?: Smak | null) =>
  [
    p.rmin && `Minst ${p.rmin} rum`,
    p.max && `Högst ${kr(Number(p.max))}`,
    p.area && `Område: ${p.area}`,
    p.feats?.length && `Viktigt: ${p.feats.join(', ').toLowerCase()}`,
    p.when && `Vill flytta tidigast ${p.when}`,
    s?.drag.length && `Hem jag gillat har ofta: ${s.drag.map((d) => d.namn).join(', ').toLowerCase()}`,
  ].filter(Boolean)

/** Färdigt utkast som besökaren kan ändra innan det skickas från det egna mejlprogrammet. */
export function mejl(sort: Mejlsort, u: Mejlunderlag): { rubrik: string; amne: string; text: string } {
  const p = u.profil ?? {}
  const slut = `Hälsningar\n${p.name || '[ditt namn]'}\n[ditt telefonnummer]`
  const h = u.hem
  if (sort === 'hem' && h) {
    const salu = h.status === 'salu'
    return {
      rubrik: knappForHem(h),
      amne: `${salu ? 'Visning av' : 'Intresse för'} ${namn(h)}`,
      text: `Hej Markus!\n\nJag är intresserad av ${namn(h)} (${undertext(h)}). ${salu ? 'När kan jag komma på visning?' : 'Hör gärna av dig när det blir visning.'}\n\n${slut}\n\n${h.annonslank}`,
    }
  }
  if (sort === 'sell') {
    return {
      rubrik: 'Berätta om ditt hem',
      amne: 'Värdering av mitt hem',
      text: `Hej Markus!\n\nJag funderar på att sälja och vill gärna ha en värdering.\n\nAdress: \nRum och yta: \nNär jag vill sälja: \n\n${slut}`,
    }
  }
  if (sort === 'wish') {
    const rader = onskemal(p, u.smak)
    return {
      rubrik: 'Beskriv vad du söker',
      amne: 'Jag söker hem i Täby',
      text: `Hej Markus!\n\nJag letar efter ett nytt hem, gärna även bland dem som inte annonseras.\n\n${rader.length ? rader.join('\n') : 'Rum: \nBudget: \nOmråde: \nViktigt för mig: '}\n\n${slut}`,
    }
  }
  if (sort === 'lista') {
    return {
      rubrik: 'Skicka listan till Markus',
      amne: 'Hem jag är intresserad av',
      text: `Hej Markus!\n\nDe här hemmen har jag fastnat för:\n\n${(u.sparade ?? []).map((x) => `${namn(x)}, ${storlekEllerForm(x)}`).join('\n')}\n\nBerätta gärna mer om dem.\n\n${slut}`,
    }
  }
  return { rubrik: 'Skriv till Markus', amne: 'Hej från din hemsida', text: `Hej Markus!\n\n\n\n${slut}` }
}
