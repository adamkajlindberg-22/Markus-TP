import type { Anmalningstyp } from './anmalan.ts'
import { HEMKOLUMNER, iso, type Koppling } from './hem-sql.ts'
import { FALT, PLANRITNING, altText, egenText, sammaFalt, skapaSlug, tillFormular, type Formular, type Hemfalt, type NyVisning } from './maklare.ts'
import { som } from './som.ts'
import type { Bild, Foto, Hem, Punkt, Status } from './typer.ts'

/**
 * Allt som mäklaren gör körs som den inloggade användaren. Databasen släpper bara fram rollen agent,
 * så en vanlig användare får tomma svar eller ett nej, även om en kontroll i koden skulle saknas.
 */

export type AdminBild = Foto & { id: string }
export type AdminVisning = {
  id: string
  start: string
  slut: string
  platser: number | null
  anmalda: number
  /** Visningen finns inte längre hos Mäklarringen och syns inte för besökare. Den visas här om någon har anmält sig. */
  borta: boolean
}
export type AdminHem = Omit<Hem, 'foton' | 'planritning' | 'bild' | 'visningar'> & {
  id: string
  syns: boolean
  franMaklarringen: boolean
  /** Fält som mäklaren har ändrat själv. Hämtningen rör dem inte. */
  egna: (keyof Hemfalt | 'bilder')[]
  bilder: AdminBild[]
  visningar: AdminVisning[]
}

export const arAgent = (db: Koppling, id: string) =>
  som(db, id, async () => (await db.query('select intern.ar_agent() as ja')).rows[0].ja as boolean)

const BILDER = `coalesce((
  select json_agg(json_build_object('id', i.id, 'fil', i.fil, 'typ', i.typ, 'rum', i.rum, 'alt', i.alt_text, 'bredd', i.bredd, 'hojd', i.hojd,
    'punkt', case when i.plan_x is not null then json_build_object('x', i.plan_x, 'y', i.plan_y) end)
    order by i.typ, i.ordning)
  from listing_images i where i.listing_id = l.id), '[]')`

const KOLUMN: Record<Exclude<keyof Hemfalt, 'egenskaper'>, string> = {
  titel: 'titel', tillagg: 'tillagg', omrade: 'omrade', boendeform: 'boendeform', status: 'status', hus: 'building_id', rum: 'rum',
  boarea: 'boarea', biarea: 'biarea', tomt: 'tomt', pris: 'pris', franPris: 'fran_pris', avgift: 'avgift',
  avgiftKommentar: 'avgift_kommentar', drift: 'drift', hyrkop: 'hyrkop', visaKalkyl: 'visa_kalkyl', rubrik: 'rubrik',
  beskrivning: 'beskrivning', hojdpunkter: 'hojdpunkter', medmaklare: 'medmaklare', bildnotis: 'bildnotis',
}
const kolumn = (k: keyof Hemfalt) => (k === 'egenskaper' ? k : KOLUMN[k])
/** Titeln avgör också gatuadressen, som visas i kartor och för Google. */
export const kolumner = (k: keyof Hemfalt) => (k === 'titel' ? ['titel', 'gatuadress'] : [kolumn(k)])

type Vanliga = Partial<Omit<Hemfalt, 'egenskaper'>>
export const kolumnvarden = (falt: Vanliga): [string, unknown][] =>
  (Object.keys(falt) as (keyof Vanliga)[]).flatMap((k): [string, unknown][] => [
    [KOLUMN[k], falt[k]],
    ...(k === 'titel' ? [['gatuadress', gatuadress(falt.titel!)] as [string, unknown]] : []),
  ])

/** Skriver uppgifter från Mäklarringen. Svarar om något blev annorlunda. Huset på kartan finns inte där. */
export async function skrivFalt(db: Koppling, id: string, falt: Omit<Vanliga, 'hus'>): Promise<boolean> {
  const par = kolumnvarden(falt)
  if (!par.length) return false
  const { rows } = await db.query(
    `update listings set ${par.map(([k], i) => `${k} = $${i + 2}`).join(', ')}
     where id = $1 and (${par.map(([k], i) => `${k} is distinct from $${i + 2}`).join(' or ')}) returning id`,
    [id, ...par.map(([, v]) => v)],
  )
  return rows.length > 0
}

export const adminHem = (db: Koppling, vem: string, id: string) => som(db, vem, () => lasAdminHem(db, id))

