'use client'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { STATUS } from '@/lib/format.ts'
import { BOENDEFORMER, lasFalt, type Fel, type Hemfalt } from '@/lib/maklare.ts'
import { useFannsUtkast, useUtkast } from '../maklarutkast'
import { Textfalt, Valfalt } from './falt'
import { Kvar } from './Kvar'
import { useUppdrag } from './uppdrag'

const ORDNING = ['titel', 'omrade', 'boendeform', 'status'] as const
const TOMT = { titel: '', omrade: '', boendeform: '', status: 'snart' }

export function NyttHem({ omraden }: { omraden: string[] }) {
  const router = useRouter()
  const { utfor } = useUppdrag()
  const formular = useRef<HTMLFormElement>(null)
  const [utkast, setUtkast] = useUtkast<typeof TOMT>('nytt')
  const fannsUtkast = useFannsUtkast(Object.keys(utkast).length > 0)
  const varden = { ...TOMT, ...utkast }
  const [fel, setFel] = useState<Fel<keyof Hemfalt>>({})
  const [strul, setStrul] = useState('')
  const [sparar, setSparar] = useState(false)

  const visaFel = (nya: Fel<keyof Hemfalt>) => {
    setFel(nya)
    const forsta = ORDNING.find((k) => nya[k])
    if (forsta) formular.current?.querySelector<HTMLElement>(`[name=${forsta}]`)?.focus()
  }

  async function lagg(e: FormEvent) {
    e.preventDefault()
    if (sparar) return
    setStrul('')
    const last = lasFalt(varden)
    if ('fel' in last) return visaFel(last.fel)
    setSparar(true)
    const svar = await utfor({ gor: 'nytt', ...varden }, { tyst: true })
    if (svar.ok) {
      setUtkast({})
      return router.push(`/admin/hem/${svar.id}`)
    }
    setSparar(false)
    setStrul(svar.fel)
    if (svar.falt) visaFel(svar.falt)
  }

  const satt = (k: keyof typeof TOMT) => ({
    namn: k,
    value: varden[k],
    fel: fel[k],
    onChange: (e: { target: { value: string } }) => {
      const { value } = e.target
      setUtkast((u) => ({ ...u, [k]: value }))
      setFel(({ [k]: _, ...kvar }) => kvar)
    },
  })

  return (
    <form className="frm" ref={formular} noValidate onSubmit={lagg}>
      {fannsUtkast && <Kvar borjaOm={() => setUtkast({})} />}
      <Textfalt etikett="Adress eller namn" hel {...satt('titel')} />
      <Textfalt etikett="Område" list="omraden" {...satt('omrade')} />
      <datalist id="omraden">
        {omraden.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
      <Valfalt etikett="Boendeform" val={[['', 'Välj'], ...BOENDEFORMER.map((x) => [x, x] as const)]} {...satt('boendeform')} />
      <Valfalt etikett="Status" val={Object.entries(STATUS).filter(([k]) => k !== 'sald')} {...satt('status')} />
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
