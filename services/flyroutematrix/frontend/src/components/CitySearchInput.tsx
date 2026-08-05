import { useState, useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { cities } from '@/lib/api'
import type { City } from '@/types'
import { Input } from '@/components/ui/input'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface CitySearchInputProps {
  value: string
  onChange: (code: string) => void
  placeholder?: string
}

export function CitySearchInput({ value, onChange, placeholder }: CitySearchInputProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<City[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [loading, setLoading] = useState(false)
  const [selectedCity, setSelectedCity] = useState<City | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seqRef = useRef(0)

  // When value changes externally, fetch the display label
  useEffect(() => {
    if (!value) {
      setQuery('')
      setSelectedCity(null)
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
        setQuery(formatCity(found))
      } else {
        setQuery(value)
      }
    }).catch(() => setQuery(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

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

  function formatCity(c: City) {
    return `${c.code} · ${c.name} (${c.country_name || c.country_code})`
  }

  function handleInput(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value
    setQuery(val)
    if (selectedCity) {
      setSelectedCity(null)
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
    setQuery(formatCity(c))
    onChange(c.code)
    setShowDropdown(false)
    setResults([])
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
              onMouseEnter={(e) => {
                const target = e.currentTarget
                if (target.parentElement) {
                  target.parentElement.querySelectorAll('[data-active]').forEach((el) => el.removeAttribute('data-active'))
                }
              }}
            >
              <span className="flex-1 truncate">{formatCity(c)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
