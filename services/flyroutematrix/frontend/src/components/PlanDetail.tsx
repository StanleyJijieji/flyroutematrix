import { useState, useEffect, useRef, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { plans } from '@/lib/api'
import type { Plan, Flight, Candidate, Stopover, Fare } from '@/types'
import { CitySearchInput } from './CitySearchInput'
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
  MapPin,
  Calendar,
  Sparkles,
  AlertCircle,
} from 'lucide-react'

interface PlanDetailProps {
  planId: number
  onBack: () => void
}

const STATUS_VARIANT: Record<string, 'secondary' | 'default' | 'brand' | 'outline'> = {
  draft: 'secondary',
  configured: 'outline',
  searching: 'default',
  results: 'default',
  analyzed: 'brand',
}

export function PlanDetail({ planId, onBack }: PlanDetailProps) {
  const { t } = useTranslation()
  const [plan, setPlan] = useState<Plan | null>(null)
  const [loading, setLoading] = useState(true)
  const [flights, setFlights] = useState<Flight[]>([])
  const [searchStep, setSearchStep] = useState(-1)
  const [analyzing, setAnalyzing] = useState(false)
  const [candidates, setCandidates] = useState<Candidate[]>([])

  // Editable stopovers (local working copy)
  const [editStopovers, setEditStopovers] = useState<Stopover[]>([])
  const [savingPlan, setSavingPlan] = useState(false)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])

  const loadPlan = useCallback(async () => {
    setLoading(true)
    try {
      const res = await plans.get(planId)
      const data = (res as any).data as Plan
      setPlan(data)
      setEditStopovers(data.stopovers ? data.stopovers.map((s) => ({ ...s })) : [])
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }, [planId])

  useEffect(() => {
    loadPlan()
  }, [loadPlan])

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout)
    }
  }, [])

  // ---- Stopover editing ----
  function addStopover() {
    setEditStopovers([...editStopovers, { city_code: '', priority: 50 }])
  }

  function removeStopover(idx: number) {
    setEditStopovers(editStopovers.filter((_, i) => i !== idx))
  }

  function updateStopover(idx: number, patch: Partial<Stopover>) {
    setEditStopovers(editStopovers.map((s, i) => (i === idx ? { ...s, ...patch } : s)))
  }

  async function handleSavePlan() {
    if (!plan) return
    setSavingPlan(true)
    try {
      await plans.update(planId, {
        stopovers: editStopovers
          .filter((s) => s.city_code)
          .map((s) => ({ city_code: s.city_code, priority: s.priority })),
      })
      toast.success(t('common.save'))
      await loadPlan()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSavingPlan(false)
    }
  }

  // ---- Search ----
  const searchStartTimeRef = useRef(0)

  async function handleSearch() {
    if (!plan) return
    // Reset state
    setFlights([])
    setCandidates([])
    setSearchStep(0)
    searchStartTimeRef.current = Date.now()

    // Clear any existing timers
    timersRef.current.forEach(clearTimeout)
    timersRef.current = []

    // Step 1 after 800ms
    const t1 = setTimeout(() => setSearchStep(1), 800)
    timersRef.current.push(t1)

    // Step 2 after 1600ms
    const t2 = setTimeout(() => setSearchStep(2), 1600)
    timersRef.current.push(t2)

    try {
      const res = await plans.search(planId)
      const data = (res as any).data
      const flightList: Flight[] = data?.flights || []
      // Wait for minimum animation time if API returns too fast
      const elapsed = Date.now() - searchStartTimeRef.current
      if (elapsed < 2400) {
        await new Promise((r) => setTimeout(r, 2400 - elapsed))
      }
      setFlights(flightList)
      setSearchStep(3)
      toast.success(`${flightList.length} flights`)
    } catch (e: any) {
      setSearchStep(-1)
      toast.error(e.message)
    }
  }

  // ---- Closure check ----
  const hasOutboundFare = plan?.fares?.some(
    (f: Fare) => f.origin === plan.origin_city
  ) ?? false
  const hasReturnFare = plan?.fares?.some(
    (f: Fare) => f.destination === plan.return_city
  ) ?? false
  const closureMet = hasOutboundFare && hasReturnFare

  // ---- Analyze ----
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
    const key = `${f.city_from} → ${f.city_to}`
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
        <Badge variant={STATUS_VARIANT[plan.status] || 'secondary'}>
          {t(`plan.status.${plan.status}` as any)}
        </Badge>
      </div>

      <div className="p-4 flex flex-col gap-4">
        {/* Plan info */}
        <Card className="p-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <div className="text-xs text-muted-foreground">{t('plan.origin')}</div>
                <div className="truncate font-medium">{plan.origin_city}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <div className="text-xs text-muted-foreground">{t('plan.return')}</div>
                <div className="truncate font-medium">{plan.return_city}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <div className="text-xs text-muted-foreground">{t('plan.departDate')}</div>
                <div className="truncate font-medium">{plan.depart_date}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <div className="text-xs text-muted-foreground">{t('plan.returnDate')}</div>
                <div className="truncate font-medium">{plan.return_date}</div>
              </div>
            </div>
          </div>
        </Card>

        {/* Stopovers section */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <Label className="text-sm font-semibold">{t('plan.stopovers')}</Label>
            <Button size="sm" variant="ghost" onClick={addStopover}>
              <Plus className="h-3 w-3 mr-1" />
              {t('plan.addStopover')}
            </Button>
          </div>
          <div className="flex flex-col gap-2">
            {editStopovers.map((s, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <CitySearchInput
                    value={s.city_code}
                    onChange={(code) => updateStopover(idx, { city_code: code })}
                    placeholder={t('plan.stopovers')}
                  />
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={s.priority}
                    onChange={(e) => updateStopover(idx, { priority: Number(e.target.value) })}
                    className="w-20 accent-brand"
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
          <div className="mt-3 flex justify-end">
            <Button size="sm" variant="outline" onClick={handleSavePlan} disabled={savingPlan}>
              {savingPlan && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
              {t('common.save')}
            </Button>
          </div>
        </Card>

        {/* Search button */}
        <div className="flex items-center gap-3">
          <Button
            variant="brand"
            onClick={handleSearch}
            disabled={searchStep >= 0 && searchStep < 3}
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