async function lasAdminHem(db: Koppling, id: string): Promise<AdminHem | null> {
  const { rows } = await db.query(
    `select l.id, ${HEMKOLUMNER}, coalesce(l.publicerad <= now(), false) as syns, l.kall_id is not null as "franMaklarringen", l.egna,
       ${BILDER} as bilder,
       coalesce((select json_agg(json_build_object('id', v.id, 'start', ${iso('v.start')}, 'slut', ${iso('v.slut')}, 'platser', v.platser,
           'anmalda', a.antal, 'borta', v.dold is not null) order by v.start)
         from viewings v cross join lateral (select count(distinct coalesce(lower(epost), telefon)) as antal from leads where viewing_id = v.id) a
         where v.listing_id = l.id and (v.dold is null or a.antal > 0)), '[]') as visningar
     from listings l left join buildings b on b.id = l.building_id
     where l.id = $1 and (select intern.ar_agent())`,
    [id],
  )
  if (!rows[0]) return null
  const egna: string[] = rows[0].egna
  return { ...rows[0], egna: [...FALT.filter((k) => egna.includes(kolumn(k))), ...(egna.includes('bilder') ? ['bilder'] : [])].sort() }
}

/** Förslag till formuläret: områden och egenskaper som redan används, och husen på kartan. */
export type Forslag = { omraden: string[]; egenskaper: string[]; hus: { slug: string; namn: string }[] }

export const adminForslag = (db: Koppling, vem: string): Promise<Forslag> =>
  som(db, vem, async () => {
    const { rows } = await db.query(
      `select array(select distinct omrade from listings order by 1) as omraden,
         array(select distinct egenskap from listing_features order by 1) as egenskaper,
         coalesce((select json_agg(json_build_object('slug', b.slug, 'namn', coalesce(
             (select string_agg(distinct l.titel, ', ') from listings l where l.building_id = b.id),
             initcap(replace(b.slug, '-', ' ')))) order by b.ordning)
           from buildings b), '[]') as hus`,
    )
    return rows[0]
  })

/** Hemmet som en besökare skulle se det, för förhandsgranskningen. */
export function somBesokarenSer(h: AdminHem): Hem {
  const bilder = h.bilder.filter((b) => b.alt)
  const foton = bilder.filter((b) => b.typ === 'foto')
  const planritning = bilder.find((b) => b.typ === 'planritning') ?? null
  const visningar = h.visningar.filter((v) => !v.borta).map(({ platser, anmalda, borta: _, ...v }) => ({ ...v, fullbokad: platser !== null && anmalda >= platser }))
  return { ...h, foton, planritning, bild: foton[0] ?? planritning, visningar }
}

export type AdminRad = {
  id: string
  titel: string
  tillagg: string | null
  omrade: string
  status: Status
  syns: boolean
  franMaklarringen: boolean
  bild: Bild | null
  /** Bilder som inte syns för besökare eftersom de saknar rum och beskrivning. */
  utanRum: number
  visningar: number
  /** Kommande visningar som har försvunnit hos Mäklarringen fast någon har anmält sig. */
  borta: number
  /** Hemmet finns inte längre hos Mäklarringen och mäklaren har inte svarat på vad som ska hända. */
  saknas: boolean
}
export type Hamtning = { start: string; klar: boolean; fel: string | null; nya: number; andrade: number; saknade: number }
export type Adminlista = { hem: AdminRad[]; nyaAnmalningar: number; hamtning: Hamtning | null; senastLyckad: string | null }

export const adminLista = (db: Koppling, vem: string): Promise<Adminlista> =>
  som(db, vem, async () => {
    const hem = await db.query(
      `select l.id, l.titel, l.tillagg, l.omrade, l.status, coalesce(l.publicerad <= now(), false) as syns,
         l.kall_id is not null as "franMaklarringen", ${BILDER} -> 0 as bild,
         (select count(*)::int from listing_images i where i.listing_id = l.id and i.alt_text = '') as "utanRum",
         (select count(*)::int from viewings v where v.listing_id = l.id and v.slut > now() and v.dold is null) as visningar,
         (select count(*)::int from viewings v where v.listing_id = l.id and v.slut > now() and v.dold is not null
           and exists (select from leads a where a.viewing_id = v.id)) as borta,
         l.saknas_sedan is not null and l.saknas_besvarad is null and l.publicerad is not null and l.status <> 'sald' as saknas
       from listings l where (select intern.ar_agent()) order by l.ordning, l.kallordning`,
    )
    const ovrigt = await db.query(
      `select (select count(*)::int from leads where status = 'ny') as "nyaAnmalningar",
         (select json_build_object('start', ${iso('start')}, 'klar', slut is not null, 'fel',
             case when slut is null and start < now() - interval '10 minutes' then 'Hämtningen avbröts.' else fel end, 'nya', nya, 'andrade', andrade, 'saknade', saknade)
           from hamtningar order by id desc limit 1) as hamtning,
         (select ${iso('max(slut)')} from hamtningar where slut is not null and fel is null) as "senastLyckad"
       where (select intern.ar_agent())`,
    )
    return { hem: hem.rows, nyaAnmalningar: 0, hamtning: null, senastLyckad: null, ...ovrigt.rows[0] }
  })

