import { readFile } from 'node:fs/promises'
import { medDatabas } from './databas.ts'

/** Byter prototypens små bilder mot originalen hos Mäklarringen. De läggs i Supabase, aldrig i git. */
await medDatabas(async (db) => {
  // Läses in här, efter att .env har lästs.
  const [{ bytTillSkarpa }, { lasHemmen, lasKallbild }, { laddaUpp, raderaFiler }, { serverklient }] = await Promise.all([
    import('../lib/skarpa-sql.ts'), import('../lib/maklarringen.ts'), import('../lib/hink.ts'), import('../lib/serverklient.ts'),
  ])
  const klient = serverklient()
  const { bytta, kvar } = await bytTillSkarpa((arbete) => arbete(db), {
    hamta: lasHemmen,
    original: lasKallbild,
    liten: (fil) => readFile(new URL(`../public${fil}`, import.meta.url)),
    spara: (hem, data) => laddaUpp(klient, hem, data),
    taBort: (filer) => raderaFiler(klient, filer),
  })
  console.log(`Bytta bilder: ${bytta}. Små bilder som är kvar: ${kvar}. Sidan visar de nya inom fem minuter.`)
})
