import { useState } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { formatMoney, fromCents } from '@/lib/money'
import { periodLabel } from '@/lib/dates'
import { usePlanTimeline } from '@/features/plan/api'
import { totals, type PeriodRow } from '@/features/plan/compute'
import { PlanSheet } from '@/features/plan/PlanSheet'
import { SavingsTiles } from '@/features/plan/SavingsTiles'

export function PlanHistoryPage() {
  const { rows, currency, startDay, isPending, error } = usePlanTimeline()
  const [editing, setEditing] = useState<PeriodRow | null>(null)
  const money = (c: number) => formatMoney(fromCents(c), currency)

  return (
    <>
      <PageHeader title="Savings & history" back={{ to: '/budgets', label: 'Budget' }} />
      {error && <Alert tone="error">{error.message}</Alert>}
      {isPending || !rows ? (
        <div className="h-72 animate-pulse rounded-2xl bg-surface" />
      ) : (
        <>
          <SavingsTiles rows={rows} currency={currency} startDay={startDay} />
          <p className="mt-2 mb-4 text-xs text-muted">
            Totals of what you set aside in every monthly plan since {periodLabel(rows[0].range, startDay)}.
          </p>

          <ul className="flex flex-col gap-3">
            {[...rows].reverse().map((r) => (
              <li key={r.range.from}>
                <button
                  type="button"
                  onClick={() => setEditing(r)}
                  className="w-full rounded-2xl border border-line bg-surface p-4 text-left active:bg-surface-2"
                >
                  <div className="mb-2 flex items-baseline justify-between">
                    <span className="font-semibold">{periodLabel(r.range, startDay)}</span>
                    {!r.plan && <span className="text-xs text-muted">no plan</span>}
                  </div>
                  <dl className="grid grid-cols-3 gap-2 text-sm">
                    <Stat label="Income" value={money(r.income)} />
                    <Stat label="Investment" value={money(r.investment + r.moves.investment)} />
                    <Stat label="EPF / ETF" value={money(r.epfEtf + r.moves.epfEtf)} />
                    <Stat label="Budget" value={money(r.available)} />
                    <Stat label="Spent" value={money(r.spent)} />
                    <Stat label="Carried on" value={money(r.left)} negative={r.left < 0} />
                  </dl>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-center text-xs text-muted">
            Total set aside: {money(totals(rows).investment + totals(rows).epfEtf)}
          </p>
        </>
      )}
      <PlanSheet row={editing} currency={currency} startDay={startDay} onClose={() => setEditing(null)} />
    </>
  )
}

function Stat({ label, value, negative }: { label: string; value: string; negative?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`truncate font-medium tabular-nums ${negative ? 'text-expense' : ''}`}>{value}</dd>
    </div>
  )
}
