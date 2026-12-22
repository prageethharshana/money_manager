import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { formatMoney, fromCents } from '@/lib/money'
import { periodLabel, periodRange } from '@/lib/dates'
import { useProfile } from '@/features/settings/useProfile'
import { totalsByCurrency, useAccountBalances } from '@/features/accounts/useAccountBalances'
import { usePlanTimeline } from '@/features/plan/api'
import { rowFor } from '@/features/plan/compute'
import { SavingsTiles } from '@/features/plan/SavingsTiles'
import { AlertsCard } from '@/features/notifications/AlertsCard'
import { BudgetStatusCard } from '@/features/dashboard/BudgetStatusCard'
import { CategoryBreakdown } from '@/features/dashboard/CategoryBreakdown'
import { BiggestExpenses, TopMerchants } from '@/features/dashboard/TopLists'

// Recharts is large: load the chart after the rest of Home.
const TrendChart = lazy(() => import('@/features/dashboard/TrendChart').then((m) => ({ default: m.TrendChart })))

export function DashboardPage() {
  const { data: profile } = useProfile()
  const balances = useAccountBalances()
  const timeline = usePlanTimeline()
  const { currency, startDay } = timeline
  const range = periodRange(new Date(), startDay)
  const row = timeline.rows ? rowFor(timeline.rows, range) : null
  const firstName = profile?.display_name?.split(' ')[0]
  const hasOtherCurrency = (balances.data ?? []).some((b) => b.currency !== currency)
  const money = (c: number) => formatMoney(fromCents(c), currency)

  return (
    <>
      <PageHeader title={firstName ? `Hi, ${firstName}` : 'Overview'} subtitle={periodLabel(range, startDay)} />

      <section className="mb-4 rounded-3xl bg-gradient-to-br from-blue-600 to-blue-900 p-5 text-white shadow-lg shadow-blue-900/30">
        <Link to="/accounts" className="flex items-center justify-between text-sm text-blue-100">
          Total balance
          <span className="flex items-center font-medium text-white">
            Accounts <ChevronRight className="size-4" aria-hidden />
          </span>
        </Link>
        <div className="mt-2 flex min-h-9 flex-col gap-1">
          {balances.isPending ? (
            <div className="h-8 w-40 animate-pulse rounded-lg bg-white/15" />
          ) : (
            totalsByCurrency(balances.data ?? []).map(({ currency: c, total }) => (
              <p key={c} className="text-2xl font-bold tabular-nums">
                {formatMoney(total, c)}
              </p>
            ))
          )}
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 text-sm">
          {[
            { label: 'Income', value: row?.income },
            { label: 'Spent', value: row?.spent },
            { label: 'Left', value: row?.left },
          ].map(({ label, value }) => (
            <div key={label} className="min-w-0 rounded-xl bg-white/10 px-3 py-2">
              <p className="text-blue-100">{label}</p>
              <p className="truncate font-semibold tabular-nums">{value == null ? '—' : money(value)}</p>
            </div>
          ))}
        </div>
      </section>

      {(balances.error || timeline.error) && (
        <div className="mb-4">
          <Alert tone="error">{(balances.error ?? timeline.error)?.message}</Alert>
        </div>
      )}

      <div className="flex flex-col gap-4">
        <AlertsCard row={row} currency={currency} range={range} />
        {timeline.rows && <SavingsTiles rows={timeline.rows} currency={currency} startDay={startDay} />}
        {row && <BudgetStatusCard row={row} currency={currency} range={range} />}
        <CategoryBreakdown currency={currency} range={range} />
        {timeline.rows && (
          <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-surface" />}>
            <TrendChart rows={timeline.rows} currency={currency} startDay={startDay} />
          </Suspense>
        )}
        <TopMerchants currency={currency} range={range} />
        <BiggestExpenses currency={currency} range={range} />
        {hasOtherCurrency && (
          <p className="text-center text-xs text-muted">
            Budget and charts use {currency} accounts. Change the default currency in Settings.
          </p>
        )}
      </div>
    </>
  )
}
