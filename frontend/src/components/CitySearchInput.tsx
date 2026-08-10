import { useState, useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { cities, localAirports } from '@/lib/api'
import type { City } from '@/types'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Loader2, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface CitySearchInputProps {
  value: string
  onChange: (code: string) => void
  onSelectCity?: (city: City | null) => void
  placeholder?: string
}

export function CitySearchInput({ value, onChange, onSelectCity, placeholder }: CitySearchInputProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<City[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [loading, setLoading] = useState(false)
  const [selectedCity, setSelectedCity] = useState<City | null>(null)
  const [airports, setAirports] = useState<string[]>([])
  const [loadingAirports, setLoadingAirports] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seqRef = useRef(0)

  // When value changes externally, fetch the display label
  useEffect(() => {
    if (!value) {
      setQuery('')
      setSelectedCity(null)
      setAirports([])
      return
    }
    if (selectedCity && selectedCity.code === value) return
    const mySeq = ++seqRef.current
    cities.search(value).then((res: any) => {
      if (mySeq !== seqRef.current) return
      const list: City[] = res.data || []
      const found = list.find((c) => c.code === value) || list[0]
      if (found) {
        setSelectedCity(found)
        fetchAirports(found)
      } else {
        setQuery(value)
      }
    }).catch(() => setQuery(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  // Fetch airport codes for a city - only large/medium, max 3
  async function fetchAirports(city: City) {
    setLoadingAirports(true)
    try {
      // Search by city name with type filter for large/medium airports
      const res = await localAirports.searchByCity(city.name)
      let airportList = (res as any).data || []
      // If no results by name, try by code
      if (airportList.length === 0) {
        const res2 = await localAirports.searchByCity(city.code)
        airportList = (res2 as any).data || []
      }
      // Filter to large/medium only, take max 3
      const codes = airportList
        .filter((a: any) => a.type === 'large_airport' || a.type === 'medium_airport')
        .map((a: any) => a.iata)
        .filter((c: string) => c && c.length > 0)
        .slice(0, 3)
      setAirports(codes)
    } catch {
      setAirports([])
    } finally {
      setLoadingAirports(false)
    }
  }

  // Click outside to close dropdown
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('click', onDocClick)
    return () => document.removeEventListener('click', onDocClick)
  }, [])

  // Cleanup debounce on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  function handleInput(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value
    setQuery(val)
    if (selectedCity) {
      setSelectedCity(null)
      setAirports([])
      onSelectCity?.(null)
      onChange('')
    }
    if (!val.trim()) {
      setResults([])
      setShowDropdown(false)
      return
    }
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setLoading(true)
    debounceRef.current = setTimeout(async () => {
      const mySeq = ++seqRef.current
      try {
        const res = await cities.search(val.trim())
        if (mySeq !== seqRef.current) return
        const list: City[] = res.data || []
        setResults(list)
        setShowDropdown(list.length > 0)
      } catch {
        setResults([])
        setShowDropdown(false)
      } finally {
        if (mySeq === seqRef.current) setLoading(false)
      }
    }, 300)
  }

  function selectCity(c: City) {
    setSelectedCity(c)
    setQuery('')
    onChange(c.code)
    onSelectCity?.(c)
    setShowDropdown(false)
    setResults([])
    fetchAirports(c)
  }

  function clearSelection() {
    setSelectedCity(null)
    setAirports([])
    setQuery('')
    onChange('')
    onSelectCity?.(null)
  }

  // Render selected state with flag + city + airports
  if (selectedCity && !query) {
    return (
      <div ref={rootRef} className="relative w-full">
        <div
          className="flex items-center gap-2 h-10 w-full rounded-full border border-border bg-transparent px-3 cursor-pointer hover:border-brand/40 transition-colors"
          onClick={clearSelection}
        >
          {/* Flag */}
          <span
            className={cn('fi', `fi-${selectedCity.country_code?.toLowerCase()}`)}
            style={{ minWidth: '1.25em', minHeight: '0.875em' }}
          />
          {/* City name */}
          <span className="text-sm font-medium truncate flex-1">
            {selectedCity.name}
          </span>
          {/* Airport codes */}
          {loadingAirports ? (
            <Loader2 className="h-3 w-3 animate-spin text-muted-foreground shrink-0" />
          ) : airports.length > 0 ? (
            <div className="flex items-center gap-1 shrink-0">
              {airports.map((code) => (
                <Badge key={code} variant="secondary" className="text-[10px] px-1.5 py-0">
                  {code}
                </Badge>
              ))}
            </div>
          ) : null}
          <X className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        </div>
      </div>
    )
  }

  return (
    <div ref={rootRef} className="relative w-full">
      <div className="relative">
        <Input
          type="text"
          value={query}
          onChange={handleInput}
          onFocus={() => results.length > 0 && setShowDropdown(true)}
          placeholder={placeholder}
          autoComplete="off"
          className="pr-8"
        />
        {loading && (
          <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
        )}
      </div>
      {showDropdown && results.length > 0 && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-border bg-popover shadow-lg max-h-60 overflow-y-auto">
          {results.map((c) => (
            <div
              key={c.code}
              className={cn(
                'flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-accent transition-colors',
                selectedCity?.code === c.code && 'bg-accent'
              )}
              onMouseDown={(e) => {
                e.preventDefault()
                selectCity(c)
              }}
            >
              <span
                className={cn('fi', `fi-${c.country_code?.toLowerCase()}`)}
                style={{ minWidth: '1.25em', minHeight: '0.875em' }}
              />
              <span className="flex-1 truncate">{c.name}</span>
              <span className="text-xs text-muted-foreground">{c.code}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
