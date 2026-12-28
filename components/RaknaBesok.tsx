'use client'
import { useEffect } from 'react'
import { TESTVERSION } from '@/lib/testversion.ts'

/** Berättar att hemmet har öppnats. Inget sparas i webbläsaren, och går det fel märks det inte. */
export function RaknaBesok({ hem }: { hem: string }) {
  useEffect(() => {
    if (TESTVERSION) return
    fetch('/api/besok', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hem }),
    }).catch(() => {})
  }, [hem])
  return null
}
