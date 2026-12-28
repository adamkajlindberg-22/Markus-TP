'use client'
import Image from 'next/image'
import { useState } from 'react'
import type { Bild } from '@/lib/typer.ts'
import { Helskarm } from './Helskarm'
import { Ikon } from './Ikon'

export function Planritning({ namn, plan }: { namn: string; plan: Bild }) {
  const [oppen, setOppen] = useState(false)
  return (
    <div className="plan-b">
      <Image src={plan.fil} alt={plan.alt} width={plan.bredd} height={plan.hojd} sizes="(max-width: 1080px) 90vw, 60vw" />
      <button type="button" className="oppna" onClick={() => setOppen(true)}>
        <Ikon namn="stor" />
        <span>
          <span className="lang">Visa </span>planritningen<span className="lang"> i helskärm</span>
        </span>
      </button>
      {oppen && <Helskarm namn={namn} bilder={[plan]} start={0} stang={() => setOppen(false)} />}
    </div>
  )
}
