/** Ett tal som ser slumpmässigt ut men alltid blir detsamma för samma text (FNV-1a med efterblandning). */
function spridning(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Hemmen i en egen ordning för var och en i ett sveprum. Fick båda samma ordning skulle en gemensam träff
 * avslöja att den andra redan har sagt nej till hemmen före.
 */
export const blanda = <T extends { slug: string }>(hem: T[], fro: string): T[] =>
  hem
    .map((h) => ({ h, plats: spridning(`${fro} ${h.slug}`) }))
    .sort((a, b) => a.plats - b.plats)
    .map(({ h }) => h)
