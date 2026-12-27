'use client'
import { lagring } from './lagring'

/** Hemmen som lyste senast besökaren såg kartan, så att nya kan tändas nästa gång. */
export const kartminne = lagring<string[] | null>(
  'lindhe-kvarter',
  (json) => {
    const v: unknown = json && JSON.parse(json)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null
  },
  null,
)
