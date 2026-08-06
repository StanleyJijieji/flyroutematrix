import { useEffect, useRef } from 'react'
import { cities } from '@/lib/api'
import type { City } from '@/types'

const HOTSPOT_CODES = [
  'JFK','NRT','LAX','LHR','CDG','SHA','PEK','ORD','ICN','SFO',
  'DFW','IAD','IAH','HKG','SIN','YYZ','BOS','SYD','SVO','BOM',
  'GRU','MEL','MEX','IST','MAD','AMS','FRA','ZRH','BKK','MIA',
  'JKT','BER','DXB','STO','DEL','VIE','MUC','EZE','SZX','CAN',
  'FCO','CPH','WAW','TLV','DOH','YVR','BRU','SCL','LIS','OSL',
]

function formatCity(c: City) {
  return `${c.code} · ${c.name} (${c.country_name || c.country_code})`
}

async function fetchCity(code: string): Promise<City | null> {
  try {
    const res = await cities.search(code)
    const list: City[] = (res as any).data || []
    return list.find((c) => c.code === code) || list[0] || null
  } catch {
    return null
  }
}

export interface GlobeProps {
  /** City codes that form the current route (for drawing arcs) */
  routeCities?: string[]
  className?: string
}

export default function Globe({ routeCities, className }: GlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<any>(null)
  const cityCacheRef = useRef<Map<string, City>>(new Map())

  // Initialize globe
  useEffect(() => {
    let cancelled = false
    const el = containerRef.current
    if (!el) return

    function init() {
      if (cancelled || !el || globeRef.current) return
      const w = el.clientWidth
      const h = el.clientHeight
      if (w === 0 || h === 0) {
        setTimeout(init, 100)
        return
      }

      import('globe.gl').then(({ default: Globe }) => {
        if (cancelled) return
        globeRef.current = new Globe(el)
          .globeImageUrl('//unpkg.com/three-globe/example/img/earth-night.jpg')
          .backgroundColor('#0a0a0a')
          .width(w)
          .height(h)
          .pointsData([])
          .pointColor((d: any) => d.color || '#4a9eff')
          .pointAltitude((d: any) => d.altitude ?? 0.01)
          .pointRadius((d: any) => d.radius ?? 0.3)
          .pointLabel((d: any) => d.label)
          .arcsData([])
          .arcColor(() => '#ffaa00')
          .arcDashLength(0.5)
          .arcDashGap(0.3)
          .arcDashAnimateTime(2000)
          .arcStroke(0.5)
          .arcAltitude(0.25)
        loadHotspots()
      }).catch((e) => {
        console.error('globe.gl load failed:', e)
      })
    }

    async function loadHotspots() {
      const results = await Promise.all(HOTSPOT_CODES.map(fetchCity))
      const hotspots: any[] = []
      results.forEach((c) => {
        if (c) {
          cityCacheRef.current.set(c.code, c)
          hotspots.push({
            lat: c.lat,
            lng: c.lng,
            label: formatCity(c),
            color: '#4a9eff',
            radius: 0.3,
            altitude: 0.01,
          })
        }
      })
      if (globeRef.current && !cancelled) {
        globeRef.current.pointsData(hotspots)
      }
    }

    init()

    function onResize() {
      if (!globeRef.current || !el) return
      globeRef.current.width(el.clientWidth).height(el.clientHeight)
    }
    window.addEventListener('resize', onResize)

    return () => {
      cancelled = true
      window.removeEventListener('resize', onResize)
    }
  }, [])

  // Update arcs when routeCities changes
  useEffect(() => {
    if (!globeRef.current) return
    if (!routeCities || routeCities.length === 0) {
      globeRef.current.arcsData([])
      return
    }

    (async () => {
      // Ensure all route cities are in cache
      const missing = routeCities.filter((c) => c && !cityCacheRef.current.has(c))
      if (missing.length > 0) {
        const results = await Promise.all(missing.map(fetchCity))
        results.forEach((c) => {
          if (c) cityCacheRef.current.set(c.code, c)
        })
      }

      const arcs: any[] = []
      for (let i = 0; i < routeCities.length - 1; i++) {
        const a = cityCacheRef.current.get(routeCities[i])
        const b = cityCacheRef.current.get(routeCities[i + 1])
        if (a && b) {
          arcs.push({ startLat: a.lat, startLng: a.lng, endLat: b.lat, endLng: b.lng })
        }
      }
      // Close the loop
      if (routeCities.length > 2) {
        const first = cityCacheRef.current.get(routeCities[0])
        const last = cityCacheRef.current.get(routeCities[routeCities.length - 1])
        if (first && last) {
          arcs.push({ startLat: last.lat, startLng: last.lng, endLat: first.lat, endLng: first.lng })
        }
      }

      // Update points to highlight route cities
      const allPoints = [
        ...HOTSPOT_CODES
          .map((code) => cityCacheRef.current.get(code))
          .filter(Boolean)
          .map((c) => ({
            lat: c!.lat, lng: c!.lng, label: formatCity(c!),
            color: '#4a9eff', radius: 0.3, altitude: 0.01,
          })),
        ...routeCities
          .map((code) => cityCacheRef.current.get(code))
          .filter(Boolean)
          .map((c) => ({
            lat: c!.lat, lng: c!.lng, label: formatCity(c!),
            color: '#ffaa00', radius: 0.4, altitude: 0.015,
          })),
      ]
      globeRef.current.arcsData(arcs)
      globeRef.current.pointsData(allPoints)
    })()
  }, [routeCities])

  return <div ref={containerRef} className={className} style={{ width: '100%', height: '100%' }} />
}
