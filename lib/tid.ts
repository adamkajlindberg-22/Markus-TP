import { MANADER } from './format.ts'
import type { Visning } from './typer.ts'

const DAGAR = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag']
const SVENSK_TID = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

/** Dag och klockslag i svensk tid. Orden skrivs här i stället för av Intl, så att server och webbläsare skriver likadant. */
export function svenskTid(iso: string) {
  const d = Object.fromEntries(SVENSK_TID.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return { dag: `${d.year}-${d.month}-${d.day}`, kl: `${d.hour}:${d.minute}` }
}

const skrivDag = (dag: string) => {
  const [, manad, nr] = dag.split('-').map(Number)
  return `${nr} ${MANADER[manad! - 1]}`
}
const punkt = (kl: string) => kl.replace(':', '.')

/** "torsdag 14 januari kl. 17.00 till 17.30" */
export function tid(v: Pick<Visning, 'start' | 'slut'>) {
  const start = svenskTid(v.start)
  const veckodag = DAGAR[new Date(`${start.dag}T12:00:00Z`).getUTCDay()]
  return `${veckodag} ${skrivDag(start.dag)} kl. ${punkt(start.kl)} till ${punkt(svenskTid(v.slut).kl)}`
}

/** "14 januari kl. 17.00" */
export function tidskort(iso: string) {
  const t = svenskTid(iso)
  return `${skrivDag(t.dag)} kl. ${punkt(t.kl)}`
}

export const kommande = <T extends Pick<Visning, 'slut'>>(visningar: T[], nu: number) => visningar.filter((v) => Date.parse(v.slut) > nu)

export const stor = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
