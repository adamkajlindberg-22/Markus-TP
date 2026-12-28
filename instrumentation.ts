import type { Instrumentation } from 'next'

/** Körs en gång när servern startar. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { borjaBevaka } = await import('./lib/bevaka.ts')
  borjaBevaka()
}

/** Fel som ingen annan del av koden har tagit hand om. */
export const onRequestError: Instrumentation.onRequestError = async (fel, _fraga, { routePath }) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { larma } = await import('./lib/larm.ts')
  await larma('Servern kunde inte svara', fel, { sida: routePath })
}
