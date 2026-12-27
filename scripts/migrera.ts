import { medDatabas, migrera } from './databas.ts'

await medDatabas(async (db, url) => {
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    console.error('Det här kommandot är för den lokala databasen. För Supabase: npx supabase db push')
    process.exitCode = 1
    return
  }
  const nya = await migrera(db, { lokalaRoller: true })
  console.log(nya.length ? `Körde: ${nya.join(', ')}` : 'Databasen är redan uppdaterad.')
})
