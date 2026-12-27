import Image from 'next/image'
import type { Bild } from '@/lib/typer.ts'

type Props = {
  bild: Bild | null
  /** Tom när texten intill redan säger vilket hem det är. */
  alt?: string
  /** Hur bred bilden blir på skärmen, så att webbläsaren hämtar rätt storlek. */
  sizes: string
  direkt?: boolean
}

export function Foto({ bild, alt = '', sizes, direkt }: Props) {
  if (!bild) return <div className="ph" />
  return (
    <div className={bild.typ === 'planritning' ? 'ph plan' : 'ph'}>
      <Image
        src={bild.fil}
        alt={alt}
        width={bild.bredd}
        height={bild.hojd}
        sizes={sizes}
        loading={direkt ? 'eager' : 'lazy'}
      />
    </div>
  )
}
