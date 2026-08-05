import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Candidate, Plan } from '@/types'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface AnalysisResultsProps {
  candidates: Candidate[]
  plan: Plan
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, Number(v) || 0))
}

function fmt(n: number) {
  if (n == null) return '-'
  return Math.round(Number(n)).toLocaleString()
}

export function AnalysisResults({ candidates, plan }: AnalysisResultsProps) {
  const { t } = useTranslation()
  const [selectedIdx, setSelectedIdx] = useState(-1)

  if (candidates.length === 0) {
    return null
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold">{t('plan.results')}</h3>
        <Badge variant="secondary">{candidates.length}</Badge>
      </div>

      <div className="grid gap-3">
        {candidates.map((c, i) => (
          <Card
            key={i}
            className={cn(
              'p-4 cursor-pointer transition-all hover:border-brand/30',
              selectedIdx === i && 'border-brand ring-1 ring-brand/20'
            )}
            onClick={() => setSelectedIdx(selectedIdx === i ? -1 : i)}
          >
            {/* Route */}
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="text-sm font-semibold tracking-wide truncate">
                {c.cities.join(' → ')}
              </div>
            </div>

            {/* Total cost */}
            <div className="text-2xl font-bold text-brand mb-3">
              ¥{fmt(c.cost)}
            </div>

            {/* Score bars */}
            <div className="flex flex-col gap-2 mb-3">
              <ScoreBar label={t('plan.cost')} value={c.scores?.cost} color="bg-green-500" />
              <ScoreBar label={t('plan.comfort')} value={c.scores?.comfort} color="bg-indigo-500" />
              <ScoreBar label={t('plan.desire')} value={c.scores?.desire} color="bg-brand" />
            </div>

            {/* Breakdown */}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground mb-2">
              <span>机票 ¥{fmt(c.breakdown?.airfare)}</span>
              <span>住宿 ¥{fmt(c.breakdown?.lodging)}</span>
              <span>日常 ¥{fmt(c.breakdown?.daily)}</span>
              <span>签证 ¥{fmt(c.breakdown?.visa)}</span>
              <span>交通 ¥{fmt(c.breakdown?.transport)}</span>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
              <span className="text-muted-foreground">
                {c.breakdown?.tripDays ?? '-'} {t('plan.days')}
              </span>
              <span className="text-muted-foreground">
                {t('plan.totalScore')}: <span className="text-brand font-semibold">{(c.totalScore ?? 0).toFixed(3)}</span>
              </span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}

function ScoreBar({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = clamp01(value) * 100
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground w-10 shrink-0">{label}</span>
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all duration-300', color)}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground w-8 text-right shrink-0">
        {(value ?? 0).toFixed(2)}
      </span>
    </div>
  )
}
