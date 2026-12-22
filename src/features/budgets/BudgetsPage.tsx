import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeftRight, ChevronLeft, ChevronRight, History, Pencil } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { Meter, StatusLabel } from '@/components/ui/Meter'
import { formatMoney, fromCents } from '@/lib/money'
import { periodLabel, periodRange } from '@/lib/dates'
import { budgetStatus } from '@/features/budgets/api'
import { usePlanTimeline } from '@/features/plan/api'
import { rowFor, type PeriodRow } from '@/features/plan/compute'
import { PlanSheet } from '@/features/plan/PlanSheet'
import { BUCKET_LABEL, MoveSheet, type MoveSheetState } from '@/features/plan/MoveSheet'
import { formatShortDate } from '@/lib/dates'
import { toCents } from '@/lib/money'
import { CategoryLimits } from '@/features/budgets/CategoryLimits'

export function BudgetsPage() {
  const { rows, currency, startDay, isPending, error } = usePlanTimeline()
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<PeriodRow | null>(null)
  const [moveSheet, setMoveSheet] = useState<MoveSheetState>(null)

  const range = periodRange(new Date(), startDay, offset)
  const row = rows ? rowFor(rows, range) : null
  const earliest = rows?.[0]?.range.from
  const money = (c: number) => formatMoney(fromCents(c), currency)

  return (
    <>
      <PageHeader
        title="Budget"
        action={
          <Link to="/plan" className="flex min-h-10 items-center gap-1 text-sm font-semibold text-brand">
            <History className="size-4" aria-hidden /> History
          </Link>
        }
      />

      <div className="mb-4 flex items-center justify-between rounded-2xl border border-line bg-surface p-1">
        <button
          type="button"
          aria-label="Previous month"
          disabled={!earliest || range.from <= earliest}
          onClick={() => setOffset((o) => o - 1)}
          className="flex size-11 items-center justify-center rounded-xl text-muted disabled:opacity-30"
        >
          <ChevronLeft className="size-5" />
        </button>
        <div className="text-center">
          <p className="font-semibold">{periodLabel(range, startDay)}</p>
          {offset === 0 && <p className="text-xs text-muted">This month</p>}
        </div>
        <button
          type="button"
          aria-label="Next month"
          disabled={offset >= 1}
          onClick={() => setOffset((o) => o + 1)}
          className="flex size-11 items-center justify-center rounded-xl text-muted disabled:opacity-30"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      {error && <Alert tone="error">{error.message}</Alert>}

      {isPending || !row ? (
        <div className="h-72 animate-pulse rounded-3xl bg-surface" />
      ) : (
        <div className="flex flex-col gap-4">
          <SpendingPool row={row} money={money} />
          <Allocation row={row} money={money} onEdit={() => setEditing(row)} onMove={setMoveSheet} />
          <CategoryLimits currency={currency} range={range} />
        </div>
      )}

      <PlanSheet row={editing} currency={currency} startDay={startDay} onClose={() => setEditing(null)} />
      <MoveSheet state={moveSheet} onClose={() => setMoveSheet(null)} />
    </>
  )
}

function SpendingPool({ row, money }: { row: PeriodRow; money: (c: number) => string }) {
  const status = budgetStatus(row.spent, row.available)
  return (
    <section className="rounded-3xl border border-line bg-surface p-5">
      <p className="text-sm text-muted">Left to spend</p>
      <p className={`text-3xl font-bold tabular-nums ${row.left < 0 ? 'text-expense' : ''}`}>{money(row.left)}</p>
      <div className="mt-1 mb-3">
        <StatusLabel status={status} />
      </div>
      <Meter value={row.spent} max={row.available} status={status} label="Spent of available budget" />
      <dl className="mt-4 grid grid-cols-2 gap-y-1.5 text-sm">
        <dt className="text-muted">Carried in</dt>
        <dd className={`text-right tabular-nums ${row.carryIn < 0 ? 'text-expense' : ''}`}>{money(row.carryIn)}</dd>
        <dt className="text-muted">+ Monthly budget</dt>
        <dd className="text-right tabular-nums">{money(row.budget)}</dd>
        {row.moves.budget !== 0 && (
          <>
            <dt className="text-muted">{row.moves.budget > 0 ? '+ Moved in' : '− Moved out'}</dt>
            <dd className="text-right tabular-nums">{money(Math.abs(row.moves.budget))}</dd>
          </>
        )}
        <dt className="font-medium">= Available</dt>
        <dd className="text-right font-medium tabular-nums">{money(row.available)}</dd>
        <dt className="text-muted">− Spent</dt>
        <dd className="text-right tabular-nums">{money(row.spent)}</dd>
      </dl>
      <p className="mt-3 text-xs text-muted">
        {row.left >= 0 ? 'Whatever is left carries into next month.' : 'The overspend is taken from next month’s budget.'}
      </p>
    </section>
  )
}

