import { useState } from 'react'
import { Link } from 'react-router'
import { ChartPie } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { IconBadge } from '@/components/ui/IconBadge'
import { formatMoney, fromCents, type Currency } from '@/lib/money'
import type { DateRange } from '@/lib/dates'
import { useCategories, useCategoryMap } from '@/features/categories/api'
import { useCategorySpending, useSpendingByParent } from '@/features/budgets/api'
import { DonutChart } from '@/features/dashboard/DonutChart'

const MAX_ROWS = 6
const OTHER_COLOR = '#94a3b8'

/**
 * Part-to-whole of this month's spending: a donut (at most 6 slices, the tail folded
 * into "Other") with the total in the middle, then a ranked list (name, share, amount)
 * that doubles as legend and table. Tap a slice or hover a row to highlight it.
 * Each category keeps its own colour, so colour follows the entity, not its rank.
 */
export function CategoryBreakdown({ currency, range }: { currency: Currency; range: DateRange }) {
  const { data: categories = [] } = useCategories()
  const categoryMap = useCategoryMap()
  const spending = useCategorySpending(currency, range)
  const byParent = useSpendingByParent(spending.data, categories)
  const [active, setActive] = useState<string | null>(null)

  const all = [...byParent]
    .map(([id, total]) => {
      const c = id === 'none' ? undefined : categoryMap.get(id)
      return { id, total, name: c?.name ?? 'Uncategorised', icon: c?.icon, color: c?.color ?? OTHER_COLOR }
    })
    .sort((a, b) => b.total - a.total)
  const grand = all.reduce((s, r) => s + r.total, 0)
  const top = all.slice(0, all.length > MAX_ROWS ? MAX_ROWS - 1 : MAX_ROWS)
  const rest = all.slice(top.length)
  const rows = rest.length
    ? [...top, { id: 'other', total: rest.reduce((s, r) => s + r.total, 0), name: `Other (${rest.length})`, icon: 'circle-ellipsis', color: OTHER_COLOR }]
    : top
  const activeRow = rows.find((r) => r.id === active) ?? null

  return (
    <Card title="Spending by category">
      {spending.isPending ? (
        <div className="h-48 animate-pulse rounded-xl bg-surface-2" />
      ) : grand === 0 ? (
        <EmptyState icon={ChartPie} title="No spending yet this month" />
      ) : (
        <>
          <div className="mb-4">
            <DonutChart
              slices={rows.map((r) => ({ id: r.id, label: r.name, value: r.total, color: r.color }))}
              active={activeRow?.id ?? null}
              onActiveChange={setActive}
              centerLabel={activeRow ? `${activeRow.name} · ${Math.round((activeRow.total / grand) * 100)}%` : 'Total spent'}
              centerValue={formatMoney(fromCents(activeRow?.total ?? grand), currency)}
              ariaLabel={`Spending by category, total ${formatMoney(fromCents(grand), currency)}. Categories are listed below.`}
            />
          </div>
          <ul className="flex flex-col">
            {rows.map((r) => {
              const pct = (r.total / grand) * 100
              const content = (
                <>
                  <IconBadge icon={r.icon} color={r.color} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2">
                      <span className="truncate font-medium">{r.name}</span>
                      <span className="font-semibold tabular-nums">{formatMoney(fromCents(r.total), currency)}</span>
                    </span>
                    <span className="mt-1 flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                        <span className="block h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: r.color }} />
                      </span>
                      <span className="w-9 text-right text-xs text-muted tabular-nums">{Math.round(pct)}%</span>
                    </span>
                  </span>
                </>
              )
              const linkable = r.id !== 'other'
              return (
                <li
                  key={r.id}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(r.id)}
                  onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
                  className={`-mx-2 rounded-xl px-2 transition-colors ${active === r.id ? 'bg-surface-2' : ''}`}
                >
                  {linkable ? (
                    <Link
                      to={`/transactions?category=${r.id}&from=${range.from}&to=${range.to}`}
                      className="flex items-center gap-3 py-2 active:opacity-70"
                    >
                      {content}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 py-2">{content}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Card>
  )
}
