import { med } from './databas.ts'
import { forminska } from './forminska.ts'
import { Hamtfel } from './hamtning.ts'
import { korHamtning } from './hamtning-sql.ts'
import { laddaUpp, raderaFiler } from './hink.ts'
import { hamtaSida, lasHemmen, lasKallbild } from './maklarringen.ts'
import { mejlaHamtfel } from './post.ts'
import { serverklient } from './serverklient.ts'

/** Kortare än HOGST_TID i hamtning-sql.ts, så att en långsam hämtning alltid är slut innan nästa får börja. */
const LANGST = 8 * 60 * 1000

/** Hämtar hemmen från Markus sida hos Mäklarringen. Ingen är inloggad här, så servern använder sin egen nyckel. */
export function hamtaHem() {
  const klient = serverklient()
  const slut = Date.now() + LANGST
  const iTid = () => {
    if (Date.now() > slut) throw new Hamtfel('Hämtningen tog för lång tid.')
  }
  return korHamtning(med, {
    hamta: () =>
      lasHemmen((url) => {
        iTid()
        return hamtaSida(url)
      }),
    async spara(hem, url) {
      iTid()
      const original = await lasKallbild(url)
      const bild = original && (await forminska(original))
      return bild && { fil: await laddaUpp(klient, hem, bild.data), bredd: bild.bredd, hojd: bild.hojd }
    },
    taBort: (filer) => raderaFiler(klient, filer),
    varna: mejlaHamtfel,
  })
}
