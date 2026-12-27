import { beskriv, filtrera, type Filter } from './filter.ts'
import { namn, pris, undertext } from './format.ts'
import { TELEFON } from './kontakt.ts'
import type { Profil } from './passar.ts'
import { MINST_GILLADE, rangordna, smak } from './smak.ts'
import type { HemKort } from './typer.ts'

/** Det en person bevakar. Smaken räknas ut på nytt varje gång, så att den följer med när man sveper vidare. */
export type Bevakar = {
  sokningar: Filter[]
  smak: { gillade: HemKort[]; nej: HemKort[]; profil: Profil | null } | null
}

/** Så mycket ett hem måste ha gemensamt med de gillade för att vara värt ett mejl. */
const MINST_LIKA = 2

const kommaIfraga = (h: HemKort, p: Profil | null) =>
  !(p?.max && h.pris !== null && h.pris > Number(p.max)) && !(p?.rmin && h.rum !== null && h.rum < Number(p.rmin))

/** Varför hemmet passar, i ord. Tomt om det inte gör det. */
export function varforPassar(h: HemKort, b: Bevakar): string[] {
  const svar = b.sokningar.filter((f) => filtrera([h], f).length).map((f) => `Stämmer med din sökning: ${beskriv(f)}`)
  if (b.smak && b.smak.gillade.length >= MINST_GILLADE && kommaIfraga(h, b.smak.profil)) {
    const lika = rangordna([h], smak(b.smak.gillade, b.smak.nej))[0]?.varfor ?? []
    if (lika.length >= MINST_LIKA) svar.push(`Liknar hem du har gillat: ${lika.join(', ')}`)
  }
  return svar
}

export type Traff = { hem: HemKort; varfor: string[] }
export type Bevakningsbrev = { amne: string; text: string; html: string; /** Adressen som mejlprogrammets egen avregistrering anropar. */ avregistrera: string }

const saker = (s: string) => s.replace(/[&<>"]/g, (x) => `&#${x.charCodeAt(0)};`)

/** Bilden i en storlek som passar mejl. Bildtjänsten lämnar ut jpeg till program som inte visar webp. */
const mejlbild = (fil: string, sajt: string) => `${sajt}/_next/image?${new URLSearchParams({ url: fil, w: '1080', q: '82' })}`

export function bevakningsbrev(traffar: Traff[], sajt: string, nyckel: string): Bevakningsbrev {
  const lank = `${sajt}/avregistrera?n=${nyckel}`
  const forst = traffar[0]!.hem
  const amne = traffar.length === 1 ? `Nytt hem som passar dig: ${namn(forst)}` : `${traffar.length} nya hem som passar dig`
  const fot = `Du får mejlet eftersom du har slagit på bevakning. Vill du ställa frågor, ring Markus på ${TELEFON}.`
  const text = [
    ...traffar.map(({ hem: h, varfor }) => [namn(h), `${undertext(h)}. ${pris(h)}.`, ...varfor, `${sajt}/hem/${h.slug}`].join('\n')),
    fot,
    `Sluta få de här mejlen: ${lank}`,
  ].join('\n\n')
  const html = `<!doctype html><html lang="sv"><body style="margin:0;background:#ffffff;color:#1d1216;font:17px/1.55 system-ui,-apple-system,'Segoe UI',sans-serif">
<div style="background:#5b1a2e;color:#ffffff;padding:18px 24px;font:22px Georgia,serif">Markus Lindhé</div>
<div style="max-width:560px;padding:28px 24px">
${traffar
  .map(({ hem: h, varfor }) => {
    const adress = `${sajt}/hem/${h.slug}`
    const bild = h.bild && `<a href="${adress}"><img src="${saker(mejlbild(h.bild.fil, sajt))}" alt="${saker(h.bild.alt)}" width="512" style="display:block;width:100%;height:auto;border-radius:4px"></a>`
    return `<div style="margin-bottom:36px">${bild ?? ''}
<h1 style="font:400 28px/1.15 Georgia,serif;margin:18px 0 6px">${saker(namn(h))}</h1>
<p style="margin:0 0 12px;color:#6b5a61">${saker(undertext(h))}. ${saker(pris(h))}.</p>
${varfor.map((v) => `<p style="margin:0 0 12px">${saker(v)}</p>`).join('\n')}
<p style="margin:18px 0 0"><a href="${adress}" style="display:inline-block;background:#5b1a2e;color:#ffffff;text-decoration:none;font-weight:600;padding:14px 26px;border-radius:999px">Se hemmet</a></p></div>`
  })
  .join('\n')}
<p style="border-top:1px solid #e3dadd;padding-top:18px;font-size:14px;color:#6b5a61">${fot}<br><a href="${lank}" style="color:#6b5a61">Sluta få de här mejlen</a></p>
</div></body></html>`
  return { amne, text, html, avregistrera: `${sajt}/api/avregistrera?n=${nyckel}` }
}
