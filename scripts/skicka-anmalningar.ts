import { medDatabas } from './databas.ts'

await medDatabas(async (db) => {
  // Läses in här, efter att .env har lästs.
  const [{ mejlaResten }, { mejlaMarkus }] = await Promise.all([import('../lib/anmalan-sql.ts'), import('../lib/post.ts')])
  const { skickade, fel } = await mejlaResten(db, mejlaMarkus)
  console.log(`Skickade: ${skickade}. Gick inte att skicka: ${fel.length}.`)
  for (const f of fel) console.error(f instanceof Error ? f.message : f)
  if (fel.length) process.exitCode = 1
})
