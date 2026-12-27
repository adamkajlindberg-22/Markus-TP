import { FALT, sammaFalt, type Formular, type Hemfalt } from './maklare.ts'

type Nyckel = keyof Hemfalt
/** Det mäklaren har skrivit om ett hem men inte sparat, och vad som stod i samma fält när mäklaren började. */
export type Hemutkast = { falt: Partial<Formular>; fran: Partial<Formular> }

/** Behåller de fält där `villkor` stämmer. Ett tomt utkast är `{}`, så att det inte ligger kvar i lagringen. */
function behall(falt: Partial<Formular>, fran: Partial<Formular>, villkor: (k: Nyckel) => boolean): Partial<Hemutkast> {
  const nycklar = FALT.filter((k) => k in falt && villkor(k))
  const ur = (o: Partial<Formular>) => Object.fromEntries(nycklar.filter((k) => k in o).map((k) => [k, o[k]])) as Partial<Formular>
  return nycklar.length ? { falt: ur(falt), fran: ur(fran) } : {}
}

const exakt = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export const skriv = <K extends Nyckel>({ falt = {}, fran = {} }: Partial<Hemutkast>, server: Formular, k: K, v: Formular[K]) =>
  behall({ ...falt, [k]: v }, k in fran ? fran : { ...fran, [k]: server[k] }, (x) => x !== k || !exakt(v, server[k]))

export const utan = ({ falt = {}, fran = {} }: Partial<Hemutkast>, k: Nyckel) => behall(falt, fran, (x) => x !== k)

/** Det som skrevs medan resten sparades ligger kvar. Det nyss sparade är nu det som fältet utgår från. */
export const efterSparat = ({ falt = {}, fran = {} }: Partial<Hemutkast>, skickat: Partial<Formular>) =>
  behall(falt, { ...fran, ...skickat }, (k) => !(k in skickat) || !exakt(falt[k], skickat[k]))

/** Fält som en annan enhet eller en hämtning har ändrat sedan mäklaren började skriva i dem. */
export const krockar = ({ falt = {}, fran = {} }: Partial<Hemutkast>, server: Formular): Nyckel[] =>
  FALT.filter((k) => k in falt && k in fran && !sammaFalt(k, fran[k], server[k]) && !sammaFalt(k, falt[k], server[k]))
