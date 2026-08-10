import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { parseISO } from 'date-fns'
import { plans } from '@/lib/api'
import { useCityMap } from '@/lib/useCityMap'
import type { Plan, Flight, Candidate, Stopover, Fare } from '@/types'
import type { DateRange } from 'react-day-picker'
import { CitySearchInput } from './CitySearchInput'
import { RangePicker } from '@/components/base/date-picker'
import { MultiStepLoader } from './MultiStepLoader'
import { FlightCard } from './FlightCard'
import { AnalysisResults } from './AnalysisResults'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  ArrowLeft,
  Plus,
  Search,
  Loader2,
  Plane,
  Sparkles,
  AlertCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface PlanDetailProps {
  planId: number
  onBack: () => void
}

const MAX_TARGET_CITIES = 8

export function PlanDetail({ planId, onBack }: PlanDetailProps) {
  const { t } = useTranslation()
  const [plan, setPlan] = useState<Plan | null>(null)
  const [loading, setLoading] = useState(true)
  const [flights, setFlights] = useState<Flight[]>([])
  const [searchStep, setSearchStep] = useState(-1)
  const [analyzing, setAnalyzing] = useState(false)
  const [candidates, setCandidates] = useState<Candidate[]>([])

  // Editable fields (local working copy)
  const [editDateRange, setEditDateRange] = useState<DateRange | undefined>(undefined)
  const [editOrigin, setEditOrigin] = useState('')
  const [editReturn, setEditReturn] = useState('')
  const [editStopovers, setEditStopovers] = useState<Stopover[]>([])
  const [savingField, setSavingField] = useState<string | null>(null)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const saveSeqRef = useRef(0)

  const loadPlan = useCallback(async () => {
    setLoading(true)
    try {
      const res = await plans.get(planId)
      const data = (res as any).data as Plan
      setPlan(data)
      setEditOrigin(data.origin_city)
      setEditReturn(data.return_city)
      setEditStopovers(data.stopovers ? data.stopovers.map((s) => ({ ...s })) : [])
      if (data.depart_date && data.return_date) {
        setEditDateRange({
          from: parseISO(data.depart_date),
          to: parseISO(data.return_date),
        })
      }
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }, [planId])

  useEffect(() => {
    loadPlan()
  }, [loadPlan])

  useEffect(() => {
    return () => { timersRef.current.forEach(clearTimeout) }
  }, [])

  // Resolve city codes for display
  const allCityCodes = useMemo(() => {
    if (!plan) return []
    const codes: string[] = [plan.origin_city, plan.return_city]
    if (plan.stopovers) plan.stopovers.forEach((s) => s.city_code && codes.push(s.city_code))
    return [...new Set(codes)]
  }, [plan])
  const cityMap = useCityMap(allCityCodes)

  // ---- Auto-save helpers ----
  async function autoSave(data: Record<string, any>, fieldName: string) {
    const mySeq = ++saveSeqRef.current
    setSavingField(fieldName)
    try {
      await plans.update(planId, data)
      if (mySeq === saveSeqRef.current) {
        setSavingField(null)
      }
    } catch (e: any) {
      if (mySeq === saveSeqRef.current) {
        setSavingField(null)
        toast.error(e.message)
      }
    }
  }

  // ---- Date range change ----
  function handleDateChange(range: DateRange | undefined) {
    setEditDateRange(range)
    if (!range?.from || !range?.to || !plan) return
    const depart = range.from ? range.from.toISOString().slice(0, 10) : ''
    const ret = range.to ? range.to.toISOString().slice(0, 10) : ''
    if (depart !== plan.depart_date || ret !== plan.return_date) {
      autoSave({ depart_date: depart, return_date: ret }, 'date')
    }
  }

  // ---- Origin/Return city change ----
  function handleOriginChange(code: string) {
    setEditOrigin(code)
    if (code && code !== plan?.origin_city) {
      autoSave({ origin_city: code }, 'origin')
    }
  }

  function handleReturnChange(code: string) {
    setEditReturn(code)
    if (code && code !== plan?.return_city) {
      autoSave({ return_city: code }, 'return')
    }
  }

  // ---- Stopover editing ----
  function addStopover() {
    if (editStopovers.length >= MAX_TARGET_CITIES) {
      toast.error(t('plan.maxCitiesReached'))
      return
    }
    setEditStopovers([...editStopovers, { city_code: '', priority: 50 }])
  }

  function removeStopover(idx: number) {
    const next = editStopovers.filter((_, i) => i !== idx)
    setEditStopovers(next)
    autoSave({ stopovers: next.filter((s) => s.city_code).map((s) => ({ city_code: s.city_code, priority: s.priority })) }, 'stopovers')
  }

  function updateStopoverCity(idx: number, code: string) {
    const next = editStopovers.map((s, i) => (i === idx ? { ...s, city_code: code } : s))
    setEditStopovers(next)
    if (code) {
      autoSave({ stopovers: next.filter((s) => s.city_code).map((s) => ({ city_code: s.city_code, priority: s.priority })) }, 'stopovers')
    }
  }

  // Auto-save priority on change (debounced)
  const priorityDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  function updateStopoverPriority(idx: number, priority: number) {
    const next = editStopovers.map((s, i) => (i === idx ? { ...s, priority } : s))
    setEditStopovers(next)
    if (priorityDebounceRef.current) clearTimeout(priorityDebounceRef.current)
    priorityDebounceRef.current = setTimeout(() => {
      autoSave({ stopovers: next.filter((s) => s.city_code).map((s) => ({ city_code: s.city_code, priority: s.priority })) }, 'priority')
    }, 500)
  }

  // ---- Search ----
  async function handleSearch() {
    if (!plan) return
    setFlights([])
    setCandidates([])
    setSearchStep(0)
    timersRef.current.forEach(clearTimeout)
    timersRef.current = []
    timersRef.current.push(setTimeout(() => setSearchStep(1), 800))
    timersRef.current.push(setTimeout(() => setSearchStep(2), 1600))

    try {
      const res = await plans.search(planId)
      const data = (res as any).data
      const flightList: Flight[] = data?.flights || []
      setFlights(flightList)
      setSearchStep(3)
      toast.success(`${flightList.length} flights`)
    } catch (e: any) {
      setSearchStep(-1)
      toast.error(e.message)
    }
  }

  // ---- Analyze ----
  const hasOutboundFare = plan?.fares?.some((f: Fare) => f.origin === plan.origin_city) ?? false
  const hasReturnFare = plan?.fares?.some((f: Fare) => f.destination === plan.return_city) ?? false
  const closureMet = hasOutboundFare && hasReturnFare

  async function handleAnalyze() {
    if (!plan || !closureMet) return
    setAnalyzing(true)
    setCandidates([])
    try {
      const res = await plans.analyze(planId)
      const data = (res as any).data
      setCandidates(data || [])
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setAnalyzing(false)
    }
  }

  // ---- Group flights by city pair ----
  const flightGroups = flights.reduce<Record<string, Flight[]>>((acc, f) => {
    const fromCity = cityMap[f.city_from]?.name || f.city_from
    const toCity = cityMap[f.city_to]?.name || f.city_to
    const key = `${fromCity} → ${toCity}`
    if (!acc[key]) acc[key] = []
    acc[key].push(f)
    return acc
  }, {})

  const searchSteps = [
    t('search.steps.analyze'),
    t('search.steps.airports'),
    t('search.steps.flights'),
  ]

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        {t('common.loading')}
      </div>
    )
  }

  if (!plan) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        {t('common.loading')}
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b border-border sticky top-0 bg-background z-10">
        <Button size="icon" variant="ghost" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h2 className="text-lg font-semibold flex-1 truncate">{plan.name}</h2>
        <Button size="sm" variant="outline" className="shrink-0">
          {savingField && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
          {t('common.editPlan')}
        </Button>
      </div>

      <div className="p-4 flex flex-col gap-4">
        {/* Editable plan fields - same structure as create dialog */}
        <Card className="p-4">
          <div className="flex flex-col gap-4">
            {/* 1. Travel Date */}
            <div className="flex flex-col gap-1.5">
              <Label>{t('plan.travelDate')}</Label>
              <RangePicker
                value={editDateRange}
                onChange={handleDateChange}
                placeholder={t('plan.travelDate')}
                numberOfMonths={1}
              />
            </div>

            {/* 2. Origin City */}
            <div className="flex flex-col gap-1.5">
              <Label>{t('plan.origin')}</Label>
              <CitySearchInput
                value={editOrigin}
                onChange={handleOriginChange}
                placeholder={t('plan.origin')}
              />
            </div>

            {/* 3. Target Cities with priority */}
            <div className="flex flex-col gap-2">
              <Label>{t('plan.stopovers')}</Label>
              <div className="flex flex-col gap-2">
                {editStopovers.map((s, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <CitySearchInput
                        value={s.city_code}
                        onChange={(code) => updateStopoverCity(idx, code)}
                        placeholder={t('plan.stopovers')}
                      />
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={s.priority}
                        onChange={(e) => updateStopoverPriority(idx, Number(e.target.value))}
                        className="w-16 accent-brand"
                        title={t('plan.priority')}
                      />
                      <span className="text-xs text-muted-foreground w-7 text-right">{s.priority}</span>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => removeStopover(idx)}
                    >
                      ✕
                    </Button>
                  </div>
                ))}
                {editStopovers.length === 0 && (
                  <div className="text-xs text-muted-foreground text-center py-2">
                    {t('plan.addStopover')}
                  </div>
                )}
              </div>
              <Button size="sm" variant="outline" onClick={addStopover} disabled={editStopovers.length >= MAX_TARGET_CITIES} className="w-full">
                <Plus className="h-3 w-3 mr-1" />
                {t('plan.addStopover')}
              </Button>
            </div>

            {/* 4. Return City */}
            <div className="flex flex-col gap-1.5">
              <Label>{t('plan.return')}</Label>
              <CitySearchInput
                value={editReturn}
                onChange={handleReturnChange}
                placeholder={t('plan.return')}
              />
            </div>
          </div>
        </Card>

        {/* Search button - centered, wider */}
        <div className="flex justify-center">
          <Button
            variant="brand"
            onClick={handleSearch}
            disabled={searchStep >= 0 && searchStep < 3}
            className="w-3/4"
          >
            {(searchStep >= 0 && searchStep < 3) ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1" />
            ) : (
              <Search className="h-4 w-4 mr-1" />
            )}
            {t('plan.search')}
          </Button>
        </div>

        {/* Multi-step loader */}
        {searchStep >= 0 && searchStep < 3 && (
          <MultiStepLoader step={searchStep} steps={searchSteps} />
        )}

        {/* Closure hint */}
        {flights.length > 0 && !closureMet && (
          <div className="flex items-center gap-2 rounded-lg border border-orange-500/30 bg-orange-500/10 p-3 text-sm text-orange-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{t('plan.closureHint')}</span>
          </div>
        )}

        {/* Flights */}
        {flights.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Plane className="h-4 w-4 text-muted-foreground" />
              <h3 className="text-sm font-semibold">{t('plan.search')}</h3>
              <Badge variant="secondary">{flights.length}</Badge>
            </div>

            {Object.entries(flightGroups).map(([key, groupFlights]) => (
              <div key={key} className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium">{key}</span>
                  <Separator className="flex-1" />
                  <span>{groupFlights.length}</span>
                </div>
                <div className="grid gap-2">
                  {groupFlights.map((f, i) => (
                    <FlightCard
                      key={`${f.flight_no}-${i}`}
                      flight={f}
                      planId={planId}
                      onFareSaved={loadPlan}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {flights.length === 0 && searchStep === 3 && (
          <div className="text-center py-8 text-muted-foreground text-sm">
            {t('plan.noFlights')}
          </div>
        )}

        {/* Analyze button */}
        {flights.length > 0 && (
          <>
            <Separator />
            <div className="flex items-center gap-3">
              <Button
                variant="default"
                onClick={handleAnalyze}
                disabled={!closureMet || analyzing}
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1" />
                ) : (
                  <Sparkles className="h-4 w-4 mr-1" />
                )}
                {t('plan.analyze')}
              </Button>
              {!closureMet && (
                <span className="text-xs text-muted-foreground">{t('plan.closureHint')}</span>
              )}
            </div>
          </>
        )}

        {/* Candidates */}
        {candidates.length > 0 && plan && (
          <>
            <Separator />
            <AnalysisResults candidates={candidates} plan={plan} />
          </>
        )}
      </div>
    </div>
  )
}