export const gatuadress = (titel: string) => (/\d/.test(titel) ? titel : null)

/** Ett nytt hem är ett utkast och hamnar först i listan när det publiceras. */
export const laggTillHem = (db: Koppling, vem: string, h: Pick<Hemfalt, 'titel' | 'omrade' | 'boendeform' | 'status'>): Promise<string> =>
  som(db, vem, async () => {
    const upptagna = (await db.query('select slug from listings')).rows.map((r) => r.slug)
    const { rows } = await db.query(
      `insert into listings (slug, titel, gatuadress, omrade, boendeform, status, ordning)
       values ($1, $2, $3, $4, $5, $6, (select coalesce(min(ordning), 1) - 1 from listings)) returning id`,
      [skapaSlug(h.titel, upptagna), h.titel, gatuadress(h.titel), h.omrade, h.boendeform, h.status],
    )
    return rows[0].id
  })

/** Lägger till i listan över det mäklaren har ändrat själv. */
const blirEgna = (nr: number) => `egna = array(select distinct x from unnest(egna || $${nr}::text[]) x order by x)`

/**
 * Sparar fälten som mäklaren har ändrat. Med `fran`, det som stod i formuläret innan, sparas inget om någon annan
 * enhet eller en hämtning har hunnit ändra samma fält. Då är svaret 'krock', så att mäklaren får se båda.
 */
export const sparaHem = (db: Koppling, vem: string, id: string, falt: Partial<Hemfalt>, fran?: Partial<Formular>): Promise<boolean | 'krock'> =>
  som(db, vem, async () => {
    if (fran) {
      await db.query('select 1 from listings where id = $1 for no key update', [id])
      const hem = await lasAdminHem(db, id)
      if (!hem) return false
      const nu = tillFormular(hem)
      if (FALT.some((k) => k in fran && !sammaFalt(k, fran[k], nu[k]))) return 'krock'
    }
    const { egenskaper, ...ovriga } = falt
    const varden: unknown[] = [id, (Object.keys(falt) as (keyof Hemfalt)[]).flatMap(kolumner)]
    const satt = kolumnvarden(ovriga).map(([namn, varde]) => {
      const plats = `$${varden.push(varde)}`
      return `${namn} = ${namn === 'building_id' ? `(select id from buildings where slug = ${plats})` : plats}`
    })
    const { rows } = await db.query(
      `update listings set ${[...satt, blirEgna(2)].join(', ')}, senast_synkad = case when kall_id is null then now() else senast_synkad end
       where id = $1 returning id`,
      varden,
    )
    if (!rows.length) return false
    if (egenskaper) {
      await db.query('delete from listing_features where listing_id = $1', [id])
      await db.query('insert into listing_features (listing_id, egenskap, ordning) select $1, x, nr from unnest($2::text[]) with ordinality as u (x, nr)', [
        id,
        egenskaper,
      ])
    }
    return true
  })

/** Lägger tillbaka uppgiften från Mäklarringen och låter hämtningen sköta fältet igen. */
export const foljKallan = (db: Koppling, vem: string, id: string, falt: keyof Hemfalt | 'bilder'): Promise<boolean> =>
  som(db, vem, async () => {
    const { rows } = await db.query(
      `update listings set egna = array(select x from unnest(egna) x where x <> all ($2::text[])) where id = $1 and kall_id is not null
       returning kalla -> 'falt' as falt`,
      [id, falt === 'bilder' ? ['bilder'] : kolumner(falt)],
    )
    const hos = rows[0]?.falt as Partial<Hemfalt> | null | undefined
    if (hos && falt !== 'bilder' && falt !== 'egenskaper' && Object.hasOwn(hos, falt)) await skrivFalt(db, id, { [falt]: hos[falt] })
    return rows.length > 0
  })

export const publicera = (db: Koppling, vem: string, id: string, pa: boolean): Promise<boolean> =>
  som(db, vem, async () => {
    const { rows } = await db.query('update listings set publicerad = case when $2 then coalesce(publicerad, now()) end where id = $1 returning id', [id, pa])
    return rows.length > 0
  })

const arKod = (fel: unknown, kod: string) => typeof fel === 'object' && fel !== null && 'code' in fel && fel.code === kod

