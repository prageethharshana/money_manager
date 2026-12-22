import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { formatMoney, fromCents, toCents, type Currency } from '@/lib/money'
import { periodRange } from '@/lib/dates'
import { totals, type PeriodRow } from '@/features/plan/compute'
import { useInvestments } from '@/features/investments/api'

/**
 * The two headline numbers. Big number = everything set aside so far
 * (all monthly plans, plus investments held before using the app);
 * small text = this month's allocation.
 */
export function SavingsTiles({ rows, currency, startDay }: { rows: PeriodRow[]; currency: Currency; startDay: number }) {
  const { data: investments = [] } = useInvestments()
  const t = totals(rows)
  const opening = investments.reduce((s, i) => s + toCents(i.opening_amount), 0)
  const thisPeriod = periodRange(new Date(), startDay).from
  const current = rows.find((r) => r.range.from === thisPeriod)

  const tiles = [
    { to: '/investments', label: 'Investment', total: t.investment + opening, month: current ? current.investment + current.moves.investment : 0, swatch: 'bg-series-1' },
    { to: '/plan', label: 'EPF / ETF', total: t.epfEtf, month: current ? current.epfEtf + current.moves.epfEtf : 0, swatch: 'bg-series-2' },
  ]

  return (
    <div className="grid grid-cols-2 gap-3">
      {tiles.map((tile) => (
        <Link key={tile.label} to={tile.to} className="rounded-2xl border border-line bg-surface p-4 active:bg-surface-2">
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <span className={`size-2.5 rounded-sm ${tile.swatch}`} aria-hidden />
            <span className="flex-1">{tile.label}</span>
            <ChevronRight className="size-4" aria-hidden />
          </p>
          <p className="mt-1 truncate text-xl font-bold tabular-nums">{formatMoney(fromCents(tile.total), currency)}</p>
          <p className="truncate text-xs text-muted tabular-nums">{tile.month < 0 ? '−' : '+'}
            {formatMoney(fromCents(Math.abs(tile.month)), currency)} this month</p>
        </Link>
      ))}
    </div>
  )
}
