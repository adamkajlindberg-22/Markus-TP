export function brytEfter(ms: number) {
  const c = new AbortController()
  setTimeout(() => c.abort(), ms)
  return c.signal
}

/** En flik i taget gör det här. Svarar inte den andra fliken i tid fortsätter den här ändå. */
export async function ensam<T>(gor: () => Promise<T>, las = 'lindhe-konto'): Promise<T> {
  if (!navigator.locks) return gor()
  let fickTuren = false
  try {
    return await navigator.locks.request(las, { signal: brytEfter(8000) }, () => {
      fickTuren = true
      return gor()
    })
  } catch (fel) {
    if (fickTuren) throw fel
    return gor()
  }
}
