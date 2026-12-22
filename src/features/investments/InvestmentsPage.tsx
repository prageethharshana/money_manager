import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeftRight, ChevronRight, Plus, TrendingUp } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { IconBadge } from '@/components/ui/IconBadge'
import { formatMoney, fromCents } from '@/lib/money'
import { kindInfo, useInvestmentOverview } from '@/features/investments/api'
import { InvestmentSheet, type InvestmentSheetState } from '@/features/investments/InvestmentForm'
import { MoveSheet, type MoveSheetState } from '@/features/plan/MoveSheet'

export const pct = (part: number, whole: number) =>
  whole > 0 ? `${((part / whole) * 100).toLocaleString('en', { maximumFractionDigits: 1 })}%` : '—'

export function InvestmentsPage() {
  const { data, currency, isPending, error } = useInvestmentOverview()
  const [sheet, setSheet] = useState<InvestmentSheetState>(null)
  const [moveSheet, setMoveSheet] = useState<MoveSheetState>(null)
  const money = (c: number) => formatMoney(fromCents(c), currency)
  const active = data?.holdings.filter((h) => !h.investment.archived) ?? []
  const archived = data?.holdings.filter((h) => h.investment.archived) ?? []

  return (
    <>
      <PageHeader
        title="Investments"
        back={{ to: '/', label: 'Home' }}
        action={
          <Button className="min-h-10 px-3" onClick={() => setSheet({ mode: 'new' })}>
            <Plus className="size-5" aria-hidden /> Add
          </Button>
        }
      />
      {error && <Alert tone="error">{error.message}</Alert>}

      {isPending || !data ? (
        <div className="h-72 animate-pulse rounded-3xl bg-surface" />
      ) : (
        <div className="flex flex-col gap-4">
          <section className="rounded-3xl border border-line bg-surface p-5">
            <p className="text-sm text-muted">Total investment</p>
            <p className="text-3xl font-bold tabular-nums">{money(data.total)}</p>
            <dl className="mt-4 grid grid-cols-2 gap-y-1.5 text-sm">
              <dt className="text-muted">In holdings</dt>
              <dd className="text-right tabular-nums">{money(data.invested)}</dd>
              <dt className="text-muted">Not yet allocated</dt>
              <dd className={`text-right font-semibold tabular-nums ${data.unallocated < 0 ? 'text-expense' : ''}`}>
                {money(data.unallocated)}
              </dd>
              <dt className="text-muted">Returns (all time)</dt>
              <dd className="text-right tabular-nums">
                {money(data.returns)} <span className="text-muted">· {pct(data.returns, data.invested)}</span>
              </dd>
              <dt className="text-muted">Returns this month</dt>
              <dd className="text-right tabular-nums">{money(data.returnsThisMonth)}</dd>
            </dl>
            <p className="mt-3 text-xs text-muted">
              "Not yet allocated" is investment money from your monthly plans that you haven't put into a holding yet.
              Returns are counted as income in the month you receive them.
            </p>
            <Button variant="secondary" block className="mt-4 min-h-11" onClick={() => setMoveSheet({ mode: 'new', from: 'investment', to: 'budget' })}>
              <ArrowLeftRight className="size-4" aria-hidden /> Move money to budget or EPF/ETF
            </Button>
          </section>

          {active.length === 0 ? (
            <EmptyState icon={TrendingUp} title="No investments yet">
              Add your unit trusts, fixed deposits, shares and more.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {active.map((h) => (
                <HoldingRow key={h.investment.id} h={h} money={money} />
              ))}
            </ul>
          )}

          {archived.length > 0 && (
            <details className="rounded-2xl border border-line bg-surface">
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-muted">Archived ({archived.length})</summary>
              <ul className="divide-y divide-line opacity-70">
                {archived.map((h) => (
                  <HoldingRow key={h.investment.id} h={h} money={money} />
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <InvestmentSheet state={sheet} currency={currency} onClose={() => setSheet(null)} />
      <MoveSheet state={moveSheet} onClose={() => setMoveSheet(null)} />
    </>
  )
}

function HoldingRow({
  h,
  money,
}: {
  h: NonNullable<ReturnType<typeof useInvestmentOverview>['data']>['holdings'][number]
  money: (c: number) => string
}) {
  const info = kindInfo(h.investment.kind)
  return (
    <li>
      <Link to={`/investments/${h.investment.id}`} className="flex items-center gap-3 px-3 py-3 active:bg-surface-2">
        <IconBadge icon={info.icon} color={h.investment.color} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{h.investment.name}</span>
          <span className="block text-sm text-muted">{info.label}</span>
        </span>
        <span className="text-right">
          <span className="block font-semibold tabular-nums">{money(h.invested)}</span>
          <span className="block text-xs text-muted tabular-nums">
            {h.returns > 0 ? `+${money(h.returns)} · ${pct(h.returns, h.invested)}` : 'no returns yet'}
          </span>
        </span>
        <ChevronRight className="size-5 text-muted" aria-hidden />
      </Link>
    </li>
  )
}
