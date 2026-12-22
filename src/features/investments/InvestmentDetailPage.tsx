import { useState } from 'react'
import { useParams } from 'react-router'
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, TrendingUp } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatMoney, fromCents, toCents } from '@/lib/money'
import { formatShortDate } from '@/lib/dates'
import { useAccountMap } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { kindInfo, useInvestmentOverview, type Allocation } from '@/features/investments/api'
import { InvestmentSheet, type InvestmentSheetState } from '@/features/investments/InvestmentForm'
import { AllocationSheet, type AllocationSheetState } from '@/features/investments/AllocationForm'
import { TransactionSheet, type TransactionSheetState } from '@/features/transactions/TransactionForm'
import type { Transaction } from '@/features/transactions/api'
import { pct } from '@/features/investments/InvestmentsPage'

type HistoryItem = { kind: 'allocation'; date: string; a: Allocation } | { kind: 'return'; date: string; t: Transaction }

export function InvestmentDetailPage() {
  const { id } = useParams()
  const { data, currency, allocations, returnTransactions, isPending, error } = useInvestmentOverview()
  const { data: categories = [] } = useCategories()
  const accounts = useAccountMap()
  const [editSheet, setEditSheet] = useState<InvestmentSheetState>(null)
  const [allocSheet, setAllocSheet] = useState<AllocationSheetState>(null)
  const [txSheet, setTxSheet] = useState<TransactionSheetState>(null)
  const money = (c: number) => formatMoney(fromCents(c), currency)

  const h = data?.holdings.find((x) => x.investment.id === id)
  const returnsCategory = categories.find((c) => c.type === 'income' && !c.parent_id && c.name === 'Investment Returns')

  if (isPending) return <div className="mt-16 h-72 animate-pulse rounded-3xl bg-surface" />
  if (error) return <Alert tone="error">{error.message}</Alert>
  if (!h || !data) {
    return (
      <>
        <PageHeader title="Investment" back={{ to: '/investments', label: 'Investments' }} />
        <EmptyState icon={TrendingUp} title="This investment no longer exists" />
      </>
    )
  }

  const inv = h.investment
  const history: HistoryItem[] = [
    ...allocations.filter((a) => a.investment_id === inv.id).map((a) => ({ kind: 'allocation' as const, date: a.date, a })),
    ...returnTransactions.filter((t) => t.investment_id === inv.id).map((t) => ({ kind: 'return' as const, date: t.date, t })),
  ].sort((x, y) => y.date.localeCompare(x.date))

  return (
    <>
      <PageHeader
        title={inv.name}
        subtitle={kindInfo(inv.kind).label}
        back={{ to: '/investments', label: 'Investments' }}
        action={
          <Button variant="ghost" className="min-h-10 px-2" onClick={() => setEditSheet({ mode: 'edit', investment: inv })}>
            <Pencil className="size-4" aria-hidden /> Edit
          </Button>
        }
      />

      <section className="mb-4 rounded-3xl border border-line bg-surface p-5">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-muted">Invested</p>
            <p className="text-2xl font-bold tabular-nums">{money(h.invested)}</p>
          </div>
          <div>
            <p className="text-sm text-muted">Returns</p>
            <p className="text-2xl font-bold tabular-nums">{money(h.returns)}</p>
            <p className="text-xs text-muted">{pct(h.returns, h.invested)} of invested</p>
          </div>
        </div>
        {toCents(inv.opening_amount) > 0 && (
          <p className="mt-3 text-xs text-muted">Includes {money(toCents(inv.opening_amount))} invested before using the app.</p>
        )}
        {inv.note && <p className="mt-2 text-sm text-muted">{inv.note}</p>}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button variant="secondary" className="min-h-11" onClick={() => setAllocSheet({ mode: 'new' })}>
            <Plus className="size-4" aria-hidden /> Add money
          </Button>
          <Button
            className="min-h-11"
            onClick={() =>
              setTxSheet({
                mode: 'new',
                type: 'income',
                preset: { investment_id: inv.id, category_id: returnsCategory?.id ?? null, merchant: inv.name },
              })
            }
          >
            <TrendingUp className="size-4" aria-hidden /> Record return
          </Button>
        </div>
      </section>

      <h2 className="mb-2 px-1 text-sm font-semibold text-muted">History</h2>
      {history.length === 0 ? (
        <p className="px-1 text-sm text-muted">No entries yet.</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {history.map((item) =>
            item.kind === 'allocation' ? (
              <li key={`a-${item.a.id}`}>
                <button
                  type="button"
                  onClick={() => setAllocSheet({ mode: 'edit', allocation: item.a })}
                  className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-surface-2"
                >
                  <span className="flex size-9 items-center justify-center rounded-xl bg-surface-2 text-muted" aria-hidden>
                    {toCents(item.a.amount) >= 0 ? <ArrowDownLeft className="size-5" /> : <ArrowUpRight className="size-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{toCents(item.a.amount) >= 0 ? 'Invested' : 'Withdrawn'}</span>
                    <span className="block truncate text-sm text-muted">
                      {formatShortDate(item.date)}
                      {item.a.note ? ` · ${item.a.note}` : ''}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{money(toCents(item.a.amount))}</span>
                </button>
              </li>
            ) : (
              <li key={`r-${item.t.id}`}>
                <button
                  type="button"
                  onClick={() => setTxSheet({ mode: 'edit', transaction: item.t })}
                  className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-surface-2"
                >
                  <span className="flex size-9 items-center justify-center rounded-xl bg-income/15 text-income" aria-hidden>
                    <TrendingUp className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">Return</span>
                    <span className="block truncate text-sm text-muted">
                      {formatShortDate(item.date)} · to {accounts.get(item.t.account_id)?.name ?? 'account'}
                    </span>
                  </span>
                  <span className="font-semibold text-income tabular-nums">+{money(toCents(item.t.amount))}</span>
                </button>
              </li>
            ),
          )}
        </ul>
      )}

      <InvestmentSheet state={editSheet} currency={currency} onClose={() => setEditSheet(null)} />
      <AllocationSheet
        state={allocSheet}
        investment={inv}
        currency={currency}
        unallocated={data.unallocated}
        onClose={() => setAllocSheet(null)}
      />
      <TransactionSheet state={txSheet} onClose={() => setTxSheet(null)} />
    </>
  )
}
