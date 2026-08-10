import { Loader2, Check } from 'lucide-react'
import { cn } from '@/lib/utils'

interface MultiStepLoaderProps {
  /** Current step: -1 = idle, 0-2 = step in progress, 3 = all done */
  step: number
  /** 3 step labels */
  steps: string[]
}

export function MultiStepLoader({ step, steps }: MultiStepLoaderProps) {
  if (step < 0) return null

  return (
    <div className="flex items-center justify-center py-8">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6">
        <div className="flex flex-col gap-5">
          {steps.map((label, i) => {
            const isCompleted = step > i || step >= 3
            const isActive = step === i
            const isIdle = step < i

            return (
              <div
                key={i}
                className={cn(
                  'flex items-center gap-3 transition-opacity duration-300',
                  isIdle && 'opacity-40'
                )}
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center">
                  {isCompleted ? (
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand/20">
                      <Check className="h-4 w-4 text-brand" />
                    </div>
                  ) : isActive ? (
                    <Loader2 className="h-5 w-5 animate-spin text-brand" />
                  ) : (
                    <div className="flex h-7 w-7 items-center justify-center rounded-full border border-border">
                      <div className="h-2 w-2 rounded-full bg-muted-foreground" />
                    </div>
                  )}
                </div>
                <span
                  className={cn(
                    'text-sm transition-colors duration-300',
                    isCompleted && 'text-foreground',
                    isActive && 'text-brand font-medium',
                    isIdle && 'text-muted-foreground'
                  )}
                >
                  {label}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
