/** Körs en gång när servern startar. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { borjaBevaka } = await import('./lib/bevaka.ts')
  borjaBevaka()
}
