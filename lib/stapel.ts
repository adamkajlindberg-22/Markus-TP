/** Närmaste jämna tal som är minst så stort som `n`, så att skalan får enkla tal även på mitten. */
export function jamntTak(n: number) {
  for (let tio = 1; ; tio *= 10) for (const steg of [4, 6, 8, 10, 12, 16, 20]) if (steg * tio >= n) return steg * tio
}
