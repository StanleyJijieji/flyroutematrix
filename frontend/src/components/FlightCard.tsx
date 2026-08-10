import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { plans } from '@/lib/api'
import type { Flight } from '@/types'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Plane, Check } from 'lucide-react'

interface FlightCardProps {
  flight: Flight
  planId: number
  onFareSaved: () => void
}

export function FlightCard({ flight, planId, onFareSaved }: FlightCardProps) {
  const { t } = useTranslation()
  const [showPriceInput, setShowPriceInput] = useState(false)
  const [price, setPrice] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  function fmtTime(s: string) {
    if (!s) return '--:--'
    return String(s).slice(0, 16).replace('T', ' ')
  }

  function fmtDuration(min: number) {
    if (!min) return '-'
    const h = Math.floor(min / 60)
    const m = min % 60
    return `${h}h${m > 0 ? `${m}m` : ''}`
  }

  async function handleSaveFare() {
    const numPrice = parseFloat(price)
    if (!numPrice || numPrice <= 0) {
      toast.error(t('plan.enterPrice'))
      return
    }
    setSaving(true)
    try {
      await plans.createFare(planId, {
        type: 'ow',
        segments: [{
          origin: flight.city_from,
          dest: flight.city_to,
          airline: flight.airline_code,
          flight_no: flight.flight_no,
          dep_time: flight.dep_time,
          arr_time: flight.arr_time,
          airport_origin: flight.from_airport,
          airport_dest: flight.to_airport,
        }],
        price: numPrice,
      })
      setSaved(true)
      setShowPriceInput(false)
      toast.success(t('plan.saveFare'))
      onFareSaved()
    } catch (e: any) {
      toast.error(e.message || 'Error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="p-3 hover:border-brand/30 transition-colors">
      <div className="flex items-center gap-3">
        {/* Airline logo */}
        {flight.airline_logo ? (
          <img
            src={flight.airline_logo}
            alt={flight.airline_code}
            className="h-8 w-8 rounded object-contain bg-white/5 shrink-0"
          />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded bg-muted shrink-0">
            <Plane className="h-4 w-4 text-muted-foreground" />
          </div>
        )}

        {/* Flight info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium truncate">
              {flight.airline_name_zh || flight.airline_name}
            </span>
            <span className="text-muted-foreground text-xs">{flight.flight_no}</span>
          </div>
          <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
            <span>{flight.dep_airport_name_zh || flight.dep_airport}</span>
            <span className="text-brand">→</span>
            <span>{flight.arr_airport_name_zh || flight.arr_airport}</span>
            {flight.arrival_plus_days > 0 && (
              <span className="text-orange-400">+{flight.arrival_plus_days}d</span>
            )}
          </div>
        </div>

        {/* Times & duration */}
        <div className="text-right shrink-0">
          <div className="text-xs text-muted-foreground">
            {fmtTime(flight.dep_time)} - {fmtTime(flight.arr_time)}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {fmtDuration(flight.flight_duration)}
          </div>
        </div>
      </div>

      {/* Price input area */}
      <div className="mt-3 pt-3 border-t border-border">
        {saved ? (
          <Badge variant="brand" className="gap-1">
            <Check className="h-3 w-3" />
            {t('plan.saveFare')} ¥{parseInt(price).toLocaleString()}
          </Badge>
        ) : showPriceInput ? (
          <div className="flex items-center gap-2">
            <div className="relative flex-1 max-w-[180px]">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">¥</span>
              <Input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder={t('plan.price')}
                className="pl-7"
                autoFocus
                onKeyDown={(e) => e.key === 'Enter' && handleSaveFare()}
              />
            </div>
            <Button size="sm" variant="brand" onClick={handleSaveFare} disabled={saving}>
              {t('common.save')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setShowPriceInput(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setShowPriceInput(true)}>
            {t('plan.enterPrice')}
          </Button>
        )}
      </div>
    </Card>
  )
}
