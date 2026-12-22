import { useState, type FormEvent } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { centsToAmount, formatMoney, fromCents, toCents, type Currency } from '@/lib/money'
import { periodLabel } from '@/lib/dates'
import { useDeletePlan, useSavePlan } from '@/features/plan/api'
import type { PeriodRow } from '@/features/plan/compute'

interface Props {
  row: PeriodRow | null
  currency: Currency
  startDay: number
  onClose: () => void
}

export function PlanSheet({ row, currency, startDay, onClose }: Props) {
  return (
    <Sheet open={row !== null} onClose={onClose} title={row ? `Plan · ${periodLabel(row.range, startDay)}` : 'Plan'}>
      {row && <PlanForm row={row} currency={currency} onDone={onClose} />}
    </Sheet>
  )
}

/** '' → null, valid → cents, invalid → NaN */
function parse(s: string, allowNegative = false): number | null {
  if (!s.trim()) return null
  try {
    const c = toCents(s)
    return c < 0 && !allowNegative ? NaN : c
  } catch {
    return NaN
  }
}
const asInput = (v: number | string | null | undefined) => (v == null ? '' : fromCents(toCents(v)))
const clean = (s: string, neg = false) => s.replace(neg ? /[^\d.,-]/g : /[^\d.,]/g, '')

function PlanForm({ row, currency, onDone }: { row: PeriodRow; currency: Currency; onDone: () => void }) {
  const plan = row.plan
  const save = useSavePlan()
  const remove = useDeletePlan()
  const money = (c: number) => formatMoney(fromCents(c), currency)

  const [income, setIncome] = useState(asInput(plan?.income_override))
  const [investment, setInvestment] = useState(plan ? asInput(plan.investment_amount) : '')
  const [epf, setEpf] = useState(plan ? asInput(plan.epf_etf_amount) : '')
  const [budget, setBudget] = useState(asInput(plan?.budget_override))
  const [carryIn, setCarryIn] = useState(asInput(plan?.carry_in_override))
  const [note, setNote] = useState(plan?.note ?? '')
  const [showAdvanced, setShowAdvanced] = useState(plan?.carry_in_override != null)

  const incomeC = parse(income)
  const invC = parse(investment)
  const epfC = parse(epf)
  const budgetC = parse(budget)
  const carryC = parse(carryIn, true)
  const invalid = [incomeC, invC, epfC, budgetC, carryC].some((v) => Number.isNaN(v))

  const effIncome = incomeC ?? row.recordedIncome
  const remainder = effIncome - (invC ?? 0) - (epfC ?? 0)
  const effBudget = budgetC ?? remainder
  const unallocated = effIncome - (invC ?? 0) - (epfC ?? 0) - effBudget

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (invalid) return
    const amount = (c: number | null) => (c == null ? null : centsToAmount(c))
    save.mutate(
      {
        id: plan?.id,
        period_start: row.range.from,
        income_override: amount(incomeC),
        investment_amount: centsToAmount(invC ?? 0),
        epf_etf_amount: centsToAmount(epfC ?? 0),
        budget_override: amount(budgetC),
        carry_in_override: amount(carryC),
        note: note.trim() || null,
      },
      { onSuccess: onDone },
    )
  }

  function onReset() {
    if (!plan || !confirm('Clear this month’s plan? Recorded transactions are not affected.')) return
    remove.mutate(plan, { onSuccess: onDone })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <TextField
        label={`Income (${currency})`}
        inputMode="decimal"
        placeholder={fromCents(row.recordedIncome)}
        value={income}
        onChange={(e) => setIncome(clean(e.target.value))}
        error={Number.isNaN(incomeC) ? 'Enter a valid amount' : undefined}
        hint={`Recorded income this month: ${money(row.recordedIncome)}. Leave empty to use it, or type the real figure.`}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Investment"
          inputMode="decimal"
          placeholder="0.00"
          value={investment}
          onChange={(e) => setInvestment(clean(e.target.value))}
          error={Number.isNaN(invC) ? 'Invalid' : undefined}
        />
        <TextField
          label="EPF / ETF"
          inputMode="decimal"
          placeholder="0.00"
          value={epf}
          onChange={(e) => setEpf(clean(e.target.value))}
          error={Number.isNaN(epfC) ? 'Invalid' : undefined}
        />
      </div>
      <TextField
        label="Monthly budget (spending)"
        inputMode="decimal"
        placeholder={fromCents(remainder)}
        value={budget}
        onChange={(e) => setBudget(clean(e.target.value))}
        error={Number.isNaN(budgetC) ? 'Enter a valid amount' : undefined}
        hint="Leave empty to use what's left after investment and EPF/ETF."
      />

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl bg-surface-2 p-3 text-sm">
        <dt className="text-muted">Income</dt>
        <dd className="text-right tabular-nums">{money(effIncome)}</dd>
        <dt className="text-muted">− Investment</dt>
        <dd className="text-right tabular-nums">{money(invC ?? 0)}</dd>
        <dt className="text-muted">− EPF / ETF</dt>
        <dd className="text-right tabular-nums">{money(epfC ?? 0)}</dd>
        <dt className="font-semibold">= Monthly budget</dt>
        <dd className="text-right font-semibold tabular-nums">{money(effBudget)}</dd>
        {unallocated !== 0 && (
          <>
            <dt className="text-muted">Not allocated</dt>
            <dd className={`text-right tabular-nums ${unallocated < 0 ? 'text-expense' : 'text-muted'}`}>{money(unallocated)}</dd>
          </>
        )}
      </dl>
      {remainder < 0 && budgetC == null && (
        <Alert tone="info">Investment + EPF/ETF are more than this month's income, so the budget is negative.</Alert>
      )}

      {showAdvanced ? (
        <TextField
          label="Carried in from last month"
          inputMode="decimal"
          placeholder={fromCents(row.carryInOverridden ? 0 : row.carryIn)}
          value={carryIn}
          onChange={(e) => setCarryIn(clean(e.target.value, true))}
          error={Number.isNaN(carryC) ? 'Enter a valid amount' : undefined}
          hint="Leave empty to carry over automatically. Set it for your first month (money left from before you started using the app)."
        />
      ) : (
        <button type="button" onClick={() => setShowAdvanced(true)} className="self-start text-sm font-semibold text-brand">
          Set starting carry-over…
        </button>
      )}

      <TextField label="Note" placeholder="Optional" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />

      {(save.error || remove.error) && <Alert tone="error">{(save.error ?? remove.error)?.message}</Alert>}

      <div className="flex gap-3">
        {plan && (
          <Button variant="secondary" onClick={onReset} loading={remove.isPending}>
            Clear
          </Button>
        )}
        <Button type="submit" block loading={save.isPending} disabled={invalid}>
          Save plan
        </Button>
      </div>
    </form>
  )
}
