import { medDatabas, migrera } from './databas.ts'

await medDatabas(async (db, url) => {
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    console.error('Det här kommandot är för den lokala databasen. För Supabase: npx supabase db push')
    process.exitCode = 1
    return
  }
  if (!(await db.query("select to_regclass('auth.users') is not null and to_regclass('storage.objects') is not null as finns")).rows[0].finns) {
    console.error('Kör `npm run konto:lokal` först. Konton och bilder bygger på de tjänsternas tabeller.')
    process.exitCode = 1
    return
  }
  const nya = await migrera(db, { lokalaRoller: true })
  console.log(nya.length ? `Körde: ${nya.join(', ')}` : 'Databasen är redan uppdaterad.')
})
