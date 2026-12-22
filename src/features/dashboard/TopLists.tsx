import { Card } from '@/components/ui/Card'
import { IconBadge } from '@/components/ui/IconBadge'
import { formatMoney, fromCents, toCents, type Currency } from '@/lib/money'
import { formatShortDate, type DateRange } from '@/lib/dates'
import { useCategoryMap } from '@/features/categories/api'
import { useBiggestExpenses, useTopMerchants } from '@/features/dashboard/api'

export function TopMerchants({ currency, range }: { currency: Currency; range: DateRange }) {
  const { data, isPending } = useTopMerchants(currency, range)
  return (
    <Card title="Top merchants">
      {isPending ? (
        <div className="h-32 animate-pulse rounded-xl bg-surface-2" />
      ) : !data?.length ? (
        <p className="text-sm text-muted">Nothing spent yet this month.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-line">
          {data.map((m, i) => (
            <li key={m.merchant} className="flex items-center gap-3 py-2">
              <span className="w-4 text-sm font-semibold text-muted tabular-nums">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{m.merchant}</span>
                <span className="block text-xs text-muted">
                  {m.count} transaction{m.count === 1 ? '' : 's'}
                </span>
              </span>
              <span className="font-semibold tabular-nums">{formatMoney(fromCents(m.total), currency)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

export function BiggestExpenses({ currency, range }: { currency: Currency; range: DateRange }) {
  const { data, isPending } = useBiggestExpenses(currency, range)
  const categories = useCategoryMap()
  return (
    <Card title="Biggest expenses">
      {isPending ? (
        <div className="h-32 animate-pulse rounded-xl bg-surface-2" />
      ) : !data?.length ? (
        <p className="text-sm text-muted">Nothing spent yet this month.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {data.map((t) => {
            const c = t.category_id ? categories.get(t.category_id) : undefined
            return (
              <li key={t.id} className="flex items-center gap-3 py-2">
                <IconBadge icon={c?.icon} color={c?.color} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{t.merchant || t.description || c?.name || 'Expense'}</span>
                  <span className="block text-xs text-muted">{formatShortDate(t.date)}</span>
                </span>
                <span className="font-semibold tabular-nums">{formatMoney(fromCents(toCents(t.amount)), currency)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
