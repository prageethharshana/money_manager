import { Link } from 'react-router'
import { CalendarClock, ChevronRight, CircleAlert, TriangleAlert, type LucideIcon } from 'lucide-react'
import { formatMoney, fromCents, toCents, type Currency } from '@/lib/money'
import { formatShortDate, parseISODate, toISODate, todayISO, type DateRange } from '@/lib/dates'
import { useCategories } from '@/features/categories/api'
import { useAccountMap } from '@/features/accounts/api'
import { budgetStatus, useCategoryBudgets, useCategorySpending, useSpendingByParent } from '@/features/budgets/api'
import { useRecurring } from '@/features/recurring/api'
import type { PeriodRow } from '@/features/plan/compute'

const REMIND_DAYS = 3

interface AlertItem {
  key: string
  to: string
  icon: LucideIcon
  iconClass: string
  title: string
  detail: string
  rank: number
}

/** In-app alerts on Home: overspent budget, category limits at 80%/100%, recurring items due soon. */
export function AlertsCard({ row, currency, range }: { row: PeriodRow | null; currency: Currency; range: DateRange }) {
  const { data: categories = [] } = useCategories()
  const budgets = useCategoryBudgets(currency)
  const spending = useCategorySpending(currency, range)
  const byParent = useSpendingByParent(spending.data, categories)
  const recurring = useRecurring()
  const accounts = useAccountMap()
  const money = (c: number, cur: string = currency) => formatMoney(fromCents(c), cur as Currency)

  const items: AlertItem[] = []

  if (row && row.available > 0 && row.left < 0) {
    items.push({
      key: 'pool',
      to: '/budgets',
      icon: CircleAlert,
      iconClass: 'text-bad',
      title: 'Monthly budget overspent',
      detail: `${money(-row.left)} over — it will carry into next month.`,
      rank: 0,
    })
  }

  const nameOf = new Map(categories.map((c) => [c.id, c.name]))
  for (const b of budgets.data ?? []) {
    const limit = toCents(b.amount_limit)
    const spent = byParent.get(b.category_id) ?? 0
    const status = budgetStatus(spent, limit)
    if (status === 'good') continue
    const name = nameOf.get(b.category_id) ?? 'Category'
    items.push({
      key: `b-${b.id}`,
      to: `/transactions?category=${b.category_id}&from=${range.from}&to=${range.to}`,
      icon: status === 'over' ? CircleAlert : TriangleAlert,
      iconClass: status === 'over' ? 'text-bad' : 'text-warn',
      title: status === 'over' ? `${name}: over budget` : `${name}: ${Math.floor((spent / limit) * 100)}% used`,
      detail:
        status === 'over'
          ? `${money(spent)} of ${money(limit)} · ${money(spent - limit)} over`
          : `${money(limit - spent)} left of ${money(limit)}`,
      rank: status === 'over' ? 1 : 2,
    })
  }

  const today = todayISO()
  const soon = new Date(parseISODate(today))
  soon.setDate(soon.getDate() + REMIND_DAYS)
  const soonISO = toISODate(soon)
  for (const r of recurring.data ?? []) {
    if (!r.active || r.next_due_date > soonISO) continue
    const overdue = r.next_due_date < today
    const when = overdue ? 'overdue' : r.next_due_date === today ? 'due today' : `due ${formatShortDate(r.next_due_date)}`
    items.push({
      key: `r-${r.id}`,
      to: '/recurring',
      icon: CalendarClock,
      iconClass: overdue ? 'text-bad' : 'text-brand',
      title: `${r.name} ${when}`,
      detail: `${r.type === 'income' ? '+' : ''}${money(toCents(r.amount), accounts.get(r.account_id)?.currency ?? currency)}${
        r.auto_create ? ' · added automatically' : ''
      }`,
      rank: overdue ? 1 : 3,
    })
  }

  if (items.length === 0) return null
  items.sort((a, b) => a.rank - b.rank)

  return (
    <section aria-label="Alerts" className="overflow-hidden rounded-2xl border border-line bg-surface">
      <h2 className="px-4 pt-3 pb-1 text-sm font-semibold text-muted">Needs attention</h2>
      <ul className="divide-y divide-line">
        {items.slice(0, 6).map(({ key, to, icon: Icon, iconClass, title, detail }) => (
          <li key={key}>
            <Link to={to} className="flex min-h-14 items-center gap-3 px-4 py-2.5 active:bg-surface-2">
              <Icon className={`size-5 shrink-0 ${iconClass}`} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{title}</span>
                <span className="block truncate text-sm text-muted">{detail}</span>
              </span>
              <ChevronRight className="size-4 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
