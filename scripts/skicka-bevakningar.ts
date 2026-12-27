import { medDatabas } from './databas.ts'

/** Gör samma sak som servern gör var femte minut: mejlar nya hem till dem som bevakar. */
await medDatabas(async (db) => {
  // Läses in här, efter att .env har lästs.
  const [{ skickaBevakningar }, { mejlaBevakning }] = await Promise.all([import('../lib/bevakning-sql.ts'), import('../lib/post.ts')])
  const { skickade, fel } = await skickaBevakningar(db, mejlaBevakning)
  console.log(`Skickade: ${skickade}. Gick inte att skicka: ${fel.length}.`)
  for (const f of fel) console.error(f instanceof Error ? f.message : f)
  if (fel.length) process.exitCode = 1
})
