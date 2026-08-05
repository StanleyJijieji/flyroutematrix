import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { plans } from '@/lib/api'
import type { Plan, Stopover, UserProfile } from '@/types'
import { CitySearchInput } from './CitySearchInput'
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
import { Plus, MapPin, Calendar, Plane, Loader2 } from 'lucide-react'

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

export function PlanList({ onSelect }: PlanListProps) {
  const { t } = useTranslation()
  const [planList, setPlanList] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)

  // New plan form
  const [name, setName] = useState('')
  const [originCity, setOriginCity] = useState('')
  const [returnCity, setReturnCity] = useState('')
  const [diffReturn, setDiffReturn] = useState(false)
  const [departDate, setDepartDate] = useState('')
  const [returnDate, setReturnDate] = useState('')
  const [stopovers, setStopovers] = useState<Stopover[]>([])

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

  function resetForm() {
    setName('')
    setOriginCity('')
    setReturnCity('')
    setDiffReturn(false)
    setDepartDate('')
    setReturnDate('')
    setStopovers([])
  }

  function addStopover() {
    setStopovers([...stopovers, { city_code: '', priority: 50 }])
  }

  function removeStopover(idx: number) {
    setStopovers(stopovers.filter((_, i) => i !== idx))
  }

  function updateStopover(idx: number, patch: Partial<Stopover>) {
    setStopovers(stopovers.map((s, i) => (i === idx ? { ...s, ...patch } : s)))
  }

  async function handleCreate() {
    if (!name.trim()) {
      toast.error(t('plan.name'))
      return
    }
    if (!originCity) {
      toast.error(t('plan.origin'))
      return
    }
    if (!departDate || !returnDate) {
      toast.error(t('plan.departDate'))
      return
    }
    setCreating(true)
    try {
      await plans.create({
        name: name.trim(),
        origin_city: originCity,
        return_city: diffReturn ? returnCity : originCity,
        depart_date: departDate,
        return_date: returnDate,
        stopovers: stopovers
          .filter((s) => s.city_code)
          .map((s) => ({ city_code: s.city_code, priority: s.priority })),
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

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border">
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
            {/* Name */}
            <div className="flex flex-col gap-1.5">
              <Label>{t('plan.name')}</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('plan.name')}
              />
            </div>

            {/* Origin City */}
            <div className="flex flex-col gap-1.5">
              <Label>{t('plan.origin')}</Label>
              <CitySearchInput
                value={originCity}
                onChange={setOriginCity}
                placeholder={t('plan.origin')}
              />
            </div>

            {/* Return City */}
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={diffReturn}
                  onChange={(e) => {
                    setDiffReturn(e.target.checked)
                    if (!e.target.checked) setReturnCity('')
                  }}
                  className="rounded"
                />
                {t('plan.return')} (≠ {t('plan.origin')})
              </label>
              {diffReturn && (
                <CitySearchInput
                  value={returnCity}
                  onChange={setReturnCity}
                  placeholder={t('plan.return')}
                />
              )}
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label>{t('plan.departDate')}</Label>
                <Input
                  type="date"
                  value={departDate}
                  onChange={(e) => setDepartDate(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>{t('plan.returnDate')}</Label>
                <Input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                />
              </div>
            </div>

            {/* Stopovers */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Label>{t('plan.stopovers')}</Label>
                <Button size="sm" variant="ghost" onClick={addStopover}>
                  <Plus className="h-3 w-3 mr-1" />
                  {t('plan.addStopover')}
                </Button>
              </div>
              {stopovers.map((s, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <div className="flex-1">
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
