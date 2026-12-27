import { hemmet } from '@/lib/hem-data.ts'
import { kalenderfil } from '@/lib/kalender.ts'
import { SAJT_URL } from '@/lib/sajt.ts'

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const h = await hemmet((await params).slug)
  const visning = h?.visningar.find((v) => v.id === new URL(req.url).searchParams.get('visning'))
  if (!h || !visning) return new Response('Visningen finns inte längre.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  return new Response(kalenderfil(h, visning, SAJT_URL, new Date()), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="visning-${h.slug}.ics"`,
      'Cache-Control': 'no-store',
    },
  })
}
