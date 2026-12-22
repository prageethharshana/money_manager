import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { Meter, StatusLabel } from '@/components/ui/Meter'
import { formatMoney, fromCents, toCents, type Currency } from '@/lib/money'
import type { DateRange } from '@/lib/dates'
import { useCategories } from '@/features/categories/api'
import {
  budgetStatus,
  useCategoryBudgets,
  useCategorySpending,
  useSpendingByParent,
  type BudgetStatus,
} from '@/features/budgets/api'
import type { PeriodRow } from '@/features/plan/compute'

/** Monthly budget pool + how many category limits are on track / close / over. */
export function BudgetStatusCard({ row, currency, range }: { row: PeriodRow; currency: Currency; range: DateRange }) {
  const { data: categories = [] } = useCategories()
  const budgets = useCategoryBudgets(currency)
  const spending = useCategorySpending(currency, range)
  const byParent = useSpendingByParent(spending.data, categories)

  const counts: Record<BudgetStatus, number> = { good: 0, warn: 0, over: 0 }
  for (const b of budgets.data ?? []) counts[budgetStatus(byParent.get(b.category_id) ?? 0, toCents(b.amount_limit))]++
  const hasLimits = (budgets.data?.length ?? 0) > 0
  const status = budgetStatus(row.spent, row.available)

  return (
    <Link to="/budgets" className="block rounded-2xl border border-line bg-surface p-4 active:bg-surface-2">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Monthly budget</h2>
        <ChevronRight className="size-5 text-muted" aria-hidden />
      </div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className={`text-2xl font-bold tabular-nums ${row.left < 0 ? 'text-expense' : ''}`}>
          {formatMoney(fromCents(row.left), currency)}
        </span>
        <span className="text-sm text-muted">left of {formatMoney(fromCents(row.available), currency)}</span>
      </div>
      <Meter value={row.spent} max={row.available} status={status} label="Spent of monthly budget" />
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <StatusLabel status={status} />
        {hasLimits && (
          <span className="text-xs text-muted">
            Limits: {counts.good} on track · {counts.warn} close · {counts.over} over
          </span>
        )}
      </div>
    </Link>
  )
}