/** Raderar ett eget hem som inte syns och svarar med bildernas filer. Null om hemmet måste finnas kvar. */
export async function raderaHem(db: Koppling, vem: string, id: string): Promise<string[] | null> {
  try {
    return await som(db, vem, async () => {
      const filer = (await db.query('select fil from listing_images where listing_id = $1', [id])).rows.map((r) => r.fil)
      return (await db.query('delete from listings where id = $1 returning id', [id])).rows.length ? filer : null
    })
  } catch (fel) {
    // Någon har sparat hemmet eller skickat en anmälan om det.
    if (arKod(fel, '23503')) return null
    throw fel
  }
}

const EGNA_BILDER = `update listings set ${blirEgna(2)} where id = $1`

export type NyBild = Pick<Bild, 'typ' | 'fil' | 'alt' | 'bredd' | 'hojd'> & { rum: string | null }

export const laggTillBild = (db: Koppling, vem: string, hem: string, b: NyBild): Promise<string> =>
  som(db, vem, async () => {
    // Raden låses, så att två bilder som laddas upp samtidigt inte får samma plats.
    await db.query(EGNA_BILDER, [hem, ['bilder']])
    const { rows } = await db.query(
      `insert into listing_images (listing_id, typ, ordning, fil, alt_text, bredd, hojd, rum)
       values ($1, $2, (select coalesce(max(ordning), 0) + 1 from listing_images where listing_id = $1 and typ = $2), $3, $4, $5, $6, $7) returning id`,
      [hem, b.typ, b.fil, b.alt, b.bredd, b.hojd, b.rum],
    )
    return rows[0].id
  })

/**
 * Bildtexten är mäklarens egen beskrivning, eller rummet och hemmets namn. Utan någon av dem syns bilden inte för
 * besökare. Bara det som skickas med ändras, så att en sida som stått öppen länge inte skriver över det andra.
 */
export const sparaBild = (db: Koppling, vem: string, id: string, nytt: { rum?: string; egen?: string }): Promise<boolean> =>
  som(db, vem, async () => {
    const { rows } = await db.query(
      `select i.listing_id as hem, i.typ, i.ordning, i.rum, i.alt_text as alt, l.titel
       from listing_images i join listings l on l.id = i.listing_id where i.id = $1 for no key update`,
      [id],
    )
    if (!rows[0]) return false
    const { hem, typ, ordning, titel } = rows[0]
    const { rum = rows[0].rum ?? '', egen = egenText(rows[0].alt, titel) } = nytt
    // Bilder från importen kan sakna rum. De behåller sin sort om inget rum har valts.
    const nyTyp = rum ? (rum === PLANRITNING ? 'planritning' : 'foto') : typ
    await db.query(EGNA_BILDER, [hem, ['bilder']])
    await db.query(
      `update listing_images set rum = nullif($2, ''), alt_text = $3, typ = $4, ordning = case when $4 = $5 then $6::int
         else (select coalesce(max(ordning), 0) + 1 from listing_images where listing_id = $7 and typ = $4) end,
         plan_x = case when $4 = 'foto' then plan_x end, plan_y = case when $4 = 'foto' then plan_y end where id = $1`,
      [id, rum, altText(rum, egen, titel), nyTyp, typ, ordning, hem],
    )
    return true
  })

/** Var på planritningen fotot är taget. Null tar bort punkten. */
export const sparaPunkt = (db: Koppling, vem: string, id: string, punkt: Punkt | null): Promise<boolean> =>
  som(db, vem, async () => {
    const { rows } = await db.query("update listing_images set plan_x = $2, plan_y = $3 where id = $1 and typ = 'foto' and (select intern.ar_agent()) returning listing_id", [
      id, punkt?.x ?? null, punkt?.y ?? null,
    ])
    if (!rows[0]) return false
    await db.query(EGNA_BILDER, [rows[0].listing_id, ['bilder']])
    return true
  })

/** Byter ordning på fotona. Listan måste innehålla precis hemmets foton, annars har något ändrats på en annan enhet. */
export const ordnaBilder = (db: Koppling, vem: string, hem: string, ids: string[]): Promise<boolean> =>
  som(db, vem, async () => {
    await db.query(EGNA_BILDER, [hem, ['bilder']])
    const nu = (await db.query("select id from listing_images where listing_id = $1 and typ = 'foto'", [hem])).rows.map((r) => r.id)
    if (nu.length !== ids.length || new Set(ids).size !== ids.length || !ids.every((id) => nu.includes(id))) return false
    await db.query(
      'update listing_images i set ordning = u.nr from unnest($1::uuid[]) with ordinality as u (id, nr) where i.id = u.id',
      [ids],
    )
    return true
  })