function Allocation({
  row,
  money,
  onEdit,
  onMove,
}: {
  row: PeriodRow
  money: (c: number) => string
  onEdit: () => void
  onMove: (s: MoveSheetState) => void
}) {
  const items = [
    { label: 'Investment', value: row.investment + row.moves.investment, swatch: 'bg-series-1' },
    { label: 'EPF / ETF', value: row.epfEtf + row.moves.epfEtf, swatch: 'bg-series-2' },
    { label: 'Monthly budget', value: row.budget + row.moves.budget, swatch: 'bg-muted' },
  ]
  const total = items.reduce((s, i) => s + Math.max(0, i.value), 0)

  return (
    <Card title="Income split">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="text-sm text-muted">
          Income{row.incomeOverridden ? ' (entered)' : row.plan ? ' (recorded)' : ''}
        </span>
        <span className="text-lg font-bold tabular-nums">{money(row.income)}</span>
      </div>

      {total > 0 && (
        // Part-to-whole: one segmented bar, 2px surface gaps between segments
        <div className="mb-3 flex h-3 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {items
            .filter((i) => i.value > 0)
            .map((i) => (
              <div key={i.label} className={`${i.swatch} first:rounded-l-full last:rounded-r-full`} style={{ flexGrow: i.value }} />
            ))}
        </div>
      )}

      <ul className="flex flex-col gap-2 text-sm">
        {items.map((i) => (
          <li key={i.label} className="flex items-center gap-2">
            <span className={`size-2.5 rounded-sm ${i.swatch}`} aria-hidden />
            <span className="flex-1">{i.label}</span>
            <span className="font-semibold tabular-nums">{money(i.value)}</span>
          </li>
        ))}
      </ul>

      {row.moveList.length > 0 && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="mb-1 text-xs font-semibold text-muted uppercase">Moves this month (included above)</p>
          <ul className="flex flex-col">
            {row.moveList.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => onMove({ mode: 'edit', move: m })}
                  className="flex w-full items-center gap-2 py-1.5 text-left text-sm active:opacity-70"
                >
                  <ArrowLeftRight className="size-4 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">
                    {BUCKET_LABEL[m.from_bucket]} → {BUCKET_LABEL[m.to_bucket]}
                    <span className="text-muted"> · {formatShortDate(m.date)}{m.note ? ` · ${m.note}` : ''}</span>
                  </span>
                  <span className="font-medium tabular-nums">{money(toCents(m.amount))}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!row.plan && (
        <p className="mt-3 text-sm text-muted">No plan yet for this month: the whole income counts as spending budget.</p>
      )}
      {row.investment > 0 && (
        <Link to="/investments" className="mt-3 flex items-center gap-1 text-sm font-semibold text-brand">
          Allocate investment money to holdings <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button variant={row.plan ? 'secondary' : 'primary'} className="min-h-11" onClick={onEdit}>
          <Pencil className="size-4" aria-hidden /> {row.plan ? 'Edit plan' : 'Set plan'}
        </Button>
        <Button variant="secondary" className="min-h-11" onClick={() => onMove({ mode: 'new' })}>
          <ArrowLeftRight className="size-4" aria-hidden /> Move money
        </Button>
      </div>
    </Card>
  )
}
