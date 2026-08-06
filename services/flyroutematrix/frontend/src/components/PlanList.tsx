import { useState, useEffect, useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { format, differenceInCalendarDays } from 'date-fns'
import { plans } from '@/lib/api'
import type { Plan, UserProfile, City } from '@/types'
import type { DateRange } from 'react-day-picker'
import { CitySearchInput } from './CitySearchInput'
import { RangePicker } from '@/components/base/date-picker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Plus, MapPin, Calendar, Plane, Loader2, AlertCircle } from 'lucide-react'

interface PlanListProps {
  onSelect: (planId: number) => void
  user?: UserProfile
}

const STATUS_VARIANT: Record<string, 'secondary' | 'default' | 'brand' | 'outline'> = {
  draft: 'secondary',
  configured: 'outline',
  searching: 'default',
  results: 'default',
  analyzed: 'brand',
}

const MAX_TARGET_CITIES = 8

// Chinese holiday date ranges for 2025-2027
const HOLIDAYS: { name: string; start: string; end: string }[] = [
  { name: '春节', start: '2025-01-25', end: '2025-02-09' },
  { name: '五一', start: '2025-05-01', end: '2025-05-05' },
  { name: '端午', start: '2025-05-31', end: '2025-06-02' },
  { name: '国庆', start: '2025-10-01', end: '2025-10-08' },
  { name: '春节', start: '2026-02-14', end: '2026-02-22' },
  { name: '五一', start: '2026-05-01', end: '2026-05-05' },
  { name: '端午', start: '2026-06-19', end: '2026-06-21' },
  { name: '中秋', start: '2026-09-25', end: '2026-09-27' },
  { name: '国庆', start: '2026-10-01', end: '2026-10-07' },
  { name: '春节', start: '2027-02-10', end: '2027-02-17' },
  { name: '五一', start: '2027-05-01', end: '2027-05-05' },
  { name: '国庆', start: '2027-10-01', end: '2027-10-07' },
]

function detectHoliday(departDate: string): string | null {
  if (!departDate) return null
  for (const h of HOLIDAYS) {
    if (departDate >= h.start && departDate <= h.end) {
      return h.name
    }
  }
  return null
}

function generatePlanName(
  targetCities: City[],
  dateRange: DateRange | undefined,
): string {
  if (targetCities.length === 0 || !dateRange?.from) return ''

  const cityNames = targetCities.map((c) => c.name).join('、')
  const days = dateRange.to
    ? differenceInCalendarDays(dateRange.to, dateRange.from) + 1
    : 1

  const departStr = format(dateRange.from, 'yyyy-MM-dd')
  const holiday = detectHoliday(departStr)

  if (holiday) {
    return `${cityNames}${holiday}${days}日游`
  }
  return `${cityNames} ${days}日游`
}

export function PlanList({ onSelect }: PlanListProps) {
  const { t } = useTranslation()
  const [planList, setPlanList] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)

  // Form state
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined)
  const [originCity, setOriginCity] = useState('')
  const [originCityObj, setOriginCityObj] = useState<City | null>(null)
  const [returnCity, setReturnCity] = useState('')
  const [returnCityObj, setReturnCityObj] = useState<City | null>(null)
  const [targetCities, setTargetCities] = useState<{ code: string; city: City | null }[]>([{ code: '', city: null }])
  const [name, setName] = useState('')
  const nameEditedRef = useRef(false)

  const loadPlans = useCallback(async () => {
    setLoading(true)
    try {
      const res = await plans.list()
      setPlanList((res as any).data || [])
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPlans()
  }, [loadPlans])

  // Auto-generate plan name when target cities or date range change
  useEffect(() => {
    if (nameEditedRef.current) return
    const cityObjects = targetCities
      .map((tc) => tc.city)
      .filter((c): c is City => c !== null)
    const generated = generatePlanName(cityObjects, dateRange)
    setName(generated)
  }, [targetCities, dateRange])

  function resetForm() {
    setDateRange(undefined)
    setOriginCity('')
    setOriginCityObj(null)
    setReturnCity('')
    setReturnCityObj(null)
    setTargetCities([{ code: '', city: null }])
    setName('')
    nameEditedRef.current = false
  }

  function addTargetCity() {
    if (targetCities.length >= MAX_TARGET_CITIES) {
      toast.error(t('plan.maxCitiesReached'))
      return
    }
    setTargetCities([...targetCities, { code: '', city: null }])
  }

  function removeTargetCity(idx: number) {
    setTargetCities(targetCities.filter((_, i) => i !== idx))
  }

  function updateTargetCity(idx: number, code: string, city: City | null) {
    setTargetCities(targetCities.map((tc, i) => (i === idx ? { code, city } : tc)))
  }

  function handleOriginSelect(city: City | null) {
    setOriginCityObj(city)
    if (city) {
      // Pre-fill return city with origin
      if (!returnCity || !returnCityObj) {
        setReturnCity(city.code)
        setReturnCityObj(city)
      }
    }
  }

  function handleReturnSelect(city: City | null) {
    setReturnCityObj(city)
  }

  function handleNameChange(e: React.ChangeEvent<HTMLInputElement>) {
    nameEditedRef.current = true
    setName(e.target.value)
  }

  async function handleCreate() {
    const departDate = dateRange?.from ? format(dateRange.from, 'yyyy-MM-dd') : ''
    const returnDate = dateRange?.to ? format(dateRange.to, 'yyyy-MM-dd') : ''

    if (!departDate || !returnDate) {
      toast.error(t('plan.travelDate'))
      return
    }
    if (!originCity) {
      toast.error(t('plan.origin'))
      return
    }
    const validTargetCities = targetCities.filter((tc) => tc.code)
    if (validTargetCities.length === 0) {
      toast.error(t('plan.stopovers'))
      return
    }
    if (!name.trim()) {
      toast.error(t('plan.name'))
      return
    }

    setCreating(true)
    try {
      await plans.create({
        name: name.trim(),
        origin_city: originCity,
        return_city: returnCity || originCity,
        depart_date: departDate,
        return_date: returnDate,
        stopovers: validTargetCities.map((tc) => ({ city_code: tc.code, priority: 50 })),
      })
      toast.success(t('common.confirm'))
      resetForm()
      setShowCreate(false)
      await loadPlans()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setCreating(false)
    }
  }

  const reachedMaxCities = targetCities.length >= MAX_TARGET_CITIES

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
        <h2 className="text-lg font-semibold">{t('plan.title')}</h2>
        <Button variant="brand" size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4 mr-1" />
          {t('plan.create')}
        </Button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin mr-2" />
            {t('common.loading')}
          </div>
        ) : planList.length === 0 ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground text-sm">
            {t('plan.empty')}
          </div>
        ) : (
          <div className="grid gap-3">
            {planList.map((plan) => (
              <Card
                key={plan.id}
                className="p-4 cursor-pointer hover:border-brand/40 transition-all"
                onClick={() => onSelect(plan.id)}
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <h3 className="font-semibold text-sm truncate flex-1">{plan.name}</h3>
                  <Badge variant={STATUS_VARIANT[plan.status] || 'secondary'}>
                    {t(`plan.status.${plan.status}` as any)}
                  </Badge>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-2">
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {plan.origin_city}
                    {plan.return_city && plan.return_city !== plan.origin_city && (
                      <> → {plan.return_city}</>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-2">
                  <Calendar className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {plan.depart_date} ~ {plan.return_date}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Plane className="h-3 w-3 shrink-0" />
                  <span>{t('plan.stopovers')}: {plan.stopovers?.length || 0}</span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Create Dialog */}
      <Dialog open={showCreate} onOpenChange={(open) => {
        if (!open) resetForm()
        setShowCreate(open)
      }}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('plan.create')}</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            {/* 1. Travel Date (first) */}
            <div className="flex flex-col gap-1.5">
              <Label>{t('plan.travelDate')}</Label>
              <RangePicker
                value={dateRange}
                onChange={setDateRange}
                placeholder={t('plan.travelDate')}
                numberOfMonths={1}
              />
            </div>

            {/* 2. Origin City (second) */}
            <div className="flex flex-col gap-1.5">
              <Label>{t('plan.origin')}</Label>
              <CitySearchInput
                value={originCity}
                onChange={setOriginCity}
                onSelectCity={handleOriginSelect}
                placeholder={t('plan.origin')}
              />
            </div>

            {/* 3. Target Cities (below origin) */}
            <div className="flex flex-col gap-2">
              <Label>{t('plan.stopovers')}</Label>
              <div className="flex flex-col gap-2">
                {targetCities.map((tc, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="flex-1">
                      <CitySearchInput
                        value={tc.code}
                        onChange={(code) => updateTargetCity(idx, code, null)}
                        onSelectCity={(city) => updateTargetCity(idx, city?.code || '', city)}
                        placeholder={t('plan.stopovers')}
                      />
                    </div>
                    {targetCities.length > 1 && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() => removeTargetCity(idx)}
                      >
                        ✕
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              {/* Add target city button */}
              <Button
                size="sm"
                variant="outline"
                onClick={addTargetCity}
                disabled={reachedMaxCities}
                className="w-full"
              >
                <Plus className="h-3 w-3 mr-1" />
                {t('plan.addStopover')}
              </Button>
              {reachedMaxCities && (
                <div className="flex items-center gap-1.5 text-xs text-orange-400">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>{t('plan.maxCitiesReached')}</span>
                </div>
              )}
            </div>

            {/* 4. Return City (second-to-last) */}
            <div className="flex flex-col gap-1.5">
              <Label>{t('plan.return')}</Label>
              <CitySearchInput
                value={returnCity}
                onChange={setReturnCity}
                onSelectCity={handleReturnSelect}
                placeholder={t('plan.return')}
              />
            </div>

            {/* 5. Plan Name (last, auto-generated) */}
            <div className="flex flex-col gap-1.5">
              <Label>{t('plan.name')}</Label>
              <Input
                value={name}
                onChange={handleNameChange}
                placeholder={t('plan.name')}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowCreate(false)} disabled={creating}>
              {t('common.cancel')}
            </Button>
            <Button variant="brand" onClick={handleCreate} disabled={creating}>
              {creating && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {t('common.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default PlanList
