import { DAGAR, MANADER } from './gallring.ts'
import type { Koppling } from './hem-sql.ts'

/** Raderar det som inte längre behövs. Går att köra hur ofta som helst. Svarar bara med antal, aldrig med vad som raderades. */
export async function gallra(db: Koppling): Promise<{ anmalningar: number; konton: number }> {
  const anmalningar = await db.query(
    `delete from public.leads where klar_sedan < now() - make_interval(months => $1)
       or (status <> 'klar' and greatest(skapad, oppnad_igen) < now() - make_interval(months => $2)) returning 1`,
    [MANADER.klarAnmalan, MANADER.oppenAnmalan],
  )
  // Mäklarens konto raderas aldrig av sig självt. Den som får mejl om nya hem använder kontot även utan att logga in.
  const konton = await db.query(
    `delete from auth.users where id in (
       select u.id from auth.users u left join public.profiles p on p.id = u.id
       where coalesce(p.roll, 'besokare') <> 'agent' and (
         (u.email_confirmed_at is null and u.created_at < now() - make_interval(days => $1))
         or (greatest(p.senast_anvand, u.last_sign_in_at, u.created_at) < now() - make_interval(months => $2)
           and p.bevaka_smak_fran is null
           and not exists (select from public.saved_searches s where s.user_id = u.id and s.bevakning))
       )) returning 1`,
    [DAGAR.obekraftat, MANADER.konto],
  )
  // Listan behövs bara för att ingen ska få samma hem två gånger. Slår personen på mejlen igen gäller de bara hem som är nyare.
  await db.query(
    `delete from public.watch_mails m using public.profiles p where p.id = m.user_id and p.bevaka_smak_fran is null
       and not exists (select from public.saved_searches s where s.user_id = m.user_id and s.bevakning)`,
  )
  await db.query("delete from intern.forsok where start < now() - interval '1 day'")
  return { anmalningar: anmalningar.rows.length, konton: konton.rows.length }
}
