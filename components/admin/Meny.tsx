'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Ikon } from '../Ikon'

export function Meny({ nya }: { nya: number }) {
  const adress = usePathname()
  const anmalningar = adress.startsWith('/admin/anmalningar')
  return (
    <nav className="adm" aria-label="Mäklarens meny">
      <Link href="/admin" aria-current={adress === '/admin' ? 'page' : undefined} className={anmalningar ? undefined : 'on'}>
        <Ikon namn="home" />
        Dina hem
      </Link>
      <Link href="/admin/anmalningar" aria-current={anmalningar ? 'page' : undefined} className={anmalningar ? 'on' : undefined}>
        <Ikon namn="mail" />
        Anmälningar
        {nya > 0 && (
          <span className="cnt">
            {nya}
            <span className="sr"> nya</span>
          </span>
        )}
      </Link>
      <Link href="/">
        <Ikon namn="user" />
        Besökarens sida
      </Link>
    </nav>
  )
}

export function Hemmeny({ id }: { id: string }) {
  const adress = usePathname()
  return (
    <nav className="seg" aria-label="Delar av hemmet">
      {[
        ['', 'Uppgifter'],
        ['/bilder', 'Bilder'],
        ['/visningar', 'Visningar'],
      ].map(([del, text]) => (
        <Link key={del} href={`/admin/hem/${id}${del}`} aria-current={adress === `/admin/hem/${id}${del}` ? 'page' : undefined}>
          {text}
        </Link>
      ))}
    </nav>
  )
}