/** Svarar med filens adress, så att den kan tas bort ur bildlagringen. */
export const raderaBild = (db: Koppling, vem: string, id: string): Promise<string | null> =>
  som(db, vem, async () => {
    const { rows } = await db.query('delete from listing_images where id = $1 returning fil, listing_id', [id])
    if (!rows[0]) return null
    await db.query(EGNA_BILDER, [rows[0].listing_id, ['bilder']])
    return rows[0].fil
  })

export const lokalTid = (nr: number) => `$${nr}::timestamp at time zone 'Europe/Stockholm'`

/** Lägger till eller ändrar en visning. En ändrad tid följer inte längre Mäklarringen, och en som var borta där syns igen. Null om hemmet redan har en visning som börjar då. */
export async function sparaVisning(db: Koppling, vem: string, hem: string, v: NyVisning, id?: string): Promise<string | null> {
  const varden = [`${v.dag} ${v.fran}`, `${v.dag} ${v.till}`, v.platser, hem]
  try {
    return await som(db, vem, async () => {
      // En hämtning som pågår samtidigt får vänta, annars kan båda lägga till samma tid.
      await db.query('select 1 from listings where id = $1 for no key update', [hem])
      const { rows } = id
        ? await db.query(
            `update viewings set start = ${lokalTid(1)}, slut = ${lokalTid(2)}, platser = $3,
               dold = null,
               kall_id = case when dold is null and start = ${lokalTid(1)} and slut = ${lokalTid(2)} then kall_id end
             where listing_id = $4 and id = $5 returning id`,
            [...varden, id],
          )
        : await db.query(`insert into viewings (start, slut, platser, listing_id) values (${lokalTid(1)}, ${lokalTid(2)}, $3, $4) returning id`, varden)
      return rows[0]?.id ?? null
    })
  } catch (fel) {
    if (arKod(fel, '23P01')) return null
    throw fel
  }
}

const radera = (tabell: 'viewings' | 'leads') => (db: Koppling, vem: string, id: string): Promise<boolean> =>
  som(db, vem, async () => (await db.query(`delete from ${tabell} where id = $1 returning id`, [id])).rows.length > 0)
export const taBortVisning = radera('viewings')
export const raderaAnmalan = radera('leads')

export type Anmalningsstatus = 'ny' | 'kontaktad' | 'klar'
export type AdminAnmalan = {
  id: string
  typ: Anmalningstyp
  status: Anmalningsstatus
  hem: string | null
  hemId: string | null
  namn: string
  epost: string | null
  telefon: string | null
  meddelande: string
  visning: string | null
  skapad: string
  mejlad: boolean
}
/** Så många av de senaste visas under varje status. */
export const MAX_ANMALNINGAR = 200
export type Inkorg = { anmalningar: AdminAnmalan[]; antal: Record<Anmalningsstatus, number> }

export const adminAnmalningar = (db: Koppling, vem: string): Promise<Inkorg> =>
  som(db, vem, async () => {
    const { rows } = await db.query(
      `select a.id, a.typ, a.status, h.titel as hem, h.id as "hemId", a.namn, a.epost, a.telefon, a.meddelande,
         ${iso('a.visning')} as visning, ${iso('a.skapad')} as skapad, a.mejlad is not null as mejlad
       from (select *, row_number() over (partition by status order by skapad desc) as nr from leads) a
       left join listings h on h.id = a.listing_id where a.nr <= ${MAX_ANMALNINGAR} order by a.skapad desc`,
    )
    const antal = await db.query('select status, count(*)::int as antal from leads group by status')
    return { anmalningar: rows, antal: { ny: 0, kontaktad: 0, klar: 0, ...Object.fromEntries(antal.rows.map((r) => [r.status, r.antal])) } }
  })

export const sattAnmalningsstatus = (db: Koppling, vem: string, id: string, status: Anmalningsstatus): Promise<boolean> =>
  som(db, vem, async () => (await db.query('update leads set status = $2 where id = $1 returning id', [id, status])).rows.length > 0)

export type Svar = 'sald' | 'dolj' | 'behall'
const SVAR: Record<Svar, string> = {
  sald: ", status = 'sald', egna = array(select distinct x from unnest(egna || '{status}') x order by x)",
  dolj: ', publicerad = null',
  behall: '',
}

export const svaraOmSaknat = (db: Koppling, vem: string, id: string, svar: Svar): Promise<boolean> =>
  som(db, vem, async () => (await db.query(`update listings set saknas_besvarad = now()${SVAR[svar]} where id = $1 returning id`, [id])).rows.length > 0)
