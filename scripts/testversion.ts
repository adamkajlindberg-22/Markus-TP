import { spawnSync } from 'node:child_process'
import { appendFile, cp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { fyllMedHem, tillfalligDatabas } from '../tests/db/stod.ts'

/**
 * Bygger testversionen till mappen testversion/. Hemmen kommer från data/hem.json via en tillfällig databas,
 * så det som någon har ändrat eller skrivit lokalt följer aldrig med.
 */
const [adress = 'https://adamkajlindberg-22.github.io/Markus-TP'] = process.argv.slice(2)
const rot = fileURLToPath(new URL('../', import.meta.url))
const kopia = `${rot}.testversion/`
const ut = `${rot}testversion`

/** Det här kräver en server, eller gäller bara en sida som ska synas i sökmotorer. */
const UTAN = ['app/api', 'app/admin', 'app/bilder', 'app/logga-in/bekrafta', 'app/svep/[kod]', 'app/avregistrera', 'app/hem/[slug]/kalender', 'app/robots.ts', 'app/sitemap.ts']
const DELNINGSBILDER = ['app/opengraph-image.tsx', 'app/hem/[slug]/opengraph-image.tsx']

await rm(kopia, { recursive: true, force: true })
await mkdir(kopia)
for (const namn of ['app', 'components', 'lib', 'public', 'next.config.ts', 'tsconfig.json', 'package.json']) {
  await cp(rot + namn, kopia + namn, { recursive: true })
}
for (const namn of UTAN) await rm(kopia + namn, { recursive: true })
for (const namn of DELNINGSBILDER) await appendFile(kopia + namn, "\nexport const dynamic = 'force-static'\n")

const { db, stang } = await tillfalligDatabas('testversion')
try {
  await fyllMedHem(db)
  const { host, port, user, database } = db
  const { status } = spawnSync(process.execPath, [`${rot}node_modules/next/dist/bin/next`, 'build'], {
    cwd: kopia,
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: `postgresql://${user}@${host}:${port}/${database}`,
      NEXT_PUBLIC_TESTVERSION: 'ja',
      NEXT_PUBLIC_BAS: new URL(adress).pathname.replace(/\/$/, ''),
      PROJEKTROT: rot,
      SAJT_URL: adress,
      TILLAT_INDEXERING: 'nej',
    },
  })
  if (status !== 0) throw new Error('Testversionen gick inte att bygga')
} finally {
  await stang()
}

await rm(ut, { recursive: true, force: true })
await rename(`${kopia}out`, ut)
// Delningsbilderna saknar filändelse, och då vet GitHub Pages inte att de är bilder.
for (const namn of await readdir(ut, { recursive: true })) {
  const fil = `${ut}/${namn}`
  if (namn.endsWith('opengraph-image')) await rename(fil, `${fil}.png`)
  else if (/\.(html|txt)$/.test(namn)) await writeFile(fil, (await readFile(fil, 'utf8')).replaceAll('/opengraph-image?', '/opengraph-image.png?'))
}
// Utan filen hoppar GitHub Pages över mappar som börjar med understreck, och då saknas all kod.
await writeFile(`${ut}/.nojekyll`, '')
await rm(kopia, { recursive: true })
console.log(`Klart. Testversionen ligger i testversion/ och hör hemma på ${adress}/`)
