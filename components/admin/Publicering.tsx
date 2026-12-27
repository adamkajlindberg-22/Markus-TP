'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { STATUS } from '@/lib/format.ts'
import type { Hemutkast } from '@/lib/hemutkast.ts'
import type { AdminHem } from '@/lib/maklare-sql.ts'
import { SakerKnapp } from '../SakerKnapp'
import { useKlar } from '../lagring'
import { useUppdrag } from './uppdrag'
import { useUtkast } from '../maklarutkast'

type Props = { hem: Pick<AdminHem, 'id' | 'slug' | 'syns' | 'status' | 'franMaklarringen'>; utanRum: number; bilder: number }

/** Visar om hemmet syns på sidan, vad som saknas och knappen som publicerar eller döljer. */
export function Publicering({ hem, utanRum, bilder }: Props) {
  const router = useRouter()
  const { utfor } = useUppdrag()
  const [utkast, setUtkast] = useUtkast<Hemutkast>(hem.id)
  const [pagar, setPagar] = useState(false)
  const osparat = Object.keys(utkast).length > 0
  const klar = useKlar()

  async function vaxla() {
    if (pagar) return
    setPagar(true)
    await utfor(
      { gor: 'publicera', id: hem.id, pa: !hem.syns },
      { klart: hem.syns ? 'Hemmet är dolt. Det ligger kvar bland utkasten.' : 'Hemmet är publicerat och syns på sidan' },
    )
    setPagar(false)
  }

  return (
    <section className="publ" aria-label="Publicering">
      <p>
        <b>{hem.syns ? 'Syns på sidan' : 'Utkast, syns inte på sidan'}</b>, {STATUS[hem.status].toLowerCase()}
      </p>
      <ul className="note">
        {bilder === 0 && <li>Hemmet har inga bilder än.</li>}
        {utanRum > 0 && (
          <li>
            <Link href={`/admin/hem/${hem.id}/bilder`}>
              {utanRum === 1 ? '1 bild visas inte' : `${utanRum} bilder visas inte`} förrän du har valt rum
            </Link>
          </li>
        )}
        {!hem.syns && hem.status !== 'sald' && <li>De som bevakar får mejl tidigast 15 minuter efter att du publicerat. Döljer du hemmet innan dess skickas inget.</li>}
        {klar && osparat && !hem.syns && <li>Du har ändringar som inte är sparade. De följer inte med när du publicerar.</li>}
      </ul>
      <div className="row">
        <button type="button" className={hem.syns ? 'btn line' : 'btn'} aria-disabled={pagar || undefined} onClick={vaxla}>
          {hem.syns ? 'Dölj hemmet' : 'Publicera hemmet'}
        </button>
        <Link className="link" prefetch={false} href={hem.syns ? `/hem/${hem.slug}` : `/admin/hem/${hem.id}/forhandsgranska`}>
          {hem.syns ? 'Visa på sidan' : 'Förhandsgranska'}
        </Link>
        {!hem.syns && !hem.franMaklarringen && (
          <SakerKnapp
            text="Radera utkastet"
            fraga="Tryck igen för att radera"
            gor={async () => {
              const svar = await utfor({ gor: 'radera', id: hem.id }, { klart: 'Utkastet är raderat' })
              if (!svar.ok) return
              setUtkast({})
              router.push('/admin')
            }}
          />
        )}
      </div>
    </section>
  )
}
