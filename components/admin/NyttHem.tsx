'use client'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { STATUS } from '@/lib/format.ts'
import { BOENDEFORMER, lasFalt, type Fel, type Hemfalt } from '@/lib/maklare.ts'
import { Textfalt, Valfalt } from './falt'
import { useUppdrag } from './uppdrag'

const ORDNING = ['titel', 'omrade', 'boendeform', 'status'] as const

export function NyttHem({ omraden }: { omraden: string[] }) {
  const router = useRouter()
  const { utfor } = useUppdrag()
  const formular = useRef<HTMLFormElement>(null)
  const [fel, setFel] = useState<Fel<keyof Hemfalt>>({})
  const [strul, setStrul] = useState('')
  const [sparar, setSparar] = useState(false)

  const visaFel = (nya: Fel<keyof Hemfalt>) => {
    setFel(nya)
    const forsta = ORDNING.find((k) => nya[k])
    if (forsta) formular.current?.querySelector<HTMLElement>(`[name=${forsta}]`)?.focus()
  }

  async function lagg(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (sparar) return
    setStrul('')
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const last = lasFalt(data)
    if ('fel' in last) return visaFel(last.fel)
    setSparar(true)
    const svar = await utfor({ gor: 'nytt', ...data }, { tyst: true })
    if (svar.ok) return router.push(`/admin/hem/${svar.id}`)
    setSparar(false)
    setStrul(svar.fel)
    if (svar.falt) visaFel(svar.falt)
  }

  return (
    <form className="frm" ref={formular} noValidate onSubmit={lagg}>
      <Textfalt etikett="Adress eller namn" namn="titel" hel fel={fel.titel} />
      <Textfalt etikett="Område" namn="omrade" list="omraden" fel={fel.omrade} />
      <datalist id="omraden">
        {omraden.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
      <Valfalt etikett="Boendeform" namn="boendeform" val={[['', 'Välj'], ...BOENDEFORMER.map((x) => [x, x] as const)]} fel={fel.boendeform} />
      <Valfalt etikett="Status" namn="status" defaultValue="snart" val={Object.entries(STATUS).filter(([k]) => k !== 'sald')} fel={fel.status} />
      {strul && (
        <p className="strul full" role="alert">
          {strul}
        </p>
      )}
      <div className="full">
        <button className="btn" aria-disabled={sparar || undefined}>
          {sparar ? 'Lägger till' : 'Lägg till hemmet'}
        </button>
      </div>
    </form>
  )
}
