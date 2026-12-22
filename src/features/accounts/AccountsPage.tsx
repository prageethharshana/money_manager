import { useState } from 'react'
import { ChevronRight, Plus, Wallet } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { IconBadge } from '@/components/ui/IconBadge'
import { formatMoney, type Currency } from '@/lib/money'
import { ACCOUNT_TYPES, useAccounts, type Account } from '@/features/accounts/api'
import { totalsByCurrency, useAccountBalances } from '@/features/accounts/useAccountBalances'
import { AccountSheet, type AccountSheetState } from '@/features/accounts/AccountForm'

export function AccountsPage() {
  const accounts = useAccounts()
  const balances = useAccountBalances()
  const [sheet, setSheet] = useState<AccountSheetState>(null)
  const [showArchived, setShowArchived] = useState(false)

  const balanceOf = new Map((balances.data ?? []).map((b) => [b.account_id, b.balance ?? 0]))
  const active = (accounts.data ?? []).filter((a) => !a.archived)
  const archived = (accounts.data ?? []).filter((a) => a.archived)
  const totals = totalsByCurrency((balances.data ?? []).filter((b) => active.some((a) => a.id === b.account_id)))

  const row = (a: Account) => (
    <button
      key={a.id}
      type="button"
      onClick={() => setSheet({ mode: 'edit', account: a })}
      className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-surface-2"
    >
      <IconBadge icon={a.icon} color={a.color} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{a.name}</span>
        <span className="block text-sm text-muted">
          {ACCOUNT_TYPES.find((t) => t.value === a.type)?.label} · {a.currency}
        </span>
      </span>
      <span className={`font-semibold tabular-nums ${Number(balanceOf.get(a.id) ?? 0) < 0 ? 'text-expense' : ''}`}>
        {formatMoney(balanceOf.get(a.id) ?? 0, a.currency as Currency)}
      </span>
      <ChevronRight className="size-5 text-muted" aria-hidden />
    </button>
  )

  return (
    <>
      <PageHeader
        title="Accounts"
        back={{ to: '/settings', label: 'Settings' }}
        action={
          <Button className="min-h-10 px-3" onClick={() => setSheet({ mode: 'new' })}>
            <Plus className="size-5" aria-hidden /> Add
          </Button>
        }
      />

      {(accounts.error || balances.error) && <Alert tone="error">{(accounts.error ?? balances.error)?.message}</Alert>}

      {totals.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3">
          {totals.map((t) => (
            <div key={t.currency} className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-sm text-muted">Total {t.currency}</p>
              <p className="text-xl font-bold tabular-nums">{formatMoney(t.total, t.currency)}</p>
            </div>
          ))}
        </div>
      )}

      {accounts.isPending ? (
        <div className="h-40 animate-pulse rounded-2xl bg-surface" />
      ) : active.length === 0 ? (
        <EmptyState icon={Wallet} title="No accounts">
          Add your bank accounts, cash and cards.
        </EmptyState>
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">{active.map(row)}</div>
      )}

      {archived.length > 0 && (
        <div className="mt-6">
          <button type="button" onClick={() => setShowArchived((s) => !s)} className="mb-2 text-sm font-semibold text-muted">
            {showArchived ? 'Hide' : 'Show'} archived ({archived.length})
          </button>
          {showArchived && (
            <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface opacity-70">
              {archived.map(row)}
            </div>
          )}
        </div>
      )}

      <AccountSheet state={sheet} onClose={() => setSheet(null)} />
    </>
  )
}
