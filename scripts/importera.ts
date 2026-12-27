import { importera, lasDatafiler, medDatabas } from './databas.ts'

await medDatabas(async (db) => {
  const { hem, hus } = await importera(db, await lasDatafiler())
  console.log(`Klart: ${hem} hem och ${hus} hus är inlästa.`)
})
