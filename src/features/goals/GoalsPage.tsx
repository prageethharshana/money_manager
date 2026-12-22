import { useState } from 'react'
import { Pencil, Plus, Target } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { formatMoney, fromCents, toCents, type Currency } from '@/lib/money'
import { formatShortDate } from '@/lib/dates'
import { useAccounts } from '@/features/accounts/api'
import { useAccountBalances } from '@/features/accounts/useAccountBalances'
import { useProfile } from '@/features/settings/useProfile'
import { monthsUntil, useGoals, type Goal } from '@/features/goals/api'
import { GoalSheet, type GoalSheetState } from '@/features/goals/GoalForm'

export function GoalsPage() {
  const goals = useGoals()
  const { data: accounts = [] } = useAccounts()
  const balances = useAccountBalances()
  const { data: profile } = useProfile()
  const [sheet, setSheet] = useState<GoalSheetState>(null)
  const balanceOf = new Map((balances.data ?? []).map((b) => [b.account_id, b.balance ?? 0]))
  const accountOf = new Map(accounts.map((a) => [a.id, a]))

  const progress = (g: Goal) => {
    const account = g.account_id ? accountOf.get(g.account_id) : undefined
    const saved = account ? Math.max(0, toCents(balanceOf.get(account.id) ?? 0)) : toCents(g.saved_amount)
    const currency = (account?.currency ?? profile?.default_currency ?? 'LKR') as Currency
    return { saved, target: toCents(g.target_amount), currency, account }
  }

  const active = (goals.data ?? []).filter((g) => !g.archived)
  const archived = (goals.data ?? []).filter((g) => g.archived)

  const card = (g: Goal) => {
    const { saved, target, currency, account } = progress(g)
    const pct = Math.min(100, (saved / target) * 100)
    const remaining = Math.max(0, target - saved)
    const perMonth = g.target_date && remaining > 0 ? Math.ceil(remaining / monthsUntil(g.target_date)) : 0
    const money = (c: number) => formatMoney(fromCents(c), currency)
    return (
      <li key={g.id} className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-2 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-semibold">{g.name}</p>
            <p className="text-sm text-muted">
              {account ? `Tracks ${account.name}` : 'Manual'}
              {g.target_date ? ` · by ${formatShortDate(g.target_date)}` : ''}
            </p>
          </div>
          <button type="button" aria-label={`Edit ${g.name}`} onClick={() => setSheet({ mode: 'edit', goal: g })} className="flex size-9 items-center justify-center rounded-lg text-muted">
            <Pencil className="size-4" aria-hidden />
          </button>
        </div>
        <div className="mb-1 flex items-baseline justify-between text-sm">
          <span className="text-lg font-bold tabular-nums">{money(saved)}</span>
          <span className="text-muted tabular-nums">of {money(target)} · {Math.floor(pct)}%</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`${g.name} progress`}>
          <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: g.color ?? 'var(--app-brand)' }} />
        </div>
        <p className="mt-2 text-xs text-muted">
          {remaining === 0 ? 'Goal reached 🎉' : perMonth ? `Save about ${money(perMonth)} a month to make it.` : `${money(remaining)} to go.`}
        </p>
        {!account && (
          <Button variant="secondary" className="mt-3 min-h-10 w-full text-sm" onClick={() => setSheet({ mode: 'adjust', goal: g })}>
            Add / take out
          </Button>
        )}
      </li>
    )
  }

  return (
    <>
      <PageHeader
        title="Goals"
        back={{ to: '/settings', label: 'Settings' }}
        action={
          <Button className="min-h-10 px-3" onClick={() => setSheet({ mode: 'new' })}>
            <Plus className="size-5" aria-hidden /> Add
          </Button>
        }
      />
      {goals.error && <Alert tone="error">{goals.error.message}</Alert>}
      {goals.isPending ? (
        <div className="h-40 animate-pulse rounded-2xl bg-surface" />
      ) : active.length === 0 ? (
        <EmptyState icon={Target} title="No savings goals yet">
          Emergency fund, a trip, a new phone… set a target and track it.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">{active.map(card)}</ul>
      )}
      {archived.length > 0 && (
        <details className="mt-5">
          <summary className="cursor-pointer px-1 text-sm font-semibold text-muted">Archived ({archived.length})</summary>
          <ul className="mt-2 flex flex-col gap-3 opacity-70">{archived.map(card)}</ul>
        </details>
      )}
      <GoalSheet state={sheet} onClose={() => setSheet(null)} />
    </>
  )
}
