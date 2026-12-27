'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ComponentProps, ReactNode } from 'react'
import { Ikon } from './Ikon'
import { useMinne } from './minnet'
import { useSajt } from './Sajt'

const HUVUDMENY = [
  ['/hem', 'Hem till salu'],
  ['/kvarteret', 'Kvarteret'],
  ['/svep', 'Svep'],
  ['/salja', 'Sälja'],
  ['/om', 'Om Markus'],
] as const

/** I testversionen slutar adresserna med ett snedstreck. */
const useAdress = () => usePathname().replace(/(.)\/$/, '$1')

export function Huvud() {
  const adress = useAdress()
  const { valj } = useSajt()
  const minne = useMinne()
  const antal = valj(minne.saved).length
  const har = (href: string) => (adress === href ? 'page' : undefined)

  const flik = (href: string, ikon: ComponentProps<typeof Ikon>['namn'], text: string, extra?: ReactNode) => (
    <Link
      href={href}
      aria-current={har(href)}
      className={adress === href || (href === '/hem' && adress.startsWith('/hem/')) ? 'on' : undefined}
    >
      <Ikon namn={ikon} />
      {text}
      {extra}
    </Link>
  )

  return (
    <>
      <header className="top">
        <Link className="mark" href="/">
          Markus Lindhé
        </Link>
        <nav aria-label="Huvudmeny">
          {HUVUDMENY.map(([href, text]) => (
            <Link key={href} href={href} aria-current={har(href)}>
              {text}
            </Link>
          ))}
        </nav>
        <Link className="ico" href="/sparat" aria-current={har('/sparat')}>
          <Ikon namn="heart" />
          Sparat <span className="cnt">{antal}</span>
        </Link>
        <Link className="ico" href="/konto" aria-current={har('/konto')}>
          <Ikon namn="user" />
          <span>{minne.prof?.name?.split(' ')[0] || 'Mitt konto'}</span>
        </Link>
      </header>
      <nav className="tabs-b" aria-label="Snabbmeny">
        {flik('/hem', 'home', 'Hem')}
        {flik('/kvarteret', 'map', 'Kvarteret')}
        {flik('/svep', 'cards', 'Svep')}
        {flik('/sparat', 'heart', 'Sparat', <span className="cnt">{antal}</span>)}
        {flik('/konto', 'user', 'Konto')}
      </nav>
    </>
  )
}

/** Svepet fyller hela skärmen, så där visas ingen sidfot. */
export const InteISvep = ({ children }: { children: ReactNode }) => (useAdress() === '/svep' ? null : children)
