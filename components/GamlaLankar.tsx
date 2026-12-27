'use client'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { nyAdress } from '@/lib/gamla-lankar.ts'

/** Länkar till den förra sidan, till exempel /#hem-boulevarden-51, skickas vidare till rätt adress. */
export function GamlaLankar() {
  const router = useRouter()
  useEffect(() => {
    const vidare = () => {
      const adress = nyAdress(location.hash)
      if (adress) router.replace(adress)
    }
    vidare()
    addEventListener('hashchange', vidare)
    return () => removeEventListener('hashchange', vidare)
  }, [router])
  return null
}
