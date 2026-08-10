import { useState, useEffect, useRef } from 'react'
import { cities } from '@/lib/api'
import type { City } from '@/types'

/**
 * Resolve an array of city codes to City objects (with name, country_code, etc.)
 * Uses the cities.search API with code matching, caches results.
 */
export function useCityMap(codes: string[]) {
  const [cityMap, setCityMap] = useState<Record<string, City>>({})
  const cacheRef = useRef<Record<string, City>>({})
  const seqRef = useRef(0)

  useEffect(() => {
    const uniqueCodes = [...new Set(codes.filter(Boolean))]
    if (uniqueCodes.length === 0) return

    const missing = uniqueCodes.filter((c) => !cacheRef.current[c])
    if (missing.length === 0) {
      // All cached - build map from cache
      const map: Record<string, City> = {}
      for (const c of uniqueCodes) {
        if (cacheRef.current[c]) map[c] = cacheRef.current[c]
      }
      setCityMap(map)
      return
    }

    const mySeq = ++seqRef.current
    Promise.all(
      missing.map(async (code) => {
        try {
          const res = await cities.search(code)
          const list: City[] = (res as any).data || []
          const found = list.find((c) => c.code === code) || list[0]
          if (found) cacheRef.current[code] = found
          return found
        } catch {
          return null
        }
      }),
    ).then(() => {
      if (mySeq !== seqRef.current) return
      const map: Record<string, City> = {}
      for (const c of uniqueCodes) {
        if (cacheRef.current[c]) map[c] = cacheRef.current[c]
      }
      setCityMap(map)
    })
  }, [codes.join(',')])

  return cityMap
}

/**
 * Get a single city by code (non-hook, for one-off lookups)
 */
export async function resolveCity(code: string): Promise<City | null> {
  if (!code) return null
  try {
    const res = await cities.search(code)
    const list: City[] = (res as any).data || []
    return list.find((c) => c.code === code) || list[0] || null
  } catch {
    return null
  }
}
