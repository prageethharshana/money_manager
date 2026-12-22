import { useMemo } from 'react'
import { formatDayHeading } from '@/lib/dates'
import { formatMoney, fromCents, type Currency } from '@/lib/money'
import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import { signedCents, type Transaction } from '@/features/transactions/api'
import { TransactionRow } from '@/features/transactions/TransactionRow'

interface Props {
  transactions: Transaction[]
  accounts: Map<string, Account>
  categories: Map<string, Category>
  selectMode: boolean
  selected: Set<string>
  onPress: (tx: Transaction) => void
}

interface DayGroup {
  date: string
  items: Transaction[]
  /** net income − expense per currency, in cents */
  net: Map<Currency, number>
}

function groupByDay(transactions: Transaction[], accounts: Map<string, Account>): DayGroup[] {
  const groups: DayGroup[] = []
  for (const tx of transactions) {
    let g = groups[groups.length - 1]
    if (!g || g.date !== tx.date) {
      g = { date: tx.date, items: [], net: new Map() }
      groups.push(g)
    }
    g.items.push(tx)
    if (tx.type !== 'transfer') {
      const cur = (accounts.get(tx.account_id)?.currency ?? 'LKR') as Currency
      g.net.set(cur, (g.net.get(cur) ?? 0) + signedCents(tx))
    }
  }
  return groups
}

export function TransactionList({ transactions, accounts, categories, selectMode, selected, onPress }: Props) {
  const groups = useMemo(() => groupByDay(transactions, accounts), [transactions, accounts])

  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <section key={g.date} aria-label={formatDayHeading(g.date)}>
          <header className="mb-1.5 flex items-baseline justify-between px-1 text-sm">
            <h2 className="font-semibold text-muted">{formatDayHeading(g.date)}</h2>
            <span className="text-muted tabular-nums">
              {[...g.net]
                .filter(([, c]) => c !== 0)
                .map(([cur, c]) => `${c > 0 ? '+' : '−'}${formatMoney(fromCents(Math.abs(c)), cur)}`)
                .join(' · ')}
            </span>
          </header>
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {g.items.map((tx) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                accounts={accounts}
                categories={categories}
                selectMode={selectMode}
                selected={selected.has(tx.id)}
                onPress={onPress}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
