import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { IconBadge } from '@/components/ui/IconBadge'
import { Meter, StatusLabel } from '@/components/ui/Meter'
import { formatMoney, fromCents, toCents, type Currency } from '@/lib/money'
import type { DateRange } from '@/lib/dates'
import { useCategories, useCategoryMap } from '@/features/categories/api'
import {
  budgetStatus,
  useCategoryBudgets,
  useCategorySpending,
  useSpendingByParent,
} from '@/features/budgets/api'
import { CategoryLimitSheet, type LimitSheetState } from '@/features/budgets/CategoryLimitSheet'

/** Meter list: one row per category limit, spent vs limit for the given period. */
export function CategoryLimits({ currency, range }: { currency: Currency; range: DateRange }) {
  const { data: categories = [] } = useCategories()
  const categoryMap = useCategoryMap()
  const budgets = useCategoryBudgets(currency)
  const spending = useCategorySpending(currency, range)
  const byParent = useSpendingByParent(spending.data, categories)
  const [sheet, setSheet] = useState<LimitSheetState>(null)

  const rows = (budgets.data ?? [])
    .map((b) => {
      const limit = toCents(b.amount_limit)
      const spent = byParent.get(b.category_id) ?? 0
      return { b, limit, spent, status: budgetStatus(spent, limit), category: categoryMap.get(b.category_id) }
    })
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)

  return (
    <Card title="Category limits">
      {budgets.isPending ? (
        <div className="h-24 animate-pulse rounded-xl bg-surface-2" />
      ) : rows.length === 0 ? (
        <p className="mb-3 text-sm text-muted">
          Optional: cap individual categories (e.g. Dining Out) inside your monthly budget.
        </p>
      ) : (
        <ul className="mb-3 flex flex-col gap-4">
          {rows.map(({ b, limit, spent, status, category }) => (
            <li key={b.id}>
              <button type="button" onClick={() => setSheet({ mode: 'edit', budget: b })} className="w-full text-left">
                <div className="mb-1.5 flex items-center gap-3">
                  <IconBadge icon={category?.icon} color={category?.color} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{category?.name ?? 'Category'}</span>
                    <StatusLabel status={status} />
                  </span>
                  <span className="text-right text-sm tabular-nums">
                    <span className="block font-semibold">{formatMoney(fromCents(spent), currency)}</span>
                    <span className="block text-muted">of {formatMoney(fromCents(limit), currency)}</span>
                  </span>
                </div>
                <Meter value={spent} max={limit} status={status} label={`${category?.name} spent of limit`} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="secondary" block className="min-h-11" onClick={() => setSheet({ mode: 'new' })}>
        <Plus className="size-5" aria-hidden /> Add category limit
      </Button>
      <CategoryLimitSheet
        state={sheet}
        currency={currency}
        taken={new Set((budgets.data ?? []).map((b) => b.category_id))}
        onClose={() => setSheet(null)}
      />
    </Card>
  )
}
