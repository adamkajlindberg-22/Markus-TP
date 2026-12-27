'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Ikon } from './Ikon'
import { listplats } from './listplats'

export function Tillbaka() {
  const router = useRouter()
  return (
    <div className="back">
      <Link
        className="link"
        href="/hem"
        onNavigate={(e) => {
          e.preventDefault()
          listplats.atervand = listplats.y > 0
          router.push(listplats.adress, { scroll: !listplats.atervand })
        }}
      >
        <Ikon namn="l" /> Alla hem
      </Link>
    </div>
  )
}
