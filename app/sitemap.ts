import type { MetadataRoute } from 'next'
import { allaHem, senastSynkad } from '@/lib/hem-data.ts'
import { SAJT_URL } from '@/lib/sajt.ts'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const senast = (await senastSynkad()) ?? undefined
  return [
    ...['/', '/hem', '/kvarteret'].map((sida) => ({ url: SAJT_URL + sida, lastModified: senast })),
    ...['/svep', '/salja', '/om'].map((sida) => ({ url: SAJT_URL + sida })),
    ...(await allaHem()).map((h) => ({
      url: `${SAJT_URL}/hem/${h.slug}`,
      lastModified: h.synkad,
      images: h.foton.map((b) => SAJT_URL + b.fil),
    })),
  ]
}
