import { hamtaFil } from '@/lib/bildlager.ts'

export async function GET(_: Request, { params }: { params: Promise<{ fil: string[] }> }) {
  const fil = await hamtaFil((await params).fil.join('/'))
  if (!fil) return new Response(null, { status: 404 })
  // Varje uppladdning får ett eget namn, så en bild ändras aldrig under samma adress.
  return new Response(fil.body, { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' } })
}
