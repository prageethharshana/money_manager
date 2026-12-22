import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react'
import type { BudgetStatus } from '@/features/budgets/api'

const STATUS = {
  good: { label: 'On track', Icon: CircleCheck, bar: 'bg-good', text: 'text-good' },
  warn: { label: 'Close to limit', Icon: TriangleAlert, bar: 'bg-warn', text: 'text-warn' },
  over: { label: 'Over budget', Icon: CircleAlert, bar: 'bg-bad', text: 'text-bad' },
} as const

/** Progress bar for value-against-limit. Status is always shown with an icon + label, never colour alone. */
export function Meter({ value, max, status, label }: { value: number; max: number; status: BudgetStatus; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : value > 0 ? 100 : 0
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2"
    >
      <div className={`h-full rounded-full ${STATUS[status].bar}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

export function StatusLabel({ status }: { status: BudgetStatus }) {
  const { label, Icon, text } = STATUS[status]
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
      <Icon className={`size-3.5 ${text}`} aria-hidden />
      {label}
    </span>
  )
}
