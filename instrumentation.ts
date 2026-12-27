/** Körs en gång när servern startar. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { borjaSkickaOm } = await import('./lib/omtag.ts')
  borjaSkickaOm()
}
